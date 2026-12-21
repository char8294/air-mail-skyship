/* ══════════════════════════════════════════════════════════════
   Air Mail · dutchman.js
   Flying Dutchman — the spectral galleon sculpted in Sculta-Pipe
   (tools/sculta/flying_dutchman.sculta → models/flying_dutchman.glb,
   embedded into js/dutchman_model.js). This file decodes the GLB,
   merges its primitives into the game's lit mesh layout and builds
   the ship object consumed by the renderer, previews and damage system.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  if (!AM) return;
  const { hex } = AM;
  const C = hex;

  /* ── tiny glTF 2.0 (GLB) reader ─────────────────────────────── */

  function b64ToArrayBuffer(b64) {
    const bin = atob(b64);
    const len = bin.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function composeTRS(n) {
    if (n.matrix) return new Float32Array(n.matrix);
    const t = n.translation || [0, 0, 0];
    const q = n.rotation || [0, 0, 0, 1];
    const s = n.scale || [1, 1, 1];
    const x = q[0], y = q[1], z = q[2], w = q[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    // column-major
    return new Float32Array([
      (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
      (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
      (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
      t[0], t[1], t[2], 1
    ]);
  }

  function mul4(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      const b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      o[c * 4] = a[0] * b0 + a[4] * b1 + a[8] * b2 + a[12] * b3;
      o[c * 4 + 1] = a[1] * b0 + a[5] * b1 + a[9] * b2 + a[13] * b3;
      o[c * 4 + 2] = a[2] * b0 + a[6] * b1 + a[10] * b2 + a[14] * b3;
      o[c * 4 + 3] = a[3] * b0 + a[7] * b1 + a[11] * b2 + a[15] * b3;
    }
    return o;
  }

  function transformPoint(m, x, y, z) {
    const w = m[3] * x + m[7] * y + m[11] * z + m[15] || 1;
    return [
      (m[0] * x + m[4] * y + m[8] * z + m[12]) / w,
      (m[1] * x + m[5] * y + m[9] * z + m[13]) / w,
      (m[2] * x + m[6] * y + m[10] * z + m[14]) / w
    ];
  }

  function transformDir(m, x, y, z) {
    // rigid transforms (translation + rotation + uniform scale): upper 3×3 is enough
    const ox = m[0] * x + m[4] * y + m[8] * z;
    const oy = m[1] * x + m[5] * y + m[9] * z;
    const oz = m[2] * x + m[6] * y + m[10] * z;
    const l = Math.hypot(ox, oy, oz) || 1;
    return [ox / l, oy / l, oz / l];
  }

  function readAccessor(gltf, bin, idx) {
    const acc = gltf.accessors[idx];
    const bv = gltf.bufferViews[acc.bufferView];
    const comps = acc.type === 'SCALAR' ? 1 : acc.type === 'VEC2' ? 2 : acc.type === 'VEC3' ? 3 : acc.type === 'VEC4' ? 4 : 1;
    const sizes = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
    const Ctor = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[acc.componentType];
    const es = sizes[acc.componentType];
    const stride = bv.byteStride || es * comps;
    const base = bin + (bv.byteOffset || 0) + (acc.byteOffset || 0);
    const dv = new DataView(gltf._buffer);
    const out = new Ctor(acc.count * comps);
    for (let i = 0; i < acc.count; i++) {
      for (let c = 0; c < comps; c++) {
        const off = base + i * stride + c * es;
        if (acc.componentType === 5126) out[i * comps + c] = dv.getFloat32(off, true);
        else if (acc.componentType === 5123) out[i * comps + c] = dv.getUint16(off, true);
        else if (acc.componentType === 5125) out[i * comps + c] = dv.getUint32(off, true);
        else if (acc.componentType === 5121) out[i * comps + c] = dv.getUint8(off);
        else if (acc.componentType === 5122) out[i * comps + c] = dv.getInt16(off, true);
        else if (acc.componentType === 5120) out[i * comps + c] = dv.getInt8(off);
      }
    }
    return { data: out, comps };
  }

  /* Parse every mesh node in the GLB and flatten it into one lit vertex buffer:
     pos3 · normal3 · linearColor3 · glow1  (10 floats per vertex, matching MeshBuilder). */
  function parseDutchmanGLB(b64) {
    const ab = b64ToArrayBuffer(b64);
    const dv = new DataView(ab);
    if (dv.getUint32(0, true) !== 0x46546C67) throw new Error('Dutchman GLB magic mismatch');
    let off = 12, json = null, binStart = 0;
    while (off < ab.byteLength) {
      const len = dv.getUint32(off, true);
      const type = dv.getUint32(off + 4, true);
      if (type === 0x4E4F534A) json = JSON.parse(new TextDecoder('utf-8').decode(new Uint8Array(ab, off + 8, len)));
      else if (type === 0x004E4942) binStart = off + 8;
      off += 8 + len;
    }
    if (!json) throw new Error('Dutchman GLB has no JSON chunk');
    json._buffer = ab;
    const gltf = json;
    const out = [];
    let vertCount = 0, triCount = 0;

    function emitNode(node, parentMat) {
      const local = composeTRS(node);
      const world = parentMat ? mul4(parentMat, local) : local;
      if (node.mesh !== undefined) {
        const mesh = gltf.meshes[node.mesh];
        for (const prim of mesh.primitives) {
          if ((prim.mode === undefined ? 4 : prim.mode) !== 4) continue;
          const pos = readAccessor(gltf, binStart, prim.attributes.POSITION);
          const nrm = readAccessor(gltf, binStart, prim.attributes.NORMAL);
          const idx = prim.indices !== undefined ? readAccessor(gltf, binStart, prim.indices).data : null;
          const mat = prim.material !== undefined ? gltf.materials[prim.material] : null;
          const pbr = (mat && mat.pbrMetallicRoughness) || {};
          const col = (pbr.baseColorFactor || [1, 1, 1, 1]).slice(0, 3);
          let glow = 0;
          if (mat && mat.emissiveFactor) {
            const e = mat.emissiveFactor;
            glow = Math.max(0, Math.min(1, Math.max(e[0], e[1], e[2]) * 1.25));
          }
          const n = idx ? idx.length : pos.data.length / 3;
          for (let k = 0; k < n; k++) {
            const vi = idx ? idx[k] : k;
            const p = transformPoint(world, pos.data[vi * 3], pos.data[vi * 3 + 1], pos.data[vi * 3 + 2]);
            const nn = transformDir(world, nrm.data[vi * 3], nrm.data[vi * 3 + 1], nrm.data[vi * 3 + 2]);
            out.push(p[0], p[1], p[2], nn[0], nn[1], nn[2], col[0], col[1], col[2], glow);
            vertCount++;
          }
          if (idx) triCount += n / 3;
        }
      }
      if (node.children) for (const ci of node.children) emitNode(gltf.nodes[ci], world);
    }

    const scene = gltf.scenes[gltf.scene || 0];
    const roots = scene && scene.nodes ? scene.nodes : gltf.nodes.map((_, i) => i);
    for (const ri of roots) emitNode(gltf.nodes[ri], null);
    return { raw: new Float32Array(out), vertCount, triCount };
  }

  let _parsed = null;
  function getParsedModel() {
    if (_parsed) return _parsed;
    const DM = AM.DutchmanModel;
    if (!DM || !DM.glbBase64) throw new Error('Dutchman model data missing (js/dutchman_model.js)');
    _parsed = parseDutchmanGLB(DM.glbBase64);
    return _parsed;
  }

  /* ── Ship assembly ──────────────────────────────────────────── */

  // Sculta world (X bow, Y beam, Z up) → game local (X bow, Y up, Z starboard = -Sculta Y)
  function glowsForLook() {
    const g = '#7dffbe', gSoft = '#57e8a6', gCore = '#bfffe0';
    return [
      // stern crown lanterns
      { local: [-10.25, 8.72, 0], size: 3.25, color: C(g), alpha: 0.78 },
      { local: [-10.02, 7.95, 2.12], size: 2.45, color: C(g), alpha: 0.68 },
      { local: [-10.02, 7.95, -2.12], size: 2.45, color: C(g), alpha: 0.68 },
      // gallery lanterns
      { local: [-7.12, 6.22, 2.72], size: 1.85, color: C(gSoft), alpha: 0.6 },
      { local: [-7.12, 6.22, -2.72], size: 1.85, color: C(gSoft), alpha: 0.6 },
      // bow lanterns beside the skull
      { local: [8.3, 3.78, 2.26], size: 2.2, color: C(g), alpha: 0.7 },
      { local: [8.3, 3.78, -2.26], size: 2.2, color: C(g), alpha: 0.7 },
      // quarterdeck brazier fires
      { local: [-5.05, 4.62, 2.02], size: 1.5, color: C(gSoft), alpha: 0.5 },
      { local: [-5.05, 4.62, -2.02], size: 1.5, color: C(gSoft), alpha: 0.5 },
      // masthead ghost orbs
      { local: [0.35, 19.42, 0], size: 1.55, color: C(g), alpha: 0.62 },
      { local: [4.55, 17.32, 0], size: 1.35, color: C(g), alpha: 0.56 },
      { local: [-4.15, 15.52, 0], size: 1.2, color: C(g), alpha: 0.52 },
      // skull eyes
      { local: [11.46, 3.38, 0.34], size: 1.05, color: C(gCore), alpha: 0.8, custom: true },
      { local: [11.46, 3.38, -0.34], size: 1.05, color: C(gCore), alpha: 0.8, custom: true },
      // ghost-fire thruster cores
      { local: [-9.62, -0.42, 1.32], size: 2.85, color: C(g), alpha: 0.8 },
      { local: [-9.62, -0.42, -1.32], size: 2.85, color: C(g), alpha: 0.8 },
      // soft window & hull bloom
      { local: [-9.05, 5.3, 0], size: 3.4, color: C(gSoft), alpha: 0.26 },
      { local: [-7.35, 5.5, 2.05], size: 2.5, color: C(gSoft), alpha: 0.22 },
      { local: [-7.35, 5.5, -2.05], size: 2.5, color: C(gSoft), alpha: 0.22 }
    ];
  }

  function createDutchmanShip(gl) {
    const model = getParsedModel();
    const raw = new Float32Array(model.raw); // private copy (prepHullDamage keeps the reference)
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, raw, gl.STATIC_DRAW);
    const hull = {
      buffer: buf,
      count: model.vertCount,
      maxCount: model.vertCount,
      scratch: new Float32Array(raw.length)
    };
    hull.damage = AM.prepHullDamage(raw, model.vertCount);

    // silent flags buffer (the Sculta model already carries its spectral pennants)
    const flagBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, flagBuf);
    gl.bufferData(gl.ARRAY_BUFFER, 40, gl.STATIC_DRAW);
    const flags = { buffer: flagBuf, _lastCount: 0, update() { return 0; } };
    const propMesh = { buffer: flagBuf, count: 0 };

    // Sculta local (X, Z up, -Y) → game local (X bow, Y up, Z)
    // quarterdeck braziers emit green ghost mist; thruster pods emit wake/jets
    return {
      hull,
      sails: [],
      propMesh,
      propellers: [],
      flags,
      glows: glowsForLook(),
      anchors: {
        mainTop: [0.35, 19.9, 0],
        foreTop: [4.55, 17.8, 0],
        mizzenTop: [-4.15, 15.9, 0],
        bow: [11.2, 3.2, 0]
      },
      funnels: [
        { localTop: [-5.05, 4.95, 2.02], localMouth: [-5.05, 4.9, 2.02] },
        { localTop: [-5.05, 4.95, -2.02], localMouth: [-5.05, 4.9, -2.02] },
      ],
      wakes: [[-9.75, -0.42, 1.32], [-9.75, -0.42, -1.32]],
      jets: [[-9.72, -0.42, 1.32], [-9.72, -0.42, -1.32]],
      s: { open: true, furlTarget: 0, propSpeed: 1.5, propTarget: 1.5, steamKick: 0 },
      _dutchman: true,
      _triangles: model.triCount
    };
  }

  AM.parseDutchmanGLB = parseDutchmanGLB;
  AM.createDutchmanShip = createDutchmanShip;
})();
