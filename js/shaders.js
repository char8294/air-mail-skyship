/* ══════════════════════════════════════════════════════════════
   Air Mail · shaders.js
   Hand-written GLSL (WebGL 1 / ES 1.00) for sky, painted meshes,
   cloth sails, cloud sea, waterfall ribbons, sprites and glows.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;

  const TONEMAP = `
    vec3 acesFilm(vec3 x) {
      x = max(x, vec3(0.0));
      return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0);
    }
    vec3 finish(vec3 c, float exposure) {
      c = acesFilm(c * exposure);
      return pow(c, vec3(1.0 / 2.2));
    }
  `;

  /* ── 天空 ───────────────────────────────────────────────── */

  const SKY_VS = `
    attribute vec2 aPos;
    varying vec2 vNdc;
    void main() {
      vNdc = aPos;
      gl_Position = vec4(aPos, 0.9995, 1.0);
    }
  `;

  const SKY_FS = `
    precision highp float;
    varying vec2 vNdc;

    uniform vec3 uFwd, uRight, uUp, uSunDir, uSunRight, uSunUp;
    uniform float uTanHalf, uAspect, uTime, uExposure, uSunRadius;

    uniform vec3 uZenith, uUpper, uMid, uHorCool, uHorWarm, uSeaCool, uSeaWarm;
    uniform vec3 uSunCore, uSunMid, uSunEdge;
    uniform vec3 uCloudLitWarm, uCloudLitCool, uCloudShade;
    // dynamic atmosphere: stars, cloud cover (weather), lightning flash
    uniform float uStarAmt, uCloudCover, uLightning, uSpectral;
    uniform vec3 uLightningColor;

    ${TONEMAP}

    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float hash31(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      float a = hash21(i);
      float b = hash21(i + vec2(1.0, 0.0));
      float c = hash21(i + vec2(0.0, 1.0));
      float d = hash21(i + vec2(1.0, 1.0));
      return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
    }
    float fbm5(vec2 p) {
      float s = 0.0, a = 0.5;
      mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
      for (int i = 0; i < 5; i++) {
        s += a * vnoise(p);
        p = rot * p * 2.03 + vec2(13.7, 7.1);
        a *= 0.5;
      }
      return s;
    }
    float fbm4(vec2 p) {
      float s = 0.0, a = 0.5;
      mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
      for (int i = 0; i < 4; i++) {
        s += a * vnoise(p);
        p = rot * p * 2.07 + vec2(5.3, 11.9);
        a *= 0.5;
      }
      return s;
    }

    void main() {
      vec2 ndc = vNdc;
      vec3 dir = normalize(uFwd + uRight * (ndc.x * uAspect * uTanHalf) + uUp * (ndc.y * uTanHalf));
      float y = dir.y;

      vec2 horiz = normalize(dir.xz + vec2(1e-5));
      vec2 sunH = normalize(uSunDir.xz + vec2(1e-5));
      float az = dot(horiz, sunH);
      float warm = smoothstep(-0.25, 0.97, az);
      float warmBroad = smoothstep(-0.72, 0.85, az);

      vec3 hor = mix(uHorCool, uHorWarm, warm);
      vec3 col;
      if (y >= 0.0) {
        col = hor;
        col = mix(col, uMid, smoothstep(0.0, 0.16, y));
        col = mix(col, uUpper, smoothstep(0.07, 0.42, y));
        col = mix(col, uZenith, smoothstep(0.30, 0.92, y));
      } else {
        vec3 sea = mix(uSeaCool, uSeaWarm, warm);
        col = mix(hor, sea, smoothstep(0.0, 0.14, -y));
      }

      float cover = clamp(uCloudCover, 0.0, 1.0);

      // sun / moon halo (tightened so the sky never washes out; muffled by thick weather cloud)
      float sd = max(dot(dir, uSunDir), 0.0);
      float haloVis = 1.0 - smoothstep(0.30, 0.68, y) * 0.45;
      float haloWeather = mix(1.0, 0.28, cover);
      col += uSunEdge * (0.017 * pow(sd, 2.6) + 0.052 * pow(sd, 18.0) + 0.15 * pow(sd, 95.0) + 0.28 * pow(sd, 900.0)) * haloVis * haloWeather;

      // stars (twinkling; bright on clear nights, hidden by day and heavy cloud)
      if (y > 0.06 && uStarAmt > 0.01) {
        vec3 sp = dir * 104.0;
        vec3 ip = floor(sp);
        vec3 fp = fract(sp) - 0.5;
        float h = hash31(ip + 4.7);
        float rad = 0.13 + 0.25 * hash31(ip + 9.1);
        float star = (1.0 - smoothstep(0.0, rad, length(fp))) * step(0.962, h);
        float h2 = hash31(ip + 13.3);
        float big = step(0.994, h2);
        float tw = 0.60 + 0.40 * sin(uTime * (1.2 + h * 2.2) + h * 43.0);
        vec3 starCol = mix(vec3(1.0, 0.86, 0.72), vec3(0.72, 0.95, 1.0), h2);
        float starVis = smoothstep(0.08, 0.40, y) * (1.0 - cover * 0.95);
        col += starCol * star * (tw + big * 1.2) * (1.0 + big * 1.4) * starVis * uStarAmt * (0.55 + 0.5 * uSpectral);
        // faint milky band on spectral nights
        float band = pow(max(0.0, 1.0 - abs(dot(dir, normalize(vec3(-0.35, 0.55, -0.76)))) * 2.1), 3.0);
        col += vec3(0.35, 0.9, 0.65) * band * uSpectral * 0.055 * starVis;
      }

      // horizon cloud bank (grows as weather cloud cover rises)
      float denom = max(y + 0.16, 0.07);
      vec2 pp = dir.xz / denom;
      pp = pp * 0.46 + vec2(-uTime * 0.0065 * (1.0 + cover * 1.6), uTime * 0.0022 * (1.0 + cover * 1.6));
      float nB = fbm5(pp + vec2(4.2, 1.7));
      float nS = fbm5(pp + vec2(3.75, 1.98));
      float bankTop = mix(0.30, 0.56, cover);
      float cloudMask = smoothstep(-0.055, 0.012, y) * (1.0 - smoothstep(0.035, bankTop, y));
      float bLo = mix(0.42, 0.12, cover);
      float bHi = mix(0.62, 0.40, cover);
      float bank = smoothstep(bLo, bHi, nB + 0.07 * (1.0 - smoothstep(0.0, 0.2, y)) + cover * 0.05) * cloudMask;
      float lightAmt = clamp(warm * 0.40 + (nB - nS) * 3.1 + 0.30 - cover * 0.18, 0.0, 1.0);
      vec3 lit = mix(uCloudLitCool, uCloudLitWarm, warm);
      vec3 shadeCol = mix(uCloudShade, uCloudShade * vec3(1.18, 0.76, 0.72), warm * 0.8);
      vec3 bankCol = mix(shadeCol, lit, smoothstep(0.18, 0.80, lightAmt));
      // rim light near the sun / lightning bounce inside storm clouds
      bankCol += uSunEdge * pow(max(sd, 0.0), 6.0) * 0.5 * smoothstep(0.5, 0.95, nB) * haloWeather;
      bankCol += uLightningColor * uLightning * (0.35 + 0.55 * smoothstep(0.35, 0.8, nB));
      col = mix(col, bankCol, bank * 0.94);

      // high cloud veil
      vec2 p2 = dir.xz / max(y + 0.30, 0.14);
      p2 = vec2(p2.x * 0.62, p2.y * 1.02) + vec2(uTime * 0.0045 * (1.0 + cover * 1.5), 1.7);
      float warp = fbm4(p2 * 0.55 + vec2(0.0, 0.2 * uTime * 0.01));
      float wisp = fbm4(p2 * 0.85 + vec2(warp * 1.4, 0.0));
      float wispMask = smoothstep(0.05, 0.2, y) * (1.0 - smoothstep(0.44, 0.86, y));
      float wispD = smoothstep(mix(0.53, 0.34, cover), mix(0.78, 0.62, cover), wisp) * wispMask;
      vec3 wispCol = mix(uCloudLitCool, uCloudLitWarm, warmBroad * 0.9) * (0.82 + 0.26 * warm);
      wispCol += uLightningColor * uLightning * 0.35;
      col = mix(col, wispCol, wispD * (0.32 + cover * 0.36));

      // low-poly faceted sun / moon disc (twelve alternating rays + bright core); hidden by dense weather
      float sf = dot(dir, uSunDir);
      float discVis = 1.0 - smoothstep(0.52, 0.9, cover) * 0.88;
      if (sf > 0.0 && y > -0.06 && discVis > 0.02) {
        vec2 sp2 = vec2(dot(dir, uSunRight), dot(dir, uSunUp)) / max(sf, 0.04);
        float r = length(sp2);
        float th = atan(sp2.y, sp2.x);
        float stepA = 6.28318530718 / 12.0;
        float sector = floor((th + 3.14159265) / stepA);
        float cAng = -3.14159265 + (sector + 0.5) * stepA;
        float dAng = th - cAng;
        float ca = max(cos(dAng), 0.35);
        float h1 = hash21(vec2(sector, 3.0));
        float h2 = hash21(vec2(sector, 11.0));
        float localF = fract((th + 3.14159265) / stepA);
        float seam = 1.0 - smoothstep(0.41, 0.492, abs(localF - 0.5));

        float evenRay = step(0.5, mod(sector, 2.0));
        float rayLen = mix(1.50, 0.97, evenRay);
        float aa = 0.0022;
        float R1 = uSunRadius;
        float ap1 = R1 * cos(3.14159265 / 12.0);
        float edgeRay = ap1 * rayLen / ca;
        float inRay = 1.0 - smoothstep(edgeRay - aa, edgeRay + aa, r);
        vec3 rayCol = mix(uSunMid, uSunEdge, h1 * 0.8 + 0.06) * (0.92 + 0.2 * h2);

        // 内盘：转过半格的十二边形，淡金色
        float th2 = th + stepA * 0.5;
        float sector2 = floor((th2 + 3.14159265) / stepA);
        float cAng2 = -3.14159265 + (sector2 + 0.5) * stepA;
        float dAng2 = th2 - cAng2;
        float ca2 = max(cos(dAng2), 0.35);
        float h3 = hash21(vec2(sector2, 23.0));
        float ap2 = uSunRadius * 0.62 * cos(3.14159265 / 12.0);
        float edge2 = ap2 / ca2;
        float inCore = 1.0 - smoothstep(edge2 - aa, edge2 + aa, r);
        vec3 coreCol = mix(uSunCore, uSunMid, 0.14 + 0.3 * h3) * (1.0 + 0.08 * h3);

        float horizonCut = smoothstep(-0.035, 0.018, y);
        if (inRay > 0.001) {
          vec3 sunCol = rayCol * mix(0.70, 1.0, mix(1.0, seam, smoothstep(edge2, edgeRay, r)));
          sunCol = mix(sunCol, coreCol, inCore);
          col = mix(col, sunCol * 1.02, inRay * horizonCut * discVis);
        }
        col += uSunCore * (1.0 - smoothstep(0.0, ap2 * 0.48, r)) * 0.15 * horizonCut * discVis;
      }

      // thin luminous haze hugging the horizon
      float haze = exp(-abs(y) * 32.0);
      col += mix(uCloudLitCool, uCloudLitWarm, warm) * haze * (0.11 + cover * 0.05);

      // sheet lightning lights the entire sky dome
      col += uLightningColor * uLightning * (0.34 + 0.34 * smoothstep(-0.1, 0.7, y));

      vec3 outc = finish(col, uExposure);
      float grain = hash21(gl_FragCoord.xy + fract(uTime) * 41.0) - 0.5;
      outc += grain * 0.018;
      gl_FragColor = vec4(outc, 1.0);
    }
  `;

  /* ── 通用受光网格 ───────────────────────────────────────── */

  const MESH_VS = `
    attribute vec3 aPos;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    attribute float aGlow;

    uniform mat4 uModel;
    uniform mat4 uViewProj;

    varying vec3 vWorld;
    varying vec3 vNormal;
    varying vec3 vColor;
    varying float vGlow;

    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      mat3 nm = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz);
      vWorld = wp.xyz;
      vNormal = nm * aNormal;
      vColor = aColor;
      vGlow = aGlow;
      gl_Position = uViewProj * wp;
    }
  `;

  const MESH_FS = `
    precision highp float;

    varying vec3 vWorld;
    varying vec3 vNormal;
    varying vec3 vColor;
    varying float vGlow;

    uniform vec3 uCamPos, uSunDir, uKeyDir, uKeyColor, uSunColor, uFillDir, uFillColor;
    uniform vec3 uAmbSky, uAmbGround, uFogWarm, uFogCool, uTint;
    uniform float uFogStart, uFogDensity, uExposure, uEmissive;

    ${TONEMAP}

    vec3 fogColorFor(vec3 worldPos, vec3 camPos) {
      vec3 vd = normalize(worldPos - camPos);
      vec2 h = normalize(vd.xz + vec2(1e-5));
      vec2 sh = normalize(uSunDir.xz + vec2(1e-5));
      float warm = smoothstep(-0.35, 0.90, dot(h, sh));
      return mix(uFogCool, uFogWarm, warm);
    }

    void main() {
      vec3 n = normalize(vNormal);
      if (!gl_FrontFacing) n = -n;

      vec3 albedo = vColor * uTint;
      float hemi = n.y * 0.5 + 0.5;
      vec3 light = mix(uAmbGround, uAmbSky, hemi);
      light += uKeyColor * max(dot(n, uKeyDir), 0.0);
      light += uSunColor * max(dot(n, uSunDir), 0.0);
      float fill = max(dot(n, uFillDir), 0.0);
      light += uFillColor * (fill + 0.12 * smoothstep(-0.3, 0.6, n.y));

      vec3 col = albedo * light;

      // 少许高光，让黄铜、玻璃与木面有空气感
      vec3 vdir = normalize(uCamPos - vWorld);
      vec3 hv = normalize(uKeyDir + vdir);
      float spec = pow(max(dot(n, hv), 0.0), 24.0) * 0.075 * (1.0 - clamp(vGlow, 0.0, 1.0));
      col += uKeyColor * spec;

      // emissive surfaces (window glass, ghost lanterns, ectoplasm) take on their albedo hue
      col += albedo * (vGlow * uEmissive) + mix(vec3(1.0, 0.62, 0.30), albedo, 0.78) * max(vGlow - 0.6, 0.0) * 0.62;

      // 雾
      float dist = distance(vWorld, uCamPos);
      float fogAmt = 1.0 - exp(-max(dist - uFogStart, 0.0) * uFogDensity);
      fogAmt = clamp(fogAmt, 0.0, 0.95);
      vec3 fogCol = fogColorFor(vWorld, uCamPos);
      col = mix(col, fogCol, fogAmt * (1.0 - clamp(vGlow * 0.28, 0.0, 0.45)));

      gl_FragColor = vec4(finish(col, uExposure), 1.0);
    }
  `;

  /* ── 船帆（可收放 + 迎风鼓起） ───────────────────────────── */

  const SAIL_VS = `
    attribute vec3 aOpen;
    attribute vec3 aFurl;
    attribute vec3 aNormal;
    attribute vec3 aColor;
    attribute vec4 aSail; // u, v, bulgeAxis.x, bulgeAxis.z

    uniform mat4 uModel;
    uniform mat4 uViewProj;
    uniform float uTime, uFurl, uPhase, uBulge;

    varying vec3 vWorld;
    varying vec3 vNormal;
    varying vec3 vColor;

    void main() {
      float u = aSail.x;
      float v = aSail.y;
      float open = 1.0 - uFurl;
      float base = pow(max(1.0 - u * u, 0.0), 0.72);
      float shape = base * sin(clamp(v, 0.0, 1.0) * 2.35);
      float rip = sin(u * 5.3 + v * 6.1 - uTime * 2.25 + uPhase) * 0.055 * smoothstep(0.0, 0.30, v) * base;
      float breathe = sin(uTime * 1.35 + uPhase * 1.7) * 0.03 * base;
      float bulge = (shape + rip + breathe) * uBulge * open;

      vec3 p = mix(aOpen, aFurl, uFurl) + vec3(aSail.z, 0.0, aSail.w) * bulge;

      vec4 wp = uModel * vec4(p, 1.0);
      mat3 nm = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz);
      vWorld = wp.xyz;
      vNormal = nm * aNormal;
      vColor = aColor;
      gl_Position = uViewProj * wp;
    }
  `;

  const SAIL_FS = `
    precision highp float;

    varying vec3 vWorld;
    varying vec3 vNormal;
    varying vec3 vColor;

    uniform vec3 uCamPos, uSunDir, uKeyDir, uKeyColor, uSunColor, uFillDir, uFillColor;
    uniform vec3 uAmbSky, uAmbGround, uFogWarm, uFogCool, uTint;
    uniform float uFogStart, uFogDensity, uExposure;

    ${TONEMAP}

    void main() {
      vec3 n = normalize(vNormal);
      if (!gl_FrontFacing) n = -n;

      vec3 albedo = vColor * uTint;
      float hemi = n.y * 0.5 + 0.5;
      vec3 light = mix(uAmbGround, uAmbSky, hemi);
      light += uKeyColor * (max(dot(n, uKeyDir), 0.0) * 0.92 + 0.08);
      light += uSunColor * max(dot(n, uSunDir), 0.0);
      light += uFillColor * (max(dot(n, uFillDir), 0.0) + 0.14);

      vec3 col = albedo * light;

      // 帆布透光：逆光时帆面像被夕阳点亮
      float trans = pow(max(dot(-n, uSunDir), 0.0), 1.4) * 0.50 + pow(max(dot(-n, uKeyDir), 0.0), 1.6) * 0.22;
      col += albedo * uSunColor * trans;

      // 帆脚暖色反光
      float dist = distance(vWorld, uCamPos);
      float fogAmt = 1.0 - exp(-max(dist - uFogStart, 0.0) * uFogDensity);
      vec3 vd = normalize(vWorld - uCamPos);
      vec2 h = normalize(vd.xz + vec2(1e-5));
      float warm = smoothstep(-0.35, 0.90, dot(h, normalize(uSunDir.xz + vec2(1e-5))));
      vec3 fogCol = mix(uFogCool, uFogWarm, warm);
      col = mix(col, fogCol, clamp(fogAmt, 0.0, 0.9));

      gl_FragColor = vec4(finish(col, uExposure), 1.0);
    }
  `;

  /* ── 云海软层 ───────────────────────────────────────────── */

  const CLOUD_VS = `
    attribute vec3 aPos;
    uniform mat4 uModel;
    uniform mat4 uViewProj;
    varying vec3 vWorld;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorld = wp.xyz;
      gl_Position = uViewProj * wp;
    }
  `;

  const CLOUD_FS = `
    precision highp float;
    varying vec3 vWorld;

    uniform sampler2D uTex;
    uniform vec3 uCamPos, uSunDir, uFogWarm, uFogCool, uTintWarm, uTintCool;
    uniform float uTime, uExposure, uOpacity, uLayer, uFogDensity;
    uniform float uLightning;
    uniform vec3 uLightningColor;

    ${TONEMAP}

    void main() {
      vec2 base = vWorld.xz;
      float sc = 1.0 / (uLayer + 0.55);
      vec2 uv1 = base * 0.015 * sc + vec2(uTime * 0.0042 * sc, uTime * 0.0016 * sc);
      vec2 uv2 = base * 0.039 * sc + vec2(-uTime * 0.0061 * sc, uTime * 0.0024 * sc) + vec2(0.37, 0.19);
      vec2 uv3 = base * 0.0075 * sc + vec2(uTime * 0.0018 * sc, -uTime * 0.0011 * sc) + vec2(0.71, 0.53);

      vec4 t1 = texture2D(uTex, uv1);
      vec4 t2 = texture2D(uTex, uv2);
      vec4 t3 = texture2D(uTex, uv3);
      float raw = t1.a * 0.86 + t2.a * 0.34 + t3.a * 0.44;
      float dens = smoothstep(0.08, 0.64, raw);
      float shade = clamp(t1.r * 0.62 + t2.r * 0.24 + t3.r * 0.22, 0.0, 1.0);

      // 朝太阳方向偏移采样：迎光面抬起、背光面沉入紫影，形成云团浮雕感
      vec2 sunStep = normalize(uSunDir.xz + vec2(1e-5)) * 0.17 * sc;
      vec4 ts1 = texture2D(uTex, uv1 + sunStep);
      vec4 ts2 = texture2D(uTex, uv2 + sunStep * 2.6);
      float shadeS = clamp(ts1.r * 0.62 + ts2.r * 0.36, 0.0, 1.0);
      float relief = clamp(0.5 + (shade - shadeS) * 4.6, 0.0, 1.0);

      vec3 vd = vWorld - uCamPos;
      float dist = length(vd);
      vec3 vn = vd / max(dist, 1e-4);
      float warm = smoothstep(-0.28, 0.9, dot(normalize(vn.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5))));

      vec3 litTint = mix(uTintCool, uTintWarm, warm);
      vec3 shadowTint = mix(uTintCool * vec3(0.52, 0.44, 0.74), vec3(0.24, 0.17, 0.40), 0.35);
      float litAmt = clamp(relief * 0.78 + shade * 0.42 - 0.10, 0.0, 1.0);
      vec3 col = mix(shadowTint, litTint * (0.82 + 0.28 * shade), smoothstep(0.0, 1.0, litAmt));
      col += uTintWarm * 0.22 * smoothstep(0.58, 1.0, relief) * smoothstep(0.42, 0.95, shade);

      vec3 fogCol = mix(uFogCool, uFogWarm, smoothstep(-0.35, 0.9, dot(normalize(vn.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5)))));
      float fogAmt = 1.0 - exp(-max(dist - 34.0, 0.0) * uFogDensity * 0.65);
      col = mix(col, fogCol, clamp(fogAmt, 0.0, 0.9));

      float alpha = dens * uOpacity;
      alpha *= smoothstep(4.0, 17.0, dist);
      alpha *= 1.0 - smoothstep(210.0, 340.0, dist) * 0.5;
      col += uLightningColor * uLightning * 0.42 * (0.4 + 0.6 * shade);
      if (alpha < 0.004) discard;

      gl_FragColor = vec4(finish(col, uExposure), clamp(alpha, 0.0, 1.0));
    }
  `;

  /* ── 公告板精灵（烟、云丝、雾） ─────────────────────────── */

  const SPRITE_VS = `
    attribute vec3 aCenter;
    attribute vec2 aCorner;
    attribute float aSize;
    attribute float aRot;
    attribute vec3 aColor;
    attribute float aAlpha;
    attribute float aCell;

    uniform mat4 uViewProj;
    uniform vec3 uCamRight, uCamUp;
    uniform vec2 uGrid;
    uniform float uPad;

    varying vec2 vUv;
    varying vec3 vColor;
    varying float vAlpha;
    varying vec3 vWorld;

    void main() {
      float cr = cos(aRot), sr = sin(aRot);
      vec2 rc = vec2(aCorner.x * cr - aCorner.y * sr, aCorner.x * sr + aCorner.y * cr) * aSize;
      vec3 wp = aCenter + uCamRight * rc.x + uCamUp * rc.y;
      gl_Position = uViewProj * vec4(wp, 1.0);

      float cols = uGrid.x;
      vec2 cellIdx = vec2(mod(aCell, cols), floor(aCell / cols));
      vec2 cellSize = 1.0 / uGrid;
      vUv = (cellIdx + 0.5) * cellSize + aCorner * (1.0 - 2.0 * uPad) * cellSize;
      vColor = aColor;
      vAlpha = aAlpha;
      vWorld = wp;
    }
  `;

  const SPRITE_FS = `
    precision highp float;
    varying vec2 vUv;
    varying vec3 vColor;
    varying float vAlpha;
    varying vec3 vWorld;

    uniform sampler2D uTex;
    uniform vec3 uCamPos, uSunDir, uFogWarm, uFogCool;
    uniform float uFogDensity, uExposure, uFogStart;

    ${TONEMAP}

    void main() {
      vec4 t = texture2D(uTex, vUv);
      float a = t.a * vAlpha;
      if (a < 0.004) discard;

      vec3 texCol = pow(max(t.rgb, vec3(0.0)), vec3(2.2));
      vec3 col = vColor * texCol;

      vec3 vd = vWorld - uCamPos;
      float dist = length(vd);
      vec3 vn = vd / max(dist, 1e-4);
      float warm = smoothstep(-0.35, 0.9, dot(normalize(vn.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5))));
      vec3 fogCol = mix(uFogCool, uFogWarm, warm);
      float fogAmt = 1.0 - exp(-max(dist - uFogStart * 0.85, 0.0) * uFogDensity * 0.72);
      col = mix(col, fogCol, clamp(fogAmt, 0.0, 0.82));

      gl_FragColor = vec4(finish(col, uExposure), clamp(a, 0.0, 1.0));
    }
  `;

  const GLOW_FS = `
    precision highp float;
    varying vec2 vUv;
    varying vec3 vColor;
    varying float vAlpha;
    varying vec3 vWorld;

    uniform sampler2D uTex;
    uniform float uExposure;

    ${TONEMAP}

    void main() {
      vec4 t = texture2D(uTex, vUv);
      float a = t.a * vAlpha;
      if (a < 0.003) discard;
      vec3 col = vColor * (0.55 + t.r * 0.75);
      col = finish(col, uExposure);
      gl_FragColor = vec4(col * a, 1.0);
    }
  `;

  /* ── 瀑布水带 ───────────────────────────────────────────── */

  const RIBBON_VS = `
    attribute vec3 aPos;
    attribute vec2 aUv;
    uniform mat4 uModel;
    uniform mat4 uViewProj;
    varying vec2 vUv;
    varying vec3 vWorld;
    void main() {
      vec4 wp = uModel * vec4(aPos, 1.0);
      vWorld = wp.xyz;
      vUv = aUv;
      gl_Position = uViewProj * wp;
    }
  `;

  const RIBBON_FS = `
    precision highp float;
    varying vec2 vUv;
    varying vec3 vWorld;

    uniform vec3 uCamPos, uSunDir, uFogWarm, uFogCool, uColA, uColB;
    uniform float uTime, uExposure, uFogDensity, uFogStart;

    ${TONEMAP}

    void main() {
      float u = vUv.x;
      float v = vUv.y;
      float edge = 1.0 - smoothstep(0.40, 0.5, abs(u - 0.5));
      float s1 = 0.5 + 0.5 * sin(v * 38.0 - uTime * 7.2 + sin(u * 8.0 + uTime * 0.7) * 2.3);
      float s2 = 0.5 + 0.5 * sin(v * 19.0 - uTime * 4.4 + u * 5.0 + 1.3);
      float n = clamp(s1 * 0.55 + s2 * 0.45, 0.0, 1.0);
      vec3 col = mix(uColA, uColB, smoothstep(0.16, 0.8, n)) * 1.08;
      col += uColB * (0.42 * (1.0 - smoothstep(0.0, 0.12, v)));
      col = mix(col, uColA * 1.12, smoothstep(0.4, 1.0, v) * 0.45);

      vec3 vd = vWorld - uCamPos;
      float dist = length(vd);
      vec3 vn = vd / max(dist, 1e-4);
      float warm = smoothstep(-0.35, 0.9, dot(normalize(vn.xz + vec2(1e-5)), normalize(uSunDir.xz + vec2(1e-5))));
      vec3 fogCol = mix(uFogCool, uFogWarm, warm);
      float fogAmt = 1.0 - exp(-max(dist - uFogStart, 0.0) * uFogDensity);
      col = mix(col, fogCol, clamp(fogAmt, 0.0, 0.9));

      float alpha = edge * (0.64 + 0.34 * n);
      alpha *= smoothstep(0.0, 0.03, v) * (1.0 - smoothstep(0.76, 1.0, v));
      alpha *= mix(1.0, 0.5, smoothstep(0.45, 1.0, v));
      if (alpha < 0.004) discard;
      gl_FragColor = vec4(finish(col, uExposure), clamp(alpha, 0.0, 1.0));
    }
  `;

  /* ── ฝน / พายุ (rain streaks, CPU-built billboards) ────────── */

  const RAIN_VS = `
    attribute vec3 aPos;
    attribute vec3 aColor;
    attribute float aAlpha;
    uniform mat4 uViewProj;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vColor = aColor;
      vAlpha = aAlpha;
      gl_Position = uViewProj * vec4(aPos, 1.0);
    }
  `;

  const RAIN_FS = `
    precision mediump float;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      if (vAlpha < 0.004) discard;
      gl_FragColor = vec4(vColor, vAlpha);
    }
  `;

  /* ── 程序构建 ───────────────────────────────────────────── */

  function compileShader(gl, type, src, label) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile failed [' + label + ']: ' + log);
    }
    return sh;
  }

  function createProgram(gl, vsSrc, fsSrc, label) {
    const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, label + '.vs');
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, label + '.fs');
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(prog);
      gl.deleteProgram(prog);
      throw new Error('Program link failed [' + label + ']: ' + log);
    }
    const info = {
      program: prog,
      u: {},
      a: {},
      locU(name) {
        if (!(name in this.u)) this.u[name] = gl.getUniformLocation(prog, name);
        return this.u[name];
      },
      locA(name) {
        if (!(name in this.a)) this.a[name] = gl.getAttribLocation(prog, name);
        return this.a[name];
      }
    };
    return info;
  }

  AM.Shaders = {
    // `only` (optional array) lets auxiliary renderers (e.g. menu ship previews) compile
    // just the programs they need; omitted = compile everything, identical to before.
    create(gl, only) {
      const P = {};
      const want = (name) => !only || only.indexOf(name) >= 0;
      if (want('sky')) P.sky = createProgram(gl, SKY_VS, SKY_FS, 'sky');
      if (want('mesh')) P.mesh = createProgram(gl, MESH_VS, MESH_FS, 'mesh');
      if (want('sail')) P.sail = createProgram(gl, SAIL_VS, SAIL_FS, 'sail');
      if (want('cloud')) P.cloud = createProgram(gl, CLOUD_VS, CLOUD_FS, 'cloud');
      if (want('sprite')) P.sprite = createProgram(gl, SPRITE_VS, SPRITE_FS, 'sprite');
      if (want('glow')) P.glow = createProgram(gl, SPRITE_VS, GLOW_FS, 'glow');
      if (want('ribbon')) P.ribbon = createProgram(gl, RIBBON_VS, RIBBON_FS, 'ribbon');
      if (want('rain')) P.rain = createProgram(gl, RAIN_VS, RAIN_FS, 'rain');

      // 缓存受光网格的顶点属性位置
      for (const key of ['mesh', 'sail', 'cloud', 'ribbon']) {
        const p = P[key];
        if (!p) continue;
        p.meshAttribs = {
          aPos: p.locA('aPos'),
          aNormal: key === 'sail' ? -1 : p.locA('aNormal'),
          aColor: key === 'sail' ? -1 : p.locA('aColor'),
          aGlow: key === 'sail' ? -1 : p.locA('aGlow')
        };
      }
      if (P.sail) {
        P.sail.attribs = {
          aOpen: P.sail.locA('aOpen'),
          aFurl: P.sail.locA('aFurl'),
          aNormal: P.sail.locA('aNormal'),
          aColor: P.sail.locA('aColor'),
          aSail: P.sail.locA('aSail')
        };
      }
      if (P.sprite) {
        P.sprite.attribs = {
          aCenter: P.sprite.locA('aCenter'),
          aCorner: P.sprite.locA('aCorner'),
          aSize: P.sprite.locA('aSize'),
          aRot: P.sprite.locA('aRot'),
          aColor: P.sprite.locA('aColor'),
          aAlpha: P.sprite.locA('aAlpha'),
          aCell: P.sprite.locA('aCell')
        };
      }
      return P;
    }
  };
})();
