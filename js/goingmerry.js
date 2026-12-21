/* ══════════════════════════════════════════════════════════════
   Air Mail · goingmerry.js
   “Going Merry” — the cheerful straw-hat caravel, hand-sculpted
   entirely in code for the sky duel (no Blender, no external models).
   Local coordinates: +X bow, +Y up, +Z starboard (same as ship.js).
   Signature details: giant sheep/ram figurehead with curled horns,
   white U-shaped hull ribs, bright wood caravel hull with dark keel band,
   single big cream main sail with scalloped foot, crow's-nest barrel,
   red-and-cream striped mizzen sail, stern cabin with portholes, green
   mandarin tree on the roof, and twin little cloud-screw pods.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  const {
    V, M, clamp, lerp, hash2, hex, mixC, vary,
    MeshBuilder, addCylinder, addCone, addRope, addBox,
    addDisc, addTorus, addBlob, PI, TAU
  } = AM;
  const C = hex;

  /* ── Palette: sunny wood, white trim, charcoal keel, red stripes & green tree ── */

  const P = {
    white: C('#f4f0e6'), whiteLt: C('#fffaf0'), whiteSh: C('#ddd5c5'), whiteDk: C('#c3b9a7'),
    railPal: [C('#f4f0e6'), C('#e9e2d4'), C('#fbf8ef'), C('#dcd4c4')],
    woodLt: C('#cfa068'), wood: C('#b9824f'), woodMid: C('#a57143'), woodDk: C('#885a36'), woodDeep: C('#5b3c27'),
    woodPal: [C('#c99b65'), C('#b9824f'), C('#d3a674'), C('#af7c4a'), C('#c3905c')],
    deckPal: [C('#d9ab74'), C('#cb9b64'), C('#e0b27c'), C('#c08d57'), C('#d2a16a')],
    deckSeam: C('#956d45'),
    dark: C('#3c3d45'), darkLt: C('#4a4b55'), darkDk: C('#2d2e35'), darkDeep: C('#22232a'),
    iron: C('#343640'), ironLt: C('#4c4f5c'), ironDk: C('#252730'),
    brass: C('#cda65c'), brassLt: C('#efd08c'), brassDk: C('#8e6c3a'),
    sailCloth: C('#fbf5e8'), sailSh: C('#efe3cc'), sailSeam: C('#d8c4a2'), sailPatch: C('#ead3ae'), sailHi: C('#fffdf7'),
    red: C('#d94e36'), redLt: C('#eb6547'), redDk: C('#b63a2b'), cream: C('#fbf4e5'), creamSh: C('#ecdcbe'),
    greenA: C('#5ba743'), greenB: C('#77c257'), greenC: C('#4a8e39'), greenD: C('#8ed36b'), greenDark: C('#3b7430'),
    fruit: C('#f39a36'), fruitLt: C('#ffb347'),
    glass: C('#ffd27d'), glassHot: C('#ffe4a3'), darkGlass: C('#3a2f2b'),
    horn: C('#b78658'), hornLt: C('#d0a270'), hornDk: C('#8e6138'), hornDeep: C('#744c2c'),
    sheep: C('#f6f2e8'), sheepSh: C('#ddd6c7'), sheepDk: C('#c7beac'), sheepHi: C('#fffdf7'),
    face: C('#5a4130'), blue: C('#6aa9e6')
  };

  /* ── Hull stations: [x, half-beam, deck height, keel height] ── */

  const HULL = [
    [-8.10, 1.35, 3.42, -0.55],
    [-7.60, 1.86, 3.30, -1.05],
    [-6.60, 2.18, 3.10, -1.55],
    [-5.10, 2.42, 2.55, -1.88],
    [-3.40, 2.56, 2.16, -2.08],
    [-1.40, 2.60, 2.02, -2.14],
    [0.80, 2.54, 2.00, -2.12],
    [2.80, 2.38, 2.08, -2.00],
    [4.60, 2.12, 2.30, -1.76],
    [6.10, 1.76, 2.60, -1.42],
    [7.25, 1.32, 2.90, -1.00],
    [8.05, 0.78, 3.22, -0.45],
    [8.50, 0.24, 3.50, 0.45]
  ];

  const RING_FRAC = [0, 0.10, 0.30, 0.54, 0.76, 0.91];
  const RING_WIDTH = [0.88, 0.97, 1.015, 1.0, 0.86, 0.50];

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
  function deckTop(x) { return hullAt(x).dy - 0.11; }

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

  function ringForStation(st, zOut) {
    const x = st[0], b = st[1], dy = st[2], ky = st[3], h = dy - ky;
    const o = zOut || 1;
    const ring = [];
    for (let k = 0; k < 6; k++) ring.push([x, dy - RING_FRAC[k] * h, RING_WIDTH[k] * b * o]);
    ring.push([x, ky, 0]);
    for (let k = 5; k >= 0; k--) ring.push([x, dy - RING_FRAC[k] * h, -RING_WIDTH[k] * b * o]);
    return ring;
  }
  function interpStation(x) {
    const h = hullAt(x);
    return [x, h.b, h.dy, h.ky];
  }

  const HULL_BANDS = [
    P.railPal,
    [C('#cda06b'), C('#c0905b'), C('#d5a975'), C('#b58452'), C('#c89560')],
    [C('#b98450'), C('#c5915c'), C('#ad7947'), C('#ca9763'), C('#b27e4b')],
    [C('#3d3e46'), C('#35363e'), C('#464751'), C('#303139'), C('#3a3b43')],
    [C('#2f3037'), C('#383942'), C('#292a31'), C('#3f4049'), C('#33343c')],
    [C('#202127'), C('#282930'), C('#1b1c22'), C('#2b2c34'), C('#24252c')]
  ];

  function bandColor(seg, station, tri) {
    const band = seg <= 5 ? seg : 11 - seg;
    const side = seg < 6 ? 0 : 1;
    const pal = HULL_BANDS[band];
    const ix = Math.floor(hash2(station * 2 + side * 17 + tri * 3, band * 11 + tri, 29) * pal.length) % pal.length;
    return vary(pal[ix], (hash2(station * 3 + tri, seg * 5 + side, 37) - 0.5) * 0.018);
  }

  /* ── Small geometry helpers ───────────────────────────────────────── */

  function cyl(mb, a, b, r0, r1, sides, col, opts) { addCylinder(mb, a, b, r0, r1, sides, col, opts); }

  function addHoop(mb, x, y, z, r, thick, axis, col, sides) {
    addTorus(mb, [x, y, z], axis || [0, 1, 0], r, thick, sides || 8, 4, col, { colB: vary(col, -0.04) });
  }

  function whiteScroll(mb, x, y, z, R, seed) {
    addTorus(mb, [x, y, z], [0, 0, 1], R, R * 0.32, 8, 4, P.white, { colB: P.whiteSh });
    addBlob(mb, x, y, z, R * 0.42, R * 0.42, R * 0.35, 0, seed || 1, 0.03, () => P.whiteLt, 0.04);
  }

  // horizontal white / cream trim line hugging the hull at depth fraction f
  function hullLine(mb, side, f, r, col, xs, opts) {
    let prev = null;
    for (let i = 0; i < xs.length; i++) {
      const x = xs[i], h = hullAt(x), hh = h.dy - h.ky;
      const p = [x, h.dy - f * hh, side * (hullSideZ(x, f) + ((opts && opts.out) || 0))];
      if (prev) cyl(mb, prev, p, r, r, 4, col, { capA: false, capB: false, twist: PI / 4, palette: opts && opts.palette });
      prev = p;
    }
  }

  /* ── Hull shell, planks, ribs & white gunwale rail ───────────────── */

  function buildHullShell(mb) {
    const rings = HULL.map((st) => ringForStation(st, 1));
    for (let i = 0; i < HULL.length - 1; i++) {
      const r0 = rings[i], r1 = rings[i + 1];
      for (let seg = 0; seg < 12; seg++) {
        const a = r0[seg], b = r0[seg + 1], c = r1[seg + 1], d = r1[seg];
        mb.tri(a, b, c, bandColor(seg, i, 0));
        mb.tri(a, c, d, bandColor(seg, i, 1));
      }
    }
    // transom fan
    {
      const r = rings[0], cx = HULL[0][0] - 0.02, cy = (HULL[0][2] + HULL[0][3]) * 0.5;
      for (let seg = 0; seg < 12; seg++) {
        const band = seg <= 5 ? seg : 11 - seg;
        const col = vary(band === 0 ? P.white : (band <= 2 ? P.wood : P.dark), (seg % 3) * 0.02 - 0.02);
        mb.tri([cx, cy, 0], r[seg], r[seg + 1], col);
      }
    }
    // bow cap (mostly covered by the sheep neck / white scrolls)
    {
      const r = rings[rings.length - 1], st = HULL[HULL.length - 1];
      const cy = (st[2] + st[3]) * 0.5;
      for (let seg = 0; seg < 12; seg++) mb.tri([st[0], cy, 0], r[seg], r[seg + 1], vary(P.wood, (seg % 3) * 0.02 - 0.02));
    }

    // light plank deck
    {
      const lat = [-0.86, -0.57, -0.28, 0, 0.28, 0.57, 0.86];
      for (let i = 0; i < HULL.length - 1; i++) {
        const s0 = HULL[i], s1 = HULL[i + 1];
        const y0 = s0[2] - 0.11, y1 = s1[2] - 0.11;
        for (let k = 0; k < lat.length - 1; k++) {
          const A = [s0[0], y0, s0[1] * lat[k]], B = [s0[0], y0, s0[1] * lat[k + 1]];
          const Cc = [s1[0], y1, s1[1] * lat[k + 1]], D = [s1[0], y1, s1[1] * lat[k]];
          const c1 = vary(P.deckPal[(i * 2 + k * 2) % P.deckPal.length], (hash2(i, k, 3) - 0.5) * 0.03);
          const c2 = vary(P.deckPal[(i * 2 + k * 2 + 1) % P.deckPal.length], (hash2(i, k, 9) - 0.5) * 0.03);
          mb.tri(A, B, Cc, c1);
          mb.tri(A, Cc, D, c2);
        }
      }
      for (const lf of [-0.70, -0.42, -0.14, 0.14, 0.42, 0.70]) {
        let prev = null;
        for (let i = 0; i < HULL.length - 1; i++) {
          const s = HULL[i];
          const p = [s[0], s[2] - 0.095, s[1] * lf];
          if (prev) cyl(mb, prev, p, 0.022, 0.022, 3, P.deckSeam, { capA: false, capB: false });
          prev = p;
        }
      }
    }

    // keel beam & stem / sternpost
    for (let i = 0; i < HULL.length - 1; i++) {
      const s0 = HULL[i], s1 = HULL[i + 1];
      cyl(mb, [s0[0], s0[3] - 0.04, 0], [s1[0], s1[3] - 0.04, 0], 0.16, 0.15, 4, P.darkDeep, { capA: false, capB: false, twist: PI / 4 });
    }

    // ── white U-shaped ribs wrapping the hull (signature Going Merry trim) ──
    const RIB_XS = [-6.95, -4.95, -2.55, 0.15, 2.85, 5.15, 6.95];
    for (const rx of RIB_XS) {
      const ring = ringForStation(interpStation(rx), 1.045);
      for (let k = 0; k < ring.length - 1; k++) {
        cyl(mb, ring[k], ring[k + 1], 0.112, 0.112, 5, P.white, {
          capA: false, capB: false,
          palette: [P.white, P.whiteSh, P.whiteLt, C('#e6dfd1')]
        });
      }
    }

    // white & cream longitudinal belts separating planks / dark band
    const BELT_XS = [-7.9, -7.2, -6.2, -4.8, -3.2, -1.4, 0.6, 2.6, 4.4, 5.9, 7.1, 8.0, 8.35];
    for (const side of [1, -1]) {
      hullLine(mb, side, 0.555, 0.088, P.white, BELT_XS, { out: 0.035, palette: [P.white, P.whiteSh, P.whiteLt] });
      hullLine(mb, side, 0.29, 0.040, P.whiteLt, BELT_XS, { out: 0.025 });
      hullLine(mb, side, 0.765, 0.045, P.darkDeep, BELT_XS, { out: 0.02 });
      // white gunwale cap
      hullLine(mb, side, 0.012, 0.12, P.white, BELT_XS, { out: 0.02, palette: [P.white, P.whiteLt, P.whiteSh] });
    }

    // white railing around the deck
    const postXs = [];
    for (let x = -7.7; x <= 7.85; x += 0.84) postXs.push(x);
    for (const side of [1, -1]) {
      for (let i = 0; i < postXs.length; i++) {
        const x = postXs[i], h = hullAt(x), z = side * h.b * 0.865;
        const base = [x, h.dy + 0.0, z], top = [x, h.dy + 0.56, z];
        cyl(mb, base, top, 0.042, 0.034, 5, P.white, { capB: true, capA: false, palette: [P.white, P.whiteSh, P.whiteLt] });
        if (i < postXs.length - 1) {
          const x2 = postXs[i + 1], h2 = hullAt(x2), z2 = side * h2.b * 0.865;
          cyl(mb, top, [x2, h2.dy + 0.56, z2], 0.058, 0.058, 5, P.white, { capA: false, capB: false, palette: [P.white, P.whiteLt, P.whiteSh] });
          cyl(mb, [x, h.dy + 0.28, z], [x2, h2.dy + 0.28, z2], 0.036, 0.036, 4, P.whiteSh, { capA: false, capB: false });
        }
      }
      // curled white rail ends near stern
      const hEnd = hullAt(-7.7);
      whiteScroll(mb, -7.72, hEnd.dy + 0.68, side * hEnd.b * 0.865, 0.17, 51 + side);
    }
  }

  /* ── Round porthole & arched window helpers ─────────────────────── */

  function addPortholeZ(mb, x, y, zFace, side, r, opts) {
    const s = side, out = s * 0.045;
    // white ring + wooden inner bezel
    addTorus(mb, [x, y, zFace + out], [0, 0, s], r, r * 0.28, 10, 5, P.white, { colB: P.whiteSh });
    addDisc(mb, [x, y, zFace + out * 0.55], [0, 0, s], r * 0.92, 10, P.woodDeep);
    addDisc(mb, [x, y, zFace + out * 0.9], [0, 0, s], r * 0.70, 9, (opts && opts.glass) || P.glassHot, { glow: (opts && opts.glow) || 1.45 });
    // cross mullions
    const mz = zFace + s * 0.085;
    addBox(mb, x, y, mz, r * 1.30, r * 0.11, 0.035, P.woodDeep);
    addBox(mb, x, y, mz, r * 0.11, r * 1.30, 0.035, P.woodDeep);
  }

  function addArchWindowX(mb, xFace, y, z, w, h, nSign, opts) {
    const s = nSign || 1, out = (d) => xFace + s * d;
    addBox(mb, out(0.035), y, z, 0.10, h, w + 0.16, P.white, { colors: { top: P.whiteLt } });
    addDisc(mb, [out(0.055), y + h / 2, z], [s, 0, 0], w / 2 + 0.09, 9, P.whiteLt);
    addBox(mb, out(0.078), y, z, 0.065, h, w, P.glassHot, { glow: (opts && opts.glow) || 1.45 });
    addDisc(mb, [out(0.095), y + h / 2, z], [s, 0, 0], w / 2, 9, P.glassHot, { glow: (opts && opts.glow) || 1.45 });
    addBox(mb, out(0.125), y + w * 0.06, z, 0.03, h + w * 0.36, w * 0.09, P.woodDeep);
    addBox(mb, out(0.125), y, z, 0.03, h * 0.08, w + 0.02, P.woodDeep);
    addBox(mb, out(0.07), y - h / 2 - 0.045, z, 0.13, 0.075, w + 0.28, P.wood, { colors: { top: P.woodLt } });
  }

  /* ── Gun ports (2 per side) + big friendly bow cannon ────────────── */

  function buildGuns(mb) {
    for (const side of [1, -1]) {
      for (const x of [-1.75, 2.45]) {
        const h = hullAt(x), hh = h.dy - h.ky;
        const f = 0.40, y = h.dy - f * hh, zS = hullSideZ(x, f);
        // wooden frame with white painted trim
        addBox(mb, x, y, side * (zS + 0.02), 0.76, 0.66, 0.11, P.woodDk, { colors: { top: P.wood, bottom: P.woodDeep } });
        addBox(mb, x, y, side * (zS + 0.07), 0.64, 0.54, 0.07, P.white, { colors: { top: P.whiteLt } });
        addBox(mb, x, y, side * (zS + 0.10), 0.48, 0.40, 0.07, C('#1a1a20'));
        // raised wooden port lid
        const lid = 0.95, hy = y + 0.34, hz = side * (zS + 0.09);
        const ly = Math.cos(lid) * 0.24, lz = Math.sin(lid) * 0.24;
        addBox(mb, x, hy + ly, hz + side * lz, 0.62, 0.48, 0.075, P.wood, { rx: side * lid, colors: { top: P.woodLt, bottom: P.woodDk } });
        addBox(mb, x, hy + ly + Math.cos(lid) * 0.16, hz + side * (lz + Math.sin(lid) * 0.16) + side * 0.04, 0.64, 0.075, 0.04, P.white);
        // dark iron barrel + pale metal muzzle ring
        const by = y - 0.02;
        cyl(mb, [x, by, side * (zS - 0.05)], [x, by + 0.015, side * (zS + 0.72)], 0.145, 0.105, 7, P.iron, { palette: [P.iron, P.ironLt, P.iron, P.ironDk], capA: false, capB: false });
        cyl(mb, [x, by + 0.014, side * (zS + 0.69)], [x, by + 0.016, side * (zS + 0.85)], 0.15, 0.15, 7, P.ironDk, { palette: [P.ironDk, P.ironLt, P.iron], capA: false, capB: false });
        addDisc(mb, [x, by + 0.017, side * (zS + 0.862)], [0, 0, side], 0.086, 7, C('#0e0e13'));
      }
    }

    // ── big bow cannon peeking through the white bow arch, under the sheep ──
    const cy = 2.20, x0 = 7.45, x1 = 10.45;
    cyl(mb, [x0, cy, 0], [x1, cy + 0.06, 0], 0.46, 0.34, 9, P.iron, { palette: [P.iron, P.ironLt, P.ironDk, P.iron, C('#565a66')] });
    // white barrel band + thick muzzle rim
    cyl(mb, [8.25, cy + 0.025, 0], [8.48, cy + 0.033, 0], 0.47, 0.47, 9, P.white, { palette: [P.white, P.whiteLt, P.whiteSh], capA: false, capB: false });
    cyl(mb, [9.98, cy + 0.054, 0], [10.30, cy + 0.062, 0], 0.40, 0.42, 9, P.white, { palette: [P.white, P.whiteSh, P.whiteLt] });
    cyl(mb, [x1 - 0.18, cy + 0.056, 0], [x1 + 0.16, cy + 0.067, 0], 0.355, 0.37, 9, P.ironDk, { palette: [P.ironDk, P.ironLt, P.ironDk], capA: false, capB: true });
    addDisc(mb, [x1 + 0.165, cy + 0.067, 0], [1, 0, 0], 0.265, 9, C('#111116'));

    // white curled bow-scroll frames hugging the cannon on both sides
    for (const side of [1, -1]) {
      const zA = side * 0.92;
      const pts = [
        [7.25, 3.05, side * 1.20], [8.20, 3.25, zA], [9.05, 3.05, zA], [9.38, 2.45, zA],
        [9.20, 1.75, zA], [8.72, 1.48, side * 1.02]
      ];
      for (let i = 0; i < pts.length - 1; i++) {
        const r0 = lerp(0.30, 0.22, i / (pts.length - 1)), r1 = lerp(0.30, 0.22, (i + 1) / (pts.length - 1));
        cyl(mb, pts[i], pts[i + 1], r0, r1, 7, P.white, { palette: [P.white, P.whiteLt, P.whiteSh, P.white] });
      }
      whiteScroll(mb, 8.50, 1.86, side * 1.08, 0.24, 61 + side);
      whiteScroll(mb, 7.25, 3.10, side * 1.20, 0.20, 63 + side);
    }
  }

  /* ── Stern: arched double door + white frame ─────────────────────── */

  function buildSternDoor(mb) {
    const xF = HULL[0][0] - 0.06;
    const yc = 1.86, w = 0.88, h = 1.30;
    // white arched casing
    addBox(mb, xF - 0.035, yc, 0, 0.10, h, w + 0.22, P.white, { colors: { top: P.whiteLt } });
    addDisc(mb, [xF - 0.052, yc + h / 2, 0], [-1, 0, 0], w / 2 + 0.11, 10, P.whiteLt);
    // warm wooden door with planks
    addBox(mb, xF - 0.075, yc, 0, 0.07, h, w, P.wood, { colors: { top: P.woodLt } });
    addDisc(mb, [xF - 0.09, yc + h / 2, 0], [-1, 0, 0], w / 2, 10, P.woodLt);
    for (const dz of [-0.22, 0, 0.22]) addBox(mb, xF - 0.12, yc + 0.16, dz, 0.035, h + 0.44, 0.045, P.woodDk);
    addBox(mb, xF - 0.12, yc - 0.20, 0, 0.035, 0.07, w - 0.08, P.woodDeep);
    // white crossbar & little brass handle
    addBox(mb, xF - 0.125, yc + 0.30, 0, 0.035, 0.075, w - 0.12, P.white);
    addBlob(mb, xF - 0.16, yc + 0.02, 0.24, 0.06, 0.06, 0.06, 0, 71, 0.02, () => P.brassLt, 0.08);
    // little warm lantern above the door
    addBox(mb, xF - 0.10, 3.40, 0, 0.10, 0.14, 0.42, P.woodDeep);
    cyl(mb, [xF - 0.14, 3.22, 0], [xF - 0.14, 3.38, 0], 0.11, 0.13, 6, P.glassHot, { glow: 1.7, palette: [P.glassHot, P.glass, P.glassHot] });
    cyl(mb, [xF - 0.14, 3.36, 0], [xF - 0.14, 3.44, 0], 0.16, 0.06, 6, P.white, { palette: [P.white, P.whiteLt] });
    addCone(mb, [xF - 0.14, 3.42, 0], [xF - 0.14, 3.55, 0], 0.05, 5, P.brass);
  }

  /* ── Stern cabin, portholes, stairs, green mandarin tree ─────────── */

  const CAB = { x0: -7.55, x1: -4.25, z: 1.35, roofY: 4.62 };

  function buildCabinAndTree(mb) {
    const cx = (CAB.x0 + CAB.x1) * 0.5, w = CAB.x1 - CAB.x0;
    const baseY = 2.55, topY = CAB.roofY, h = topY - baseY;

    // cabin walls (warm planked wood)
    addBox(mb, cx, baseY + h / 2, 0, w, h, CAB.z * 2, P.wood, {
      colors: { top: P.woodDk, bottom: P.woodDeep, front: P.wood, back: P.woodDk, left: P.woodMid, right: P.woodMid }
    });
    // plank vertical seams on sides and front
    for (const side of [1, -1]) {
      for (const x of [-7.15, -6.45, -5.75, -5.05, -4.55]) {
        addBox(mb, x, baseY + h / 2, side * (CAB.z + 0.012), 0.035, h - 0.10, 0.045, P.woodDk);
      }
    }
    for (const z of [-0.85, -0.42, 0, 0.42, 0.85]) addBox(mb, CAB.x1 + 0.012, baseY + h / 2, z, 0.045, h - 0.10, 0.035, P.woodDk);
    // white corner posts, white bottom & eave bands
    for (const sx of [CAB.x0, CAB.x1]) for (const sz of [-1, 1]) {
      addBox(mb, sx, baseY + h / 2, sz * (CAB.z - 0.02), 0.15, h + 0.06, 0.15, P.white, { colors: { top: P.whiteLt, bottom: P.whiteSh } });
    }
    addBox(mb, cx, baseY + 0.07, 0, w + 0.08, 0.13, CAB.z * 2 + 0.08, P.white, { colors: { top: P.whiteLt } });
    addBox(mb, cx, topY - 0.05, 0, w + 0.10, 0.11, CAB.z * 2 + 0.10, P.white, { colors: { top: P.whiteLt } });

    // roof deck
    addBox(mb, cx, topY + 0.04, 0, w + 0.34, 0.13, CAB.z * 2 + 0.34, P.white, { colors: { top: P.woodLt, bottom: P.whiteSh } });
    addBox(mb, cx, topY + 0.105, 0, w + 0.10, 0.03, CAB.z * 2 + 0.10, P.wood, { colors: { top: P.deckPal[0] } });
    // little white scalloped roof-edge curls
    for (const sx of [CAB.x0 - 0.08, CAB.x1 + 0.08]) for (const sz of [-1, 1]) {
      whiteScroll(mb, sx, topY + 0.10, sz * (CAB.z + 0.09), 0.16, 81 + sz + (sx > cx ? 2 : 0));
    }

    // portholes on both cabin sides (2 per side)
    for (const side of [1, -1]) {
      for (const x of [-6.72, -5.15]) {
        addPortholeZ(mb, x, 4.02, side * CAB.z, side, 0.27, { glass: P.glassHot, glow: 1.45 });
      }
    }
    // arched glowing window facing the bow
    addArchWindowX(mb, CAB.x1, 4.03, 0, 0.62, 0.54, 1, { glow: 1.45 });

    // ── staircase up the front of the cabin (starboard side) ──
    {
      const zc = 0.74, stepW = 0.74;
      const topDeck = deckTop(-3.35);
      for (let i = 0; i < 5; i++) {
        const sx = -3.38 - i * 0.23;
        const sy = topDeck + 0.15 + i * 0.40;
        addBox(mb, sx, sy, zc, 0.32, 0.15, stepW, i % 2 ? P.woodLt : P.wood, { colors: { top: P.woodLt, front: P.woodDk } });
      }
      for (const dz of [-1, 1]) {
        const zz = zc + dz * (stepW / 2 + 0.04);
        cyl(mb, [-3.18, topDeck + 0.20, zz], [-4.55, topDeck + 2.12, zz], 0.075, 0.07, 5, P.white, { palette: [P.white, P.whiteLt, P.whiteSh] });
        whiteScroll(mb, -3.12, topDeck + 0.62, zz, 0.16, 91 + dz);
        cyl(mb, [-3.12, topDeck + 0.10, zz], [-3.12, topDeck + 0.62, zz], 0.06, 0.055, 5, P.white, { palette: [P.white, P.whiteSh] });
      }
    }

    // white rail around the roof deck (stern side + starboard aft corner)
    for (const side of [1, -1]) {
      for (let k = 0; k < 3; k++) {
        const x = -4.45 - k * 0.95;
        cyl(mb, [x, topY + 0.10, side * (CAB.z + 0.06)], [x, topY + 0.54, side * (CAB.z + 0.06)], 0.042, 0.035, 5, P.white, { palette: [P.white, P.whiteSh, P.whiteLt], capB: true, capA: false });
      }
      cyl(mb, [-4.45, topY + 0.54, side * (CAB.z + 0.06)], [-6.35, topY + 0.54, side * (CAB.z + 0.06)], 0.052, 0.052, 5, P.white, { palette: [P.white, P.whiteLt] });
    }

    // ── mandarin tree growing in a planter on the roof ──
    {
      const tx = -5.55, tz = 0, ry = topY + 0.12;
      cyl(mb, [tx, ry, tz], [tx, ry + 0.30, tz], 0.54, 0.46, 9, P.woodMid, { palette: [P.wood, P.woodLt, P.woodDk] });
      cyl(mb, [tx, ry + 0.22, tz], [tx, ry + 0.34, tz], 0.52, 0.50, 9, P.white, { palette: [P.white, P.whiteSh], capA: false, capB: false });
      addDisc(mb, [tx, ry + 0.30, tz], [0, 1, 0], 0.44, 9, P.woodDeep);
      cyl(mb, [tx, ry + 0.28, tz], [tx + 0.03, ry + 1.02, tz - 0.02], 0.17, 0.12, 6, P.woodDk, { palette: [P.woodDk, P.woodDeep, P.woodMid] });
      // limbs
      cyl(mb, [tx + 0.02, ry + 0.72, tz], [tx - 0.42, ry + 1.05, tz + 0.22], 0.075, 0.045, 5, P.woodDk);
      cyl(mb, [tx + 0.02, ry + 0.78, tz], [tx + 0.42, ry + 1.08, tz - 0.20], 0.07, 0.042, 5, P.woodDk);

      // lush leafy crown (several low-poly green blobs)
      const leaf = (dx, dy, dz, rx, ry2, rz, seed, colA, colB) => {
        addBlob(mb, tx + dx, ry + 1.20 + dy, tz + dz, rx, ry2, rz, 0, seed, 0.14, (n) => (n[1] > 0.18 ? colB : colA), 0.03);
      };
      leaf(0.0, 0.36, 0.0, 0.98, 0.86, 0.96, 301, P.greenC, P.greenB);
      leaf(-0.72, 0.14, 0.22, 0.66, 0.58, 0.62, 302, P.greenA, P.greenD);
      leaf(0.72, 0.10, 0.16, 0.68, 0.60, 0.64, 303, P.greenC, P.greenB);
      leaf(0.12, 0.12, 0.68, 0.64, 0.56, 0.60, 304, P.greenA, P.greenB);
      leaf(-0.12, 0.18, -0.68, 0.66, 0.58, 0.60, 305, P.greenDark, P.greenA);
      leaf(-0.50, 0.58, -0.30, 0.60, 0.54, 0.56, 306, P.greenA, P.greenB);
      leaf(0.46, 0.60, 0.30, 0.58, 0.52, 0.54, 307, P.greenC, P.greenD);
      // bright leaf highlights
      leaf(-0.42, 0.30, 0.56, 0.40, 0.32, 0.34, 308, P.greenB, P.greenD);
      leaf(0.38, 0.72, -0.10, 0.34, 0.30, 0.32, 309, P.greenB, P.greenD);
      // mandarin oranges peeking out
      const fruits = [[-0.66, 0.36, 0.66, 0.145], [0.64, 0.34, 0.58, 0.14], [0.80, 0.26, -0.24, 0.13], [-0.38, 0.90, 0.36, 0.13], [0.18, 0.40, 0.88, 0.14], [-0.82, 0.24, -0.14, 0.12]];
      fruits.forEach((f, i) => addBlob(mb, tx + f[0], ry + 1.20 + f[1], tz + f[2], f[3], f[3], f[3], 0, 330 + i, 0.04, (n) => (n[1] > 0.15 ? P.fruitLt : P.fruit), 0.08));
    }
  }

  /* ── Deck furniture: hatches, barrels, crates, coiled ropes ───────── */

  function addBarrel(mb, x, z, r, hgt) {
    const base = deckTop(x), pal = [P.wood, P.woodLt, P.woodMid, P.woodDk];
    cyl(mb, [x, base, z], [x, base + hgt * 0.5, z], r * 0.86, r, 8, pal[0], { palette: pal, capA: false, capB: false });
    cyl(mb, [x, base + hgt * 0.5, z], [x, base + hgt, z], r, r * 0.86, 8, pal[1], { palette: pal, capA: false, capB: true, capColB: P.woodDk });
    for (const t of [0.22, 0.5, 0.78]) {
      const rr = r * (0.88 + 0.14 * Math.sin(t * PI)) + 0.022;
      cyl(mb, [x, base + hgt * t - 0.035, z], [x, base + hgt * t + 0.035, z], rr, rr, 8, P.dark, { capA: false, capB: false });
    }
  }
  function addCrate(mb, x, z, sx, sy, sz, ry, col) {
    const base = deckTop(x), y = base + sy / 2;
    addBox(mb, x, y, z, sx, sy, sz, col, { ry, colors: { top: vary(col, 0.05), bottom: vary(col, -0.04) } });
    addBox(mb, x, y, z, sx + 0.025, sy * 0.14, sz + 0.025, P.woodDk, { ry });
    addBox(mb, x, y, z, sx * 0.15 + 0.02, sy + 0.025, sz + 0.025, P.woodDk, { ry });
  }

  function buildDeckFurniture(mb) {
    // main cargo hatch with wooden grating
    {
      const hx = 2.0, hz = -0.15, hy = deckTop(hx);
      addBox(mb, hx, hy + 0.09, hz, 1.72, 0.17, 1.46, P.woodDk, { colors: { top: P.wood } });
      addBox(mb, hx, hy + 0.18, hz, 1.46, 0.04, 1.20, C('#26343a'));
      for (let k = 0; k < 6; k++) addBox(mb, hx - 0.58 + k * 0.232, hy + 0.205, hz, 0.08, 0.035, 1.20, k % 2 ? P.wood : P.woodLt);
      for (const dz of [-0.36, 0, 0.36]) addBox(mb, hx, hy + 0.22, hz + dz, 1.46, 0.035, 0.065, P.woodLt);
      // inside glow (warm cargo hold / tiny cloud gem)
      addBlob(mb, hx - 0.15, hy + 0.19, hz + 0.10, 0.12, 0.035, 0.12, 0, 401, 0.1, () => P.glassHot, 0.9);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        addBox(mb, hx + sx * 0.83, hy + 0.13, hz + sz * 0.70, 0.13, 0.25, 0.13, P.woodDk, { colors: { top: P.white } });
      }
    }
    // small forward grating
    {
      const hx = 4.5, hy = deckTop(hx);
      addBox(mb, hx, hy + 0.045, 0.1, 0.9, 0.085, 0.82, P.woodDk, { colors: { top: P.wood } });
      for (let k = 0; k < 4; k++) addBox(mb, hx - 0.28 + k * 0.19, hy + 0.095, 0.1, 0.07, 0.035, 0.72, P.woodDeep);
    }
    // barrels & crates along the waist
    addBarrel(mb, -2.85, 1.28, 0.29, 0.70);
    addBarrel(mb, -2.22, 1.34, 0.25, 0.60);
    addBarrel(mb, 3.42, -1.28, 0.28, 0.66);
    addBarrel(mb, 3.86, 1.10, 0.25, 0.58);
    addCrate(mb, 3.05, 1.22, 0.58, 0.55, 0.56, 0.2, C('#c6935c'));
    addCrate(mb, 2.96, 1.20, 0.38, 0.35, 0.40, -0.3, C('#d2a065'));
    addCrate(mb, -1.10, -1.26, 0.6, 0.5, 0.54, 0.12, C('#bd8a55'));
    addBarrel(mb, -2.5, 0.42, 0.25, 0.55);
    // coiled ropes
    for (const [rx, rz, rr] of [[-3.65, 1.24, 0.28], [1.20, 1.32, 0.24], [-0.55, -1.30, 0.25]]) {
      const ry = deckTop(rx) + 0.09;
      addTorus(mb, [rx, ry, rz], [0, 1, 0], rr, 0.065, 8, 4, P.woodLt, { colB: P.woodMid });
      addTorus(mb, [rx, ry + 0.075, rz], [0, 1, 0], rr * 0.78, 0.055, 8, 4, P.sailSh, { colB: P.sailSeam });
    }
    // mooring posts / white bollards
    for (const [bx, bz] of [[4.05, 1.38], [-3.55, -1.32]]) {
      const by = deckTop(bx);
      cyl(mb, [bx, by, bz], [bx, by + 0.38, bz], 0.12, 0.10, 6, P.woodDk);
      cyl(mb, [bx, by + 0.34, bz], [bx, by + 0.42, bz], 0.16, 0.15, 6, P.white, { palette: [P.white, P.whiteLt] });
    }
  }

  /* ── Built-in little cloud-screw pods (kept unobtrusive under the stern) ── */

  const PODS = [
    { z: 2.38, x: -7.15, y: -0.50, propX: -7.98, sign: 1 },
    { z: -2.38, x: -7.15, y: -0.50, propX: -7.98, sign: -1 }
  ];

  function buildPods(mb) {
    for (const pod of PODS) {
      const { x, y, z } = pod, outer = pod.sign;
      // cream painted pod body with brass hoops & a rounded nose cone
      cyl(mb, [x - 0.72, y, z], [x + 0.74, y, z], 0.30, 0.36, 8, P.white, { palette: [P.white, P.whiteSh, P.whiteLt, P.woodLt, P.white] });
      cyl(mb, [x + 0.72, y, z], [x + 1.16, y, z], 0.36, 0.20, 8, P.woodLt, { palette: [P.woodLt, P.wood, P.woodMid] });
      cyl(mb, [x + 1.14, y, z], [x + 1.42, y, z], 0.20, 0.04, 8, P.brassLt);
      for (const dx of [-0.48, 0.0, 0.46]) {
        cyl(mb, [x + dx - 0.065, y, z], [x + dx + 0.065, y, z], 0.375, 0.375, 8, P.brass, { palette: [P.brass, P.brassLt, P.brassDk], capA: false, capB: false });
      }
      // small white side glow slit
      for (const dx of [-0.24, 0.2]) addBox(mb, x + dx, y + 0.06, z + outer * 0.33, 0.18, 0.12, 0.045, P.brassDk);
      // prop shroud ring
      addTorus(mb, [pod.propX + 0.14, y, z], [1, 0, 0], 0.54, 0.07, 12, 5, P.brass, { colB: P.brassDk });
      for (let k = 0; k < 3; k++) {
        const a = k * TAU / 3 + 0.4;
        cyl(mb, [pod.propX + 0.15, y + Math.cos(a) * 0.30, z + Math.sin(a) * 0.30], [pod.propX + 0.14, y + Math.cos(a) * 0.52, z + Math.sin(a) * 0.52], 0.038, 0.032, 4, P.white, { capA: false, capB: false });
      }
      // struts to hull
      const hx = x + 0.1, h = hullAt(hx), hz = outer * (hullSideZ(hx, 0.80) + 0.04);
      cyl(mb, [x + 0.08, y + 0.26, hz], [x + 0.08, y + 0.24, z], 0.095, 0.075, 5, P.white, { palette: [P.white, P.whiteSh, P.woodDk] });
      cyl(mb, [x + 0.55, y - 0.20, outer * (hullSideZ(x + 0.55, 0.88) + 0.04)], [x + 0.48, y - 0.22, z], 0.075, 0.06, 5, P.woodDk);
      addBox(mb, x + 0.08, y + 0.26, outer * ((Math.abs(hz) + Math.abs(z)) / 2), 0.34, 0.09, 0.18, P.white, { colors: { top: P.whiteLt } });
    }
  }

  /* ── Sheep / ram figurehead (the star of the bow) ─────────────────── */

  function tubeChain(mb, pts, r0, r1, sides, col, palette) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i], b = pts[i + 1];
      const t0 = i / (pts.length - 1), t1 = (i + 1) / (pts.length - 1);
      cyl(mb, a, b, lerp(r0, r1, t0), lerp(r0, r1, t1), sides, col, { palette: palette, capA: false, capB: i === pts.length - 2 });
    }
  }

  function buildSheepFigurehead(mb) {
    // Enlarge the ram figurehead about its neck base so it reads boldly from every angle.
    const fmb = new MeshBuilder();
    buildSheepFigureheadRaw(fmb);
    const mount = M.mulAll(M.t(9.10, 5.10, 0), M.s(1.16, 1.16, 1.16), M.t(-9.10, -5.10, 0));
    mb.addBuilder(fmb, mount, null, 1);
  }

  function buildSheepFigureheadRaw(mb) {
    const sp = [P.sheep, P.sheepHi, P.sheepSh, P.sheep];
    const spShade = [P.sheep, P.sheepSh, P.sheepDk, P.sheep];

    // curved white neck rising from the bow
    const neck = [
      [7.72, 3.18, 0, 0.54],
      [8.12, 3.78, 0, 0.48],
      [8.62, 4.38, 0, 0.44],
      [9.15, 4.95, 0, 0.41],
      [9.56, 5.42, 0, 0.39]
    ];
    for (let i = 0; i < neck.length - 1; i++) {
      const a = neck[i], b = neck[i + 1];
      cyl(mb, [a[0], a[1], 0], [b[0], b[1], 0], a[3], b[3], 8, P.sheep, { palette: i % 2 ? sp : spShade });
    }
    // neck collar rings (subtle cream bands)
    for (const t of [0.22, 0.52, 0.82]) {
      const i = Math.min(neck.length - 2, Math.floor(t * (neck.length - 1)));
      const lt = t * (neck.length - 1) - i;
      const p = V.lerp([neck[i][0], neck[i][1], 0], [neck[i + 1][0], neck[i + 1][1], 0], lt);
      const r = lerp(neck[i][3], neck[i + 1][3], lt) + 0.018;
      const dir = V.norm(V.sub([neck[i + 1][0], neck[i + 1][1], 0], [neck[i][0], neck[i][1], 0]));
      cyl(mb, V.addScaled(p, dir, -0.045), V.addScaled(p, dir, 0.045), r, r, 8, P.whiteSh, { capA: false, capB: false });
    }

    // big friendly head
    const hx = 10.32, hy = 5.86, hz = 0;
    addBlob(mb, hx, hy, hz, 0.98, 0.82, 0.84, 1, 501, 0.035, (n) => (n[1] < -0.20 ? P.sheepSh : (n[1] > 0.35 ? P.sheepHi : P.sheep)), 0.03);
    // muzzle / snout pushed forward
    addBlob(mb, 11.10, 5.54, 0, 0.50, 0.41, 0.52, 1, 502, 0.03, (n) => (n[1] < -0.15 ? P.sheepSh : (n[1] > 0.28 ? P.whiteLt : P.sheepHi)), 0.03);
    // fluffy wool tuft on top / forehead
    addBlob(mb, 10.06, 6.46, 0, 0.42, 0.27, 0.42, 0, 503, 0.12, (n) => (n[1] > 0.15 ? P.sheepHi : P.sheep), 0.02);
    addBlob(mb, 10.52, 6.35, 0.20, 0.26, 0.20, 0.22, 0, 504, 0.10, () => P.sheepHi, 0.02);
    addBlob(mb, 10.52, 6.35, -0.20, 0.26, 0.20, 0.22, 0, 505, 0.10, () => P.sheepHi, 0.02);

    // eyes (big friendly dark pupils with white sclera)
    for (const s of [1, -1]) {
      addBlob(mb, 10.985, 5.985, s * 0.495, 0.105, 0.19, 0.09, 0, 510 + s, 0.03, () => P.sheepHi, 0.04);
      addBlob(mb, 11.055, 5.985, s * 0.52, 0.066, 0.125, 0.062, 0, 512 + s, 0.02, () => P.face, 0.02);
      addBlob(mb, 11.10, 6.035, s * 0.535, 0.025, 0.034, 0.026, 0, 514 + s, 0.01, () => P.whiteLt, 0.1);
    }
    // nostrils & smile on the muzzle
    for (const s of [1, -1]) addBlob(mb, 11.56, 5.545, s * 0.15, 0.05, 0.06, 0.044, 0, 520 + s, 0.02, () => C('#594333'), 0.0);
    {
      const smile = [[11.47, 5.375, -0.245], [11.57, 5.30, -0.125], [11.605, 5.285, 0], [11.57, 5.30, 0.125], [11.47, 5.375, 0.245]];
      for (let i = 0; i < smile.length - 1; i++) addRope(mb, smile[i], smile[i + 1], 0.04, C('#56402f'));
    }

    // big curled ram horns (brown spiral tubes flaring out from the sides of the head)
    for (const s of [1, -1]) {
      const hornPts = [];
      const cx = 9.66, cy = 5.93;
      const turns = 5.35, n = 9;
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const th = 0.48 + t * turns;
        const rad = lerp(0.68, 0.14, t);
        const px = cx + Math.cos(th) * rad;
        const py = cy + Math.sin(th) * rad * 0.98;
        const pz = s * (0.62 + 0.56 * Math.sin(Math.min(1, t * 1.15) * PI * 0.82) + 0.08 * t);
        hornPts.push([px, py, pz, lerp(0.285, 0.10, t)]);
      }
      for (let i = 0; i < n; i++) {
        const a = hornPts[i], b = hornPts[i + 1];
        cyl(mb, [a[0], a[1], a[2]], [b[0], b[1], b[2]], a[3], b[3], 7, P.horn, {
          palette: (i % 2) ? [P.horn, P.hornLt, P.hornDk, P.horn] : [P.hornDk, P.horn, P.hornDeep, P.hornLt],
          capA: false, capB: i === n - 1
        });
      }
      // spiral ridge ring / tip blob
      const tip = hornPts[n];
      addBlob(mb, tip[0], tip[1], tip[2], 0.12, 0.12, 0.12, 0, 530 + s, 0.03, () => P.hornDk, 0.03);
    }

    // white woolly chest/collar where neck meets bow rail
    addBlob(mb, 8.15, 3.78, 0, 0.55, 0.32, 0.58, 0, 540, 0.08, (n) => (n[1] > 0.15 ? P.sheepHi : P.sheepSh), 0.02);
    addBlob(mb, 7.72, 3.25, 0.28, 0.34, 0.26, 0.30, 0, 541, 0.10, () => P.sheep, 0.02);
    addBlob(mb, 7.72, 3.25, -0.28, 0.34, 0.26, 0.30, 0, 542, 0.10, () => P.sheep, 0.02);
  }

  /* ── Masts, crow's nest, yards & rigging ─────────────────────────── */

  const MASTS = {
    main: { x: 0.35, topY: 15.62, nestY: 13.30, yardY: 12.42, brace: -0.22, baseR: 0.34, topR: 0.085, nestR: 0.96 },
    mizzen: { x: -6.85, topY: 11.85, nestY: 11.10, baseR: 0.20, topR: 0.062, nestR: 0.46 }
  };

  function buildMainMast(mb) {
    const m = MASTS.main, x = m.x;
    const baseY = deckTop(x) - 0.08;
    // deck partner
    cyl(mb, [x, baseY - 0.05, 0], [x, baseY + 0.36, 0], 0.56, 0.45, 8, P.woodDk, { capColB: P.wood });
    addTorus(mb, [x, baseY + 0.40, 0], [0, 1, 0], 0.45, 0.075, 8, 4, P.white, { colB: P.whiteSh });
    // thick wooden lower mast
    cyl(mb, [x, baseY, 0], [x, 9.25, 0], 0.35, 0.28, 8, P.wood, { palette: [P.wood, P.woodLt, P.woodMid, P.woodDk], capA: false, capB: false });
    cyl(mb, [x, 9.1, 0], [x, m.nestY + 0.2, 0], 0.27, 0.215, 8, P.woodLt, { palette: [P.woodLt, P.wood, P.woodMid], capA: false, capB: false });
    // rope / iron / cream bands along the mast
    for (const y of [3.0, 4.6, 6.4, 8.3, 10.2, 11.9, 13.0]) {
      const r = y < 9.1 ? lerp(0.35, 0.28, (y - baseY) / (9.25 - baseY)) : lerp(0.27, 0.215, (y - 9.1) / (m.nestY - 9.1));
      const col = (y === 6.4 || y === 10.2) ? P.white : P.woodDk;
      cyl(mb, [x, y - 0.085, 0], [x, y + 0.085, 0], r + 0.035, r + 0.035, 8, col, { capA: false, capB: false, palette: col === P.white ? [P.white, P.whiteSh, P.whiteLt] : [P.woodDk, P.woodDeep, P.woodDk] });
    }

    // crow's nest barrel at the main masthead
    const ny = m.nestY, nr = m.nestR;
    cyl(mb, [x, ny - 0.02, 0], [x, ny + 0.12, 0], nr - 0.18, nr - 0.08, 10, P.wood, { palette: [P.wood, P.woodLt, P.woodDk] });
    cyl(mb, [x, ny + 0.12, 0], [x, ny + 0.94, 0], nr - 0.08, nr, 10, P.wood, { palette: [P.woodLt, P.wood, C('#d8ab72'), P.woodMid, C('#c18e58'), P.woodLt] });
    // barrel hoops
    for (const yy of [ny + 0.18, ny + 0.50, ny + 0.86]) {
      const rr = yy < ny + 0.5 ? lerp(nr - 0.08, nr - 0.02, (yy - ny - 0.12) / 0.38) : nr - 0.005;
      addTorus(mb, [x, yy, 0], [0, 1, 0], rr + 0.025, 0.07, 10, 5, yy === ny + 0.50 ? P.woodDeep : P.darkDk, { colB: yy === ny + 0.5 ? P.woodDk : P.dark });
    }
    addTorus(mb, [x, ny + 0.96, 0], [0, 1, 0], nr + 0.015, 0.09, 10, 5, P.white, { colB: P.whiteSh });
    addDisc(mb, [x, ny + 0.88, 0], [0, 1, 0], nr - 0.11, 10, P.woodDeep);
    // trestle knees under the nest
    for (let k = 0; k < 4; k++) {
      const a = k * PI / 2 + 0.78, px = Math.cos(a) * (nr - 0.30), pz = Math.sin(a) * (nr - 0.30);
      cyl(mb, [x + px * 0.45, ny - 0.95, pz * 0.45], [x + px, ny + 0.05, pz], 0.065, 0.05, 4, P.white, { palette: [P.white, P.whiteSh] });
    }

    // masthead cap, finial & flag pole
    addBox(mb, x, ny + 1.02, 0, 0.34, 0.16, 0.34, P.woodDk);
    cyl(mb, [x, ny + 0.95, 0], [x, m.topY, 0], 0.13, 0.085, 7, P.woodLt, { palette: [P.woodLt, P.wood, P.woodMid] });
    addBlob(mb, x, m.topY + 0.08, 0, 0.13, 0.13, 0.13, 0, 601, 0.02, () => P.brassLt, 0.08);
    cyl(mb, [x, m.topY + 0.10, 0], [x, m.topY + 0.78, 0], 0.052, 0.032, 5, P.woodDk, { capA: false, capB: false });
    addBlob(mb, x, m.topY + 0.82, 0, 0.075, 0.075, 0.075, 0, 603, 0.02, () => P.brassLt, 0.1);
  }

  function buildMizzenMast(mb) {
    const m = MASTS.mizzen, x = m.x;
    const baseY = CAB.roofY + 0.06;
    cyl(mb, [x, baseY, 0], [x, baseY + 0.34, 0], 0.30, 0.25, 7, P.woodDk, { capColB: P.wood });
    addTorus(mb, [x, baseY + 0.36, 0], [0, 1, 0], 0.26, 0.06, 7, 4, P.white, { colB: P.whiteSh });
    cyl(mb, [x, baseY, 0], [x, m.nestY - 0.2, 0], 0.20, 0.145, 7, P.wood, { palette: [P.wood, P.woodLt, P.woodMid] });
    cyl(mb, [x, m.nestY - 0.25, 0], [x, m.topY, 0], 0.14, 0.07, 7, P.woodLt, { palette: [P.woodLt, P.wood, P.woodMid] });
    for (const y of [6.1, 8.0, 9.7, 10.8]) {
      const r = y < 10.9 ? 0.19 : 0.115;
      cyl(mb, [x, y - 0.06, 0], [x, y + 0.06, 0], r + 0.03, r + 0.03, 7, y === 8.0 ? P.white : P.woodDk, { capA: false, capB: false });
    }
    // small crow's nest / lookout ring
    const ny = m.nestY;
    cyl(mb, [x, ny - 0.06, 0], [x, ny + 0.05, 0], 0.36, 0.40, 8, P.wood, { palette: [P.wood, P.woodLt, P.woodDk] });
    cyl(mb, [x, ny + 0.05, 0], [x, ny + 0.36, 0], 0.40, 0.45, 8, P.woodLt, { palette: [P.woodLt, P.wood, P.woodMid], capA: false, capB: false });
    addTorus(mb, [x, ny + 0.37, 0], [0, 1, 0], 0.45, 0.06, 8, 4, P.white, { colB: P.whiteSh });
    addDisc(mb, [x, ny + 0.30, 0], [0, 1, 0], 0.34, 8, P.woodDeep);
    // pole, finial & little flagstaff
    addBlob(mb, x, m.topY + 0.07, 0, 0.095, 0.095, 0.095, 0, 611, 0.02, () => P.brassLt, 0.08);
    cyl(mb, [x, m.topY, 0], [x, m.topY + 0.66, 0], 0.046, 0.03, 5, P.woodDk, { capA: false, capB: false });
    addBlob(mb, x, m.topY + 0.70, 0, 0.065, 0.065, 0.065, 0, 613, 0.02, () => P.brassLt, 0.1);
  }

  function buildRigging(mb) {
    const mm = MASTS.main, mz = MASTS.mizzen;
    // ── main shrouds + rope-ladder ratlines ──
    const shroudDx = [-1.65, -0.85, -0.05, 0.75, 1.45];
    for (const side of [1, -1]) {
      const tops = [], feet = [];
      for (let i = 0; i < shroudDx.length; i++) {
        const dx = shroudDx[i];
        const top = [mm.x + dx * 0.38, mm.nestY - 0.55, side * (0.26 + i * 0.05)];
        const fx = clamp(mm.x + dx * 1.32, -3.8, 4.6);
        const fh = hullAt(fx);
        const foot = [fx, fh.dy + 0.10, side * (fh.b * 0.875)];
        addRope(mb, foot, top, 0.030, P.woodDeep);
        addBlob(mb, foot[0], foot[1] + 0.12, foot[2], 0.085, 0.085, 0.085, 0, 620 + i, 0.02, () => P.woodDk, 0.03);
        tops.push(top); feet.push(foot);
      }
      const levels = 9;
      for (let l = 1; l <= levels; l++) {
        const t = 0.10 + (l / levels) * 0.80;
        for (let i = 0; i < tops.length - 1; i++) {
          addRope(mb, V.lerp(feet[i], tops[i], t), V.lerp(feet[i + 1], tops[i + 1], t), 0.019, P.woodDeep);
        }
      }
    }

    // ── mizzen shrouds & ratlines ──
    for (const side of [1, -1]) {
      const tops = [], feet = [];
      for (let i = 0; i < 3; i++) {
        const dx = [-0.62, 0.0, 0.62][i];
        const top = [mz.x + dx * 0.25, mz.nestY - 0.35, side * 0.22];
        const foot = [mz.x + dx + 0.25, CAB.roofY + 0.25, side * (CAB.z + 0.06)];
        addRope(mb, foot, top, 0.024, P.woodDeep);
        tops.push(top); feet.push(foot);
      }
      for (let l = 1; l <= 4; l++) {
        const t = 0.15 + (l / 4) * 0.72;
        for (let i = 0; i < 2; i++) addRope(mb, V.lerp(feet[i], tops[i], t), V.lerp(feet[i + 1], tops[i + 1], t), 0.016, P.woodDeep);
      }
    }

    // ── stays: main masthead ↔ bow/neck & aft to mizzen/stern ──
    const stays = [
      [[mm.x, mm.topY - 0.10, 0], [8.25, 3.42, 0.55]],
      [[mm.x, mm.topY - 0.10, 0], [8.25, 3.42, -0.55]],
      [[mm.x, mm.nestY - 0.30, 0], [7.35, 3.10, 0.90]],
      [[mm.x, mm.nestY - 0.30, 0], [7.35, 3.10, -0.90]],
      [[mm.x, mm.nestY - 0.45, 0], [3.95, 2.42, 0.18]],
      [[mm.x, mm.nestY - 0.45, 0], [3.95, 2.42, -0.18]],
      [[mm.x, mm.topY - 0.15, 0], [mz.x, mz.topY - 0.10, 0]],
      [[mm.x, mm.nestY - 0.15, 0], [mz.x, mz.nestY + 0.10, 0]],
      [[mm.x, mm.topY - 0.20, 0], [-7.25, 4.78, 1.35]],
      [[mm.x, mm.topY - 0.20, 0], [-7.25, 4.78, -1.35]],
      [[mm.x, 10.9, 0], [-7.25, 4.78, 1.30]],
      [[mm.x, 10.9, 0], [-7.25, 4.78, -1.30]],
      [[mz.x, mz.topY - 0.15, 0], [-8.0, 4.78, 1.15]],
      [[mz.x, mz.topY - 0.15, 0], [-8.0, 4.78, -1.15]],
      [[mz.x, 9.4, 0], [-7.9, 4.70, 0.95]],
      [[mm.x, mm.nestY - 0.55, 0], [mz.x, 8.9, 0.3]]
    ];
    for (const [a, b] of stays) addRope(mb, a, b, 0.030, P.woodDeep);

    // braces for the main yard (aft to the mizzen/stern)
    const by = mm.yardY;
    const br = mm.brace, a1 = [Math.sin(br), 0, Math.cos(br)], nm = [Math.cos(br), 0, -Math.sin(br)];
    const Cc = [mm.x + nm[0] * 0.16, by, nm[2] * 0.16];
    const half = 3.72;
    for (const sgn of [1, -1]) {
      const tip = V.addScaled(Cc, a1, sgn * (half - 0.25));
      addRope(mb, V.add(tip, [0, 0.04, 0]), [mz.x, 10.3, sgn * 0.75], 0.022, P.woodDeep);
    }
  }

  /* ── Main yard, crow's-nest mast & pods assembly ─────────────────── */

  function buildMastsAndYards(mb) {
    buildMainMast(mb);
    buildMizzenMast(mb);
    const mm = MASTS.main, mz = MASTS.mizzen, br = mm.brace;
    const a1 = [Math.sin(br), 0, Math.cos(br)], nm = [Math.cos(br), 0, -Math.sin(br)];
    const Cc = [mm.x + nm[0] * 0.16, mm.yardY, nm[2] * 0.16];
    const half = 5.05;
    const pA = V.addScaled(Cc, a1, half), pB = V.addScaled(Cc, a1, -half);
    // main yard (slightly thicker in the middle, knobby wooden ends)
    cyl(mb, Cc, pA, 0.125, 0.060, 7, P.wood, { palette: [P.wood, P.woodLt, P.woodMid] });
    cyl(mb, Cc, pB, 0.125, 0.060, 7, P.wood, { palette: [P.wood, P.woodLt, P.woodMid] });
    addBlob(mb, pA[0], pA[1], pA[2], 0.095, 0.095, 0.095, 0, 641, 0.03, () => P.woodDk, 0.03);
    addBlob(mb, pB[0], pB[1], pB[2], 0.095, 0.095, 0.095, 0, 642, 0.03, () => P.woodDk, 0.03);
    // rope lashings & white banding on the yard
    for (const t of [-0.56, -0.34, 0.34, 0.56]) {
      const p = V.addScaled(Cc, a1, half * t * 1.02);
      cyl(mb, V.addScaled(p, a1, -0.055), V.addScaled(p, a1, 0.055), 0.135, 0.135, 7, t === -0.34 || t === 0.34 ? P.white : P.woodDk, { capA: false, capB: false });
    }
    // dark rope robands spaced along the yard (the sail head is looped between them)
    for (const off of [-4.55, -3.55, -2.45, -1.30, -0.64, 0.64, 1.30, 2.45, 3.55, 4.55]) {
      const p = V.addScaled(Cc, a1, off);
      cyl(mb, V.addScaled(p, a1, -0.040), V.addScaled(p, a1, 0.040), 0.146, 0.146, 7, P.woodDeep, { capA: false, capB: false });
    }
    for (const sgn of [-1, 1]) {
      const t = sgn * 0.052;
      const p = V.addScaled(Cc, a1, half * t);
      addBox(mb, p[0] - nm[0] * 0.05, p[1], p[2] - nm[2] * 0.05, 0.36, 0.24, 0.24, P.woodDk, { ry: -br });
    }
    // lifts
    for (const endP of [pA, pB]) {
      addRope(mb, V.addScaled(endP, a1, 0), [mm.x, mm.yardY + 0.65, 0], 0.025, P.woodDeep);
      addRope(mb, V.add(endP, [0, -0.04, 0]), [mm.x, mm.yardY - 0.04, 0], 0.021, P.woodDeep); // footrope
    }
    // furled-ish rope swags under the yard ends
    for (const sgn of [1, -1]) {
      const e0 = V.addScaled(Cc, a1, sgn * 0.75), e1 = V.addScaled(Cc, a1, sgn * (half - 0.1));
      addRope(mb, V.add(e0, [nm[0] * 0.08, -0.24, nm[2] * 0.08]), V.add(e1, [nm[0] * 0.08, -0.20, nm[2] * 0.08]), 0.022, P.woodDeep);
    }

    // ── mizzen gaff & boom spars for the striped sail ──
    const zOff = 0.30;
    const A = [mz.x - 0.12, 9.26, zOff], B = [-9.44, 11.12, zOff];
    const D = [mz.x - 0.12, 7.50, zOff], Cc2 = [-9.18, 8.08, zOff];
    cyl(mb, A, B, 0.095, 0.055, 6, P.wood, { palette: [P.wood, P.woodLt, P.woodMid] });
    cyl(mb, D, Cc2, 0.085, 0.050, 6, P.wood, { palette: [P.wood, P.woodLt, P.woodMid] });
    addBlob(mb, B[0], B[1], B[2], 0.085, 0.085, 0.085, 0, 651, 0.02, () => P.woodDk, 0.03);
    addBlob(mb, Cc2[0], Cc2[1], Cc2[2], 0.08, 0.08, 0.08, 0, 652, 0.02, () => P.woodDk, 0.03);
    addTorus(mb, [mz.x, 9.25, 0.05], [0, 1, 0], 0.24, 0.055, 8, 4, P.woodDk);
    addTorus(mb, [mz.x, 7.95, 0.05], [0, 1, 0], 0.23, 0.05, 8, 4, P.white, { colB: P.whiteSh });
    addRope(mb, B, [mz.x, mz.topY - 0.1, 0], 0.025, P.woodDeep);
    addRope(mb, V.lerp(A, B, 0.5), [mz.x, mz.nestY - 0.15, 0], 0.022, P.woodDeep);
    addRope(mb, B, [-7.82, 4.75, 0.95], 0.021, P.woodDeep);
    addRope(mb, Cc2, [-7.95, 4.78, 1.22], 0.022, P.woodDeep);
    addRope(mb, Cc2, [-7.95, 4.78, -1.05], 0.022, P.woodDeep);
    // short flagstaff at the gaff peak (the little Straw-Hat Jolly Roger flies here)
    cyl(mb, B, [B[0], B[1] + 0.84, B[2]], 0.042, 0.028, 5, P.woodDk, { capA: false, capB: false });
    addBlob(mb, B[0], B[1] + 0.88, B[2], 0.062, 0.062, 0.062, 0, 653, 0.02, () => P.brassLt, 0.1);
  }

  /* ── Full hull model assembly ────────────────────────────────────── */

  function buildMerryHullModel() {
    const mb = new MeshBuilder();
    buildHullShell(mb);
    buildGuns(mb);
    buildSternDoor(mb);
    buildCabinAndTree(mb);
    buildDeckFurniture(mb);
    buildSheepFigurehead(mb);
    buildRigging(mb);
    buildMastsAndYards(mb);
    buildPods(mb);
    return mb;
  }

  /* ── Sails: big tan scalloped main sail with the Straw-Hat Jolly Roger
        printed on it + red/cream striped mizzen sail ─────────────────── */

  const SAIL_DEFS = [
    { id: 'merry-main', mast: 'main', kind: 'square', yardY: 12.42, height: 5.05, width: 9.6, bulge: 1.28, cols: 96, rows: 48, ragged: 0.045, scallop: true, headSwag: 0.12, headLoops: 8, pattern: 'tan', phase: 0.25, liftY: 13.05, order: 0 },
    { id: 'merry-striped', mast: 'mizzen', kind: 'striped', bulge: 0.80, cols: 24, rows: 10, pattern: 'stripes', phase: 1.4, order: 1 }
  ];

  const SP = {
    // warm tan canvas (reads beige like the reference under the game's warm key light)
    c: C('#c6a878'), d: C('#a18156'), s: C('#b39364'), h: C('#d6bc8f'), r: C('#bfa171'), t: C('#93754c'),
    // Straw-Hat Jolly Roger printed on the main sail
    W: C('#fffaf0'), Wd: C('#ebe0c8'), K: C('#2b231e'), Y: C('#f6c247'), Yd: C('#db9d30'), Bd: C('#d5442c'),
    // striped mizzen sail: red + cream
    R: C('#d64832'), Rd: C('#b13727'), Rl: C('#e86246'),
    C: C('#f8ecd0'), Cd: C('#dcc9a4'), Cs: C('#c8b48c'), Cw: C('#fff6e4'), w: C('#fffaf0')
  };

  const EMBLEM_CODES = { W: 1, Wd: 1, K: 1, Y: 1, Yd: 1, Bd: 1 };

  function sailColor(code, i, j) {
    const base = SP[code] || SP.c;
    const k = 1 + (hash2(i * 7 + 5, j * 9 + 3, 53) - 0.5) * (EMBLEM_CODES[code] ? 0.018 : 0.05);
    return [base[0] * k, base[1] * k, base[2] * k];
  }

  function mainFoot(def, u) {
    const au = Math.abs(u);
    if (def.scallop) {
      // hanging lobes with lifted cusps (bat-wing / swag foot)
      const lobes = 0.84 + 0.16 * Math.pow(Math.abs(Math.sin(u * PI * 1.5)), 0.75);
      const edge = 1 - (def.ragged || 0) * Math.pow(au, 2.6) * (0.65 + 0.35 * Math.abs(Math.sin(u * 8.0 + 0.6)));
      return lobes * edge;
    }
    return 1 - (def.ragged || 0) * Math.pow(au, 2.5);
  }

  function segDist(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
    const t = clamp((wx * vx + wy * vy) / (vx * vx + vy * vy), 0, 1);
    return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
  }

  function boneHit(px, py, ax, ay, bx, by) {
    const vx = bx - ax, vy = by - ay, L = Math.hypot(vx, vy);
    const nx = -vy / L, ny = vx / L;
    if (segDist(px, py, ax, ay, bx, by) <= 0.15) return true;
    for (const [ex, ey] of [[ax, ay], [bx, by]]) {
      for (const s of [-1, 1]) {
        if (Math.hypot(px - (ex + nx * 0.19 * s), py - (ey + ny * 0.19 * s)) <= 0.22) return true;
      }
    }
    return false;
  }

  // Painted emblem in main-sail space (x along the yard, y world-units down from the head).
  // Returns a colour code or null when the cell is plain canvas.
  function mainEmblemCode(x, y) {
    const dx = x, dy = y - 2.30;

    // ── straw hat: yellow domed crown + red band + wide tilted brim ──
    {
      const hx = dx, hy = dy + 0.84;
      const th = 0.10, ct = Math.cos(th), st = Math.sin(th);
      const lx = hx * ct + hy * st, ly = -hx * st + hy * ct; // right brim tips up
      const cn = (lx / 0.86) ** 2 + ((ly + 0.54) / 0.74) ** 2;
      const brim = (lx / 1.72) ** 2 + (ly / 0.37) ** 2;
      const inCrown = cn <= 1 && ly <= 0.05;
      const inBrim = brim <= 1;
      if (inCrown && !inBrim) {
        if (ly > -0.68 && ly < -0.40) return 'Bd';
        return lx > 0.16 ? 'Yd' : 'Y';
      }
      if (inBrim) return (brim > 0.85 || ly > 0.13) ? 'Yd' : 'Y';
    }

    // ── skull: round cranium + squarish jaw ──
    const cran = (dx / 1.18) ** 2 + ((dy - 0.02) / 1.06) ** 2 <= 1;
    const jaw = (Math.abs(dx) / 0.86) ** 4 + (Math.abs(dy - 0.82) / 0.54) ** 4 <= 1;
    if (cran || jaw) {
      const eye = ((Math.abs(dx) - 0.50) / 0.325) ** 2 + (dy / 0.385) ** 2 <= 1;
      if (eye) return 'K';
      if (dy > 0.42 && dy < 0.74 && Math.abs(dx) < 0.16 * (1 - (dy - 0.42) / 0.42)) return 'K';
      if (Math.hypot(dx, dy - 0.46) <= 0.145) return 'K';
      if (jaw) {
        if (Math.abs(dy - 0.92) < 0.06 && Math.abs(dx) < 0.60) return 'K';
        if (dy > 0.92 && dy < 1.32 && (Math.abs(dx) < 0.055 || Math.abs(Math.abs(dx) - 0.35) < 0.055)) return 'K';
      }
      return (dx > 0.62 || dy > 1.16) ? 'Wd' : 'W';
    }

    // ── crossed bones behind the skull ──
    if (boneHit(dx, dy, -2.58, -1.28, 2.58, 1.28) || boneHit(dx, dy, 2.58, -1.28, -2.58, 1.28)) {
      return (dy > 0.95 || dx > 0.85) ? 'Wd' : 'W';
    }
    return null;
  }

  function mainSailCell(i, j, cols, rows, def) {
    const u = -1 + 2 * (i + 0.5) / cols;
    const v = (j + 0.5) / rows;
    const x = u * def.width * 0.5;
    const y = v * def.height * mainFoot(def, u);
    const emb = mainEmblemCode(x, y);
    if (emb) return emb;
    // cloth hems, vertical panel seams & gentle fold highlights
    if (j === 0 || i === 0 || i === cols - 1) return 'd';
    if (j === 1) return 's';
    if (j === rows - 1) return 't';
    const panel = Math.round(cols / 6);
    const pi = i % panel;
    if (pi === 0) return 'd';
    if (pi === 1) return 's';
    if (pi === panel - 1) return 'h';
    if (j > 2 && j < rows - 1 && (i + Math.floor(j * 0.4)) % 15 === 0 && hash2(i, j, 31) > 0.5) return 'h';
    return 'c';
  }

  function stripedSailCell(i, j, cols, rows) {
    // four bold red / cream vertical stripes with cel-shaded fold edges
    const perBand = Math.max(1, Math.round(cols / 4));
    const band = Math.min(3, Math.floor(i / perBand));
    const inBand = i - band * perBand;
    const red = band % 2 === 0;
    const edge = inBand === 0 || inBand === perBand - 1;
    if (j === 0) return red ? 'Rl' : 'Cw';
    if (j === rows - 1) return red ? 'Rd' : 'Cd';
    if (red) {
      if (edge) return 'Rd';
      if (inBand === 2 && j > 1 && j < rows - 2) return 'Rl';
      return 'R';
    }
    if (edge) return 'Cd';
    if (inBand === 2 && j > 1 && j < rows - 2) return 'Cw';
    return 'C';
  }

  function makeSquareGeo(def) {
    const mast = MASTS[def.mast], b = mast.brace;
    const a1 = [Math.sin(b), 0, Math.cos(b)], nm = [Math.cos(b), 0, -Math.sin(b)];
    const planeC = [mast.x + nm[0] * 0.16, 0, nm[2] * 0.16];
    const halfW = def.width / 2;
    const ragged = def.ragged || 0;
    return {
      a1, nm, planeC, halfW,
      open(u, v) {
        const foot = mainFoot(def, u);
        let y = def.yardY - v * def.height * foot;
        if (def.headSwag) {
          // sail head hangs in soft scalloped swags between the yard lashings
          const loops = def.headLoops || 8;
          const f = ((u + 1) * 0.5 * loops) % 1;
          const sag = Math.sin(PI * f);
          y -= def.headSwag * (1 - v) * sag * sag;
        }
        return [planeC[0] + a1[0] * u * halfW, y, planeC[2] + a1[2] * u * halfW];
      },
      furl(u, v) {
        const s = Math.sin(u * 8.2 + v * 5.0 + 0.8);
        const bundle = 0.13 + 0.28 * Math.abs(Math.sin(v * 3.0 + u * 2.2 + 0.4)) * (0.35 + 0.65 * v);
        return [
          planeC[0] + a1[0] * u * halfW * 0.975 + nm[0] * bundle,
          def.yardY - 0.07 - 0.40 * v - 0.035 * s,
          planeC[2] + a1[2] * u * halfW * 0.975 + nm[2] * bundle
        ];
      },
      surface(u, v) {
        const p = this.open(u, v);
        const base = Math.pow(Math.max(1 - u * u, 0), 0.72);
        const d = def.bulge * base * Math.sin(clamp(v, 0, 1) * 2.35);
        return [p[0] + nm[0] * d, p[1], p[2] + nm[2] * d];
      }
    };
  }

  function makeStripedGeo(def) {
    const m = MASTS.mizzen, zOff = 0.30;
    const A = [m.x - 0.12, 9.26, zOff], B = [-9.44, 11.12, zOff];
    const D = [m.x - 0.12, 7.50, zOff], Cc = [-9.18, 8.08, zOff];
    const nm = [0, 0, 1];
    return {
      a1: [1, 0, 0], nm, planeC: [0, 0, zOff], halfW: 2.0, A, B, Cc, D,
      open(u, v) {
        const s = (u + 1) * 0.5;
        const top = V.lerp(A, B, s), bot = V.lerp(D, Cc, s);
        // curved trailing edge: leech billows slightly more at the bottom
        return V.lerp(top, bot, v);
      },
      furl(u, v) {
        const s = (u + 1) * 0.5;
        const top = V.lerp(A, B, s), bot = V.lerp(D, Cc, s);
        const p = V.lerp(top, bot, 0.07 + 0.06 * Math.sin(u * 8.0 + 0.5));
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

  function buildMerrySailMesh(gl, def) {
    const geo = def.kind === 'striped' ? makeStripedGeo(def) : makeSquareGeo(def);
    const cols = def.cols, rows = def.rows;
    const isSquare = def.kind !== 'striped';
    const pattern = def.pattern === 'stripes' ? stripedSailCell : mainSailCell;
    const data = [];
    const du = 0.03, dv = 0.03;

    function cellNormal(uc, vc) {
      const u2 = clamp(uc, -0.975, 0.975), v2 = clamp(vc, 0.02, 0.985);
      const pU = V.sub(geo.surface(clamp(u2 + du, -0.99, 0.99), v2), geo.surface(clamp(u2 - du, -0.99, 0.99), v2));
      const pV = V.sub(geo.surface(u2, clamp(v2 + dv, 0.01, 0.995)), geo.surface(u2, clamp(v2 - dv, 0.01, 0.995)));
      let n = V.norm(V.cross(pU, pV));
      if (V.dot(n, geo.nm) < 0) n = [-n[0], -n[1], -n[2]];
      if (!isFinite(n[0]) || !isFinite(n[1]) || !isFinite(n[2])) n = geo.nm.slice();
      return n;
    }
    function pushV(openP, furlP, n, col, u, v) {
      data.push(openP[0], openP[1], openP[2], furlP[0], furlP[1], furlP[2], n[0], n[1], n[2], col[0], col[1], col[2], u, v, geo.nm[0], geo.nm[2]);
    }

    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const code = pattern(i, j, cols, rows, def);
        if (code === null || code === undefined) continue;
        const col = sailColor(code, i, j);
        const u0 = isSquare ? -1 + 2 * i / cols : -1 + 2 * i / cols;
        const u1 = isSquare ? -1 + 2 * (i + 1) / cols : -1 + 2 * (i + 1) / cols;
        const v0 = j / rows, v1 = (j + 1) / rows;
        const n = cellNormal((u0 + u1) / 2, (v0 + v1) / 2);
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

  /* ── Flags: black straw-hat Jolly Roger at main mast & mizzen ─────── */

  const FLAG_BLACK = C('#191920');
  const FLAG_SEAM = C('#282832');
  const FLAG_BONE = C('#f5eddc');
  const FLAG_BONE_SH = C('#d6c9af');
  const FLAG_HAT = C('#f1bd4b');
  const FLAG_HAT_SH = C('#d89b36');
  const FLAG_BAND = C('#d94e36');

  // Jolly Roger cells in flag-grid units (x,y = cell centers)
  function skullCell(x, y, cx, cy, sw, sh) {
    const dx = x - cx, dy = y - cy;
    const u = dx / (sw / 2), v = dy / (sh / 2);
    // straw hat (gold brim + crown + red band) perched on top of the skull
    if (v < -0.76 && v > -1.16 && Math.abs(u) < 1.18) {
      if (v > -0.93 && Math.abs(u) < 0.66) return v > -0.90 && v < -0.80 ? 'band' : 'hat';
      if (v <= -0.93) return 'hat';
      return Math.abs(u) < 1.16 ? 'hat' : null;
    }
    if (v <= -0.58 && v >= -0.80 && Math.abs(u) < 0.66) return v >= -0.75 ? 'band' : 'hat';
    // cranium & jaw
    const cran = (u * u) / (0.96 * 0.96) + ((v + 0.16) * (v + 0.16)) / (0.60 * 0.60) <= 1;
    const jawW = 0.56 - Math.max(0, v - 0.55) * 0.30;
    const jaw = v > 0.22 && v < 0.96 && Math.abs(u) < jawW;
    if (cran || jaw) {
      const eye = ((Math.abs(u) - 0.38) * (Math.abs(u) - 0.38)) / (0.235 * 0.235) + ((v + 0.14) * (v + 0.14)) / (0.205 * 0.205) <= 1;
      const nose = Math.abs(u) < 0.115 && v > 0.10 && v < 0.38;
      if (eye || nose) return 'K';
      if (jaw) return v > 0.72 ? 'b' : 'B';
      return Math.abs(u) > 0.64 ? 'B' : 'b';
    }
    // crossed bones behind the skull
    const cyB = sh * 0.34, slope = 0.56, span = sw * 0.96, norm = Math.hypot(1, slope);
    const d1 = Math.abs(dy - cyB - slope * dx) / norm;
    const d2 = Math.abs(dy - cyB + slope * dx) / norm;
    const thick = 0.46 + (Math.abs(dx) > span * 0.80 ? 0.18 : 0);
    if (Math.abs(dx) <= span && (d1 < thick || d2 < thick)) return Math.abs(dx) > span * 0.84 ? 'B' : 'b';
    return null;
  }

  function flagCell(f, i, j) {
    const cols = f.segs, rows = f.rows;
    // ragged fly-end and little corner tears
    if (i >= cols - 1 && (j === 0 || j === rows - 1 || (j + (f.phase > 1 ? 1 : 0)) % 4 === 1)) return null;
    if (i === cols - 2 && (j === 1 || j === rows - 2)) return null;
    if (i === 0 && (j === 2 || j === rows - 2)) return null;
    const sw = cols * 0.40, sh = rows * 0.62;
    const code = skullCell(i + 0.5, j + 0.5, cols * 0.50, rows * 0.455, sw, sh);
    if (code === 'K') return 'seam';
    if (code === 'b' || code === 'B') return 'bone';
    if (code === 'hat') return 'hat';
    if (code === 'band') return 'band';
    return ((i + j) % 5 === 0) ? 'seam' : 'cloth';
  }

  function createMerryFlags(gl) {
    const flags = [
      { anchor: [MASTS.main.x, MASTS.main.topY + 0.76, 0], dirX: -1, length: 3.85, hoist: 1.24, fly: 0.30, segs: 20, rows: 12, phase: 0.45, amp: 0.60, droop: 0.34 },
      { anchor: [-9.44, 11.12 + 0.82, 0.32], dirX: -1, length: 1.85, hoist: 0.72, fly: 0.19, segs: 12, rows: 9, phase: 2.35, amp: 0.32, droop: 0.20 }
    ];
    const maxTris = flags.reduce((n, f) => n + f.segs * f.rows * 2, 0);
    const maxVerts = maxTris * 3;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, maxVerts * 10 * 4, gl.DYNAMIC_DRAW);

    function update(t) {
      const mb = new MeshBuilder();
      for (const f of flags) {
        const ax = f.anchor;
        function Pt(sx, v) {
          const s = clamp(sx, 0, 1);
          const wave1 = Math.sin(s * 7.0 - t * 6.4 + f.phase);
          const wave2 = Math.sin(s * 13.4 - t * 9.1 + f.phase * 1.7 + v * 2.0);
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
            const s0 = i / f.segs, s1 = (i + 1) / f.segs, v0 = j / f.rows, v1 = (j + 1) / f.rows;
            const code = flagCell(f, i, j);
            if (code === null) continue;
            let col;
            if (code === 'cloth') col = ((i * 3 + j * 5) % 7 === 0) ? vary(FLAG_BLACK, 0.025) : FLAG_BLACK;
            else if (code === 'seam') col = FLAG_SEAM;
            else if (code === 'bone') col = (j === Math.floor(f.rows * 0.56) || i === Math.floor(f.segs * 0.5)) ? FLAG_BONE_SH : FLAG_BONE;
            else if (code === 'hat') col = (j === 1) ? FLAG_HAT_SH : FLAG_HAT;
            else if (code === 'band') col = FLAG_BAND;
            else col = FLAG_SEAM;
            const p00 = Pt(s0, v0), p10 = Pt(s1, v0), p11 = Pt(s1, v1), p01 = Pt(s0, v1);
            mb.tri(p00, p10, p11, col);
            mb.tri(p00, p11, p01, col);
          }
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, new Float32Array(mb.data));
      return mb.count;
    }

    return { buffer, update, maxCount: maxVerts, _lastCount: 0 };
  }

  /* ── Cloud-screw propeller (4 cream blades with straw-hat red tips) ── */

  function buildMerryProp(gl) {
    const mb = new MeshBuilder();
    cyl(mb, [-0.19, 0, 0], [0.12, 0, 0], 0.22, 0.18, 8, P.brassDk, { palette: [P.brassDk, P.brass, P.iron], capB: true });
    addCone(mb, [-0.19, 0, 0], [-0.56, 0, 0], 0.22, 8, P.brass, { palette: [P.brass, P.brassLt, P.brassDk] });
    addBlob(mb, -0.28, 0, 0, 0.11, 0.11, 0.11, 0, 701, 0.03, () => P.brassLt, 0.3);
    for (let k = 0; k < 4; k++) {
      const tmp = new MeshBuilder();
      addBox(tmp, 0.0, 0.66, 0.0, 0.075, 0.98, 0.32, P.white, { ry: 0.60, colors: { top: P.whiteLt, bottom: P.whiteSh, side: P.white } });
      addBox(tmp, 0.13, 1.05, 0.035, 0.08, 0.24, 0.29, P.red, { ry: 0.60, colors: { top: P.redLt, bottom: P.redDk } });
      addBox(tmp, -0.03, 0.32, 0.05, 0.12, 0.26, 0.24, P.woodLt, { ry: 0.60 });
      mb.addBuilder(tmp, M.rx(k * TAU / 4));
    }
    return mb.build(gl);
  }

  /* ── Light anchors for lantern glow & emitters ───────────────────── */

  const GLOWS = [
    { local: [-8.28, 3.22, 0], size: 2.2, color: C('#ffb25c'), alpha: 0.72 },
    { local: [-6.72, 4.02, 1.46], size: 0.95, color: C('#ffb866'), alpha: 0.30 },
    { local: [-6.72, 4.02, -1.46], size: 0.95, color: C('#ffb866'), alpha: 0.30 },
    { local: [-5.15, 4.02, 1.46], size: 0.95, color: C('#ffb866'), alpha: 0.30 },
    { local: [-5.15, 4.02, -1.46], size: 0.95, color: C('#ffb866'), alpha: 0.30 },
    { local: [-4.10, 4.08, 0.0], size: 1.15, color: C('#ffb866'), alpha: 0.32 },
    { local: [2.0, 2.2, 0.0], size: 0.8, color: C('#ffe09c'), alpha: 0.22, custom: true }
  ];

  /* ── Assemble the Going Merry ship object ────────────────────────── */

  function createMerryShip(gl) {
    const hullBuilder = buildMerryHullModel();
    const rawHull = new Float32Array(hullBuilder.data);
    const hull = hullBuilder.build(gl);
    hull.maxCount = hull.count;
    hull.scratch = new Float32Array(rawHull.length);
    hull.damage = AM.prepHullDamage(rawHull, hull.count);

    const sails = SAIL_DEFS.map((def, index) => {
      const mesh = buildMerrySailMesh(gl, def);
      return { def, index, mesh, furl: 0, target: 0, delayTimer: 0, pendingTarget: 0, phase: def.phase, bulge: def.bulge };
    });

    const propMesh = buildMerryProp(gl);
    const flags = createMerryFlags(gl);
    const propellers = PODS.map((p) => ({ hub: [p.propX, p.y, p.z], sign: p.sign, angle: p.sign > 0 ? 0.4 : 1.8 }));
    const funnels = PODS.map((p) => ({ localTop: [p.propX - 0.12, p.y + 0.02, p.z], localMouth: [p.propX - 0.18, p.y, p.z] }));

    return {
      isMerry: true,
      hull, sails, propMesh, propellers, flags,
      glows: GLOWS.map((g) => Object.assign({}, g)),
      anchors: {
        mainTop: [MASTS.main.x, MASTS.main.topY, 0],
        mizzenTop: [MASTS.mizzen.x, MASTS.mizzen.topY, 0],
        bow: [10.6, 5.5, 0]
      },
      funnels,
      wakes: [[-8.0, -0.5, 2.38], [-8.0, -0.5, -2.38]],
      jets: [[-7.7, -0.5, 2.38], [-7.7, -0.5, -2.38]],
      s: { open: true, furlTarget: 0, propSpeed: 5.2, propTarget: 5.2, steamKick: 0 },
      chimneyBox: { min: [1.0, 1.2, -1.6], max: [3.0, 5.6, 1.6] }
    };
  }

  AM.createMerryShip = createMerryShip;
  AM.MerryDefs = { MASTS, SAIL_DEFS, HULL, GLOWS };
})();
