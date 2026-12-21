/* ══════════════════════════════════════════════════════════════
   Air Mail · blackpearl.js
   The cursed pirate galleon “Black Pearl” — a dedicated, hand-sculpted
   procedural ship built entirely in code (no external models, no Blender).
   Local coordinates: +X bow, +Y up, +Z starboard (same convention as ship.js).
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  const {
    V, M, clamp, lerp, hash2, rng, hex,
    mixC, vary, MeshBuilder, addCylinder, addCone, addRope, addBox,
    addDisc, addTorus, addBlob, PI, TAU
  } = AM;

  const C = hex;

  /* ── Palette: charred oak, tar, weathered bronze, bone & ghost-fire ── */

  const P = {
    // charred, blue-black galleon planking — deliberately cooler/darker than the oak trim & deck
    bulwark: [C('#2a272d'), C('#302c32'), C('#252329'), C('#353138')],
    sheer: [C('#362f30'), C('#3f3636'), C('#2f292b'), C('#463b3a')],
    planks: [C('#2a262b'), C('#302b30'), C('#252227'), C('#342e32'), C('#2c272c')],
    lower: [C('#221f26'), C('#28242b'), C('#1d1b22'), C('#2c272d'), C('#242127')],
    bilge: [C('#1a1920'), C('#201d24'), C('#16161c'), C('#232026')],
    bottom: [C('#121319'), C('#17181f'), C('#0f1016'), C('#1a1b22')],
    deck: [C('#4a352a'), C('#533c30'), C('#402e26'), C('#573f32'), C('#453127')],
    deckSeam: C('#261b18'),
    oak: C('#3a2b24'),
    oakMid: C('#4f3d30'),
    oakLight: C('#68513e'),
    oakDark: C('#2a211f'),
    tar: C('#18151a'),
    rope: C('#201a1d'),
    ropeLt: C('#352a27'),
    iron: C('#22232b'),
    ironMid: C('#33343e'),
    ironLt: C('#4b4b56'),
    bronze: C('#b2864b'),
    bronzeLt: C('#dcb370'),
    bronzeDk: C('#6d5331'),
    gold: C('#efcb86'),
    glass: C('#ffbd63'),
    glassHot: C('#ffd889'),
    glassDim: C('#e89640'),
    crystal: C('#5ad8cf'),
    crystalDk: C('#2c8787'),
    patina: C('#72a293'),
    patinaDk: C('#456d65'),
    patinaLt: C('#a8d2c3'),
    skin: C('#d3a566'),
    skinLt: C('#f0c98a'),
    skinDk: C('#9a7448'),
    hair: C('#3e332f'),
    hairLt: C('#625045'),
    ecto: C('#8de8e0'),
    ectoDeep: C('#3f8792'),
    ectoDark: C('#1d3a46')
  };

  /* ── Sail cloth palette (codes used by the pattern functions) ─────── */

  const SP = {
    k: C('#282531'),   // charcoal cloth
    K: C('#1f1d27'),   // dark cloth / seam strip
    h: C('#36313c'),   // worn fold highlight
    H: C('#423b46'),   // sun-bleached edge
    r: C('#31262b'),   // umber repair patch
    b: C('#ecdfc6'),   // bone white
    B: C('#cbbca2'),   // bone shadow
    w: C('#a89a84')    // weathered bone
  };

  const FLAG_BLACK = C('#19171e');
  const FLAG_SEAM = C('#25222b');
  const FLAG_BONE = C('#e9dcc2');
  const FLAG_BONE_SH = C('#c4b499');

  /* ── Galleon hull stations: [x, half-beam, deck height, keel height] ── */

  const HULL = [
    [-9.05, 1.42, 3.92, 0.42],
    [-8.15, 1.94, 3.72, -0.55],
    [-6.75, 2.24, 3.30, -1.30],
    [-5.60, 2.38, 2.38, -1.72],
    [-4.10, 2.48, 1.86, -2.05],
    [-2.00, 2.54, 1.60, -2.20],
    [0.20, 2.50, 1.50, -2.20],
    [2.30, 2.38, 1.54, -2.08],
    [4.10, 2.14, 1.72, -1.78],
    [5.60, 1.78, 2.12, -1.32],
    [6.95, 1.35, 2.58, -0.78],
    [8.10, 0.80, 3.06, -0.08],
    [8.85, 0.30, 3.48, 0.62],
    [9.15, 0.08, 3.70, 1.25]
  ];

  const RING_FRAC = [0, 0.10, 0.30, 0.53, 0.75, 0.90];
  const RING_WIDTH = [0.86, 0.955, 1.015, 1.0, 0.895, 0.56];

  function hullAt(x) {
    if (x <= HULL[0][0]) return { b: HULL[0][1], dy: HULL[0][2], ky: HULL[0][3] };
    const last = HULL[HULL.length - 1];
    if (x >= last[0]) return { b: last[1], dy: last[2], ky: last[3] };
    let i = 0;
    while (i < HULL.length - 2 && x > HULL[i + 1][0]) i++;
    const a = HULL[i], b = HULL[i + 1];
    const t = (x - a[0]) / (b[0] - a[0]);
    return { b: lerp(a[1], b[1], t), dy: lerp(a[2], b[2], t), ky: lerp(a[3], b[3], t) };
  }
  function deckTop(x) { return hullAt(x).dy - 0.12; }

  // Half-breadth of the planked side at depth fraction f (0 deck → 1 keel)
  function hullSideZ(x, f) {
    const h = hullAt(x);
    f = clamp(f, 0, 1);
    let w;
    if (f <= RING_FRAC[5]) {
      let k = 0;
      while (k < 4 && f > RING_FRAC[k + 1]) k++;
      w = lerp(RING_WIDTH[k], RING_WIDTH[k + 1], (f - RING_FRAC[k]) / (RING_FRAC[k + 1] - RING_FRAC[k]));
    } else {
      w = lerp(RING_WIDTH[5], 0, (f - RING_FRAC[5]) / (1 - RING_FRAC[5]));
    }
    return w * h.b;
  }

  function ringForStation(st) {
    const x = st[0], b = st[1], dy = st[2], ky = st[3], h = dy - ky;
    // solid double-ended ring: +Z rail→keel, keel, −Z keel→rail (13 points)
    const ring = [];
    for (let k = 0; k < 6; k++) ring.push([x, dy - RING_FRAC[k] * h, RING_WIDTH[k] * b]);
    ring.push([x, ky, 0]);
    for (let k = 5; k >= 0; k--) ring.push([x, dy - RING_FRAC[k] * h, -RING_WIDTH[k] * b]);
    return ring;
  }

  /* ── Masts & sail plan ─────────────────────────────────────────────── */

  const MASTS = {
    main: { x: 0.10, topY: 16.15, plat1: 8.50, plat2: 12.50, baseR: 0.30, topR: 0.072, brace: -0.30, p1R: 0.95, p2R: 0.48 },
    fore: { x: 4.65, topY: 14.95, plat1: 8.05, plat2: 11.80, baseR: 0.26, topR: 0.066, brace: -0.265, p1R: 0.86, p2R: 0.43 },
    mizzen: { x: -4.25, topY: 13.25, plat1: 8.35, plat2: 11.20, baseR: 0.21, topR: 0.058, brace: -0.34, p1R: 0.75, p2R: 0.38 }
  };

  const SAIL_DEFS = [
    { id: 'main-course', mast: 'main', kind: 'square', yardY: 8.20, height: 4.35, width: 7.55, bulge: 1.06, cols: 20, rows: 14, ragged: 0.17, pattern: 'course', phase: 0.2, liftY: 9.45 },
    { id: 'main-top', mast: 'main', kind: 'square', yardY: 12.18, height: 3.00, width: 5.90, bulge: 0.86, cols: 16, rows: 11, ragged: 0.14, pattern: 'topSkull', phase: 1.35, liftY: 13.28 },
    { id: 'main-tg', mast: 'main', kind: 'square', yardY: 15.05, height: 1.92, width: 3.90, bulge: 0.58, cols: 10, rows: 7, ragged: 0.17, pattern: 'topgallant', phase: 2.5, liftY: 15.66 },
    { id: 'fore-course', mast: 'fore', kind: 'square', yardY: 7.82, height: 3.95, width: 6.35, bulge: 0.95, cols: 16, rows: 12, ragged: 0.16, pattern: 'fore', phase: 3.1, liftY: 9.0 },
    { id: 'fore-top', mast: 'fore', kind: 'square', yardY: 11.45, height: 2.82, width: 4.95, bulge: 0.78, cols: 14, rows: 10, ragged: 0.14, pattern: 'topsail', phase: 4.2, liftY: 12.46 },
    { id: 'fore-tg', mast: 'fore', kind: 'square', yardY: 14.15, height: 1.82, width: 3.35, bulge: 0.54, cols: 10, rows: 7, ragged: 0.16, pattern: 'topgallant', phase: 5.1, liftY: 14.72 },
    { id: 'mizzen-course', mast: 'mizzen', kind: 'square', yardY: 8.12, height: 3.15, width: 4.95, bulge: 0.82, cols: 14, rows: 10, ragged: 0.15, pattern: 'mizzen', phase: 0.9, liftY: 9.25 },
    { id: 'mizzen-top', mast: 'mizzen', kind: 'square', yardY: 11.05, height: 2.20, width: 3.65, bulge: 0.62, cols: 10, rows: 8, ragged: 0.14, pattern: 'topsail', phase: 2.0, liftY: 12.02 },
    { id: 'spanker', mast: 'mizzen', kind: 'spanker', width: 4.1, height: 5.0, bulge: 0.70, cols: 12, rows: 10, ragged: 0.0, pattern: 'spanker', phase: 1.1, liftY: 10.0 },
    { id: 'jib-staysail', mast: 'fore', kind: 'jib', head: [4.78, 12.55, 0.0], tack: [10.40, 4.42, 0.0], clew: [6.95, 6.65, 0.0], bulge: 0.52, cols: 8, rows: 9, ragged: 0.10, pattern: 'jib', phase: 3.8, liftY: 12.55 },
    { id: 'jib-flying', mast: 'fore', kind: 'jib', head: [4.95, 11.55, 0.0], tack: [13.15, 4.90, 0.0], clew: [8.25, 6.05, 0.0], bulge: 0.62, cols: 8, rows: 9, ragged: 0.12, pattern: 'jib', phase: 4.9, liftY: 11.55 }
  ];
  SAIL_DEFS.forEach((s, i) => { s.order = i; });

  /* ── Lantern specs (5 stern lanterns, as on the reference back view) ── */
  const LANTERNS = [
    { x: -9.72, y: 6.06, z: 0.0, s: 1.28, glow: 1.0 },
    { x: -9.46, y: 5.62, z: -1.02, s: 0.98, glow: 0.86 },
    { x: -9.46, y: 5.62, z: 1.02, s: 0.98, glow: 0.86 },
    { x: -8.60, y: 5.56, z: -1.98, s: 0.92, glow: 0.8 },
    { x: -8.60, y: 5.56, z: 1.98, s: 0.92, glow: 0.8 }
  ];

  const GLOWS = [
    // five lantern halos (kept tight so the bronze lantern cages stay readable)
    { local: [-9.72, 6.06, 0.0], size: 1.85, color: C('#ffb15a'), alpha: 0.62 },
    { local: [-9.46, 5.62, -1.02], size: 1.35, color: C('#ffb15a'), alpha: 0.52 },
    { local: [-9.46, 5.62, 1.02], size: 1.35, color: C('#ffb15a'), alpha: 0.52 },
    { local: [-8.60, 5.56, -1.98], size: 1.15, color: C('#ffac55'), alpha: 0.46 },
    { local: [-8.60, 5.56, 1.98], size: 1.15, color: C('#ffac55'), alpha: 0.46 },
    // transom & quarter-gallery window bloom
    { local: [-9.24, 2.72, 0.0], size: 1.95, color: C('#ffb35e'), alpha: 0.30 },
    { local: [-7.45, 2.86, 2.25], size: 1.55, color: C('#ffb35e'), alpha: 0.26 },
    { local: [-7.45, 2.86, -2.25], size: 1.55, color: C('#ffb35e'), alpha: 0.26 },
    { local: [-7.80, 3.92, 1.62], size: 1.05, color: C('#ffb35e'), alpha: 0.22 },
    { local: [-7.80, 3.92, -1.62], size: 1.05, color: C('#ffb35e'), alpha: 0.22 },
    // cursed ghost-fire thrusters (pure teal, not mixed with the warm lantern glow)
    { local: [-8.62, 0.25, 2.75], size: 1.5, color: C('#67e4dd'), alpha: 0.48, custom: true },
    { local: [-8.62, 0.25, -2.75], size: 1.5, color: C('#67e4dd'), alpha: 0.48, custom: true }
  ];

  /* ══════════════════════════════════════════════════════════════
     Small construction helpers
     ══════════════════════════════════════════════════════════════ */

  function cyl(mb, a, b, r0, r1, sides, col, opts) {
    addCylinder(mb, a, b, r0, r1, sides, col, opts);
  }

  // n-point strip of dark oak/bronze trim following the hull side at depth fraction f
  function hullTrimLine(mb, side, f, r, col, opts) {
    let prev = null;
    for (let i = 0; i < HULL.length; i++) {
      const st = HULL[i];
      const x = st[0];
      if (x < -8.55) { prev = null; continue; }
      const dy = st[2], ky = st[3], h = dy - ky;
      const zz = hullSideZ(x, f) + ((opts && opts.out) ? opts.out : 0);
      const p = [x, dy - f * h, side * zz];
      if (prev) {
        cyl(mb, prev, p, r, r, (opts && opts.sides) || 4, col, {
          capA: false, capB: false,
          twist: (opts && opts.twist) || PI / 4,
          palette: opts && opts.palette
        });
      }
      prev = p;
    }
  }

  // Sculpted little "oak leaf / scroll" (small flattened blob) for gilded accents
  function addScroll(mb, x, y, z, rx, ry, rz, col, seed) {
    addBlob(mb, x, y, z, rx, ry, rz, 0, seed || 1, 0.12, () => col, 0.06);
  }

  /* ── Arched glowing windows (facing ±Z or ±X) ───────────────────── */

  function addArchedWindow(mb, x, y, zFace, nx, nz, w, h, opts) {
    opts = opts || {};
    const frame = opts.frame || P.bronzeDk;
    const rim = opts.rim || P.bronze;
    const glass = opts.glass || P.glassHot;
    const glow = opts.glow === undefined ? 1.50 : opts.glow;
    if (nz !== 0) {
      const s = nz;
      addBox(mb, x, y, zFace + s * 0.035, w + 0.18, h, 0.10, frame);
      addDisc(mb, [x, y + h / 2, zFace + s * 0.052], [0, 0, s], w / 2 + 0.09, 8, rim);
      addBox(mb, x, y, zFace + s * 0.075, w, h, 0.07, glass, { glow });
      addDisc(mb, [x, y + h / 2, zFace + s * 0.092], [0, 0, s], w / 2, 8, glass, { glow });
      // sill & arch keystone
      addBox(mb, x, y - h / 2 - 0.07, zFace + s * 0.07, w + 0.28, 0.08, 0.12, rim);
      addBox(mb, x, y + h / 2 + w / 2 + 0.03, zFace + s * 0.065, 0.10, 0.10, 0.07, P.gold);
      // mullions
      const mz = zFace + s * 0.125;
      addBox(mb, x, y + w * 0.08, mz, w * 0.085, h + w * 0.42, 0.03, P.oakDark);
      addBox(mb, x, y, mz, w + 0.02, h * 0.08, 0.03, P.oakDark);
      addBox(mb, x, y - h * 0.24, mz, w + 0.02, h * 0.065, 0.03, P.oakDark);
    } else {
      const s = nx;
      addBox(mb, x + s * 0.035, y, zFace, 0.10, h, w + 0.18, frame);
      addDisc(mb, [x + s * 0.052, y + h / 2, zFace], [s, 0, 0], w / 2 + 0.09, 8, rim);
      addBox(mb, x + s * 0.075, y, zFace, 0.07, h, w, glass, { glow });
      addDisc(mb, [x + s * 0.092, y + h / 2, zFace], [s, 0, 0], w / 2, 8, glass, { glow });
      addBox(mb, x + s * 0.07, y - h / 2 - 0.07, zFace, 0.12, 0.08, w + 0.28, rim);
      addBox(mb, x + s * 0.065, y + h / 2 + w / 2 + 0.03, zFace, 0.07, 0.10, 0.10, P.gold);
      const mx = x + s * 0.125;
      addBox(mb, mx, y + w * 0.08, zFace, 0.03, h + w * 0.42, w * 0.085, P.oakDark);
      addBox(mb, mx, y, zFace, 0.03, h * 0.08, w + 0.02, P.oakDark);
      addBox(mb, mx, y - h * 0.24, zFace, 0.03, h * 0.065, w + 0.02, P.oakDark);
    }
  }

  /* ── Lantern: octagonal warm glass core in bronze cage ───────────── */

  function addLantern(mb, L) {
    const x = L.x, y = L.y, z = L.z, s = L.s;
    // glass core
    cyl(mb, [x, y - 0.24 * s, z], [x, y + 0.24 * s, z], 0.185 * s, 0.205 * s, 6, P.glass, { glow: 1.55, palette: [P.glassHot, P.glass, P.glassHot] });
    // bronze corner ribs
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + PI / 6;
      const px = Math.cos(a) * 0.215 * s, pz = Math.sin(a) * 0.215 * s;
      cyl(mb, [x + px, y - 0.26 * s, z + pz], [x + px, y + 0.26 * s, z + pz], 0.032 * s, 0.032 * s, 4, P.bronzeDk, { capA: false, capB: false });
    }
    // bottom plate + pointed finial
    cyl(mb, [x, y - 0.32 * s, z], [x, y - 0.24 * s, z], 0.31 * s, 0.235 * s, 6, P.bronze, { palette: [P.bronze, P.bronzeLt, P.bronzeDk] });
    addCone(mb, [x, y - 0.32 * s, z], [x, y - 0.54 * s, z], 0.11 * s, 5, P.bronzeLt);
    addBlob(mb, x, y - 0.55 * s, z, 0.06 * s, 0.07 * s, 0.06 * s, 0, 31, 0.02, () => P.gold, 0.1);
    // roof cap + chimney spike
    cyl(mb, [x, y + 0.24 * s, z], [x, y + 0.34 * s, z], 0.27 * s, 0.35 * s, 6, P.bronze, { palette: [P.bronze, P.bronzeLt, P.bronze] });
    cyl(mb, [x, y + 0.34 * s, z], [x, y + 0.45 * s, z], 0.35 * s, 0.10 * s, 6, P.bronzeLt, { palette: [P.bronzeLt, P.gold, P.bronze] });
    addCone(mb, [x, y + 0.45 * s, z], [x, y + 0.62 * s, z], 0.07 * s, 5, P.gold);
    // hanging ring
    addTorus(mb, [x, y + 0.67 * s, z], [0, 0, 1], 0.085 * s, 0.028 * s, 6, 4, P.bronzeLt);
  }

  // add a lantern and its suspension chain from a support hook
  function hangLantern(mb, hook, idx) {
    const L = LANTERNS[idx];
    const topY = L.y + 0.755 * L.s;
    cyl(mb, [L.x, topY, L.z], hook, 0.026, 0.026, 4, P.bronzeDk, { capA: false, capB: false });
    addLantern(mb, L);
  }

  /* ══════════════════════════════════════════════════════════════
     Hull shell, deck, rails & gun deck
     ══════════════════════════════════════════════════════════════ */

  const BAND_PAL = [P.bulwark, P.sheer, P.planks, P.lower, P.bilge, P.bottom];

  function bandColor(seg, station, tri) {
    const band = seg <= 5 ? seg : 11 - seg;
    const side = seg < 6 ? 0 : 1;
    const pal = BAND_PAL[band];
    const ix = Math.floor(hash2(station * 2 + side * 19 + tri * 5, band * 13 + tri, 23) * pal.length) % pal.length;
    const col = vary(pal[ix], (hash2(station * 3 + tri, seg * 7 + side, 31) - 0.5) * 0.022);
    return col;
  }

  function buildHullShell(mb) {
    const rings = HULL.map(ringForStation);
    // outer planked shell
    for (let i = 0; i < HULL.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let seg = 0; seg < 12; seg++) {
        const a = r0[seg], b = r0[seg + 1], c = r1[seg + 1], d = r1[seg];
        mb.tri(a, b, c, bandColor(seg, i, 0));
        mb.tri(a, c, d, bandColor(seg, i, 1));
      }
    }

    // transom (flat-ish stern board) with warm oak/bronze ribs
    {
      const r = rings[0];
      const cx = HULL[0][0] - 0.02, cy = (HULL[0][2] + HULL[0][3]) * 0.5, cz = 0;
      for (let seg = 0; seg < 12; seg++) {
        const col = vary(mixC(P.oak, BAND_PAL[Math.min(3, Math.floor(seg / 2))][seg % 4], 0.45), (seg % 3) * 0.02 - 0.02);
        mb.tri([cx, cy, cz], r[seg], r[seg + 1], col);
      }
    }
    // bow cap
    {
      const r = rings[rings.length - 1];
      const st = HULL[HULL.length - 1];
      const cx = st[0], cy = (st[2] + st[3]) * 0.5, cz = 0;
      for (let seg = 0; seg < 12; seg++) mb.tri([cx, cy, cz], r[seg], r[seg + 1], vary(P.oak, (seg % 3) * 0.025 - 0.03));
    }

    // deck planking — lengthwise strips with warm weathered boards
    {
      const lat = [-0.865, -0.58, -0.29, 0, 0.29, 0.58, 0.865];
      for (let i = 0; i < HULL.length - 1; i++) {
        const s0 = HULL[i], s1 = HULL[i + 1];
        const y0 = s0[2] - 0.12, y1 = s1[2] - 0.12;
        for (let k = 0; k < lat.length - 1; k++) {
          const A = [s0[0], y0, s0[1] * lat[k]], B = [s0[0], y0, s0[1] * lat[k + 1]];
          const Cc = [s1[0], y1, s1[1] * lat[k + 1]], D = [s1[0], y1, s1[1] * lat[k]];
          const c1 = vary(P.deck[(i * 3 + k * 2) % P.deck.length], (hash2(i, k, 7) - 0.5) * 0.035);
          const c2 = vary(P.deck[(i * 3 + k * 2 + 1) % P.deck.length], (hash2(i, k, 11) - 0.5) * 0.035);
          mb.tri(A, B, Cc, c1);
          mb.tri(A, Cc, D, c2);
        }
      }
      // longitudinal deck seams (follow the sheer)
      for (const lf of [-0.70, -0.44, -0.16, 0.16, 0.44, 0.70]) {
        let prev = null;
        for (let i = 0; i < HULL.length - 1; i++) {
          const s = HULL[i];
          const p = [s[0], s[2] - 0.105, s[1] * lf];
          if (prev) cyl(mb, prev, p, 0.023, 0.023, 3, P.deckSeam, { capA: false, capB: false });
          prev = p;
        }
      }
    }

    // keel beam & stem post
    for (let i = 0; i < HULL.length - 1; i++) {
      const s0 = HULL[i], s1 = HULL[i + 1];
      cyl(mb, [s0[0], s0[3] - 0.06, 0], [s1[0], s1[3] - 0.06, 0], 0.17, 0.16, 4, P.bottom[0], { capA: false, capB: false, twist: PI / 4 });
    }
    // sternpost & bow stem sweeping into bowsprit
    cyl(mb, [-9.0, 0.5, 0], [-9.36, -0.10, 0], 0.23, 0.17, 5, P.oakDark, { palette: [P.oakDark, P.oak, P.tar] });
    cyl(mb, [-9.36, -0.10, 0], [-9.62, -0.85, 0], 0.17, 0.08, 4, P.oakDark);
    cyl(mb, [9.0, 1.15, 0], [9.38, 2.15, 0], 0.27, 0.23, 6, P.oak, { palette: [P.oak, P.oakLight, P.oakMid] });
    cyl(mb, [9.38, 2.15, 0], [9.12, 3.42, 0], 0.24, 0.21, 6, P.oakMid, { palette: [P.oakMid, P.bronzeDk, P.oak] });
    addBox(mb, 9.28, 2.85, 0, 0.20, 0.56, 0.50, P.bronze, { rz: -0.18, colors: { top: P.gold } });

    // railings above the gunwale on both sides
    const postXs = [];
    for (let x = -8.85; x <= 8.55; x += 0.95) postXs.push(x);
    for (const side of [1, -1]) {
      for (let i = 0; i < postXs.length; i++) {
        const x = postXs[i], h = hullAt(x);
        const z = side * h.b * 0.868;
        const base = [x, h.dy - 0.03, z], top = [x, h.dy + 0.52, z];
        cyl(mb, base, top, 0.035, 0.028, 4, P.oakDark, { capB: true, capA: false });
        if (i === 0 || i === postXs.length - 1 || i % 4 === 0) {
          addBox(mb, x, h.dy + 0.56, z, 0.085, 0.085, 0.085, P.bronze, { colors: { top: P.gold } });
        }
        if (i < postXs.length - 1) {
          const x2 = postXs[i + 1], h2 = hullAt(x2), z2 = side * h2.b * 0.868;
          cyl(mb, top, [x2, h2.dy + 0.52, z2], 0.046, 0.046, 4, P.oakMid, { capA: false, capB: false, twist: PI / 4 });
          cyl(mb, [x, h.dy + 0.27, z], [x2, h2.dy + 0.27, z2], 0.027, 0.027, 3, P.tar, { capA: false, capB: false });
        }
      }
    }

    // sweeping wales, dark belt rails and gilded sheer stripes on both sides
    for (const side of [1, -1]) {
      hullTrimLine(mb, side, 0.0, 0.085, P.oakMid, { palette: [P.oakMid, P.oak, P.oakLight], twist: PI / 4 });
      hullTrimLine(mb, side, 0.105, 0.072, P.oakDark, { palette: [P.oakDark, P.oak, P.tar], twist: PI / 4 });
      hullTrimLine(mb, side, 0.575, 0.068, P.oak, { palette: [P.oak, P.oakDark, P.oakMid], twist: PI / 4 });
      hullTrimLine(mb, side, 0.765, 0.058, P.bilge[0], { palette: [P.bilge[0], P.lower[0], P.tar], twist: PI / 4 });
      // gilded sheer line (subtle bronze, runs below the quarter windows)
      hullTrimLine(mb, side, 0.275, 0.034, P.bronze, { palette: [P.bronze, P.bronzeDk, P.gold, P.bronzeDk], sides: 3 });
      // bronze stud row along the top band
      for (let x = -5.3; x <= 8.0; x += 0.72) {
        const h = hullAt(x), hh = h.dy - h.ky;
        const f = 0.085, y = h.dy - f * hh, z = side * (hullSideZ(x, f) + 0.075);
        addBox(mb, x, y, z, 0.10, 0.065, 0.055, P.bronzeDk, { colors: { top: P.bronzeLt } });
      }
    }
  }

  /* ── Broadside gun deck: 7 bronze-framed ports & cannon muzzles per side ── */

  function buildGunDeck(mb) {
    const GUN_XS = [-4.05, -2.55, -1.05, 0.45, 1.95, 3.45, 4.95];
    for (const side of [1, -1]) {
      for (const x of GUN_XS) {
        const h = hullAt(x), hh = h.dy - h.ky;
        const f = 0.455;
        const y = h.dy - f * hh;
        const zS = hullSideZ(x, f);
        // carved bronze frame + black port
        addBox(mb, x, y, side * (zS + 0.02), 0.76, 0.68, 0.11, P.bronzeDk, { colors: { top: P.bronze, bottom: P.bronzeDk } });
        addBox(mb, x, y, side * (zS + 0.065), 0.62, 0.54, 0.085, P.bronze, { colors: { top: P.gold, bottom: P.bronzeDk } });
        addBox(mb, x, y, side * (zS + 0.09), 0.48, 0.42, 0.09, C('#0d0c11'));
        // sill scrolls
        addScroll(mb, x - 0.43, y - 0.34, side * (zS + 0.09), 0.09, 0.08, 0.06, P.bronzeDk, 11 + Math.round(x * 10));
        addScroll(mb, x + 0.43, y - 0.34, side * (zS + 0.09), 0.09, 0.08, 0.06, P.bronzeDk, 17 + Math.round(x * 10));
        // raised hinged lid
        const lid = 1.02;
        const hx = x, hy = y + 0.355, hz = side * (zS + 0.085);
        const ly = Math.cos(lid) * 0.28, lz = Math.sin(lid) * 0.28;
        const lcx = hx, lcy = hy + ly, lcz = hz + side * lz;
        addBox(mb, lcx, lcy, lcz, 0.66, 0.56, 0.075, P.oak, { rx: side * lid, colors: { top: P.oakMid, bottom: P.oakDark } });
        // bronze band on the lid (follows the tilt, slightly outward)
        addBox(mb, lcx, lcy + Math.cos(lid) * 0.19, lcz + side * Math.sin(lid) * 0.19 + side * 0.045, 0.68, 0.08, 0.045, P.bronze, { rx: side * lid });
        addBox(mb, lcx, lcy + Math.cos(lid) * 0.19, lcz + side * Math.sin(lid) * 0.19 + side * 0.08, 0.12, 0.12, 0.035, P.gold, { rx: side * lid });
        // cannon barrel poking out over the port sill
        const bx = x, by = y - 0.02, bz0 = side * (zS - 0.06);
        cyl(mb, [bx, by, bz0], [bx, by + 0.015, side * (zS + 0.78)], 0.150, 0.108, 7, P.iron, { palette: [P.iron, P.ironMid, P.iron, P.ironLt], capA: false, capB: false });
        cyl(mb, [bx, by + 0.006, side * (zS + 0.68)], [bx, by + 0.015, side * (zS + 0.86)], 0.155, 0.155, 7, P.ironMid, { palette: [P.ironMid, P.ironLt, P.iron], capA: false, capB: false });
        cyl(mb, [bx, by + 0.015, side * (zS + 0.82)], [bx, by + 0.018, side * (zS + 1.00)], 0.135, 0.118, 7, P.bronze, { palette: [P.bronze, P.bronzeLt, P.bronzeDk], capA: false, capB: false });
        addDisc(mb, [bx, by + 0.018, side * (zS + 1.012)], [0, 0, side], 0.092, 7, C('#0b0a0e'));
      }
      // bow-chaser port near the stem (smaller)
      const bx = 6.55, f = 0.47, bh = hullAt(bx), by = bh.dy - f * (bh.dy - bh.ky), bz = hullSideZ(bx, f);
      addBox(mb, bx, by, side * (bz + 0.03), 0.48, 0.44, 0.10, P.bronzeDk);
      addBox(mb, bx, by, side * (bz + 0.075), 0.32, 0.28, 0.09, C('#0e0d12'));
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Stern: two-tier gallery, roof, lantern mast, stairs & quarter windows
     ══════════════════════════════════════════════════════════════ */

  function buildSternGallery(mb) {
    const X_BACK = HULL[0][0] - 0.055;

    // ── Lower transom: 3 tall arched gallery windows with gilded pilasters ──
    const winY = 2.66, winW = 0.58, winH = 0.70;
    for (const z of [-0.80, 0, 0.80]) {
      addArchedWindow(mb, X_BACK, winY, z, -1, 0, winW, winH, { glass: P.glassHot, glow: 1.55 });
    }
    // pilasters & bronze inlay strips framing the 3 lower windows
    for (const z of [-1.20, -0.40, 0.40, 1.20]) {
      addBox(mb, X_BACK - 0.055, 2.75, z, 0.11, 1.36, 0.10, P.oakDark);
      addBox(mb, X_BACK - 0.105, 2.75, z, 0.07, 1.00, 0.065, P.bronzeDk);
      addBox(mb, X_BACK - 0.115, 3.36, z, 0.10, 0.15, 0.17, P.bronze, { colors: { top: P.gold } });
      addBox(mb, X_BACK - 0.115, 2.14, z, 0.10, 0.12, 0.17, P.bronze);
    }
    // cornice & carved sill
    addBox(mb, X_BACK - 0.085, 3.47, 0, 0.20, 0.15, 2.74, P.bronzeDk, { colors: { top: P.bronze, bottom: P.oakDark } });
    addBox(mb, X_BACK - 0.13, 3.505, 0, 0.10, 0.065, 2.66, P.bronzeLt, { colors: { top: P.gold } });
    for (let z = -1.18; z <= 1.181; z += 0.295) {
      addBox(mb, X_BACK - 0.19, 3.50, z, 0.055, 0.065, 0.075, P.gold);
    }
    addBox(mb, X_BACK - 0.09, 2.22, 0, 0.18, 0.13, 2.66, P.oakDark, { colors: { top: P.oakMid } });
    addBox(mb, X_BACK - 0.135, 2.14, 0, 0.10, 0.055, 2.54, P.bronze, { colors: { top: P.bronzeLt } });
    // side scroll brackets
    for (const side of [1, -1]) {
      addScroll(mb, X_BACK - 0.09, 3.24, side * 1.31, 0.14, 0.20, 0.10, P.bronzeDk, 41 + side);
      addScroll(mb, X_BACK - 0.09, 2.34, side * 1.31, 0.14, 0.18, 0.10, P.bronzeDk, 47 + side);
    }

    // ── Side quarter-gallery windows flush on the hull (3 per side) ──
    for (const side of [1, -1]) {
      for (let k = 0; k < 3; k++) {
        const x = [-8.22, -7.42, -6.62][k];
        const h = hullAt(x), hh = h.dy - h.ky;
        const y = deckTop(x) - 0.64;
        const f = (h.dy - y) / hh;
        const zFace = side * (hullSideZ(x, f) + 0.015);
        addArchedWindow(mb, x, y, zFace, 0, side, 0.46, 0.58, { glass: P.glassHot, glow: 1.50 });
        // tiny bronze dolphin-scroll between windows
        if (k < 2) {
          const xm = (x + [-7.42, -6.62][k]) * 0.5 - 0.02;
          const hm = hullAt(xm), ym = deckTop(xm) - 0.62;
          addScroll(mb, xm, ym, side * (hullSideZ(xm, (hm.dy - ym) / (hm.dy - hm.ky)) + 0.075), 0.10, 0.15, 0.07, P.bronzeDk, 51 + k + (side > 0 ? 0 : 5));
        }
      }
    }

    // ── Upper stern cabin (two tiers of glowing windows + curved roof) ──
    const cabX = -7.76, cabW = 2.18, cabD = 2.72, cabTop = 4.43;
    const cabBase = Math.min(deckTop(-8.85), deckTop(-6.72)) - 0.02; // sits into the sloping quarterdeck
    const cabH = cabTop - cabBase;
    addBox(mb, cabX, cabBase + cabH / 2, 0, cabW, cabH, cabD, C('#3c2d27'), {
      colors: { top: P.oakDark, bottom: P.oakDark, left: C('#342723'), right: C('#43322b'), front: C('#3c2d27'), back: C('#2f231f') }
    });
    // corner pilasters + bronze belt
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      addBox(mb, cabX + sx * (cabW / 2 - 0.04), cabBase + cabH / 2, sz * (cabD / 2 - 0.03), 0.17, cabH + 0.07, 0.17, P.oakMid, { colors: { top: P.bronze, bottom: P.oakDark } });
      addBox(mb, cabX + sx * (cabW / 2 - 0.02), cabBase + cabH / 2, sz * (cabD / 2 - 0.01), 0.07, cabH * 0.76, 0.075, P.bronzeDk);
    }
    addBox(mb, cabX, cabBase + 0.08, 0, cabW + 0.10, 0.11, cabD + 0.10, P.bronzeDk, { colors: { top: P.bronze } });
    addBox(mb, cabX, cabTop - 0.07, 0, cabW + 0.12, 0.12, cabD + 0.12, P.bronzeDk, { colors: { top: P.bronzeLt } });
    // upper cabin side windows (2 per side) & back windows (2)
    for (const side of [1, -1]) {
      for (const dx of [-0.47, 0.47]) {
        addArchedWindow(mb, cabX + dx, 3.86, side * (cabD / 2 + 0.035), 0, side, 0.44, 0.54, { glass: P.glassHot, glow: 1.50 });
      }
    }
    for (const z of [-0.48, 0.48]) {
      addArchedWindow(mb, cabX - cabW / 2 - 0.035, 3.84, z, -1, 0, 0.42, 0.52, { glass: P.glassHot, glow: 1.50 });
    }
    // carved gilded stern crest between the upper windows
    addBlob(mb, cabX - cabW / 2 - 0.13, 4.00, 0, 0.10, 0.22, 0.20, 0, 61, 0.08, () => P.gold, 0.1);
    addBox(mb, cabX - cabW / 2 - 0.11, 4.22, 0, 0.09, 0.10, 0.54, P.bronze, { colors: { top: P.gold } });
    for (const sz of [-1, 1]) addCone(mb, [cabX - cabW / 2 - 0.15, 4.05, sz * 0.26], [cabX - cabW / 2 - 0.26, 4.17, sz * 0.48], 0.075, 4, P.gold);

    // curved low-poly "galleon" roof — profile extruded along X
    const roofProf = [[-1.66, 4.43], [-1.50, 4.67], [-0.86, 4.84], [0, 4.92], [0.86, 4.84], [1.50, 4.67], [1.66, 4.43]];
    const roofXs = [-9.16, -8.55, -7.78, -7.02, -6.42];
    for (let xi = 0; xi < roofXs.length - 1; xi++) {
      for (let pi = 0; pi < roofProf.length - 1; pi++) {
        const x0 = roofXs[xi], x1 = roofXs[xi + 1];
        const z0 = roofProf[pi][0], y0 = roofProf[pi][1], z1 = roofProf[pi + 1][0], y1 = roofProf[pi + 1][1];
        const col = pi === 0 || pi === roofProf.length - 2 ? P.oakDark : (pi === 3 ? P.oakMid : C('#46352d'));
        const A = [x0, y0, z0], B = [x0, y1, z1], Cc = [x1, y1, z1], D = [x1, y0, z0];
        if (z0 < 0) mb.quad(A, B, Cc, D, vary(col, (xi % 2) * 0.018));
        else mb.quad(D, Cc, B, A, vary(col, (xi % 2) * 0.018));
      }
    }
    // roof end caps
    for (const xi of [0, roofXs.length - 1]) {
      const x = roofXs[xi];
      const cxm = x, cym = 4.62, czm = 0;
      for (let pi = 0; pi < roofProf.length - 1; pi++) {
        const pA = [x, roofProf[pi][1], roofProf[pi][0]];
        const pB = [x, roofProf[pi + 1][1], roofProf[pi + 1][0]];
        if (xi === 0) mb.tri([cxm, cym, czm], pB, pA, P.oakDark);
        else mb.tri([cxm, cym, czm], pA, pB, P.oakDark);
      }
    }
    // gilded ridge crest and scrolled ends
    cyl(mb, [-9.17, 4.955, 0], [-6.40, 4.955, 0], 0.075, 0.075, 4, P.bronze, { palette: [P.bronze, P.gold, P.bronzeDk], twist: PI / 4 });
    addBox(mb, -7.78, 4.985, 0, 2.30, 0.065, 0.15, P.bronzeLt, { colors: { top: P.gold } });
    for (const x of [-9.12, -6.44]) {
      addScroll(mb, x, 5.06, 0, 0.12, 0.19, 0.16, P.bronze, 71);
      for (const sz of [-1, 1]) addCone(mb, [x, 4.83, sz * 1.42], [x + (x < -7 ? -0.25 : 0.25), 5.08, sz * 1.66], 0.075, 4, P.bronze);
    }

    // ── lantern gantry: tall aft mast, crossbar & 5 lanterns ──
    const mastX = -9.06, mastZ = 0;
    cyl(mb, [mastX, 4.88, mastZ], [mastX, 7.12, mastZ], 0.085, 0.058, 6, P.oak, { palette: [P.oak, P.oakLight, P.oakDark] });
    for (const y of [5.35, 6.0, 6.78]) {
      cyl(mb, [mastX, y - 0.05, mastZ], [mastX, y + 0.05, mastZ], 0.095, 0.095, 6, P.bronze, { capA: false, capB: false });
    }
    addBlob(mb, mastX, 7.19, mastZ, 0.11, 0.11, 0.11, 0, 73, 0.03, () => P.gold, 0.1);
    addCone(mb, [mastX, 7.25, mastZ], [mastX, 7.68, mastZ], 0.055, 5, P.bronzeLt);
    // central arm (supports lantern 0)
    cyl(mb, [mastX, 6.96, mastZ], [-9.44, 7.08, 0], 0.055, 0.046, 5, P.oakDark);
    cyl(mb, [-9.44, 7.08, 0], [-9.72, 7.06, 0], 0.046, 0.038, 5, P.bronzeDk);
    addBlob(mb, -9.72, 7.06, 0, 0.07, 0.07, 0.07, 0, 75, 0.02, () => P.gold, 0.1);
    // curved crossbar (supports lanterns 1 & 2)
    cyl(mb, [mastX - 0.03, 6.12, 0], [-9.22, 6.48, 0], 0.055, 0.05, 5, P.oakDark);
    for (const side of [1, -1]) {
      cyl(mb, [-9.22, 6.48, 0], [-9.4, 6.46, side * 0.60], 0.05, 0.044, 5, P.oakDark);
      cyl(mb, [-9.4, 6.46, side * 0.60], [-9.46, 6.405, side * 1.02], 0.044, 0.038, 5, P.bronzeDk);
      addBlob(mb, -9.46, 6.405, side * 1.02, 0.065, 0.065, 0.065, 0, 77 + side, 0.02, () => P.gold, 0.1);
      // outer quarter lanterns on curved stern rail posts
      const pz = side * 1.62, ph = hullAt(-8.72);
      const pBase = ph.dy - 0.02;
      cyl(mb, [-8.72, pBase, pz], [-8.76, 5.92, side * 1.78], 0.075, 0.055, 5, P.oak, { palette: [P.oak, P.oakLight, P.oakDark] });
      cyl(mb, [-8.76, 5.92, side * 1.78], [-8.60, 6.28, side * 1.98], 0.055, 0.046, 5, P.oakDark);
      for (const y of [pBase + 0.28, 5.25]) {
        const tt = (y - pBase) / (5.92 - pBase);
        cyl(mb, [-8.72 - 0.04 * tt, y - 0.05, side * lerp(1.62, 1.78, tt)], [-8.72 - 0.04 * tt, y + 0.05, side * lerp(1.62, 1.78, tt)], 0.088, 0.088, 6, P.bronze, { capA: false, capB: false });
      }
      addBlob(mb, -8.60, 6.30, side * 1.98, 0.07, 0.07, 0.07, 0, 81 + side, 0.02, () => P.gold, 0.1);
      // curling support scroll from rail
      addTorus(mb, [-8.72, pBase + 0.20, pz + side * 0.02], [0, 0, 1], 0.17, 0.045, 7, 4, P.bronzeDk);
    }
    // hang all 5 lanterns (central, two rear flanks, two outer quarter lanterns)
    hangLantern(mb, [-9.72, 7.055, 0], 0);
    hangLantern(mb, [-9.46, 6.392, -1.02], 1);
    hangLantern(mb, [-9.46, 6.392, 1.02], 2);
    hangLantern(mb, [-8.60, 6.288, -1.98], 3);
    hangLantern(mb, [-8.60, 6.288, 1.98], 4);

    // ── quarterdeck balustrade (short rail across the break + aft arc) ──
    for (const side of [1, -1]) {
      // sweeping handrail up the break to the quarterdeck
      const railPts = [[-6.79, 3.02], [-6.42, 2.86], [-5.96, 2.60], [-5.58, 2.36]];
      for (let i = 0; i < railPts.length; i++) {
        const x = railPts[i][0], h = hullAt(x), yb = h.dy + 0.03, z = side * h.b * 0.86;
        cyl(mb, [x, yb, z], [x, yb + 0.56, z], 0.042, 0.035, 4, P.oakDark, { capB: true, capA: false });
        if (i === 0) addScroll(mb, x, yb + 0.64, z, 0.13, 0.12, 0.09, P.bronze, 91);
      }
    }
    // decorative bow-quarter badges on the sides (gilded medallions)
    for (const side of [1, -1]) {
      for (const x of [5.6, 6.35]) {
        const h = hullAt(x), y = h.dy - 0.78;
        const f = (h.dy - y) / (h.dy - h.ky);
        const z = hullSideZ(x, f);
        addBox(mb, x, y, side * (z + 0.055), 0.42, 0.34, 0.09, P.bronzeDk);
        addBlob(mb, x, y, side * (z + 0.105), 0.10, 0.10, 0.06, 0, 93 + Math.round(x), 0.03, () => P.gold, 0.12);
      }
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Deck furniture: hatch, wheel, capstan, barrels, crates, anchors
     ══════════════════════════════════════════════════════════════ */

  function addBarrel(mb, x, z, r, hgt) {
    const base = deckTop(x), pal = [P.oakMid, P.oak, P.oakLight, P.oakDark];
    cyl(mb, [x, base, z], [x, base + hgt * 0.5, z], r * 0.86, r, 8, pal[0], { palette: pal, capB: false, capA: false });
    cyl(mb, [x, base + hgt * 0.5, z], [x, base + hgt, z], r, r * 0.86, 8, pal[1], { palette: pal, capA: false, capB: true, capColB: P.oakDark });
    for (const t of [0.22, 0.5, 0.78]) {
      const rr = r * (0.88 + 0.14 * Math.sin(t * PI)) + 0.025;
      cyl(mb, [x, base + hgt * t - 0.04, z], [x, base + hgt * t + 0.04, z], rr, rr, 8, P.iron, { capA: false, capB: false });
    }
  }

  function addCrate(mb, x, z, sx, sy, sz, ry, col) {
    const base = deckTop(x), y = base + sy / 2;
    addBox(mb, x, y, z, sx, sy, sz, col, { ry, colors: { top: vary(col, 0.05), bottom: vary(col, -0.04) } });
    addBox(mb, x, y, z, sx + 0.03, sy * 0.13, sz + 0.03, P.oakDark, { ry });
    addBox(mb, x, y, z, sx * 0.15 + 0.02, sy + 0.03, sz + 0.03, P.oakDark, { ry });
  }

  function buildDeckFurniture(mb) {
    // ── main cargo hatch with iron grille & faint ghost-light in the hold ──
    {
      const hx = 1.35, hz = 0, hy = deckTop(hx);
      addBox(mb, hx, hy + 0.085, hz, 1.86, 0.17, 1.62, P.oak);
      addBox(mb, hx, hy + 0.18, hz, 1.60, 0.045, 1.38, C('#1a2228'), { glow: 0.34 });
      for (let k = 0; k < 7; k++) addBox(mb, hx - 0.66 + k * 0.22, hy + 0.22, hz, 0.065, 0.035, 1.38, k % 2 ? P.bronzeDk : P.oakMid);
      for (const dz of [-0.36, 0, 0.36]) addBox(mb, hx, hy + 0.235, hz + dz, 1.58, 0.035, 0.055, P.oakMid);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        addBox(mb, hx + sx * 0.88, hy + 0.13, hz + sz * 0.75, 0.12, 0.25, 0.12, P.oakDark, { colors: { top: P.bronze } });
      }
      // small glimmering cursed gem in the hold
      addBlob(mb, hx - 0.15, hy + 0.215, hz + 0.08, 0.085, 0.065, 0.085, 0, 131, 0.1, () => P.crystal, 1.5);
    }
    // ── smaller grating forward ──
    {
      const hx = 4.05, hy = deckTop(hx);
      addBox(mb, hx, hy + 0.045, 0, 0.92, 0.085, 0.86, P.oakDark, { colors: { top: P.oakMid } });
      for (let k = 0; k < 4; k++) addBox(mb, hx - 0.3 + k * 0.2, hy + 0.095, 0, 0.07, 0.035, 0.76, P.tar);
    }

    // ── ship's wheel (facing starboard so the camera sees the spokes) ──
    {
      const wx = -6.12, wz = 0.28, wy = deckTop(wx) + 0.94;
      addTorus(mb, [wx, wy, wz], [0, 0, 1], 0.48, 0.055, 13, 5, P.bronze, { colB: P.bronzeDk });
      for (let k = 0; k < 8; k++) {
        const a = k * PI / 4 + 0.18;
        const cx = wx + Math.cos(a) * 0.27, cy = wy + Math.sin(a) * 0.27;
        addBox(mb, cx, cy, wz, 0.52, 0.055, 0.075, k % 2 ? P.oakDark : P.oakMid, { rz: a });
        addBlob(mb, wx + Math.cos(a) * 0.58, wy + Math.sin(a) * 0.58, wz, 0.062, 0.062, 0.062, 0, 140 + k, 0.02, () => P.gold, 0.1);
      }
      cyl(mb, [wx, wy, wz - 0.12], [wx, wy, wz + 0.17], 0.13, 0.11, 8, P.bronzeLt);
      // binnacle / helm pedestal
      addBox(mb, wx, deckTop(wx) + 0.44, wz - 0.17, 0.46, 0.9, 0.36, P.oak, { colors: { top: P.oakMid, front: P.oakMid } });
      addBox(mb, wx, wy + 0.0, wz - 0.28, 0.34, 1.25, 0.11, P.oakDark);
      addBox(mb, wx, deckTop(wx) + 0.06, wz - 0.17, 0.62, 0.12, 0.54, P.oakDark, { colors: { top: P.oakMid } });
      // glowing compass in binnacle
      addBox(mb, wx, deckTop(wx) + 0.93, wz - 0.17, 0.27, 0.20, 0.27, P.bronzeDk);
      addBlob(mb, wx, deckTop(wx) + 1.03, wz - 0.17, 0.085, 0.05, 0.085, 0, 149, 0.03, () => P.glassHot, 1.3);
    }

    // ── capstan ──
    {
      const cx = -0.85, cz = 0.72, base = deckTop(cx);
      cyl(mb, [cx, base, cz], [cx, base + 0.18, cz], 0.38, 0.32, 8, P.oakDark);
      cyl(mb, [cx, base + 0.18, cz], [cx, base + 0.58, cz], 0.24, 0.20, 8, P.oakMid, { palette: [P.oakMid, P.oak, P.oakLight] });
      cyl(mb, [cx, base + 0.58, cz], [cx, base + 0.68, cz], 0.31, 0.30, 8, P.bronzeDk, { capColB: P.bronze });
      for (let k = 0; k < 6; k++) {
        const a = k * PI / 3 + 0.2;
        cyl(mb, [cx + Math.cos(a) * 0.12, base + 0.48, cz + Math.sin(a) * 0.12], [cx + Math.cos(a) * 0.72, base + 0.45, cz + Math.sin(a) * 0.72], 0.04, 0.03, 4, P.oak);
      }
    }

    // ── barrels, crates & coiled ropes lashed on the waist ──
    addBarrel(mb, -3.15, 1.16, 0.30, 0.72);
    addBarrel(mb, -2.52, 1.24, 0.27, 0.64);
    addBarrel(mb, -3.3, 0.48, 0.26, 0.60);
    addBarrel(mb, 3.30, -1.12, 0.29, 0.68);
    addBarrel(mb, 4.02, 0.94, 0.26, 0.62);
    addCrate(mb, 2.92, 1.16, 0.62, 0.58, 0.60, 0.26, C('#5a4232'));
    addCrate(mb, 2.84, 1.16, 0.42, 0.38, 0.42, -0.32, C('#6a4e3a'));
    addCrate(mb, -1.75, -1.16, 0.64, 0.52, 0.58, 0.16, C('#523b2e'));
    addCrate(mb, 4.25, -0.52, 0.5, 0.46, 0.5, -0.24, C('#604634'));
    // powder kegs (small)
    addBarrel(mb, 3.0, 0.36, 0.20, 0.46);
    addBarrel(mb, 0.25, -1.12, 0.21, 0.48);
    // coiled ropes
    for (const [rx, rz, rr] of [[-3.85, 1.18, 0.30], [2.15, 1.16, 0.25], [-0.35, -1.15, 0.27]]) {
      const ry = deckTop(rx) + 0.09;
      addTorus(mb, [rx, ry, rz], [0, 1, 0], rr, 0.07, 9, 4, P.ropeLt, { colB: P.rope });
      addTorus(mb, [rx, ry + 0.08, rz], [0, 1, 0], rr * 0.8, 0.06, 8, 4, P.rope, { colB: P.ropeLt });
    }
    // pyramid of cannonballs beside the hatch
    {
      const bx = 0.45, bz = -1.12, by = deckTop(bx);
      const ball = () => P.iron;
      for (let k = 0; k < 3; k++) addBlob(mb, bx + (k - 1) * 0.25, by + 0.115, bz, 0.12, 0.12, 0.12, 0, 160 + k, 0.02, ball, 0.06);
      for (let k = 0; k < 2; k++) addBlob(mb, bx + (k - 0.5) * 0.25, by + 0.32, bz + (k === 0 ? 0.02 : -0.02), 0.12, 0.12, 0.12, 0, 164 + k, 0.02, ball, 0.06);
      addBlob(mb, bx, by + 0.52, bz, 0.12, 0.12, 0.12, 0, 167, 0.02, ball, 0.06);
    }

    // ── bow chasers on the forecastle (2 bronze cannons aimed ahead) ──
    for (const side of [1, -1]) {
      const gx = 6.72, gz = side * 0.58, gy = deckTop(gx) + 0.34;
      // carriage
      addBox(mb, gx + 0.05, gy - 0.08, gz, 0.95, 0.34, 0.34, P.oakMid, { rz: 0.16, colors: { top: P.oak, bottom: P.oakDark } });
      for (const dx of [-0.25, 0.32]) for (const dz of [-0.2, 0.2]) {
        const wx = gx + dx, wy = deckTop(wx) + 0.16 + dx * 0.02;
        cyl(mb, [wx, wy, gz + dz - 0.055], [wx, wy, gz + dz + 0.055], 0.14, 0.14, 7, P.iron, { palette: [P.iron, P.ironMid, P.ironLt] });
      }
      // bronze barrel pointing forward / slightly up
      cyl(mb, [gx - 0.22, gy + 0.10, gz], [gx + 1.32, gy + 0.34, gz], 0.165, 0.115, 7, P.iron, { palette: [P.iron, P.ironMid, P.iron], capA: true, capB: false });
      cyl(mb, [gx - 0.15, gy + 0.11, gz], [gx - 0.02, gy + 0.135, gz], 0.18, 0.18, 7, P.bronzeDk, { palette: [P.bronzeDk, P.bronze, P.bronzeDk], capA: false, capB: false });
      cyl(mb, [gx + 1.05, gy + 0.295, gz], [gx + 1.22, gy + 0.322, gz], 0.15, 0.135, 7, P.bronze, { palette: [P.bronze, P.bronzeLt, P.bronzeDk], capA: false, capB: false });
      cyl(mb, [gx + 1.18, gy + 0.317, gz], [gx + 1.36, gy + 0.345, gz], 0.145, 0.13, 7, P.bronzeLt, { palette: [P.bronzeLt, P.bronze, P.bronzeLt], capA: false, capB: true, capColB: C('#0c0b10') });
      addBlob(mb, gx - 0.28, gy + 0.085, gz, 0.085, 0.085, 0.085, 0, 170 + side, 0.02, () => P.bronze, 0.06);
    }

    // ── anchors hanging from the catheads ──
    for (const side of [1, -1]) {
      const ax = 7.42, ah = hullAt(ax);
      const az = side * (ah.b * 0.99 + 0.26);
      const ay = ah.dy - 1.24;
      // cathead beam
      addBox(mb, ax, ah.dy - 0.02, side * (ah.b * 0.86 + 0.26), 0.20, 0.20, 0.78, P.oakDark, { colors: { top: P.oakMid } });
      addBlob(mb, ax, ah.dy - 0.02, side * (ah.b * 0.86 + 0.68), 0.12, 0.11, 0.12, 0, 175 + side, 0.03, () => P.bronze, 0.08);
      // ring, shank, stock, arms & flukes
      addTorus(mb, [ax, ay + 0.72, az], [0, 0, 1], 0.13, 0.04, 7, 4, P.ironMid);
      cyl(mb, [ax, ay + 0.58, az], [ax, ay - 0.55, az - side * 0.06], 0.07, 0.065, 5, P.iron, { palette: [P.iron, P.ironMid, P.iron] });
      addBox(mb, ax, ay + 0.38, az, 0.92, 0.085, 0.085, P.ironMid, { colors: { top: P.ironLt } });
      for (const dir of [-1, 1]) {
        const tip = [ax + dir * 0.55, ay - 0.78, az - side * 0.07];
        cyl(mb, [ax, ay - 0.55, az - side * 0.06], tip, 0.07, 0.055, 5, P.iron, { palette: [P.iron, P.ironMid, P.iron] });
        addCone(mb, tip, [tip[0] + dir * 0.16, tip[1] + 0.12, az - side * 0.07], 0.14, 4, P.ironLt);
      }
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Bow: bowsprit, mermaid figurehead (weathered bronze + verdigris tail)
     ══════════════════════════════════════════════════════════════ */

  function addExtrudedFin(mb, pts, zc, thick, col, edgeCol, glow) {
    const half = thick / 2;
    const zf = zc + half, zb = zc - half;
    for (let i = 1; i < pts.length - 1; i++) {
      const A = pts[0], B = pts[i], Cc = pts[i + 1];
      const Af = [A[0], A[1], zf], Bf = [B[0], B[1], zf], Cf = [Cc[0], Cc[1], zf];
      const Ab = [A[0], A[1], zb], Bb = [B[0], B[1], zb], Cb = [Cc[0], Cc[1], zb];
      mb.tri(Af, Bf, Cf, col, glow);
      mb.tri(Ab, Cb, Bb, vary(col, -0.025), glow);
    }
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      mb.quad([a[0], a[1], zf], [b[0], b[1], zf], [b[0], b[1], zb], [a[0], a[1], zb], edgeCol, glow);
    }
  }

  function buildFigurehead(mb) {
    // Sculpt in local space, then mount the whole mermaid slightly forward & lower so her head
    // clears the bowsprit and she reads clearly against the dark bow from the side view.
    const fmb = new MeshBuilder();
    buildFigureheadRaw(fmb);
    const mount = M.mulAll(M.t(9.42, 2.28, 0), M.s(1.25), M.t(-9.20, -3.00, 0));
    mb.addBuilder(fmb, mount, null, 1);
  }

  function buildFigureheadRaw(mb) {
    const skinPal = [P.skin, P.skinLt, P.skinDk, P.skin];
    const skinLtPal = [P.skinLt, P.gold, P.skin, P.skinLt];
    const tailPal = [P.patina, P.patinaLt, P.patinaDk, P.patina];
    const hairPal = [P.hair, P.hairLt, P.hair, P.hair];

    // cast support scroll flowing from the stem to the figure's hips
    cyl(mb, [8.92, 3.52, 0], [8.92, 2.74, 0], 0.17, 0.12, 5, P.bronzeDk, { palette: [P.bronzeDk, P.bronze, P.bronzeDk] });
    addTorus(mb, [8.98, 3.07, 0], [0, 0, 1], 0.23, 0.065, 9, 4, P.bronze, { colB: P.bronzeDk });
    addTorus(mb, [8.80, 2.34, 0], [0, 0, 1], 0.17, 0.05, 8, 4, P.bronzeDk, { colB: P.bronze });
    addScroll(mb, 8.76, 3.66, 0, 0.22, 0.14, 0.20, P.bronze, 201);

    // ── sweeping fish tail curling under the bow ──
    const tailPts = [
      [9.23, 2.94, 0, 0.305],
      [8.94, 2.50, 0, 0.262],
      [8.54, 2.04, 0, 0.215],
      [8.04, 1.72, 0, 0.165],
      [7.54, 1.63, 0, 0.105],
      [7.17, 1.73, 0, 0.058]
    ];
    for (let i = 0; i < tailPts.length - 1; i++) {
      const a = tailPts[i], b = tailPts[i + 1];
      cyl(mb, [a[0], a[1], 0], [b[0], b[1], 0], a[3], b[3], 8, P.patina, { palette: tailPal });
      // gilded scale bands at the joints
      if (i > 0 && i < 4) {
        const dx = b[0] - a[0], dy = b[1] - a[1], dl = Math.hypot(dx, dy);
        const ux = dx / dl, uy = dy / dl, jr = a[3] + 0.012;
        cyl(mb, [a[0] - ux * 0.035, a[1] - uy * 0.035, 0], [a[0] + ux * 0.035, a[1] + uy * 0.035, 0], jr, jr, 8, P.bronze, { capA: false, capB: false, palette: [P.bronze, P.gold, P.bronzeDk] });
      }
    }
    // hip fin ruff (gilded scales where tail meets torso)
    for (let k = 0; k < 5; k++) {
      const a = -1.0 + k * 0.5;
      addScroll(mb, 9.22 + Math.cos(a) * 0.05, 2.84 + Math.sin(a) * 0.02, Math.sin(a) * 0.27, 0.11, 0.14, 0.09, k % 2 ? P.bronze : P.bronzeDk, 210 + k);
    }
    // twin flukes (extruded fin lobes sweeping aft)
    addExtrudedFin(mb, [[7.24, 1.82], [6.78, 2.28], [6.02, 2.62], [6.28, 2.16], [6.78, 1.90]], 0, 0.11, P.patina, P.patinaDk);
    addExtrudedFin(mb, [[7.14, 1.64], [6.55, 1.38], [5.86, 1.10], [6.24, 1.62], [6.76, 1.72]], 0, 0.11, P.patinaDk, P.tar);
    // raised gilded fin rays
    cyl(mb, [7.22, 1.80, 0.07], [6.10, 2.57, 0.07], 0.036, 0.016, 4, P.gold, { capA: false, capB: false });
    cyl(mb, [7.12, 1.66, 0.07], [5.94, 1.14, 0.07], 0.036, 0.016, 4, P.bronzeLt, { capA: false, capB: false });
    cyl(mb, [7.22, 1.80, -0.07], [6.10, 2.57, -0.07], 0.036, 0.016, 4, P.bronze, { capA: false, capB: false });
    cyl(mb, [7.12, 1.66, -0.07], [5.94, 1.14, -0.07], 0.036, 0.016, 4, P.bronzeDk, { capA: false, capB: false });

    // ── torso & bust ──
    cyl(mb, [9.26, 2.96, 0], [9.72, 3.34, 0], 0.285, 0.325, 8, P.skin, { palette: skinPal });
    cyl(mb, [9.72, 3.34, 0], [9.94, 3.57, 0], 0.32, 0.22, 8, P.skin, { palette: skinPal });
    for (const sz of [-1, 1]) {
      addBlob(mb, 9.86, 3.40, sz * 0.155, 0.175, 0.16, 0.155, 0, 220 + sz, 0.04, () => P.skinLt, 0.03);
      addScroll(mb, 9.55, 3.13, sz * 0.27, 0.12, 0.16, 0.08, P.patinaDk, 224 + sz);
    }
    // gilded gorget / shell collar
    addTorus(mb, [9.97, 3.615, 0], [0.45, 0.89, 0], 0.17, 0.035, 9, 4, P.bronze, { colB: P.bronzeLt });
    addScroll(mb, 10.01, 3.44, 0, 0.12, 0.10, 0.085, P.gold, 229);

    // ── neck, head & face (face leans clear of the hair mass & under the bowsprit) ──
    cyl(mb, [9.96, 3.60, 0], [10.12, 3.85, 0], 0.115, 0.10, 7, P.skin, { palette: skinPal });
    addBlob(mb, 10.22, 4.01, 0, 0.22, 0.265, 0.20, 0, 231, 0.035, (n) => (n[1] > 0.12 || n[0] > 0.35 ? P.skinLt : P.skin), 0.02);
    addScroll(mb, 10.43, 3.985, 0, 0.052, 0.072, 0.052, P.skinLt, 233); // nose bridge
    addScroll(mb, 10.31, 3.855, 0, 0.058, 0.046, 0.076, P.skin, 234); // chin
    addScroll(mb, 10.36, 4.105, 0, 0.045, 0.032, 0.13, P.skinDk, 235); // brow line
    for (const sz of [-1, 1]) {
      addScroll(mb, 10.365, 4.035, sz * 0.092, 0.028, 0.022, 0.04, P.skinDk, 236 + sz); // eye hollows
      addScroll(mb, 10.27, 4.03, sz * 0.175, 0.05, 0.085, 0.035, P.skin, 238 + sz); // cheek/ear
      addScroll(mb, 10.43, 3.905, sz * 0.036, 0.03, 0.02, 0.032, P.skinDk, 240 + sz); // lips
    }
    // ── long flowing hair mass & locks trailing aft ──
    addBlob(mb, 9.88, 4.16, 0, 0.235, 0.25, 0.255, 0, 241, 0.06, (n) => (n[1] > 0.25 ? P.hairLt : P.hair), 0.02);
    // top centre mane & two side cascades (each a pair of tapered locks)
    const centreLocks = [
      [[9.98, 4.23, 0.0], [9.58, 4.38, 0.0], [9.08, 4.28, 0.0]],
      [[9.92, 4.13, 0.08], [9.52, 4.26, 0.16], [9.02, 4.12, 0.20]]
    ];
    for (const L of centreLocks) {
      cyl(mb, L[0], L[1], 0.105, 0.085, 6, P.hair, { palette: hairPal, capA: false, capB: false });
      cyl(mb, L[1], L[2], 0.085, 0.026, 6, P.hair, { palette: hairPal, capA: false, capB: true });
    }
    for (const sz of [-1, 1]) {
      const A = [9.92, 4.09, sz * 0.17], B = [9.52, 4.00, sz * 0.29], Cc = [9.06, 3.78, sz * 0.34];
      cyl(mb, A, B, 0.10, 0.08, 6, P.hair, { palette: hairPal, capA: false, capB: false });
      cyl(mb, B, Cc, 0.08, 0.024, 6, P.hair, { palette: hairPal, capA: false, capB: true });
      const D = [9.89, 4.02, sz * 0.20], E = [9.48, 3.86, sz * 0.32], F = [9.22, 3.58, sz * 0.35];
      cyl(mb, D, E, 0.088, 0.07, 6, P.hair, { palette: hairPal, capA: false, capB: false });
      cyl(mb, E, F, 0.07, 0.022, 6, P.hair, { palette: hairPal, capA: false, capB: true });
    }
    // side forehead curls framing the face
    for (const sz of [-1, 1]) {
      addBlob(mb, 10.10, 4.16, sz * 0.215, 0.11, 0.15, 0.105, 0, 251 + sz, 0.06, () => P.hair, 0.02);
      addTorus(mb, [10.22, 4.17, sz * 0.205], [0, 0, 1], 0.062, 0.03, 6, 4, P.hairLt, { colB: P.hair });
    }
    // tiara accent (thin bronze band)
    addTorus(mb, [10.02, 4.175, 0], [0.42, 0.91, 0], 0.205, 0.034, 9, 4, P.bronze, { colB: P.gold });
    addBlob(mb, 10.15, 4.365, 0, 0.07, 0.085, 0.07, 0, 255, 0.04, () => P.gold, 0.14);

    // ── outstretched arms & hands (framing the prow, reaching forward) ──
    for (const sz of [-1, 1]) {
      const shoulder = [9.90, 3.50, sz * 0.32], elbow = [10.34, 3.36, sz * 0.44], wrist = [10.78, 3.47, sz * 0.30], hand = [10.96, 3.57, sz * 0.24];
      addBlob(mb, shoulder[0], shoulder[1], shoulder[2], 0.13, 0.125, 0.12, 0, 260 + sz, 0.04, () => P.skinLt, 0.02);
      cyl(mb, shoulder, elbow, 0.105, 0.088, 7, P.skin, { palette: skinPal });
      addTorus(mb, elbow, V.norm(V.sub(wrist, elbow)), 0.082, 0.028, 6, 4, P.bronze, { colB: P.gold }); // armilla bracelet
      cyl(mb, elbow, wrist, 0.085, 0.064, 7, P.skin, { palette: skinPal });
      addBlob(mb, hand[0], hand[1], hand[2], 0.105, 0.062, 0.08, 0, 264 + sz, 0.035, () => P.skinLt, 0.02);
      // separated fingers
      for (let f = -1; f <= 1; f++) {
        cyl(mb, [hand[0] + 0.03, hand[1] + 0.01, hand[2] + f * 0.045], [hand[0] + 0.19, hand[1] + 0.04 + Math.abs(f) * -0.015, hand[2] + f * 0.065], 0.022, 0.014, 4, P.skinLt, { capA: false, capB: true });
      }
    }
    // cast bronze wave crest / dolphin scroll at hips wrapping tail root
    addScroll(mb, 9.36, 3.12, 0.30, 0.17, 0.31, 0.09, P.bronze, 271);
    addScroll(mb, 9.36, 3.12, -0.30, 0.17, 0.31, 0.09, P.bronzeDk, 272);
    addScroll(mb, 9.02, 2.62, 0.31, 0.16, 0.19, 0.085, P.patinaLt, 273);
    addScroll(mb, 9.02, 2.62, -0.31, 0.16, 0.19, 0.085, P.patinaDk, 274);
  }

  // Bowsprit: thick lower spar + long jib-boom, both dark oak with bronze gaskets
  function buildBowsprit(mb) {
    const a = [8.34, 3.62, 0], b = [13.85, 5.10, 0], c = [15.86, 5.64, 0];
    cyl(mb, a, b, 0.27, 0.148, 7, P.oak, { palette: [P.oak, P.oakMid, P.oakLight, P.oakDark] });
    cyl(mb, [13.78, 5.075, 0], c, 0.135, 0.058, 6, P.oakMid, { palette: [P.oakMid, P.oak, P.oakLight] });
    // gammoning / bronze bands
    for (const t of [0.12, 0.27, 0.43, 0.62, 0.82, 0.97]) {
      const p = V.lerp(a, b, t), r = lerp(0.27, 0.148, t) + 0.026;
      const q = V.lerp(a, b, Math.min(1, t + 0.02)), u = V.norm(V.sub(q, p));
      cyl(mb, V.addScaled(p, u, -0.055), V.addScaled(p, u, 0.055), r, r, 7, t === 0.27 || t === 0.62 ? P.bronze : P.bronzeDk, { capA: false, capB: false, palette: [P.bronze, P.bronzeLt, P.bronzeDk] });
    }
    for (const t of [0.2, 0.55, 0.86]) {
      const p = V.lerp(b, c, t), r = lerp(0.135, 0.058, t) + 0.02;
      cyl(mb, [p[0] - 0.04, p[1] - 0.013, 0], [p[0] + 0.04, p[1] + 0.013, 0], r, r, 6, P.bronze, { capA: false, capB: false });
    }
    addBlob(mb, 15.92, 5.66, 0, 0.10, 0.10, 0.10, 0, 301, 0.03, () => P.gold, 0.1);
    // carved heel block & knighthead where the bowsprit steps over the beakhead
    addBox(mb, 8.75, 3.78, 0, 0.95, 0.50, 0.66, P.oak, { rz: 0.28, colors: { top: P.oakMid, bottom: P.oakDark } });
    addBox(mb, 8.82, 3.88, 0, 1.02, 0.12, 0.72, P.bronzeDk, { rz: 0.28, colors: { top: P.bronze } });
    for (const side of [1, -1]) {
      // gilded trailboard filigree on the bow (kept clear of the mermaid figurehead)
      for (let i = 0; i < 3; i++) {
        const x = 6.28 + i * 0.56, hp = hullAt(x), y = hp.dy - 0.30 - i * 0.10;
        addScroll(mb, x, y, side * (hullSideZ(x, (hp.dy - y) / (hp.dy - hp.ky)) + 0.075), 0.24, 0.12 - i * 0.015, 0.07, i % 2 ? P.bronze : P.bronzeDk, 321 + i + (side > 0 ? 0 : 5));
      }
      // low cutwater scrolls beside the stem (outside of the figurehead silhouette)
      for (let i = 0; i < 3; i++) {
        const x = 8.62 - i * 0.36, hp = hullAt(x), y = hp.dy - 1.02 - i * 0.36;
        const zz = hullSideZ(x, (hp.dy - y) / (hp.dy - hp.ky)) + 0.08;
        addScroll(mb, x, y, side * zz, 0.17, 0.22, 0.08, i === 1 ? P.bronze : P.bronzeDk, 341 + i + (side > 0 ? 0 : 5));
      }
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Masts, fighting tops, yards, spanker spars & a dense web of rigging
     ══════════════════════════════════════════════════════════════ */

  const MAST_ORDER = ['main', 'fore', 'mizzen'];

  function buildMast(mb, key) {
    const m = MASTS[key];
    const baseY = deckTop(m.x) - 0.06;
    const r = m.baseR;
    // deck partners & wedges
    cyl(mb, [m.x, baseY - 0.06, 0], [m.x, baseY + 0.34, 0], r + 0.19, r + 0.10, 7, P.oakDark, { capColB: P.oakMid });
    addBox(mb, m.x, baseY + 0.10, 0, (r + 0.20) * 2.3, 0.10, 0.16, P.bronzeDk, { colors: { top: P.bronze } });
    // lower mast
    cyl(mb, [m.x, baseY, 0], [m.x, m.plat1 + 0.24, 0], r, r * 0.73, 7, P.oak, { palette: [P.oak, P.oakMid, P.oakLight, P.oak, P.oakDark], capA: false, capB: false });
    // iron/bronze hoops
    for (const t of [0.22, 0.44, 0.66, 0.84]) {
      const y = lerp(baseY, m.plat1, t), rr = lerp(r, r * 0.73, t) + 0.034;
      cyl(mb, [m.x, y - 0.065, 0], [m.x, y + 0.065, 0], rr, rr, 7, (t === 0.44 || t === 0.84) ? P.bronze : P.ironMid, { capA: false, capB: false, palette: (t === 0.44 || t === 0.84) ? [P.bronze, P.bronzeLt, P.bronzeDk] : [P.ironMid, P.iron, P.ironLt] });
    }
    // topmast (plat1 → plat2)
    const r1 = r * 0.73, r2 = r * 0.37;
    cyl(mb, [m.x, m.plat1 + 0.12, 0], [m.x, m.plat2 + 0.18, 0], r1 * 0.72, r2, 7, P.oakMid, { palette: [P.oakMid, P.oakLight, P.oak, P.oakMid], capA: false, capB: false });
    for (const t of [0.34, 0.7]) {
      const y = lerp(m.plat1 + 0.2, m.plat2, t), rr = lerp(r1 * 0.72, r2, t) + 0.028;
      cyl(mb, [m.x, y - 0.05, 0], [m.x, y + 0.05, 0], rr, rr, 7, P.bronze, { capA: false, capB: false, palette: [P.bronze, P.bronzeLt, P.bronze] });
    }
    // topgallant mast (plat2 → topY)
    cyl(mb, [m.x, m.plat2 + 0.14, 0], [m.x, m.topY, 0], r2 * 0.88, m.topR, 7, P.oakLight, { palette: [P.oakLight, P.oakMid, P.oakLight], capA: false, capB: false });
    for (const t of [0.36, 0.72]) {
      const y = lerp(m.plat2, m.topY, t), rr = lerp(r2 * 0.88, m.topR, t) + 0.024;
      cyl(mb, [m.x, y - 0.045, 0], [m.x, y + 0.045, 0], rr, rr, 7, P.bronzeDk, { capA: false, capB: false });
    }
    // mast caps (chunky dark blocks at each overlap)
    addBox(mb, m.x, m.plat1 + 0.22, 0, r1 * 1.8, 0.20, r1 * 1.8, P.oakDark, { colors: { top: P.bronzeDk } });
    addBox(mb, m.x, m.plat2 + 0.16, 0, r2 * 1.9, 0.16, r2 * 1.9, P.oakDark, { colors: { top: P.bronzeDk } });

    // round fighting top (plat1)
    const py = m.plat1 - 0.06, p1R = m.p1R;
    cyl(mb, [m.x, py, 0], [m.x, py + 0.14, 0], p1R + 0.11, p1R, 9, P.oak, { palette: [P.oak, P.oakMid, P.oakDark] });
    cyl(mb, [m.x, py + 0.14, 0], [m.x, py + 0.46, 0], p1R - 0.10, p1R - 0.02, 9, C('#3d2e28'), { palette: [C('#3d2e28'), C('#46352d'), P.oakDark], capA: false, capB: false });
    addTorus(mb, [m.x, py + 0.46, 0], [0, 1, 0], p1R - 0.02, 0.062, 9, 4, P.bronze, { colB: P.bronzeDk });
    // indicating rails (top rail above the tub)
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU + 0.2;
      const px = m.x + Math.cos(a) * (p1R - 0.04), pz = Math.sin(a) * (p1R - 0.04);
      if (Math.sin(a) > 0.35) continue;
      cyl(mb, [px, py + 0.46, pz], [px, py + 0.78, pz], 0.028, 0.024, 4, P.oakDark, { capB: true, capA: false });
    }
    cyl(mb, [m.x + Math.cos(-1.2) * (p1R - 0.04), py + 0.78, Math.sin(-1.2) * (p1R - 0.04)], [m.x + Math.cos(-0.1) * (p1R - 0.04), py + 0.78, Math.sin(-0.1) * (p1R - 0.04)], 0.035, 0.035, 4, P.oakMid, { capA: false, capB: false });
    // supporting trestle knees under the platform
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2 + 0.78;
      const px = Math.cos(a) * (p1R - 0.20), pz = Math.sin(a) * (p1R - 0.20);
      cyl(mb, [m.x + px * 0.55, py - 0.62, pz * 0.55], [m.x + px, py, pz], 0.055, 0.045, 4, P.oakDark, { capA: false, capB: false });
    }

    // smaller topmast fighting top (plat2)
    const p2R = m.p2R;
    cyl(mb, [m.x, m.plat2 - 0.04, 0], [m.x, m.plat2 + 0.08, 0], p2R + 0.07, p2R, 7, P.oak, { palette: [P.oak, P.oakMid, P.oakDark] });
    cyl(mb, [m.x, m.plat2 + 0.08, 0], [m.x, m.plat2 + 0.30, 0], p2R - 0.07, p2R - 0.02, 7, C('#3b2d28'), { palette: [C('#3b2d28'), C('#46352d'), P.oakDark], capA: false, capB: false });
    addTorus(mb, [m.x, m.plat2 + 0.30, 0], [0, 1, 0], p2R - 0.02, 0.045, 7, 4, P.bronzeDk, { colB: P.bronze });

    // gilded truck (finial) & short flagstaff
    addBlob(mb, m.x, m.topY + 0.09, 0, 0.13, 0.13, 0.13, 0, 330, 0.03, () => P.bronzeLt, 0.08);
    cyl(mb, [m.x, m.topY + 0.15, 0], [m.x, m.topY + 0.60, 0], 0.045, 0.03, 5, P.oakDark, { capA: false, capB: false });
    addBlob(mb, m.x, m.topY + 0.63, 0, 0.065, 0.065, 0.065, 0, 332, 0.02, () => P.gold, 0.1);
  }

  function squareYardFrame(def) {
    const m = MASTS[def.mast];
    const b = m.brace, a1 = [Math.sin(b), 0, Math.cos(b)], nm = [Math.cos(b), 0, -Math.sin(b)];
    const Cc = [m.x + nm[0] * 0.17, def.yardY, nm[2] * 0.17];
    const half = def.width / 2 + 0.48;
    return { m, a1, nm, Cc, half, pA: V.addScaled(Cc, a1, half), pB: V.addScaled(Cc, a1, -half) };
  }

  function buildYardsAndRigging(mb) {
    // yards, lifts & braces for every square sail
    for (const def of SAIL_DEFS) {
      if (def.kind !== 'square') continue;
      const yf = squareYardFrame(def);
      const { m, a1, nm, Cc, pA, pB, half } = yf;
      // tapered yard arms
      cyl(mb, Cc, pA, 0.115, 0.052, 6, P.oakDark, { palette: [P.oakDark, P.oak, P.oakMid] });
      cyl(mb, Cc, pB, 0.115, 0.052, 6, P.oakDark, { palette: [P.oakDark, P.oak, P.oakMid] });
      // bronze yard-end caps
      cyl(mb, V.addScaled(pA, a1, -0.16), pA, 0.068, 0.06, 6, P.bronze, { capA: false, capB: true });
      cyl(mb, V.addScaled(pB, a1, 0.16), pB, 0.068, 0.06, 6, P.bronze, { capA: false, capB: true, palette: [P.bronze, P.bronzeLt, P.bronzeDk] });
      // parrel / truss at the mast
      cyl(mb, V.addScaled(Cc, a1, -0.20), V.addScaled(Cc, a1, 0.20), 0.145, 0.145, 6, P.bronzeDk, { capA: false, capB: false, palette: [P.bronzeDk, P.bronze, P.bronzeDk] });
      // lifts (yard ends → masthead)
      const liftPt = [m.x + nm[0] * 0.10, Math.min(def.liftY, m.topY + 0.25), nm[2] * 0.10];
      addRope(mb, V.add(pA, [0, 0.04, 0]), liftPt, 0.023, P.rope);
      addRope(mb, V.add(pB, [0, 0.04, 0]), liftPt, 0.023, P.rope);
      // braces (yard ends → aft mast / stern rail)
      let tgtX, tgtY, tgtM = null;
      if (def.mast === 'fore') tgtM = MASTS.main;
      else if (def.mast === 'main') tgtM = MASTS.mizzen;
      if (tgtM) {
        tgtX = tgtM.x + 0.15; tgtY = clamp(def.yardY - 1.55, deckTop(tgtM.x) + 0.85, tgtM.plat1 - 0.25);
        addRope(mb, V.add(V.addScaled(Cc, a1, half * 0.36), [0, 0.03, 0]), [tgtX, tgtY, 1.35], 0.022, P.rope);
        addRope(mb, V.add(V.addScaled(Cc, a1, -half * 0.36), [0, 0.03, 0]), [tgtX, tgtY, -1.35], 0.022, P.rope);
      } else {
        addRope(mb, V.add(V.addScaled(Cc, a1, half * 0.36), [0, 0.03, 0]), [-8.3, 4.35, 1.15], 0.021, P.rope);
        addRope(mb, V.add(V.addScaled(Cc, a1, -half * 0.36), [0, 0.03, 0]), [-8.3, 4.35, -1.15], 0.021, P.rope);
      }
      // clew / sheet lines from the lower corners of the courses (slightly inside the torn foot)
      if (def.id === 'main-course' || def.id === 'fore-course' || def.id === 'mizzen-course') {
        for (const sgn of [1, -1]) {
          const footP = [m.x + a1[0] * sgn * (def.width / 2 - 0.45) + nm[0] * 0.25, def.yardY - def.height * 0.86, a1[2] * sgn * (def.width / 2 - 0.45) + nm[2] * 0.25];
          const deckX = m.x + sgn * 1.2 - 1.0;
          const dh = hullAt(clamp(deckX, -8.4, 8.4));
          addRope(mb, footP, [clamp(deckX, -8.4, 8.4), dh.dy + 0.34, sgn * dh.b * 0.88], 0.024, P.rope);
        }
      }
      // footropes under the yard (adds the fine spider-web feel of the reference)
      for (const sgn of [1, -1]) {
        const endP = sgn > 0 ? pA : pB;
        const e0 = V.addScaled(Cc, a1, sgn * 0.55), e1 = V.addScaled(Cc, a1, sgn * (half - 0.12));
        addRope(mb, V.add(e0, [nm[0] * 0.05, -0.29, nm[2] * 0.05]), V.add(e1, [nm[0] * 0.05, -0.24, nm[2] * 0.05]), 0.019, P.ropeLt);
        addRope(mb, V.add(e1, [nm[0] * 0.05, -0.24, nm[2] * 0.05]), V.add(endP, [nm[0] * 0.05, -0.05, nm[2] * 0.05]), 0.019, P.ropeLt);
      }
    }

    // ── shrouds, channels & rope-ladder ratlines ──
    for (const key of MAST_ORDER) {
      const m = MASTS[key];
      const dxs = [-1.02, -0.66, -0.30, 0.06, 0.42];
      for (const side of [1, -1]) {
        // channel board
        const ch = hullAt(m.x - 0.10);
        addBox(mb, m.x - 0.10, ch.dy - 0.075, side * (ch.b * 0.90 + 0.13), 2.15, 0.105, 0.27, P.oakDark, { colors: { top: P.oakMid, bottom: P.tar } });
        const tops = [], feet = [];
        for (let i = 0; i < dxs.length; i++) {
          const dx = dxs[i];
          const top = [m.x + dx * 0.42, m.plat1 - 0.16, side * (0.66 - i * 0.04)];
          const fx = clamp(m.x + dx * 1.62 - 0.12, -8.3, 8.4);
          const fh = hullAt(fx);
          const foot = [fx, fh.dy + 0.055, side * (fh.b * 0.90 + 0.145)];
          addRope(mb, foot, top, 0.029, P.rope);
          // deadeye block at the foot
          addBlob(mb, foot[0], foot[1] + 0.07, foot[2], 0.075, 0.075, 0.075, 0, 351 + i, 0.02, () => P.iron, 0.04);
          tops.push(top); feet.push(foot);
        }
        // horizontal ratlines between the lower shrouds
        const levels = 8;
        for (let l = 1; l <= levels; l++) {
          const t = 0.13 + (l / levels) * 0.76;
          for (let i = 0; i < tops.length - 1; i++) {
            addRope(mb, V.lerp(feet[i], tops[i], t), V.lerp(feet[i + 1], tops[i + 1], t), 0.017, P.rope);
          }
        }
        // topmast shrouds (plat2 → platform rim) + ratlines
        const tdxs = [-0.72, -0.24, 0.24, 0.72];
        const tops2 = [], feet2 = [];
        for (let i = 0; i < tdxs.length; i++) {
          const top = [m.x + tdxs[i] * 0.24, m.plat2 - 0.18, side * 0.26];
          const foot = [m.x + tdxs[i] * 0.60, m.plat1 + 0.20, side * (m.p1R - 0.03)];
          addRope(mb, foot, top, 0.022, P.rope);
          tops2.push(top); feet2.push(foot);
        }
        for (let l = 1; l <= 4; l++) {
          const t = 0.18 + (l / 4) * 0.68;
          for (let i = 0; i < tops2.length - 1; i++) {
            addRope(mb, V.lerp(feet2[i], tops2[i], t), V.lerp(feet2[i + 1], tops2[i + 1], t), 0.015, P.rope);
          }
        }
      }
      // backstays from topmast heads to the channels aft
      for (const side of [1, -1]) {
        for (const off of [-1.35, -2.05, 0.75]) {
          const fx = clamp(m.x + off, -8.35, 8.35), fh = hullAt(fx);
          const top = [m.x + 0.05, m.plat2 + 0.72 + (off > 0 ? -0.55 : 0), 0];
          const foot = [fx, fh.dy + 0.05, side * (fh.b * 0.90 + 0.12)];
          addRope(mb, foot, top, 0.023, P.rope);
        }
      }
    }

    // ── stays: bowsprit ↔ fore ↔ main ↔ mizzen ↔ stern ──
    const stays = [
      [[15.35, 5.50, -0.05], [MASTS.fore.x, MASTS.fore.topY - 0.35, -0.05]],
      [[13.55, 5.02, -0.05], [MASTS.fore.x, MASTS.fore.plat2 + 0.05, -0.05]],
      [[11.65, 4.48, -0.05], [MASTS.fore.x, MASTS.fore.plat1 + 0.20, -0.05]],
      [[10.0, 4.02, -0.05], [MASTS.fore.x, MASTS.fore.plat1 - 1.55, -0.05]],
      [[10.40, 4.42, -0.09], [4.78, 12.55, -0.09]],
      [[13.15, 4.90, -0.09], [4.95, 11.55, -0.09]],
      [[MASTS.fore.x, MASTS.fore.topY - 0.1, 0], [MASTS.main.x, MASTS.main.topY - 0.85, 0]],
      [[MASTS.fore.x, MASTS.fore.plat2 + 0.15, 0], [MASTS.main.x, MASTS.main.plat2 + 0.1, 0]],
      [[MASTS.fore.x, MASTS.fore.plat1 + 0.35, 0], [MASTS.main.x, MASTS.main.plat1 + 0.4, 0]],
      [[MASTS.main.x, MASTS.main.topY - 0.1, 0], [MASTS.mizzen.x, MASTS.mizzen.topY + 0.3, 0]],
      [[MASTS.main.x, MASTS.main.plat2 + 0.15, 0], [MASTS.mizzen.x, MASTS.mizzen.plat2 + 0.2, 0]],
      [[MASTS.main.x, MASTS.main.plat1 + 0.45, 0], [MASTS.mizzen.x, MASTS.mizzen.plat1 + 0.3, 0]],
      [[MASTS.mizzen.x, MASTS.mizzen.topY - 0.15, 0], [-9.06, 6.85, 0]],
      [[MASTS.mizzen.x, MASTS.mizzen.plat2 + 0.15, 0], [-8.1, 5.2, 0.5]],
      [[MASTS.mizzen.x, MASTS.mizzen.plat2 + 0.15, 0], [-8.1, 5.2, -0.5]],
      // bobstays & bowsprit shrouds to the cutwater
      [[15.4, 5.52, 0], [8.55, 2.05, 0.75]],
      [[15.4, 5.52, 0], [8.55, 2.05, -0.75]],
      [[13.7, 5.08, 0], [8.85, 3.42, 0.55]],
      [[13.7, 5.08, 0], [8.85, 3.42, -0.55]]
    ];
    for (const [a, b] of stays) addRope(mb, a, b, 0.029, P.rope);

    // ── spanker gaff, boom & rigging ──
    {
      const m = MASTS.mizzen, zOff = 0.34;
      const A = [m.x - 0.10, 9.35, zOff], B = [-8.45, 10.25, zOff];
      const D = [m.x - 0.10, 4.68, zOff], Cc = [-8.72, 5.02, zOff];
      cyl(mb, A, B, 0.095, 0.055, 6, P.oakDark, { palette: [P.oakDark, P.oak, P.oakMid] });
      cyl(mb, D, Cc, 0.09, 0.052, 6, P.oakDark, { palette: [P.oakDark, P.oak, P.oakMid] });
      // jaws around the mizzen mast
      addTorus(mb, [m.x, 9.35, 0.06], [0, 1, 0], 0.24, 0.055, 8, 4, P.oakDark);
      addTorus(mb, [m.x, 4.68, 0.06], [0, 1, 0], 0.215, 0.05, 8, 4, P.bronzeDk);
      // peak halyard, vangs & sheet
      addRope(mb, B, [m.x, m.plat2 + 0.15, 0], 0.024, P.rope);
      addRope(mb, V.lerp(A, B, 0.55), [m.x, m.plat1 + 0.2, 0], 0.022, P.rope);
      addRope(mb, B, [-9.12, 6.0, 0.25], 0.021, P.rope);
      addRope(mb, Cc, [-8.45, 4.28, 1.25], 0.023, P.rope);
      addRope(mb, Cc, [-8.45, 4.28, -1.05], 0.023, P.rope);
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Cursed ghost-fire thruster pods (keeps the galleon flying in-game)
     ══════════════════════════════════════════════════════════════ */

  const PODS = [
    { z: 2.75, x: -7.30, y: 0.25, propX: -8.40, sign: 1 },
    { z: -2.75, x: -7.30, y: 0.25, propX: -8.40, sign: -1 }
  ];

  function buildThrusterPods(mb) {
    for (const pod of PODS) {
      const { x, y, z } = pod;
      const outer = pod.sign;
      // main nacelle (octagonal iron barrel along X)
      cyl(mb, [x - 0.78, y, z], [x + 0.86, y, z], 0.34, 0.42, 8, P.iron, { palette: [P.iron, P.ironMid, P.iron, P.ironLt, P.iron] });
      // tail ring & nose cone
      cyl(mb, [x - 0.94, y, z], [x - 0.78, y, z], 0.40, 0.40, 8, P.iron, { capA: true, capB: false, palette: [P.iron, P.ironMid, P.ironLt] });
      cyl(mb, [x + 0.84, y, z], [x + 1.28, y, z], 0.42, 0.24, 8, P.bronze, { palette: [P.bronze, P.bronzeLt, P.bronze, P.bronzeDk] });
      cyl(mb, [x + 1.26, y, z], [x + 1.54, y, z], 0.24, 0.045, 8, P.bronzeLt);
      // bronze hoop straps
      for (const dx of [-0.5, 0.02, 0.52]) {
        cyl(mb, [x + dx - 0.07, y, z], [x + dx + 0.07, y, z], 0.435, 0.435, 8, P.bronze, { palette: [P.bronze, P.gold, P.bronze, P.bronzeDk], capA: false, capB: false });
      }
      // glowing ecto-crystal vents on the outer flank
      for (const dx of [-0.3, 0.2]) {
        addBox(mb, x + dx, y + 0.07, z + outer * 0.385, 0.20, 0.16, 0.055, P.iron, {});
        addBox(mb, x + dx, y + 0.07, z + outer * 0.425, 0.135, 0.095, 0.04, P.crystal, { glow: 1.55 });
      }
      // propeller shroud ring at the stern end
      addTorus(mb, [pod.propX + 0.16, y, z], [1, 0, 0], 0.62, 0.082, 12, 5, P.bronze, { colB: P.bronzeDk });
      // three bronze struts holding the shroud ring to the nacelle
      for (let k = 0; k < 3; k++) {
        const a = k * TAU / 3 + 0.5;
        cyl(mb, [pod.propX + 0.18, y + Math.cos(a) * 0.34, z + Math.sin(a) * 0.34], [pod.propX + 0.16, y + Math.cos(a) * 0.60, z + Math.sin(a) * 0.60], 0.042, 0.036, 4, P.bronzeDk, { capA: false, capB: false });
      }
      // side brackets connecting the pod to the hull
      const hz1 = outer * (hullSideZ(x + 0.1, 0.62) + 0.04);
      const hz2 = outer * (hullSideZ(x + 0.55, 0.74) + 0.04);
      cyl(mb, [x + 0.05, y + 0.34, hz1], [x + 0.05, y + 0.30, z], 0.105, 0.085, 5, P.oakDark, { palette: [P.oakDark, P.oak, P.bronzeDk] });
      cyl(mb, [x + 0.62, y - 0.24, hz2], [x + 0.48, y - 0.24, z], 0.085, 0.07, 5, P.oakDark, { palette: [P.oakDark, P.oak, P.bronzeDk] });
      addBox(mb, x + 0.05, y + 0.34, outer * ((Math.abs(hz1) + Math.abs(z)) / 2), 0.42, 0.10, 0.20, P.bronze, { colors: { top: P.bronzeLt } });
    }
  }

  /* ══════════════════════════════════════════════════════════════
     Full hull model assembly
     ══════════════════════════════════════════════════════════════ */

  function buildPearlHullModel() {
    const mb = new MeshBuilder();
    buildHullShell(mb);
    buildGunDeck(mb);
    buildSternGallery(mb);
    buildDeckFurniture(mb);
    buildFigurehead(mb);
    buildBowsprit(mb);
    for (const key of MAST_ORDER) buildMast(mb, key);
    buildYardsAndRigging(mb);
    buildThrusterPods(mb);
    return mb;
  }

  /* ══════════════════════════════════════════════════════════════
     Sails: tattered black cloth, Jolly Roger emblems, wind/furl shader
     ══════════════════════════════════════════════════════════════ */

  function sailColor(code, i, j) {
    const base = SP[code] || SP.k;
    const k = 1 + (hash2(i * 7 + 3, j * 11 + 5, 41) - 0.5) * 0.075;
    return [base[0] * k, base[1] * k, base[2] * k];
  }

  // Jolly Roger cell test (x = column index, y = row index, both in cell units)
  function skullCell(x, y, cx, cy, sw, sh) {
    const dx = x - cx, dy = y - cy;
    // skull dome & jaw
    const u = dx / (sw / 2), v = dy / (sh / 2);
    const cran = (u * u) / (0.96 * 0.96) + ((v + 0.22) * (v + 0.22)) / (0.62 * 0.62) <= 1;
    const jawW = 0.56 - Math.max(0, v - 0.55) * 0.30;
    const jaw = v > 0.20 && v < 0.94 && Math.abs(u) < jawW;
    if (cran || jaw) {
      // eye sockets
      const e1 = ((Math.abs(u) - 0.38) * (Math.abs(u) - 0.38)) / (0.235 * 0.235) + ((v + 0.21) * (v + 0.21)) / (0.205 * 0.205) <= 1;
      const nose = Math.abs(u) < 0.115 && v > 0.02 && v < 0.30;
      if (e1 || nose) return 'K';
      // cheek / jaw shading
      if (jaw) return v > 0.72 ? 'b' : 'B';
      return Math.abs(u) > 0.64 ? 'B' : 'b';
    }
    // crossed bones behind the skull
    const cyB = sh * 0.30, slope = 0.60, span = sw * 0.96;
    const norm = Math.hypot(1, slope);
    const d1 = Math.abs(dy - cyB - slope * dx) / norm;
    const d2 = Math.abs(dy - cyB + slope * dx) / norm;
    const thick = 0.46 + (Math.abs(dx) > span * 0.80 ? 0.18 : 0);
    if (Math.abs(dx) <= span && (d1 < thick || d2 < thick)) return Math.abs(dx) > span * 0.84 ? 'B' : 'b';
    return null;
  }

  function clothBase(i, j, cols, rows) {
    const m = i % 5;
    if (j === 0) return 'r';               // bolt-rope head
    if (m === 0) return 'K';               // dark seam strip
    if (m === 2 && j < rows - 1 && hash2(i, j, 7) > 0.35) return 'h';
    if (j === rows - 1 && hash2(i, 2, 17) > 0.42) return 'r';
    return 'k';
  }

  function tatter(i, j, cols, rows, cornerL, cornerR) {
    // ragged bottom corners / small tears near the edges; never cuts into the central emblem
    if (i === 0 && j >= rows - cornerL) return true;
    if (i === 1 && j === rows - 1 && cornerL > 1) return true;
    if (i === cols - 1 && j >= rows - cornerR) return true;
    if (i === cols - 2 && j === rows - 1 && cornerR > 1) return true;
    if (i === 0 && j === 2) return true;
    if (i === cols - 1 && j === 3) return true;
    return false;
  }

  const SAIL_PATTERNS = {
    course(i, j, cols, rows) {
      if (tatter(i, j, cols, rows, 3, 4)) return null;
      // small slit near lower right & repair patch lower left
      if ((i === cols - 4 || i === cols - 5) && j === rows - 3) return null;
      if (i === 3 || i === 4) { if (j === rows - 4 || j === rows - 3) return 'r'; }
      if ((i === cols - 3 || i === cols - 4) && (j === 3 || j === 4)) return 'r';
      const sw = cols * 0.36, sh = rows * 0.50;
      const code = skullCell(i + 0.5, j + 0.5, cols * 0.50, rows * 0.385, sw, sh);
      return code || clothBase(i, j, cols, rows);
    },
    topSkull(i, j, cols, rows) {
      if (tatter(i, j, cols, rows, 2, 3)) return null;
      if (i === cols - 3 && j === rows - 3) return null;
      if ((i === 2 || i === 3) && (j === 2 || j === 3)) return 'r';
      const sw = cols * 0.37, sh = rows * 0.50;
      const code = skullCell(i + 0.5, j + 0.5, cols * 0.50, rows * 0.405, sw, sh);
      return code || clothBase(i, j, cols, rows);
    },
    fore(i, j, cols, rows) {
      if (tatter(i, j, cols, rows, 3, 3)) return null;
      if ((i === cols - 4 || i === cols - 3) && j === rows - 4) return null;
      // umber repair canvas on the lower leech
      if ((i === cols - 5 || i === cols - 4) && (j === 4 || j === 5)) return 'r';
      if (j === 2 && (i === 3 || i === 4)) return 'r';
      return clothBase(i, j, cols, rows);
    },
    topsail(i, j, cols, rows) {
      if (tatter(i, j, cols, rows, 2, 3)) return null;
      if ((i === 2 || i === 3) && (j === rows - 3 || j === rows - 2)) return 'r';
      return clothBase(i, j, cols, rows);
    },
    topgallant(i, j, cols, rows) {
      if (i === 0 && j >= rows - 2) return null;
      if (i === 1 && j === rows - 1) return null;
      if (i === cols - 1 && j >= rows - 2) return null;
      return clothBase(i, j, cols, rows);
    },
    mizzen(i, j, cols, rows) {
      if (tatter(i, j, cols, rows, 2, 3)) return null;
      if (i === cols - 3 && j === rows - 3) return null;
      if ((i === 2 || i === 3) && (j === 4 || j === 5)) return 'r';
      return clothBase(i, j, cols, rows);
    },
    spanker(i, j, cols, rows) {
      if (j === rows - 1 && (i === 0 || i === cols - 1)) return null;
      if (i === cols - 1 && (j === 2 || j === rows - 3)) return null;
      if (i === 0 && j === rows - 2) return null;
      if ((i === 2 || i === 3) && (j === rows - 4 || j === rows - 3)) return 'r';
      return clothBase(i, j, cols, rows);
    },
    jib(i, j, cols, rows) {
      // cut the foot near the clew (u > 0) for a ragged flying-jib
      if (i === cols - 1 && j >= rows - 3) return null;
      if (i === cols - 2 && j === rows - 1) return null;
      if (i === 0 && j === rows - 1) return null;
      if (i === 0 && j === 1) return null;
      return clothBase(i, j, cols, rows);
    }
  };

  function makeSquareGeo(def) {
    const mast = MASTS[def.mast];
    const b = mast.brace;
    const a1 = [Math.sin(b), 0, Math.cos(b)];
    const nm = [Math.cos(b), 0, -Math.sin(b)];
    const planeC = [mast.x + nm[0] * 0.17, 0, nm[2] * 0.17];
    const halfW = def.width / 2;
    const ragged = def.ragged || 0;
    const tearSeed = def.phase * 2.3 + 0.7;
    return {
      a1, nm, planeC, halfW,
      open(u, v) {
        // ragged foot: edges of the sail are torn shorter
        const au = Math.abs(u);
        const cut = ragged * Math.pow(au, 2.4) * (0.58 + 0.42 * Math.abs(Math.sin(u * 9.2 + tearSeed)));
        const hLocal = def.height * (1 - cut);
        return [
          planeC[0] + a1[0] * u * halfW,
          def.yardY - v * hLocal,
          planeC[2] + a1[2] * u * halfW
        ];
      },
      furl(u, v) {
        const s = Math.sin(u * 8.2 + v * 5.0 + tearSeed);
        const bundle = 0.12 + 0.27 * Math.abs(Math.sin(v * 3.0 + u * 2.2 + 0.4)) * (0.35 + 0.65 * v);
        return [
          planeC[0] + a1[0] * u * halfW * 0.975 + nm[0] * bundle,
          def.yardY - 0.075 - 0.39 * v - 0.035 * s,
          planeC[2] + a1[2] * u * halfW * 0.975 + nm[2] * bundle
        ];
      },
      surface(u, v) {
        const p = this.open(u, v);
        const base = Math.pow(Math.max(1 - u * u, 0), 0.72);
        const sh = base * Math.sin(clamp(v, 0, 1) * 2.35);
        const d = def.bulge * sh;
        return [p[0] + nm[0] * d, p[1], p[2] + nm[2] * d];
      }
    };
  }

  function makeSpankerGeo(def) {
    const m = MASTS.mizzen, zOff = 0.34;
    const A = [m.x - 0.10, 9.35, zOff];
    const B = [-8.45, 10.25, zOff];
    const D = [m.x - 0.10, 4.68, zOff];
    const Cc = [-8.72, 5.02, zOff];
    const nm = [0, 0, 1];
    return {
      a1: [1, 0, 0], nm, planeC: [0, 0, zOff], halfW: 2.0, A, B, Cc, D,
      open(u, v) {
        const s = (u + 1) * 0.5;
        const top = V.lerp(A, B, s), bot = V.lerp(D, Cc, s);
        return V.lerp(top, bot, v);
      },
      furl(u, v) {
        const s = (u + 1) * 0.5;
        const top = V.lerp(A, B, s), bot = V.lerp(D, Cc, s);
        const t = 0.07 + 0.06 * Math.sin(u * 8.0 + 0.5);
        const p = V.lerp(top, bot, t);
        const bundle = 0.12 + 0.26 * Math.abs(Math.sin(v * 3.2 + s * 4.4 + 0.3)) * (0.35 + 0.65 * v);
        return [p[0], p[1] - 0.03, p[2] + bundle];
      },
      surface(u, v) {
        const p = this.open(u, v);
        const base = Math.pow(Math.max(1 - u * u, 0), 0.72);
        const d = def.bulge * base * Math.sin(clamp(v, 0, 1) * 2.35);
        return [p[0], p[1], p[2] + d];
      }
    };
  }

  function makeJibGeo(def) {
    const H = def.head, T = def.tack, Cc = def.clew;
    const nm = [0, 0, 1];
    return {
      a1: [1, 0, 0], nm, planeC: [0, 0, 0], halfW: 1.0, head: H, tack: T, clew: Cc,
      open(u, v) {
        const s = (u + 1) * 0.5;
        const luff = V.lerp(H, T, v), leech = V.lerp(H, Cc, v);
        return V.lerp(luff, leech, s);
      },
      furl(u, v) {
        const s = (u + 1) * 0.5;
        const luff = V.lerp(H, T, v);
        const bundle = 0.10 + 0.27 * Math.abs(Math.sin(v * 5.4 + s * 3.0 + def.phase)) * (0.35 + 0.65 * v);
        return [luff[0] + s * 0.10, luff[1] - 0.05, luff[2] + bundle];
      },
      surface(u, v) {
        const p = this.open(u, v);
        const base = Math.pow(Math.max(1 - u * u, 0), 0.72);
        const d = def.bulge * base * Math.sin(clamp(v, 0, 1) * 2.35);
        return [p[0], p[1], p[2] + d];
      }
    };
  }

  function buildPearlSailMesh(gl, def) {
    const geo = def.kind === 'spanker' ? makeSpankerGeo(def) : def.kind === 'jib' ? makeJibGeo(def) : makeSquareGeo(def);
    const cols = def.cols, rows = def.rows;
    const pattern = SAIL_PATTERNS[def.pattern] || SAIL_PATTERNS.topsail;
    const data = [];
    const du = 0.03, dv = 0.03;

    function cellNormal(uc, vc) {
      const u2 = clamp(uc, -0.975, 0.975), v2 = clamp(vc, 0.02, 0.985);
      const pU = V.sub(geo.surface(clamp(u2 + du, -0.99, 0.99), v2), geo.surface(clamp(u2 - du, -0.99, 0.99), v2));
      const pV = V.sub(geo.surface(u2, clamp(v2 + dv, 0.01, 0.995)), geo.surface(u2, clamp(v2 - dv, 0.01, 0.995)));
      let n = V.norm(V.cross(pU, pV));
      if (V.dot(n, geo.nm) < 0) n = [-n[0], -n[1], -n[2]];
      // safety against degenerate normals
      if (!isFinite(n[0]) || !isFinite(n[1]) || !isFinite(n[2])) n = geo.nm.slice();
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
        if (code === null || code === undefined) continue;
        const col = sailColor(code, i, j);
        const u0 = -1 + 2 * i / cols, u1 = -1 + 2 * (i + 1) / cols;
        const v0 = j / rows, v1 = (j + 1) / rows;
        const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
        const n = cellNormal(uc, vc);
        const o00 = geo.open(u0, v0), o10 = geo.open(u1, v0), o11 = geo.open(u1, v1), o01 = geo.open(u0, v1);
        const f00 = geo.furl(u0, v0), f10 = geo.furl(u1, v0), f11 = geo.furl(u1, v1), f01 = geo.furl(u0, v1);
        pushV(o00, f00, n, col, u0, v0);
        pushV(o10, f10, n, col, u1, v0);
        pushV(o11, f11, n, col, u1, v1);
        pushV(o00, f00, n, col, u0, v0);
        pushV(o11, f11, n, col, u1, v1);
        pushV(o01, f01, n, col, u0, v1);
      }
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return { buffer, count: data.length / 16, geo, def };
  }

  /* ══════════════════════════════════════════════════════════════
     Flowing tattered flags: big Jolly Roger at the main masthead,
     fore pennant & stern banner
     ══════════════════════════════════════════════════════════════ */

  function createPearlFlags(gl) {
    const flags = [
      {
        anchor: [MASTS.main.x, MASTS.main.topY + 0.29, 0], dirX: -1, length: 3.95, hoist: 1.26, fly: 0.26,
        segs: 20, rows: 12, phase: 0.4, amp: 0.64, droop: 0.34, motif: 'skull'
      },
      {
        anchor: [MASTS.fore.x, MASTS.fore.topY + 0.24, 0], dirX: -1, length: 2.05, hoist: 0.55, fly: 0.10,
        segs: 11, rows: 4, phase: 2.7, amp: 0.31, droop: 0.21, motif: 'pennant'
      },
      {
        anchor: [-9.06, 7.36, 0], dirX: -1, length: 1.38, hoist: 0.44, fly: 0.13,
        segs: 8, rows: 3, phase: 4.1, amp: 0.22, droop: 0.16, motif: 'pennant'
      }
    ];
    const maxTris = flags.reduce((n, f) => n + f.segs * f.rows * 2, 0);
    const maxVerts = maxTris * 3;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, maxVerts * 10 * 4, gl.DYNAMIC_DRAW);

    function flagCell(f, s, v, i, j) {
      // tears at fly end & ragged corners (stay clear of the skull)
      if (f.motif === 'skull') {
        if (i >= f.segs - 1 && (j === 0 || j === f.rows - 1 || j === 5 || j === 6)) return null;
        if (i === f.segs - 2 && (j === 1 || j === f.rows - 2)) return null;
        if (i === 0 && (j === 2 || j === 9)) return null;
        const cols = f.segs, rows = f.rows;
        const code = skullCell(i + 0.5, j + 0.5, cols * 0.50, rows * 0.39, cols * 0.405, rows * 0.56);
        if (code === 'K') return 'seam';
        if (code === 'b' || code === 'B') return 'bone';
        return ((i + j) % 5 === 0) ? 'seam' : 'cloth';
      }
      if (f.motif === 'pennant') {
        if (i === f.segs - 1 && j > 0) return null;
        if (i > f.segs * 0.55 && j === 0) return 'bone';
        if (j === f.rows - 1) return 'seam';
      }
      return ((i + j) % 4 === 0) ? 'seam' : 'cloth';
    }

    function update(t) {
      const mb = new MeshBuilder();
      for (const f of flags) {
        const ax = f.anchor;
        function P(sx, v) {
          const s = clamp(sx, 0, 1);
          const wave1 = Math.sin(s * 7.2 - t * 6.4 + f.phase);
          const wave2 = Math.sin(s * 13.8 - t * 9.1 + f.phase * 1.7 + v * 2.0);
          const env = Math.pow(s, 1.05);
          const z = f.amp * env * wave1 + f.amp * 0.32 * env * wave2;
          const shorten = 1 - 0.06 * s * Math.abs(Math.sin(s * 5.2 - t * 5.2 + f.phase));
          const x = ax[0] + f.dirX * f.length * s * shorten;
          const hh = lerp(f.hoist, f.fly, s);
          const y = ax[1] - f.droop * s * s - v * hh + f.amp * 0.28 * s * Math.sin(s * 4.8 - t * 4.5 + f.phase + v * 1.7);
          return [x, y, ax[2] + z + (v - 0.5) * 0.06 * s * Math.cos(s * 6.0 - t * 6.0 + f.phase)];
        }
        for (let j = 0; j < f.rows; j++) {
          for (let i = 0; i < f.segs; i++) {
            const s0 = i / f.segs, s1 = (i + 1) / f.segs;
            const v0 = j / f.rows, v1 = (j + 1) / f.rows;
            const code = flagCell(f, (s0 + s1) / 2, (v0 + v1) / 2, i, j);
            if (code === null) continue;
            let col;
            if (code === 'cloth') col = ((i * 3 + j * 5) % 7 === 0) ? vary(FLAG_BLACK, 0.025) : FLAG_BLACK;
            else if (code === 'seam') col = FLAG_SEAM;
            else if (code === 'bone') col = (j === Math.floor(f.rows * 0.56) || i === Math.floor(f.segs * 0.5)) ? FLAG_BONE_SH : FLAG_BONE;
            else col = FLAG_SEAM;
            const p00 = P(s0, v0), p10 = P(s1, v0), p11 = P(s1, v1), p01 = P(s0, v1);
            mb.tri(p00, p10, p11, col);
            mb.tri(p00, p11, p01, col);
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
     Ghost-fire propeller (4 dark iron blades with glowing ecto edges)
     ══════════════════════════════════════════════════════════════ */

  function buildPearlProp(gl) {
    const mb = new MeshBuilder();
    // hub & spinner
    cyl(mb, [-0.20, 0, 0], [0.12, 0, 0], 0.23, 0.19, 8, P.bronzeDk, { palette: [P.bronzeDk, P.bronze, P.iron], capB: true });
    addCone(mb, [-0.20, 0, 0], [-0.58, 0, 0], 0.23, 8, P.bronze, { palette: [P.bronze, P.bronzeLt, P.bronzeDk] });
    addBlob(mb, -0.30, 0, 0, 0.12, 0.12, 0.12, 0, 403, 0.03, () => P.crystal, 1.1);
    for (let k = 0; k < 4; k++) {
      const tmp = new MeshBuilder();
      // dark iron blade with a swept profile
      addBox(tmp, 0.0, 0.72, 0.0, 0.075, 1.05, 0.33, P.iron, { ry: 0.60, colors: { top: P.ironMid, bottom: P.iron, side: P.ironLt } });
      addBox(tmp, 0.10, 0.98, 0.03, 0.078, 0.36, 0.27, P.ironMid, { ry: 0.60 });
      // glowing ghost-fire edge strip
      addBox(tmp, 0.185, 1.11, 0.04, 0.082, 0.30, 0.065, P.crystal, { ry: 0.60, glow: 1.25 });
      addBox(tmp, -0.03, 0.33, 0.05, 0.12, 0.28, 0.24, P.bronzeDk, { ry: 0.60 });
      const rot = M.rx(k * TAU / 4);
      mb.addBuilder(tmp, rot);
    }
    return mb.build(gl);
  }

  /* ══════════════════════════════════════════════════════════════
     Assemble the complete Black Pearl ship object
     ══════════════════════════════════════════════════════════════ */

  function createPearlShip(gl) {
    // 1. hull, decks, guns, stern, figurehead, masts, rigging, pods
    const hullBuilder = buildPearlHullModel();
    const rawHull = new Float32Array(hullBuilder.data);
    const hull = hullBuilder.build(gl);
    hull.maxCount = hull.count;
    hull.scratch = new Float32Array(rawHull.length);
    hull.damage = AM.prepHullDamage(rawHull, hull.count);

    // 2. tattered black sails (rigged for the shared wind/furl shader)
    const sails = SAIL_DEFS.map((def, index) => {
      const mesh = buildPearlSailMesh(gl, def);
      return {
        def, index, mesh,
        furl: 0, target: 0, delayTimer: 0, pendingTarget: 0,
        phase: def.phase, bulge: def.bulge
      };
    });

    // 3. propeller, flowing flags, emitters & light anchors
    const propMesh = buildPearlProp(gl);
    const flags = createPearlFlags(gl);
    const propellers = PODS.map((p) => ({
      hub: [p.propX, p.y, p.z],
      sign: p.sign,
      angle: p.sign > 0 ? 0.4 : 1.8
    }));

    const funnels = PODS.map((p) => ({
      localTop: [p.propX - 0.16, p.y + 0.02, p.z],
      localMouth: [p.propX - 0.22, p.y, p.z]
    }));

    const anchors = {
      mainTop: [MASTS.main.x, MASTS.main.topY, 0],
      foreTop: [MASTS.fore.x, MASTS.fore.topY, 0],
      mizzenTop: [MASTS.mizzen.x, MASTS.mizzen.topY, 0],
      bow: [10.1, 3.9, 0]
    };

    return {
      isPearl: true,
      hull, sails, propMesh, propellers, flags,
      glows: GLOWS.map((g) => Object.assign({}, g)),
      anchors,
      funnels,
      // FX emitter points (local coords) — main.js falls back to the aeropostale defaults if absent
      wakes: [[-8.55, 0.25, 2.75], [-8.55, 0.25, -2.75]],
      jets: [[-8.25, 0.25, 2.75], [-8.25, 0.25, -2.75]],
      s: {
        open: true,
        furlTarget: 0,
        propSpeed: 5.2,
        propTarget: 5.2,
        steamKick: 0
      },
      chimneyBox: { min: [1.4, 1.2, -2.1], max: [3.2, 7.1, 2.1] }
    };
  }

  AM.createPearlShip = createPearlShip;
  AM.PearlDefs = { MASTS, SAIL_DEFS, LANTERNS, GLOWS, HULL };
})();
