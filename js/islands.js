/* ══════════════════════════════════════════════════════════════
   Air Mail · islands.js
   Floating islands of the cloud sea: grassy crowns, hanging
   rock roots, harbour towers, sky-arches, windmills and waterfalls.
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

  /* ── 调色板 ─────────────────────────────────────────────── */

  const GRASS = [C('#7f9952'), C('#94a35a'), C('#b0954b'), C('#759153'), C('#a09452'), C('#b98d4b'), C('#8a9a56')];
  const PATH = [C('#d2ab70'), C('#c69c66'), C('#dab67d')];
  const SOIL = [C('#7a5046'), C('#89584a'), C('#6d4448')];
  const ROCK = [C('#7a505a'), C('#664256'), C('#8f5c4f'), C('#5a3b56'), C('#9a6755'), C('#744b64')];
  const ROCK_DK = [C('#55395b'), C('#4a3158'), C('#634058'), C('#412e4f'), C('#6e465a')];
  const ROCK_DEEP = [C('#3d2d55'), C('#45315c'), C('#37284e'), C('#50385c'), C('#43305a')];
  const STONE = [C('#d3b48d'), C('#c2a17f'), C('#dec39f'), C('#b59477')];
  const PINE_A = [C('#3e5d59'), C('#48695f'), C('#365152')];
  const PINE_B = [C('#4a6357'), C('#567063'), C('#3f5853')];
  const BARK = C('#59392f');
  const BRASS = C('#d59a4e');
  const BRASS_LT = C('#efc173');
  const BRASS_DK = C('#9a6a34');
  const WOOD_DK = C('#4a2b27');
  const WOOD_MID = C('#6b3d2b');
  const WOOD_LT = C('#8f5a38');
  const PLUM = C('#6a3e70');
  const PLUM_DK = C('#563363');
  const PLUM_LT = C('#7e4e87');
  const GLASS = C('#ffd27c');

  function pick(pal, i) { return pal[((i % pal.length) + pal.length) % pal.length]; }
  function angleDiff(a, b) {
    let d = (a - b) % TAU;
    if (d > PI) d -= TAU;
    if (d < -PI) d += TAU;
    return Math.abs(d);
  }
  function topY(R, x, z) {
    const rr = Math.hypot(x, z) / R;
    if (rr < 0.46) return R * lerp(0.040, 0.020, rr / 0.46);
    return R * lerp(0.020, -0.01, clamp((rr - 0.46) / 0.5, 0, 1));
  }

  /* ── 植物 ───────────────────────────────────────────────── */

  function addPine(mb, x, y, z, s, variant, seed) {
    const pal = variant ? PINE_B : PINE_A;
    const rot = (seed || 0) * 1.7;
    addCylinder(mb, [x, y, z], [x, y + 0.55 * s, z], 0.075 * s, 0.055 * s, 5, BARK, { capA: false });
    const layers = [
      [0.44, 0.42, 0.6],
      [0.35, 0.68, 0.55],
      [0.25, 0.94, 0.5]
    ];
    for (let i = 0; i < 3; i++) {
      const l = layers[i];
      const baseY = y + l[1] * s;
      const c = pick(pal, i + (seed || 0));
      addCone(mb, [x, baseY, z], [x, baseY + l[2] * s, z], l[0] * s, 6, c, {
        palette: [c, vary(c, -0.035), vary(pick(pal, i + 1 + (seed || 0)), 0.025), vary(c, 0.015)],
        twist: rot + i * 0.4,
        capA: true, capColA: C('#3a2a33')
      });
    }
  }

  function addAutumnTree(mb, x, y, z, s, seed) {
    addCylinder(mb, [x, y, z], [x, y + 0.7 * s, z], 0.085 * s, 0.06 * s, 5, BARK, { capA: false });
    const cA = C('#dd8a3c'), cB = C('#efb055'), cC = C('#c76e3d');
    addBlob(mb, x, y + 1.0 * s, z, 0.46 * s, 0.4 * s, 0.44 * s, 0, 60 + (seed || 0) * 7, 0.12, (n, fi) => {
      const t = clamp(n[1] * 0.5 + 0.5, 0, 1);
      return vary(mixC(cC, mixC(cA, cB, hash2(fi, seed || 1, 9)), t), (hash2(fi, 3, seed || 1) - 0.5) * 0.05);
    });
    addBlob(mb, x + 0.3 * s, y + 1.2 * s, z - 0.15 * s, 0.3 * s, 0.27 * s, 0.3 * s, 0, 70 + (seed || 0) * 5, 0.14, (n) => mixC(cA, cB, clamp(n[1] * 0.5 + 0.5, 0, 1)));
  }

  function addBush(mb, x, y, z, s, seed) {
    const c = mixC(C('#83975c'), C('#6f8b5a'), hash2(seed, 2, 8));
    addBlob(mb, x, y + 0.16 * s, z, 0.36 * s, 0.24 * s, 0.34 * s, 0, 80 + seed * 3, 0.16, (n) => mixC(vary(c, -0.04), C('#b7ad6b'), clamp(n[1] * 0.5 + 0.5, 0, 1) * 0.38));
  }

  function addBoulder(mb, x, y, z, s, seed) {
    const c = mixC(ROCK[0], C('#93818f'), hash2(seed, 4, 6));
    addBlob(mb, x, y + 0.22 * s, z, 0.42 * s, 0.34 * s, 0.38 * s, 0, 90 + seed * 11, 0.2, (n) => mixC(vary(c, -0.05), vary(c, 0.08), clamp(n[1] * 0.5 + 0.5, 0, 1)));
  }

  /* ── 屋顶与小屋 ─────────────────────────────────────────── */

  function rotYLocal(lx, ly, lz, ry) {
    const c = Math.cos(ry), s = Math.sin(ry);
    return [lx * c + lz * s, ly, -lx * s + lz * c];
  }

  function addGableRoof(mb, cx, cy, cz, w, d, h, ry, roofCol, roofCol2, gableCol) {
    const loc = [
      [-w / 2, h, 0], [w / 2, h, 0],                 // 屋脊 R1 R2
      [-w / 2, 0, d / 2], [w / 2, 0, d / 2],         // 前檐 FL FR
      [-w / 2, 0, -d / 2], [w / 2, 0, -d / 2]        // 后檐 BL BR
    ];
    const pts = loc.map((p) => {
      const q = rotYLocal(p[0], p[1], p[2], ry);
      return [cx + q[0], cy + q[1], cz + q[2]];
    });
    const R1 = pts[0], R2 = pts[1], FL = pts[2], FR = pts[3], BL = pts[4], BR = pts[5];
    // 前坡（有阳光的一面）与后坡
    mb.quad(FL, FR, R2, R1, roofCol, 0, vary(roofCol, 0.035));
    mb.quad(BR, BL, R1, R2, roofCol2, 0, vary(roofCol2, -0.025));
    // 山墙
    mb.tri(FL, R1, BL, gableCol);
    mb.tri(FR, BR, R2, vary(gableCol, -0.03));
    // 屋脊压条：沿屋脊两端各外挑一点
    const rA = rotYLocal(-w / 2 - 0.06, h + 0.05, 0, ry);
    const rB = rotYLocal(w / 2 + 0.06, h + 0.05, 0, ry);
    addCylinder(mb, [cx + rA[0], cy + rA[1], cz + rA[2]], [cx + rB[0], cy + rB[1], cz + rB[2]], 0.075, 0.075, 4, vary(roofCol2, -0.06), { capA: true, capB: true, twist: PI / 4 });
  }

  function addCottage(mb, x, baseY, z, w, d, h, ry, opts) {
    opts = opts || {};
    const wallCol = opts.wall || C('#d8bc94');
    const roofCol = opts.roof || C('#c8663a');
    const trim = opts.trim || C('#56332c');
    // 墙体
    addBox(mb, x, baseY + h / 2 + 0.08, z, w, h, d, wallCol, {
      ry, colors: { top: vary(wallCol, -0.02), bottom: vary(wallCol, -0.07), front: vary(wallCol, 0.02), side: vary(wallCol, -0.02) }
    });
    // 石基
    addBox(mb, x, baseY + 0.1, z, w + 0.14, 0.22, d + 0.14, C('#9a7f7a'), { ry });
    // 木构架：四角柱 + 横梁
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const q = rotYLocal(sx * (w / 2), 0, sz * (d / 2), ry);
      addBox(mb, x + q[0], baseY + h / 2 + 0.08, z + q[2], 0.11, h + 0.04, 0.11, trim, { ry });
    }
    {
      const q = rotYLocal(0, 0, d / 2 + 0.01, ry);
      addBox(mb, x + q[0], baseY + h * 0.62 + 0.08, z + q[2], w + 0.04, 0.075, 0.07, trim, { ry });
    }
    // 屋顶
    addGableRoof(mb, x, baseY + h + 0.08, z, w + 0.26, d + 0.34, h * 0.82, ry, roofCol, vary(mixC(roofCol, C('#6c3a52'), 0.45), -0.02), C('#e1c8a2'));
    // 烟囱
    {
      const q = rotYLocal(w * 0.24, 0, -d * 0.2, ry);
      addBox(mb, x + q[0], baseY + h + h * 0.62, z + q[2], w * 0.14, h * 0.72, w * 0.14, C('#8f6660'), { ry });
    }
    // 正立面（局部 +Z 方向）的暖窗与门
    const wx = rotYLocal(-w * 0.22, 0, d / 2 + 0.035, ry);
    addBox(mb, x + wx[0], baseY + h * 0.56 + 0.08, z + wx[2], w * 0.28, h * 0.34, 0.055, trim, { ry });
    addBox(mb, x + wx[0], baseY + h * 0.56 + 0.08, z + wx[2], w * 0.19, h * 0.24, 0.06, GLASS, { ry, glow: 1.3 });
    const dx = rotYLocal(w * 0.24, 0, d / 2 + 0.035, ry);
    addBox(mb, x + dx[0], baseY + h * 0.5 + 0.08, z + dx[2], w * 0.2, h * 0.56, 0.06, trim, { ry });
    addBox(mb, x + dx[0], baseY + h * 0.5 + 0.08, z + dx[2], w * 0.13, h * 0.46, 0.065, C('#7a4a30'), { ry });
  }

  /* ── 灯塔式瞭望塔 ───────────────────────────────────────── */

  function addRadialBox(mb, cx, cy, cz, angle, radial, w, h, depth, col, opts) {
    const ry = Math.atan2(Math.cos(angle), Math.sin(angle));
    opts = opts || {};
    addBox(mb, cx + Math.cos(angle) * radial, cy, cz + Math.sin(angle) * radial, w, h, depth, col, Object.assign({}, opts, { ry }));
  }

  function addTower(mb, x, baseY, z, s, glows) {
    // 基座
    addCylinder(mb, [x, baseY - 0.25 * s, z], [x, baseY + 0.85 * s, z], 0.82 * s, 0.68 * s, 8, STONE[1], { palette: STONE, twist: 0.2 });
    // 塔身
    const shaft0 = baseY + 0.8 * s, shaftTop = baseY + 4.1 * s;
    addCylinder(mb, [x, shaft0, z], [x, shaftTop, z], 0.53 * s, 0.43 * s, 8, STONE[0], {
      palette: [STONE[0], STONE[1], STONE[2], STONE[3], STONE[0], STONE[1]], capA: false, capB: false, twist: 0.2
    });
    // 木腰箍
    for (const t of [0.34, 0.68]) {
      const y = lerp(shaft0, shaftTop, t);
      const rr = lerp(0.53, 0.43, t) * s;
      addCylinder(mb, [x, y - 0.075 * s, z], [x, y + 0.075 * s, z], rr + 0.03 * s, rr + 0.03 * s, 8, WOOD_DK, { capA: false, capB: false, twist: 0.2 });
    }
    // 瞭望回廊
    addCylinder(mb, [x, shaftTop - 0.12 * s, z], [x, shaftTop + 0.14 * s, z], 0.7 * s, 0.78 * s, 8, C('#6b3d31'), { palette: [C('#6b3d31'), C('#7b4837'), C('#5a332d')] });
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU + 0.2;
      addCylinder(mb, [x + Math.cos(a) * 0.72 * s, shaftTop + 0.14 * s, z + Math.sin(a) * 0.72 * s], [x + Math.cos(a) * 0.72 * s, shaftTop + 0.44 * s, z + Math.sin(a) * 0.72 * s], 0.032 * s, 0.028 * s, 4, WOOD_DK, { capA: false, capB: true });
    }
    addTorus(mb, [x, shaftTop + 0.44 * s, z], [0, 1, 0], 0.73 * s, 0.05 * s, 8, 4, BRASS);
    // 尖顶
    addCone(mb, [x, shaftTop + 0.1 * s, z], [x, shaftTop + 1.62 * s, z], 0.94 * s, 8, PLUM, {
      palette: [PLUM, PLUM_DK, PLUM_LT, PLUM_DK], twist: 0.2, capA: true, capColA: C('#4c2f4e')
    });
    addBlob(mb, x, shaftTop + 1.68 * s, z, 0.13 * s, 0.13 * s, 0.13 * s, 0, 12, 0.03, () => BRASS_LT, 0.12);
    addCylinder(mb, [x, shaftTop + 1.66 * s, z], [x, shaftTop + 2.22 * s, z], 0.032 * s, 0.02 * s, 4, BRASS);
    addBox(mb, x + 0.25 * s, shaftTop + 2.1 * s, z, 0.5 * s, 0.065 * s, 0.055 * s, BRASS_LT);
    // 四面暖窗
    const levels = [0.38, 0.7];
    for (let k = 0; k < 4; k++) {
      const a = 0.35 + k * PI / 2;
      for (const t of levels) {
        const y = lerp(shaft0, shaftTop, t);
        const rr = lerp(0.53, 0.43, t) * s;
        addRadialBox(mb, x, y, z, a, rr * 0.98, 0.28 * s, 0.48 * s, 0.12 * s, WOOD_DK);
        addRadialBox(mb, x, y, z, a, rr * 1.04, 0.19 * s, 0.36 * s, 0.1 * s, GLASS, { glow: 1.35 });
      }
    }
    // 顶部回廊的暖色灯笼点
    glows.push({ local: [x + 0.62 * s, shaftTop + 0.2 * s, z + 0.42 * s], size: 1.55 * s, color: C('#ffb660'), alpha: 0.42 });
    glows.push({ local: [x - 0.25 * s, baseY + 2.6 * s, z + 0.6 * s], size: 1.2 * s, color: C('#ffb660'), alpha: 0.3 });
  }

  /* ── 风车 ───────────────────────────────────────────────── */

  function addWindmill(mb, x, baseY, z, R, glows) {
    const H = R * 0.62, r0 = R * 0.155, r1 = R * 0.095;
    addCylinder(mb, [x, baseY - 0.2, z], [x, baseY + 0.7, z], r0 * 1.18, r0 * 1.05, 8, STONE[1], { palette: STONE });
    addCylinder(mb, [x, baseY + 0.6, z], [x, baseY + H, z], r0, r1, 8, STONE[0], { palette: [STONE[0], STONE[1], STONE[2], STONE[3]], capA: false, capB: false });
    // 腰箍
    for (const t of [0.35, 0.7]) {
      const y = lerp(baseY + 0.6, baseY + H, t), rr = lerp(r0, r1, t);
      addCylinder(mb, [x, y - 0.09, z], [x, y + 0.09, z], rr + 0.05, rr + 0.05, 8, WOOD_DK, { capA: false, capB: false });
    }
    // 帽顶
    addCylinder(mb, [x, baseY + H - 0.1, z], [x, baseY + H + 0.28, z], r1 * 1.32, r1 * 1.25, 8, C('#6b3d31'), { palette: [C('#6b3d31'), C('#7d4837'), C('#5b332d')] });
    addCone(mb, [x, baseY + H + 0.26, z], [x, baseY + H + R * 0.25, z], r1 * 1.38, 8, PLUM, { palette: [PLUM, PLUM_DK, PLUM_LT], capA: true, capColA: C('#4a2e4e') });
    // 朝向 +X 的轴与风车叶片
    const hubY = baseY + H + 0.02;
    const hubX = x + r1 * 0.7 + 0.34 * R * 0.12;
    addCylinder(mb, [x + r1 * 0.4, hubY, z], [hubX + 0.25, hubY, z], 0.16, 0.13, 6, WOOD_DK);
    addBlob(mb, hubX + 0.3, hubY, z, R * 0.036, R * 0.036, R * 0.036, 0, 3, 0.03, () => BRASS, 0.08);
    const armLen = R * 0.56;
    const blade = new MeshBuilder();
    // 一片叶片（沿 +Y）
    addBox(blade, 0.08, armLen * 0.5 + 0.1, 0, 0.13, armLen, 0.13, WOOD_DK);
    addBox(blade, 0.14, armLen * 0.6, armLen * 0.16, 0.055, armLen * 0.68, armLen * 0.28, C('#f0dfc2'), {
      colors: { top: C('#f4e6cb'), bottom: C('#dcc5a2'), side: C('#e7d3b3') }
    });
    for (let k = 0; k < 4; k++) {
      addBox(blade, 0.16, armLen * (0.3 + k * 0.185), armLen * 0.16, 0.045, 0.09, armLen * 0.31, WOOD_DK);
    }
    addBox(blade, 0.13, armLen * 0.96, armLen * 0.16, 0.06, 0.11, armLen * 0.31, WOOD_DK);
    for (let k = 0; k < 4; k++) {
      const rot = M.rx(k * PI / 2 + 0.62);
      const pos = M.t(hubX, hubY, z);
      // 先绕 hub 的 X 轴旋转，再平移
      const part = new MeshBuilder();
      part.addBuilder(blade, null);
      mb.addBuilder(part, M.mul(pos, rot));
    }
    // 风车小屋暖窗（+X 面）
    for (const yy of [baseY + 1.2, baseY + H * 0.62]) {
      addBox(mb, x + r0 * 0.95, yy, z, 0.1, 0.46, 0.38, WOOD_DK);
      addBox(mb, x + r0 * 1.01, yy, z, 0.09, 0.33, 0.26, GLASS, { glow: 1.3 });
    }
    addBox(mb, x + r1 * 0.95, baseY + 1.0, z, 0.1, 0.9, 0.48, WOOD_DK);
    glows.push({ local: [x + r0 * 1.15, baseY + 1.2, z], size: R * 0.14, color: C('#ffb660'), alpha: 0.32 });
  }

  /* ── 天空拱门遗迹 ───────────────────────────────────────── */

  function addArch(mb, x, baseY, z, R, glows) {
    const a = R * 0.34;
    const pw = R * 0.12;
    const ph = R * 0.42;
    const yc = baseY + ph;
    // 石阶广场
    addCylinder(mb, [x, baseY - 0.08, z], [x, baseY + 0.16, z], R * 0.5, R * 0.48, 10, C('#b08e79'), { palette: [C('#b08e79'), C('#a58272'), C('#bd9c84'), C('#9a786f')] });
    for (const side of [1, -1]) {
      const pz = z + side * a;
      // 基座
      addBox(mb, x, baseY + 0.3, pz, pw * 1.35, 0.5, pw * 1.35, C('#9c7a70'), { colors: { top: C('#b39080') } });
      // 柱身（分三段）
      const segs = 3;
      for (let k = 0; k < segs; k++) {
        const h = (ph - 0.45) / segs;
        const cy = baseY + 0.52 + h * (k + 0.5);
        const col = pick([C('#c89a70'), C('#b88a68'), C('#d0a67c'), C('#ac7f65')], k + (side > 0 ? 0 : 2));
        addBox(mb, x, cy, pz, pw * (1.02 - k * 0.05), h * 0.94, pw * (1.02 - k * 0.05), col, { colors: { top: vary(col, 0.04), bottom: vary(col, -0.04) } });
      }
      // 柱头
      addBox(mb, x, yc - 0.06, pz, pw * 1.3, 0.24, pw * 1.34, C('#d7b086'));
      // 柱身雕带
      addCylinder(mb, [x - pw * 0.56, baseY + ph * 0.55, pz], [x + pw * 0.56, baseY + ph * 0.55, pz], 0.07, 0.07, 4, BRASS_DK, { capA: false, capB: false });
    }
    // 拱券
    const nBlocks = 7;
    const radial = R * 0.135;
    for (let k = 0; k < nBlocks; k++) {
      if (k === 1) continue; // 坍塌的一块
      const th = ((k + 0.5) / nBlocks) * PI;
      const cy = yc + Math.sin(th) * a;
      const cz = z + Math.cos(th) * a;
      const tang = (PI * a / nBlocks) * 0.9;
      const col = pick([C('#cfa176'), C('#bd8e6c'), C('#dab087'), C('#b28368')], k);
      const rr = radial * (k === 3 ? 1.16 : 1.0);
      addBox(mb, x, cy, cz, pw * 1.05, tang, rr, col, { rx: -th, colors: { top: vary(col, 0.05), bottom: vary(col, -0.04) } });
      // 拱石上的青苔斑
      if (k === 4 || k === 5) {
        addBox(mb, x, cy - Math.sin(th) * rr * 0.42, cz - Math.cos(th) * rr * 0.42, pw * 1.1, tang * 0.6, 0.16, C('#7e9160'), { rx: -th });
      }
    }
    // 掉落的拱石
    addBox(mb, x + R * 0.13, baseY + 0.58, z - a * 0.42, pw * 1.0, R * 0.13, R * 0.115, C('#b98b6c'), { ry: 0.5, rz: 0.18 });
    // 顶端小旗杆
    addCylinder(mb, [x, yc + a + radial * 0.5, z], [x, yc + a + radial * 0.5 + R * 0.12, z], 0.045, 0.03, 4, BRASS_DK);
    // 拱门下的小灯柱
    addCylinder(mb, [x + R * 0.2, baseY + 0.1, z - a * 0.36], [x + R * 0.2, baseY + R * 0.2, z - a * 0.36], 0.06, 0.045, 4, WOOD_DK);
    addBox(mb, x + R * 0.2, baseY + R * 0.22, z - a * 0.36, 0.24, 0.32, 0.24, GLASS, { glow: 1.45 });
    addCone(mb, [x + R * 0.2, baseY + R * 0.22 + 0.16, z - a * 0.36], [x + R * 0.2, baseY + R * 0.22 + 0.34, z - a * 0.36], 0.22, 4, BRASS_DK);
    glows.push({ local: [x + R * 0.2, baseY + R * 0.22, z - a * 0.36], size: R * 0.16, color: C('#ffb660'), alpha: 0.42 });
  }

  /* ── 码头与灯笼（主角岛） ───────────────────────────────── */

  function addDock(mb, R, glows) {
    const x0 = R * 0.80;
    const len = R * 0.86;
    const width = R * 0.115;
    const deckY = R * 0.034;
    const nPlanks = 13;
    const plankCols = [C('#a16c45'), C('#b27b50'), C('#94603f'), C('#bb8557'), C('#9b6542')];
    for (let k = 0; k < nPlanks; k++) {
      const px = x0 + (k + 0.5) * len / nPlanks;
      const col = pick(plankCols, k);
      addBox(mb, px, deckY + 0.01 * Math.sin(k * 1.9), 0, (len / nPlanks) * 0.88, 0.085, width * (1 - 0.025 * Math.sin(k * 1.3)), col, {
        colors: { top: vary(col, 0.045), bottom: vary(col, -0.05), side: vary(col, -0.02) }
      });
    }
    // 纵梁
    for (const side of [-1, 1]) {
      addBox(mb, x0 + len / 2, deckY - 0.1, side * width * 0.36, len, 0.16, 0.12, WOOD_DK);
    }
    // 木桩
    const postFracs = [0.06, 0.38, 0.7, 0.97];
    for (const f of postFracs) {
      const px = x0 + len * f;
      for (const side of [-1, 1]) {
        const pz = side * width * 0.42;
        addCylinder(mb, [px, deckY - 0.62, pz], [px, deckY + 0.16, pz], 0.085, 0.07, 5, WOOD_DK, { palette: [WOOD_DK, WOOD_MID, WOOD_DK] });
      }
    }
    // 末端灯柱
    const lx = x0 + len * 0.97;
    for (const side of [-1, 1]) {
      const pz = side * width * 0.44;
      addCylinder(mb, [lx, deckY, pz], [lx, deckY + 0.95, pz], 0.075, 0.055, 5, WOOD_DK);
      addBox(mb, lx, deckY + 0.95, pz, 0.34, 0.05, 0.05, BRASS_DK);
      addBox(mb, lx + 0.12, deckY + 0.86, pz, 0.07, 0.18, 0.07, BRASS_DK);
      const ly = deckY + 0.67;
      addBox(mb, lx + 0.12, ly, pz, 0.22, 0.3, 0.22, GLASS, { glow: 1.55 });
      addCone(mb, [lx + 0.12, ly + 0.14, pz], [lx + 0.12, ly + 0.3, pz], 0.2, 4, BRASS);
      addBox(mb, lx + 0.12, ly - 0.17, pz, 0.26, 0.055, 0.26, BRASS_DK);
      glows.push({ local: [lx + 0.12, ly, pz], size: R * 0.21, color: C('#ffb25e'), alpha: 0.55 });
    }
    // 栏绳
    for (const side of [-1, 1]) {
      const pz = side * width * 0.42;
      for (let k = 0; k < postFracs.length - 1; k++) {
        const ax = x0 + len * postFracs[k], bx = x0 + len * postFracs[k + 1];
        addRope(mb, [ax, deckY + 0.1, pz], [bx, deckY + 0.1, pz], 0.028, C('#3b2a32'));
      }
    }
  }

  /* ── 地形 ───────────────────────────────────────────────── */

  function buildTerrain(mb, R, seed, segs, wfAngle) {
    const rand = rng(seed);
    const ringDefs = [
      { k: 0.46, y: 0.026, jr: 0.06, jy: 0.008 },
      { k: 1.00, y: 0.000, jr: 0.085, jy: 0.010 },
      { k: 1.045, y: -0.024, jr: 0.075, jy: 0.012 },
      { k: 0.90, y: -0.110, jr: 0.10, jy: 0.024 },
      { k: 0.68, y: -0.30, jr: 0.13, jy: 0.055 },
      { k: 0.46, y: -0.56, jr: 0.16, jy: 0.085 },
      { k: 0.24, y: -0.86, jr: 0.25, jy: 0.11 }
    ];
    const twist = [0.0, 0.0, 0.04, 0.12, -0.08, 0.14, -0.12];
    const angles = [];
    const rings = ringDefs.map((d, ri) => {
      const arr = [];
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * TAU + twist[ri] + (ri > 1 ? (rand() - 0.5) * 0.16 : (rand() - 0.5) * 0.035);
        const rr = R * d.k * (1 + (rand() - 0.5) * 2 * d.jr);
        let y = R * d.y + (rand() - 0.5) * 2 * R * d.jy;
        // 瀑布缺口处压低一点
        if (wfAngle !== null && ri >= 1 && ri <= 2 && angleDiff(a, wfAngle) < 0.42) y -= R * 0.018;
        arr.push([Math.cos(a) * rr, y, Math.sin(a) * rr, a]);
      }
      return arr;
    });
    const center = [(rand() - 0.5) * 0.08 * R, R * 0.056, (rand() - 0.5) * 0.08 * R];
    const tip = [(rand() - 0.5) * 0.26 * R, -R * (1.14 + rand() * 0.1), (rand() - 0.5) * 0.26 * R];

    function isPath(ang) {
      return wfAngle !== null ? angleDiff(ang, 0) < 0.24 && angleDiff(ang, wfAngle) > 0.35 : angleDiff(ang, 0) < 0.24;
    }
    // 中心 → 环 0
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const ang = Math.atan2((rings[0][i][2] + rings[0][j][2]) / 2, (rings[0][i][0] + rings[0][j][0]) / 2);
      const col = isPath(ang) ? pick(PATH, i) : pick(GRASS, i);
      mb.tri(center, rings[0][i], rings[0][j], col);
    }
    // 环 0 → 环 1（草地）
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const A = rings[0][i], B = rings[0][j], Cc = rings[1][j], D = rings[1][i];
      const ang = Math.atan2((Cc[2] + D[2]) / 2, (Cc[0] + D[0]) / 2);
      let c1, c2;
      if (isPath(ang)) { c1 = pick(PATH, i + 1); c2 = pick(PATH, i + 2); }
      else { c1 = pick(GRASS, i + 2); c2 = pick(GRASS, i + 5); }
      mb.tri(A, B, Cc, c1);
      mb.tri(A, Cc, D, vary(c2, -0.015));
    }
    // 环 1 → 环 2（草沿）
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const A = rings[1][i], B = rings[1][j], Cc = rings[2][j], D = rings[2][i];
      const base = pick(GRASS, i + 1);
      mb.tri(A, B, Cc, mixC(base, SOIL[i % 3], 0.35));
      mb.tri(A, Cc, D, mixC(base, SOIL[(i + 1) % 3], 0.55));
    }
    // 环 2 → 3（土层）
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const A = rings[2][i], B = rings[2][j], Cc = rings[3][j], D = rings[3][i];
      mb.tri(A, B, Cc, pick(SOIL, i));
      mb.tri(A, Cc, D, pick(ROCK, i + 1));
    }
    // 环 3 → 4（岩层）
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const A = rings[3][i], B = rings[3][j], Cc = rings[4][j], D = rings[4][i];
      const c1 = pick(ROCK, i * 2 + 1), c2 = pick(ROCK, i * 3 + 4);
      mb.tri(A, B, Cc, c1);
      mb.tri(A, Cc, D, vary(c2, -0.02));
    }
    // 环 4 → 5（深岩）
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const A = rings[4][i], B = rings[4][j], Cc = rings[5][j], D = rings[5][i];
      mb.tri(A, B, Cc, pick(ROCK_DK, i * 2));
      mb.tri(A, Cc, D, pick(ROCK_DK, i * 2 + 3));
    }
    // 环 5 → 6
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const A = rings[5][i], B = rings[5][j], Cc = rings[6][j], D = rings[6][i];
      mb.tri(A, B, Cc, pick(ROCK_DK, i + 1));
      mb.tri(A, Cc, D, pick(ROCK_DEEP, i * 2 + 1));
    }
    // 环 6 → 尖端
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      mb.tri(rings[6][i], rings[6][j], tip, pick(ROCK_DEEP, i * 2 + (i % 2)));
    }
    // 垂挂的尖岩
    const spikes = 3 + Math.floor(rand() * 2);
    for (let k = 0; k < spikes; k++) {
      const a = rand() * TAU;
      const rad = R * (0.24 + rand() * 0.34);
      const topY = -R * (0.3 + rand() * 0.3);
      const len = R * (0.32 + rand() * 0.36);
      const br = R * (0.095 + rand() * 0.06);
      const bx = Math.cos(a) * rad, bz = Math.sin(a) * rad;
      const pal = [pick(ROCK_DK, k), pick(ROCK_DEEP, k + 1), pick(ROCK_DK, k + 2)];
      addCylinder(mb, [bx, topY, bz], [bx + Math.sin(k * 3.1) * R * 0.06, topY - len, bz + Math.cos(k * 2.3) * R * 0.05], br, 0.02, 5, pal[0], { palette: pal, capA: false, capB: false, twist: k * 0.7 });
    }
    if (wfAngle !== null) {
      // 瀑布边的覆苔岩石
      const wa = wfAngle;
      const wx = Math.cos(wa) * R * 0.93, wz = Math.sin(wa) * R * 0.93;
      addBlob(mb, Math.cos(wa + 0.17) * R * 0.97, -R * 0.04, Math.sin(wa + 0.17) * R * 0.97, R * 0.075, R * 0.06, R * 0.075, 0, 33 + seed, 0.16, (n) => mixC(C('#657f62'), C('#93a36b'), clamp(n[1] * 0.5 + 0.5, 0, 1)));
      addBlob(mb, Math.cos(wa - 0.15) * R * 0.95, -R * 0.03, Math.sin(wa - 0.15) * R * 0.95, R * 0.06, R * 0.05, R * 0.06, 0, 37 + seed, 0.16, () => C('#6e7f63'));
    }
    return rings;
  }

  /* ── 瀑布水带（局部坐标的三角带） ───────────────────────── */

  function buildWaterfall(gl, R, angle) {
    const dir = [Math.cos(angle), 0, Math.sin(angle)];
    const tan = [-Math.sin(angle), 0, Math.cos(angle)];
    const rows = 14;
    const data = [];
    for (let r = 0; r <= rows; r++) {
      const t = r / rows;
      const rad = R * (0.995 + 0.30 * Math.sin(Math.min(t * 2.1, 1) * PI / 2) + 0.045 * t + 0.024 * Math.sin(t * 7.0 + 0.3));
      const y = R * (-0.022 - 1.22 * Math.pow(t, 1.12) - 0.055 * Math.sin(t * PI * 1.4) * (1 - t));
      const side = R * 0.125 * Math.sin(t * 1.9 + 0.4) * t;
      const w = R * (0.10 + 0.13 * Math.pow(t, 0.8) + 0.025 * Math.sin(t * PI)) * (1 + 0.1 * Math.sin(t * 11.0 + angle));
      for (let k = 0; k < 2; k++) {
        const sgn = k === 0 ? -1 : 1;
        const c = [
          dir[0] * rad + tan[0] * (side + sgn * w * 0.5),
          y + R * 0.014 * sgn * Math.sin(t * 8 + 1.0),
          dir[2] * rad + tan[2] * (side + sgn * w * 0.5)
        ];
        data.push(c[0], c[1], c[2], k, t);
      }
    }
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    // 落点水雾
    const mist = [];
    for (let i = 0; i < 5; i++) {
      const tt = i / 4;
      const rad2 = R * (1.34 + 0.12 * tt);
      const off = R * (i - 2) * 0.14;
      mist.push({
        local: [dir[0] * rad2 + tan[0] * off, -R * (1.23 + 0.06 * Math.sin(i * 2.1)) + (i % 2) * R * 0.09, dir[2] * rad2 + tan[2] * off],
        size: R * (0.3 + 0.1 * (i % 2)),
        alpha: 0.44 - 0.045 * i,
        phase: i * 1.6 + angle
      });
    }
    return { buffer, count: (rows + 1) * 2, mist };
  }

  /* ── 组装浮空岛 ─────────────────────────────────────────── */

  function buildIsland(gl, opts) {
    const style = opts.style || 'trees';
    const R = opts.R;
    const seed = opts.seed || 1;
    const segs = opts.segs || 10;
    const wfAngle = opts.waterfall === undefined ? null : opts.waterfall;
    const mb = new MeshBuilder();
    const glows = [];
    const rand = rng(seed * 97 + 5);

    buildTerrain(mb, R, seed, segs, wfAngle);

    // 植被与杂项布点
    const placed = [];
    function isFree(x, z, rad) {
      if (Math.hypot(x, z) > R * 0.8) return false;
      if (Math.abs(z) < R * 0.19 && x > 0) return false;             // 通向码头的路
      if (wfAngle !== null && Math.hypot(x, z) > R * 0.25 && angleDiff(Math.atan2(z, x), wfAngle) < 0.34) return false; // 瀑布口
      for (const p of placed) {
        if (Math.hypot(x - p[0], z - p[1]) < (rad + p[2])) return false;
      }
      return true;
    }
    function occupy(x, z, rad) { placed.push([x, z, rad]); }

    if (style === 'hero') {
      // 塔、两座小屋、码头与瀑布
      const tx = -0.05 * R, tz = -0.34 * R;
      addTower(mb, tx, topY(R, tx, tz), tz, R * 0.125, glows);
      occupy(tx, tz, 0.22 * R);
      const c1 = { x: 0.09 * R, z: 0.45 * R, ry: 2.42, w: R * 0.235, d: R * 0.19, h: R * 0.155, roof: C('#c85f33') };
      const c2 = { x: -0.34 * R, z: 0.26 * R, ry: 0.85, w: R * 0.2, d: R * 0.16, h: R * 0.13, roof: C('#6d4274') };
      addCottage(mb, c1.x, topY(R, c1.x, c1.z), c1.z, c1.w, c1.d, c1.h, c1.ry, { roof: c1.roof });
      addCottage(mb, c2.x, topY(R, c2.x, c2.z), c2.z, c2.w, c2.d, c2.h, c2.ry, { roof: c2.roof, wall: C('#d0b38f') });
      occupy(c1.x, c1.z, 0.14 * R); occupy(c2.x, c2.z, 0.13 * R);
      // 小屋窗光
      glows.push({ local: [c1.x + 0.02 * R, topY(R, c1.x, c1.z) + c1.h * 0.58, c1.z + 0.1 * R], size: R * 0.115, color: C('#ffb862'), alpha: 0.3 });
      glows.push({ local: [c2.x + 0.04 * R, topY(R, c2.x, c2.z) + c2.h * 0.58, c2.z + 0.06 * R], size: R * 0.1, color: C('#ffb862'), alpha: 0.28 });
      addDock(mb, R, glows);
      // 广场石井 / 路标
      {
        const px = 0.24 * R, pz = 0.08 * R;
        addCylinder(mb, [px, topY(R, px, pz), pz], [px, topY(R, px, pz) + R * 0.09, pz], R * 0.04, R * 0.036, 6, C('#b59477'), { palette: STONE });
        addCylinder(mb, [px - R * 0.045, topY(R, px, pz) + R * 0.1, pz], [px - R * 0.045, topY(R, px, pz) + R * 0.18, pz], 0.05, 0.05, 4, WOOD_DK);
        addBox(mb, px - R * 0.045, topY(R, px, pz) + R * 0.165, pz + 0.02, R * 0.07, R * 0.035, 0.05, C('#d9a55d'), { ry: 0.4 });
      }
    } else if (style === 'arch') {
      const ax = 0.04 * R, az = 0;
      addArch(mb, ax, topY(R, ax, az), az, R, glows);
      occupy(ax, az, 0.58 * R);
      // 残柱
      addBox(mb, 0.18 * R, topY(R, 0.18 * R, -0.44 * R) + R * 0.25, -0.44 * R, R * 0.1, R * 0.52, R * 0.1, C('#b98b6c'), { rx: 0.08, ry: 0.3 });
    } else if (style === 'windmill') {
      const wx = 0.02 * R, wz = 0.02 * R;
      addWindmill(mb, wx, topY(R, wx, wz), wz, R, glows);
      occupy(wx, wz, 0.4 * R);
      const cx = -0.1 * R, cz = -0.44 * R;
      addCottage(mb, cx, topY(R, cx, cz), cz, R * 0.2, R * 0.15, R * 0.12, 0.5, { roof: C('#c8663a') });
      occupy(cx, cz, 0.16 * R);
      glows.push({ local: [cx + 0.05 * R, topY(R, cx, cz) + R * 0.16, cz - 0.02 * R], size: R * 0.12, color: C('#ffb862'), alpha: 0.3 });
    }

    // 树、灌木、石头
    const pineCount = style === 'far' ? 2 : (style === 'arch' ? 6 : (style === 'windmill' ? 7 : 9));
    const tsBase = clamp(R / 4.6, 0.78, 2.25);
    if (style !== 'far') {
      let made = 0, tries = 0;
      while (made < pineCount && tries < 90) {
        tries++;
        const a = rand() * TAU;
        const rr = R * (0.22 + rand() * 0.54);
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const rad = 0.13 * R * 0.9 + 0.2 * tsBase;
        if (!isFree(x, z, rad * 0.72)) continue;
        occupy(x, z, rad * 0.72);
        const y = topY(R, x, z) - 0.05;
        if (rand() < 0.24) addAutumnTree(mb, x, y, z, tsBase * (0.75 + rand() * 0.35), seed + made);
        else addPine(mb, x, y, z, tsBase * (0.78 + rand() * 0.42), made % 2, seed + made);
        made++;
      }
      // 灌木与石块
      for (let k = 0; k < (style === 'arch' ? 10 : 7); k++) {
        const a = rand() * TAU, rr = R * (0.3 + rand() * 0.52);
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        if (!isFree(x, z, 0.07 * R)) continue;
        if (k % 2 === 0) addBush(mb, x, topY(R, x, z) - 0.06, z, tsBase * (0.55 + rand() * 0.3), seed + k);
        else addBoulder(mb, x, topY(R, x, z) - 0.06, z, tsBase * (0.42 + rand() * 0.26), seed + k);
      }
    } else {
      // 远岛：高耸石峰，强化剪影
      for (let k = 0; k < 3; k++) {
        const a = rand() * TAU, rr = R * (0.1 + rand() * 0.3);
        const x = Math.cos(a) * rr, z = Math.sin(a) * rr;
        const h = R * (0.3 + rand() * 0.4);
        const br = R * (0.12 + rand() * 0.08);
        addCylinder(mb, [x, -R * 0.03, z], [x + (rand() - 0.5) * R * 0.1, h, z + (rand() - 0.5) * R * 0.1], br, br * 0.25, 5, pick(ROCK, k), { palette: [pick(ROCK, k), pick(ROCK_DK, k + 1), pick(ROCK, k + 3)] });
      }
    }

    // 瀑布
    let waterfall = null;
    if (wfAngle !== null) {
      waterfall = buildWaterfall(gl, R, wfAngle);
    }

    return {
      mesh: mb.build(gl),
      waterfall: waterfall ? waterfall.buffer : null,
      waterfallCount: waterfall ? waterfall.count : 0,
      wfMist: waterfall ? waterfall.mist : [],
      glows, R, style, seed
    };
  }

  AM.buildIsland = buildIsland;
  AM.islandTopY = topY;
})();
