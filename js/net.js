/* ══════════════════════════════════════════════════════════════
   Air Mail: Sky Duel · net.js
   Pure (de)serialization helpers for host-authoritative 1v1 play.
   Host runs the real simulation and ships compact snapshots + the
   simulation's own events; guest applies them to its local sim
   (with ship indices swapped: local ships[0] is always "YOU").
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;

  /* ── ship state ─────────────────────────────────────────── */

  function chargeToNet(c) {
    return [c.down ? 1 : 0, c.wait ? 1 : 0, c.active ? 1 : 0, c.t, c.pinged ? 1 : 0];
  }

  function shipToNet(s) {
    return {
      x: s.x, y: s.y, z: s.z, h: s.hdg, av: s.angVel, vx: s.vx, vz: s.vz, ts: s.throttleSm,
      rv: s.rollVis, pv: s.pitchVis, fl: s.flash,
      hp: s.hp, mhp: s.maxHp, al: s.alive ? 1 : 0, dy: s.dying ? 1 : 0, gn: s.gone ? 1 : 0,
      st: s.sinkT, sd: s.sinkDrop, svy: s.sinkVy, srd: s.sinkRollDir, sbt: s.sinkBoomT, sp: s.sinkPitch,
      bo: s.boosting ? 1 : 0, be: s.boostEnergy, bt: s.boostTimer, bc: s.boostCd, bd: s.boostDelay,
      am: s.ammo, asc: s.ammoSwitchCd, sc: s.skillCd, bi: s.buff.id || '', btm: s.buff.time,
      sb: s.status.burn, ss: s.status.slow, sm: s.status.mark, btk: s.burnTick,
      gp: s.guns.port, gs: s.guns.star, gb: s.guns.bow,
      cp: chargeToNet(s.charge.port), cs: chargeToNet(s.charge.star), cb: chargeToNet(s.charge.bow),
      rc: s.ramCd, lw: s.lowWarned ? 1 : 0, lbt: s.lowBubbleT, bbt: s.lastBoundaryBubble,
      stt: [s.stats.dealt, s.stats.taken, s.stats.shots, s.stats.hits, s.stats.rams, s.stats.skills, s.stats.boosts]
    };
  }

  // chargeKeys: array ของคีย์ที่จะเขียนทับ (null = ทั้งหมด) — ฝั่ง guest ใช้เว้นคีย์ที่กำลังชาร์จเองอยู่
  function applyShipNet(s, n, chargeKeys) {
    s.x = n.x; s.y = n.y; s.z = n.z; s.hdg = n.h; s.angVel = n.av; s.vx = n.vx; s.vz = n.vz; s.throttleSm = n.ts;
    s.rollVis = n.rv; s.pitchVis = n.pv; s.flash = n.fl;
    s.hp = n.hp; s.maxHp = n.mhp; s.alive = !!n.al; s.dying = !!n.dy; s.gone = !!n.gn;
    s.sinkT = n.st; s.sinkDrop = n.sd; s.sinkVy = n.svy; s.sinkRollDir = n.srd; s.sinkBoomT = n.sbt; s.sinkPitch = n.sp;
    s.boosting = !!n.bo; s.boostEnergy = n.be; s.boostTimer = n.bt; s.boostCd = n.bc; s.boostDelay = n.bd;
    s.ammo = n.am; s.ammoSwitchCd = n.asc; s.skillCd = n.sc; s.buff.id = n.bi || null; s.buff.time = n.btm;
    s.status.burn = n.sb; s.status.slow = n.ss; s.status.mark = n.sm; s.burnTick = n.btk;
    s.guns.port = n.gp; s.guns.star = n.gs; s.guns.bow = n.gb;
    const srcMap = { port: n.cp, star: n.cs, bow: n.cb };
    for (let i = 0; i < 3; i++) {
      const k = i === 0 ? 'port' : i === 1 ? 'star' : 'bow';
      if (chargeKeys && chargeKeys.indexOf(k) < 0) continue;
      const src = srcMap[k], c = s.charge[k];
      c.down = !!src[0]; c.wait = !!src[1]; c.active = !!src[2]; c.t = src[3]; c.pinged = !!src[4];
    }
    s.ramCd = n.rc; s.lowWarned = !!n.lw; s.lowBubbleT = n.lbt; s.lastBoundaryBubble = n.bbt;
    const st = n.stt;
    s.stats.dealt = st[0]; s.stats.taken = st[1]; s.stats.shots = st[2]; s.stats.hits = st[3];
    s.stats.rams = st[4]; s.stats.skills = st[5]; s.stats.boosts = st[6];
  }

  /* ── events ─────────────────────────────────────────────── */

  const SHIP_REF_KEYS = { ship: 1, target: 1, attacker: 1, winner: 1, loser: 1, source: 1 };

  // host: แปลง event จริง (มี object reference) → event แบบส่งผ่านเน็ต (index = host index 0..N-1)
  function serializeEvent(ev, game) {
    const out = { ty: ev.type };
    for (const k in ev) {
      if (k === 'type') continue;
      const v = ev[k];
      if (v === null || v === undefined) {
        if (v !== undefined) out[k] = null;
      } else if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') {
        out[k] = v;
      } else if (Array.isArray(v)) {
        out[k] = v.slice();
      } else if (typeof v === 'object') {
        const si = game.ships.indexOf(v);
        if (si >= 0) out[k] = si; // ship reference → host index
        // ข้าม object อื่น ๆ (เช่น นิยามกระสุน)
      }
    }
    return out;
  }

  // guest: แปลง event แบบเน็ต → event ที่ handleEvents() เดิมของ main.js ใช้ได้
  // toLocal: array แปลง host index → local index ของ sim ฝั่ง guest (เช่น toLocal[2] = 0 เมื่อผู้เล่นเราคือ host index 2)
  function deserializeEvent(ne, game, toLocal) {
    const out = {};
    const map = toLocal || null;
    for (const k in ne) {
      const v = ne[k];
      if (k === 'ty') { out.type = v; continue; }
      if (SHIP_REF_KEYS[k] && typeof v === 'number' && v >= 0 && v < game.ships.length) {
        const li = map ? map[v] : v;
        out[k] = (li !== undefined && li >= 0 && li < game.ships.length) ? game.ships[li] : null;
      } else if (Array.isArray(v)) out[k] = v.slice();
      else out[k] = v;
    }
    return out;
  }

  /* ── snapshot ───────────────────────────────────────────── */

  // snapshot ของ host — ทุกอย่างเรียงตาม host index (0 = host, 1.. = guests ตามลำดับในห้อง)
  function snapshot(game) {
    if (!game._netNid) game._netNid = 0;
    const pr = [];
    for (let i = 0; i < game.projectiles.length; i++) {
      const p = game.projectiles[i];
      if (p._nid === undefined) p._nid = ++game._netNid;
      pr.push([p._nid, p.x, p.y, p.z, p.vx, p.vy, p.vz, p.g, p.ammoIndex, p.kind, p.age, p.life, p.charge || 0, p.perfect ? 1 : 0, (p.curse ? 1 : 0) | (p.ghost ? 2 : 0)]);
    }
    const wIdx = game.winner ? game.ships.indexOf(game.winner) : -1;
    return {
      tm: game.time, rt: game.roundTime, ov: game.over ? 1 : 0, wn: wIdx, ot: game.overT,
      sh: game.ships.map(shipToNet),
      pr
    };
  }

  /*
    applySnapshot(game, snap, opts) — ใช้ฝั่ง guest (และเทสต์)
      opts.toLocal: array [hostIdx] = localIdx ใน sim ของเรา (ค่าเริ่มต้น = identity)
      opts.localIdx: local index ของเรือเราเอง (ค่าเริ่มต้น 0) — ใช้กับ localChargeFilter
      opts.localChargeFilter(key, netCharge) → true ถ้าจะให้ copy charge ของเรือเราจาก snapshot
    คืนค่าเป็น array ของ event ที่ deserialize แล้ว (ให้ผู้เรียก push เข้า game.events เอง)
  */
  function applySnapshot(game, snap, opts) {
    opts = opts || {};
    const toLocal = opts.toLocal || null;
    const myLocal = opts.localIdx === undefined ? 0 : opts.localIdx;
    const sh = snap.sh || [];
    for (let h = 0; h < sh.length; h++) {
      const li = toLocal ? toLocal[h] : h;
      const s = game.ships[li];
      if (!s) continue;
      let keys = null;
      if (li === myLocal && typeof opts.localChargeFilter === 'function') {
        const srcMap = { port: sh[h].cp, star: sh[h].cs, bow: sh[h].cb };
        keys = ['port', 'star', 'bow'].filter((k) => opts.localChargeFilter(k, srcMap[k]));
      }
      applyShipNet(s, sh[h], keys);
    }
    game.time = snap.tm;
    game.roundTime = snap.rt;
    game.over = !!snap.ov;
    game.overT = snap.ot;
    if (snap.wn >= 0 && snap.wn < sh.length) {
      const wi = toLocal ? toLocal[snap.wn] : snap.wn;
      game.winner = game.ships[wi] || null;
      game.loser = null;
    } else {
      game.winner = null;
      game.loser = null;
    }

    // projectiles: sync by network id, keep local objects (trailT) where possible
    const projs = game.projectiles;
    const byNid = {};
    for (let i = 0; i < projs.length; i++) if (projs[i]._nid !== undefined) byNid[projs[i]._nid] = projs[i];
    const seen = {};
    const AMMO = AM.Game.AMMO;
    const list = snap.pr || [];
    for (let i = 0; i < list.length; i++) {
      const a = list[i], nid = a[0];
      seen[nid] = true;
      let p = byNid[nid];
      if (!p) {
        p = { _nid: nid, trailT: 0, radius: a[9] === 'bow' ? 0.17 : 0.22, owner: null };
        projs.push(p);
      }
      p.x = a[1]; p.y = a[2]; p.z = a[3]; p.vx = a[4]; p.vy = a[5]; p.vz = a[6]; p.g = a[7];
      p.ammoIndex = a[8]; p.kind = a[9]; p.age = a[10]; p.life = a[11]; p.charge = a[12]; p.perfect = !!a[13];
      p.curse = !!(a[14] & 1); p.ghost = !!(a[14] & 2);
      p.ammo = AMMO[p.ammoIndex] || AMMO[0];
    }
    for (let i = projs.length - 1; i >= 0; i--) {
      if (!seen[projs[i]._nid]) projs.splice(i, 1);
    }

    const evs = [];
    if (snap.ev && snap.ev.length) {
      for (let i = 0; i < snap.ev.length; i++) evs.push(deserializeEvent(snap.ev[i], game, toLocal));
    }
    return evs;
  }

  AM.Net = {
    shipToNet,
    applyShipNet,
    serializeEvent,
    deserializeEvent,
    snapshot,
    applySnapshot
  };
})();
