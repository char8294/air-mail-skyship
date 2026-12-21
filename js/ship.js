/* ══════════════════════════════════════════════════════════════
   Air Mail · ship.js
   The star of the show: the wooden-canvas skyship “Aeropostale”.
   Local coordinates: +X bow, +Y up, +Z starboard.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  const {
    V, M, pt, clamp, lerp, smoothstep, hash2, rng, hex,
    mixC, vary, MeshBuilder, addCylinder, addCone, addRope, addBox,
    addDisc, addTorus, addBlob, PI
  } = AM;

  const C = hex;

  /* ── 调色板 ─────────────────────────────────────────────── */

  const PAL = {
    bulwark: [C('#3f2428'), C('#46292c'), C('#3a2126')],
    stripe: [C('#e2b176'), C('#d8a368')],
    planks: [C('#995431'), C('#a65e37'), C('#8c4a2d'), C('#b1683c'), C('#a15833')],
    lower: [C('#6a3b2f'), C('#5d332c'), C('#734134')],
    bottom: [C('#3e2439'), C('#462a41'), C('#362036')],
    deck: [C('#b67c4e'), C('#a66c43'), C('#c08857'), C('#9d633d'), C('#b27649')],
    woodDark: C('#4a2b27'),
    woodDeep: C('#382024'),
    woodMid: C('#6b3d2b'),
    woodLight: C('#8b5636'),
    mast: C('#8b5433'),
    mastLight: C('#a3673f'),
    spar: C('#5c3627'),
    brass: C('#d59a4e'),
    brassLight: C('#efc173'),
    brassDark: C('#9a6a34'),
    copper: C('#b45a34'),
    copperDark: C('#84412c'),
    copperLight: C('#d27c47'),
    iron: C('#3a2638'),
    plum: C('#5b3567'),
    plumLight: C('#7a4a86'),
    cream: C('#f1dfbf'),
    glass: C('#ffd07c')
  };

  const SAIL_COL = {
    c: C('#f6e8cc'),
    d: C('#ecd8b6'),
    o: C('#d26133'),
    O: C('#e1753f'),
    p: C('#70437b'),
    r: C('#94704e'),
    g: C('#e8b468')
  };

  /* ── 船体站点：x, 半宽, 甲板高, 龙骨高 ─────────────────── */

  const HULL = [
    [-8.40, 1.50, 2.86, -0.30],
    [-7.40, 1.92, 2.64, -1.20],
    [-5.60, 2.20, 2.36, -1.72],
    [-3.80, 2.34, 1.76, -1.98],
    [-1.40, 2.42, 1.42, -2.12],
    [1.20, 2.36, 1.40, -2.06],
    [3.60, 2.14, 1.52, -1.78],
    [5.60, 1.72, 1.86, -1.26],
    [7.20, 1.14, 2.34, -0.52],
    [8.55, 0.28, 2.88, 0.38]
  ];

  function hullAt(x) {
    let i = 0;
    while (i < HULL.length - 2 && x > HULL[i + 1][0]) i++;
    const a = HULL[i], b = HULL[i + 1];
    const t = clamp((x - a[0]) / (b[0] - a[0]), 0, 1);
    return {
      b: lerp(a[1], b[1], t),
      dy: lerp(a[2], b[2], t),
      ky: lerp(a[3], b[3], t)
    };
  }
  function deckTop(x) { return hullAt(x).dy - 0.12; }

  /* ── 船帆配色图案 ───────────────────────────────────────── */

  // 12×7 信封图案：o 深橙描边 / O 亮橙内衬 / c 奶油色折线
  function envelopeCell(r, c) {
    if (r === 0 || r === 6) {
      if (c === 0 || c === 11) return null;
      return 'o';
    }
    if (c === 0 || c === 11) return 'o';
    if ((r === 1 && (c === 1 || c === 10)) ||
        (r === 2 && (c === 2 || c === 9)) ||
        (r === 3 && (c === 3 || c === 8)) ||
        (r === 4 && c >= 4 && c <= 7)) return 'c';
    return 'O';
  }

  const PATTERNS = {
    mainCourse(i, j, cols, rows) {
      if (j === 0) return 'r';
      if (j === rows - 1) return 'o';
      if (j === rows - 2) return 'O';
      if (j >= 2 && j <= rows - 3 && i >= 2 && i <= cols - 3) {
        const ch = envelopeCell(j - 2, i - 2);
        if (ch) return ch;
      }
      return 'c';
    },
    mainTop(i, j) {
      if (j === 0) return 'r';
      if (j === 1) return 'p';
      if (j === 6) return 'o';
      if (j === 7) return 'O';
      return 'c';
    },
    mainTG(i, j) {
      if (j === 0) return 'r';
      if (j === 3) return 'o';
      if (j === 4) return 'O';
      return 'c';
    },
    foreCourse(i, j) {
      if (j === 0) return 'r';
      if (j === 7) return 'o';
      if (j === 8) return 'O';
      if (j === 2 && (i === 5 || i === 6)) return 'p';
      if (j === 3 && (i === 4 || i === 7)) return 'p';
      if (j === 4 && (i === 3 || i === 8)) return 'p';
      return 'c';
    },
    foreTop(i, j) {
      if (j === 0) return 'r';
      if (j === 1) return 'p';
      if (j === 5) return 'o';
      if (j === 6) return 'O';
      return 'c';
    },
    foreTG(i, j) {
      if (j === 0) return 'r';
      if (j === 3) return 'o';
      if (j === 4) return 'O';
      return 'c';
    },
    mizzenCourse(i, j) {
      if (j === 0) return 'r';
      if (j === 5) return 'p';
      if (j === 6) return 'o';
      if (j === 7) return 'O';
      if (j >= 2 && j <= 3 && i >= 4 && i <= 5) return 'o';
      return 'c';
    },
    mizzenTop(i, j) {
      if (j === 0) return 'r';
      if (j === 4) return 'o';
      if (j === 5) return 'O';
      return 'c';
    },
    spanker(i, j) {
      if (j === 0) return 'r';
      if (j === 6) return 'o';
      if (j === 7) return 'O';
      if (j >= 1 && j <= 5 && (i === 2 || i === 7)) return 'p';
      return 'c';
    }
  };

  function sailColor(code, i, j, pal) {
    const table = pal || SAIL_COL;
    const base = table[code] || table.c || SAIL_COL.c;
    const h = hash2(i * 7 + 3, j * 11 + 5, 41) - 0.5;
    const k = 1 + h * (code === 'c' || code === 'd' ? 0.055 : 0.045);
    return [base[0] * k, base[1] * k, base[2] * k];
  }

  /* 将十六进制配色表转成线性色；缺失的键回退到原配色 */
  function resolvePalette(hexMap, fallback) {
    const out = {};
    for (const k of Object.keys(fallback)) {
      out[k] = hexMap && hexMap[k] ? C(hexMap[k]) : fallback[k];
    }
    return out;
  }

  /* ── 船帆定义 ───────────────────────────────────────────── */

  const MASTS = {
    main: { x: 0.4, topY: 15.1, platformY: 8.2, baseR: 0.27, topR: 0.075, brace: -0.30 },
    fore: { x: 4.7, topY: 13.85, platformY: 7.75, baseR: 0.235, topR: 0.07, brace: -0.265 },
    mizzen: { x: -4.2, topY: 12.3, platformY: 8.15, baseR: 0.20, topR: 0.06, brace: -0.335 }
  };

  const SAIL_DEFS = [
    { id: 'main-course', mast: 'main', kind: 'square', yardY: 7.35, height: 4.05, width: 7.1, bulge: 1.04, cols: 16, rows: 11, pattern: 'mainCourse', phase: 0.2, liftY: 8.12 },
    { id: 'main-top', mast: 'main', kind: 'square', yardY: 11.25, height: 2.95, width: 5.6, bulge: 0.84, cols: 12, rows: 8, pattern: 'mainTop', phase: 1.4, liftY: 12.55 },
    { id: 'main-tg', mast: 'main', kind: 'square', yardY: 14.05, height: 2.0, width: 3.7, bulge: 0.6, cols: 8, rows: 5, pattern: 'mainTG', phase: 2.6, liftY: 14.72 },
    { id: 'fore-course', mast: 'fore', kind: 'square', yardY: 6.9, height: 3.75, width: 6.0, bulge: 0.92, cols: 12, rows: 9, pattern: 'foreCourse', phase: 3.1, liftY: 7.68 },
    { id: 'fore-top', mast: 'fore', kind: 'square', yardY: 10.55, height: 2.7, width: 4.7, bulge: 0.74, cols: 10, rows: 7, pattern: 'foreTop', phase: 4.3, liftY: 11.72 },
    { id: 'fore-tg', mast: 'fore', kind: 'square', yardY: 12.95, height: 1.75, width: 3.2, bulge: 0.52, cols: 8, rows: 5, pattern: 'foreTG', phase: 5.2, liftY: 13.5 },
    { id: 'mizzen-course', mast: 'mizzen', kind: 'square', yardY: 7.4, height: 2.75, width: 4.6, bulge: 0.8, cols: 10, rows: 8, pattern: 'mizzenCourse', phase: 0.9, liftY: 8.08 },
    { id: 'mizzen-top', mast: 'mizzen', kind: 'square', yardY: 10.35, height: 2.05, width: 3.5, bulge: 0.6, cols: 8, rows: 6, pattern: 'mizzenTop', phase: 2.0, liftY: 11.38 },
    { id: 'spanker', mast: 'mizzen', kind: 'spanker', bulge: 0.66, cols: 10, rows: 8, pattern: 'spanker', phase: 1.1, order: 8 }
  ];

  SAIL_DEFS.forEach((s, i) => { if (s.order === undefined) s.order = i; });

  /* 鼓起的帆面函数（与 sail 顶点着色器保持一致） */
  function sailShape(u, v) {
    const base = Math.pow(Math.max(1 - u * u, 0), 0.72);
    return base * Math.sin(clamp(v, 0, 1) * 2.35);
  }

  /* ── 船帆网格构建 ───────────────────────────────────────── */

  function makeSquareSailGeo(def) {
    const mast = MASTS[def.mast];
    const b = mast.brace;
    const a1 = [Math.sin(b), 0, Math.cos(b)];
    const nm = [Math.cos(b), 0, -Math.sin(b)];
    const planeC = [mast.x + nm[0] * 0.17, 0, nm[2] * 0.17];
    const halfW = def.width / 2;
    return {
      a1, nm, planeC, halfW,
      open(u, v) {
        return [
          planeC[0] + a1[0] * u * halfW,
          def.yardY - v * def.height,
          planeC[2] + a1[2] * u * halfW
        ];
      },
      furl(u, v) {
        const s = Math.sin(u * 8.4 + v * 5.1 + 0.7);
        const bundle = 0.12 + 0.26 * Math.abs(Math.sin(v * 3.0 + u * 2.2 + 0.4)) * (0.35 + 0.65 * v);
        return [
          planeC[0] + a1[0] * u * halfW * 0.975 + nm[0] * bundle,
          def.yardY - 0.075 - 0.40 * v - 0.035 * s,
          planeC[2] + a1[2] * u * halfW * 0.975 + nm[2] * bundle
        ];
      },
      surface(u, v) {
        const p = this.open(u, v);
        const d = def.bulge * sailShape(u, v);
        return [p[0] + nm[0] * d, p[1], p[2] + nm[2] * d];
      }
    };
  }

  function makeSpankerGeo() {
    const zOff = 0.30;
    const A = [-4.58, 8.78, zOff];      // 上角（桅侧）
    const B = [-7.95, 9.52, zOff];      // 斜桁端点
    const Cc = [-8.32, 4.86, zOff];     // 帆脚后角
    const D = [-4.58, 4.92, zOff];      // 帆脚前角
    const nm = [0, 0, 1];
    function top(u01) { return V.lerp(A, B, u01); }
    function bottom(u01) { return V.lerp(D, Cc, u01); }
    return {
      a1: [1, 0, 0], nm, planeC: [0, 0, zOff], halfW: 1.8, A, B, Cc, D,
      open(u01, v) { return V.lerp(top(u01), bottom(u01), v); },
      furl(u01, v) {
        const t = 0.07 + 0.05 * Math.sin(u01 * 9.0 + 0.5);
        const p = V.lerp(top(u01), bottom(u01), t);
        const bundle = 0.11 + 0.25 * Math.abs(Math.sin(v * 3.2 + u01 * 2.6 + 0.3)) * (0.35 + 0.65 * v);
        return [p[0], p[1] - 0.03, p[2] + bundle];
      },
      surface(u01, v) {
        const p = this.open(u01, v);
        const d = 0.66 * sailShape(u01 * 2 - 1, v);
        return [p[0], p[1], p[2] + d];
      }
    };
  }

  function buildSailMesh(gl, def, palette) {
    const isSpanker = def.kind === 'spanker';
    const geo = isSpanker ? makeSpankerGeo() : makeSquareSailGeo(def);
    const cols = def.cols, rows = def.rows;
    const pattern = PATTERNS[def.pattern];
    const data = [];

    function norm(p) {
      const l = Math.hypot(p[0], p[1], p[2]) || 1;
      return [p[0] / l, p[1] / l, p[2] / l];
    }
    function cellNormal(uc, vc) {
      // 数值求导（打开状态、含鼓包）
      const uc2 = clamp(uc, -0.985, 0.985);
      const vc2 = clamp(vc, 0.02, 0.98);
      const du = 0.025, dv = 0.025;
      if (isSpanker) {
        const pU = V.sub(geo.surface(clamp(uc2 + du, 0, 1), vc2), geo.surface(clamp(uc2 - du, 0, 1), vc2));
        const pV = V.sub(geo.surface(uc2, clamp(vc2 + dv, 0, 1)), geo.surface(uc2, clamp(vc2 - dv, 0, 1)));
        let n = norm(V.cross(pU, pV));
        if (n[2] < 0) n = [-n[0], -n[1], -n[2]];
        return n;
      }
      const pU = V.sub(geo.surface(clamp(uc2 + du, -0.985, 0.985), vc2), geo.surface(clamp(uc2 - du, -0.985, 0.985), vc2));
      const pV = V.sub(geo.surface(uc2, clamp(vc2 + dv, 0.02, 0.98)), geo.surface(uc2, clamp(vc2 - dv, 0.02, 0.98)));
      let n = norm(V.cross(pU, pV));
      if (V.dot(n, geo.nm) < 0) n = [-n[0], -n[1], -n[2]];
      return n;
    }
    function pushV(openP, furlP, n, col, u, v) {
      data.push(
        openP[0], openP[1], openP[2],
        furlP[0], furlP[1], furlP[2],
        n[0], n[1], n[2],
        col[0], col[1], col[2],
        u, v, geo.nm[0], geo.nm[2]
      );
    }

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const code = pattern(i, j, cols, rows);
        const col = sailColor(code, i, j, palette);
        const u0 = isSpanker ? i / cols : -1 + 2 * i / cols;
        const u1 = isSpanker ? (i + 1) / cols : -1 + 2 * (i + 1) / cols;
        const v0 = j / rows, v1 = (j + 1) / rows;
        const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
        const n = cellNormal(uc, vc);
        const uS0 = isSpanker ? u0 * 2 - 1 : u0;
        const uS1 = isSpanker ? u1 * 2 - 1 : u1;

        const o00 = geo.open(u0, v0), o10 = geo.open(u1, v0), o11 = geo.open(u1, v1), o01 = geo.open(u0, v1);
        const f00 = geo.furl(u0, v0), f10 = geo.furl(u1, v0), f11 = geo.furl(u1, v1), f01 = geo.furl(u0, v1);

        // 两个三角形，保持平面法线一致
        pushV(o00, f00, n, col, uS0, v0);
        pushV(o10, f10, n, col, uS1, v0);
        pushV(o11, f11, n, col, uS1, v1);
        pushV(o00, f00, n, col, uS0, v0);
        pushV(o11, f11, n, col, uS1, v1);
        pushV(o01, f01, n, col, uS0, v1);
      }
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);

    return {
      buffer,
      count: data.length / 16,
      geo,
      def,
      // 碰撞盒参数
      collider: {
        isSpanker,
        cols, rows
      }
    };
  }

  /* 供拾取使用的船体局部 OBB（随收帆进度变化） */
  function sailCollider(def, mesh, furl) {
    const f = clamp(furl, 0, 1);
    if (def.kind === 'spanker') {
      const cx = lerp(-6.4, -6.15, f);
      const cy = lerp(7.14, 9.22, f);
      const cz = lerp(0.58, 0.62, f);
      return {
        type: 'obb',
        center: [cx, cy, cz],
        axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
        half: [lerp(2.02, 1.88, f), lerp(2.28, 0.42, f), lerp(0.42, 0.34, f)]
      };
    }
    const geo = mesh.geo;
    const a1 = geo.a1, nm = geo.nm, Y = [0, 1, 0];
    const bulge = def.bulge;
    const cOpen = [
      geo.planeC[0] + nm[0] * bulge * 0.34,
      def.yardY - def.height * 0.5,
      geo.planeC[2] + nm[2] * bulge * 0.34
    ];
    const cFurl = [
      geo.planeC[0] + nm[0] * 0.12,
      def.yardY - 0.24,
      geo.planeC[2] + nm[2] * 0.12
    ];
    return {
      type: 'obb',
      center: V.lerp(cOpen, cFurl, f),
      axes: [a1, Y, nm],
      half: [
        lerp(def.width / 2 + 0.18, def.width / 2 + 0.12, f),
        lerp(def.height / 2 + 0.08, 0.42, f),
        lerp(bulge * 0.52 + 0.34, 0.34, f)
      ]
    };
  }

  /* ── 船体与甲板细节 ─────────────────────────────────────── */

  function ringForStation(st) {
    const [x, b, dy, ky] = st;
    const h = dy - ky;
    const side = [
      [0.90 * b, dy],
      [0.965 * b, dy - 0.15 * h],
      [1.01 * b, dy - 0.40 * h],
      [0.84 * b, dy - 0.72 * h],
      [0.42 * b, ky + 0.12 * h]
    ];
    const pts = [];
    for (let k = 0; k < 5; k++) pts.push([x, side[k][1], side[k][0]]);
    pts.push([x, ky, 0]);
    for (let k = 4; k >= 0; k--) pts.push([x, side[k][1], -side[k][0]]);
    return pts;
  }

  function hullColor(seg, station, tri) {
    const band = seg < 5 ? seg : 9 - seg;
    const side = seg < 5 ? 1 : -1;
    const ix = station * 2 + (side > 0 ? 0 : 1) + tri * 3;
    if (band === 0) return PAL.bulwark[Math.abs(ix) % 3];
    if (band === 1) return vary(PAL.stripe[(station + (tri && station % 2 === 0 ? 1 : 0)) % 2], (tri - 0.5) * 0.02);
    if (band === 2) return PAL.planks[Math.abs(ix * 3 + 1) % PAL.planks.length];
    if (band === 3) return PAL.lower[Math.abs(ix * 5 + 2) % PAL.lower.length];
    return PAL.bottom[Math.abs(ix * 7 + 3) % PAL.bottom.length];
  }

  function buildHull() {
    const mb = new MeshBuilder();
    const rings = HULL.map(ringForStation);

    // 船壳板
    for (let i = 0; i < HULL.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let seg = 0; seg < 10; seg++) {
        const a = r0[seg], b = r0[seg + 1], c = r1[seg + 1], d = r1[seg];
        mb.tri(a, b, c, hullColor(seg, i, 0));
        mb.tri(a, c, d, hullColor(seg, i, 1));
      }
    }

    // 船尾封板
    {
      const r = rings[0];
      const cx = HULL[0][0], cy = (HULL[0][2] + HULL[0][3]) * 0.5, cz = 0;
      for (let seg = 0; seg < 10; seg++) {
        const col = vary(PAL.woodMid, -0.03 + (seg % 3) * 0.025);
        mb.tri([cx, cy, cz], r[seg], r[seg + 1], col);
      }
    }
    // 船首封板
    {
      const r = rings[rings.length - 1];
      const st = HULL[HULL.length - 1];
      const cx = st[0], cy = (st[2] + st[3]) * 0.5, cz = 0;
      for (let seg = 0; seg < 10; seg++) mb.tri([cx, cy, cz], r[seg], r[seg + 1], PAL.woodMid);
    }

    // 甲板铺板
    {
      const lat = [-0.86, -0.43, 0, 0.43, 0.86];
      for (let i = 0; i < HULL.length - 1; i++) {
        const s0 = HULL[i], s1 = HULL[i + 1];
        const y0 = s0[2] - 0.12, y1 = s1[2] - 0.12;
        for (let k = 0; k < 4; k++) {
          const z00 = s0[1] * lat[k], z01 = s0[1] * lat[k + 1];
          const z10 = s1[1] * lat[k], z11 = s1[1] * lat[k + 1];
          const A = [s0[0], y0, z00], B = [s0[0], y0, z01], Cc = [s1[0], y1, z11], D = [s1[0], y1, z10];
          const c1 = PAL.deck[(i + k * 2) % PAL.deck.length];
          const c2 = vary(PAL.deck[(i + k * 2 + 1) % PAL.deck.length], (hash2(i, k, 7) - 0.5) * 0.04);
          mb.tri(A, B, Cc, c1);
          mb.tri(A, Cc, D, c2);
        }
      }
    }

    // 舷缘压条（左右）
    for (const side of [1, -1]) {
      for (let i = 0; i < HULL.length - 1; i++) {
        const s0 = HULL[i], s1 = HULL[i + 1];
        const p0 = [s0[0], s0[2] + 0.015, side * s0[1] * 0.89];
        const p1 = [s1[0], s1[2] + 0.015, side * s1[1] * 0.89];
        addCylinder(mb, p0, p1, 0.105, 0.105, 4, PAL.woodDark, { capA: false, capB: false, twist: PI / 4 });
      }
    }

    // 龙骨梁与船首柱
    for (let i = 0; i < HULL.length - 1; i++) {
      const s0 = HULL[i], s1 = HULL[i + 1];
      addCylinder(mb, [s0[0], s0[3] - 0.06, 0], [s1[0], s1[3] - 0.06, 0], 0.17, 0.17, 4, PAL.bottom[0], { capA: false, capB: false, twist: PI / 4 });
    }
    // 船艏铜包柱
    addCylinder(mb, [8.4, 0.22, 0], [9.12, 1.12, 0], 0.25, 0.22, 6, PAL.brass, { palette: [PAL.brass, PAL.brassDark, PAL.copperLight] });
    addCylinder(mb, [9.12, 1.12, 0], [9.34, 2.55, 0], 0.21, 0.17, 6, PAL.woodDark);
    addCylinder(mb, [9.34, 2.55, 0], [9.28, 3.12, 0], 0.18, 0.2, 6, PAL.brass);
    addTorus(mb, [9.3, 3.05, 0], [0, 0, 1], 0.25, 0.07, 10, 5, PAL.brassLight);
    addBlob(mb, 9.3, 3.05, 0, 0.16, 0.16, 0.16, 0, 5, 0.03, () => PAL.brassLight, 0.15);
    // 船艉龙骨延伸
    addCylinder(mb, [-8.4, -0.2, 0], [-8.95, 0.15, 0], 0.22, 0.16, 4, PAL.woodDark, { twist: PI / 4 });
    addCylinder(mb, [-8.95, 0.15, 0], [-9.15, 1.2, 0], 0.16, 0.1, 4, PAL.woodDark, { twist: PI / 4 });

    // 船尾横饰条
    addBox(mb, -8.45, 2.78, 0, 0.14, 0.15, 2.72, PAL.brass, { colors: { top: PAL.brassLight } });
    addBox(mb, -8.44, 1.76, 0, 0.12, 0.16, 2.96, PAL.woodDeep);
    addBox(mb, -8.45, 1.42, 0, 0.10, 0.10, 2.5, PAL.brassDark);

    // 船尾三扇暖窗
    for (const z of [-0.72, 0, 0.72]) {
      addBox(mb, -8.47, 2.31, z, 0.09, 0.58, 0.46, PAL.brass);
      addBox(mb, -8.525, 2.31, z, 0.06, 0.42, 0.32, PAL.glass, { glow: 1.35 });
      addBox(mb, -8.55, 2.31, z, 0.03, 0.46, 0.035, PAL.woodDeep);
      addBox(mb, -8.55, 2.31, z, 0.03, 0.035, 0.36, PAL.woodDeep);
    }

    // 船侧炮门（黄铜框 + 深色门洞）
    for (const side of [1, -1]) {
      for (const x of [-1.9, 0.5, 2.9, 4.9]) {
        const h = hullAt(x);
        const hh = h.dy - h.ky;
        const y = h.dy - 0.57 * hh;
        const z = side * h.b * 0.995;
        addBox(mb, x, y, z + side * 0.025, 0.66, 0.6, 0.06, PAL.brass);
        addBox(mb, x, y, z + side * 0.065, 0.48, 0.44, 0.07, C('#28182b'));
        addBox(mb, x, y, z + side * 0.105, 0.54, 0.055, 0.03, PAL.brassDark);
      }
    }

    // 船舷栏杆
    const postXs = [];
    for (let x = -7.95; x <= 8.05; x += 0.92) postXs.push(x);
    for (const side of [1, -1]) {
      for (let i = 0; i < postXs.length; i++) {
        const x = postXs[i];
        const h = hullAt(x);
        const base = [x, h.dy - 0.02, side * h.b * 0.87];
        const top = [x, h.dy + 0.52, side * h.b * 0.87];
        addCylinder(mb, base, top, 0.035, 0.028, 4, PAL.woodDark, { capB: true, capA: false });
        if (i < postXs.length - 1) {
          const x2 = postXs[i + 1], h2 = hullAt(x2);
          const top2 = [x2, h2.dy + 0.52, side * h2.b * 0.87];
          addCylinder(mb, top, top2, 0.048, 0.048, 4, PAL.woodMid, { capA: false, capB: false, twist: PI / 4 });
          const mid = [x, h.dy + 0.26, side * h.b * 0.87];
          const mid2 = [x2, h2.dy + 0.26, side * h2.b * 0.87];
          addCylinder(mb, mid, mid2, 0.028, 0.028, 4, PAL.woodDark, { capA: false, capB: false });
        }
      }
    }

    // 船艏斜桅
    addCylinder(mb, [8.5, 2.86, 0], [13.9, 4.5, 0], 0.20, 0.08, 7, PAL.mast, { palette: [PAL.mast, PAL.mastLight, PAL.mast] });
    addCylinder(mb, [13.85, 4.49, 0], [15.6, 5.0, 0], 0.075, 0.042, 6, PAL.mastLight);
    addCylinder(mb, [10.9, 3.58, 0], [11.08, 3.64, 0], 0.135, 0.135, 7, PAL.brass, { capA: false, capB: false });
    addCylinder(mb, [12.35, 4.0, 0], [12.52, 4.06, 0], 0.12, 0.12, 7, PAL.brass, { capA: false, capB: false });
    addBlob(mb, 15.72, 5.04, 0, 0.11, 0.11, 0.11, 0, 12, 0.03, () => PAL.brassLight, 0.1);

    // ── 艉楼甲板室 ──
    const hbX = -6.42, hbW = 2.15, hbD = 2.38, hbH = 1.02;
    const hbBase = deckTop(hbX) - 0.04;
    addBox(mb, hbX, hbBase + hbH / 2, 0, hbW, hbH, hbD, C('#7c452f'), {
      colors: { top: PAL.woodDark, bottom: PAL.woodDeep, left: C('#6e3b2b'), right: C('#7c452f') }
    });
    // 四角立柱
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addBox(mb, hbX + sx * (hbW / 2 - 0.04), hbBase + hbH / 2, sz * (hbD / 2 - 0.04), 0.16, hbH + 0.08, 0.16, PAL.woodDark);
    }
    // 屋檐与屋顶
    addBox(mb, hbX, hbBase + hbH + 0.09, 0, hbW + 0.36, 0.16, hbD + 0.36, C('#4a2a3b'), { colors: { top: C('#5a3548'), bottom: PAL.woodDark } });
    addBox(mb, hbX, hbBase + hbH + 0.21, 0, hbW + 0.1, 0.1, hbD * 0.6, C('#6b3f50'));
    addBox(mb, hbX, hbBase + hbH + 0.27, 0, hbW - 0.2, 0.05, 0.16, PAL.brass);
    // 侧窗（左右舷）
    for (const side of [1, -1]) {
      for (const dx of [-0.5, 0.5]) {
        const wx = hbX + dx, wy = hbBase + hbH * 0.58, wz = side * (hbD / 2 + 0.025);
        addBox(mb, wx, wy, wz, 0.56, 0.52, 0.06, PAL.woodDark);
        addBox(mb, wx, wy, wz + side * 0.03, 0.40, 0.36, 0.055, PAL.glass, { glow: 1.3 });
        addBox(mb, wx, wy, wz + side * 0.06, 0.05, 0.40, 0.02, PAL.woodDeep);
        addBox(mb, wx, wy, wz + side * 0.06, 0.44, 0.045, 0.02, PAL.woodDeep);
      }
    }
    // 前窗与门
    {
      const fx = hbX + hbW / 2 + 0.025, wy = hbBase + hbH * 0.58;
      addBox(mb, fx, wy, -0.42, 0.06, 0.52, 0.52, PAL.woodDark);
      addBox(mb, fx + 0.035, wy, -0.42, 0.055, 0.36, 0.36, PAL.glass, { glow: 1.3 });
      addBox(mb, fx, hbBase + 0.45, 0.52, 0.06, 0.82, 0.5, C('#4a2a28'));
      addBox(mb, fx + 0.04, hbBase + 0.45, 0.52, 0.03, 0.72, 0.38, C('#5f372c'));
      addBlob(mb, fx + 0.075, hbBase + 0.45, 0.36, 0.045, 0.045, 0.045, 0, 3, 0, () => PAL.brassLight, 0.15);
    }

    // ── 舵轮（装饰性黄铜轮，面向右舷） ──
    {
      const wx = -4.95, wy = deckTop(-4.95) + 1.0, wz = 0.42;
      addTorus(mb, [wx, wy, wz], [0, 0, 1], 0.5, 0.06, 14, 5, PAL.brass, { colB: PAL.brassDark });
      for (let k = 0; k < 8; k++) {
        const a = k * PI / 4 + 0.2;
        const cx = wx + Math.cos(a) * 0.25, cy = wy + Math.sin(a) * 0.25;
        addBox(mb, cx, cy, wz, 0.46, 0.052, 0.07, k % 2 ? PAL.woodDark : PAL.woodMid, { rz: a });
        addBlob(mb, wx + Math.cos(a) * 0.57, wy + Math.sin(a) * 0.57, wz, 0.062, 0.062, 0.062, 0, 20 + k, 0.02, () => PAL.brassLight, 0.1);
      }
      addCylinder(mb, [wx, wy, wz - 0.12], [wx, wy, wz + 0.16], 0.13, 0.11, 8, PAL.brassLight);
      addBox(mb, wx, deckTop(-4.95) + 0.48, wz - 0.16, 0.15, 0.95, 0.13, PAL.woodDark);
      addBox(mb, wx, deckTop(-4.95) + 0.06, wz - 0.16, 0.5, 0.13, 0.42, PAL.woodDeep);
    }

    // ── 主舱口 ──
    {
      const hx = 2.05, hz = 0.25, hy = deckTop(hx);
      addBox(mb, hx, hy + 0.09, hz, 1.62, 0.2, 1.5, PAL.woodDark);
      addBox(mb, hx, hy + 0.2, hz, 1.36, 0.05, 1.24, C('#34202f'));
      for (let k = 0; k < 4; k++) {
        addBox(mb, hx - 0.45 + k * 0.3, hy + 0.235, hz, 0.13, 0.035, 1.22, k % 2 ? C('#8a5a3a') : C('#9d6a44'));
      }
      addBox(mb, hx, hy + 0.25, hz - 0.62, 1.62, 0.13, 0.13, PAL.woodMid);
      addBox(mb, hx, hy + 0.25, hz + 0.62, 1.62, 0.13, 0.13, PAL.woodMid);
    }

    // ── 木箱 ──
    function addCrate(x, z, sx, sy, sz, ry, col) {
      const base = deckTop(x);
      const y = base + sy / 2;
      addBox(mb, x, y, z, sx, sy, sz, col, { ry, colors: { top: vary(col, 0.05), bottom: vary(col, -0.04) } });
      addBox(mb, x, y, z, sx + 0.025, sy * 0.12, sz + 0.025, PAL.woodDark, { ry });
      addBox(mb, x, y, z, sx * 0.14 + 0.02, sy + 0.02, sz + 0.02, PAL.woodDark, { ry });
    }
    addCrate(3.25, 0.92, 0.64, 0.62, 0.64, 0.28, C('#9b653e'));
    addCrate(3.12, 0.9, 0.44, 0.4, 0.44, -0.35, C('#ad7547'));
    { // 叠在箱子上的小箱
      addBox(mb, 3.14, deckTop(3.2) + 0.82, 0.92, 0.44, 0.4, 0.44, C('#b07448'), { ry: -0.3 });
    }
    addCrate(-1.95, -0.92, 0.68, 0.55, 0.6, 0.18, C('#95603c'));
    addCrate(4.05, -0.78, 0.54, 0.5, 0.52, -0.22, C('#a06a42'));

    // ── 木桶 ──
    function addBarrel(x, z, r, hgt, seed) {
      const base = deckTop(x);
      const pal = [C('#8f5738'), C('#9c6240'), C('#824c32'), C('#a36a45')];
      addCylinder(mb, [x, base, z], [x, base + hgt * 0.5, z], r * 0.86, r, 8, pal[0], { palette: pal, capB: false, capA: false });
      addCylinder(mb, [x, base + hgt * 0.5, z], [x, base + hgt, z], r, r * 0.86, 8, pal[1], { palette: pal, capB: true, capA: false, capColB: C('#6b3c2a') });
      for (const t of [0.2, 0.5, 0.8]) {
        addCylinder(mb, [x, base + hgt * t - 0.045, z], [x, base + hgt * t + 0.045, z], r * (0.88 + 0.14 * Math.sin(t * PI)) + 0.028, r * (0.88 + 0.14 * Math.sin(t * PI)) + 0.028, 8, PAL.iron, { capA: false, capB: false });
      }
    }
    addBarrel(-0.65, 0.98, 0.28, 0.68);
    addBarrel(-0.12, 1.02, 0.25, 0.6);
    addBarrel(-0.45, 0.42, 0.24, 0.56);
    addBarrel(4.15, 0.62, 0.27, 0.64);

    // ── 邮袋与信件 ──
    {
      const base = deckTop(1.0);
      const bagCols = [C('#cfa775'), C('#dcb88a'), C('#bd915e'), C('#d2a978'), C('#c59b68'), C('#e0be90')];
      const bags = [
        [0.82, 0.22, 1.04, 0.44, 0.36, 0.38],
        [1.22, 0.20, 1.10, 0.4, 0.33, 0.35],
        [0.58, 0.17, 1.26, 0.36, 0.3, 0.34],
        [1.06, 0.46, 0.96, 0.38, 0.34, 0.36],
        [1.36, 0.16, 0.78, 0.32, 0.27, 0.3]
      ];
      bags.forEach((b, i) => {
        const col = bagCols[i];
        const colFn = (n) => mixC(col, PAL.cream, clamp(n[1] * 0.25 + 0.1, 0, 0.35));
        addBlob(mb, b[0], base + b[1], b[2], b[3], b[4], b[5], 0, 40 + i * 7, 0.12, colFn);
        // 袋口束绳
        addCone(mb, [b[0] + 0.04, base + b[1] + b[4] * 0.72, b[2]], [b[0] + 0.1, base + b[1] + b[4] * 1.28, b[2] + 0.06], 0.1, 5, C('#80536a'));
        addCylinder(mb, [b[0] + 0.02, base + b[1] + b[4] * 0.78, b[2]], [b[0] + 0.05, base + b[1] + b[4] * 0.9, b[2] + 0.02], 0.105, 0.085, 5, PAL.woodDark, { capA: false, capB: false });
      });
      // 几封散落的航空信
      addBox(mb, 1.14, base + 0.82, 0.98, 0.56, 0.04, 0.36, PAL.cream, { ry: 0.45 });
      addBox(mb, 1.14, base + 0.815, 0.98, 0.045, 0.048, 0.37, SAIL_COL.o, { ry: 0.45 });
      addBox(mb, 1.15, base + 0.84, 0.98, 0.56, 0.035, 0.055, SAIL_COL.o, { ry: 0.45 });
      addBox(mb, 0.62, base + 0.66, 1.36, 0.5, 0.04, 0.34, C('#f4e6cb'), { ry: -0.45, rz: 0.32 });
      addBox(mb, 0.62, base + 0.665, 1.36, 0.045, 0.046, 0.35, SAIL_COL.p, { ry: -0.45, rz: 0.32 });
    }

    // ── 船尾灯笼 ──
    {
      const px = -8.5, pz = 0;
      addCylinder(mb, [px, 2.86, pz], [px, 4.22, pz], 0.085, 0.065, 6, PAL.woodDark);
      addCylinder(mb, [px, 4.2, pz], [px - 0.62, 4.28, pz], 0.06, 0.05, 5, PAL.brass);
      addCylinder(mb, [px - 0.58, 4.26, pz], [px - 0.58, 4.06, pz], 0.025, 0.025, 4, PAL.brassDark);
      addBlob(mb, px, 4.3, pz, 0.11, 0.11, 0.11, 0, 31, 0.02, () => PAL.brassLight, 0.1);
      const lx = px - 0.58, ly = 3.74;
      // 顶盖
      addCylinder(mb, [lx, 3.98, pz], [lx, 4.16, pz], 0.31, 0.05, 6, PAL.brass, { capB: true });
      // 发光玻璃
      addBox(mb, lx, ly, pz, 0.28, 0.42, 0.28, PAL.glass, { glow: 1.6 });
      // 四角框
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        addBox(mb, lx + sx * 0.155, ly, pz + sz * 0.155, 0.045, 0.48, 0.045, PAL.brassDark);
      }
      addBox(mb, lx, ly - 0.24, pz, 0.38, 0.07, 0.38, PAL.brass);
      addCone(mb, [lx, ly - 0.26, pz], [lx, ly - 0.46, pz], 0.1, 5, PAL.brassDark);
    }

    return mb;
  }

  /* ── 桅杆、帆桁、索具 ───────────────────────────────────── */

  function buildMastsAndRigging(mb) {
    // 主桅、前桅、后桅
    for (const key of ['main', 'fore', 'mizzen']) {
      const m = MASTS[key];
      const baseY = deckTop(m.x) - 0.06;
      const platY = m.platformY;
      // 下桅
      addCylinder(mb, [m.x, baseY, 0], [m.x, platY + 0.2, 0], m.baseR, m.baseR * 0.76, 7, PAL.mast, { palette: [PAL.mast, PAL.mastLight, PAL.mast, PAL.woodMid], capA: false, capB: false });
      // 桅座（甲板上的加固木墩）
      addCylinder(mb, [m.x, baseY - 0.05, 0], [m.x, baseY + 0.38, 0], m.baseR + 0.16, m.baseR + 0.08, 7, PAL.woodDark);
      // 铜箍
      for (const t of [0.28, 0.55, 0.8]) {
        const y = lerp(baseY, platY, t);
        const r = lerp(m.baseR, m.baseR * 0.76, t) + 0.032;
        addCylinder(mb, [m.x, y - 0.075, 0], [m.x, y + 0.075, 0], r, r, 7, PAL.brass, { palette: [PAL.brass, PAL.brassLight, PAL.brass], capA: false, capB: false });
      }
      // 上桅
      addCylinder(mb, [m.x, platY + 0.05, 0], [m.x, m.topY, 0], 0.155, m.topR, 7, PAL.mastLight, { palette: [PAL.mastLight, PAL.mast, PAL.mastLight], capA: false, capB: false });
      for (const t of [0.35, 0.72]) {
        const y = lerp(platY, m.topY, t);
        const r = lerp(0.155, m.topR, t) + 0.026;
        addCylinder(mb, [m.x, y - 0.055, 0], [m.x, y + 0.055, 0], r, r, 7, PAL.brassDark, { palette: [PAL.brassDark, PAL.brass, PAL.brassDark], capA: false, capB: false });
      }
      // 桅顶球与旗杆
      addBlob(mb, m.x, m.topY + 0.12, 0, 0.15, 0.15, 0.15, 0, 50 + m.x * 3, 0.02, () => PAL.brassLight, 0.1);
      addCone(mb, [m.x, m.topY + 0.22, 0], [m.x, m.topY + 0.58, 0], 0.055, 5, PAL.brass);
      // 瞭望台（桅楼）
      const py = platY - 0.08;
      addCylinder(mb, [m.x, py, 0], [m.x, py + 0.14, 0], 0.78, 0.74, 9, PAL.woodDark, { palette: [PAL.woodDark, PAL.woodMid, PAL.woodDark] });
      addCylinder(mb, [m.x, py + 0.14, 0], [m.x, py + 0.46, 0], 0.62, 0.66, 9, C('#6c3d31'), { palette: [C('#6c3d31'), C('#7a4635'), C('#5a322d')], capA: false, capB: false });
      addTorus(mb, [m.x, py + 0.46, 0], [0, 1, 0], 0.66, 0.055, 9, 4, PAL.brassDark);
      // 瞭望台栏杆小柱
      for (let k = 0; k < 9; k++) {
        const a = (k / 9) * PI * 2;
        const px = m.x + Math.cos(a) * 0.64, pz = Math.sin(a) * 0.64;
        if (Math.sin(a) > 0.25) continue;
        addCylinder(mb, [px, py + 0.46, pz], [px, py + 0.8, pz], 0.028, 0.025, 4, PAL.woodDark, { capB: true, capA: false });
      }
    }

    // 帆桁 + 吊索
    for (const def of SAIL_DEFS) {
      if (def.kind !== 'square') continue;
      const m = MASTS[def.mast];
      const b = m.brace;
      const a1 = [Math.sin(b), 0, Math.cos(b)];
      const nm = [Math.cos(b), 0, -Math.sin(b)];
      const Cc = [m.x + nm[0] * 0.17, def.yardY, nm[2] * 0.17];
      const half = def.width / 2 + 0.42;
      const pA = V.addScaled(Cc, a1, half), pB = V.addScaled(Cc, a1, -half);
      addCylinder(mb, Cc, pA, 0.105, 0.052, 6, PAL.spar, { palette: [PAL.spar, PAL.woodMid, PAL.spar] });
      addCylinder(mb, Cc, pB, 0.105, 0.052, 6, PAL.spar, { palette: [PAL.spar, PAL.woodMid, PAL.spar] });
      // 桁端铜箍
      addCylinder(mb, V.addScaled(pA, a1, -0.14), pA, 0.068, 0.062, 6, PAL.brass, { capA: false, capB: true });
      addCylinder(mb, V.addScaled(pB, a1, 0.14), pB, 0.068, 0.062, 6, PAL.brass, { capA: false, capB: true });
      // 吊索：从桁端到桅上
      const mastPoint = [m.x, def.liftY, 0];
      addRope(mb, V.add(pA, [0, 0.05, 0]), mastPoint, 0.024, C('#2c1c29'));
      addRope(mb, V.add(pB, [0, 0.05, 0]), mastPoint, 0.024, C('#2c1c29'));
    }

    // 侧支索（下桅）
    for (const key of ['main', 'fore', 'mizzen']) {
      const m = MASTS[key];
      const top = [m.x, m.platformY - 0.35, 0];
      for (const side of [1, -1]) {
        for (const dx of [-0.62, -0.28, 0.08]) {
          const x = m.x + dx;
          const h = hullAt(x);
          const foot = [x, h.dy + 0.04, side * h.b * 0.86];
          addRope(mb, top, foot, 0.025, C('#2c1c29'));
        }
        // 上桅侧支索
        const top2 = [m.x, m.platformY + 1.85, 0];
        for (const dx of [-0.42, 0.32]) {
          addRope(mb, top2, [m.x + dx, m.platformY + 0.42, side * 0.58], 0.02, C('#2c1c29'));
        }
      }
    }

    // 前后支索
    const stays = [
      [[14.9, 4.78, 0], [4.7, 12.85, 0]],
      [[13.2, 4.28, 0], [4.7, 7.75, 0]],
      [[11.2, 3.66, 0], [4.7, 8.25, 0]],
      [[0.4, 14.5, 0], [4.7, 11.1, 0]],
      [[0.4, 11.75, 0], [4.7, 7.9, 0]],
      [[-4.2, 11.85, 0], [0.4, 8.35, 0]],
      [[-4.2, 8.9, 0], [0.4, 8.0, 0]],
      [[9.3, 1.25, 0], [13.6, 4.4, 0]],
      [[11.7, 3.8, 0], [8.15, 2.58, 0.82]],
      [[11.7, 3.8, 0], [8.15, 2.58, -0.82]]
    ];
    for (const [a, b] of stays) addRope(mb, a, b, 0.026, C('#2c1c29'));

    // 船尾旗杆
    addCylinder(mb, [-8.74, 2.86, 0], [-8.74, 4.66, 0], 0.055, 0.04, 5, PAL.woodDark);
    addBlob(mb, -8.74, 4.68, 0, 0.09, 0.09, 0.09, 0, 61, 0.02, () => PAL.brassLight, 0.1);

    // 后桅斜桁帆的斜桁与帆脚杆
    {
      const geoA = [-4.58, 8.78, 0.30], geoB = [-7.95, 9.52, 0.30];
      const geoC = [-8.32, 4.86, 0.30], geoD = [-4.58, 4.92, 0.30];
      addCylinder(mb, V.addScaled(geoA, V.sub(geoA, geoB), 0.06), V.addScaled(geoB, V.sub(geoB, geoA), 0.05), 0.10, 0.06, 6, PAL.spar);
      addCylinder(mb, V.addScaled(geoD, V.sub(geoD, geoC), 0.06), V.addScaled(geoC, V.sub(geoC, geoD), 0.05), 0.095, 0.055, 6, PAL.spar);
      addTorus(mb, [-4.45, 8.78, 0.12], [0, 1, 0], 0.2, 0.055, 8, 4, PAL.woodDark);
      addRope(mb, [-7.95, 9.52, 0.3], [-4.2, 12.1, 0], 0.024, C('#2c1c29'));
      addRope(mb, [-8.32, 4.86, 0.3], [-8.35, 2.92, 0.9], 0.024, C('#2c1c29'));
      addRope(mb, [-8.32, 4.86, 0.3], [-8.35, 2.92, -0.9], 0.024, C('#2c1c29'));
    }
  }

  /* ── 烟囱、锅炉、推进器吊舱 ─────────────────────────────── */

  const FUNNELS = [
    { z: 1.27, top: [2.14, 6.42, 1.27], baseX: 2.55, baseZ: 1.27 },
    { z: -1.27, top: [2.14, 6.42, -1.27], baseX: 2.55, baseZ: -1.27 }
  ];
  const PODS = [
    { z: 2.88, x: -5.45, y: 0.58, propX: -6.55, sign: 1 },
    { z: -2.88, x: -5.45, y: 0.58, propX: -6.55, sign: -1 }
  ];

  function buildMachinery(mb) {
    // 双烟囱锅炉
    for (const f of FUNNELS) {
      const baseY = deckTop(f.baseX);
      const z = f.z;
      // 锅炉底座
      addCylinder(mb, [f.baseX, baseY - 0.1, z], [f.baseX, baseY + 0.52, z], 0.6, 0.6, 8, PAL.copperDark, { palette: [PAL.copperDark, PAL.copper, PAL.copperDark, C('#753c33')] });
      addCylinder(mb, [f.baseX, baseY + 0.2, z], [f.baseX, baseY + 0.34, z], 0.635, 0.635, 8, PAL.brass, { palette: [PAL.brass, PAL.brassLight, PAL.brass], capA: false, capB: false });
      addCylinder(mb, [f.baseX, baseY + 0.46, z], [f.baseX, baseY + 0.64, z], 0.48, 0.36, 8, PAL.copper, { capA: false, capB: false });
      // 烟囱下段
      const p0 = [f.baseX - 0.02, baseY + 0.55, z];
      const p1 = [lerp(f.baseX, f.top[0], 0.45), lerp(baseY + 0.55, f.top[1], 0.45), z];
      const p2 = [lerp(f.baseX, f.top[0], 0.88), lerp(baseY + 0.55, f.top[1], 0.88), z];
      const p3 = [f.top[0] - 0.03, f.top[1], z];
      addCylinder(mb, p0, p1, 0.38, 0.33, 8, PAL.copper, { palette: [PAL.copper, PAL.copperDark, PAL.copperLight, PAL.copperDark, C('#96462e')], capA: false, capB: false });
      addCylinder(mb, p1, p2, 0.32, 0.27, 8, PAL.copperDark, { palette: [PAL.copperDark, C('#6f3938'), PAL.copper, C('#6f3938')], capA: false, capB: false });
      // 烟囱口外翻
      addCylinder(mb, p2, p3, 0.28, 0.41, 8, PAL.brass, { palette: [PAL.brass, PAL.brassLight, PAL.brass, PAL.brassDark], capA: false, capB: false });
      addCylinder(mb, [p3[0], p3[1] - 0.14, z], [p3[0], p3[1] - 0.05, z], 0.395, 0.395, 8, PAL.brassLight, { capA: false, capB: false });
      addDisc(mb, [p3[0], p3[1] - 0.16, z], [0, 1, 0], 0.34, 8, C('#1e1224'));
      // 铜箍
      for (const t of [0.18, 0.5, 0.8]) {
        const y = lerp(baseY + 0.55, f.top[1], t);
        const x = lerp(f.baseX - 0.02, f.top[0] - 0.03, t);
        const r = lerp(0.385, 0.295, t);
        addCylinder(mb, [x, y - 0.065, z], [x, y + 0.065, z], r + 0.015, r + 0.015, 8, PAL.brass, { capA: false, capB: false });
      }
      // 压力表与蒸汽阀
      const gx = f.baseX + (f.z > 0 ? 0.2 : -0.2), gz = z + (f.z > 0 ? 0.56 : -0.56);
      addCylinder(mb, [gx, baseY + 0.34, gz - (f.z > 0 ? 0.12 : -0.12)], [gx, baseY + 0.34, gz], 0.075, 0.075, 6, PAL.brass);
      addTorus(mb, [gx, baseY + 0.34, gz + (f.z > 0 ? 0.01 : -0.01)], [0, 0, 1], 0.22, 0.045, 10, 5, PAL.brassLight);
      addBox(mb, gx + 0.02, baseY + 0.38, gz + (f.z > 0 ? 0.02 : -0.02), 0.04, 0.3, 0.05, PAL.brassDark, { rz: 0.6 });
    }

    // 侧舷推进器吊舱与支架
    for (const pod of PODS) {
      const x = pod.x, y = pod.y, z = pod.z;
      const pal = [PAL.copper, PAL.copperDark, PAL.copperLight, C('#8f4a32'), PAL.copperDark];
      // 吊舱主体（沿 X 的八边筒）
      addCylinder(mb, [x - 0.95, y, z], [x + 0.98, y, z], 0.42, 0.5, 8, PAL.copper, { palette: pal });
      // 尾箍 + 头罩
      addCylinder(mb, [x - 1.08, y, z], [x - 0.9, y, z], 0.46, 0.46, 8, PAL.iron, { capA: true, capB: false });
      addCylinder(mb, [x + 0.95, y, z], [x + 1.42, y, z], 0.5, 0.3, 8, PAL.brass, { palette: [PAL.brass, PAL.brassLight, PAL.brass, PAL.brassDark] });
      addCylinder(mb, [x + 1.4, y, z], [x + 1.68, y, z], 0.3, 0.05, 8, PAL.brassLight);
      // 铜箍带
      for (const dx of [-0.55, 0.02, 0.58]) {
        addCylinder(mb, [x + dx - 0.08, y, z], [x + dx + 0.08, y, z], 0.505, 0.505, 8, PAL.brass, { palette: [PAL.brass, PAL.brassLight, PAL.brass], capA: false, capB: false });
      }
      // 发光舷窗（朝外侧）
      const outer = pod.sign;
      for (const dx of [-0.36, 0.2]) {
        addBox(mb, x + dx, y + 0.06, z + outer * 0.47, 0.2, 0.16, 0.05, PAL.woodDeep, {});
        addBox(mb, x + dx, y + 0.06, z + outer * 0.50, 0.13, 0.1, 0.035, PAL.glass, { glow: 1.35 });
      }
      // 与船体连接的支架
      const hSide = 2.0;
      addCylinder(mb, [x - 0.1, y + 0.22, outer * hSide], [x - 0.35, y + 0.42, outer * (Math.abs(z) - 0.3)], 0.11, 0.085, 5, PAL.woodDark, { palette: [PAL.woodDark, PAL.woodMid] });
      addCylinder(mb, [x + 0.42, y - 0.28, outer * (hSide - 0.05)], [x + 0.22, y - 0.26, outer * (Math.abs(z) - 0.35)], 0.085, 0.07, 5, PAL.woodDark);
      addBox(mb, (x - 0.07 + x - 0.35) / 2, (y + 0.22 + y + 0.42) / 2 + 0.06, outer * (hSide + (Math.abs(z) - 0.3)) / 2, 0.52, 0.1, 0.2, PAL.brass);
    }
  }

  /* 推进器叶片（局部坐标：轴为 X，中心在原点） */
  function buildPropellerMesh(gl) {
    const mb = new MeshBuilder();
    // 桨毂
    addCylinder(mb, [-0.2, 0, 0], [0.14, 0, 0], 0.24, 0.2, 8, PAL.brass, { palette: [PAL.brass, PAL.brassLight, PAL.brassDark, PAL.brass] });
    addCone(mb, [-0.2, 0, 0], [-0.62, 0, 0], 0.24, 8, PAL.brassLight);
    for (let k = 0; k < 3; k++) {
      const tmp = new MeshBuilder();
      // 叶片：沿 +Y 伸展，带扭转与橙色叶尖
      addBox(tmp, 0.0, 0.78, 0.0, 0.075, 1.12, 0.36, C('#4d3330'), { ry: 0.62, colors: { top: C('#5a3c36'), bottom: C('#422a2e'), side: C('#583a34') } });
      addBox(tmp, 0.19, 1.22, 0.0, 0.08, 0.3, 0.33, SAIL_COL.o, { ry: 0.62 });
      addBox(tmp, -0.03, 0.36, 0.04, 0.12, 0.3, 0.27, PAL.brassDark, { ry: 0.62 });
      const rot = M.rx(k * AM.TAU / 3);
      mb.addBuilder(tmp, rot);
    }
    return mb.build(gl);
  }

  /* ── 飘动的旗帜（每帧重建的细网格） ─────────────────────── */

  function createFlags(gl, flagPal) {
    const F = flagPal || SAIL_COL;
    const flags = [
      {
        anchor: [0.4, 15.58, 0], dirX: -1, length: 3.7, hoist: 0.62, fly: 0.1,
        segs: 14, rows: 1, phase: 0.4, amp: 0.56, droop: 0.3,
        colorFn(s) {
          if (s < 0.24) return F.o;
          if (s < 0.44) return F.c;
          if (s < 0.64) return F.o;
          if (s < 0.84) return F.c;
          return F.p;
        }
      },
      {
        anchor: [-8.74, 4.58, 0], dirX: -1, length: 1.24, hoist: 0.66, fly: 0.56,
        segs: 7, rows: 3, phase: 2.1, amp: 0.25, droop: 0.14,
        colorFn(s, v) {
          if (v < 0.34) return F.o;
          if (v < 0.68) return F.c;
          return F.p;
        }
      },
      {
        anchor: [15.55, 5.12, 0], dirX: -1, length: 1.35, hoist: 0.27, fly: 0.08,
        segs: 7, rows: 1, phase: 4.2, amp: 0.2, droop: 0.1,
        colorFn(s) { return s < 0.5 ? F.O : F.c; }
      }
    ];
    const maxTris = flags.reduce((n, f) => n + f.segs * f.rows * 2, 0);
    const maxVerts = maxTris * 3;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, maxVerts * 10 * 4, gl.DYNAMIC_DRAW);

    const coreHolder = new MeshBuilder();

    function update(t) {
      const mb = new MeshBuilder();
      for (const f of flags) {
        const ax = f.anchor;
        // 采样点
        function P(sx, v) {
          const s = clamp(sx, 0, 1);
          const wave1 = Math.sin(s * 7.4 - t * 6.6 + f.phase);
          const wave2 = Math.sin(s * 14.2 - t * 9.4 + f.phase * 1.7 + v * 2.0);
          const env = Math.pow(s, 1.1);
          const z = f.amp * env * wave1 + f.amp * 0.34 * env * wave2;
          const shorten = 1 - 0.055 * s * Math.abs(Math.sin(s * 5.2 - t * 5.3 + f.phase));
          const x = ax[0] + f.dirX * f.length * s * shorten;
          const hh = lerp(f.hoist, f.fly, s);
          const y = ax[1] - f.droop * s * s - v * hh + f.amp * 0.32 * s * Math.sin(s * 5.0 - t * 4.6 + f.phase + v * 1.5);
          return [x, y, ax[2] + z + (v - 0.5) * 0.07 * s * Math.cos(s * 6.0 - t * 6.0 + f.phase)];
        }
        for (let j = 0; j < f.rows; j++) {
          for (let i = 0; i < f.segs; i++) {
            const s0 = i / f.segs, s1 = (i + 1) / f.segs;
            const v0 = j / f.rows, v1 = (j + 1) / f.rows;
            const col = f.colorFn((s0 + s1) / 2, (v0 + v1) / 2);
            const p00 = P(s0, v0), p10 = P(s1, v0), p11 = P(s1, v1), p01 = P(s0, v1);
            mb.tri(p00, p10, p11, col);
            mb.tri(p00, p11, p01, col);
          }
        }
      }
      coreHolder.data = mb.data;
      coreHolder.count = mb.count;
      const arr = new Float32Array(mb.data);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr);
      return mb.count;
    }

    return { buffer, update, maxCount: maxVerts };
  }

  /* ── ระบบชิ้นส่วนเรือแตก (localized hull damage) ─────────── */

  const HULL_DMG = {
    x0: -9.6, x1: 16.0, nx: 10,
    yEdges: [-2.4, 0.4, 1.7, 3.2, 5.2],
    zEdges: [-5.0, -0.7, 0.7, 5.0]
  };

  // แบ่งสามเหลี่ยมตัวเรือ/ดาดฟ้า/ป้อมปืน (ส่วนล่าง) เป็นชิ้นตามเซลล์พื้นที่
  // เก็บดัชนีชิ้นของแต่ละสามเหลี่ยมไว้ เพื่อ rebuild บัฟเฟอร์เรือโดยเว้นชิ้นที่แตกแล้ว
  function prepHullDamage(raw, vertCount) {
    const triCount = Math.floor(vertCount / 3);
    const triChunk = new Int16Array(triCount);
    triChunk.fill(-1);
    const chunks = [], map = new Map();
    const yEdges = HULL_DMG.yEdges, ny = yEdges.length - 1;
    const xw = (HULL_DMG.x1 - HULL_DMG.x0) / HULL_DMG.nx;
    for (let t = 0; t < triCount; t++) {
      const o = t * 30;
      const ax = raw[o], ay = raw[o + 1], az = raw[o + 2];
      const bx = raw[o + 10], by = raw[o + 11], bz = raw[o + 12];
      const cx = raw[o + 20], cy = raw[o + 21], cz = raw[o + 22];
      const mx = (ax + bx + cx) / 3, my = (ay + by + cy) / 3, mz = (az + bz + cz) / 3;
      // ส่วนที่สูงเกินมือปืนจะถึง (เสากระโดง/เชือกบน) คงสภาพถาวร
      if (my < yEdges[0] || my >= yEdges[ny]) continue;
      let iy = -1;
      for (let k = 0; k < ny; k++) if (my >= yEdges[k] && my < yEdges[k + 1]) { iy = k; break; }
      if (iy < 0) continue;
      const ix = clamp(Math.floor((mx - HULL_DMG.x0) / xw), 0, HULL_DMG.nx - 1);
      const iz = mz < HULL_DMG.zEdges[1] ? 0 : (mz > HULL_DMG.zEdges[2] ? 2 : 1);
      const key = (ix * 8 + iy) * 4 + iz;
      let ci = map.get(key);
      if (ci === undefined) {
        ci = chunks.length;
        map.set(key, ci);
        chunks.push({ ix, iy, iz, w: 0, x: 0, y: 0, z: 0, r: 0, g: 0, b: 0, n: 0, broken: false, color: null, size: 0, tris: 0 });
      }
      const c = chunks[ci];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
      const aw = Math.max(0.0005, area);
      c.w += aw; c.x += mx * aw; c.y += my * aw; c.z += mz * aw;
      c.r += raw[o + 6] * aw; c.g += raw[o + 7] * aw; c.b += raw[o + 8] * aw;
      c.n++;
      triChunk[t] = ci;
    }
    for (const c of chunks) {
      const iw = 1 / Math.max(1e-6, c.w);
      c.x *= iw; c.y *= iw; c.z *= iw;
      c.color = [c.r * iw, c.g * iw, c.b * iw];
      c.size = c.w;
      c.tris = c.n;
      delete c.w; delete c.r; delete c.g; delete c.b; delete c.n;
    }
    return { raw, triCount, triChunk, chunks, brokenCount: 0 };
  }

  // ประกอบบัฟเฟอร์เรือใหม่จากชิ้นที่ยังไม่แตก แล้วอัปโหลดทับของเดิม (draw call เดียวเหมือนเดิม)
  function rebuildHull(hull, gl) {
    const d = hull.damage;
    if (!d) return;
    const scratch = hull.scratch, raw = d.raw, tc = d.triChunk, chunks = d.chunks, triCount = d.triCount;
    let w = 0;
    for (let t = 0; t < triCount; t++) {
      const ci = tc[t];
      if (ci >= 0 && chunks[ci].broken) continue;
      const o = t * 30;
      for (let k = 0; k < 30; k++) scratch[w + k] = raw[o + k];
      w += 30;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, hull.buffer);
    if (w > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, scratch.subarray(0, w));
    hull.count = w / 10; // w นับเป็น float; 1 vertex = 10 float
  }

  // กระสุนโดนจุดใด (พิกัด local ของเรือ) → หักชิ้นที่ใกล้ที่สุดแล้วหายไปจากโมเดล
  function damageShip(ship, gl, lx, ly, lz) {
    const hull = ship && ship.hull, d = hull && hull.damage;
    if (!d) return null;
    let best = -1, bestScore = 1e9;
    for (let i = 0; i < d.chunks.length; i++) {
      const c = d.chunks[i];
      if (c.broken) continue;
      const dx = c.x - lx, dy = c.y - ly, dz = (c.z - lz) * 1.2;
      let s = dx * dx + dy * dy * 1.15 + dz * dz;
      if (c.size < 1.0) s += 3.0;   // เลือกชิ้นที่มีเนื้อมาก่อน
      if (c.y > 4.2) s += 1.5;      // เน้นตัวเรือ/ดาดฟ้าล่าง
      if (s < bestScore) { bestScore = s; best = i; }
    }
    if (best < 0 || bestScore > 42) return null;
    const c = d.chunks[best];
    c.broken = true;
    d.brokenCount++;
    rebuildHull(hull, gl);
    return { x: c.x, y: c.y, z: c.z, color: c.color, size: c.size, index: best };
  }

  /* ── 组装整艘船 ─────────────────────────────────────────── */

  function createShip(gl, opts) {
    opts = opts || {};
    const look = opts.look || {};
    // Going Merry and Black Pearl are dedicated, hand-sculpted code-built models.
    if (look.model === 'merry' && typeof AM.createMerryShip === 'function') {
      return AM.createMerryShip(gl, opts);
    }
    if (look.model === 'pearl' && typeof AM.createPearlShip === 'function') {
      return AM.createPearlShip(gl, opts);
    }
    // The Flying Dutchman is sculpted in Sculta-Pipe and loaded from the embedded GLB.
    if (look.model === 'dutchman' && typeof AM.createDutchmanShip === 'function') {
      return AM.createDutchmanShip(gl, opts);
    }
    // Flying Dutchman SpongeBob: short, chubby cartoon ghost galleon built 100% in code (js/dutchie.js).
    if (look.model === 'dutchie' && typeof AM.createDutchieShip === 'function') {
      return AM.createDutchieShip(gl, opts);
    }
    const sailPal = resolvePalette(look.sail, SAIL_COL);
    const flagPal = resolvePalette(look.flags, SAIL_COL);

    const hullBuilder = buildHull();
    buildMastsAndRigging(hullBuilder);
    buildMachinery(hullBuilder);
    const rawHull = new Float32Array(hullBuilder.data);
    const hull = hullBuilder.build(gl);
    hull.maxCount = hull.count;
    hull.scratch = new Float32Array(rawHull.length);
    hull.damage = prepHullDamage(rawHull, hull.count);

    const sails = SAIL_DEFS.map((def, index) => {
      const mesh = buildSailMesh(gl, def, sailPal);
      return {
        def, index, mesh,
        furl: 0, target: 0,
        delayTimer: 0,
        pendingTarget: 0,
        phase: def.phase,
        bulge: def.bulge
      };
    });

    const propMesh = buildPropellerMesh(gl);
    const flags = createFlags(gl, flagPal);
    const propellers = PODS.map((p) => ({
      hub: [p.propX, p.y, p.z],
      sign: p.sign,
      angle: p.sign > 0 ? 0.4 : 1.8
    }));

    // 暖光锚点（船体局部坐标）
    const glows = [
      { local: [-9.08, 3.74, 0], size: 2.5, color: C('#ffae5e'), alpha: 0.78, flicker: 0.05 },
      { local: [-8.52, 2.31, -0.72], size: 0.95, color: C('#ffb15e'), alpha: 0.34 },
      { local: [-8.52, 2.31, 0], size: 0.95, color: C('#ffb15e'), alpha: 0.34 },
      { local: [-8.52, 2.31, 0.72], size: 0.95, color: C('#ffb15e'), alpha: 0.34 },
      { local: [-6.92, 2.96, 1.45], size: 1.08, color: C('#ffb462'), alpha: 0.32 },
      { local: [-5.92, 2.96, 1.45], size: 1.08, color: C('#ffb462'), alpha: 0.32 },
      { local: [-5.3, 3.0, 0.0], size: 0.95, color: C('#ffb462'), alpha: 0.26 },
      { local: [-6.9, 2.96, -1.45], size: 1.08, color: C('#ffb462'), alpha: 0.28 },
      { local: [-5.5, 0.64, 3.38], size: 0.95, color: C('#ffac5a'), alpha: 0.38 },
      { local: [-5.5, 0.64, -3.38], size: 0.95, color: C('#ffac5a'), alpha: 0.38 },
      { local: [2.1, 6.46, 1.27], size: 1.1, color: C('#ff9950'), alpha: 0.26 },
      { local: [2.1, 6.46, -1.27], size: 1.1, color: C('#ff9950'), alpha: 0.26 }
    ];

    // 船体上的几个高处吊点，用于挂灯或特效
    const anchors = {
      mainTop: [0.4, 15.1, 0],
      foreTop: [4.7, 13.85, 0],
      mizzenTop: [-4.2, 12.3, 0],
      bow: [9.2, 3.0, 0]
    };

    return {
      hull, sails, propMesh, propellers, flags, glows, anchors,
      funnels: FUNNELS.map((f) => ({ localTop: f.top.slice(), localMouth: [f.top[0], f.top[1] - 0.1, f.top[2]] })),
      s: {
        open: true,            // 帆是否张开
        furlTarget: 0,         // 0 张开 / 1 收起
        propSpeed: 5.2,
        propTarget: 5.2,
        steamKick: 0
      },
      // 烟囱碰撞盒（船体局部 AABB）
      chimneyBox: { min: [1.45, 1.25, -2.05], max: [3.2, 6.95, 2.05] }
    };
  }

  /* ── 船帆状态控制 ───────────────────────────────────────── */

  function setSailsOpen(ship, open) {
    ship.s.open = open;
    ship.s.furlTarget = open ? 0 : 1;
    ship.s.propTarget = open ? 5.2 : 13.5;
    for (const s of ship.sails) {
      s.delayTimer = 0.065 * (open ? (8 - s.def.order) : s.def.order);
      s.pendingTarget = ship.s.furlTarget;
      if (s.delayTimer <= 0) s.target = ship.s.furlTarget;
    }
  }

  function updateShipAnim(ship, dt, t) {
    for (const s of ship.sails) {
      if (s.delayTimer > 0) {
        s.delayTimer -= dt;
        if (s.delayTimer <= 0) s.target = s.pendingTarget;
      }
      s.furl = AM.damp(s.furl, s.target, 3.6, dt);
      if (Math.abs(s.furl - s.target) < 0.0005) s.furl = s.target;
    }
    ship.s.propSpeed = AM.damp(ship.s.propSpeed, ship.s.propTarget, 1.5, dt);
    ship.s.steamKick = AM.damp(ship.s.steamKick, 0, 3.2, dt);
    for (const p of ship.propellers) {
      p.angle += dt * ship.s.propSpeed * p.sign;
    }
    ship.flags._lastCount = ship.flags.update(t);
  }

  /* ── 戰斗配件：衝角 / 砲管 / 海盜旗（用於區分艦種與敵艦） ── */

  function buildExtras(gl, kind) {
    const mb = new MeshBuilder();
    const iron = C('#3c2a3a'), iron2 = C('#4e3546'), dark = C('#261a2b');
    const brass = PAL.brass, brassLt = PAL.brassLight, brassDk = PAL.brassDark;
    const isRam = kind === 'ram' || kind === 'corsair';
    if (isRam) {
      // 船頭撞角
      addCylinder(mb, [8.3, 0.85, 0], [11.7, 1.0, 0], 0.48, 0.22, 7, iron, { palette: [iron, iron2, brass, iron2] });
      addCone(mb, [11.7, 1.0, 0], [12.85, 1.05, 0], 0.36, 7, brassLt, { palette: [brassLt, brass, brassLt] });
      addCylinder(mb, [9.0, 0.92, 0], [9.3, 0.94, 0], 0.54, 0.51, 7, brass, { capA: false, capB: false });
      addCylinder(mb, [10.45, 0.97, 0], [10.72, 0.98, 0], 0.39, 0.36, 7, brass, { capA: false, capB: false });
      addCylinder(mb, [11.1, 1.0, 0], [11.32, 1.01, 0], 0.31, 0.29, 7, brassDk, { capA: false, capB: false });
      // 船首兩側尖刺
      for (const s of [1, -1]) {
        addCylinder(mb, [7.9, 1.45, s * 1.0], [10.15, 1.55, s * 1.45], 0.21, 0.06, 5, iron2, { capA: false });
        addCone(mb, [10.15, 1.55, s * 1.45], [10.6, 1.58, s * 1.54], 0.14, 5, brassLt);
      }
      // 船頭護甲
      addBox(mb, 7.75, 1.5, 0, 0.95, 1.55, 1.42, iron, { rz: 0.32, colors: { top: iron2, bottom: iron } });
      // 船舷鐵甲帶與鉚釘
      for (const s of [1, -1]) {
        addBox(mb, 0.7, 0.24, s * 2.2, 8.4, 0.58, 0.17, s > 0 ? iron : iron2, { ry: 0.012 * s });
        for (let k = 0; k < 7; k++) addBox(mb, -2.5 + k * 1.05, 0.24, s * 2.3, 0.16, 0.16, 0.08, brass);
      }
      // 船尾側裝甲
      for (const s of [1, -1]) addBox(mb, -5.6, 1.15, s * 2.08, 1.5, 0.34, 0.14, iron2, { ry: -0.03 * s });
    }
    if (kind === 'guns') {
      // 船頭重砲
      addBox(mb, 9.0, 2.68, 0, 1.05, 0.5, 0.88, PAL.woodDark);
      addCylinder(mb, [9.25, 2.72, 0], [12.75, 2.86, 0], 0.24, 0.165, 8, brassDk, { palette: [brassDk, brass, PAL.copperDark, brass] });
      addCylinder(mb, [12.6, 2.855, 0], [12.96, 2.875, 0], 0.265, 0.265, 8, brassLt, { capA: false, capB: true, capColB: C('#1f1424') });
      addTorus(mb, [12.5, 2.85, 0], V.norm([1, 0.012, 0]), 0.215, 0.06, 8, 4, brass);
      // 舷側上層砲管
      for (const s of [1, -1]) {
        for (const x of [-1.9, 0.5, 2.9, 4.9]) {
          const h = hullAt(x), hh = h.dy - h.ky, y = h.dy - 0.57 * hh;
          addCylinder(mb, [x, y, s * h.b * 0.84], [x, y + 0.06, s * (h.b + 1.0)], 0.145, 0.12, 6, iron, { palette: [iron, iron2, brass] });
          addCylinder(mb, [x, y + 0.06, s * (h.b + 0.93)], [x, y + 0.065, s * (h.b + 1.13)], 0.165, 0.165, 6, brass, { capA: false, capB: true, capColB: C('#1f1424') });
        }
        // 船舯銅翼飾
        addBox(mb, 5.6, 2.25, s * 2.12, 1.15, 0.72, 0.12, brass, { rx: s * 0.28, rz: -0.28 });
      }
    }
    if (kind === 'corsair') {
      // 海盜戰旗與破布
      addBox(mb, -8.98, 4.15, 1.15, 0.055, 2.3, 0.58, C('#5b2340'), { rz: 0.09 });
      addBox(mb, -8.96, 4.3, 1.15, 0.065, 0.46, 0.6, C('#d24c31'));
      addBox(mb, -8.2, 6.05, -1.62, 3.1, 0.055, 0.85, C('#39233a'), { rz: 0.16 });
      addBox(mb, -7.95, 6.05, -1.22, 2.35, 0.065, 0.25, C('#e3ad55'), { rz: 0.16 });
      addBox(mb, 9.0, 3.72, 0.3, 1.5, 0.52, 0.05, C('#5b2340'), { rz: -0.5 });
      addBox(mb, 9.15, 3.75, 0.31, 0.95, 0.2, 0.055, C('#e3ad55'), { rz: -0.5 });
      // 額外尖刺
      for (const s of [1, -1]) {
        addCone(mb, [1.8, 1.9, s * 1.4], [1.2, 2.55, s * 2.0], 0.18, 5, iron2);
        addCone(mb, [-2.6, 2.1, s * 1.45], [-3.2, 2.8, s * 2.05], 0.17, 5, iron);
      }
    }
    return mb.build(gl);
  }

  /* 重置船模到出場狀態（新回合用） */
  function resetShip(ship, gl) {
    for (const s of ship.sails) {
      s.furl = 0; s.target = 0; s.pendingTarget = 0; s.delayTimer = 0;
    }
    ship.s.open = true; ship.s.furlTarget = 0;
    ship.s.propSpeed = 5.2; ship.s.propTarget = 5.2; ship.s.steamKick = 0;
    for (const p of ship.propellers) p.angle = p.sign > 0 ? 0.4 : 1.8;
    const hull = ship.hull, d = hull && hull.damage;
    if (d) {
      let any = false;
      for (const c of d.chunks) { if (c.broken) { c.broken = false; any = true; } }
      d.brokenCount = 0;
      hull.count = hull.maxCount;
      if (any && gl) {
        gl.bindBuffer(gl.ARRAY_BUFFER, hull.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, d.raw);
      }
    }
  }

  AM.createShip = createShip;
  AM.setSailsOpen = setSailsOpen;
  AM.updateShipAnim = updateShipAnim;
  AM.resetShip = resetShip;
  AM.damageShip = damageShip;
  AM.buildExtras = buildExtras;
  AM.sailCollider = sailCollider;
  AM.prepHullDamage = prepHullDamage;
  AM.shipColors = { PAL, SAIL_COL };
})();
