/* ══════════════════════════════════════════════════════════════
   Air Mail · world.js
   Sky dressing: low-poly cloud sea, drifting clouds, floating
   balloons, birds, soft mist wisps, and the giant sky wreckage.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  const {
    V, M, clamp, lerp, smoothstep, hash2, rng, hex, mixC, vary,
    MeshBuilder, addCylinder, addCone, addRope, addBox, addDisc,
    addTorus, addBlob, PI, TAU
  } = AM;
  const C = hex;

  /* ══════════════════════════════════════════════════════════
     低多边形云团
     ══════════════════════════════════════════════════════════ */

  const CLOUD_TOP = C('#fff6e8');
  const CLOUD_MID = C('#f3ddd4');
  const CLOUD_BOT = C('#a588c9');
  const CLOUD_SHADE = C('#7b65ad');

  function buildCloudMesh(gl, seed, detail) {
    const r = rng(seed);
    const mb = new MeshBuilder();
    // 归一化尺寸：约 4 单位长、1.6 单位高
    const blobs = [
      { x: 0.0, y: 0.26, z: 0.0, rx: 0.95, ry: 0.66, rz: 0.82 },
      { x: -0.82, y: 0.05, z: 0.12, rx: 0.62, ry: 0.45, rz: 0.58 },
      { x: 0.86, y: 0.08, z: -0.08, rx: 0.66, ry: 0.47, rz: 0.6 },
      { x: -0.32, y: 0.5, z: -0.18, rx: 0.5, ry: 0.42, rz: 0.48 },
      { x: 0.34, y: 0.46, z: 0.2, rx: 0.52, ry: 0.4, rz: 0.5 }
    ];
    const extra = 1 + Math.floor(r() * 2);
    for (let i = 0; i < extra; i++) {
      blobs.push({
        x: (r() - 0.5) * 1.9, y: 0.14 + r() * 0.2, z: (r() - 0.5) * 0.7,
        rx: 0.38 + r() * 0.2, ry: 0.28 + r() * 0.14, rz: 0.36 + r() * 0.16
      });
    }
    for (let bi = 0; bi < blobs.length; bi++) {
      const b = blobs[bi];
      const cTop = mixC(CLOUD_MID, CLOUD_TOP, 0.55 + r() * 0.45);
      const cBot = mixC(CLOUD_SHADE, CLOUD_BOT, 0.35 + r() * 0.6);
      addBlob(
        mb, b.x, b.y, b.z, b.rx, b.ry, b.rz, detail, seed * 31 + bi * 97, 0.085,
        (n, fi) => {
          const t = clamp(n[1] * 0.5 + 0.5 + 0.16, 0, 1);
          const c = mixC(cBot, cTop, smoothstep(0.16, 0.84, t));
          const h = (hash2(fi, bi + seed, 5) - 0.5) * 0.10;
          return vary(c, h);
        },
        0, true
      );
    }
    return mb.build(gl);
  }

  function createCloudMeshes(gl) {
    const detail1 = [], detail0 = [];
    for (let i = 0; i < 6; i++) detail1.push(buildCloudMesh(gl, 101 + i * 17, 1));
    for (let i = 0; i < 4; i++) detail0.push(buildCloudMesh(gl, 307 + i * 23, 0));
    return { detail1, detail0 };
  }

  /* ══════════════════════════════════════════════════════════
     软雾云丝（公告板）
     ══════════════════════════════════════════════════════════ */

  function createWisps() {
    const warm = C('#ffe6cc'), cream = C('#fff0dd'), lilac = C('#ecd0e6'), cool = C('#d9bfe4'), peach = C('#ffd4b0');
    return [
      // 云海上的软层
      { pos: [7, -6.3, 7.5], size: 15, cell: 3, color: mixC(cream, lilac, 0.25), alpha: 0.28, rot: 0.2, spin: 0.002, pulse: 0.04, speed: 0.21, phase: 0.2 },
      { pos: [-9, -6.1, 10], size: 17, cell: 2, color: mixC(lilac, cool, 0.3), alpha: 0.27, rot: -0.15, spin: -0.002, pulse: 0.05, speed: 0.17, phase: 1.1 },
      { pos: [14, -6.4, -7], size: 19, cell: 2, color: mixC(peach, lilac, 0.4), alpha: 0.26, rot: 0.1, spin: 0.002, pulse: 0.04, speed: 0.19, phase: 2.5 },
      { pos: [-14, -6.2, -10], size: 20, cell: 3, color: mixC(lilac, cool, 0.25), alpha: 0.27, rot: 0.3, spin: 0.0015, pulse: 0.05, speed: 0.22, phase: 3.2 },
      { pos: [2, -6.8, -16], size: 18, cell: 2, color: mixC(cream, peach, 0.4), alpha: 0.25, rot: -0.25, spin: -0.0015, pulse: 0.04, speed: 0.18, phase: 4.0 },
      // 远处岛屿与残骸脚下的云雾
      { pos: [16, -2.5, -52], size: 30, cell: 2, color: mixC(cream, peach, 0.35), alpha: 0.30, rot: 0.1, spin: 0.001, pulse: 0.05, speed: 0.15, phase: 0.7 },
      { pos: [-2, -4.5, -58], size: 34, cell: 3, color: mixC(peach, lilac, 0.45), alpha: 0.26, rot: 0.25, spin: -0.001, pulse: 0.04, speed: 0.13, phase: 1.9 },
      { pos: [-30, -3.0, -42], size: 30, cell: 2, color: mixC(peach, warm, 0.4), alpha: 0.32, rot: -0.1, spin: 0.001, pulse: 0.05, speed: 0.16, phase: 2.8 },
      { pos: [-52, -5.5, -26], size: 34, cell: 3, color: mixC(lilac, cool, 0.35), alpha: 0.26, rot: 0.2, spin: -0.001, pulse: 0.04, speed: 0.12, phase: 3.9 },
      { pos: [36, 1.0, -48], size: 28, cell: 2, color: mixC(cream, lilac, 0.35), alpha: 0.24, rot: -0.2, spin: 0.0012, pulse: 0.04, speed: 0.14, phase: 5.0 },
      // 另一侧的远景云带
      { pos: [-44, 1.5, 46], size: 36, cell: 2, color: mixC(lilac, cool, 0.25), alpha: 0.24, rot: 0.15, spin: 0.001, pulse: 0.04, speed: 0.13, phase: 0.3 },
      { pos: [46, 2.0, 22], size: 30, cell: 3, color: mixC(cream, lilac, 0.4), alpha: 0.24, rot: -0.1, spin: -0.001, pulse: 0.04, speed: 0.15, phase: 1.5 },
      { pos: [8, -1.5, 44], size: 34, cell: 2, color: mixC(peach, lilac, 0.4), alpha: 0.24, rot: 0.08, spin: 0.001, pulse: 0.04, speed: 0.12, phase: 2.2 },
      { pos: [-24, 0.5, 38], size: 32, cell: 3, color: mixC(lilac, cool, 0.3), alpha: 0.22, rot: -0.22, spin: 0.0012, pulse: 0.04, speed: 0.14, phase: 3.6 }
    ];
  }

  /* ══════════════════════════════════════════════════════════
     热气球
     ══════════════════════════════════════════════════════════ */

  function buildBalloonMesh(gl, seed) {
    const mb = new MeshBuilder();
    const cols = [
      [C('#e27a3d'), C('#f3a35a')],
      [C('#f2e0c0'), C('#e7cda9')],
      [C('#74447f'), C('#9360a2')]
    ];
    const colFn = (n) => {
      const ang = Math.atan2(n[2], n[0]);
      const idx = Math.floor(((ang + PI) / TAU) * 9 + seed) % 3;
      const pair = cols[(idx + 3) % 3];
      return mixC(pair[0], pair[1], clamp(n[1] * 0.5 + 0.5, 0, 1));
    };
    addBlob(mb, 0, 0, 0, 1.75, 2.05, 1.75, 1, seed + 7, 0.035, colFn);
    // 气球下口
    addCylinder(mb, [0, -1.92, 0], [0, -2.35, 0], 0.72, 0.46, 8, C('#5c3b52'), { capB: false });
    // 吊篮
    addBox(mb, 0, -3.85, 0, 0.86, 0.72, 0.86, C('#8a5a3a'), { colors: { top: C('#a56f46'), bottom: C('#5f3a2d') } });
    addBox(mb, 0, -3.48, 0, 0.94, 0.1, 0.94, C('#4b2e36'));
    const rope = C('#3d2a3a');
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      addRope(mb, [sx * 0.4, -3.5, sz * 0.4], [sx * 0.42, -2.34, sz * 0.42], 0.025, rope);
    }
    // 小旗
    addBox(mb, 0.32, -0.4, 0, 0.55, 0.34, 0.03, C('#e27a3d'), { rz: 0.15 });
    return mb.build(gl);
  }

  function createBalloons(gl) {
    const meshes = [0, 1, 2].map((i) => buildBalloonMesh(gl, i * 3 + 2));
    return [
      { mesh: meshes[0], pos: [-3.5, 13.5, -52], scale: 1.05, rot: 0.4, bob: 0.45, phase: 0.2 },
      { mesh: meshes[1], pos: [45, 11.0, 30], scale: 0.95, rot: 1.7, bob: 0.4, phase: 1.4 },
      { mesh: meshes[2], pos: [-58, 17.0, 8], scale: 1.15, rot: 2.6, bob: 0.5, phase: 2.8 },
      { mesh: meshes[0], pos: [38, 13.0, -24], scale: 0.82, rot: -0.8, bob: 0.35, phase: 3.6 }
    ];
  }

  /* ══════════════════════════════════════════════════════════
     飞鸟（低多边形剪影）
     ══════════════════════════════════════════════════════════ */

  function createBirds(gl) {
    const flocks = [
      { center: [11, 12.5, -50], radius: 9, speed: 0.13, dir: 1, ySwing: 1.8, count: 6, seed: 3 },
      { center: [-36, 15.5, -43], radius: 11, speed: 0.1, dir: -1, ySwing: 2.2, count: 5, seed: 11 }
    ];
    const birds = [];
    flocks.forEach((f, fi) => {
      const r = rng(f.seed * 19);
      for (let i = 0; i < f.count; i++) {
        birds.push({
          flock: f,
          phase: (i / f.count) * TAU + r() * 0.5,
          radOff: (r() - 0.5) * 3.4,
          yOff: (r() - 0.5) * 2.2,
          size: 0.8 + r() * 0.45,
          flap: 4.2 + r() * 2.0,
          flapPhase: r() * TAU
        });
      }
    });
    const maxCount = birds.length * 4 * 3;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, maxCount * 10 * 4, gl.DYNAMIC_DRAW);
    const col = C('#33243e');
    const col2 = C('#453153');

    function update(t) {
      const mb = new MeshBuilder();
      for (const b of birds) {
        const f = b.flock;
        const ang = b.phase + t * f.speed * f.dir;
        const rad = f.radius + b.radOff + Math.sin(t * 0.23 + b.phase) * 1.2;
        const cx = f.center[0] + Math.cos(ang) * rad;
        const cz = f.center[2] + Math.sin(ang) * rad;
        const cy = f.center[1] + b.yOff + Math.sin(t * 0.5 + b.phase * 2.0) * f.ySwing * 0.45;
        // 航向切向
        const tx = -Math.sin(ang) * f.dir, tz = Math.cos(ang) * f.dir;
        const side = [-tz, 0, tx];
        const flap = Math.sin(t * b.flap + b.flapPhase);
        const glide = 0.55 + 0.45 * Math.sin(t * 0.31 + b.flapPhase * 1.3);
        const wingUp = flap * 0.55 * glide + 0.12;
        const s = b.size;
        const body = [cx, cy, cz];
        // 两片三角翼：前缘沿航向
        const fwd = [tx * s * 0.85, 0, tz * s * 0.85];
        const back = [-tx * s * 0.5, 0, -tz * s * 0.5];
        const tipL = [cx + side[0] * s * 1.55, cy + wingUp * s * 1.25, cz + side[2] * s * 1.55];
        const tipR = [cx - side[0] * s * 1.55, cy + wingUp * s * 1.25, cz - side[2] * s * 1.55];
        const front = V.add(body, fwd), rear = V.add(body, back);
        // 左翼、右翼
        mb.tri(rear, front, tipL, col);
        mb.tri(rear, tipR, front, col2);
        // 身体
        const mid = [cx - tx * s * 0.1, cy + 0.02, cz - tz * s * 0.1];
        const tail = [cx - tx * s * 0.95, cy + 0.03, cz - tz * s * 0.95];
        mb.tri(front, tail, [mid[0] + side[0] * 0.16, mid[1], mid[2] + side[2] * 0.16], col);
        mb.tri(front, [mid[0] - side[0] * 0.16, mid[1], mid[2] - side[2] * 0.16], tail, col);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(mb.data));
      return mb.count;
    }

    return { buffer, update, maxCount };
  }

  /* ══════════════════════════════════════════════════════════
     巨型齿轮与机械残骸
     ══════════════════════════════════════════════════════════ */

  function buildGearMesh(gl, o) {
    const mb = new MeshBuilder();
    const R = o.R, teeth = o.teeth, T = o.thick;
    const rRoot = R * 0.795, rIn = R * 0.57, rHub = R * 0.255;
    const outer = [], inner = [];
    const step = TAU / teeth;
    const phase = o.phase || 0;
    const missing = o.missing || [];
    for (let i = 0; i < teeth; i++) {
      const base = (i + phase) * step;
      const mis = missing.indexOf(i) >= 0;
      const fr = [-0.27, -0.125, 0.125, 0.27];
      for (let k = 0; k < 4; k++) {
        const ang = base + fr[k] * step;
        const tip = (k === 1 || k === 2) && !mis;
        const rad = tip ? R : rRoot;
        outer.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad, tip, tooth: i });
        const rin = rIn + (Math.sin(i * 2.3 + k * 1.7) * R * 0.012);
        inner.push({ x: Math.cos(ang) * rin, y: Math.sin(ang) * rin });
      }
    }
    const n = outer.length;
    const zf = T * 0.5, zb = -T * 0.5;
    const rimA = C(o.rimCol || '#a85f36');
    const rimB = C(o.rimCol2 || '#8d4a32');
    const tipA = C(o.tipCol || '#d9974f');
    const tipB = C(o.tipCol2 || '#c07a3f');
    const innerCol = C(o.innerCol || '#5f3c40');
    const darkCol = C(o.darkCol || '#3c2838');
    const patina = C(o.patina || '#4f8a84');

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const a = outer[i], b = outer[j], c = inner[j], d = inner[i];
      const isTip = a.tip || b.tip;
      const pat = hash2(i, 3, o.seed || 1) > 0.76;
      const baseCol = isTip ? (pat ? patina : (i % 2 ? tipA : tipB)) : (pat ? mixC(patina, rimA, 0.5) : (i % 3 === 0 ? rimB : rimA));
      const fcol1 = vary(baseCol, isTip ? 0.015 : -0.02);
      const fcol2 = vary(baseCol, isTip ? -0.025 : 0.015);
      const zfVal = zf + (a.tip || b.tip ? T * 0.05 : 0) * Math.sin(i * 1.7);
      // 正面
      mb.tri([a.x, a.y, zfVal], [b.x, b.y, zfVal], [c.x, c.y, zf], fcol1);
      mb.tri([a.x, a.y, zfVal], [c.x, c.y, zf], [d.x, d.y, zf], fcol2);
      // 背面
      mb.tri([a.x, a.y, -zfVal], [c.x, c.y, -zf], [b.x, b.y, -zfVal], rimB);
      mb.tri([a.x, a.y, -zfVal], [d.x, d.y, -zf], [c.x, c.y, -zf], innerCol);
      // 外缘厚度
      const wallA = isTip ? (pat ? patina : tipA) : rimB;
      const wallB = vary(wallA, -0.04);
      mb.quad([a.x, a.y, zfVal], [b.x, b.y, zfVal], [b.x, b.y, -zfVal], [a.x, a.y, -zfVal], wallA, 0, wallB);
      // 内缘
      mb.quad([d.x, d.y, zf], [c.x, c.y, zf], [c.x, c.y, -zf], [d.x, d.y, -zf], darkCol, 0, innerCol);
    }

    // 轮辐
    const spokes = o.spokes || 6;
    const spColA = C(o.spokeCol || '#7f4a36');
    const spColB = C(o.spokeCol2 || '#96593c');
    const spPat = C(o.spokePatina || '#487b7a');
    for (let k = 0; k < spokes; k++) {
      const ang = (k / spokes) * TAU + (o.spokePhase || 0) + 0.26;
      const tmp = new MeshBuilder();
      const len = rIn - rHub + R * 0.08;
      const cx = rHub + len * 0.5 - R * 0.03;
      const col = (k === 1 || hash2(k, 7, o.seed || 2) > 0.78) ? spPat : (k % 2 ? spColA : spColB);
      addBox(tmp, cx, 0, 0, len, R * 0.115, T * 0.6, col, { colors: { top: vary(col, 0.04), bottom: vary(col, -0.04), side: vary(col, 0.015) } });
      // 轮辐上的铆钉块
      addBox(tmp, cx + len * 0.28, 0, T * 0.3, R * 0.055, R * 0.16, T * 0.08, tipA);
      addBox(tmp, cx - len * 0.28, 0, T * 0.3, R * 0.055, R * 0.16, T * 0.08, tipB);
      mb.addBuilder(tmp, M.rz(ang));
    }

    // 轮毂
    const hubCol = C(o.hubCol || '#c98a4b');
    const hubDark = C(o.hubDark || '#82502f');
    addCylinder(mb, [0, 0, -T * 0.78], [0, 0, T * 0.78], rHub, rHub * 0.96, 10, hubCol, { palette: [hubCol, hubDark, tipA, hubDark], capColA: darkCol, capColB: hubCol });
    for (const s of [1, -1]) {
      addDisc(mb, [0, 0, s * (T * 0.782)], [0, 0, s], rHub * 0.46, 10, C('#2a1a2e'));
      addTorus(mb, [0, 0, s * (T * 0.76)], [0, 0, 1], rHub * 0.7, R * 0.018, 10, 4, tipB);
      // 小铆钉
      for (let k = 0; k < 8; k++) {
        const a = k / 8 * TAU;
        addBox(mb, Math.cos(a) * rHub * 0.86, Math.sin(a) * rHub * 0.86, s * (T * 0.77), R * 0.035, R * 0.035, T * 0.08, tipA);
      }
    }
    return mb.build(gl);
  }

  function buildWreckBody(gl) {
    const mb = new MeshBuilder();
    const hullPal = [C('#7a3f2c'), C('#8f4a30'), C('#5e3434'), C('#86452e'), C('#69383a'), C('#9b5435'), C('#703a30')];
    const iron = [C('#3c263c'), C('#48304a'), C('#302036')];
    const brassRust = [C('#9c6136'), C('#834c32'), C('#c07f43'), C('#6b3d2f')];
    const dark = C('#211525');

    // 主锅炉 / 残破气囊舱
    addCylinder(mb, [-5.6, 0, 0], [5.8, 0, 0], 4.0, 3.7, 10, hullPal[0], { palette: hullPal, capColA: dark, capColB: hullPal[1] });
    addCylinder(mb, [5.8, 0, 0], [8.4, 0.2, 0], 3.7, 1.0, 10, hullPal[3], { palette: hullPal, capA: false, capColB: C('#2b1c31') });
    addDisc(mb, [-5.64, 0, 0], [-1, 0, 0], 3.1, 9, C('#1d1325'));
    addTorus(mb, [-5.62, 0, 0], [-1, 0, 0], 3.82, 0.28, 10, 5, brassRust[0], { colB: brassRust[2] });
    // 加强箍带
    for (let i = 0; i < 5; i++) {
      const x = -4.2 + i * 2.35;
      const r = lerp(4.05, 3.8, (x + 5.6) / 11.4) + 0.14;
      const pal = i % 2 ? [brassRust[0], brassRust[1], brassRust[2], brassRust[1]] : [iron[0], iron[1], iron[0], iron[2]];
      addCylinder(mb, [x - 0.24, 0, 0], [x + 0.24, 0, 0], r, r, 10, pal[0], { palette: pal, capA: false, capB: false });
    }
    // 舷窗
    [-3.2, -1.2, 0.8, 2.8, 4.6].forEach((x, i) => {
      const rr = lerp(4.0, 3.7, (x + 5.6) / 11.4);
      const y = 0.95, z = Math.sqrt(Math.max(rr * rr - y * y, 0)) + 0.05;
      addCylinder(mb, [x, y, z - 0.12], [x, y, z + 0.16], 0.58, 0.58, 8, brassRust[0], { palette: [brassRust[0], brassRust[2], brassRust[1]], capA: false });
      const lit = (i === 2 || i === 3);
      addDisc(mb, [x, y, z + 0.17], [0, 0, 1], 0.36, 8, lit ? C('#ffd27c') : C('#1e1428'), { glow: lit ? 1.45 : 0 });
      addTorus(mb, [x, y, z + 0.17], [0, 0, 1], 0.4, 0.07, 8, 4, brassRust[2]);
    });

    // 龙骨肋拱
    function addRib(x, fromA, toA, heightScale, seed) {
      const segs = 7;
      let prev = null;
      for (let k = 0; k <= segs; k++) {
        const a = lerp(fromA, toA, k / segs);
        const y = Math.sin(a) * 5.6 * heightScale - 1.1;
        const z = Math.cos(a) * 4.55;
        const p = [x + Math.sin(a * 1.3 + seed) * 0.25, y, z];
        if (prev) {
          addCylinder(mb, prev, p, 0.3, 0.28, 5, iron[(k + seed) % 3], { palette: [iron[0], iron[1], iron[2], brassRust[1]], capA: false, capB: false });
          if (k === 3 && seed % 2 === 1) addTorus(mb, p, V.norm(V.sub(p, prev)), 0.42, 0.08, 7, 4, brassRust[2]);
        }
        prev = p;
      }
    }
    addRib(-3.0, 0.05, PI - 0.08, 1.0, 1);
    addRib(-0.6, 0.12, PI - 0.58, 1.04, 2);
    addRib(1.8, 0.4, PI - 0.03, 0.98, 3);
    addRib(3.75, 0.0, 1.22, 0.92, 4);
    addRib(3.1, 2.05, 2.85, 0.95, 5);

    // 脊梁与折断的桅杆
    addCylinder(mb, [-4.3, 4.55, 0], [1.6, 5.1, 0], 0.35, 0.27, 6, iron[0], { palette: iron });
    addCylinder(mb, [1.6, 5.1, 0], [3.4, 5.9, 0.3], 0.27, 0.19, 6, iron[1], { palette: iron });
    addCylinder(mb, [2.2, 5.2, 0.1], [4.2, 8.2, -0.4], 0.22, 0.12, 6, brassRust[1], { palette: brassRust });
    addTorus(mb, [4.25, 8.3, -0.42], V.norm([0.55, 0.78, -0.15]), 0.7, 0.15, 8, 4, brassRust[0]);
    addRope(mb, [4.2, 8.2, -0.4], [6.7, 4.8, -2.6], 0.06, C('#3a2a3a'));
    addRope(mb, [4.2, 8.2, -0.4], [5.5, 3.4, 2.6], 0.06, C('#3a2a3a'));
    addRope(mb, [4.2, 8.2, -0.4], [-2.4, 5.0, 0.6], 0.055, C('#3a2a3a'));

    // 残破帆布
    const cloth = [C('#7a4d7b'), C('#c0948e'), C('#5f3e73'), C('#d0a58e')];
    mb.quad([-0.9, 2.6, 4.22], [-0.32, 2.2, 4.22], [-0.52, 0.72, 4.6], [-1.35, 1.22, 4.5], cloth[0], 0, cloth[1]);
    mb.quad([-3.2, 1.6, 4.1], [-2.8, 1.4, 4.3], [-3.1, -0.2, 4.4], [-3.55, 0.5, 4.3], cloth[2], 0, cloth[0]);
    mb.quad([0.1, 4.1, 2.7], [0.6, 3.8, 2.4], [0.45, 2.6, 3.2], [-0.1, 3.0, 3.3], cloth[1], 0, cloth[3]);

    // 货舱侧的粗管道
    function addPipe(points, r, pal) {
      for (let i = 0; i < points.length - 1; i++) addCylinder(mb, points[i], points[i + 1], r, r, 6, pal[i % pal.length], { palette: pal });
      for (let i = 1; i < points.length - 1; i++) {
        addBlob(mb, points[i][0], points[i][1], points[i][2], r * 1.22, r * 1.22, r * 1.22, 0, 70 + i, 0.05, () => pal[1], 0);
      }
    }
    addPipe([[2.0, -1.2, 3.6], [2.0, -2.5, 4.9], [2.0, -2.7, 6.4], [2.3, -1.8, 6.8]], 0.36, [brassRust[0], brassRust[1], brassRust[2]]);
    addPipe([[-2.4, 1.7, 3.4], [-2.4, 3.4, 4.2], [-3.1, 4.1, 4.9], [-4.0, 4.4, 5.0]], 0.3, [iron[0], brassRust[2], iron[1]]);
    addTorus(mb, [-4.0, 4.4, 5.0], V.norm([0.75, 0.3, 0.1]), 0.42, 0.13, 8, 4, brassRust[2]);

    // 垂链与铁锚
    {
      const cx = 4.4, cz = 3.05;
      const y = -1.8;
      addCylinder(mb, [cx, y + 0.25, cz - 0.45], [cx, y, cz], 0.2, 0.16, 5, iron[0]);
      for (let k = 0; k < 6; k++) {
        const cy = y - 0.32 - k * 0.62;
        addTorus(mb, [cx, cy, cz + (k % 2 ? 0.07 : -0.07)], k % 2 ? [1, 0, 0] : [0, 0, 1], 0.29, 0.085, 7, 4, k % 2 ? iron[0] : iron[1], { colB: brassRust[1] });
      }
      const ay = y - 0.42 - 6 * 0.62;
      addCylinder(mb, [cx, ay + 0.6, cz], [cx, ay - 2.2, cz], 0.17, 0.14, 5, iron[0], { palette: iron });
      addCylinder(mb, [cx - 1.15, ay - 0.35, cz], [cx + 1.15, ay - 0.35, cz], 0.14, 0.14, 5, iron[1], { palette: iron });
      addTorus(mb, [cx, ay + 0.78, cz], [0, 0, 1], 0.36, 0.1, 8, 4, brassRust[0]);
      addCylinder(mb, [cx - 1.15, ay - 0.35, cz], [cx - 1.55, ay + 0.35, cz], 0.16, 0.07, 5, brassRust[1]);
      addCylinder(mb, [cx + 1.15, ay - 0.35, cz], [cx + 1.55, ay + 0.35, cz], 0.16, 0.07, 5, brassRust[1]);
    }

    // 船尾折断的巨型螺旋桨
    {
      addCylinder(mb, [-5.4, 0, 0], [-8.3, -0.2, 0], 0.55, 0.42, 6, iron[0], { palette: iron });
      addCylinder(mb, [-8.3, -0.2, 0], [-9.1, -0.25, 0], 1.05, 0.85, 8, brassRust[1], { palette: [brassRust[1], brassRust[2], brassRust[0]] });
      const blades = [[0.2, 7.4, 2.4, 0.38, false, 0], [2.15, 7.0, 2.5, 0.36, false, 1], [4.2, 3.4, 2.0, 0.32, true, 2]];
      for (const [ang, len, wid, th, bent, bcol] of blades) {
        const tmp = new MeshBuilder();
        const pal = bcol === 2 ? [C('#4e7a7e'), C('#5f918e'), C('#3f666e')] : [C('#70483a'), C('#8c5a42'), C('#5c3b36')];
        addBox(tmp, 0, len / 2 + 0.5, 0, th, len, wid, pal[0], { ry: 0.42, rx: bent ? 0.5 : 0.06, colors: { top: pal[1], bottom: pal[2], side: pal[0] } });
        addBox(tmp, 0.1, len - 0.1, 0, th + 0.02, 0.7, wid * 0.82, brassRust[2], { ry: 0.42, rx: bent ? 0.5 : 0.06 });
        mb.addBuilder(tmp, M.rx(ang));
      }
      addCone(mb, [-9.1, -0.25, 0], [-10.1, -0.28, 0], 0.85, 8, brassRust[0]);
    }

    return mb.build(gl);
  }

  /* 一个完整的残骸实例：本体 + 两个缓慢转动的齿轮 */
  function createWreck(gl, opts) {
    const body = opts.body || buildWreckBody(gl);
    const gear1 = buildGearMesh(gl, {
      R: 6.2, teeth: 14, thick: 1.1, spokes: 6, seed: 5, phase: 0.05,
      rimCol: '#8f4f32', rimCol2: '#703b30', tipCol: '#c07c40', tipCol2: '#9f5f36',
      innerCol: '#4e3240', darkCol: '#2e2034', patina: '#467a76',
      hubCol: '#b0763f', hubDark: '#6b422c'
    });
    const gear2 = buildGearMesh(gl, {
      R: 3.5, teeth: 10, thick: 0.86, spokes: 5, seed: 9, phase: 0.3, missing: [3, 7],
      rimCol: '#844a33', rimCol2: '#673932', tipCol: '#b3733d', tipCol2: '#935733',
      innerCol: '#4a3040', darkCol: '#2b1e33', patina: '#4a7a76',
      hubCol: '#a56c3d', hubDark: '#623d2b'
    });
    const g1c = [1.3, 0.7, 5.15];
    const g2c = [1.3 + 8.25 * Math.cos(2.705), 0.7 + 8.25 * Math.sin(2.705), 5.45];
    return {
      body,
      moving: [
        { mesh: gear1, center: g1c, angle0: 0.12, speed: 0.032 },
        { mesh: gear2, center: g2c, angle0: 0.62, speed: -0.0448 }
      ],
      emitters: [[-4.05, 4.52, 5.05]],
      glows: [
        { local: [0.8, 0.95, 4.25], size: 1.9, color: C('#ffb45e'), alpha: 0.46, flicker: 0.12, phase: 0.4 },
        { local: [2.8, 0.95, 4.1], size: 1.8, color: C('#ffb45e'), alpha: 0.4, flicker: 0.1, phase: 2.1 }
      ]
    };
  }

  /* 较小的残骸碎块，分布在不同方位供 360° 环视时发现 */
  function buildDebrisBody(gl, seed) {
    const mb = new MeshBuilder();
    const pal = [C('#8b4c35'), C('#9d5738'), C('#73423c'), C('#a75f3b'), C('#7c463b')];
    const iron = [C('#4b3045'), C('#563852'), C('#3f2a40')];
    const brass = [C('#b9783f'), C('#d1904e'), C('#9c5f36')];
    const dark = C('#231628');
    // 断裂的舱段
    addCylinder(mb, [-4.6, -0.4, -1.2], [4.6, 0.2, -1.2], 2.7, 2.3, 9, pal[0], { palette: pal, capColA: dark, capColB: dark });
    addCylinder(mb, [-3.4, -0.32, -1.2], [-2.9, -0.3, -1.2], 2.85, 2.85, 9, brass[0], { palette: [brass[0], brass[1], brass[2]], capA: false, capB: false });
    addCylinder(mb, [0.2, -0.14, -1.2], [0.7, -0.12, -1.2], 2.62, 2.62, 9, iron[0], { palette: iron, capA: false, capB: false });
    addCylinder(mb, [3.4, 0.14, -1.2], [3.85, 0.16, -1.2], 2.48, 2.48, 9, brass[1], { palette: [brass[1], brass[2], brass[0]], capA: false, capB: false });
    // 舷窗一枚亮着
    addCylinder(mb, [2.0, 0.5, 0.95], [2.0, 0.5, 1.25], 0.45, 0.45, 8, brass[0], { capA: false });
    addDisc(mb, [2.0, 0.5, 1.26], [0, 0, 1], 0.29, 8, C('#ffd27c'), { glow: 1.4 });
    // 肋骨拱
    const arc = [];
    for (let k = 0; k <= 6; k++) {
      const a = lerp(0.15, PI - 0.4, k / 6);
      arc.push([-1.2 + Math.sin(a) * 0.3, 0.0 + Math.sin(a) * 4.1 - 0.9, -1.2 + Math.cos(a) * 3.4]);
    }
    for (let k = 0; k < arc.length - 1; k++) addCylinder(mb, arc[k], arc[k + 1], 0.24, 0.22, 5, iron[(k + seed) % 3], { palette: [iron[0], iron[1], iron[2], brass[1]], capA: false, capB: false });
    // 弯管与破帆布
    addCylinder(mb, [1.2, 1.8, 0.6], [1.2, 3.6, 1.6], 0.26, 0.24, 6, brass[0], { palette: brass });
    addCylinder(mb, [1.2, 3.6, 1.6], [0.2, 4.3, 2.3], 0.24, 0.2, 6, iron[1], { palette: iron });
    addBlob(mb, 1.2, 3.6, 1.6, 0.34, 0.34, 0.34, 0, 12 + seed, 0.04, () => brass[1], 0);
    mb.quad([-1.4, 2.8, 2.45], [-0.8, 2.4, 2.35], [-1.0, 1.1, 2.7], [-1.8, 1.6, 2.6], C('#754a78'), 0, C('#c0948e'));
    // 折桨
    addCylinder(mb, [-4.6, -0.4, -1.2], [-6.4, -0.6, -1.2], 0.4, 0.32, 6, iron[0], { palette: iron });
    const tmp = new MeshBuilder();
    addBox(tmp, 0, 1.9, 0, 0.34, 3.2, 1.6, C('#6d4638'), { ry: 0.45, rx: 0.12, colors: { top: C('#8a5a43'), bottom: C('#573936') } });
    addBox(tmp, 0.08, 3.25, 0, 0.36, 0.55, 1.35, brass[1], { ry: 0.45, rx: 0.12 });
    mb.addBuilder(tmp, M.rx(0.5));
    return { mesh: mb.build(gl), gearR: 4.3 };
  }

  /* ══════════════════════════════════════════════════════════
     组装整个天空世界
     ══════════════════════════════════════════════════════════ */

  function createWorld(gl) {
    const cloudMeshes = createCloudMeshes(gl);
    const clouds = [];
    const r = rng(4242);
    const pick1 = (i) => cloudMeshes.detail1[i % cloudMeshes.detail1.length];
    const pick0 = (i) => cloudMeshes.detail0[i % cloudMeshes.detail0.length];

    // 1) 云海：靠近镜头的前景云团
    const nearSpecs = [
      { pos: [9.5, -7.7, 8.2], s: 2.5, rot: 0.3, d: 1 },
      { pos: [-10.5, -7.5, 10.5], s: 2.7, rot: 2.2, d: 1 },
      { pos: [14.0, -7.3, -5.2], s: 2.9, rot: 1.1, d: 1 },
      { pos: [-8.6, -7.5, -11.0], s: 3.1, rot: 2.8, d: 1 },
      { pos: [2.2, -8.5, -4.2], s: 3.5, rot: 0.7, d: 1 },
      { pos: [19.0, -7.9, -1.0], s: 3.0, rot: 1.9, d: 1 },
      { pos: [-17.2, -7.9, 2.0], s: 3.1, rot: 0.2, d: 1 },
      { pos: [22.5, -8.0, 12.5], s: 3.2, rot: 2.5, d: 1 },
      { pos: [-21.5, -7.6, 16.5], s: 3.0, rot: 1.3, d: 1 },
      { pos: [4.8, -8.6, -10.5], s: 4.1, rot: 0.9, d: 1 },
      { pos: [-7.4, -8.5, -6.2], s: 3.4, rot: 2.0, d: 1 },
      { pos: [13.5, -8.7, -12.5], s: 4.2, rot: 0.4, d: 1 },
      { pos: [-13.5, -8.6, 11.5], s: 3.3, rot: 1.2, d: 1 },
      { pos: [6.5, -8.8, 14.5], s: 3.6, rot: 2.6, d: 1 }
    ];
    nearSpecs.forEach((c, i) => {
      clouds.push({
        mesh: pick1(i * 2 + 1), kind: 'floor', base: c.pos, scale: c.s, rotY: c.rot,
        orbit: null, bobAmp: 0.12, bobPhase: i * 1.7, bobSpeed: 0.18, spin: 0
      });
    });

    // 2) 云海：中远景圆环
    const N_MID = 26;
    for (let i = 0; i < N_MID; i++) {
      const ang = (i / N_MID) * TAU + (r() - 0.5) * 0.2;
      const dist = 24 + Math.pow(r(), 0.85) * 84;
      const s = 2.3 + (dist - 24) / 84 * 4.4 + r() * 0.8;
      const y = -8.6 - dist * 0.02 + r() * 1.3;
      clouds.push({
        mesh: dist < 58 ? pick1(i + 3) : pick0(i),
        kind: 'floor',
        base: [Math.sin(ang) * dist, y, Math.cos(ang) * dist],
        scale: s, rotY: r() * TAU,
        orbit: null, bobAmp: 0.1 + r() * 0.12, bobPhase: r() * TAU, bobSpeed: 0.13 + r() * 0.08, spin: 0
      });
    }
    // 3) 云海：地平线远环
    const N_FAR = 20;
    for (let i = 0; i < N_FAR; i++) {
      const ang = (i / N_FAR) * TAU + (r() - 0.5) * 0.16;
      const dist = 100 + r() * 78;
      const s = 5.6 + r() * 4.2;
      clouds.push({
        mesh: pick0(i + 2),
        kind: 'far',
        base: [Math.sin(ang) * dist, -9.2 + r() * 2.6, Math.cos(ang) * dist],
        scale: s, rotY: r() * TAU,
        orbit: null, bobAmp: 0.15, bobPhase: r() * TAU, bobSpeed: 0.1, spin: 0
      });
    }

    // 4) 空中缓慢漂移的云团（绕中心极慢环行）
    const driftSpecs = [
      { a0: 1.50, r: 26.0, y: -2.3, s: 1.95, rot: 0.2, sp: 0.0052 },
      { a0: -0.34, r: 22.5, y: -2.1, s: 1.85, rot: 2.1, sp: 0.0060 },
      { a0: 2.35, r: 31.0, y: 0.5, s: 2.15, rot: 1.3, sp: 0.0044 },
      { a0: -0.95, r: 34.0, y: 2.5, s: 2.05, rot: 2.9, sp: 0.0040 },
      { a0: 3.35, r: 39.0, y: 1.2, s: 2.5, rot: 0.8, sp: 0.0038 },
      { a0: -1.85, r: 37.0, y: 0.1, s: 2.35, rot: 1.6, sp: 0.0041 },
      { a0: 4.12, r: 25.0, y: -1.0, s: 1.9, rot: 0.5, sp: 0.0055 },
      { a0: 5.05, r: 29.0, y: -1.5, s: 2.1, rot: 2.4, sp: 0.0049 },
      { a0: 6.00, r: 27.0, y: 1.6, s: 1.85, rot: 1.0, sp: 0.0058 },
      { a0: 3.95, r: 34.0, y: 3.0, s: 2.15, rot: 2.0, sp: 0.0042 }
    ];
    driftSpecs.forEach((c, i) => {
      clouds.push({
        mesh: pick1(i + 1), kind: 'drift', base: [0, c.y, 0], scale: c.s, rotY: c.rot,
        orbit: { r: c.r, a0: c.a0, speed: c.sp }, bobAmp: 0.28 + (i % 3) * 0.08, bobPhase: i * 1.37, bobSpeed: 0.22, spin: 0.004 * (i % 2 ? 1 : -1)
      });
    });

    const wisps = createWisps();
    const balloons = createBalloons(gl);
    const birds = createBirds(gl);

    // 主残骸
    const wreckBody = buildWreckBody(gl);
    const wreckMain = createWreck(gl, { body: wreckBody });
    const wreckRootMain = M.mulAll(
      M.t(-51.5, -2.0, -25.0),
      M.ry(0.88),
      M.rz(0.11),
      M.rx(-0.08),
      M.s(1.5)
    );
    wreckMain.root = wreckRootMain;

    // 次要残骸碎块 × 2
    const debrisList = [];
    const d1 = buildDebrisBody(gl, 3);
    const d1gear = buildGearMesh(gl, {
      R: d1.gearR, teeth: 12, thick: 0.95, spokes: 5, seed: 13, phase: 0.1, missing: [6],
      rimCol: '#a15e3b', rimCol2: '#824836', tipCol: '#d39355', tipCol2: '#b47443',
      innerCol: '#5c3b45', darkCol: '#382638', patina: '#4d8481', hubCol: '#c78a4e', hubDark: '#805134'
    });
    const d2 = buildDebrisBody(gl, 8);
    const d2gear = buildGearMesh(gl, {
      R: d2.gearR, teeth: 12, thick: 0.95, spokes: 5, seed: 19, phase: 0.3, missing: [2, 9],
      rimCol: '#96583c', rimCol2: '#7a4538', tipCol: '#c98b53', tipCol2: '#aa6c44',
      innerCol: '#593a47', darkCol: '#33243a', patina: '#52827f', hubCol: '#bd834d', hubDark: '#7a4e36'
    });
    debrisList.push({
      body: d1.mesh,
      moving: [{ mesh: d1gear, center: [0.4, 0.5, 2.3], angle0: 0.35, speed: 0.05 }],
      root: M.mulAll(M.t(54.6, 0.2, -16.2), M.ry(-1.28), M.rz(-0.14), M.rx(0.06), M.s(1.02)),
      glows: [{ local: [2.0, 0.5, 1.2], size: 1.7, color: C('#ffb45e'), alpha: 0.4, flicker: 0.1, phase: 1.0 }],
      emitters: []
    });
    debrisList.push({
      body: d2.mesh,
      moving: [{ mesh: d2gear, center: [0.4, 0.5, 2.3], angle0: 1.1, speed: -0.045 }],
      root: M.mulAll(M.t(-50, -1.6, 26), M.ry(2.05), M.rz(0.16), M.rx(-0.05), M.s(0.92)),
      glows: [],
      emitters: []
    });

    return {
      clouds, wisps, balloons, birds,
      wrecks: [wreckMain].concat(debrisList)
    };
  }

  AM.createCloudMeshes = createCloudMeshes;
  AM.buildCloudMesh = buildCloudMesh;
  AM.buildGearMesh = buildGearMesh;
  AM.createWorld = createWorld;
})();
