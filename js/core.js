/* ══════════════════════════════════════════════════════════════
   Air Mail · core.js
   Math, colour, mesh construction and procedural texture helpers.
   No external dependencies — everything is drawn with WebGL.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = (window.AM = window.AM || {});
  const PI = Math.PI;
  const TAU = Math.PI * 2;

  /* ── 小工具 ─────────────────────────────────────────────── */

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
  const fract = (x) => x - Math.floor(x);

  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(x, y, seed) {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }

  function hash3(x, y, z, seed) {
    return hash2((x | 0) * 31 + (z | 0) * 17, y | 0, seed);
  }

  /* ── 向量 ───────────────────────────────────────────────── */

  const V = {
    add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
    sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    mul: (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]],
    scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
    addScaled: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
    dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    cross: (a, b) => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0]
    ],
    len: (a) => Math.hypot(a[0], a[1], a[2]),
    dist: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]),
    norm: (a) => {
      const l = Math.hypot(a[0], a[1], a[2]) || 1;
      return [a[0] / l, a[1] / l, a[2] / l];
    },
    lerp: (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]
  };

  function pt(x, y, z) { return [x, y, z]; }

  /* ── 4×4 矩阵（列主序，与 WebGL 一致） ──────────────────── */

  const M = {
    ident() {
      return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },
    mul(a, b) {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++) {
        const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
        o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
        o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
        o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
        o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
      }
      return o;
    },
    mulAll() {
      let m = arguments[0];
      for (let i = 1; i < arguments.length; i++) m = M.mul(m, arguments[i]);
      return m;
    },
    t(x, y, z) {
      return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
    },
    s(x, y, z) {
      if (y === undefined) { y = x; z = x; }
      return new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1]);
    },
    rx(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
    },
    ry(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
    },
    rz(a) {
      const c = Math.cos(a), s = Math.sin(a);
      return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
    },
    /* 绕任意轴旋转（单位轴 u） */
    axisAngle(u, a) {
      const c = Math.cos(a), s = Math.sin(a), t = 1 - c;
      const x = u[0], y = u[1], z = u[2];
      return new Float32Array([
        t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
        t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
        t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
        0, 0, 0, 1
      ]);
    },
    perspective(fovy, aspect, near, far) {
      const f = 1 / Math.tan(fovy / 2);
      const nf = 1 / (near - far);
      const o = new Float32Array(16);
      o[0] = f / aspect; o[5] = f;
      o[10] = (far + near) * nf; o[11] = -1;
      o[14] = 2 * far * near * nf;
      return o;
    },
    lookAt(eye, target, up) {
      const f = V.norm(V.sub(target, eye));
      const s = V.norm(V.cross(f, up));
      const u = V.cross(s, f);
      return new Float32Array([
        s[0], u[0], -f[0], 0,
        s[1], u[1], -f[1], 0,
        s[2], u[2], -f[2], 0,
        -V.dot(s, eye), -V.dot(u, eye), V.dot(f, eye), 1
      ]);
    },
    invert(a) {
      const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
      const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
      const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
      const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
      const b00 = a00 * a11 - a01 * a10;
      const b01 = a00 * a12 - a02 * a10;
      const b02 = a00 * a13 - a03 * a10;
      const b03 = a01 * a12 - a02 * a11;
      const b04 = a01 * a13 - a03 * a11;
      const b05 = a02 * a13 - a03 * a12;
      const b06 = a20 * a31 - a21 * a30;
      const b07 = a20 * a32 - a22 * a30;
      const b08 = a20 * a33 - a23 * a30;
      const b09 = a21 * a32 - a22 * a31;
      const b10 = a21 * a33 - a23 * a31;
      const b11 = a22 * a33 - a23 * a32;
      let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
      if (!det) return M.ident();
      det = 1 / det;
      const o = new Float32Array(16);
      o[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
      o[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
      o[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
      o[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
      o[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
      o[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
      o[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
      o[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
      o[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
      o[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
      o[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
      o[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
      o[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
      o[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
      o[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
      o[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
      return o;
    },
    point(m, p) {
      const x = p[0], y = p[1], z = p[2];
      const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
      return [
        (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
        (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
        (m[2] * x + m[6] * y + m[10] * z + m[14]) / w
      ];
    },
    dir(m, p) {
      const x = p[0], y = p[1], z = p[2];
      return [
        m[0] * x + m[4] * y + m[8] * z,
        m[1] * x + m[5] * y + m[9] * z,
        m[2] * x + m[6] * y + m[10] * z
      ];
    }
  };

  /* ── 颜色（sRGB → 线性） ────────────────────────────────── */

  function hex(h) {
    const n = parseInt(h.slice(1), 16);
    const f = (v) => {
      v /= 255;
      return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    };
    return [f((n >> 16) & 255), f((n >> 8) & 255), f(n & 255)];
  }
  function mixC(a, b, t) {
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function scaleC(a, k) { return [a[0] * k, a[1] * k, a[2] * k]; }
  function mulC(a, b) { return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]; }
  function vary(c, k) { return [clamp(c[0] + k, 0, 1), clamp(c[1] + k, 0, 1), clamp(c[2] + k, 0, 1)]; }

  /* ── 网格构建器（顶点：pos3 normal3 color3 glow1 = 10 floats） ─ */

  class MeshBuilder {
    constructor() {
      this.data = [];
      this.count = 0;
    }
    _v(p, n, c, g) {
      this.data.push(p[0], p[1], p[2], n[0], n[1], n[2], c[0], c[1], c[2], g);
    }
    tri(a, b, c, col, glow) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const n = [nx, ny, nz];
      const g = glow || 0;
      this._v(a, n, col, g);
      this._v(b, n, col, g);
      this._v(c, n, col, g);
      this.count += 3;
    }
    triC(a, b, c, ca, cb, cc, glow) {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      const n = [nx, ny, nz];
      const g = glow || 0;
      this._v(a, n, ca, g);
      this._v(b, n, cb, g);
      this._v(c, n, cc, g);
      this.count += 3;
    }
    triN(a, b, c, n, ca, cb, cc, glow) {
      const g = glow || 0;
      this._v(a, n, ca || ca, g);
      this._v(b, n, cb || ca, g);
      this._v(c, n, cc || ca, g);
      this.count += 3;
    }
    quad(a, b, c, d, col, glow, col2) {
      this.tri(a, b, c, col, glow);
      this.tri(a, c, d, col2 || col, glow);
    }
    quadC(a, b, c, d, ca, cb, cc, cd, glow) {
      this.triC(a, b, c, ca, cb, cc, glow);
      this.triC(a, c, d, ca, cc, cd, glow);
    }
    addBuilder(other, mat, colMul, glowMul) {
      const d = other.data;
      const cm = colMul || null;
      const gm = glowMul === undefined ? 1 : glowMul;
      for (let i = 0; i < d.length; i += 10) {
        const p = [d[i], d[i + 1], d[i + 2]];
        const n = [d[i + 3], d[i + 4], d[i + 5]];
        let c = [d[i + 6], d[i + 7], d[i + 8]];
        const g = d[i + 9] * gm;
        if (mat) {
          const pp = M.point(mat, p);
          const nn = V.norm(M.dir(mat, n));
          const cc = cm ? mulC(c, cm) : c;
          this._v(pp, nn, cc, g);
        } else {
          this._v(p, n, cm ? mulC(c, cm) : c, g);
        }
      }
      this.count += other.count;
    }
    build(gl, dynamic) {
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.data), dynamic ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW);
      return { buffer: buf, count: this.count, data: null };
    }
  }

  /* ── 基础几何 ───────────────────────────────────────────── */

  const Y_AXIS = [0, 1, 0];

  function basisFromAxis(axis) {
    const a = V.norm(axis);
    const helper = Math.abs(a[1]) > 0.92 ? [1, 0, 0] : Y_AXIS;
    const u = V.norm(V.cross(a, helper));
    const v = V.cross(a, u);
    return { a, u, v };
  }

  /* 任意轴圆柱 / 圆台 / 圆锥 */
  function addCylinder(mb, a, b, r0, r1, sides, col, opts) {
    opts = opts || {};
    const axis = V.sub(b, a);
    const len = V.len(axis);
    if (len < 1e-6) return;
    const { a: A, u, v } = basisFromAxis(axis);
    const ring0 = [], ring1 = [];
    const twist = opts.twist || 0;
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * TAU + twist;
      const cx = u[0] * Math.cos(ang) + v[0] * Math.sin(ang);
      const cy = u[1] * Math.cos(ang) + v[1] * Math.sin(ang);
      const cz = u[2] * Math.cos(ang) + v[2] * Math.sin(ang);
      if (r0 > 1e-5) ring0.push([a[0] + cx * r0, a[1] + cy * r0, a[2] + cz * r0]);
      if (r1 > 1e-5) ring1.push([b[0] + cx * r1, b[1] + cy * r1, b[2] + cz * r1]);
    }
    const palette = opts.palette || null;
    const colB = opts.colB || col;
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const c1 = palette ? palette[i % palette.length] : col;
      const c2 = palette ? palette[(i + 1) % palette.length] : colB;
      if (ring0.length && ring1.length) {
        mb.tri(ring0[i], ring0[j], ring1[j], c1, opts.glow);
        mb.tri(ring0[i], ring1[j], ring1[i], c2, opts.glow);
      } else if (ring0.length) {
        mb.tri(ring0[i], ring0[j], b, c1, opts.glow);
      } else {
        mb.tri(a, ring1[j], ring1[i], c2, opts.glow);
      }
    }
    const capCol = opts.capCol || col;
    if (opts.capA !== false && ring0.length) {
      for (let i = 0; i < sides; i++) mb.tri(a, ring0[(i + 1) % sides], ring0[i], opts.capColA || capCol, opts.glow);
    }
    if (opts.capB !== false && ring1.length) {
      for (let i = 0; i < sides; i++) mb.tri(b, ring1[i], ring1[(i + 1) % sides], opts.capColB || capCol, opts.glow);
    }
  }

  function addCone(mb, base, tip, radius, sides, col, opts) {
    addCylinder(mb, base, tip, radius, 0, sides, col, opts);
  }

  /* 细绳 / 桅索（三棱柱） */
  function addRope(mb, a, b, r, col, opts) {
    addCylinder(mb, a, b, r, r, 3, col, Object.assign({ capA: false, capB: false }, opts || {}));
  }

  /* 轴对齐或带旋转的长方体 */
  function addBox(mb, cx, cy, cz, sx, sy, sz, col, opts) {
    opts = opts || {};
    const hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const local = [
      [-hx, -hy, -hz], [hx, -hy, -hz], [hx, hy, -hz], [-hx, hy, -hz],
      [-hx, -hy, hz], [hx, -hy, hz], [hx, hy, hz], [-hx, hy, hz]
    ];
    let mat = null;
    if (opts.ry || opts.rx || opts.rz) {
      mat = M.ident();
      if (opts.rx) mat = M.mul(M.rx(opts.rx), mat);
      if (opts.ry) mat = M.mul(M.ry(opts.ry), mat);
      if (opts.rz) mat = M.mul(M.rz(opts.rz), mat);
    }
    const pts = local.map((p) => {
      let q = p;
      if (mat) q = M.dir(mat, q);
      return [cx + q[0], cy + q[1], cz + q[2]];
    });
    const cs = opts.colors || {};
    const g = opts.glow || 0;
    const cTop = cs.top || col, cBot = cs.bottom || col, cSide = cs.side || col;
    const cFront = cs.front || cSide, cBack = cs.back || cSide;
    const cLeft = cs.left || cSide, cRight = cs.right || cSide;
    // +Z front
    mb.quad(pts[4], pts[5], pts[6], pts[7], cFront, g);
    // -Z back
    mb.quad(pts[1], pts[0], pts[3], pts[2], cBack, g);
    // +X right
    mb.quad(pts[5], pts[1], pts[2], pts[6], cRight, g);
    // -X left
    mb.quad(pts[0], pts[4], pts[7], pts[3], cLeft, g);
    // +Y top
    mb.quad(pts[7], pts[6], pts[2], pts[3], cTop, g);
    // -Y bottom
    mb.quad(pts[0], pts[1], pts[5], pts[4], cBot, g);
  }

  /* 圆盘（法线为 n，双面） */
  function addDisc(mb, center, n, radius, sides, col, opts) {
    opts = opts || {};
    const { u, v } = basisFromAxis(n);
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * TAU;
      pts.push([
        center[0] + (u[0] * Math.cos(ang) + v[0] * Math.sin(ang)) * radius,
        center[1] + (u[1] * Math.cos(ang) + v[1] * Math.sin(ang)) * radius,
        center[2] + (u[2] * Math.cos(ang) + v[2] * Math.sin(ang)) * radius
      ]);
    }
    for (let i = 0; i < sides; i++) mb.tri(center, pts[i], pts[(i + 1) % sides], col, opts.glow);
  }

  /* 圆环（喇叭口、轮圈、铆箍） */
  function addTorus(mb, center, axis, R, r, segs, sides, col, opts) {
    opts = opts || {};
    const { a, u, v } = basisFromAxis(axis);
    const rings = [];
    for (let i = 0; i < segs; i++) {
      const A = (i / segs) * TAU;
      const dir = V.add(V.scale(u, Math.cos(A)), V.scale(v, Math.sin(A)));
      const ring = [];
      for (let j = 0; j < sides; j++) {
        const B = (j / sides) * TAU;
        ring.push([
          center[0] + dir[0] * (R + Math.cos(B) * r) + a[0] * Math.sin(B) * r,
          center[1] + dir[1] * (R + Math.cos(B) * r) + a[1] * Math.sin(B) * r,
          center[2] + dir[2] * (R + Math.cos(B) * r) + a[2] * Math.sin(B) * r
        ]);
      }
      rings.push(ring);
    }
    const colB = opts.colB || col;
    for (let i = 0; i < segs; i++) {
      const r0 = rings[i], r1 = rings[(i + 1) % segs];
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        const c = (i + j) % 2 ? colB : col;
        mb.quad(r0[j], r1[j], r1[k], r0[k], c, opts.glow);
      }
    }
  }

  /* 二十面体球（细分 0 或 1 次），低多边形云团、邮包、岩石 */
  const ICO = (function () {
    const t = (1 + Math.sqrt(5)) / 2;
    let verts = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]
    ].map(V.norm);
    let faces = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
    ];
    const d0 = { verts: verts.map((v) => v.slice()), faces: faces.map((f) => f.slice()) };
    // subdivide once
    const cache = new Map();
    const v2 = verts.map((v) => v.slice());
    function mid(i, j) {
      const key = i < j ? i + '_' + j : j + '_' + i;
      if (cache.has(key)) return cache.get(key);
      const m = V.norm(V.lerp(v2[i], v2[j], 0.5));
      v2.push(m);
      cache.set(key, v2.length - 1);
      return v2.length - 1;
    }
    const f2 = [];
    for (const [a, b, c] of faces) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      f2.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    return { d0, d1: { verts: v2, faces: f2 } };
  })();

  /**
   * 变形低多边形球
   * @param colorFn (localCenterNormalized, faceIndex) => color
   */
  function addBlob(mb, cx, cy, cz, rx, ry, rz, detail, seed, jitter, colorFn, glow, flatBottom) {
    const src = detail >= 1 ? ICO.d1 : ICO.d0;
    const r = rng(seed || 1);
    const vs = src.verts.map((v, i) => {
      const j = 1 + (r() - 0.5) * 2 * (jitter === undefined ? 0.08 : jitter);
      return [v[0] * j, v[1] * j, v[2] * j];
    });
    if (flatBottom) {
      // 把下半球压扁一些，形成云团平坦的底部
      for (const v of vs) if (v[1] < 0) v[1] *= 0.52;
    }
    const rot = detail >= 1 ? 0.6 : 0;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const pos = vs.map((v) => {
      const x = v[0] * cr - v[2] * sr, z = v[0] * sr + v[2] * cr, y = v[1];
      return [cx + x * rx, cy + y * ry, cz + z * rz];
    });
    for (let fi = 0; fi < src.faces.length; fi++) {
      const [a, b, c] = src.faces[fi];
      const A = pos[a], B = pos[b], C = pos[c];
      const mid = [(vs[a][0] + vs[b][0] + vs[c][0]) / 3, (vs[a][1] + vs[b][1] + vs[c][1]) / 3, (vs[a][2] + vs[b][2] + vs[c][2]) / 3];
      const ml = Math.hypot(mid[0], mid[1], mid[2]) || 1;
      const col = colorFn([mid[0] / ml, mid[1] / ml, mid[2] / ml], fi);
      mb.tri(A, B, C, col, glow);
    }
  }

  /* ── 画布工具 ───────────────────────────────────────────── */

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function ss(a, b, x) { return smoothstep(a, b, x); }

  /* 可平铺的值噪声（周期 period） */
  function tileValueNoise(u, v, period, seed) {
    const x = u * period, y = v * period;
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    const x0 = ((xi % period) + period) % period, x1 = (x0 + 1) % period;
    const y0 = ((yi % period) + period) % period, y1 = (y0 + 1) % period;
    const a = hash2(x0, y0, seed), b = hash2(x1, y0, seed);
    const c = hash2(x0, y1, seed), d = hash2(x1, y1, seed);
    return lerp(lerp(a, b, sx), lerp(c, d, sx), sy);
  }

  function tileFbm(u, v, basePeriod, octaves, seed) {
    let sum = 0, amp = 0.5, norm = 0, period = basePeriod;
    for (let o = 0; o < octaves; o++) {
      sum += tileValueNoise(u, v, period, seed + o * 17) * amp;
      norm += amp;
      amp *= 0.5;
      period *= 2;
    }
    return sum / norm;
  }

  /* 柔和的云团图集（2×2 格）：程序化“云朵精灵”，用于烟、雾与云丝 */
  function makePuffAtlasCanvas() {
    const S = 512, CELL = 256;
    const cv = makeCanvas(S, S);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S);
    const d = img.data;

    const variants = [
      // 经典多瓣云团
      [[0, 0.06, 0.50, 1.0], [-0.40, 0.12, 0.40, 0.9], [0.42, 0.10, 0.42, 0.95], [-0.20, -0.24, 0.36, 0.85], [0.22, -0.26, 0.38, 0.9], [-0.62, 0.24, 0.25, 0.55], [0.64, 0.24, 0.27, 0.6]],
      // 高耸的烟团
      [[0.02, -0.04, 0.46, 1.0], [-0.30, 0.16, 0.36, 0.9], [0.34, 0.18, 0.34, 0.85], [-0.08, -0.34, 0.33, 0.9], [0.14, 0.36, 0.30, 0.65], [-0.52, -0.06, 0.26, 0.55], [0.52, -0.12, 0.25, 0.5]],
      // 扁平云丝
      [[-0.36, 0.04, 0.36, 0.85], [0.02, -0.04, 0.40, 1.0], [0.40, 0.06, 0.33, 0.8], [-0.08, 0.20, 0.30, 0.6], [0.58, -0.08, 0.22, 0.5], [-0.62, 0.10, 0.20, 0.45]],
      // 圆形柔雾
      [[0, 0, 0.62, 1.0], [-0.22, -0.16, 0.36, 0.5], [0.26, 0.12, 0.34, 0.45]]
    ];
    const tmp = new Float32Array(CELL * CELL);

    for (let cell = 0; cell < 4; cell++) {
      const blobs = variants[cell];
      const ox = (cell % 2) * CELL, oy = Math.floor(cell / 2) * CELL;
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const nx = (x + 0.5) / CELL * 2 - 1;
          const ny = (y + 0.5) / CELL * 2 - 1;
          let f = 0;
          for (let b = 0; b < blobs.length; b++) {
            const bl = blobs[b];
            const dx = nx - bl[0], dy = (ny - bl[1]) * 1.05;
            const rr = bl[2];
            const q = (dx * dx + dy * dy) / (rr * rr);
            f += Math.exp(-q * 1.65) * bl[3];
          }
          tmp[y * CELL + x] = f;
        }
      }
      for (let y = 0; y < CELL; y++) {
        for (let x = 0; x < CELL; x++) {
          const i = (y * CELL + x);
          const f = tmp[i];
          // 用移动采样估计“体积光照”：左上方更亮
          const lx = clamp(x - 7, 0, CELL - 1), ly = clamp(y - 8, 0, CELL - 1);
          const fLight = tmp[ly * CELL + lx];
          const edge = 0.36 + (cell === 3 ? 0.05 : 0.0);
          let a = ss(edge, edge + 0.34, f);
          // 边缘柔和淡出到格子内，避免相邻格渗色
          const px = (x + 0.5) / CELL * 2 - 1, py = (y + 0.5) / CELL * 2 - 1;
          const border = (1 - ss(0.84, 0.99, Math.abs(px))) * (1 - ss(0.84, 0.99, Math.abs(py)));
          a *= border;
          const shade = clamp(0.78 + (f - fLight) * 1.25 + (0.5 - (y + 0.5) / CELL) * 0.22, 0.58, 1.0);
          const val = Math.round(255 * Math.pow(shade, 0.9));
          const idx = ((oy + y) * S + (ox + x)) * 4;
          d[idx] = val;
          d[idx + 1] = val;
          d[idx + 2] = val;
          d[idx + 3] = Math.round(clamp(a, 0, 1) * 255);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /* 柔光贴图 */
  function makeGlowCanvas() {
    const S = 128;
    const cv = makeCanvas(S, S);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S);
    const d = img.data;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const nx = (x + 0.5) / S * 2 - 1, ny = (y + 0.5) / S * 2 - 1;
        const r = Math.hypot(nx, ny);
        const core = Math.exp(-r * r * 9.0);
        const halo = Math.exp(-r * r * 2.6) * 0.45;
        const a = clamp((core + halo) * (1 - ss(0.8, 1.0, r)), 0, 1);
        const i = (y * S + x) * 4;
        d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = Math.round(a * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /* 云海软层贴图（可平铺）：白色 + 密度 alpha */
  function makeCloudSeaCanvas() {
    const S = 256;
    const cv = makeCanvas(S, S);
    const ctx = cv.getContext('2d');
    const img = ctx.createImageData(S, S);
    const d = img.data;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const u = x / S, v = y / S;
        const warp = tileFbm(u, v, 3, 3, 71) - 0.5;
        const n = tileFbm(fract(u + warp * 0.20), fract(v + warp * 0.13), 3, 5, 19);
        const n2 = tileFbm(fract(u * 1.0 + 0.37 + warp * 0.12), fract(v + 0.61), 7, 3, 43);
        const ridge = tileFbm(fract(u + 0.13), fract(v + 0.47), 5, 4, 97);
        const f = n * 0.62 + n2 * 0.23 + ridge * 0.15;
        // 蓬松的云团：高密度处成团，低密度处留出云隙
        const a = ss(0.475, 0.625, f);
        // 亮度：云顶受光更亮，云沟里更暗，形成层次
        const tone = clamp(0.44 + (f - 0.48) * 2.35 + (ridge - 0.5) * 0.42, 0.30, 1.0);
        const val = Math.round(255 * tone);
        const i = (y * S + x) * 4;
        d[i] = val; d[i + 1] = val; d[i + 2] = val;
        d[i + 3] = Math.round(a * 255);
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv;
  }

  /* 线性同余生成一个平滑伪随机数，方便场景布点 */
  function scatter(n, seed) {
    const r = rng(seed || 1);
    return Array.from({ length: n }, () => r());
  }

  AM.PI = PI;
  AM.TAU = TAU;
  AM.clamp = clamp;
  AM.lerp = lerp;
  AM.smoothstep = smoothstep;
  AM.damp = damp;
  AM.fract = fract;
  AM.rng = rng;
  AM.hash2 = hash2;
  AM.hash3 = hash3;
  AM.V = V;
  AM.pt = pt;
  AM.M = M;
  AM.hex = hex;
  AM.mixC = mixC;
  AM.scaleC = scaleC;
  AM.mulC = mulC;
  AM.vary = vary;
  AM.MeshBuilder = MeshBuilder;
  AM.addCylinder = addCylinder;
  AM.addCone = addCone;
  AM.addRope = addRope;
  AM.addBox = addBox;
  AM.addDisc = addDisc;
  AM.addTorus = addTorus;
  AM.addBlob = addBlob;
  AM.ICO = ICO;
  AM.makeCanvas = makeCanvas;
  AM.ss = ss;
  AM.tileFbm = tileFbm;
  AM.makePuffAtlasCanvas = makePuffAtlasCanvas;
  AM.makeGlowCanvas = makeGlowCanvas;
  AM.makeCloudSeaCanvas = makeCloudSeaCanvas;
})();
