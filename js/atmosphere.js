/* ══════════════════════════════════════════════════════════════
   Air Mail · atmosphere.js
   Dynamic day/night cycle + weather system for the cloud-sea arena.

   - Time of day blends six hand-tuned sky/lighting presets
     (pre-dawn → dawn → day → afternoon → sunset → dusk → night).
   - Weather (clear, overcast, rain, thunderstorm, dense fog) grades
     sky/light/fog, drives wind, rain, lightning and cloud cover.
   - When a Flying Dutchman enters the arena the whole map is locked
     into a haunted spectral night with emerald moon, ghost-fog,
     green lightning and will-o'-wisp weather.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  if (!AM) return;
  const { clamp, lerp, smoothstep, hex, mixC, scaleC, V, TAU } = AM;
  const C = hex;
  const sc = (h, k) => scaleC(C(h), k);

  /* ── environment preset builder ─────────────────────────────── */

  function mk(o) {
    return {
      skyZenith: C(o.zenith), skyUpper: C(o.upper), skyMid: C(o.mid),
      skyHorCool: C(o.horCool), skyHorWarm: C(o.horWarm),
      skySeaCool: C(o.seaCool), skySeaWarm: C(o.seaWarm),
      sunCore: C(o.sunCore), sunMid: C(o.sunMid), sunEdge: C(o.sunEdge),
      sunDir: V.norm(o.sunDir), sunRadius: o.sunRadius,
      cloudLitWarm: C(o.cloudLitWarm), cloudLitCool: C(o.cloudLitCool), cloudShade: C(o.cloudShade),
      keyDir: V.norm(o.keyDir || [-0.34, 0.76, 0.55]),
      keyColor: scaleC(C(o.keyColor[0]), o.keyColor[1]),
      sunColor: scaleC(C(o.sunColor[0]), o.sunColor[1]),
      ambSky: scaleC(C(o.ambSky[0]), o.ambSky[1]),
      ambGround: scaleC(C(o.ambGround[0]), o.ambGround[1]),
      fillColor: scaleC(C(o.fillColor[0]), o.fillColor[1]),
      fogWarm: C(o.fogWarm), fogCool: C(o.fogCool), fogDensity: o.fogDensity, exposure: o.exposure,
      seaWarm1: C(o.seaWarm1), seaCool1: C(o.seaCool1), seaWarm2: C(o.seaWarm2), seaCool2: C(o.seaCool2),
      cloudOpacity1: o.cloudOpacity1, cloudOpacity2: o.cloudOpacity2,
      cloudCover: o.cloudCover == null ? 0.08 : o.cloudCover, cloudSpeed: 1,
      wispTint: C(o.wispTint || '#fff4e6'), wispAmount: o.wispAmount == null ? 0.3 : o.wispAmount, wispAlpha: o.wispAlpha == null ? 0.9 : o.wispAlpha,
      moteColor: C(o.moteColor || '#ffe9b0'), moteAlpha: o.moteAlpha == null ? 0.3 : o.moteAlpha, moteSize: o.moteSize == null ? 0.9 : o.moteSize,
      starAmt: o.starAmt || 0, sunBloom: o.sunBloom == null ? 0.3 : o.sunBloom, birdAmt: o.birdAmt == null ? 1 : o.birdAmt,
      waterA: C(o.waterA || '#84bfe2'), waterB: C(o.waterB || '#f8f8ff'),
      windX: -0.55, windZ: 0.25,
      // filled by applyWeather:
      rain: 0, ember: 0, lightningAmp: 0, lightningFlash: 0, ghostMotes: 0, fogHaze: 0, rainColor: [0.7, 0.82, 1.0], flashColor: [0.76, 0.86, 1.0], spectral: false, wet: 0
    };
  }

  const COLOR_KEYS = [
    'skyZenith', 'skyUpper', 'skyMid', 'skyHorCool', 'skyHorWarm', 'skySeaCool', 'skySeaWarm',
    'sunCore', 'sunMid', 'sunEdge', 'cloudLitWarm', 'cloudLitCool', 'cloudShade',
    'keyColor', 'sunColor', 'ambSky', 'ambGround', 'fillColor', 'fogWarm', 'fogCool',
    'seaWarm1', 'seaCool1', 'seaWarm2', 'seaCool2', 'wispTint', 'moteColor', 'waterA', 'waterB',
    'rainColor', 'flashColor'
  ];
  const SCALAR_KEYS = [
    'sunRadius', 'fogDensity', 'exposure', 'cloudOpacity1', 'cloudOpacity2', 'cloudCover', 'cloudSpeed',
    'wispAmount', 'wispAlpha', 'moteAlpha', 'moteSize', 'starAmt', 'sunBloom', 'birdAmt', 'windX', 'windZ',
    'rain', 'ember', 'lightningAmp', 'lightningFlash', 'ghostMotes', 'fogHaze', 'wet'
  ];
  const VEC_KEYS = ['sunDir', 'keyDir'];

  function copyEnv(e) {
    const o = {};
    for (const k of COLOR_KEYS) o[k] = e[k].slice();
    for (const k of VEC_KEYS) o[k] = e[k].slice();
    for (const k of SCALAR_KEYS) o[k] = e[k];
    o.spectral = !!e.spectral;
    return o;
  }

  function mixEnv(a, b, t) {
    const o = copyEnv(a);
    for (const k of COLOR_KEYS) o[k] = mixC(a[k], b[k], t);
    for (const k of VEC_KEYS) o[k] = V.norm(V.lerp(a[k], b[k], t));
    for (const k of SCALAR_KEYS) o[k] = lerp(a[k], b[k], t);
    o.spectral = t > 0.5 ? !!b.spectral : !!a.spectral;
    return o;
  }

  /* ── time-of-day presets (t = hours / 24) ───────────────────── */

  const NIGHT = mk({
    zenith: '#030616', upper: '#08112c', mid: '#12224a', horCool: '#2b4668', horWarm: '#516787',
    seaCool: '#13254a', seaWarm: '#2d476c',
    sunCore: '#f4fbff', sunMid: '#c4e6ff', sunEdge: '#78b4ea', sunDir: [-0.50, 0.34, -0.62], sunRadius: 0.050,
    cloudLitWarm: '#a9c2e0', cloudLitCool: '#54739f', cloudShade: '#0b1530',
    keyColor: ['#9cc2ff', 0.68], sunColor: ['#6da4e2', 0.30], ambSky: ['#2d4680', 0.58], ambGround: ['#101b36', 0.50], fillColor: ['#5a7cc4', 0.22],
    fogWarm: '#263c5e', fogCool: '#0b1730', fogDensity: 0.0044, exposure: 1.04,
    seaWarm1: '#7a9bc7', seaCool1: '#243b62', seaWarm2: '#8aa9d2', seaCool2: '#2e496f', cloudOpacity1: 0.90, cloudOpacity2: 0.44, cloudCover: 0.12,
    wispTint: '#86a8d8', wispAmount: 0.7, wispAlpha: 0.78,
    moteColor: '#b8ffe0', moteAlpha: 0.62, moteSize: 1.0,
    starAmt: 1.0, sunBloom: 0.30, birdAmt: 0.0, waterA: '#3b6787', waterB: '#a9c8e6'
  });

  const DAWN = mk({
    zenith: '#1a2160', upper: '#3c3c8a', mid: '#915e9d', horCool: '#e6a0b6', horWarm: '#ffc98a',
    seaCool: '#6a5b9b', seaWarm: '#f0a98a',
    sunCore: '#fff2cf', sunMid: '#ffb45e', sunEdge: '#ff7c58', sunDir: [-0.74, 0.10, -0.42], sunRadius: 0.058,
    cloudLitWarm: '#ffd1b0', cloudLitCool: '#d6a3d2', cloudShade: '#4c3c7c',
    keyColor: ['#ffe0bf', 1.02], sunColor: ['#ff9a62', 0.48], ambSky: ['#968ad8', 0.50], ambGround: ['#d69a86', 0.42], fillColor: ['#c8b4ff', 0.28],
    fogWarm: '#eba989', fogCool: '#9a7cc0', fogDensity: 0.0036, exposure: 1.03,
    seaWarm1: '#f6c1a8', seaCool1: '#a88fd0', seaWarm2: '#ffd1bc', seaCool2: '#b59cdb', cloudOpacity1: 0.93, cloudOpacity2: 0.50, cloudCover: 0.10,
    wispTint: '#ffe2d2', wispAmount: 0.35, wispAlpha: 0.86,
    moteColor: '#ffe6c2', moteAlpha: 0.36, moteSize: 0.9,
    starAmt: 0.22, sunBloom: 0.34, birdAmt: 0.8, waterA: '#9d8dd6', waterB: '#ffe1d6'
  });

  const DAY = mk({
    zenith: '#0c40ac', upper: '#1c62d2', mid: '#3182e2', horCool: '#5fa9ec', horWarm: '#8fc8f6',
    seaCool: '#448ad2', seaWarm: '#a9cff0',
    sunCore: '#fffbea', sunMid: '#ffdc82', sunEdge: '#ffb654', sunDir: [-0.34, 0.52, -0.58], sunRadius: 0.052,
    cloudLitWarm: '#dcecff', cloudLitCool: '#92c0f5', cloudShade: '#4f79be',
    keyColor: ['#fff5e6', 1.02], sunColor: ['#ffe0ae', 0.48], ambSky: ['#9cc3ff', 0.64], ambGround: ['#d2c3b2', 0.50], fillColor: ['#c9ddff', 0.36],
    fogWarm: '#c6dff5', fogCool: '#8db6e8', fogDensity: 0.0026, exposure: 1.03,
    seaWarm1: '#d4e6fa', seaCool1: '#94bce9', seaWarm2: '#e0eefc', seaCool2: '#a2c7ee', cloudOpacity1: 0.94, cloudOpacity2: 0.52, cloudCover: 0.03,
    wispTint: '#f2f8ff', wispAmount: 0.22, wispAlpha: 0.86,
    moteColor: '#ffe7ae', moteAlpha: 0.3, moteSize: 0.86,
    starAmt: 0.0, sunBloom: 0.30, birdAmt: 1.0, waterA: '#84bfe2', waterB: '#f8f8ff'
  });

  const AFTERNOON = mk({
    zenith: '#1c3f95', upper: '#3d5fb8', mid: '#8a6fc0', horCool: '#f0a58e', horWarm: '#ffcf90',
    seaCool: '#7d6db8', seaWarm: '#f0b08e',
    sunCore: '#fff0cc', sunMid: '#ffab5a', sunEdge: '#ff7d40', sunDir: [-0.62, 0.26, -0.68], sunRadius: 0.060,
    cloudLitWarm: '#ffd3aa', cloudLitCool: '#d4a6ca', cloudShade: '#594488',
    keyColor: ['#ffe2c0', 1.08], sunColor: ['#ff9d58', 0.55], ambSky: ['#8c84d6', 0.50], ambGround: ['#d6a182', 0.42], fillColor: ['#c2b2ff', 0.30],
    fogWarm: '#f0a070', fogCool: '#b08ac4', fogDensity: 0.0034, exposure: 1.03,
    seaWarm1: '#f7c7a0', seaCool1: '#b6a2dc', seaWarm2: '#ffd6b4', seaCool2: '#c2aee4', cloudOpacity1: 0.94, cloudOpacity2: 0.52, cloudCover: 0.10,
    wispTint: '#ffe6d2', wispAmount: 0.35, wispAlpha: 0.9,
    moteColor: '#ffe2ac', moteAlpha: 0.32, moteSize: 0.9,
    starAmt: 0.0, sunBloom: 0.34, birdAmt: 1.0, waterA: '#8aaedb', waterB: '#ffe8de'
  });

  // golden-hour original Air Mail palette
  const SUNSET = mk({
    zenith: '#110a2a', upper: '#251848', mid: '#4e2e79', horCool: '#9f5195', horWarm: '#de6c3e',
    seaCool: '#593d80', seaWarm: '#c96f4d',
    sunCore: '#fff1cf', sunMid: '#ff841b', sunEdge: '#f0491f', sunDir: [-0.728, 0.060, -0.682], sunRadius: 0.068,
    cloudLitWarm: '#ffae68', cloudLitCool: '#cf8aa6', cloudShade: '#422e70',
    keyColor: ['#ffd2a2', 1.14], sunColor: ['#ff8d4c', 0.50], ambSky: ['#7f72d6', 0.38], ambGround: ['#c98261', 0.30], fillColor: ['#b9a8ff', 0.24],
    fogWarm: '#e68352', fogCool: '#8a5fae', fogDensity: 0.0040, exposure: 1.03,
    seaWarm1: '#f1ad7c', seaCool1: '#9072bf', seaWarm2: '#f9bd90', seaCool2: '#a688d2', cloudOpacity1: 0.94, cloudOpacity2: 0.50, cloudCover: 0.13,
    wispTint: '#ffd9c0', wispAmount: 0.45, wispAlpha: 0.92,
    moteColor: '#ffcf88', moteAlpha: 0.42, moteSize: 0.95,
    starAmt: 0.28, sunBloom: 0.46, birdAmt: 0.9, waterA: '#82bce0', waterB: '#f8f6ff'
  });

  const DUSK = mk({
    zenith: '#0b0b32', upper: '#1d1b58', mid: '#4b2f7e', horCool: '#9d5a9f', horWarm: '#d86a72',
    seaCool: '#473d84', seaWarm: '#b6677f',
    sunCore: '#ffe2c0', sunMid: '#ff7e52', sunEdge: '#d94a6a', sunDir: [-0.79, 0.035, -0.60], sunRadius: 0.062,
    cloudLitWarm: '#d98a9a', cloudLitCool: '#8d79b6', cloudShade: '#2a2456',
    keyColor: ['#c9b4ff', 0.66], sunColor: ['#ff7a62', 0.32], ambSky: ['#5c57b0', 0.50], ambGround: ['#8b5c8a', 0.38], fillColor: ['#8f7bd8', 0.25],
    fogWarm: '#8f5a90', fogCool: '#3a3776', fogDensity: 0.0042, exposure: 1.03,
    seaWarm1: '#c293ab', seaCool1: '#655ba2', seaWarm2: '#d1a4bb', seaCool2: '#7468ae', cloudOpacity1: 0.92, cloudOpacity2: 0.48, cloudCover: 0.14,
    wispTint: '#c3b2e6', wispAmount: 0.55, wispAlpha: 0.84,
    moteColor: '#d9c7ff', moteAlpha: 0.44, moteSize: 0.95,
    starAmt: 0.62, sunBloom: 0.28, birdAmt: 0.35, waterA: '#6d7ac2', waterB: '#e7d3ff'
  });

  // (time, preset) keyframes — wrap-around at 1.0
  const KF = [
    [0.00, NIGHT], [0.19, NIGHT], [0.25, DAWN], [0.34, DAY], [0.50, DAY],
    [0.63, AFTERNOON], [0.72, SUNSET], [0.80, DUSK], [0.88, NIGHT], [1.00, NIGHT]
  ];

  /* ── haunted spectral night (forced by Flying Dutchman) ─────── */

  // Haunted night: deep navy/teal moonlight with an emerald moon — green is an accent, not a monochrome wash.
  const SPECTRAL = mk({
    zenith: '#030714', upper: '#07162a', mid: '#0c2838', horCool: '#17424a', horWarm: '#2e6a5c',
    seaCool: '#081823', seaWarm: '#173c3f',
    sunCore: '#e9ffef', sunMid: '#8dffbd', sunEdge: '#2dcc7a', sunDir: [0.40, 0.36, -0.62], sunRadius: 0.073,
    cloudLitWarm: '#9bd3c2', cloudLitCool: '#426a80', cloudShade: '#081624',
    keyColor: ['#98e8cc', 0.72], sunColor: ['#44cf9f', 0.30], ambSky: ['#27445e', 0.60], ambGround: ['#0c1b26', 0.52], fillColor: ['#559c9a', 0.26],
    fogWarm: '#1c4646', fogCool: '#061119', fogDensity: 0.0050, exposure: 1.04,
    seaWarm1: '#4d8c87', seaCool1: '#0c2634', seaWarm2: '#5b9d95', seaCool2: '#12323f', cloudOpacity1: 0.92, cloudOpacity2: 0.50, cloudCover: 0.22,
    wispTint: '#78f2ba', wispAmount: 0.66, wispAlpha: 0.95,
    moteColor: '#86ffbe', moteAlpha: 0.85, moteSize: 1.1,
    starAmt: 0.76, sunBloom: 0.52, birdAmt: 0.0, waterA: '#4a9aa0', waterB: '#cdffe8'
  });

  /* ── weather definitions ────────────────────────────────────── */

  const WEATHER_ORDER = ['clear', 'cloudy', 'rain', 'storm', 'fog'];
  const WEATHERS = {
    clear: {
      id: 'clear', name: 'แจ่มใส', en: 'CLEAR SKIES', icon: '☀', desc: 'ท้องฟ้าโปร่ง · ลมสงบ',
      cover: null, opacityMul: 0.96, fogMul: 1.0, exposureMul: 1.0, desat: 0.0, tint: [1, 1, 1],
      speedMul: 1.0, windMul: [1.0, 1.0], rain: 0, ember: 0, wispMul: 1.0, wispAlpha: 1.0, lightning: 0,
      starMul: 1.0, sunBloomMul: 1.0, birdMul: 1.0, moteMul: 1.0, mist: 0.0, rainColor: '#b9d4ff', flashColor: '#d6e6ff'
    },
    cloudy: {
      id: 'cloudy', name: 'มีเมฆมาก', en: 'OVERCAST', icon: '☁', desc: 'เมฆหนาขึ้น · ลมแรงขึ้น',
      cover: 0.60, opacityMul: 1.0, fogMul: 1.45, exposureMul: 0.90, desat: 0.42, tint: [0.90, 0.93, 1.0],
      speedMul: 1.65, windMul: [1.9, 1.5], rain: 0, ember: 0, wispMul: 1.25, wispAlpha: 1.15, lightning: 0,
      starMul: 0.32, sunBloomMul: 0.50, birdMul: 0.5, moteMul: 0.8, mist: 0.16, rainColor: '#b9d4ff', flashColor: '#d6e6ff'
    },
    rain: {
      id: 'rain', name: 'ฝนตก', en: 'RAIN', icon: '🌧', desc: 'ฝนโปรยปราย · ทัศนวิสัยลดลง',
      cover: 0.86, opacityMul: 1.0, fogMul: 1.85, exposureMul: 0.72, desat: 0.64, tint: [0.42, 0.50, 0.65],
      speedMul: 2.0, windMul: [2.0, 2.4], rain: 0.72, ember: 0, wispMul: 1.15, wispAlpha: 1.2, lightning: 0.05,
      starMul: 0.08, sunBloomMul: 0.22, birdMul: 0.0, moteMul: 0.35, mist: 0.28, rainColor: '#9ec2f2', flashColor: '#dce9ff'
    },
    storm: {
      id: 'storm', name: 'พายุฝนฟ้าคะนอง', en: 'THUNDERSTORM', icon: '⛈', desc: 'ฝนหนัก ลมกระโชก และฟ้าผ่า',
      cover: 0.98, opacityMul: 1.0, fogMul: 1.85, exposureMul: 0.52, desat: 0.80, tint: [0.17, 0.21, 0.34],
      speedMul: 2.9, windMul: [2.9, 3.6], rain: 1.0, ember: 0.15, wispMul: 1.0, wispAlpha: 1.35, lightning: 1.0,
      starMul: 0.0, sunBloomMul: 0.10, birdMul: 0.0, moteMul: 0.5, mist: 0.36, rainColor: '#adc8ff', flashColor: '#e2edff'
    },
    fog: {
      id: 'fog', name: 'หมอกหนา', en: 'DENSE FOG', icon: '🌫', desc: 'หมอกปกคลุมทะเลเมฆ · ลมอ่อน',
      cover: 0.42, opacityMul: 0.96, fogMul: 2.85, exposureMul: 0.88, desat: 0.42, tint: [0.86, 0.90, 0.95],
      speedMul: 0.7, windMul: [0.55, 0.7], rain: 0, ember: 0.1, wispMul: 1.6, wispAlpha: 1.65, lightning: 0,
      starMul: 0.42, sunBloomMul: 0.42, birdMul: 0.35, moteMul: 0.7, mist: 0.8, rainColor: '#ccd8e2', flashColor: '#e2e9f2'
    },
    spectral: {
      id: 'spectral', name: 'พายุผีสิง', en: 'SPECTRAL STORM', icon: '👻', desc: 'สายฟ้าเขียว พายุหมอกวิญญาณ และดวงจันทร์มรกต',
      cover: 0.74, opacityMul: 1.0, fogMul: 2.05, exposureMul: 1.0, desat: 0.04, tint: [0.90, 1.02, 0.97],
      speedMul: 1.6, windMul: [2.2, 1.8], rain: 0.26, ember: 1.05, wispMul: 1.45, wispAlpha: 1.35, lightning: 0.72,
      starMul: 0.65, sunBloomMul: 1.15, birdMul: 0.0, moteMul: 1.35, mist: 0.52, rainColor: '#8cffbe', flashColor: '#9dffc6', spectral: true
    }
  };

  const AUTO_WEIGHTS = [['clear', 0.26], ['cloudy', 0.24], ['rain', 0.20], ['storm', 0.12], ['fog', 0.18]];

  function gradeColor(c, desat, tint) {
    const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return [
      lerp(c[0], lum, desat) * tint[0],
      lerp(c[1], lum, desat) * tint[1],
      lerp(c[2], lum, desat) * tint[2]
    ];
  }

  function applyWeather(base, w) {
    const e = copyEnv(base);
    const tint = w.tint || [1, 1, 1], desat = w.desat || 0;
    if (desat > 0.001 || tint[0] !== 1 || tint[1] !== 1 || tint[2] !== 1) {
      for (const k of COLOR_KEYS) {
        if (k === 'rainColor' || k === 'flashColor') continue;
        const soften = (k === 'sunCore') ? 0.45 : (k === 'sunMid' || k === 'sunEdge') ? 0.7 : 1;
        const graded = gradeColor(e[k], desat * soften, [lerp(1, tint[0], soften), lerp(1, tint[1], soften), lerp(1, tint[2], soften)]);
        e[k] = graded;
      }
    }
    e.rainColor = C(w.rainColor || '#b9d4ff');
    e.flashColor = C(w.flashColor || '#d6e6ff');
    e.cloudCover = w.cover == null ? base.cloudCover : lerp(base.cloudCover, w.cover, 0.94);
    e.cloudOpacity1 = clamp(base.cloudOpacity1 * (w.opacityMul || 1), 0, 1);
    e.cloudOpacity2 = clamp(base.cloudOpacity2 * (w.opacityMul || 1), 0, 1);
    e.cloudSpeed = base.cloudSpeed * (w.speedMul || 1);
    e.fogDensity = base.fogDensity * (w.fogMul || 1);
    e.exposure = base.exposure * (w.exposureMul || 1);
    e.starAmt = clamp(base.starAmt * (w.starMul == null ? 1 : w.starMul), 0, 1.4);
    e.sunBloom = base.sunBloom * (w.sunBloomMul == null ? 1 : w.sunBloomMul);
    e.birdAmt = base.birdAmt * (w.birdMul == null ? 1 : w.birdMul);
    e.windX = base.windX * (w.windMul ? w.windMul[0] : 1);
    e.windZ = base.windZ * (w.windMul ? w.windMul[1] : 1);
    e.wispAmount = clamp(base.wispAmount * (w.wispMul || 1) + (w.mist || 0) * 0.35, 0, 1.2);
    e.wispAlpha = base.wispAlpha * (w.wispAlpha || 1);
    e.moteAlpha = base.moteAlpha * (w.moteMul == null ? 1 : w.moteMul) * (1 + (w.ember || 0) * 0.85);
    e.rain = w.rain || 0;
    e.ember = w.ember || 0;
    e.ghostMotes = w.spectral ? 1 : 0;
    e.lightningAmp = w.lightning || 0;
    e.fogHaze = w.mist || 0;
    e.wet = Math.min(1, (w.rain || 0) * 1.15);
    e.spectral = !!w.spectral;
    return e;
  }

  /* ── time-of-day sampler ────────────────────────────────────── */

  function sampleTime(tod) {
    tod = ((tod % 1) + 1) % 1;
    for (let i = 0; i < KF.length - 1; i++) {
      const a = KF[i], b = KF[i + 1];
      if (tod >= a[0] && tod <= b[0]) {
        const span = b[0] - a[0];
        const t = span > 1e-6 ? (tod - a[0]) / span : 0;
        return mixEnv(a[1], b[1], smoothstep(0, 1, t));
      }
    }
    return copyEnv(NIGHT);
  }

  const ANCHORS = [0.25, 0.47, 0.72, 0.93]; // dawn → day → sunset → night
  const TIME_LABELS = {
    dawn: { name: 'รุ่งอรุณ', en: 'DAWN', icon: '🌅' },
    day: { name: 'กลางวัน', en: 'DAYLIGHT', icon: '☀' },
    sunset: { name: 'ตะวันตกดิน', en: 'SUNSET', icon: '🌇' },
    night: { name: 'กลางคืน', en: 'NIGHT', icon: '🌙' },
    haunted: { name: 'ราตรีผีสิง', en: 'HAUNTED NIGHT', icon: '🌕' }
  };

  function phaseIdFor(tod) {
    tod = ((tod % 1) + 1) % 1;
    if (tod >= 0.19 && tod < 0.31) return 'dawn';
    if (tod >= 0.31 && tod < 0.66) return 'day';
    if (tod >= 0.66 && tod < 0.84) return 'sunset';
    return 'night';
  }

  /* ── atmosphere controller ──────────────────────────────────── */

  function create() {
    const TOD_PERIOD = 170; // seconds for a full 24h cycle
    const atmo = {
      env: copyEnv(DAY),
      tod: 0.45,            // start in bright afternoon → quickly reaches sunset & night
      todPeriod: TOD_PERIOD,
      todTween: null,
      weatherTo: 'clear',   // target weather id
      weatherShown: 'clear', // weather def currently rendered (for info/UI)
      wFrom: WEATHERS.clear,
      wTo: WEATHERS.clear,
      wBlend: 1,
      wTransitionDur: 5.5,
      manualWeather: null,
      autoWeatherT: 16,
      forced: false,
      forceBlend: 0,
      flash: 0, flashT: 0, flashSeed: 0, flashAmp: 0, bolt: null, nextBolt: 7,
      info: {
        tod: 0.45, clock: '10:48', phaseId: 'day', phaseName: TIME_LABELS.day.name, phaseEn: TIME_LABELS.day.en, phaseIcon: TIME_LABELS.day.icon,
        weatherId: 'clear', weatherName: WEATHERS.clear.name, weatherEn: WEATHERS.clear.en, weatherIcon: WEATHERS.clear.icon, weatherDesc: WEATHERS.clear.desc,
        forced: false, locked: false, transitioning: false
      },
      listeners: []
    };

    function pickAutoWeather(prev) {
      let total = 0;
      for (const [id, w] of AUTO_WEIGHTS) if (id !== prev) total += w;
      let r = Math.random() * total;
      for (const [id, w] of AUTO_WEIGHTS) {
        if (id === prev) continue;
        r -= w;
        if (r <= 0) return id;
      }
      return 'clear';
    }

    function startWeatherTransition(id) {
      if (!WEATHERS[id]) return;
      if (id === atmo.weatherTo && atmo.wBlend >= 1) return;
      if (atmo.wBlend < 1) {
        // commit the currently visible blend as the new 'from' snapshot
        atmo.wFrom = atmo.weatherShownDef ? atmo.weatherShownDef : atmo.wFrom;
      } else {
        atmo.wFrom = atmo.wTo;
      }
      atmo.weatherTo = id;
      atmo.wTo = WEATHERS[id];
      atmo.wBlend = 0;
      atmo.weatherShownDef = atmo.wTo;
      atmo.weatherShown = id;
    }

    function setWeather(id, opts) {
      opts = opts || {};
      if (!WEATHERS[id] || id === 'spectral') return false;
      atmo.manualWeather = opts.auto ? null : id;
      if (atmo.forced) return false; // queued: takes effect once the ghost ship leaves
      startWeatherTransition(id);
      atmo.autoWeatherT = opts.auto ? (38 + Math.random() * 22) : 52;
      return true;
    }

    function cycleWeather() {
      if (atmo.forced) return null;
      const cur = atmo.weatherTo;
      const idx = WEATHER_ORDER.indexOf(cur);
      const next = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
      setWeather(next, {});
      return WEATHERS[next];
    }

    function timeAnchorIndexFor(tod) {
      // next anchor strictly ahead (cyclic)
      for (let i = 0; i < ANCHORS.length; i++) {
        if (ANCHORS[i] > tod + 0.035) return i;
      }
      return 0;
    }

    function cycleTime() {
      const base = atmo.todTween ? atmo.todTween.target : atmo.tod;
      const idx = timeAnchorIndexFor(base);
      const target = ANCHORS[idx];
      const delta = (target - base + 1) % 1 || 1;
      atmo.todTween = { start: base, target, delta, t: 0, dur: clamp(1.3 + delta * 4.4, 1.8, 4.6) };
      return TIME_LABELS[phaseIdFor(target)];
    }

    function setTime(tod, instant) {
      tod = ((tod % 1) + 1) % 1;
      if (instant) { atmo.tod = tod; atmo.todTween = null; }
      else {
        const delta = (tod - atmo.tod + 1) % 1;
        atmo.todTween = { start: atmo.tod, target: tod, delta, t: 0, dur: clamp(1.3 + delta * 4.4, 1.8, 4.6) };
      }
    }

    function onChange(fn) { if (typeof fn === 'function') atmo.listeners.push(fn); }

    function update(dt, forced) {
      dt = clamp(dt || 0, 0, 0.08);
      forced = !!forced;
      atmo.forced = forced;

      // -- time progression --
      if (atmo.todTween) {
        const tw = atmo.todTween;
        tw.t += dt;
        const k = smoothstep(0, 1, clamp(tw.t / tw.dur, 0, 1));
        atmo.tod = (tw.start + tw.delta * k) % 1;
        if (tw.t >= tw.dur) { atmo.tod = tw.target % 1; atmo.todTween = null; }
      } else if (!forced) {
        atmo.tod = (atmo.tod + dt / TOD_PERIOD) % 1;
      }

      // -- automatic weather cycling --
      if (!forced) {
        atmo.autoWeatherT -= dt;
        if (atmo.autoWeatherT <= 0) {
          const next = pickAutoWeather(atmo.weatherTo);
          atmo.manualWeather = null;
          startWeatherTransition(next);
          atmo.autoWeatherT = 38 + Math.random() * 22;
        }
      }

      // -- weather blend --
      if (atmo.wBlend < 1) atmo.wBlend = Math.min(1, atmo.wBlend + dt / atmo.wTransitionDur);

      // -- base env + weather graders --
      const base = sampleTime(atmo.tod);
      const wFrom = atmo.wFrom, wTo = atmo.wTo;
      const wK = smoothstep(0, 1, atmo.wBlend);
      let env = applyWeather(base, wK >= 1 ? wTo : wFrom);
      if (wK < 1 && wFrom !== wTo) {
        const envB = applyWeather(base, wTo);
        env = mixEnv(env, envB, wK);
      }
      if (wK >= 1) atmo.weatherShown = wTo.id;

      // -- Flying Dutchman spectral lock --
      let spectralEnv = null;
      if (forced) {
        spectralEnv = applyWeather(SPECTRAL, WEATHERS.spectral);
        atmo.forceBlend = Math.min(1, atmo.forceBlend + dt * 0.62);
      } else {
        atmo.forceBlend = Math.max(0, atmo.forceBlend - dt * 0.5);
      }
      if (atmo.forceBlend > 0.001 && spectralEnv) {
        const fb = smoothstep(0, 1, atmo.forceBlend);
        env = mixEnv(env, spectralEnv, fb);
        env.spectral = fb > 0.5;
      }

      // -- lightning simulation --
      const amp = env.lightningAmp || 0;
      if (amp > 0.02) {
        atmo.nextBolt -= dt * (0.45 + amp * 1.25);
        if (atmo.nextBolt <= 0 && atmo.flashT <= 0) {
          atmo.nextBolt = 5.5 + Math.random() * 8.0;
          atmo.flashT = 0.46; atmo.flashSeed = Math.random() * 1000; atmo.flashAmp = amp * (0.75 + Math.random() * 0.45);
          atmo.bolt = {
            x: 8 + Math.random() * 84, y: 6 + Math.random() * 26,
            scale: 0.75 + Math.random() * 0.65, flip: Math.random() < 0.5 ? -1 : 1,
            seed: Math.floor(Math.random() * 99999), life: 0.42, max: 0.42, color: env.spectral ? 'green' : 'blue'
          };
        }
      }
      let flash = 0;
      if (atmo.flashT > 0) {
        atmo.flashT = Math.max(0, atmo.flashT - dt);
        const k = atmo.flashT / 0.46;
        const pulse = (Math.sin(k * 46 + atmo.flashSeed) > 0.1 ? 1 : 0.22) * Math.pow(k, 0.55);
        flash = atmo.flashAmp * pulse;
      }
      if (atmo.bolt) {
        atmo.bolt.life -= dt;
        if (atmo.bolt.life <= 0) atmo.bolt = null;
      }
      atmo.flash = flash;
      env.lightningFlash = flash * 0.85;

      // -- write UI info --
      const info = atmo.info;
      const prev = { phaseId: info.phaseId, weatherId: info.weatherId, forced: info.forced };
      const tod = atmo.tod;
      const hours = (tod * 24) % 24;
      const hh = Math.floor(hours), mm = Math.floor((hours - hh) * 60);
      info.tod = tod;
      info.clock = String(hh).padStart(2, '0') + ':' + String(mm).padStart(2, '0');
      const forcedNow = forced && atmo.forceBlend > 0.42;
      info.forced = forced;
      info.locked = forcedNow;
      const pid = forcedNow ? 'haunted' : phaseIdFor(tod);
      const lab = TIME_LABELS[pid];
      info.phaseId = pid; info.phaseName = lab.name; info.phaseEn = lab.en; info.phaseIcon = lab.icon;
      const wdef = forcedNow ? WEATHERS.spectral : (atmo.weatherShownDef || WEATHERS[atmo.weatherTo]);
      info.weatherId = wdef.id; info.weatherName = wdef.name; info.weatherEn = wdef.en;
      info.weatherIcon = wdef.icon; info.weatherDesc = wdef.desc;
      info.transitioning = atmo.wBlend < 1 || (atmo.forceBlend > 0 && atmo.forceBlend < 1) || !!atmo.todTween;
      if (prev.phaseId !== info.phaseId || prev.weatherId !== info.weatherId) {
        for (const fn of atmo.listeners) { try { fn(info, atmo); } catch (err) { /* ignore */ } }
      }

      env.spectral = env.spectral || false;
      env.phaseId = info.phaseId;
      env.clock = info.clock;
      atmo.env = env;
      return env;
    }

    atmo.update = update;
    atmo.cycleTime = cycleTime;
    atmo.cycleWeather = cycleWeather;
    atmo.setWeather = setWeather;
    atmo.setTime = setTime;
    atmo.onChange = onChange;
    atmo.WEATHERS = WEATHERS;
    atmo.TIME_LABELS = TIME_LABELS;
    atmo.WEATHER_ORDER = WEATHER_ORDER;
    atmo.setForcedInstant = function (v) { atmo.forceBlend = v ? 1 : 0; };
    return atmo;
  }

  AM.Atmosphere = {
    create,
    WEATHERS,
    WEATHER_ORDER,
    TIME_LABELS,
    presets: { NIGHT, DAWN, DAY, AFTERNOON, SUNSET, DUSK, SPECTRAL }
  };
})();
