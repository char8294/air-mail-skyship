/* ══════════════════════════════════════════════════════════════
   Air Mail · previews.js
   Generates real menu preview pictures of every playable ship from
   the actual in-game 3D models — entirely at runtime in code.
   No Blender, no external image files, no network requests: the
   transparent ship renders are cached as PNG data URLs and placed
   over CSS-painted sunset/ghost-sky scenes inside the ship cards.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  if (!AM) return;
  const { V, M, hex, mixC, scaleC, clamp, PI } = AM;
  const C = hex;

  const PW = 640, PH = 400;             // 1.6 : 1 transparent ship render
  const SHIP_SCALE = 0.46;
  const FOV = 26 * PI / 180;
  const TAN_HALF = Math.tan(FOV / 2);
  const EXPOSURE = 1.03;

  // Lighting palettes: sunset (same as live scene in main.js) + fresh daytime light for Going Merry
  const LIGHTS = {
    sunset: {
      keyColor: scaleC(C('#ffd2a2'), 1.14),
      sunColor: scaleC(C('#ff8d4c'), 0.50),
      ambSky: scaleC(C('#7f72d6'), 0.38),
      ambGround: scaleC(C('#c98261'), 0.30),
      fillColor: scaleC(C('#b9a8ff'), 0.24)
    },
    sunny: {
      keyColor: scaleC(C('#fff1de'), 0.92),
      sunColor: scaleC(C('#ffd39b'), 0.32),
      ambSky: scaleC(C('#b6ceff'), 0.42),
      ambGround: scaleC(C('#d8ad86'), 0.29),
      fillColor: scaleC(C('#dce8ff'), 0.22)
    },
    // Haunted spectral-night lighting for the Flying Dutchman card
    haunted: {
      keyColor: scaleC(C('#a8ffd8'), 0.96),
      sunColor: scaleC(C('#3fdc9c'), 0.46),
      ambSky: scaleC(C('#2f6f60'), 0.56),
      ambGround: scaleC(C('#122822'), 0.46),
      fillColor: scaleC(C('#7be8c2'), 0.30)
    },
    // Brighter, punchier lime haunted lighting for the cartoon SpongeBob Dutchman card
    toonhaunt: {
      keyColor: scaleC(C('#e6ffa8'), 1.02),
      sunColor: scaleC(C('#9dff3a'), 0.42),
      ambSky: scaleC(C('#3f8f5c'), 0.58),
      ambGround: scaleC(C('#163a26'), 0.46),
      fillColor: scaleC(C('#c6ff6a'), 0.34)
    }
  };
  const SUNNY_CLASSES = { merry: true };
  const HAUNTED_CLASSES = { dutchman: true, dutchie: true };
  const TOON_HAUNTED_CLASSES = { dutchie: true };
  const FOG_WARM = C('#e68352');
  const FOG_COOL = C('#8a5fae');

  // Camera per class: yaw/pitch orbit (0 yaw = broadside from +Z), dist & look-at target.
  // Positive yaw shows more bow, negative yaw swings toward the glowing stern.
  const PARAMS = {
    mail: { yaw: 0.48, pitch: 0.15, dist: 19.6, tx: 1.18, ty: 3.36, tz: 0.00 },
    merry: { yaw: 0.74, pitch: 0.16, dist: 19.6, tx: 0.78, ty: 3.32, tz: 0.00 },
    pearl: { yaw: 0.44, pitch: 0.15, dist: 20.5, tx: 1.28, ty: 3.42, tz: 0.00 },
    dutchman: { yaw: 0.50, pitch: 0.13, dist: 21.6, tx: 1.18, ty: 3.58, tz: 0.00 },
    dutchie: { yaw: 0.56, pitch: 0.14, dist: 20.6, tx: 1.28, ty: 4.05, tz: 0.00 }
  };

  // All playable classes now use dedicated models (each includes its own signature details).
  const EXTRAS = {};

  const CACHE = {};
  let started = false;
  let ready = false;

  /* ── tiny GL helpers (mirrors main.js renderer) ─────────────────── */

  function u1(gl, prog, name, v) { const l = prog.locU(name); if (l) gl.uniform1f(l, v); }
  function u3(gl, prog, name, v) { const l = prog.locU(name); if (l) gl.uniform3f(l, v[0], v[1], v[2]); }
  function uMat(gl, prog, name, m) { const l = prog.locU(name); if (l) gl.uniformMatrix4fv(l, false, m); }
  function attrib(gl, loc, size, stride, offset) {
    if (loc < 0 || loc === null || loc === undefined) return;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
  }

  function cameraFor(p) {
    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
    const target = [p.tx, p.ty, p.tz];
    const eye = [
      p.tx + Math.sin(p.yaw) * cp * p.dist,
      p.ty + sp * p.dist,
      p.tz + Math.cos(p.yaw) * cp * p.dist
    ];
    const fwd = V.norm(V.sub(target, eye));
    const right = V.norm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    const view = M.lookAt(eye, target, [0, 1, 0]);
    const proj = M.perspective(FOV, PW / PH, 0.1, 140);
    // studio-style lights anchored to the preview camera so every ship reads well
    const keyDir = V.norm(V.add(V.scale(fwd, -0.60), V.add(V.scale(up, 0.76), V.scale(right, -0.26))));
    const sunDir = V.norm(V.add(V.scale(fwd, -0.28), V.add(V.scale(up, 0.16), V.scale(right, 0.92))));
    const fillDir = V.norm(V.add(V.scale(fwd, -0.88), V.add(V.scale(up, 0.20), V.scale(right, -0.34))));
    return {
      eye, viewProj: M.mul(proj, view), dist: p.dist, tanHalf: TAN_HALF,
      keyDir, sunDir, fillDir
    };
  }

  function setLit(gl, prog, S, withEmissive, L) {
    const lights = L || LIGHTS.sunset;
    uMat(gl, prog, 'uViewProj', S.viewProj);
    u3(gl, prog, 'uCamPos', S.eye);
    u3(gl, prog, 'uSunDir', S.sunDir);
    u3(gl, prog, 'uKeyDir', S.keyDir);
    u3(gl, prog, 'uKeyColor', lights.keyColor);
    u3(gl, prog, 'uSunColor', lights.sunColor);
    u3(gl, prog, 'uFillDir', S.fillDir);
    u3(gl, prog, 'uFillColor', lights.fillColor);
    u3(gl, prog, 'uAmbSky', lights.ambSky);
    u3(gl, prog, 'uAmbGround', lights.ambGround);
    u3(gl, prog, 'uFogWarm', FOG_WARM);
    u3(gl, prog, 'uFogCool', FOG_COOL);
    u3(gl, prog, 'uTint', [1, 1, 1]);
    u1(gl, prog, 'uFogStart', 1000);
    u1(gl, prog, 'uFogDensity', 0);
    u1(gl, prog, 'uExposure', EXPOSURE);
    if (withEmissive) u1(gl, prog, 'uEmissive', 2.15);
  }

  function drawMesh(gl, P, mesh, model) {
    uMat(gl, P.mesh, 'uModel', model);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    const a = P.mesh.meshAttribs;
    attrib(gl, a.aPos, 3, 40, 0);
    attrib(gl, a.aNormal, 3, 40, 12);
    attrib(gl, a.aColor, 3, 40, 24);
    attrib(gl, a.aGlow, 1, 40, 36);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  function drawSail(gl, P, s, model, t) {
    uMat(gl, P.sail, 'uModel', model);
    u1(gl, P.sail, 'uFurl', 0);
    u1(gl, P.sail, 'uPhase', s.phase);
    u1(gl, P.sail, 'uBulge', s.bulge);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.mesh.buffer);
    const a = P.sail.attribs;
    attrib(gl, a.aOpen, 3, 64, 0);
    attrib(gl, a.aFurl, 3, 64, 12);
    attrib(gl, a.aNormal, 3, 64, 24);
    attrib(gl, a.aColor, 3, 64, 36);
    attrib(gl, a.aSail, 4, 64, 48);
    gl.drawArrays(gl.TRIANGLES, 0, s.mesh.count);
  }

  function project(vp, p) {
    const x = vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12];
    const y = vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13];
    const w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
    if (w <= 0.05) return null;
    return { x: (x / w * 0.5 + 0.5) * PW, y: (1 - (y / w * 0.5 + 0.5)) * PH, w };
  }

  // linear RGB (AM.hex output) → CSS sRGB color
  function css(c, a) {
    const s = (v) => Math.round(255 * Math.pow(clamp(v, 0, 1), 1 / 2.2));
    return 'rgba(' + s(c[0]) + ',' + s(c[1]) + ',' + s(c[2]) + ',' + clamp(a, 0, 1).toFixed(3) + ')';
  }

  /* ── render one ship class to a transparent PNG data URL ─────────── */

  function renderClass(gl, P, G, id) {
    const look = G.LOOKS[id] || G.LOOKS.mail;
    const param = PARAMS[id] || PARAMS.mail;
    const S = cameraFor(param);
    const lights = TOON_HAUNTED_CLASSES[id] ? LIGHTS.toonhaunt : (HAUNTED_CLASSES[id] ? LIGHTS.haunted : (SUNNY_CLASSES[id] ? LIGHTS.sunny : LIGHTS.sunset));
    const model = M.s(SHIP_SCALE);
    const vis = AM.createShip(gl, { look });
    const extras = EXTRAS[id] && AM.buildExtras ? AM.buildExtras(gl, EXTRAS[id]) : null;
    const t = 0.72;

    // static pose
    vis.s.open = true;
    vis.s.furlTarget = 0;
    for (const s of vis.sails) { s.furl = 0; s.target = 0; s.pendingTarget = 0; s.delayTimer = 0; }
    vis.sails.forEach((s, i) => { s.phase = s.def.phase + i * 0.01; });
    const flagCount = vis.flags.update(t);
    vis.flags._lastCount = flagCount;

    gl.viewport(0, 0, PW, PH);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    // hull, flags, propellers, class extras
    gl.useProgram(P.mesh.program);
    setLit(gl, P.mesh, S, true, lights);
    const hullTint = look.hullTint || [1, 1, 1];
    u3(gl, P.mesh, 'uTint', hullTint);
    drawMesh(gl, P, vis.hull, model);
    u3(gl, P.mesh, 'uTint', [1, 1, 1]);
    if (flagCount > 0) drawMesh(gl, P, { buffer: vis.flags.buffer, count: flagCount }, model);
    for (const p of vis.propellers) {
      drawMesh(gl, P, vis.propMesh, M.mulAll(model, M.t(p.hub[0], p.hub[1], p.hub[2]), M.rx(p.angle)));
    }
    if (extras) {
      u3(gl, P.mesh, 'uTint', hullTint);
      drawMesh(gl, P, extras, model);
      u3(gl, P.mesh, 'uTint', [1, 1, 1]);
    }

    // wind-filled sails
    gl.useProgram(P.sail.program);
    setLit(gl, P.sail, S, false, lights);
    u1(gl, P.sail, 'uTime', t);
    for (const s of vis.sails) drawSail(gl, P, s, model, t);

    // composite GL render + projected warm/teal blooms onto a 2D canvas
    const out = document.createElement('canvas');
    out.width = PW; out.height = PH;
    const ctx = out.getContext('2d');
    ctx.clearRect(0, 0, PW, PH);
    ctx.drawImage(gl.canvas, 0, 0, PW, PH);

    const glowCol = C(look.glow || '#ffb162');
    const pxPerUnit = PH / (2 * S.dist * S.tanHalf);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const g of vis.glows) {
      const wp = M.point(model, g.local);
      const p = project(S.viewProj, wp);
      if (!p) continue;
      const rad = 0.5 * (g.size * 0.82) * pxPerUnit * (S.dist / Math.max(1, p.w));
      if (rad < 0.5) continue;
      const col = g.custom ? g.color : mixC(g.color, glowCol, 0.5);
      const alpha = clamp(g.alpha * 0.85, 0, 1);
      const grd = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rad);
      grd.addColorStop(0.00, css(col, alpha));
      grd.addColorStop(0.26, css(col, alpha * 0.50));
      grd.addColorStop(0.62, css(col, alpha * 0.14));
      grd.addColorStop(1.00, css(col, 0));
      ctx.fillStyle = grd;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rad, 0, PI * 2);
      ctx.fill();
    }
    ctx.restore();

    return out.toDataURL('image/png');
  }

  /* ── public API ─────────────────────────────────────────────────── */

  function notify(cb) {
    if (typeof cb !== 'function') return;
    try { cb(CACHE); } catch (err) { console.warn('[Air Mail] preview callback failed:', err); }
  }

  function generate(G, onUpdate) {
    let gl = null;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = PW; canvas.height = PH;
      const attrs = { alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' };
      try { gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs); } catch (e) { gl = null; }
    } catch (err) {
      console.warn('[Air Mail] ship previews unavailable:', err);
      gl = null;
    }
    if (!gl) { ready = true; notify(onUpdate); return; }

    let P = null;
    try {
      P = AM.Shaders.create(gl, ['mesh', 'sail']);
    } catch (err) {
      console.warn('[Air Mail] ship preview shaders unavailable:', err);
      P = null;
    }
    if (!P) { ready = true; notify(onUpdate); return; }

    // One ship per macrotask keeps the menu responsive; each finished card fades its
    // real-model preview in as soon as it is ready.
    const ids = G.CLASS_ORDER.slice();
    let idx = 0;
    function finish() {
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      ready = true;
      notify(onUpdate);
    }
    function next() {
      if (idx >= ids.length) { finish(); return; }
      const id = ids[idx++];
      try {
        CACHE[id] = renderClass(gl, P, G, id);
        notify(onUpdate);
      } catch (err) {
        console.warn('[Air Mail] preview failed for', id, err);
      }
      if (idx < ids.length) setTimeout(next, 0);
      else finish();
    }
    setTimeout(next, 0);
  }

  // Generate after the first paint so the menu opens instantly; cards show a styled
  // sky + emblem fallback until the real model renders are ready.
  function init(G, onUpdate) {
    if (started) return;
    started = true;
    setTimeout(() => generate(G, onUpdate), 60);
  }

  function get(id) { return CACHE[id] || ''; }
  function isReady() { return ready; }

  AM.ShipPreviews = { init, get, isReady, _cache: CACHE };
})();
