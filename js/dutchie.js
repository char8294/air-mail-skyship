/* ══════════════════════════════════════════════════════════════
   Air Mail · dutchie.js
   “Flying Dutchman SpongeBob” — a short, chubby, cartoon ghost
   galleon built 100% in code (no Blender, no external models).
   A compact round green hull, glowing lime-bright tattered sails with
   a big skull-&-crescent crest, high stern cabin with arched glowing
   windows, gold-trimmed lanterns, portholes, rope ladder, ship's wheel
   and twin ghost-fire thrusters.

   Local coordinates: +X bow, +Y up, +Z starboard (same as ship.js).
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  if (!AM) return;
  const {
    V, M, clamp, lerp, hash2, hex, mixC, vary,
    MeshBuilder, addCylinder, addCone, addRope, addBox,
    addDisc, addTorus, addBlob, PI, TAU
  } = AM;
  const C = hex;

  /* ── Palette: deep swamp-green timber, antique gold trim, neon lime ── */

  const P = {
    hullA: [C('#34734f'), C('#3e815a'), C('#2c6747'), C('#498c63'), C('#377753')],
    hullB: [C('#286044'), C('#316e4e'), C('#22543c'), C('#3a7c58'), C('#2c6649')],
    hullC: [C('#1f4f3a'), C('#285c43'), C('#1a4433'), C('#2e674b'), C('#22543d')],
    hullD: [C('#183f31'), C('#1f4a38'), C('#14362b'), C('#25523e'), C('#1c4435')],
    bilge: [C('#0d2924'), C('#12322b'), C('#0a201e'), C('#163a30'), C('#102d27')],
    goldBand: [C('#8a6d32'), C('#9a7b39'), C('#775c2a'), C('#a98942'), C('#806430')],
    trim: C('#b08a41'),
    trimLt: C('#dfba62'),
    trimHot: C('#f3d580'),
    trimDk: C('#6a5024'),
    trimDeep: C('#3f3017'),
    goldPal: [C('#b48e44'), C('#8a6b32'), C('#d7b25b'), C('#725729')],
    goldPalLt: [C('#dfba62'), C('#b48e44'), C('#f3d580'), C('#9a7b39')],
    goldPalDk: [C('#806430'), C('#61491f'), C('#9a7b39'), C('#523d1b')],
    deckPal: [C('#315f44'), C('#3a6c4f'), C('#2b563d'), C('#417657'), C('#35664a')],
    deckSeam: C('#12291f'),
    darkGreen: C('#173a2b'),
    darkGreenLt: C('#285941'),
    mastPal: [C('#2e5a3c'), C('#6e592a'), C('#3d6e49'), C('#8f6f35'), C('#274f35')],
    mastDark: [C('#1c3e2e'), C('#5d4a23'), C('#274f38'), C('#735a2b'), C('#193627')],
    rope: C('#4c4a24'),
    ropeLt: C('#8c8639'),
    ropeLime: C('#a6df38'),
    ropeLimeDk: C('#6eaa2b'),
    ropeLimeHot: C('#d6ff68'),
    iron: C('#1c2622'),
    ironLt: C('#35463c'),
    glass: C('#b8f238'),
    glassHot: C('#e9ff90'),
    glassCore: C('#f7ffc2'),
    glassDim: C('#86d428'),
    lime: C('#b7ff3a'),
    limeHot: C('#ecffa2'),
    limeDeep: C('#69c724'),
    ember: C('#7edb2c'),
    black: C('#081711')
  };

  /* ── Short, chubby hull stations: [x, half-beam, deckY, keelY] ────── */

  const HULL = [
    [-6.40, 1.72, 2.95, -0.35],
    [-6.08, 2.18, 2.82, -0.95],
    [-5.25, 2.62, 2.64, -1.42],
    [-4.00, 2.94, 2.48, -1.76],
    [-2.30, 3.08, 2.30, -1.98],
    [-0.40, 3.08, 2.18, -2.06],
    [1.50, 2.96, 2.18, -2.02],
    [3.10, 2.68, 2.31, -1.86],
    [4.40, 2.28, 2.56, -1.56],
    [5.40, 1.80, 2.84, -1.12],
    [6.10, 1.22, 3.10, -0.42],
    [6.48, 0.64, 3.34, 0.45],
    [6.58, 0.16, 3.48, 1.32]
  ];

  // Rounded high stern castle sitting on the aft deck
  const CASTLE = [
    [-6.44, 1.70, 4.74, 2.25],
    [-6.16, 2.14, 4.94, 1.95],
    [-5.30, 2.40, 5.04, 1.85],
    [-4.05, 2.46, 5.00, 1.75],
    [-3.02, 2.30, 4.82, 1.70],
    [-2.42, 1.92, 4.56, 1.70]
  ];

  const RING_FRAC = [0, 0.10, 0.28, 0.50, 0.72, 0.89];
  const RING_WIDTH = [0.90, 0.99, 1.03, 1.00, 0.88, 0.56];

  const HULL_BAND_PAL = [P.goldBand, P.hullA, P.hullB, P.hullC, P.hullD, P.bilge];
  const CASTLE_BAND_PAL = [P.goldBand, P.hullA, P.hullB, P.hullC, P.hullD, P.hullD];

  /* ── Masts & sail plan (2 short masts, huge luminous sails) ───────── */

  const MASTS = {
    main: { x: -0.30, topY: 13.15, baseR: 0.35, topR: 0.115, nestY: 9.82 },
    fore: { x: 3.58, topY: 10.40, baseR: 0.29, topR: 0.085 }
  };

  const YARD = {
    main: { x: -0.27, y: 8.86, half: 4.50, r: 0.155, rise: 0.10 },
    mainTop: { x: -0.22, y: 12.04, half: 3.00, r: 0.108, rise: 0.07 },
    fore: { x: 3.60, y: 7.66, half: 2.95, r: 0.135, rise: 0.08 },
    foreTop: { x: 3.62, y: 9.60, half: 1.90, r: 0.086, rise: 0.05 }
  };

  const PODS = [
    { propX: -6.56, y: 0.55, z: 1.56, sign: 1 },
    { propX: -6.56, y: 0.55, z: -1.56, sign: -1 }
  ];

  // Lanterns: [x, y, z, scale]. Four big ones on stern/bow + two small quarter lanterns.
  const LANTERNS = [
    { x: -5.79, y: 6.16, z: 2.02, s: 1.18 },
    { x: -5.79, y: 6.16, z: -2.02, s: 1.18 },
    { x: 4.93, y: 4.22, z: 1.84, s: 1.04 },
    { x: 4.93, y: 4.22, z: -1.84, s: 1.04 },
    { x: -2.86, y: 5.66, z: 2.10, s: 0.74 },
    { x: -2.86, y: 5.66, z: -2.10, s: 0.74 }
  ];

  /* ══════════════════════════════════════════════════════════════
     Geometry helpers
     ══════════════════════════════════════════════════════════════ */

  function cyl(mb, a, b, r0, r1, sides, col, opts) {
    addCylinder(mb, a, b, r0, r1, sides, col, opts);
  }

  function stationAt(stations, x) {
    if (x <= stations[0][0]) return { b: stations[0][1], dy: stations[0][2], ky: stations[0][3] };
    const last = stations[stations.length - 1];
    if (x >= last[0]) return { b: last[1], dy: last[2], ky: last[3] };
    let i = 0;
    while (i < stations.length - 2 && x > stations[i + 1][0]) i++;
    const a = stations[i], b = stations[i + 1];
    const t = (x - a[0]) / (b[0] - a[0]);
    return { b: lerp(a[1], b[1], t), dy: lerp(a[2], b[2], t), ky: lerp(a[3], b[3], t) };
  }
  function hullAt(x) { return stationAt(HULL, x); }
  function castleAt(x) { return stationAt(CASTLE, x); }
  function deckYAt(x) { return hullAt(x).dy - 0.10; }
  function castleDeckYAt(x) { return castleAt(x).dy - 0.10; }

  function ringWidthAt(f) {
    f = clamp(f, 0, 1);
    if (f <= RING_FRAC[5]) {
      let k = 0;
      while (k < 4 && f > RING_FRAC[k + 1]) k++;
      return lerp(RING_WIDTH[k], RING_WIDTH[k + 1], (f - RING_FRAC[k]) / (RING_FRAC[k + 1] - RING_FRAC[k]));
    }
    return lerp(RING_WIDTH[5], 0, (f - RING_FRAC[5]) / (1 - RING_FRAC[5]));
  }

  function sideZAt(stations, x, f) {
    return ringWidthAt(f) * stationAt(stations, x).b;
  }

  function ringForStation(st) {
    const x = st[0], b = st[1], dy = st[2], ky = st[3], h = dy - ky;
    const ring = [];
    for (let k = 0; k < 6; k++) ring.push([x, dy - RING_FRAC[k] * h, RING_WIDTH[k] * b]);
    ring.push([x, ky, 0]);
    for (let k = 5; k >= 0; k--) ring.push([x, dy - RING_FRAC[k] * h, -RING_WIDTH[k] * b]);
    return ring;
  }

  function ringAtX(stations, x, zMul) {
    const h = stationAt(stations, x);
    return ringForStation([x, h.b * (zMul || 1), h.dy, h.ky]);
  }

  function bandColor(pal, seg, station, tri, seed) {
    const band = seg <= 5 ? seg : 11 - seg;
    const side = seg < 6 ? 0 : 1;
    const p = pal[band];
    const ix = Math.floor(hash2(station * 2 + side * 13 + tri * 3, band * 11 + tri, seed || 29) * p.length) % p.length;
    return vary(p[ix], (hash2(station * 3 + tri * 5, seg * 7 + side, 41) - 0.5) * 0.022);
  }

  // Gold / timber trim line following the hull side at depth fraction f
  function trimLine(mb, stations, side, f, r, palette, out, f0, f1) {
    let prev = null;
    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      const x = st[0];
      let p;
      if (f0 !== undefined) {
        // tapered ends (r scaled by f1 multiplier optional)
      }
      p = [x, st[2] - f * (st[2] - st[3]), side * (sideZAt(stations, x, f) + (out || 0))];
      if (prev) {
        cyl(mb, prev, p, r, r, 5, palette[0], { capA: false, capB: false, palette });
      }
      prev = p;
    }
  }

  function ringRib(mb, stations, x, r, palette) {
    const ring = ringAtX(stations, x, 1.03);
    for (let k = 0; k < ring.length - 1; k++) {
      cyl(mb, ring[k], ring[k + 1], r, r, 5, palette[k % palette.length], {
        capA: false, capB: false, palette
      });
    }
  }

  function addPlankDeck(mb, stations, yDrop, inset) {
    const lats = [-0.88, -0.66, -0.44, -0.22, 0, 0.22, 0.44, 0.66, 0.88];
    for (let i = 0; i < stations.length - 1; i++) {
      const s0 = stations[i], s1 = stations[i + 1];
      const y0 = s0[2] - yDrop, y1 = s1[2] - yDrop;
      for (let k = 0; k < lats.length - 1; k++) {
        const l0 = lats[k] * inset, l1 = lats[k + 1] * inset;
        const A = [s0[0], y0, s0[1] * l0], B = [s0[0], y0, s0[1] * l1];
        const Cc = [s1[0], y1, s1[1] * l1], D = [s1[0], y1, s1[1] * l0];
        const c1 = vary(P.deckPal[(i * 3 + k * 2) % P.deckPal.length], (hash2(i, k, 3) - 0.5) * 0.035);
        const c2 = vary(P.deckPal[(i * 3 + k * 2 + 1) % P.deckPal.length], (hash2(i, k, 7) - 0.5) * 0.035);
        mb.tri(A, B, Cc, c1);
        mb.tri(A, Cc, D, c2);
      }
    }
    // longitudinal plank seams
    for (const lf of [-0.77, -0.55, -0.33, -0.11, 0.11, 0.33, 0.55, 0.77]) {
      let prev = null;
      for (let i = 0; i < stations.length; i++) {
        const s = stations[i];
        const p = [s[0], s[2] - yDrop + 0.012, s[1] * lf * inset];
        if (prev) cyl(mb, prev, p, 0.024, 0.024, 3, P.deckSeam, { capA: false, capB: false });
        prev = p;
      }
    }
    // a few athwartships butt seams
    for (let i = 1; i < stations.length - 1; i++) {
      const s = stations[i];
      const y = s[2] - yDrop + 0.013;
      const zz = s[1] * 0.86 * inset;
      cyl(mb, [s[0], y, -zz], [s[0], y, zz], 0.021, 0.021, 3, P.deckSeam, { capA: false, capB: false });
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Hull shell, glowing portholes, deck & bow
     ══════════════════════════════════════════════════════════════ */

  function buildHullShell(mb) {
    const rings = HULL.map((st) => ringForStation(st));
    // outer planked shell
    for (let i = 0; i < HULL.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let seg = 0; seg < 12; seg++) {
        const a = r0[seg], b = r0[seg + 1], c = r1[seg + 1], d = r1[seg];
        mb.tri(a, b, c, bandColor(HULL_BAND_PAL, seg, i, 0, 23));
        mb.tri(a, c, d, bandColor(HULL_BAND_PAL, seg, i, 1, 23));
      }
    }
    // transom fan
    {
      const r = rings[0], cx = HULL[0][0] - 0.03, cy = (HULL[0][2] + HULL[0][3]) * 0.5;
      for (let seg = 0; seg < 12; seg++) {
        const band = seg <= 5 ? seg : 11 - seg;
        const col = vary(P.goldBand[seg % P.goldBand.length], (seg % 3) * 0.02 - 0.02);
        mb.tri([cx, cy, 0], r[seg], r[seg + 1], band === 0 ? col : vary(P.hullC[seg % 4], (seg % 3) * 0.02 - 0.02));
      }
    }
    // bow cap
    {
      const r = rings[rings.length - 1], st = HULL[HULL.length - 1];
      const cy = (st[2] + st[3]) * 0.5;
      for (let seg = 0; seg < 12; seg++) {
        mb.tri([st[0], cy, 0], r[seg], r[seg + 1], vary(P.goldBand[seg % 4], (seg % 3) * 0.02 - 0.02));
      }
    }
    // keel beam
    for (let i = 0; i < HULL.length - 1; i++) {
      const s0 = HULL[i], s1 = HULL[i + 1];
      cyl(mb, [s0[0], s0[3] - 0.04, 0], [s1[0], s1[3] - 0.04, 0], 0.18, 0.17, 5, P.darkGreen, {
        capA: false, capB: false, twist: PI / 5, palette: P.mastDark
      });
    }

    addPlankDeck(mb, HULL, 0.10, 1.0);

    // thick antique-gold gunwale cap + belts separating hull bands
    for (const side of [1, -1]) {
      trimLine(mb, HULL, side, 0.022, 0.132, P.goldPal, 0.025);
      trimLine(mb, HULL, side, 0.51, 0.066, P.goldPal, 0.02);
      trimLine(mb, HULL, side, 0.835, 0.055, P.goldPalDk, 0.018);
    }

    // chunky vertical ribs wrapping the belly (cartoon hull bands)
    const RIB_GOLD = [-3.48, -0.96, 1.06, 3.10];
    const RIB_DARK = [-5.25, -1.78, 0.52, 2.55, 4.32, 5.55];
    for (const x of RIB_DARK) ringRib(mb, HULL, x, 0.052, P.goldPalDk);
    for (const x of RIB_GOLD) ringRib(mb, HULL, x, 0.07, P.goldPal);

    // thick outer gunwale studs / little gold rivets along the side
    for (const side of [1, -1]) {
      for (let x = -5.4; x <= 5.4; x += 0.62) {
        const h = hullAt(x);
        const z = side * (sideZAt(HULL, x, 0.022) + 0.11);
        addBlob(mb, x, h.dy - 0.022 * (h.dy - h.ky), z, 0.062, 0.062, 0.05, 0, 90 + Math.round(x * 10), 0.02, () => P.trimHot, 0.16);
      }
    }
  }

  // Round glowing lime porthole with chunky antique-gold ring
  function addPorthole(mb, x, y, zFace, side, r) {
    const s = side;
    addTorus(mb, [x, y, zFace + s * 0.055], [0, 0, s], r * 1.12, r * 0.21, 12, 5, P.trim, { colB: P.trimLt });
    addDisc(mb, [x, y, zFace + s * 0.06], [0, 0, s], r * 1.05, 12, P.darkGreen);
    addDisc(mb, [x, y, zFace + s * 0.075], [0, 0, s], r * 0.91, 12, P.glass, { glow: 1.55 });
    addDisc(mb, [x, y, zFace + s * 0.083], [0, 0, s], r * 0.62, 10, P.glassHot, { glow: 1.9 });
    addDisc(mb, [x + r * 0.16, y + r * 0.18, zFace + s * 0.09], [0, 0, s], r * 0.22, 8, P.glassCore, { glow: 2.2 });
    // rivets around the ring
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2 + PI / 4;
      addBlob(mb, x + Math.cos(a) * r * 1.12, y + Math.sin(a) * r * 1.12, zFace + s * 0.085, 0.05, 0.05, 0.045, 0, 120 + k, 0.01, () => P.trimHot, 0.2);
    }
  }

  const PORTHOLES = [
    { x: -2.05, f: 0.44, r: 0.42 },
    { x: 0.05, f: 0.44, r: 0.42 },
    { x: 2.12, f: 0.43, r: 0.42 },
    { x: 4.62, f: 0.41, r: 0.31 }
  ];

  function buildPortholes(mb) {
    for (const side of [1, -1]) {
      for (const q of PORTHOLES) {
        const h = hullAt(q.x);
        const y = h.dy - q.f * (h.dy - h.ky);
        const z = side * (sideZAt(HULL, q.x, q.f) - 0.055);
        addPorthole(mb, q.x, y, z, side, q.r);
      }
    }
  }

  // Big cartoon prow stem curling up + long bowsprit
  function buildBow(mb) {
    const stem = [
      [6.50, 1.10, 0], [6.82, 1.95, 0], [7.06, 2.82, 0],
      [7.00, 3.62, 0], [6.74, 4.26, 0], [6.34, 4.68, 0], [6.02, 4.64, 0]
    ];
    for (let i = 0; i < stem.length - 1; i++) {
      const t0 = i / (stem.length - 1), t1 = (i + 1) / (stem.length - 1);
      const r0 = lerp(0.26, 0.105, t0), r1 = lerp(0.26, 0.105, t1);
      cyl(mb, stem[i], stem[i + 1], r0, r1, 8, i % 2 ? P.darkGreenLt : P.trim, {
        palette: i % 2 ? P.mastPal : P.goldPal, capA: i === 0, capB: i === stem.length - 2
      });
      if (i === 1 || i === 3) {
        addTorus(mb, stem[i], [0.35 * (i === 1 ? 1 : -0.4), 1, 0], r0 * 1.02, 0.075, 8, 4, P.trimLt, { colB: P.trim });
      }
    }
    // curled gold volute at the prow tip
    addTorus(mb, [5.76, 4.44, 0], [0, 0, 1], 0.27, 0.115, 12, 5, P.trim, { colB: P.trimLt });
    addTorus(mb, [5.74, 4.42, 0], [0, 0, 1], 0.11, 0.075, 8, 4, P.trimLt, { colB: P.trimHot });
    addBlob(mb, 5.74, 4.42, 0.0, 0.09, 0.09, 0.14, 0, 505, 0.02, () => P.glass, 1.35);

    // bowsprit
    const bsA = [5.45, 2.66, 0], bsB = [10.46, 4.44, 0];
    cyl(mb, bsA, bsB, 0.225, 0.085, 9, P.darkGreenLt, { palette: P.mastPal, capB: true });
    for (const t of [0.16, 0.36, 0.56, 0.74, 0.90]) {
      const x = lerp(bsA[0], bsB[0], t), y = lerp(bsA[1], bsB[1], t), r = lerp(0.225, 0.085, t) + 0.038;
      addTorus(mb, [x, y, 0], [bsB[0] - bsA[0], bsB[1] - bsA[1], 0], r, 0.062, 8, 4, P.trim, { colB: P.trimLt });
    }
    // gold tip + tiny ghost light
    addBlob(mb, 10.48, 4.45, 0, 0.17, 0.17, 0.17, 0, 507, 0.02, () => P.trimLt, 0.22);
    addBlob(mb, 10.66, 4.52, 0, 0.11, 0.11, 0.11, 0, 509, 0.02, () => P.glass, 1.6);

    // coiled bright lime rope around bowsprit root (signature detail)
    for (let k = 0; k < 4; k++) {
      const t = 0.115 + k * 0.032;
      const x = lerp(bsA[0], bsB[0], t), y = lerp(bsA[1], bsB[1], t);
      addTorus(mb, [x, y, 0], [0.435, 0.9, 0], 0.255, 0.078, 10, 5, k % 2 ? P.ropeLime : P.ropeLimeDk, { colB: P.ropeLimeHot, glow: 0.22 });
    }

    // rudder at the stern centre
    cyl(mb, [-6.34, 1.85, 0], [-6.74, -0.72, 0], 0.22, 0.30, 5, P.darkGreen, {
      palette: P.mastDark, twist: PI / 5, capA: true, capB: true
    });
    addTorus(mb, [-6.48, 0.9, 0], [0.93, 0.36, 0], 0.27, 0.065, 8, 4, P.trim, { colB: P.trimLt });
    addTorus(mb, [-6.63, 0.05, 0], [0.93, 0.36, 0], 0.30, 0.065, 8, 4, P.trim, { colB: P.trimLt });
  }

  // Low golden railing around the bow / fore-deck
  function buildDeckRails(mb) {
    const postXs = [1.15, 1.78, 2.40, 3.02, 3.62, 4.20, 4.74, 5.25, 5.72, 6.12, 6.38];
    for (const side of [1, -1]) {
      let prevTop = null, prevMid = null, prevX = 0;
      for (let i = 0; i < postXs.length; i++) {
        const x = postXs[i], h = hullAt(x);
        const z = side * h.b * 0.865;
        const baseY = h.dy - 0.015;
        const len = i === postXs.length - 1 ? 0.34 : 0.50;
        const topY = baseY + len;
        cyl(mb, [x, baseY, z], [x, topY, z], 0.052, 0.047, 5, P.darkGreen, { palette: P.goldPal, capA: false });
        addBlob(mb, x, topY + 0.035, z, 0.085, 0.075, 0.085, 0, 300 + i + side, 0.015, () => P.trimLt, 0.16);
        const top = [x, topY, z], mid = [x, baseY + len * 0.52, z];
        if (i > 0) {
          cyl(mb, prevTop, top, 0.065, 0.065, 5, P.trim, { capA: false, capB: false, palette: P.goldPal });
          cyl(mb, prevMid, mid, 0.036, 0.036, 4, P.ropeLimeDk, { capA: false, capB: false });
          if (i === 3 || i === 6) {
            // little carved scrolled bracket
            addBlob(mb, (x + prevX) * 0.5, topY - 0.12, z + side * 0.04, 0.22, 0.12, 0.062, 0, 320 + i + side, 0.02, () => P.trimLt, 0.14);
          }
        }
        prevTop = top; prevMid = mid; prevX = x;
      }
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Stern castle, glowing arched windows, wheel & rail
     ══════════════════════════════════════════════════════════════ */

  function addArchWindowZ(mb, x, yc, zFace, side, w, h, opts) {
    opts = opts || {};
    const s = side;
    const glow = opts.glow === undefined ? 1.55 : opts.glow;
    const glass = opts.glass || P.glassHot;
    const zf = zFace;
    // inner dark reveal + gold outer frame
    addBox(mb, x, yc, zf + s * 0.035, w + 0.20, h + 0.06, 0.10, P.trimDk);
    addDisc(mb, [x, yc + h / 2, zf + s * 0.05], [0, 0, s], w / 2 + 0.105, 10, P.trim);
    addBox(mb, x, yc, zf + s * 0.07, w + 0.07, h + 0.02, 0.08, P.darkGreen);
    addDisc(mb, [x, yc + h / 2, zf + s * 0.082], [0, 0, s], w / 2 + 0.04, 10, P.darkGreen);
    // glowing glass (rectangular body + round arch)
    addBox(mb, x, yc, zf + s * 0.095, w, h, 0.07, glass, { glow });
    addDisc(mb, [x, yc + h / 2, zf + s * 0.112], [0, 0, s], w / 2, 12, glass, { glow: glow + 0.08 });
    // warm-green bloom core in the arch
    addDisc(mb, [x, yc + h / 2 + w * 0.06, zf + s * 0.122], [0, 0, s], w * 0.24, 9, P.glassCore, { glow: glow + 0.35 });
    // gold sill & keystone + little top scroll
    addBox(mb, x, yc - h / 2 - 0.075, zf + s * 0.09, w + 0.36, 0.10, 0.15, P.trim, { colors: { top: P.trimLt, bottom: P.trimDk } });
    addBox(mb, x, yc + h / 2 + w / 2 + 0.06, zf + s * 0.06, 0.13, 0.16, 0.10, P.trimLt);
    addBlob(mb, x, yc - h / 2 - 0.15, zf + s * 0.10, w * 0.22, 0.09, 0.09, 0, 420 + Math.round(x * 7), 0.02, () => P.trim, 0.12);
    // dark-green diamond lattice
    const mz = zf + s * 0.145;
    addBox(mb, x, yc + 0.02, mz, w * 0.085, h + w * 0.55, 0.03, P.darkGreen);
    addBox(mb, x, yc + h * 0.22, mz, w + 0.015, 0.062, 0.03, P.darkGreen);
    addBox(mb, x, yc - h * 0.22, mz, w + 0.015, 0.062, 0.03, P.darkGreen);
    const dl = Math.min(w * 0.90, h * 0.92);
    addBox(mb, x, yc - 0.01, mz, dl, 0.056, 0.03, P.darkGreen, { rz: 0.72 });
    addBox(mb, x, yc - 0.01, mz, dl, 0.056, 0.03, P.darkGreen, { rz: -0.72 });
  }

  function addArchWindowX(mb, xFace, yc, z, faceSign, w, h, opts) {
    opts = opts || {};
    const s = faceSign;
    const glow = opts.glow === undefined ? 1.55 : opts.glow;
    const glass = opts.glass || P.glassHot;
    const xf = xFace;
    addBox(mb, xf + s * 0.035, yc, z, 0.10, h + 0.06, w + 0.20, P.trimDk);
    addDisc(mb, [xf + s * 0.05, yc + h / 2, z], [s, 0, 0], w / 2 + 0.105, 10, P.trim);
    addBox(mb, xf + s * 0.07, yc, z, 0.08, h + 0.02, w + 0.07, P.darkGreen);
    addDisc(mb, [xf + s * 0.082, yc + h / 2, z], [s, 0, 0], w / 2 + 0.04, 10, P.darkGreen);
    addBox(mb, xf + s * 0.095, yc, z, 0.07, h, w, glass, { glow });
    addDisc(mb, [xf + s * 0.112, yc + h / 2, z], [s, 0, 0], w / 2, 12, glass, { glow: glow + 0.08 });
    addDisc(mb, [xf + s * 0.122, yc + h / 2 + w * 0.06, z], [s, 0, 0], w * 0.24, 9, P.glassCore, { glow: glow + 0.35 });
    addBox(mb, xf + s * 0.09, yc - h / 2 - 0.075, z, 0.15, 0.10, w + 0.36, P.trim, { colors: { top: P.trimLt, bottom: P.trimDk } });
    addBox(mb, xf + s * 0.06, yc + h / 2 + w / 2 + 0.06, z, 0.10, 0.16, 0.13, P.trimLt);
    const mx = xf + s * 0.145;
    addBox(mb, mx, yc + 0.02, z, 0.03, h + w * 0.55, w * 0.085, P.darkGreen);
    addBox(mb, mx, yc + h * 0.22, z, 0.03, 0.062, w + 0.015, P.darkGreen);
    addBox(mb, mx, yc - h * 0.22, z, 0.03, 0.062, w + 0.015, P.darkGreen);
    const dl = Math.min(w * 0.90, h * 0.92);
    addBox(mb, mx, yc - 0.01, z, 0.03, dl, 0.056, P.darkGreen, { rx: 0.72 });
    addBox(mb, mx, yc - 0.01, z, 0.03, dl, 0.056, P.darkGreen, { rx: -0.72 });
  }

  const SIDE_WINDOWS = [
    { x: -5.38, w: 0.86, h: 0.84 },
    { x: -3.86, w: 0.86, h: 0.84 }
  ];
  const BACK_WINDOWS = [
    { z: -1.04, w: 0.68, h: 0.86 },
    { z: 0.0, w: 0.74, h: 0.88 },
    { z: 1.04, w: 0.68, h: 0.86 }
  ];
  const WIN_YC = 3.50;

  function addShipWheel(mb, x, y, z, R, deckY) {
    const axis = [1, 0, 0];
    addTorus(mb, [x, y, z], axis, R, 0.07, 14, 5, P.trim, { colB: P.trimLt });
    addTorus(mb, [x, y, z], axis, R * 0.64, 0.04, 12, 4, P.trimDk, { colB: P.trim });
    for (let k = 0; k < 8; k++) {
      const a = k * TAU / 8 + PI / 8;
      const dy = Math.cos(a), dz = Math.sin(a);
      cyl(mb, [x, y + dy * R * 0.2, z + dz * R * 0.2], [x, y + dy * R * 1.02, z + dz * R * 1.02], 0.052, 0.048, 5, P.darkGreen, { palette: P.goldPal, capA: false, capB: false });
      cyl(mb, [x, y + dy * R * 1.0, z + dz * R * 1.0], [x, y + dy * R * 1.34, z + dz * R * 1.34], 0.082, 0.108, 6, P.trim, { palette: P.goldPalLt, capB: true, capA: false });
    }
    cyl(mb, [x - 0.17, y, z], [x + 0.14, y, z], 0.15, 0.12, 8, P.trim, { palette: P.goldPal });
    addBlob(mb, x + 0.17, y, z, 0.12, 0.12, 0.12, 0, 601, 0.02, () => P.trimHot, 0.2);
    // little stand & plinth
    const legZ = 0.36;
    for (const s of [1, -1]) {
      cyl(mb, [x - 0.05, y - 0.10, z + s * legZ], [x - 0.22, deckY + 0.02, z + s * (legZ + 0.16)], 0.062, 0.085, 5, P.darkGreen, { palette: P.mastDark });
    }
    addBox(mb, x - 0.10, deckY + 0.10, z, 0.46, 0.20, 1.20, P.trimDk, { colors: { top: P.trim, bottom: P.trimDeep } });
  }

  function buildSternCastle(mb) {
    const rings = CASTLE.map((st) => ringForStation(st));
    const pal = CASTLE_BAND_PAL;
    for (let i = 0; i < CASTLE.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let seg = 0; seg < 12; seg++) {
        const a = r0[seg], b = r0[seg + 1], c = r1[seg + 1], d = r1[seg];
        mb.tri(a, b, c, bandColor(pal, seg, i, 0, 33));
        mb.tri(a, c, d, bandColor(pal, seg, i, 1, 33));
      }
    }
    // transom fan (stern face)
    {
      const r = rings[0], cx = CASTLE[0][0] - 0.03, cy = (CASTLE[0][2] + CASTLE[0][3]) * 0.5;
      for (let seg = 0; seg < 12; seg++) {
        const col = seg <= 2 || seg >= 9 ? vary(P.goldBand[seg % 4], (seg % 3) * 0.02 - 0.02) : vary(P.hullB[seg % 4], (seg % 3) * 0.02 - 0.02);
        mb.tri([cx, cy, 0], r[seg], r[seg + 1], col);
      }
    }
    // front cap (toward main deck)
    {
      const r = rings[rings.length - 1], st = CASTLE[CASTLE.length - 1], cx = st[0] + 0.03, cy = (st[2] + st[3]) * 0.5;
      for (let seg = 0; seg < 12; seg++) {
        const col = vary(P.hullB[seg % 4], (seg % 3) * 0.02 - 0.02);
        mb.tri([cx, cy, 0], r[seg + 1], r[seg], col);
      }
    }

    // upper deck (poop deck) planking
    addPlankDeck(mb, CASTLE, 0.10, 1.0);

    // gold trim: gunwale cap, upper frieze above the windows, lower belt
    for (const side of [1, -1]) {
      trimLine(mb, CASTLE, side, 0.025, 0.125, P.goldPal, 0.022);
      trimLine(mb, CASTLE, side, 0.155, 0.052, P.goldPal, 0.02);
      trimLine(mb, CASTLE, side, 0.875, 0.066, P.goldPal, 0.02);
    }
    // vertical gold ribs framing the arched windows
    for (const x of [-6.10, -4.62, -3.12, -2.58]) {
      const ring = ringAtX(CASTLE, x, 1.035);
      for (let k = 0; k < ring.length - 1; k++) {
        cyl(mb, ring[k], ring[k + 1], 0.062, 0.062, 5, P.trim, { capA: false, capB: false, palette: P.goldPal });
      }
    }

    // glowing arched side windows (2 per side)
    for (const side of [1, -1]) {
      for (const win of SIDE_WINDOWS) {
        const h = castleAt(win.x);
        const fC = (h.dy - WIN_YC) / (h.dy - h.ky);
        const zFace = side * (sideZAt(CASTLE, win.x, fC) - 0.015);
        addArchWindowZ(mb, win.x, WIN_YC, zFace, side, win.w, win.h, { glow: 1.55 });
      }
    }
    // 3 glowing arched windows across the stern (back view signature)
    const xBack = CASTLE[0][0] - 0.015;
    for (const win of BACK_WINDOWS) {
      addArchWindowX(mb, xBack, WIN_YC, win.z, -1, win.w, win.h, { glow: 1.58 });
    }
    // gold frame bars around the transom windows
    addBox(mb, xBack - 0.06, WIN_YC - 0.66, 0, 0.10, 0.10, 2.72, P.trim, { colors: { left: P.trimLt, right: P.trimDk } });
    addBox(mb, xBack - 0.06, WIN_YC + 0.82, 0, 0.10, 0.10, 2.72, P.trim, { colors: { left: P.trimLt, right: P.trimDk } });
    addBox(mb, xBack - 0.055, WIN_YC + 0.02, 0, 0.08, 1.36, 0.09, P.trim);
    for (const z of [-0.52, 0.52]) addBox(mb, xBack - 0.055, WIN_YC + 0.02, z, 0.08, 1.36, 0.08, P.trim);

    // carved gold scroll ornaments on the stern corners
    for (const side of [1, -1]) {
      addTorus(mb, [-6.28, 4.50, side * 1.78], [0, 0, side], 0.22, 0.085, 10, 4, P.trim, { colB: P.trimLt });
      addBlob(mb, -6.30, 4.50, side * 1.84, 0.11, 0.11, 0.10, 0, 640 + side, 0.02, () => P.trimHot, 0.2);
    }

    // upper-deck railing around sides, stern and front
    const railXs = [-6.06, -5.38, -4.70, -4.02, -3.34, -2.70];
    for (const side of [1, -1]) {
      let prevTop = null, prevMid = null;
      for (let i = 0; i < railXs.length; i++) {
        const x = railXs[i];
        const h = castleAt(x);
        const z = side * sideZAt(CASTLE, x, 0.03) * 0.885;
        const baseY = h.dy - 0.10;
        const topY = baseY + 0.56;
        cyl(mb, [x, baseY, z], [x, topY, z], 0.052, 0.046, 5, P.darkGreenLt, { palette: P.goldPalDk, capA: false });
        addBlob(mb, x, topY + 0.03, z, 0.085, 0.075, 0.085, 0, 520 + i + side, 0.015, () => P.trimLt, 0.15);
        const top = [x, topY, z], mid = [x, baseY + 0.29, z];
        if (prevTop) {
          cyl(mb, prevTop, top, 0.068, 0.068, 5, P.trim, { capA: false, capB: false, palette: P.goldPal });
          cyl(mb, prevMid, mid, 0.034, 0.034, 4, P.ropeLimeDk, { capA: false, capB: false });
        }
        prevTop = top; prevMid = mid;
      }
    }
    // back rail across the stern (spanning the centre with gold rail)
    for (const xRail of [-6.10]) {
      const baseY = castleDeckYAt(xRail);
      const postsZ = [-1.48, -0.90, -0.30, 0.30, 0.90, 1.48];
      let prevTop = null, prevMid = null;
      for (let i = 0; i < postsZ.length; i++) {
        const z = postsZ[i], x = xRail + Math.abs(z) * 0.10;
        cyl(mb, [x, baseY, z], [x, baseY + 0.58, z], 0.052, 0.046, 5, P.darkGreenLt, { palette: P.goldPalDk, capA: false });
        addBlob(mb, x, baseY + 0.61, z, 0.085, 0.075, 0.085, 0, 560 + i, 0.015, () => P.trimLt, 0.15);
        const top = [x, baseY + 0.58, z], mid = [x, baseY + 0.30, z];
        if (prevTop) {
          cyl(mb, prevTop, top, 0.07, 0.07, 5, P.trim, { capA: false, capB: false, palette: P.goldPal });
          cyl(mb, prevMid, mid, 0.036, 0.036, 4, P.ropeLimeDk, { capA: false, capB: false });
        }
        prevTop = top; prevMid = mid;
      }
    }
    // front rail of the poop deck
    {
      const xRail = -2.72, baseY = castleDeckYAt(xRail);
      const postsZ = [-1.42, -0.72, 0, 0.72, 1.42];
      let prevTop = null, prevMid = null;
      for (let i = 0; i < postsZ.length; i++) {
        const z = postsZ[i];
        cyl(mb, [xRail, baseY, z], [xRail, baseY + 0.54, z], 0.05, 0.044, 5, P.darkGreenLt, { palette: P.goldPalDk, capA: false });
        addBlob(mb, xRail, baseY + 0.57, z, 0.08, 0.07, 0.08, 0, 580 + i, 0.015, () => P.trimLt, 0.15);
        const top = [xRail, baseY + 0.54, z], mid = [xRail, baseY + 0.28, z];
        if (prevTop) {
          cyl(mb, prevTop, top, 0.066, 0.066, 5, P.trim, { capA: false, capB: false, palette: P.goldPal });
          cyl(mb, prevMid, mid, 0.034, 0.034, 4, P.ropeLimeDk, { capA: false, capB: false });
        }
        prevTop = top; prevMid = mid;
      }
    }

    // ship's wheel on the poop deck
    addShipWheel(mb, -4.08, castleDeckYAt(-4.08) + 1.10, 0, 0.46, castleDeckYAt(-4.08));
  }

  /* ══════════════════════════════════════════════════════════════
     Masts, yards, crow's nest, rigging, rope ladder
     ══════════════════════════════════════════════════════════════ */

  function addGoldBand(mb, x, y, r, h) {
    cyl(mb, [x, y - h / 2, 0], [x, y + h / 2, 0], r, r, 9, P.trim, { palette: P.goldPalLt, capA: false, capB: false });
  }

  function buildMasts(mb) {
    const m = MASTS.main, f = MASTS.fore;
    // ── main mast (two tapering sections) ──
    cyl(mb, [m.x, 1.78, 0], [m.x, 8.86, 0], 0.37, 0.285, 10, P.darkGreen, { palette: P.mastPal, capA: false, capB: false });
    cyl(mb, [m.x, 8.86, 0], [m.x, m.topY, 0], 0.255, 0.105, 9, P.darkGreenLt, { palette: P.mastPal, capA: false, capB: false });
    for (const b of [[4.20, 0.365, 0.17], [6.32, 0.345, 0.16], [8.50, 0.325, 0.14], [8.88, 0.31, 0.20], [10.24, 0.285, 0.15], [11.98, 0.235, 0.15], [12.92, 0.165, 0.12]]) {
      addGoldBand(mb, m.x, b[0], b[1], b[2]);
    }
    // mast cap & glowing ghost-orb finial
    cyl(mb, [m.x, 13.08, 0], [m.x, 13.25, 0], 0.14, 0.09, 8, P.trim, { palette: P.goldPalLt });
    addCone(mb, [m.x, 13.25, 0], [m.x, 13.48, 0], 0.085, 6, P.trimLt);
    addBlob(mb, m.x, 13.42, 0, 0.145, 0.145, 0.145, 0, 701, 0.02, () => P.glass, 1.65);

    // ── fore mast ──
    cyl(mb, [f.x, 1.95, 0], [f.x, 7.66, 0], 0.305, 0.23, 9, P.darkGreen, { palette: P.mastPal, capA: false, capB: false });
    cyl(mb, [f.x, 7.66, 0], [f.x, f.topY, 0], 0.205, 0.085, 8, P.darkGreenLt, { palette: P.mastPal, capA: false, capB: false });
    for (const b of [[4.00, 0.30, 0.16], [5.90, 0.276, 0.14], [7.32, 0.252, 0.13], [7.68, 0.245, 0.19], [9.56, 0.19, 0.13], [10.18, 0.125, 0.10]]) {
      addGoldBand(mb, f.x, b[0], b[1], b[2]);
    }
    cyl(mb, [f.x, 10.34, 0], [f.x, 10.48, 0], 0.11, 0.07, 7, P.trim, { palette: P.goldPalLt });
    addCone(mb, [f.x, 10.48, 0], [f.x, 10.67, 0], 0.075, 6, P.trimLt);
    addBlob(mb, f.x, 10.63, 0, 0.115, 0.115, 0.115, 0, 703, 0.02, () => P.glass, 1.65);

    // ── yards (slightly swelled & bowed up at the tips) ──
    addYard(mb, YARD.main, true);
    addYard(mb, YARD.mainTop, false);
    addYard(mb, YARD.fore, true);
    addYard(mb, YARD.foreTop, false);

    // bright lime rope wraps around the main mast (and bowsprit coil is added in buildBow)
    for (let k = 0; k < 4; k++) {
      addTorus(mb, [m.x, 4.02 + k * 0.105, 0], [0, 1, 0], 0.40, 0.078, 10, 5, k % 2 ? P.ropeLime : P.ropeLimeDk, { colB: P.ropeLimeHot, glow: 0.22 });
    }
    for (let k = 0; k < 3; k++) {
      addTorus(mb, [m.x, 6.16 + k * 0.095, 0], [0, 1, 0], 0.372, 0.07, 10, 5, k % 2 ? P.ropeLimeDk : P.ropeLime, { colB: P.ropeLimeHot, glow: 0.2 });
    }
    for (let k = 0; k < 2; k++) {
      addTorus(mb, [f.x, 5.76 + k * 0.09, 0], [0, 1, 0], 0.30, 0.064, 10, 5, k % 2 ? P.ropeLime : P.ropeLimeDk, { colB: P.ropeLimeHot, glow: 0.2 });
    }

    // ── big crow's nest on the main mast ──
    const nx = m.x, ny = m.nestY;
    cyl(mb, [nx, ny - 0.42, 0], [nx, ny - 0.28, 0], 0.84, 0.80, 12, P.trim, { palette: P.goldPal, capA: true, capB: true });
    cyl(mb, [nx, ny - 0.28, 0], [nx, ny + 0.27, 0], 0.68, 0.88, 12, P.darkGreenLt, { palette: P.mastPal, capA: false, capB: false });
    addTorus(mb, [nx, ny + 0.28, 0], [0, 1, 0], 0.88, 0.075, 14, 5, P.trim, { colB: P.trimLt });
    addTorus(mb, [nx, ny - 0.27, 0], [0, 1, 0], 0.70, 0.06, 12, 4, P.trimDk, { colB: P.trim });
    for (let k = 0; k < 10; k++) {
      const a = k / 10 * TAU;
      const r0 = 0.70, r1 = 0.905;
      cyl(mb, [nx + Math.cos(a) * r0, ny - 0.24, Math.sin(a) * r0], [nx + Math.cos(a) * r1, ny + 0.24, Math.sin(a) * r1], 0.045, 0.045, 4, P.trimLt, { palette: P.goldPal, capA: false, capB: false });
    }
    addDisc(mb, [nx, ny + 0.16, 0], [0, 1, 0], 0.83, 12, P.darkGreen);
    // little glowing ghost-lantern hanging under the nest
    cyl(mb, [nx, ny - 0.62, 0], [nx, ny - 0.40, 0], 0.05, 0.05, 5, P.trim, { capA: false });
    addBlob(mb, nx, ny - 0.69, 0, 0.14, 0.17, 0.14, 0, 705, 0.02, () => P.glass, 1.6);
  }

  function addYard(mb, y, slimmer) {
    const pts = [
      [y.x, y.y + y.rise, -y.half],
      [y.x, y.y + y.rise * 0.22, -y.half * 0.48],
      [y.x, y.y, 0],
      [y.x, y.y + y.rise * 0.22, y.half * 0.48],
      [y.x, y.y + y.rise, y.half]
    ];
    for (let i = 0; i < pts.length - 1; i++) {
      const r0 = i === 0 || i === pts.length - 2 ? y.r * 0.70 : y.r;
      const r1 = i === 0 || i === pts.length - 2 ? y.r : (i === 1 || i === pts.length - 3 ? y.r : y.r * 0.86);
      cyl(mb, pts[i], pts[i + 1], r0, i === 0 || i === pts.length - 2 ? y.r : y.r * 0.94, 7, P.darkGreen, { palette: P.mastPal, capA: false, capB: false });
    }
    // gold end knobs + iron/gold collars
    for (const s of [-1, 1]) {
      addBlob(mb, y.x, y.y + y.rise + 0.02, s * (y.half + 0.09), y.r * 1.12, y.r * 1.12, y.r * 1.12, 0, 720 + (s > 0 ? 1 : 0), 0.02, () => P.trimLt, 0.28);
      addTorus(mb, [y.x, y.y + y.rise * 0.72, s * y.half * 0.82], [0, 0, 1], y.r * 1.1, y.r * 0.34, 8, 4, P.trim, { colB: P.trimLt });
    }
    // central lashings
    addTorus(mb, [y.x, y.y + 0.01, y.r * 1.25], [0, 0, 1], y.r * 1.15, y.r * 0.34, 8, 4, P.ropeLimeDk, { colB: P.ropeLime });
    addTorus(mb, [y.x, y.y + 0.01, -y.r * 1.25], [0, 0, 1], y.r * 1.15, y.r * 0.34, 8, 4, P.ropeLimeDk, { colB: P.ropeLime });
  }

  function buildRigging(mb) {
    const m = MASTS.main, f = MASTS.fore;
    const rope = (a, b, r, col, sides) => cyl(mb, a, b, r, r, sides || 5, col, { capA: false, capB: false, palette: col === P.trim ? P.goldPal : (col === P.ropeLime ? [P.ropeLime, P.ropeLimeDk] : null) });

    // long stays between masts and bowsprit
    rope([m.x, 12.88, 0], [f.x, 10.24, 0], 0.062, P.trim);
    rope([m.x, 10.0, 0], [f.x, 7.78, 0], 0.048, P.rope);
    rope([f.x, 10.18, 0], [10.34, 4.42, 0], 0.064, P.trim);
    rope([f.x, 8.95, 0], [8.26, 3.94, 0], 0.05, P.rope);
    rope([10.30, 4.40, 0], [7.00, 3.18, 0], 0.052, P.ropeLime);
    rope([10.05, 4.30, 0], [6.10, 3.12, 1.12], 0.042, P.rope);
    rope([10.05, 4.30, 0], [6.10, 3.12, -1.12], 0.042, P.rope);

    // backstays from the main masthead to the stern corners
    for (const side of [1, -1]) {
      rope([m.x, 12.78, 0], [-5.98, 5.25, side * 1.80], 0.052, P.rope);
      rope([m.x, 9.42, 0], [-5.92, 5.38, side * 1.98], 0.046, P.trim);
    }

    // shrouds (main mast → gunwale)
    for (const side of [1, -1]) {
      for (const x of [-1.92, -0.42, 1.08]) {
        const h = hullAt(x);
        rope([m.x, 9.44, 0], [x, h.dy - 0.02, side * (h.b * 0.90 + 0.05)], 0.048, P.ropeLt);
      }
      for (const x of [2.20, 3.48, 4.72]) {
        const h = hullAt(x);
        rope([f.x, 8.72, 0], [x, h.dy - 0.02, side * (h.b * 0.90 + 0.05)], 0.045, P.ropeLt);
      }
    }

    // lifts & braces for the yards
    for (const side of [1, -1]) {
      rope([YARD.main.x, YARD.main.y + YARD.main.rise, side * YARD.main.half], [m.x, 9.62, 0], 0.04, P.rope);
      rope([YARD.main.x, YARD.main.y + YARD.main.rise, side * YARD.main.half], [-2.65, 4.95, side * 1.95], 0.038, P.ropeLt);
      rope([YARD.mainTop.x, YARD.mainTop.y + YARD.mainTop.rise, side * YARD.mainTop.half], [m.x, 13.05, 0], 0.036, P.rope);
      rope([YARD.fore.x, YARD.fore.y + YARD.fore.rise, side * YARD.fore.half], [f.x, 10.28, 0], 0.038, P.rope);
      rope([YARD.foreTop.x, YARD.foreTop.y + YARD.foreTop.rise, side * YARD.foreTop.half], [f.x, 10.34, 0], 0.034, P.rope);
    }
  }

  // Chunky rope ladder climbing the starboard side of the main sail
  function buildRopeLadder(mb) {
    const xA = -0.34, xB = 0.36;
    const zBot = 2.78, zTop = 2.30;
    const yBot = deckYAt(0.0) + 0.06, yTop = 8.76;
    for (const x of [xA, xB]) {
      cyl(mb, [x, yBot, zBot], [x, yTop, zTop], 0.06, 0.055, 5, P.ropeLime, { palette: [P.ropeLime, P.ropeLimeDk, P.ropeLimeHot], capA: false, capB: false });
    }
    const rungs = 15;
    for (let i = 1; i <= rungs; i++) {
      const t = i / (rungs + 1);
      const y = lerp(yBot, yTop, t);
      const z = lerp(zBot, zTop, t);
      // sagging cartoon rungs
      cyl(mb, [xA, y + 0.02, z], [xB, y + 0.02, z], 0.048, 0.048, 5, P.ropeLt, { palette: [P.ropeLt, P.trim, P.ropeLt], capA: false, capB: false });
      cyl(mb, [xA, y + 0.02, z], [xA + 0.10, y + 0.02, z], 0.064, 0.064, 5, P.trimLt, { capA: false, capB: true });
      cyl(mb, [xB, y + 0.02, z], [xB - 0.10, y + 0.02, z], 0.064, 0.064, 5, P.trimLt, { capA: false, capB: true });
    }
    // two extra lime ratlines from rail to the crow's nest
    for (const x of [0.52, -0.92]) {
      const h = hullAt(x);
      cyl(mb, [x, h.dy, 2.70], [MASTS.main.x + (x + 0.2) * 0.2, MASTS.main.nestY - 0.30, 1.0], 0.04, 0.04, 4, P.ropeLt, { capA: false, capB: false });
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Deck fittings: hatch, barrels, buoys, capstan, rope coils
     ══════════════════════════════════════════════════════════════ */

  function buildDeckFittings(mb) {
    // ── glowing cargo hatch with gold-brown grille ──
    {
      const hx = -1.52, hz = 0.10, hw = 1.22, hd = 1.10;
      const y0 = deckYAt(hx) + 0.035;
      addBox(mb, hx, y0, hz, hw + 0.34, 0.11, hd + 0.34, P.trimDk, { colors: { top: P.trim, bottom: P.trimDeep } });
      addBox(mb, hx, y0 + 0.04, hz, hw, 0.07, hd, P.darkGreen, { colors: { top: C('#17392c') } });
      // eerie glow beneath the grating
      addBox(mb, hx, y0 + 0.085, hz, hw * 0.84, 0.025, hd * 0.84, P.glassDim, { glow: 0.55 });
      // raised frame bars
      for (const sz of [-1, 1]) addBox(mb, hx, y0 + 0.12, hz + sz * (hd / 2 + 0.08), hw + 0.34, 0.15, 0.16, P.trim, { colors: { top: P.trimLt } });
      for (const sx of [-1, 1]) addBox(mb, hx + sx * (hw / 2 + 0.08), y0 + 0.12, hz, 0.16, 0.15, hd + 0.30, P.trim, { colors: { top: P.trimLt } });
      // grille bars
      for (let k = -2; k <= 2; k++) {
        addBox(mb, hx + k * hw * 0.2, y0 + 0.12, hz, 0.07, 0.08, hd * 0.92, P.trimDk);
        addBox(mb, hx, y0 + 0.125, hz + k * hd * 0.2, hw * 0.92, 0.07, 0.07, P.trimDk);
      }
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        addBlob(mb, hx + sx * (hw / 2 + 0.1), y0 + 0.19, hz + sz * (hd / 2 + 0.1), 0.085, 0.075, 0.085, 0, 820 + sx * 2 + sz, 0.015, () => P.trimHot, 0.24);
      }
    }

    // ── barrels (green staves, gold hoops) ──
    function addBarrel(x, z, s) {
      const y0 = deckYAt(x);
      const col = P.hullB[1];
      cyl(mb, [x, y0, z], [x, y0 + 0.44 * s, z], 0.30 * s, 0.39 * s, 9, col, { palette: P.hullB, capA: false, capB: false });
      cyl(mb, [x, y0 + 0.44 * s, z], [x, y0 + 0.88 * s, z], 0.39 * s, 0.30 * s, 9, col, { palette: P.hullB, capA: false, capB: true });
      addDisc(mb, [x, y0 + 0.885 * s, z], [0, 1, 0], 0.27 * s, 9, P.hullA[0]);
      for (const yy of [0.10, 0.44, 0.78]) {
        addTorus(mb, [x, y0 + yy * s, z], [0, 1, 0], lerp(0.31, 0.395, 1 - Math.abs(yy - 0.44) / 0.44) * s, 0.055 * s, 12, 4, P.trim, { colB: P.trimLt });
      }
      addBlob(mb, x, y0 + 0.935 * s, z, 0.10 * s, 0.075 * s, 0.10 * s, 0, 840 + Math.round(x * 7), 0.02, () => P.trimLt, 0.2);
    }
    addBarrel(1.52, 1.96, 0.92);
    addBarrel(2.08, -1.70, 0.78);
    addBarrel(-2.08, -1.92, 0.74);

    // ── round ghost-buoys (glowing lime globes with gold belts) ──
    function addBuoy(x, z, r) {
      const y = deckYAt(x) + r + 0.04;
      addBlob(mb, x, y, z, r, r, r, 1, 860 + Math.round(x * 5), 0.02, (n) => (n[1] > 0.35 ? P.hullA[2] : P.hullD[2]), 0.04);
      addTorus(mb, [x, y, z], [0, 1, 0], r * 0.92, r * 0.14, 12, 4, P.trim, { colB: P.trimLt });
      addTorus(mb, [x, y, z], [0.92, 0.38, 0], r * 0.92, r * 0.12, 12, 4, P.trimDk, { colB: P.trim });
      addBlob(mb, x, y + r * 0.72, z, r * 0.25, r * 0.16, r * 0.25, 0, 870 + Math.round(x * 3), 0.01, () => P.glass, 1.35);
    }
    addBuoy(3.75, 1.54, 0.31);
    addBuoy(3.98, -1.26, 0.27);

    // ── rope coils on deck ──
    function addCoil(x, z, R) {
      const y = deckYAt(x);
      addTorus(mb, [x, y + 0.075, z], [0, 1, 0], R, 0.075, 14, 5, P.ropeLimeDk, { colB: P.ropeLt, glow: 0.08 });
      addTorus(mb, [x, y + 0.19, z], [0, 1, 0], R * 0.86, 0.07, 14, 5, P.ropeLt, { colB: P.ropeLimeDk });
      addTorus(mb, [x, y + 0.29, z], [0, 1, 0], R * 0.58, 0.062, 12, 5, P.ropeLimeDk, { colB: P.ropeLime });
      addBlob(mb, x, y + 0.24, z, R * 0.38, 0.08, R * 0.38, 0, 880 + Math.round(x * 11), 0.02, () => P.darkGreen, 0);
    }
    addCoil(2.38, 2.18, 0.29);
    addCoil(-2.06, 2.02, 0.25);
    addCoil(4.62, -1.25, 0.22);

    // ── capstan just forward of the main mast ──
    {
      const cx = 0.92, cz = -0.30, y0 = deckYAt(cx);
      cyl(mb, [cx, y0, cz], [cx, y0 + 0.46, cz], 0.34, 0.28, 9, P.darkGreen, { palette: P.mastPal, capA: false, capB: true });
      addTorus(mb, [cx, y0 + 0.40, cz], [0, 1, 0], 0.30, 0.065, 10, 4, P.trim, { colB: P.trimLt });
      addTorus(mb, [cx, y0 + 0.12, cz], [0, 1, 0], 0.36, 0.065, 10, 4, P.trimDk, { colB: P.trim });
      for (let k = 0; k < 4; k++) {
        const a = k * PI / 4 + 0.3;
        cyl(mb, [cx - Math.cos(a) * 0.52, y0 + 0.52, cz - Math.sin(a) * 0.52], [cx + Math.cos(a) * 0.52, y0 + 0.52, cz + Math.sin(a) * 0.52], 0.06, 0.06, 5, P.trimLt, { palette: P.goldPalLt, capA: true, capB: true });
      }
      addBlob(mb, cx, y0 + 0.56, cz, 0.15, 0.10, 0.15, 0, 890, 0.02, () => P.trim, 0.15);
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Lanterns + posts, ghost thrusters
     ══════════════════════════════════════════════════════════════ */

  function addLantern(mb, x, y, z, s) {
    // glowing lime glass body (chunky hexagonal lantern)
    cyl(mb, [x, y - 0.25 * s, z], [x, y + 0.23 * s, z], 0.23 * s, 0.20 * s, 6, P.glass, {
      glow: 1.7, palette: [P.glassHot, P.glass, P.glassDim, P.glassHot, P.glass, P.glassDim], capA: false, capB: false
    });
    // inner bright core
    addBlob(mb, x, y, z, 0.14 * s, 0.20 * s, 0.14 * s, 0, 910 + Math.round(x * 5 + z), 0.02, () => P.glassCore, 2.1);
    // gold cage ribs
    for (let k = 0; k < 6; k++) {
      const a = k / 6 * TAU + PI / 6;
      const px = Math.cos(a) * 0.225 * s, pz = Math.sin(a) * 0.225 * s;
      cyl(mb, [x + px, y - 0.27 * s, z + pz], [x + px * 0.92, y + 0.25 * s, z + pz * 0.92], 0.042 * s, 0.036 * s, 4, P.trim, { capA: false, capB: false, palette: P.goldPal });
    }
    // top and bottom plates, pagoda roof & finial
    cyl(mb, [x, y - 0.34 * s, z], [x, y - 0.25 * s, z], 0.33 * s, 0.25 * s, 6, P.trim, { palette: P.goldPal, capA: true, capB: false });
    addCone(mb, [x, y - 0.34 * s, z], [x, y - 0.55 * s, z], 0.10 * s, 5, P.trimLt);
    addBlob(mb, x, y - 0.58 * s, z, 0.075 * s, 0.09 * s, 0.075 * s, 0, 911, 0.02, () => P.trimHot, 0.25);
    cyl(mb, [x, y + 0.22 * s, z], [x, y + 0.33 * s, z], 0.27 * s, 0.37 * s, 6, P.trim, { palette: P.goldPal, capA: false, capB: true });
    addCone(mb, [x, y + 0.33 * s, z], [x, y + 0.65 * s, z], 0.36 * s, 6, P.trim, { palette: P.goldPalLt });
    addBlob(mb, x, y + 0.68 * s, z, 0.075 * s, 0.085 * s, 0.075 * s, 0, 913, 0.02, () => P.trimHot, 0.3);
    addTorus(mb, [x, y + 0.78 * s, z], [0, 0, 1], 0.085 * s, 0.03 * s, 8, 4, P.trimLt);
  }

  function buildLanterns(mb) {
    const m = MASTS.main;
    // tall, slightly curled lamp posts at the stern corners
    for (const side of [1, -1]) {
      const bx = -6.04, bz = side * 2.04;
      let prev = [bx, 4.88, bz];
      const pts = [[bx, 5.70, bz], [bx + 0.02, 6.50, bz], [bx + 0.14, 6.88, bz * 0.995], [bx + 0.25, 6.93, bz]];
      for (const p of pts) {
        cyl(mb, prev, p, 0.085, 0.075, 6, P.trim, { palette: P.goldPal });
        prev = p;
      }
      // curl at top
      addTorus(mb, [bx + 0.06, 6.82, bz], [0, 0, 1], 0.20, 0.07, 10, 4, P.trimLt, { colB: P.trim });
      // lantern hangs from the hook
      addLantern(mb, LANTERNS[side > 0 ? 0 : 1].x, LANTERNS[side > 0 ? 0 : 1].y, LANTERNS[side > 0 ? 0 : 1].z, LANTERNS[side > 0 ? 0 : 1].s);
      cyl(mb, [bx + 0.25, 6.93, bz], [LANTERNS[side > 0 ? 0 : 1].x, LANTERNS[side > 0 ? 0 : 1].y + 0.90, LANTERNS[side > 0 ? 0 : 1].z], 0.032, 0.032, 4, P.trimDk, { capA: false, capB: false });
    }

    // bow lamp posts on the raised fore-deck rail
    for (const side of [1, -1]) {
      const L = LANTERNS[side > 0 ? 2 : 3];
      const h = hullAt(L.x);
      const bx = L.x, bz = side * h.b * 0.875, baseY = h.dy;
      let prev = [bx, baseY - 0.05, bz];
      const pts = [[bx, baseY + 0.38, bz], [bx, L.y - 0.10, L.z]];
      for (const p of pts) {
        cyl(mb, prev, p, 0.095, 0.08, 6, P.darkGreenLt, { palette: P.mastPal });
        prev = p;
      }
      addTorus(mb, [bx, baseY + 0.46, bz], [0, 0, 1], 0.17, 0.065, 9, 4, P.trim, { colB: P.trimLt });
      addBlob(mb, bx, baseY + 0.63, bz, 0.085, 0.085, 0.085, 0, 930 + side, 0.02, () => P.trimHot, 0.28);
      addLantern(mb, L.x, L.y, L.z, L.s);
      cyl(mb, [bx, L.y - 0.04, bz], [L.x, L.y + 0.86 * L.s, L.z], 0.032, 0.032, 4, P.trimDk, { capA: false, capB: false });
    }

    // two smaller lanterns at the front of the poop deck
    for (const side of [1, -1]) {
      const L = LANTERNS[side > 0 ? 4 : 5];
      const h = castleAt(-2.96);
      const bx = -2.98, bz = side * 2.11, baseY = h.dy - 0.12;
      cyl(mb, [bx, baseY, bz], [bx, L.y + 0.30, bz], 0.06, 0.052, 5, P.trim, { palette: P.goldPal });
      addTorus(mb, [bx, L.y + 0.26, bz], [0, 0, 1], 0.115, 0.048, 8, 4, P.trimLt, { colB: P.trim });
      addLantern(mb, L.x, L.y, L.z, L.s);
      cyl(mb, [bx, L.y + 0.30, bz], [L.x, L.y + 0.86 * L.s, L.z], 0.026, 0.026, 4, P.trimDk, { capA: false, capB: false });
    }
  }

  function buildThrusters(mb) {
    for (const p of PODS) {
      // stubby gold-banded ghost engine pod tucked under the stern
      cyl(mb, [-5.62, p.y, p.z], [-6.42, p.y, p.z], 0.36, 0.52, 10, P.darkGreen, { palette: P.mastDark, capA: true, capB: false });
      for (const bx of [-5.82, -6.14, -6.38]) {
        addTorus(mb, [bx, p.y, p.z], [1, 0, 0], bx < -6.3 ? 0.50 : 0.45, 0.075, 12, 4, P.trim, { colB: P.trimLt });
      }
      addDisc(mb, [-6.43, p.y, p.z], [-1, 0, 0], 0.40, 12, P.darkGreen, { glow: 0.08 });
      addDisc(mb, [-6.445, p.y, p.z], [-1, 0, 0], 0.34, 12, P.glass, { glow: 1.55 });
      addDisc(mb, [-6.455, p.y, p.z], [-1, 0, 0], 0.23, 10, P.glassHot, { glow: 1.95 });
      // fins
      for (const a of [0.25, PI - 0.25, PI / 2 + 0.15, -PI / 2 - 0.15]) {
        const ey = Math.cos(a), ez = Math.sin(a);
        addBox(mb, -6.05, p.y + ey * 0.55, p.z + ez * 0.55, 0.42, 0.16, 0.26, P.trimDk, { rx: -a + PI / 2, colors: { top: P.trim, bottom: P.trimDeep } });
      }
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Neon glowing sails (baked emissive mesh, like the Sculta Dutchman)
     ══════════════════════════════════════════════════════════════ */

  const SAIL_DEFS = [
    {
      id: 'main', planeX: -0.06, yardY: 8.80, height: 4.62, wTop: 7.45, wBot: 8.85, bulge: 0.96,
      cols: 54, rows: 32, headSwag: 0.12, loops: 7, cornerCut: 0.17, footWobble: 0.045, footWaves: 5,
      phase: 0.25, pattern: 'main',
      tears: [[0.835, 0.935, 0.55], [0.055, 0.155, 0.62], [0.335, 0.385, 0.89], [0.665, 0.715, 0.87]]
    },
    {
      id: 'maintop', planeX: -0.04, yardY: 11.98, height: 1.82, wTop: 4.55, wBot: 5.30, bulge: 0.62,
      cols: 34, rows: 13, headSwag: 0.08, loops: 6, cornerCut: 0.20, footWobble: 0.055, footWaves: 4,
      phase: 1.35, pattern: 'top',
      tears: [[0.05, 0.14, 0.56], [0.83, 0.94, 0.50]]
    },
    {
      id: 'fore', planeX: 3.84, yardY: 7.60, height: 3.38, wTop: 3.95, wBot: 5.15, bulge: 0.84,
      cols: 36, rows: 21, headSwag: 0.10, loops: 5, cornerCut: 0.19, footWobble: 0.05, footWaves: 4,
      phase: 2.5, pattern: 'fore',
      tears: [[0.83, 0.93, 0.55], [0.06, 0.16, 0.63]]
    },
    {
      id: 'foretop', planeX: 3.88, yardY: 9.53, height: 1.14, wTop: 2.25, wBot: 2.96, bulge: 0.46,
      cols: 24, rows: 9, headSwag: 0.06, loops: 4, cornerCut: 0.17, footWobble: 0.05, footWaves: 3,
      phase: 3.6, pattern: 'top2',
      tears: [[0.04, 0.16, 0.55], [0.82, 0.95, 0.56]]
    }
  ];

  // Glowing lime sail cloth palette (linear RGB)
  const SC = {
    l: C('#aaef35'),  // main lime cloth
    L: C('#ceff63'),  // sunlit/hot fold
    m: C('#bdf94a'),  // secondary cloth
    d: C('#86d42c'),  // shaded cloth
    D: C('#58a71f'),  // deep edge / hem
    s: C('#6bbb25'),  // seam
    p: C('#4a8f21'),  // dark repair patch
    k: C('#04110c'),  // black skull emblem
    b: C('#0b2017'),  // soft black (bones)
    g: C('#dcff7e')   // glowing cut-outs (eyes / nose / teeth)
  };
  const SC_GLOW = {
    l: 0.86, L: 0.96, m: 0.88, d: 0.72, D: 0.56, s: 0.54, p: 0.46, k: 0.02, b: 0.12, g: 1.28
  };

  function sailPos(def, u, v) {
    const s = (u + 1) * 0.5;
    const vv = clamp(v, 0, 1);
    const topW = def.wTop, botW = def.wBot;
    const halfW = 0.5 * (topW + (botW - topW) * Math.pow(vv, 0.82));
    const z = u * halfW;
    const profile = Math.pow(Math.max(1 - u * u, 0), 0.62);
    const swell = profile * Math.sin(clamp(vv * 0.94 + 0.04, 0, 1) * PI * 0.92 + 0.08);
    const ripple = 0.07 * Math.sin(u * 8.2 + vv * 6.6 + def.phase * 2.0) * Math.pow(vv, 0.7) * Math.max(0, 1 - u * u);
    const x = def.planeX + def.bulge * swell + ripple;
    const lf = (s * def.loops) % 1;
    const swag = def.headSwag * Math.pow(Math.sin(PI * lf), 2);
    const y = def.yardY - swag - vv * def.height;
    return [x, y, z];
  }

  function clipSeg(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay;
    const t = clamp(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy || 1e-6), 0, 1);
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  // The big cartoon skull-with-grin crest for the main sail.
  // ex, ey are sail-plane coordinates in local units relative to the emblem center.
  function emblemCode(ex, ey) {
    // ── crossed bones behind the skull ──
    const boneSlope = 0.44, span = 2.08, boneCy = 0.86, boneThick = 0.155;
    const norm = Math.hypot(1, boneSlope);
    for (const sgn of [-1, 1]) {
      const a = [-span, boneCy - sgn * boneSlope * span];
      const b = [span, boneCy + sgn * boneSlope * span];
      if (clipSeg(ex, ey, a[0], a[1], b[0], b[1]) <= boneThick) return 'k';
      // rounded knuckle ends
      for (const end of [a, b]) {
        const dx = ex - end[0], dy = ey - end[1];
        const ux = sgn / norm, uy = -boneSlope * sgn / norm; // perpendicular-ish
        for (const k of [-1, 1]) {
          const kx = end[0] + ux * 0.17 * k, ky = end[1] + uy * 0.17 * k;
          if (Math.hypot(ex - kx, ey - ky) <= 0.205) return 'k';
        }
      }
    }
    // ── huge crescent grin swirling beneath the skull ──
    {
      const cy = 0.02, R = 1.82;
      const rr = Math.hypot(ex, ey - cy);
      const ang = Math.atan2(ey - cy, ex);
      if (ang > 0.58 && ang < PI - 0.58 && Math.abs(rr - R) <= 0.205) return 'k';
      // curled knobs at the ends of the smile
      for (const sgn of [-1, 1]) {
        const exx = Math.cos(0.58) * R * sgn, eyy = cy + Math.sin(0.58) * R;
        if (Math.hypot(ex - exx, ey - eyy) <= 0.27) return 'k';
      }
    }
    // ── skull silhouette ──
    const sy = ey + 0.35; // skull-local y, downward
    const cran = (ex * ex) / (1.06 * 1.06) + (sy * sy) / (0.94 * 0.94) <= 1;
    const jawW = 0.70;
    const jaw = Math.abs(ex) <= jawW && sy > 0.30 && sy < 1.20 &&
      (sy < 1.02 || Math.abs(ex) <= jawW * Math.sqrt(Math.max(0, 1 - ((sy - 1.02) / 0.18) ** 2)));
    if (cran || jaw) {
      // glowing eye sockets
      for (const sgn of [-1, 1]) {
        const dx = Math.abs(ex) - 0.45, dy = sy - 0.02;
        if ((dx * dx) / (0.265 * 0.265) + (dy * dy) / (0.31 * 0.31) <= 1) return 'g';
      }
      // nose cavity (upside-down triangle)
      if (sy > 0.36 && sy < 0.58) {
        const nw = 0.135 * (1 - (sy - 0.36) / 0.24);
        if (Math.abs(ex) < Math.max(0.035, nw)) return 'g';
      }
      // toothy grin gaps
      if (sy > 0.86 && sy < 1.20) {
        if (sy < 0.94) return 'g';
        if (Math.abs(ex) < 0.055 || Math.abs(Math.abs(ex) - 0.29) < 0.062) return 'g';
      }
      return 'k';
    }
    return null;
  }

  function cellColor(code, i, j, def) {
    const base = SC[code] || SC.l;
    const k = 1 + (hash2(i * 7 + 5, j * 9 + 3, 53 + def.cols) - 0.5) * (code === 'k' || code === 'g' || code === 'b' ? 0.02 : 0.06);
    return [clamp(base[0] * k, 0, 1.3), clamp(base[1] * k, 0, 1.3), clamp(base[2] * k, 0, 1.3)];
  }

  function clothCode(def, i, j, cols, rows, uc, vc) {
    // panel seams with bright folds
    const panels = 5;
    const panel = Math.max(4, Math.round(cols / panels));
    const pi = i % panel;
    if (j === 0 || j === rows - 1) return 'D';
    if (j === 1) return 'L';
    if (j === rows - 2) return 'd';
    if (pi === 0) return 's';
    if (pi === 1) return 'L';
    if (pi === panel - 1) return 'd';
    // horizontal seam strips
    const hrow = Math.round(rows * 0.36);
    if (j === hrow) return 's';
    if (j === hrow + 1) return 'L';
    // fold highlights & soft vertical ripples
    if ((i * 3 + j * 2 + def.cols) % 23 === 0 && vc > 0.12 && vc < 0.9) return 'L';
    if ((uc + 1) * 0.5 > 0.5 && pi === Math.floor(panel * 0.55) && vc > 0.2) return 'd';
    // gentle diagonal cloth shading bands
    if (Math.sin(uc * 5.2 + vc * 4.4 + def.phase) > 0.82) return 'd';
    if (Math.sin(uc * 5.2 + vc * 4.4 + def.phase) < -0.86) return 'L';
    return 'l';
  }

  function sailCellCode(def, i, j, cols, rows) {
    const uc = -1 + 2 * (i + 0.5) / cols;
    const vc = (j + 0.5) / rows;
    if (def.pattern === 'main') {
      const ex = uc * ((def.wTop + def.wBot) * 0.25);
      const ey = vc * def.height - 0.42 * def.height;
      const emb = emblemCode(ex, ey);
      if (emb) return emb;
      return clothCode(def, i, j, cols, rows, uc, vc);
    }
    if (def.pattern === 'top') {
      // decorative darker lime band along the foot + diagonal banner bands
      if (Math.sin(uc * 4.2 + vc * 3.6 + 0.8) > 0.86) return 'd';
      if (vc > 0.80 && vc < 0.93) return 's';
      if (vc > 0.93) return 'D';
      if (Math.abs(uc) < 0.12 && vc > 0.16 && vc < 0.82) return 'L';
      return clothCode(def, i, j, cols, rows, uc, vc);
    }
    if (def.pattern === 'fore') {
      // cartoon patched look: a deep-green repair patch & stitch border
      const s = (uc + 1) * 0.5;
      if (s > 0.17 && s < 0.43 && vc > 0.50 && vc < 0.78) {
        const edge = Math.abs(s - 0.17) < 0.035 || Math.abs(s - 0.43) < 0.035 || Math.abs(vc - 0.50) < 0.04 || Math.abs(vc - 0.78) < 0.04;
        return edge ? 'D' : 'p';
      }
      if (Math.sin(uc * 6.2 + vc * 5.0 + 2.1) > 0.84) return 'd';
      if (Math.sin(uc * 6.2 + vc * 5.0 + 2.1) < -0.86) return 'L';
      return clothCode(def, i, j, cols, rows, uc, vc);
    }
    // foretop
    if (Math.sin(uc * 5.5 + vc * 4.2 + 1.4) > 0.80) return 'd';
    return clothCode(def, i, j, cols, rows, uc, vc);
  }

  function sailCut(def, i, j, cols, rows) {
    const s = (i + 0.5) / cols, t = (j + 0.5) / rows, U = s * 2 - 1;
    // ragged, wavy foot with deeply cut corners (cartoon tatters)
    let limit = 1 - def.cornerCut * Math.pow(Math.abs(U), 2.5);
    limit -= def.footWobble * (0.5 + 0.5 * Math.sin(s * TAU * def.footWaves + def.phase * 2.2));
    if (t > limit) return true;
    // frayed vertical edges
    const edge = 0.030 + 0.030 * Math.sin(t * 27 + def.phase * 3.1) + 0.014 * Math.sin(t * 61 + 1.0);
    if (t > 0.06 && t < 0.95 && (s < edge || s > 1 - edge)) return true;
    // clipped top corners
    if (t < 0.055 && (s < 0.024 || s > 0.976)) return true;
    if (def.tears) {
      for (let k = 0; k < def.tears.length; k++) {
        const q = def.tears[k];
        if (s >= q[0] && s <= q[1] && t >= q[2]) return true;
      }
    }
    return false;
  }

  function addGlowSail(mb, def) {
    const cols = def.cols, rows = def.rows;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (sailCut(def, i, j, cols, rows)) continue;
        const code = sailCellCode(def, i, j, cols, rows);
        const col = cellColor(code, i, j, def);
        const glow = SC_GLOW[code] === undefined ? 0.86 : SC_GLOW[code];
        const u0 = -1 + 2 * i / cols, u1 = -1 + 2 * (i + 1) / cols;
        const v0 = j / rows, v1 = (j + 1) / rows;
        const p00 = sailPos(def, u0, v0), p10 = sailPos(def, u1, v0);
        const p11 = sailPos(def, u1, v1), p01 = sailPos(def, u0, v1);
        // add tiny fold variation per cell
        const shade = 0.94 + 0.12 * hash2(i, j, 91 + def.cols);
        const cc = [col[0] * shade, col[1] * shade, col[2] * shade];
        mb.tri(p00, p10, p11, cc, glow);
        mb.tri(p00, p11, p01, cc, glow);
      }
    }
  }

  function buildSails(mb) {
    for (const def of SAIL_DEFS) addGlowSail(mb, def);
  }

  /* ══════════════════════════════════════════════════════════════
     Ghost-fire propellers & flowing little flags
     ══════════════════════════════════════════════════════════════ */

  function buildDutchieProp(gl) {
    const mb = new MeshBuilder();
    // hub & spinner with a glowing lime core
    cyl(mb, [-0.20, 0, 0], [0.12, 0, 0], 0.24, 0.19, 8, P.trimDk, { palette: [P.trimDk, P.trim, P.iron], capB: true });
    addCone(mb, [-0.20, 0, 0], [-0.60, 0, 0], 0.24, 8, P.trim, { palette: P.goldPal });
    addBlob(mb, -0.31, 0, 0, 0.13, 0.13, 0.13, 0, 403, 0.03, () => P.glass, 1.4);
    for (let k = 0; k < 4; k++) {
      const tmp = new MeshBuilder();
      addBox(tmp, 0.0, 0.72, 0.0, 0.085, 1.06, 0.36, P.darkGreen, { ry: 0.60, colors: { top: P.hullB[0], bottom: P.darkGreen, side: P.goldBand[1] } });
      addBox(tmp, 0.10, 0.98, 0.03, 0.09, 0.36, 0.29, P.darkGreenLt, { ry: 0.60, colors: { top: P.hullA[0], bottom: P.darkGreen } });
      addBox(tmp, 0.19, 1.12, 0.04, 0.095, 0.34, 0.075, P.lime, { ry: 0.60, glow: 1.15 });
      addBox(tmp, 0.24, 1.25, 0.05, 0.095, 0.16, 0.21, P.glassHot, { ry: 0.60, glow: 1.45 });
      addBox(tmp, -0.03, 0.33, 0.05, 0.13, 0.28, 0.25, P.trim, { ry: 0.60, colors: { top: P.trimLt, bottom: P.trimDk } });
      mb.addBuilder(tmp, M.rx(k * TAU / 4));
    }
    return mb.build(gl);
  }

  function createDutchieFlags(gl) {
    const flags = [
      {
        anchor: [MASTS.main.x, 13.02, 0], dirX: -1, length: 2.45, hoist: 0.76, fly: 0.17,
        segs: 12, rows: 6, phase: 0.4, amp: 0.40, droop: 0.22, motif: 'ghost'
      },
      {
        anchor: [MASTS.fore.x, 10.32, 0], dirX: -1, length: 1.70, hoist: 0.50, fly: 0.10,
        segs: 10, rows: 4, phase: 2.5, amp: 0.28, droop: 0.15, motif: 'lime'
      },
      {
        anchor: [-6.42, 4.80, 0], dirX: -1, length: 1.45, hoist: 0.42, fly: 0.11,
        segs: 8, rows: 4, phase: 4.1, amp: 0.25, droop: 0.14, motif: 'lime'
      }
    ];
    const maxTris = flags.reduce((n, f) => n + f.segs * f.rows * 2, 0);
    const maxVerts = maxTris * 3;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, maxVerts * 10 * 4, gl.DYNAMIC_DRAW);

    const FL = {
      g: { col: C('#143829'), glow: 0.22 },      // dark ghost green
      l: { col: C('#b5f53f'), glow: 0.85 },      // neon lime
      h: { col: C('#e5ff95'), glow: 0.95 },      // hot lime stripe
      k: { col: C('#07150f'), glow: 0.04 }       // near-black green
    };

    function flagCell(f, s, v, i, j) {
      if (f.motif === 'ghost') {
        // tattered pirate pennant: dark green with a bright lime stripe and little ghost eye
        const tipCut = Math.max(0, s - 0.72) * 1.1;
        if (v < tipCut || v > 1 - tipCut) return null;
        if (i >= f.segs - 2 && (j === 1 || j === f.rows - 2)) return null;
        if (i >= 2 && i <= f.segs - 4 && (j === 2 || j === 3) && i % 3 !== 0) return 'k';
        if (j === 0 || j === f.rows - 1) return 'h';
        if (j === 2 || j === 3) return 'l';
        return 'g';
      }
      // bright lime tattered streamers with darker edge
      const tip = 0.64 + (s > 0.64 ? (s - 0.64) * 1.45 : 0);
      if (v > 1 - tip) return null;
      if (i >= f.segs - 1 && j === f.rows - 1) return null;
      if ((i + j) % 5 === 0) return 'h';
      if (j === f.rows - 1) return 'g';
      return 'l';
    }

    function update(t) {
      const mb = new MeshBuilder();
      for (const f of flags) {
        const ax = f.anchor;
        const dirX = -1;
        function Pt(sx, v) {
          const s = clamp(sx, 0, 1);
          const wave1 = Math.sin(s * 7.0 - t * 6.2 + f.phase);
          const wave2 = Math.sin(s * 13.4 - t * 9.2 + f.phase * 1.7 + v * 2.0);
          const env = Math.pow(s, 1.05);
          const z = f.amp * env * wave1 + f.amp * 0.32 * env * wave2;
          const shorten = 1 - 0.06 * s * Math.abs(Math.sin(s * 5.2 - t * 5.4 + f.phase));
          const x = ax[0] + dirX * f.length * s * shorten;
          const hh = lerp(f.hoist, f.fly, s);
          const y = ax[1] - f.droop * s * s - v * hh + f.amp * 0.28 * s * Math.sin(s * 4.8 - t * 4.4 + f.phase + v * 1.7);
          return [x, y, ax[2] + z + (v - 0.5) * 0.05 * s * Math.cos(s * 6.0 - t * 6.0 + f.phase)];
        }
        for (let j = 0; j < f.rows; j++) {
          for (let i = 0; i < f.segs; i++) {
            const s0 = i / f.segs, s1 = (i + 1) / f.segs;
            const v0 = j / f.rows, v1 = (j + 1) / f.rows;
            const code = flagCell(f, (s0 + s1) * 0.5, (v0 + v1) * 0.5, i, j);
            if (!code) continue;
            const def = FL[code] || FL.l;
            const p00 = Pt(s0, v0), p10 = Pt(s1, v0), p11 = Pt(s1, v1), p01 = Pt(s0, v1);
            mb.tri(p00, p10, p11, def.col, def.glow);
            mb.tri(p00, p11, p01, def.col, def.glow);
          }
        }
      }
      const arr = new Float32Array(mb.data);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, arr);
      return mb.count;
    }

    return { buffer, update, maxCount: maxVerts, _lastCount: 0 };
  }

  /* ══════════════════════════════════════════════════════════════
     Glow anchors (lanterns, windows, portholes, sails, thrusters)
     ══════════════════════════════════════════════════════════════ */

  function buildGlows() {
    const g = C('#c6ff48'), gSoft = C('#9df03a'), gHot = C('#edff9e');
    const glows = [];
    // four big lanterns + quarter lanterns
    for (let i = 0; i < LANTERNS.length; i++) {
      const L = LANTERNS[i];
      const big = i < 4;
      glows.push({ local: [L.x, L.y, L.z], size: (big ? 2.55 : 1.55) * (L.s / 1.1), color: i < 2 ? g : gHot, alpha: big ? 0.82 : 0.62 });
    }
    // arched windows: side bloom + back bloom
    glows.push({ local: [-5.38, WIN_YC + 0.2, 2.38], size: 1.9, color: gSoft, alpha: 0.44 });
    glows.push({ local: [-3.86, WIN_YC + 0.2, 2.38], size: 1.9, color: gSoft, alpha: 0.44 });
    glows.push({ local: [-6.58, WIN_YC + 0.15, 0], size: 2.6, color: g, alpha: 0.55 });
    // portholes outside bloom
    for (const q of PORTHOLES) {
      const h = hullAt(q.x);
      const y = h.dy - q.f * (h.dy - h.ky);
      const z = sideZAt(HULL, q.x, q.f) + 0.12;
      glows.push({ local: [q.x, y, z], size: q.r * 3.0, color: gHot, alpha: 0.55, custom: true });
      glows.push({ local: [q.x, y, -z], size: q.r * 3.0, color: gHot, alpha: 0.55, custom: true });
    }
    // huge neon halos around the three main glowing sails
    glows.push({ local: [-0.02, 6.55, 0], size: 8.8, color: C('#c9ff55'), alpha: 0.22, custom: true });
    glows.push({ local: [-0.05, 11.10, 0], size: 5.2, color: C('#ccff5c'), alpha: 0.16, custom: true });
    glows.push({ local: [3.90, 5.85, 0], size: 5.3, color: C('#d6ff64'), alpha: 0.16, custom: true });
    // masthead ghost orbs
    glows.push({ local: [MASTS.main.x, 13.44, 0], size: 2.1, color: g, alpha: 0.8 });
    glows.push({ local: [MASTS.fore.x, 10.65, 0], size: 1.6, color: g, alpha: 0.72 });
    // bowsprit tip
    glows.push({ local: [10.64, 4.51, 0], size: 1.0, color: gHot, alpha: 0.5, custom: true });
    // ghost thruster cores
    for (const p of PODS) glows.push({ local: [p.propX - 0.08, p.y, p.z], size: 1.7, color: C('#d4ff5e'), alpha: 0.66, custom: true });
    return glows;
  }

  /* ══════════════════════════════════════════════════════════════
     Assemble the complete ship
     ══════════════════════════════════════════════════════════════ */

  function buildDutchieModel() {
    const mb = new MeshBuilder();
    buildHullShell(mb);
    buildPortholes(mb);
    buildBow(mb);
    buildDeckRails(mb);
    buildSternCastle(mb);
    buildDeckFittings(mb);
    buildMasts(mb);
    buildRigging(mb);
    buildRopeLadder(mb);
    buildLanterns(mb);
    buildThrusters(mb);
    buildSails(mb);
    return mb;
  }

  function createDutchieShip(gl) {
    // 1. hull + baked glowing sails + everything else in one lit mesh (damage-aware)
    const mb = buildDutchieModel();
    const raw = new Float32Array(mb.data);
    const hull = mb.build(gl);
    hull.maxCount = hull.count;
    hull.scratch = new Float32Array(raw.length);
    hull.damage = AM.prepHullDamage(raw, hull.count);

    // 2. ghost-fire propellers + flowing pennants (no cloth shader sails: our sails are self-lit mesh)
    const propMesh = buildDutchieProp(gl);
    const flags = createDutchieFlags(gl);
    const propellers = PODS.map((p) => ({
      hub: [p.propX, p.y, p.z], sign: p.sign, angle: p.sign > 0 ? 0.4 : 1.8
    }));

    return {
      hull,
      sails: [],
      propMesh,
      propellers,
      flags,
      glows: buildGlows(),
      anchors: {
        mainTop: [MASTS.main.x, 13.5, 0],
        foreTop: [MASTS.fore.x, 10.7, 0],
        bow: [10.4, 4.4, 0]
      },
      funnels: [],
      wakes: [[-6.55, 0.55, 1.56], [-6.55, 0.55, -1.56]],
      jets: [[-6.82, 0.55, 1.56], [-6.82, 0.55, -1.56]],
      s: { open: true, furlTarget: 0, propSpeed: 4.6, propTarget: 4.6, steamKick: 0 },
      _dutchie: true,
      _triangles: mb.count / 3
    };
  }

  AM.createDutchieShip = createDutchieShip;
  AM.createToonDutchmanShip = createDutchieShip; // friendly alias
  AM.DutchieDefs = { HULL, CASTLE, MASTS, YARD, SAIL_DEFS, LANTERNS, PORTHOLES, emblemCode };
})();
