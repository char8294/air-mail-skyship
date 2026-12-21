/* ══════════════════════════════════════════════════════════════
   Air Mail: Sky Duel · game.js
   Pure combat simulation (no DOM / no GL):
   ship classes, flight physics, boost, broadside & bow guns,
   ammo & status effects, ramming, skills, sinking and 1v1 AI.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  const { clamp, lerp, damp, rng, TAU, PI } = AM;

  const SHIP_SCALE = 0.46;
  const FLIGHT_Y = 7.25;
  const SHIP_SPEED_SCALE = 0.6; // ลดความเร็วเรือทุกลำลง 40% (คูณกับ maxSpeed: เดินหน้า/ถอยหลัง/Boost)
  const ARENA_R = 48; // ขยายแผนที่สำหรับดวลสูงสุด 5 คน (เดิม 36 → 48: รัศมี +33%, พื้นที่ ~1.78 เท่า)
  const MAX_SHIPS = 5; // ผู้เล่นสูงสุดในโหมดเพื่อน (host + guest สูงสุด 4 คน)

  // วิถีกระสุนแบบย้อยตามแรงโน้มถ่วง (ไม่ใช่เส้นตรง)
  const BALLISTICS = {
    // life เผื่อไว้นานพอให้กระสุนที่ยิงพลาดร่วงพ้นแนวเรือและแตกเป็นควัน (ไม่หายกลางอากาศ)
    side: { speed: 29.0, vy: 5.2, g: 14.0, life: 1.65 },
    bow: { speed: 38.0, vy: 3.0, g: 11.0, life: 1.5 }
  };

  // การกดยิงค้างเพื่อชาร์จ: ยิ่งอัดนาน ยิ่งไกล/แรงขึ้น และมีจังหวะ PERFECT (แสงปิ๊งที่เรือ)
  // ถ้าปล่อยในหน้าต่าง perfectStart..perfectEnd กระสุนจะไวขึ้นและแรงขึ้นอีก
  const CHARGE = {
    side: {
      full: 1.0, perfectStart: 0.68, perfectEnd: 0.88,
      speedMul: 1.36, dmgMul: 1.5, vyMul: 1.08,
      perfectSpeed: 1.25, perfectDmg: 1.32
    },
    bow: {
      full: 0.62, perfectStart: 0.42, perfectEnd: 0.56,
      speedMul: 1.28, dmgMul: 1.7, vyMul: 1.08,
      perfectSpeed: 1.22, perfectDmg: 1.3
    }
  };

  /* ── กระสุน 4 ชนิด ──────────────────────────────────────── */

  const AMMO = [
    {
      id: 'standard', key: '1', name: 'STANDARD', th: 'กระสุนเหล็ก',
      desc: 'ดาเมจเต็ม · ไม่มีสถานะพิเศษ', short: 'ดาเมจเต็ม',
      dmgMul: 1.0, status: null, dur: 0, color: '#ffe6bd'
    },
    {
      id: 'incendiary', key: '2', name: 'INCENDIARY', th: 'กระสุนเพลิง',
      desc: 'ดาเมจ -15% · ติด Burn 4 วิ (ไฟไหม้ต่อเนื่อง)', short: 'Burn 4 วิ',
      dmgMul: 0.86, status: 'burn', dur: 4.0, color: '#ff7b2a'
    },
    {
      id: 'tar', key: '3', name: 'TAR SHOT', th: 'กระสุนน้ำมันดิน',
      desc: 'ดาเมจ -15% · ติด Slow 3.5 วิ (ช้าลง 45%)', short: 'Slow 3.5 วิ',
      dmgMul: 0.86, status: 'slow', dur: 3.5, color: '#a678e8'
    },
    {
      id: 'marker', key: '4', name: 'MARKER', th: 'กระสุนหมายเป้า',
      desc: 'ดาเมจ -25% · ติด Mark 5 วิ (โดนยิงแรงขึ้น 35%)', short: 'Mark 5 วิ',
      dmgMul: 0.76, status: 'mark', dur: 5.0, color: '#6fe4ff'
    }
  ];

  const STATUS_INFO = {
    burn: { name: 'BURN', th: 'ไฟไหม้', color: '#ff7a2e' },
    slow: { name: 'SLOW', th: 'หน่วง', color: '#a678e8' },
    mark: { name: 'MARKED', th: 'ถูกหมายเป้า', color: '#58d8ff' }
  };

  /* ── เรือ 3 ลำ ──────────────────────────────────────────── */

  const CLASSES = {
    mail: {
      id: 'mail', name: 'Aeropostale', th: 'เรือไปรษณีย์', en: 'POSTAL CRUISER', glyph: '✉',
      tag: 'สมดุล · คล่องตัว · รีโหลดไว',
      hp: 164, maxSpeed: 4.4, accel: 2.35, turnAccel: 5.1, turnDamp: 2.7, maxTurn: 1.62,
      broadsideDmg: 8.5, bowDmg: 3.4,
      reloadSide: 2.75, reloadBow: 0.9, reloadMul: 0.90,
      cannonMul: 1.0, bowMul: 1.0, ramMul: 1.0,
      immunity: 'mark',
      passiveText: 'Reload เร็วขึ้น 10% · กันสถานะ Mark',
      skillId: 'express', skillName: 'EXPRESS MAIL', skillTh: 'ไปรษณีย์ด่วน',
      skillDesc: '5 วิ: reload เร็วขึ้น ~2.4 เท่า และดาเมจปืนใหญ่ +25%',
      skillShort: 'RELOAD เร็ว ×2.4 · ปืนใหญ่ +25%',
      skillCd: 13.0, skillDur: 5.0,
      bars: { hp: 3, speed: 4, guns: 3, ram: 2, turn: 5 }
    },
    merry: {
      id: 'merry', name: 'Going Merry', th: 'เรือโจรสลัดหมวกฟาง', en: 'JOYFUL CARAVEL', glyph: '♈',
      tag: 'สดใส · ชนหัวเรือแรง · กันเพลิง',
      hp: 196, maxSpeed: 3.95, accel: 2.05, turnAccel: 3.9, turnDamp: 2.6, maxTurn: 1.36,
      broadsideDmg: 8.5, bowDmg: 3.1,
      reloadSide: 2.9, reloadBow: 0.98, reloadMul: 1.0,
      cannonMul: 0.98, bowMul: 1.0, ramMul: 1.28,
      immunity: 'burn',
      passiveText: 'HP 196 · ชนหัวเรือแรง +28% · กันสถานะ Burn',
      skillId: 'ram', skillName: 'MERRY RAM', skillTh: 'แกะพุ่งชน',
      skillDesc: '4 วิ: ดาเมจชน ×1.6 · รับดาเมจลด 25% · ล้างและกันทุกสถานะ +Boost 35',
      skillShort: 'ชนแรง ×1.6 · กันดาเมจ 25% · ล้างสถานะ',
      skillCd: 16.0, skillDur: 4.0,
      bars: { hp: 5, speed: 3, guns: 2, ram: 5, turn: 3 }
    },
    pearl: {
      id: 'pearl', name: 'Black Pearl', th: 'เรือโจรสลัดต้องคำสาป', en: 'CURSED GALLEON', glyph: '☠',
      tag: 'เรือในตำนาน · คำสาปกระสุน · ป้อมครบเครื่อง',
      hp: 172, maxSpeed: 4.15, accel: 2.2, turnAccel: 4.5, turnDamp: 2.7, maxTurn: 1.50,
      broadsideDmg: 8.85, bowDmg: 3.35,
      reloadSide: 2.72, reloadBow: 0.94, reloadMul: 0.96,
      cannonMul: 1.03, bowMul: 1.0, ramMul: 1.05,
      immunity: 'slow',
      passiveText: 'HP 172 · ปืนใหญ่ +3% · กันสถานะ Slow',
      skillId: 'curse', skillName: 'CURSED TIDE', skillTh: 'คลื่นคำสาป',
      skillDesc: '5 วิ: reload เร็วขึ้น ~1.45 เท่า · ดาเมจปืนใหญ่และหัวเรือ +18% · กระสุนทุกนัดติด Slow และ Mark',
      skillShort: 'คำสาป Slow + Mark · reload เร็วขึ้น',
      skillCd: 15.0, skillDur: 5.0,
      bars: { hp: 3, speed: 4, guns: 4, ram: 3, turn: 4 }
    },
    dutchman: {
      id: 'dutchman', name: 'Flying Dutchman', th: 'เรือผีสิงแห่งท้องทะเล', en: 'SPECTRAL DREADNOUGHT', glyph: '♆',
      tag: 'เรือผีสิง · ราตรีผีสิง · คำสาปอกาธา',
      hp: 190, maxSpeed: 4.0, accel: 2.15, turnAccel: 4.2, turnDamp: 2.65, maxTurn: 1.42,
      broadsideDmg: 8.95, bowDmg: 3.45,
      reloadSide: 2.82, reloadBow: 0.95, reloadMul: 0.95,
      cannonMul: 1.04, bowMul: 1.0, ramMul: 1.06,
      immunity: 'burn',
      passiveText: 'HP 190 · ปืนใหญ่ +4% · กันสถานะ Burn · อยู่ในสนาม → ท้องฟ้าเป็นราตรีผีสิง',
      skillId: 'maelstrom', skillName: 'ABYSSAL TIDE', skillTh: 'วังวนนรก',
      skillDesc: '5.5 วิ: reload เร็วขึ้น ~1.6 เท่า · ปืนใหญ่ +20% · กระสุนทุกนัดติด Slow 2.4 วิ และ Burn 2.4 วิ',
      skillShort: 'คำสาป Slow + Burn · reload เร็วขึ้น',
      skillCd: 16.0, skillDur: 5.5,
      bars: { hp: 4, speed: 4, guns: 5, ram: 3, turn: 3 }
    },
    dutchie: {
      id: 'dutchie', name: 'Flying Dutchman SpongeBob', th: 'เรือผีสิงฟองน้ำสั้นป้อม', en: 'TOON GHOST GALLEON', glyph: '👻',
      tag: 'เรือผีสิงการ์ตูน · สั้นป้อมคล่องตัว · ราตรีผีสิง · วังวนฟองผี',
      hp: 204, maxSpeed: 3.85, accel: 2.3, turnAccel: 4.8, turnDamp: 2.75, maxTurn: 1.58,
      broadsideDmg: 9.1, bowDmg: 3.3,
      reloadSide: 2.9, reloadBow: 0.98, reloadMul: 0.95,
      cannonMul: 1.05, bowMul: 1.0, ramMul: 1.14,
      immunity: 'burn',
      passiveText: 'HP 204 · ปืนใหญ่ +5% · ชนหัวเรือ +14% · กันสถานะ Burn · อยู่ในสนาม → ราตรีผีสิง',
      skillId: 'maelstrom', skillName: 'BUBBLE TIDE', skillTh: 'วังวนฟองผี',
      skillDesc: '5.2 วิ: reload เร็วขึ้น ~1.6 เท่า · ปืนใหญ่และหัวเรือ +20% · กระสุนทุกนัดติด Slow 2.4 วิ และ Burn 2.4 วิ',
      skillShort: 'คำสาป Slow + Burn · reload เร็วขึ้น',
      skillCd: 15.5, skillDur: 5.2,
      bars: { hp: 5, speed: 3, guns: 5, ram: 4, turn: 4 }
    }
  };
  const CLASS_ORDER = ['mail', 'merry', 'pearl', 'dutchman', 'dutchie'];

  /* ── ธีมสีของแต่ละเรือ (ส่งให้ ship.js / renderer) ───────── */

  const LOOKS = {
    mail: {
      hullTint: [1.0, 0.98, 0.96],
      sail: { c: '#f6e8cc', d: '#ecd8b6', o: '#d26133', O: '#e1753f', p: '#70437b', r: '#94704e', g: '#e8b468' },
      flags: { o: '#e0763f', c: '#f4e5c8', O: '#e1753f', p: '#70437b' },
      glow: '#ffb162'
    },
    // Going Merry uses its own dedicated hand-sculpted model (js/goingmerry.js).
    merry: {
      model: 'merry',
      hullTint: [1.0, 1.0, 1.0],
      sail: { c: '#f7efdd', d: '#ebdec4', o: '#d94e36', O: '#eb6547', p: '#5ba743', r: '#e4cca5', g: '#ffd27d' },
      flags: { o: '#191920', c: '#f5eddc', O: '#282832', p: '#f1bd4b' },
      glow: '#ffb25d',
      // soft cloud-like wisps from the little stern cloud-screw pods
      steam: '#fffaf2', steamEnd: '#ffd7c4', steamRate: 0.8, steamSize: 0.9, steamAlpha: 0.85,
      wake: '#fff7ea', wakeEnd: '#ffd9c9',
      boostWake: '#fff4e0', boostWakeEnd: '#ffcfae'
    },
    corsair: {
      hullTint: [0.66, 0.53, 0.64],
      sail: { c: '#3a283f', d: '#2f2034', o: '#d24c31', O: '#ea653d', p: '#e3ad55', r: '#221726', g: '#e9bb69' },
      flags: { o: '#d24c31', c: '#e3ad55', O: '#ea653d', p: '#2f2034' },
      glow: '#ff8b4a'
    },
    // The Black Pearl uses its own dedicated hand-sculpted model (js/blackpearl.js).
    pearl: {
      model: 'pearl',
      hullTint: [1.0, 1.0, 1.0],
      sail: { c: '#282531', d: '#1f1d27', o: '#423b46', O: '#36313c', p: '#a89a84', r: '#31262b', g: '#cbbca2' },
      flags: { o: '#19171e', c: '#e9dcc2', O: '#25222b', p: '#c4b499' },
      glow: '#ffb25d',
      // cool ghost-fire mist & contrails for the cursed thrusters (lighter wisps than boiler steam)
      steam: '#c4f4ee', steamEnd: '#628bd3', steamRate: 0.62, steamSize: 0.82, steamAlpha: 0.62,
      wake: '#d8fbf6', wakeEnd: '#8fc2ec',
      boostWake: '#c9f8ff', boostWakeEnd: '#7fdcff'
    },
    // The Flying Dutchman is the Sculta-sculpted ghost galleon (js/dutchman.js + js/dutchman_model.js).
    dutchman: {
      model: 'dutchman',
      hullTint: [1.1, 1.14, 1.08],
      sail: { c: '#2f4c48', d: '#233a38', o: '#2f6b58', O: '#3f8f6e', p: '#8fae8e', r: '#3b3327', g: '#7dffbe' },
      flags: { o: '#13201e', c: '#9dffcb', O: '#1b302c', p: '#57e8a6' },
      glow: '#7dffbe',
      // pallid spectral mist, emerald wake and ghost-fire boost
      steam: '#9dffd0', steamEnd: '#1d6f62', steamRate: 0.82, steamSize: 0.9, steamAlpha: 0.62,
      wake: '#a8ffd9', wakeEnd: '#237f72',
      boostWake: '#b8ffe2', boostWakeEnd: '#45ffc2'
    },
    // Flying Dutchman SpongeBob is the short, chubby cartoon ghost ship built 100% in code (js/dutchie.js).
    dutchie: {
      model: 'dutchie',
      hullTint: [1.04, 1.08, 1.0],
      sail: { c: '#a8e23c', d: '#7fbf2a', o: '#3a6b2a', O: '#5a9a34', p: '#2b5a3a', r: '#b08a41', g: '#d6ff68' },
      flags: { o: '#143829', c: '#d6ff68', O: '#1f4f3a', p: '#b7ff3a' },
      glow: '#c6ff48',
      // bright lime ghost-fire mist, swamp-green wake and neon boost
      steam: '#d8ff7a', steamEnd: '#3a8a3a', steamRate: 0.84, steamSize: 0.86, steamAlpha: 0.6,
      wake: '#d4ff7c', wakeEnd: '#3f8f3f',
      boostWake: '#e6ff9a', boostWakeEnd: '#9dff3a'
    }
  };

  /* ── ข้อความบอลลูนอารมณ์ (main.js เลือกแบบสุ่ม) ────────── */

  const LINES = {
    start: ["LET'S DANCE!", 'EN GARDE!', "MAIL'S HERE!", "YOU'RE LATE!"],
    broadside: ['FIRE!', 'BOOM!', 'EAT LEAD!', 'TAKE THAT!', 'BROADSIDE!', 'SAY HELLO!'],
    bow: ['PING!', 'POW!', 'PEEKABOO!'],
    hit: ['DIRECT HIT!', 'BULLSEYE!', 'GOTCHA!', 'KA-BOOM!'],
    hurt: ['ARRGH!', 'OOF!', 'HEY!', 'NOT THE HULL!', 'OUCH!'],
    burn: ["I'M BURNING!", 'HOT HOT HOT!', 'FIRE!', 'MY SAILS!'],
    slow: ['SO... SLOW...', 'TAR?! NO!', 'STUCK!'],
    mark: ['MARKED?!', 'OH NO.', 'TARGET PRACTICE!'],
    immune: ['IMMUNE!', 'NO EFFECT!', 'HA! NOPE!'],
    boost: ['ZOOM!', 'CATCH ME!', 'WHOOSH!', 'TOO SLOW!'],
    evade: ['MISSED ME!', 'NICE TRY!', 'SWOOSH!'],
    ram: ['MERRY RAM!', 'OUTTA MY WAY!', 'FULL SAIL AHEAD!'],
    rammed: ['HEY! WATCH IT!', 'OOF! MY RIBS!', 'CHEAP SHOT!'],
    skill_mail: ['SPECIAL DELIVERY!', 'EXPRESS MAIL!'],
    skill_merry: ['MERRY RAM!', 'HERE WE GO!', 'ALL ABOARD!'],
    skill_pearl: ['CURSED TIDE!', 'FEEL THE CURSE!', 'ABYSS TAKE YOU!'],
    skill_dutchman: ['ABYSSAL TIDE!', 'THE DEEP HUNGERS!', 'NO ESCAPE!'],
    skill_dutchie: ['BUBBLE TIDE!', 'GHOSTLY GIGGLE!', 'SPONGE-SPECTRAL SWEEP!', 'FEEL THE BUBBLES!'],
    low: ["I'M TOO YOUNG TO SINK!", 'NOT LIKE THIS!', 'IS THAT SMOKE?!'],
    kill: ['RETURN TO SENDER!', 'SPECIAL DELIVERY!', 'AIR MAIL WINS!'],
    dead: ['BLAARGH!', 'CURSE YOU, POSTMAN!', 'AAAAAH!']
  };

  /* ── ตัวช่วย math ───────────────────────────────────────── */

  function wrapAngle(a) {
    a = (a + PI) % TAU;
    if (a < 0) a += TAU;
    return a - PI;
  }
  function headingOfDir(dx, dz) { return Math.atan2(-dz, dx); }
  function fwdOf(s) { return [Math.cos(s.hdg), -Math.sin(s.hdg)]; }
  function stbOf(s) { return [Math.sin(s.hdg), Math.cos(s.hdg)]; }
  function rndRange(a, b) { return a + Math.random() * (b - a); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  /* ── ตัวช่วยการชาร์จกระสุน (ใช้ทั้งใน sim และ UI พรีวิว) ─── */

  function chargeMult(kind, ch) {
    const d = CHARGE[kind] || CHARGE.side;
    if (!ch) return { speed: 1, dmg: 1, vy: 1, c: 0, perfect: false };
    const c = clamp(ch.c || 0, 0, 1);
    let speed = lerp(1, d.speedMul, c);
    let dmg = lerp(1, d.dmgMul, c);
    const vy = lerp(1, d.vyMul, c);
    if (ch.perfect) { speed *= d.perfectSpeed; dmg *= d.perfectDmg; }
    return { speed, dmg, vy, c, perfect: !!ch.perfect };
  }

  function shotHitsTarget(px, py, pz, target) {
    if (!target || !target.alive) return false;
    if (py < target.y - 1.4 || py > target.y + 4.0) return false;
    const f = fwdOf(target), sb = stbOf(target);
    const cx = target.x + f[0] * 0.35, cz = target.z + f[1] * 0.35;
    const dx = px - cx, dz = pz - cz;
    const lx = dx * f[0] + dz * f[1], lz = dx * sb[0] + dz * sb[1];
    const a = 4.5, b = 1.95;
    return (lx * lx) / (a * a) + (lz * lz) / (b * b) <= 1;
  }

  // พรีวิววิถีกระสุนสำหรับลูกศรชี้จุดกระทบ (ใช้สูตรเดียวกับกระสุนจริง)
  // target: เรือลำเดียว หรือ array ของเรือศัตรูทุกลำ — ถ้าวิถีตัดลำใดลำหนึ่ง จุดสิ้นสุดจะเป็นจุดกระทบที่เรือลำนั้น
  function predictShot(s, key, side, t, target) {
    const targets = Array.isArray(target) ? target : (target ? [target] : []);
    const isBow = key === 'bow';
    const params = CHARGE[isBow ? 'bow' : 'side'];
    const c = clamp(t / params.full, 0, 1);
    const inWindow = t >= params.perfectStart && t <= params.perfectEnd;
    const mult = chargeMult(isBow ? 'bow' : 'side', { c, perfect: inWindow });
    const b = isBow ? BALLISTICS.bow : BALLISTICS.side;
    const f = fwdOf(s), sb = stbOf(s);
    let x0, y0, z0, vx, vz;
    if (isBow) {
      x0 = s.x + f[0] * 5.35;
      z0 = s.z + f[1] * 5.35;
      y0 = s.y + 1.15;
      const sp = (b.speed + 0.75) * mult.speed;
      vx = f[0] * sp + s.vx * 0.4;
      vz = f[1] * sp + s.vz * 0.4;
    } else {
      x0 = s.x + f[0] * 0.25 + sb[0] * 1.16 * side;
      z0 = s.z + f[1] * 0.25 + sb[1] * 1.16 * side;
      y0 = s.y + 0.35;
      const sp = (b.speed + 0.7) * mult.speed;
      vx = sb[0] * side * sp + s.vx * 0.28;
      vz = sb[1] * side * sp + s.vz * 0.28;
    }
    let vy = (b.vy + (isBow ? 0.15 : 0.225)) * mult.vy;
    let x = x0, y = y0, z = z0;
    const pts = [x0, y0, z0];
    const step = 1 / 60;
    const planeY = FLIGHT_Y - 0.5;
    const maxT = Math.min(isBow ? BALLISTICS.bow.life : BALLISTICS.side.life, 1.55);
    let nextSample = 0.045, hx = x0, hy = y0, hz = z0, hitTarget = false;
    for (let i = 0; i < 120; i++) {
      vy -= b.g * step;
      y += vy * step; x += vx * step; z += vz * step;
      const tt = (i + 1) * step;
      hx = x; hy = y; hz = z;
      let struck = false;
      for (let ti = 0; ti < targets.length; ti++) {
        const tg = targets[ti];
        if (tg && tg.alive && tg !== s && shotHitsTarget(x, y, z, tg)) { struck = true; break; }
      }
      if (struck) { hitTarget = true; pts.push(x, y, z); break; }
      if (tt >= nextSample) { pts.push(x, y, z); nextSample += 0.045; }
      if ((y <= planeY && vy < 0) || y < FLIGHT_Y - 4.3 || tt >= maxT) break;
    }
    pts.push(hx, hy, hz);
    return { x: hx, y: hy, z: hz, pts, t, c, inWindow, perfect: inWindow, speed: mult.speed, hitTarget };
  }

  /* ── สร้างสถานะเรือ ─────────────────────────────────────── */

  function createShipState(classId, side) {
    const def = CLASSES[classId] || CLASSES.mail;
    return {
      def, classId, side,
      x: 0, z: 0, y: FLIGHT_Y, hdg: 0, angVel: 0, vx: 0, vz: 0,
      throttleSm: 0, baseX: 0, baseZ: 0, baseHdg: 0,
      hp: def.hp, maxHp: def.hp,
      alive: true, dying: false, gone: false,
      sinkT: 0, sinkDrop: 0, sinkVy: 0, sinkRollDir: 1, sinkBoomT: 0, sinkPitch: 0,
      rollVis: 0, pitchVis: 0, flash: 0, bobPhase: side === 'player' ? 0.3 : 2.2,
      boostEnergy: 100, boostTimer: 0, boostCd: 0, boostDelay: 0, boosting: false,
      status: { burn: 0, slow: 0, mark: 0 },
      burnTick: 0, burnSource: null, lowWarned: false, lowBubbleT: 0,
      guns: { port: 0, star: 0, bow: 0 },
      charge: {
        port: { down: false, active: false, t: 0, pinged: false },
        star: { down: false, active: false, t: 0, pinged: false },
        bow: { down: false, active: false, t: 0, pinged: false }
      },
      ammo: 0, ammoSwitchCd: 0,
      skillCd: 0, buff: { id: null, time: 0 },
      ramCd: 0, lastHitBy: null, lastFireT: -99, boundaryT: 0, lastBoundaryBubble: -9,
      stats: { dealt: 0, taken: 0, shots: 0, hits: 0, rams: 0, skills: 0, boosts: 0 },
      ai: null,
      visual: null
    };
  }

  function initAIState(s) {
    s.ai = {
      state: 'jockey', stateT: 0, side: s.side === 'player' ? 1 : -1, sideT: 1.2 + Math.random(),
      ammoT: 3.5 + Math.random() * 3.0, ramThinkT: 3.6 + Math.random() * 2.4, skillThinkT: 0.5,
      evadeSign: 1, lastEvade: -9, startDelay: 0.45
    };
  }

  function createSimulation() {
    const game = {
      ships: [createShipState('mail', 'player'), createShipState('merry', 'enemy')],
      projectiles: [],
      events: [],
      time: 0, roundTime: 0,
      over: false, winner: null, loser: null, overT: 0,
      arenaR: ARENA_R
    };

    // กระจายเรือทุกลำรอบวงกลม (หันหัวเข้าหาศูนย์กลาง) — รองรับ 2–5 ลำ
    function placeShips(list, opts) {
      const n = list.length;
      const attract = !!(opts && opts.attract);
      const r = ARENA_R * (attract ? 0.3 : (n <= 2 ? 0.36 : 0.42));
      const startAng = -0.42;
      for (let i = 0; i < n; i++) {
        const s = list[i];
        const a = startAng + (i / n) * TAU;
        s.x = Math.cos(a) * r;
        s.z = Math.sin(a) * r;
        s.hdg = headingOfDir(-s.x, -s.z); // ชี้เข้าหาศูนย์กลางสนาม
        s.baseX = s.x; s.baseZ = s.z; s.baseHdg = s.hdg;
        s.y = FLIGHT_Y;
      }
    }

    function resetRoster(classes) {
      const src = Array.isArray(classes) && classes.length ? classes : ['mail', 'merry'];
      const n = clamp(src.length, 2, MAX_SHIPS);
      const list = [];
      for (let i = 0; i < n; i++) {
        const cls = CLASSES[src[i]] ? src[i] : (i === 0 ? 'mail' : 'merry');
        list.push(createShipState(cls, i === 0 ? 'player' : 'enemy'));
      }
      game.ships = list;
      placeShips(list);
      for (const s of list) initAIState(s);
      game.projectiles.length = 0;
      game.events.length = 0;
      game.time = 0; game.roundTime = 0; game.over = false; game.winner = null; game.loser = null; game.overT = 0;
    }

    // โหมด 1v1 เดิม (ผู้เล่น + AI/ศัตรู) — ใช้ต่อในโหมดเล่นกับ AI และเป็นค่าตั้งต้น
    function reset(playerClass, enemyClass) {
      resetRoster([playerClass, enemyClass]);
    }

    /* ── event helper ─────────────────────────────────────── */
    function emit(type, data) {
      game.events.push(Object.assign({ type }, data || {}));
    }

    /* ── status / damage / skill / boost ──────────────────── */

    function applyStatus(s, status, dur, source) {
      if (!s.alive) return false;
      if (s.def.immunity === status || s.buff.id === 'ram') {
        emit('immune', { ship: s, status, source });
        return false;
      }
      s.status[status] = Math.max(s.status[status], dur);
      if (status === 'burn') {
        s.burnTick = Math.min(s.burnTick > 0 ? s.burnTick : 0.4, 0.4);
        if (source) s.burnSource = source;
      }
      emit('statusApplied', { ship: s, status, dur, source });
      return true;
    }

    function startSinking(s, attacker, cause) {
      if (s.dying) return;
      s.alive = false; s.dying = true; s.hp = 0;
      s.sinkT = 0; s.sinkDrop = 0; s.sinkVy = 1.5; s.sinkBoomT = 0.12;
      s.sinkRollDir = Math.random() < 0.5 ? -1 : 1;
      s.sinkPitch = 0;
      s.buff.id = null; s.buff.time = 0;
      s.boostTimer = 0; s.boosting = false;
      s.status.burn = 0; s.status.slow = 0; s.status.mark = 0;
      if (s.visual && AM.setSailsOpen) AM.setSailsOpen(s.visual, false);
      emit('sinkStart', { ship: s, attacker, cause });
      if (!game.over) {
        // จบรอบเมื่อเหลือเรือที่ยังบินอยู่ ≤ 1 ลำ (โหมด 2 ลำ = อีกฝ่ายชนะทันที; 5 คน = ลำสุดท้ายที่รอดชนะ)
        let standing = null, aliveCount = 0;
        for (const o of game.ships) { if (o.alive) { standing = o; aliveCount++; } }
        if (aliveCount <= 1) {
          game.over = true; game.overT = 0;
          game.loser = s;
          game.winner = aliveCount === 1 ? standing : null; // null = จมพร้อมกัน (เสมอ)
          emit('roundOver', { winner: game.winner, loser: s });
        }
      }
    }

    function applyDamage(s, raw, cause, attacker, opts) {
      opts = opts || {};
      if (!s.alive) return 0;
      let dmg = raw;
      if (!opts.noMark && s.status.mark > 0) dmg *= 1.35;
      if (s.buff.id === 'ram') dmg *= 0.75;
      const final = Math.max(1, Math.round(dmg));
      s.hp = Math.max(0, s.hp - final);
      s.flash = 1;
      s.stats.taken += final;
      if (attacker) {
        attacker.stats.dealt += final;
        s.lastHitBy = attacker;
        if (cause === 'burn') s.burnSource = attacker;
      }
      if (!s.lowWarned && s.hp > 0 && s.hp / s.maxHp <= 0.34) {
        s.lowWarned = true;
        emit('lowHp', { ship: s });
      }
      if (s.hp <= 0) startSinking(s, attacker, cause);
      return final;
    }

    function tryBoost(s) {
      if (!s.alive) return false;
      if (s.boostTimer > 0 || s.boostCd > 0 || s.boostEnergy < 40) {
        if ((s === game.ships[0] || s._mpHuman) && !s._auto) emit('boostDenied', { ship: s, energy: s.boostEnergy });
        return false;
      }
      s.boostEnergy -= 40;
      s.boostTimer = 0.9; s.boostCd = 0.25; s.boostDelay = 1.5; s.boosting = true;
      const f = fwdOf(s);
      s.vx += f[0] * 1.05; s.vz += f[1] * 1.05;
      s.stats.boosts++;
      emit('boost', { ship: s });
      return true;
    }

    function useSkill(s) {
      if (!s.alive) return false;
      if (s.skillCd > 0 || s.buff.time > 0) {
        if ((s === game.ships[0] || s._mpHuman) && !s._auto) emit('skillDenied', { ship: s });
        return false;
      }
      const id = s.def.skillId;
      s.buff.id = id; s.buff.time = s.def.skillDur;
      s.skillCd = s.def.skillCd;
      s.stats.skills++;
      if (id === 'ram') {
        s.status.burn = 0; s.status.slow = 0; s.status.mark = 0;
        s.boostEnergy = Math.min(100, s.boostEnergy + 35);
      }
      // ป้องกันการกดซ้ำในเฟรมเดียวจาก AI
      s._skillUsedAt = game.time;
      if (id === 'express' || id === 'curse' || id === 'maelstrom') {
        s.guns.port *= 0.45; s.guns.star *= 0.45; s.guns.bow *= 0.45;
      }
      emit('skill', { ship: s, id, name: s.def.skillName });
      return true;
    }

    function buffReloadMul(s) {
      let m = 1;
      if (s.buff.id === 'express') m *= 0.42;
      if (s.buff.id === 'curse') m *= 0.68;
      if (s.buff.id === 'maelstrom') m *= 0.62;
      return m;
    }

    /* ── guns + charge (กดยิงค้างเพื่อชาร์จ) ─────────────────── */

    function spawnProjectile(o) {
      game.projectiles.push({
        x: o.x, y: o.y, z: o.z, vx: o.vx, vy: o.vy || 0, vz: o.vz, g: o.g === undefined ? 10 : o.g,
        owner: o.owner, ammo: o.ammo, ammoIndex: o.ammoIndex, damage: o.damage,
        age: 0, life: o.life, radius: o.radius || 0.2, kind: o.kind || 'side',
        charge: o.charge || 0, perfect: !!o.perfect, curse: !!o.curse, ghost: !!o.ghost, trailT: 0
      });
    }

    function fireBroadsideSide(s, side, mult) {
      if (!mult) mult = chargeMult('side', null);
      const gunKey = side > 0 ? 'star' : 'port';
      const def = s.def;
      s.guns[gunKey] = Math.max(0.15, def.reloadSide * def.reloadMul * buffReloadMul(s));
      const ammoIdx = s.ammo;
      const ammo = AMMO[ammoIdx];
      const curseOn = s.buff.id === 'curse';
      const ghostOn = s.buff.id === 'maelstrom';
      const skillDmg = (s.buff.id === 'express' ? 1.25 : 1) * (curseOn ? 1.18 : 1) * (ghostOn ? 1.2 : 1);
      const shellDmg = def.broadsideDmg * def.cannonMul * ammo.dmgMul * skillDmg * mult.dmg;
      const f = fwdOf(s), sb = stbOf(s);
      const dx = sb[0] * side, dz = sb[1] * side;
      const xs = [-0.92, 0.25, 1.4];
      for (let i = 0; i < xs.length; i++) {
        const off = xs[i] + (i === 1 ? 0.1 : 0);
        const spread = (Math.random() - 0.5) * 0.075;
        const cs = Math.cos(spread), sn = Math.sin(spread);
        const pdx = dx * cs - dz * sn, pdz = dx * sn + dz * cs;
        const sideOff = 1.16 * side;
        const px = s.x + f[0] * off + sb[0] * sideOff;
        const pz = s.z + f[1] * off + sb[1] * sideOff;
        const speed = (BALLISTICS.side.speed + Math.random() * 1.4) * mult.speed;
        spawnProjectile({
          x: px, y: s.y + 0.35, z: pz,
          vx: pdx * speed + s.vx * 0.28, vz: pdz * speed + s.vz * 0.28,
          vy: (BALLISTICS.side.vy + Math.random() * 0.45) * mult.vy, g: BALLISTICS.side.g,
          owner: s, ammo, ammoIndex: ammoIdx, damage: shellDmg, life: BALLISTICS.side.life, radius: 0.22, kind: 'side',
          charge: mult.c, perfect: mult.perfect, curse: curseOn, ghost: ghostOn
        });
      }
      // แรงสะท้อนถอยหลัง (กระสุนชาร์จแรงจะถอยหลังมากกว่าเล็กน้อย)
      const kick = 0.42 * (0.85 + mult.c * 0.35 + (mult.perfect ? 0.25 : 0));
      s.vx -= dx * kick; s.vz -= dz * kick;
      s.stats.shots += 3;
      s.lastFireT = game.time;
      emit('fireBroadside', {
        ship: s, side, ammo: ammo.id, count: 3,
        charge: mult.c, perfect: mult.perfect
      });
    }

    function tryFireBroadside(s, side, ch) {
      const key = side > 0 ? 'star' : 'port';
      if (s.guns[key] > 0.001) return false;
      fireBroadsideSide(s, side, chargeMult('side', ch));
      return true;
    }

    function tryFireBow(s, ch) {
      if (s.guns.bow > 0.001) return false;
      const mult = chargeMult('bow', ch);
      const def = s.def;
      s.guns.bow = Math.max(0.12, def.reloadBow * def.reloadMul * buffReloadMul(s));
      const ammoIdx = s.ammo;
      const ammo = AMMO[ammoIdx];
      const curseOn = s.buff.id === 'curse';
      const ghostOn = s.buff.id === 'maelstrom';
      const dmg = def.bowDmg * def.bowMul * ammo.dmgMul * (s.buff.id === 'express' ? 1.1 : 1) * (curseOn ? 1.18 : 1) * (ghostOn ? 1.2 : 1) * mult.dmg;
      const f = fwdOf(s);
      const spread = (Math.random() - 0.5) * 0.05;
      const cs = Math.cos(spread), sn = Math.sin(spread);
      const dx = f[0] * cs - f[1] * sn, dz = f[0] * sn + f[1] * cs;
      const bSpeed = (BALLISTICS.bow.speed + Math.random() * 1.5) * mult.speed;
      spawnProjectile({
        x: s.x + f[0] * 5.15 + dx * 0.2, y: s.y + 1.15, z: s.z + f[1] * 5.15 + dz * 0.2,
        vx: dx * bSpeed + s.vx * 0.4, vz: dz * bSpeed + s.vz * 0.4,
        vy: (BALLISTICS.bow.vy + Math.random() * 0.3) * mult.vy, g: BALLISTICS.bow.g,
        owner: s, ammo, ammoIndex: ammoIdx, damage: dmg, life: BALLISTICS.bow.life, radius: 0.17, kind: 'bow',
        charge: mult.c, perfect: mult.perfect, curse: curseOn, ghost: ghostOn
      });
      s.vx -= f[0] * 0.14; s.vz -= f[1] * 0.14;
      s.stats.shots += 1;
      s.lastFireT = game.time;
      emit('fireBow', { ship: s, ammo: ammo.id, charge: mult.c, perfect: mult.perfect });
      return true;
    }

    function cancelCharge(s) {
      if (!s.charge) return;
      for (const k of ['port', 'star', 'bow']) {
        const c = s.charge[k];
        c.down = false; c.active = false; c.t = 0; c.pinged = false;
      }
    }

    // ตรรกะกดค้าง: เริ่มชาร์จตอนกด → สะสมเวลา → emit chargePing ตอนเข้า PERFECT → ปล่อยเพื่อยิง
    function handleCharge(s, ctrl, dt) {
      const keys = [['port', !!ctrl.firePort, -1], ['star', !!ctrl.fireStar, 1], ['bow', !!ctrl.fireBow, 0]];
      for (let i = 0; i < keys.length; i++) {
        const key = keys[i][0], down = keys[i][1], side = keys[i][2];
        const c = s.charge[key];
        const params = CHARGE[key === 'bow' ? 'bow' : 'side'];
        if (down) {
          if (!c.down) {
            c.down = true;
            if (s.guns[key] <= 0.001) {
              c.active = true; c.t = 0; c.pinged = false;
              emit('chargeStart', { ship: s, key, side });
            } else {
              // ปืนยังไม่มีกระสุน (กำลังรีโหลด): แจ้งเตือน + เสียง ต้องรอให้พร้อมแล้วกดยิงใหม่
              emit('fireDenied', { ship: s, key, side, remaining: s.guns[key] });
            }
          } else if (c.active) {
            c.t = Math.min(params.full, c.t + dt);
            if (!c.pinged && c.t >= params.perfectStart) {
              c.pinged = true;
              emit('chargePing', { ship: s, key, side });
            }
          }
        } else if (c.down) {
          c.down = false;
          if (c.active) {
            c.active = false;
            const t = c.t;
            c.t = 0;
            const cc = clamp(t / params.full, 0, 1);
            const perfect = t >= params.perfectStart && t <= params.perfectEnd + 1e-4;
            const ch = (cc > 0.04 || perfect) ? { c: cc, perfect } : null;
            if (key === 'bow') tryFireBow(s, ch);
            else tryFireBroadside(s, side, ch);
          }
        }
      }
    }

    /* ── ฟิสิกส์การบิน ─────────────────────────────────────── */

    function updateFlight(s, ctrl, dt) {
      const def = s.def;
      // timers
      s.boostCd = Math.max(0, s.boostCd - dt);
      s.ammoSwitchCd = Math.max(0, s.ammoSwitchCd - dt);
      s.ramCd = Math.max(0, s.ramCd - dt);
      s.flash = Math.max(0, s.flash - dt * 4.2);
      if (s.skillCd > 0) s.skillCd = Math.max(0, s.skillCd - dt);
      if (s.buff.time > 0) {
        s.buff.time -= dt;
        if (s.buff.time <= 0) {
          s.buff.time = 0;
          emit('buffEnd', { ship: s, id: s.buff.id });
          s.buff.id = null;
        }
      }

      // statuses
      if (s.status.slow > 0) s.status.slow = Math.max(0, s.status.slow - dt);
      if (s.status.mark > 0) s.status.mark = Math.max(0, s.status.mark - dt);
      if (s.status.burn > 0) {
        s.status.burn -= dt;
        s.burnTick -= dt;
        if (s.burnTick <= 0) {
          s.burnTick += 0.6;
          const dealt = applyDamage(s, 2.8, 'burn', s.burnSource, { noMark: true });
          emit('dot', { ship: s, damage: dealt, kind: 'burn' });
        }
        if (s.status.burn < 0) s.status.burn = 0;
      }
      if (!s.alive) return;

      // edges
      if (ctrl.boost) tryBoost(s);
      if (ctrl.skill) useSkill(s);
      if (ctrl.ammo !== undefined && ctrl.ammo !== null && ctrl.ammo >= 0 && ctrl.ammo !== s.ammo && s.ammoSwitchCd <= 0) {
        s.ammo = ctrl.ammo;
        s.ammoSwitchCd = 0.22;
        emit('ammoSwitch', { ship: s, ammo: s.ammo });
      }

      // boost state
      if (s.boostTimer > 0) {
        s.boostTimer -= dt;
        s.boosting = s.boostTimer > 0;
        if (s.boostTimer <= 0) { s.boostTimer = 0; emit('boostEnd', { ship: s }); }
      } else {
        s.boosting = false;
      }
      if (!s.boosting) {
        if (s.boostDelay > 0) s.boostDelay -= dt;
        else s.boostEnergy = Math.min(100, s.boostEnergy + 13.5 * dt);
      }

      const slowOn = s.status.slow > 0;
      const steer = clamp(ctrl.steer || 0, -1, 1);
      const throttleIn = clamp(ctrl.throttle || 0, -1, 1);
      s.throttleSm = damp(s.throttleSm, throttleIn, 2.8, dt);

      const turnMul = (slowOn ? 0.72 : 1) * (s.buff.id === 'express' ? 1.07 : 1) * (s.boosting ? 1.16 : 1);
      s.angVel += steer * def.turnAccel * (slowOn ? 0.8 : 1) * dt;
      s.angVel *= Math.exp(-def.turnDamp * dt);
      const maxTurn = def.maxTurn * turnMul;
      s.angVel = clamp(s.angVel, -maxTurn, maxTurn);
      s.hdg += s.angVel * dt;

      const f = fwdOf(s);
      let targetSpeed = def.maxSpeed * SHIP_SPEED_SCALE * (1 + 0.30 * s.throttleSm) * (slowOn ? 0.55 : 1);
      if (s.boosting) targetSpeed *= (slowOn ? 1.42 : 1.95);
      if (s.buff.id === 'express') targetSpeed *= 1.06;
      const resp = def.accel * (s.boosting ? 1.25 : 1) * (slowOn ? 0.85 : 1);
      const k = 1 - Math.exp(-resp * dt);
      s.vx += (f[0] * targetSpeed - s.vx) * k;
      s.vz += (f[1] * targetSpeed - s.vz) * k;

      // ลมบรรยากาศพัดเบา ๆ (ปรับให้พอดีกับความเร็วเรือที่ลดลงครึ่งหนึ่ง)
      const windX = 0.11 * Math.sin(game.time * 0.45 + 0.4) + 0.05;
      const windZ = 0.10 * Math.cos(game.time * 0.37 + 1.0);
      s.vx += windX * dt; s.vz += windZ * dt;

      // ขอบสนาม
      const dc = Math.hypot(s.x, s.z);
      if (dc > ARENA_R) {
        const nx = s.x / dc, nz = s.z / dc;
        const outward = s.vx * nx + s.vz * nz;
        const excess = dc - ARENA_R;
        // ลมผลักกลับเข้าเขต
        s.vx -= nx * (2.8 + excess * 1.6) * dt * (1 + Math.min(2, excess));
        s.vz -= nz * (2.8 + excess * 1.6) * dt * (1 + Math.min(2, excess));
        if (outward > 0) { s.vx -= nx * outward * 0.45 * Math.min(1, dt * 4); s.vz -= nz * outward * 0.45 * Math.min(1, dt * 4); }
        if (!(s._auto) && (s === game.ships[0] || s._mpHuman) && game.time - s.lastBoundaryBubble > 2.2) {
          s.lastBoundaryBubble = game.time;
          emit('boundary', { ship: s });
        }
      }

      s.x += s.vx * dt; s.z += s.vz * dt;
      const dc2 = Math.hypot(s.x, s.z);
      if (dc2 > ARENA_R + 1.8) {
        const sc = (ARENA_R + 1.8) / dc2;
        s.x *= sc; s.z *= sc;
      }
      s.y = FLIGHT_Y + Math.sin(game.time * 1.35 + s.bobPhase) * 0.16;

      // ท่าทางที่มองเห็น: เอียงตามการเลี้ยว + ดันจมูกตามความเร่ง
      const bank = clamp(s.angVel * 0.23, -0.36, 0.36);
      const spd = Math.hypot(s.vx, s.vz);
      const fwdSpd = s.vx * f[0] + s.vz * f[1];
      let pitchT = clamp((targetSpeed - fwdSpd) * -0.018, -0.16, 0.12);
      if (s.boosting) pitchT -= 0.06;
      s.rollVis = damp(s.rollVis, bank, 5.0, dt);
      s.pitchVis = damp(s.pitchVis, pitchT, 3.6, dt);

      // ปืน
      for (const kk of ['port', 'star', 'bow']) if (s.guns[kk] > 0) s.guns[kk] = Math.max(0, s.guns[kk] - dt);
      if (ctrl.charge) {
        // ผู้เล่นกดค้างเพื่อชาร์จแล้วปล่อยยิง
        handleCharge(s, ctrl, dt);
      } else {
        // AI ยิงทันทีแบบเดิม
        if (ctrl.firePort) tryFireBroadside(s, -1);
        if (ctrl.fireStar) tryFireBroadside(s, 1);
        if (ctrl.fireBow) tryFireBow(s);
      }

      // ไฟไหม้: บับเบิลเป็นระยะ
      if (s.status.burn > 0) {
        s.lowBubbleT -= dt;
      }
    }

    /* ── กระสุนบิน & ชนเรือ ───────────────────────────────── */

    function ellipseHit(px, pz, target, pad) {
      const f = fwdOf(target), sb = stbOf(target);
      const cx = target.x + f[0] * 0.35, cz = target.z + f[1] * 0.35;
      const dx = px - cx, dz = pz - cz;
      const lx = dx * f[0] + dz * f[1];
      const lz = dx * sb[0] + dz * sb[1];
      const a = 4.45 + (pad || 0), b = 1.9 + (pad || 0);
      return (lx * lx) / (a * a) + (lz * lz) / (b * b) <= 1;
    }

    function updateProjectiles(dt) {
      const projs = game.projectiles;
      for (let i = projs.length - 1; i >= 0; i--) {
        const p = projs[i];
        p.age += dt;
        if (p.age >= p.life) { projs.splice(i, 1); continue; }
        // วิถีโค้ง: ความเร็วแนวตั้งลดลงตามแรงโน้มถ่วง
        p.vy -= p.g * dt;
        p.y += p.vy * dt;
        p.x += p.vx * dt; p.z += p.vz * dt;
        // กระสุนที่ยิงพลาดจะร่วงลงต่ำกว่าแนวเรือ → แตกเป็นควัน/ประกาย (ให้เห็นวิถีโค้งชัด)
        if (p.y < FLIGHT_Y - 4.3) {
          emit('shellDrop', { x: p.x, y: p.y, z: p.z, ammoIndex: p.ammoIndex, kind: p.kind });
          projs.splice(i, 1); continue;
        }
        if (Math.abs(p.x) > ARENA_R + 20 || Math.abs(p.z) > ARENA_R + 20) { projs.splice(i, 1); continue; }
        // โดนเรือลำใดก็ได้ที่ไม่ใช่เจ้าของกระสุน (free-for-all)
        let hitTarget = null;
        for (const cand of game.ships) {
          if (cand === p.owner || !cand.alive) continue;
          if (p.y < cand.y - 1.4 || p.y > cand.y + 4.0) continue;
          if (ellipseHit(p.x, p.z, cand, 0.05)) { hitTarget = cand; break; }
        }
        if (hitTarget) {
          const target = hitTarget;
          const ammo = p.ammo;
          const hitX = p.x, hitZ = p.z;
          const wasAlive = target.alive;
          const dmg = applyDamage(target, p.damage, ammo.id, p.owner, {});
          let applied = null;
          if (target.alive && ammo.status) {
            applied = applyStatus(target, ammo.status, ammo.dur, p.owner) ? ammo.status : null;
          }
          // CURSED TIDE (Black Pearl): every shell during the buff also curses Slow + Mark.
          // Thresholds keep a single 3-shell volley from firing duplicate status events on every pellet.
          if (target.alive && p.curse) {
            if (target.status.slow < 2.25) applyStatus(target, 'slow', 2.6, p.owner);
            if (target.status.mark < 2.75) applyStatus(target, 'mark', 3.2, p.owner);
          }
          // ABYSSAL TIDE (Flying Dutchman): every shell during the buff also drags targets into Slow + Burn.
          if (target.alive && p.ghost) {
            if (target.status.slow < 2.0) applyStatus(target, 'slow', 2.4, p.owner);
            if (target.status.burn < 1.7) applyStatus(target, 'burn', 2.4, p.owner);
          }
          p.owner.stats.hits++;
          emit('hit', {
            target, attacker: p.owner, damage: dmg, ammoId: ammo.id, ammoIndex: p.ammoIndex,
            status: applied, kind: p.kind, x: hitX, z: hitZ, y: p.y,
            fatal: wasAlive && !target.alive
          });
          projs.splice(i, 1);
        }
      }
    }

    /* ── การพุ่งชน ─────────────────────────────────────────── */

    function supportRadius(s, nx, nz) {
      const f = fwdOf(s), sb = stbOf(s);
      const df = f[0] * nx + f[1] * nz;
      const ds = sb[0] * nx + sb[1] * nz;
      const a = 4.0, b = 1.7;
      return Math.sqrt((a * df) * (a * df) + (b * ds) * (b * ds));
    }

    // ชนกันแบบรายคู่ — วนทุกคู่ในสนาม (2 ลำ = คู่เดียวเหมือนเดิม / 5 ลำ = 10 คู่)
    function resolveRam() {
      const ships = game.ships;
      for (let i = 0; i < ships.length; i++) {
        for (let j = i + 1; j < ships.length; j++) {
          if (!ships[i].alive || !ships[j].alive) continue;
          resolveRamPair(ships[i], ships[j]);
        }
      }
    }

    function resolveRamPair(a, b) {
      if (!a.alive || !b.alive) return;
      let dx = b.x - a.x, dz = b.z - a.z;
      let d = Math.hypot(dx, dz) || 1e-4;
      const nx = dx / d, nz = dz / d;
      const rA = supportRadius(a, nx, nz);
      const rB = supportRadius(b, -nx, -nz);
      const overlap = rA + rB - d;
      if (overlap <= 0) return;

      // แยกเรือออกจากกัน
      const sepA = overlap * 0.5;
      a.x -= nx * sepA; a.z -= nz * sepA;
      b.x += nx * sepA; b.z += nz * sepA;

      const fa = fwdOf(a), fb = fwdOf(b);
      const closingA = Math.max(0, (a.vx - b.vx) * nx + (a.vz - b.vz) * nz); // A พุ่งเข้าหา B
      const closingB = Math.max(0, (b.vx - a.vx) * (-nx) + (b.vz - a.vz) * (-nz)); // B พุ่งเข้าหา A
      const bowA = (fa[0] * nx + fa[1] * nz) > 0.5 && closingA > 1.1;
      const bowB = (fb[0] * (-nx) + fb[1] * (-nz)) > 0.5 && closingB > 1.1;

      // เด้งกลับ
      const relN = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; // บวก = เข้าหากัน
      if (relN > 0) {
        const j = relN * 0.92;
        a.vx -= nx * j; a.vz -= nz * j;
        b.vx += nx * j; b.vz += nz * j;
      }
      // ให้ท้ายปัดเล็กน้อย
      a.angVel += (frnd() - 0.5) * 1.0 + (bowA ? 0.18 : 0);
      b.angVel += (frnd() - 0.5) * 1.0 - (bowB ? 0.18 : 0);

      const mx = (a.x + b.x) / 2, mz = (a.z + b.z) / 2, my = (a.y + b.y) / 2 + 0.3;
      let any = false;

      if (closingA > 1.0 && a.ramCd <= 0) {
        const base = bowA ? (7 + closingA * 1.0) : (1.5 + closingA * 0.18);
        const mult = bowA ? a.def.ramMul * (a.boosting ? 1.2 : 1) * (a.buff.id === 'ram' ? 1.6 : 1) : 0.32;
        const dmg = base * mult;
        a.ramCd = 1.8;
        const wasAlive = b.alive;
        const final = applyDamage(b, dmg, bowA ? 'ram' : 'bump', a, {});
        a.stats.rams += bowA || closingA > 3.0 ? 1 : 0;
        emit(bowA || closingA > 3.4 ? 'ram' : 'ramBump', {
          attacker: a, target: b, bow: bowA, damage: final, x: mx, z: mz, y: my,
          closing: closingA, fatal: wasAlive && !b.alive, strong: bowA && (a.boosting || a.buff.id === 'ram')
        });
        any = true;
      }
      if (b.alive && closingB > 1.0 && b.ramCd <= 0) {
        const base = bowB ? (7 + closingB * 1.0) : (1.5 + closingB * 0.18);
        const mult = bowB ? b.def.ramMul * (b.boosting ? 1.2 : 1) * (b.buff.id === 'ram' ? 1.6 : 1) : 0.32;
        const dmg = base * mult;
        b.ramCd = 1.8;
        const wasAlive = a.alive;
        const final = applyDamage(a, dmg, bowB ? 'ram' : 'bump', b, {});
        b.stats.rams += bowB || closingB > 3.0 ? 1 : 0;
        emit(bowB || closingB > 3.4 ? 'ram' : 'ramBump', {
          attacker: b, target: a, bow: bowB, damage: final, x: mx, z: mz, y: my,
          closing: closingB, fatal: wasAlive && !a.alive, strong: bowB && (b.boosting || b.buff.id === 'ram')
        });
        any = true;
      }
      if (!any && relN > 4) {
        emit('ramBump', { x: mx, z: mz, y: my, force: relN });
      }
    }

    /* ── AI คู่ต่อสู้ ───────────────────────────────────────── */

    function makeEmptyControl() {
      return { steer: 0, throttle: 0, firePort: false, fireStar: false, fireBow: false, boost: false, skill: false, ammo: -1 };
    }

    function angTo(s, tx, tz) {
      const dx = tx - s.x, dz = tz - s.z;
      return headingOfDir(dx, dz);
    }

    function sideAngle(s, dirAng, side) {
      // heading ที่ทำให้กราบ side ชี้ไปทาง dirAng: starboard(+1) → h = dirAng - π/2? ตรวจสอบ:
      // stb heading = h - π/2 → h = dirAng + π/2 (สำหรับ starboard), port: h = dirAng - π/2
      return side > 0 ? dirAng + PI / 2 : dirAng - PI / 2;
    }

    function sidePointingError(s, dirAng, side) {
      const sideHeading = side > 0 ? s.hdg - PI / 2 : s.hdg + PI / 2;
      return Math.abs(wrapAngle(dirAng - sideHeading));
    }

    function updateAI(s, e, dt, ctrl) {
      const ai = s.ai;
      if (!ai || !e.alive) return;
      if (ai.startDelay > 0) { ai.startDelay -= dt; }
      const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz) || 1e-3;
      const dirAng = headingOfDir(dx, dz);
      // ชดเชยกระสุนวิถีโค้ง: เล็งล่วงหน้าตามความเร็วเป้าและเวลาบินของกระสุนแต่ละชนิด
      const leadT = clamp(d / (BALLISTICS.side.speed + 0.7), 0.12, 0.78) * 0.9;
      const aimAng = headingOfDir(dx + e.vx * leadT, dz + e.vz * leadT);
      const bowLeadT = clamp(d / (BALLISTICS.bow.speed + 0.7), 0.08, 0.55) * 0.9;
      const bowAimAng = headingOfDir(dx + e.vx * bowLeadT, dz + e.vz * bowLeadT);
      ai.stateT -= dt; ai.sideT -= dt; ai.ammoT -= dt; ai.ramThinkT -= dt; ai.skillThinkT -= dt;

      const dc = Math.hypot(s.x, s.z);
      const centerAng = headingOfDir(-s.x, -s.z);
      const diff = (a, b) => wrapAngle(a - b);

      // threat check
      let threat = false;
      if (ai.startDelay <= 0 && s.alive) {
        // กระสุนของศัตรูกำลังพุ่งมา
        for (const p of game.projectiles) {
          if (p.owner !== e) continue;
          const rx = s.x - p.x, rz = s.z - p.z;
          const dd = Math.hypot(rx, rz);
          if (dd < 9.5 && (p.vx * rx + p.vz * rz) > 0) {
            const t = dd / Math.max(12, Math.hypot(p.vx, p.vz));
            if (t < 0.5) { threat = true; break; }
          }
        }
        // ศัตรูเล็งกราบเราอยู่และปืนพร้อม
        if (!threat) {
          const toMe = headingOfDir(s.x - e.x, s.z - e.z);
          for (const side of [1, -1]) {
            if (sidePointingError(e, toMe, side) < 0.22 && e.guns[side > 0 ? 'star' : 'port'] < 0.22 && d < 16.5) threat = true;
          }
        }
      }

      // enter evade (มีคูลดาวน์ ไม่หลบถี่เกินไป)
      if (threat && s.boostEnergy >= 40 && s.boostCd <= 0 && s.boostTimer <= 0 && ai.state !== 'evade' && ai.state !== 'ram' && ai.startDelay <= 0 && game.time - ai.lastEvade > 3.1) {
        if (Math.random() < 0.62) {
          ai.lastEvade = game.time;
          ai.state = 'evade'; ai.stateT = 0.8;
          ai.evadeSign = Math.abs(s.angVel) > 0.15 ? Math.sign(s.angVel) : (Math.random() < 0.5 ? 1 : -1);
          emit('evadeAI', { ship: s });
        }
      }
      // ram decision (Going Merry ชอบพุ่งชนด้วยหัวเรือแกะ, ลำอื่นชนเมื่อศัตรูเหลือเลือดน้อย)
      const canRamThink = ai.state !== 'evade' && ai.state !== 'ram' && ai.ramThinkT <= 0 && ai.startDelay <= 0;
      const wantRam = s.def.id === 'merry' ? (d < 9.6) : (d < 8.0 && e.hp / e.maxHp < 0.4);
      if (canRamThink) {
        if (wantRam && d > 4.4 && Math.abs(diff(dirAng, s.hdg)) < 0.6) {
          ai.state = 'ram'; ai.stateT = 1.3;
          ai.ramThinkT = s.def.id === 'merry' ? 9.0 + Math.random() * 3.5 : 11.0 + Math.random() * 4.0;
          emit('ramCry', { ship: s });
        } else {
          ai.ramThinkT = 0.9;
        }
      }
      if (ai.state === 'evade' && ai.stateT <= 0) ai.state = 'jockey';
      if (ai.state === 'ram' && (ai.stateT <= 0 || d > 12.5)) ai.state = 'jockey';

      if (ai.sideT <= 0) {
        const errP = sidePointingError(s, aimAng, -1), errS = sidePointingError(s, aimAng, 1);
        const pReady = s.guns.port < 0.7, sReady = s.guns.star < 0.7;
        if (pReady && !sReady) ai.side = -1;
        else if (sReady && !pReady) ai.side = 1;
        else ai.side = errS < errP ? 1 : -1;
        if (Math.random() < 0.2) ai.side *= -1;
        ai.sideT = 2.6 + Math.random() * 2.4;
      }

      let targetH = dirAng;
      let throttle = 0.25;
      let wantBoost = false;
      let useSkillNow = false;

      const errStar = sidePointingError(s, aimAng, 1);
      const errPort = sidePointingError(s, aimAng, -1);
      const minSideErr = Math.min(errStar, errPort);

      if (ai.startDelay > 0) {
        ctrl.steer = 0; ctrl.throttle = 0.1;
        return;
      }

      if (ai.state === 'evade') {
        // หักเลี้ยวหลบต่อเนื่องในทิศทางเดิมพร้อม Boost (ไม่พุ่งเข้าหาคู่ต่อสู้)
        targetH = dirAng + (ai.evadeSign >= 0 ? 1 : -1) * (PI / 2 + 0.16);
        throttle = d < 7.5 ? 0.25 : 0.55;
        wantBoost = s.boostEnergy >= 40 && s.boostTimer <= 0 && s.boostCd <= 0;
      } else if (ai.state === 'ram') {
        targetH = dirAng;
        throttle = 1;
        if (d < 8.6 && Math.abs(diff(dirAng, s.hdg)) < 0.32 && s.boostEnergy >= 40 && s.boostTimer <= 0 && s.boostCd <= 0) wantBoost = true;
        if (s.def.id === 'merry' && d < 9.4 && s.skillCd <= 0 && s.buff.time <= 0) useSkillNow = true;
      } else {
        // jockey: รักษาระยะ 9.5–14 แล้วหันกราบเข้าหา
        const edgeFar = ARENA_R - 5.2;
        if (d < 7.9) {
          // ชิดเกินไป: ถอนตัวออกเป็นส่วนโค้งเพื่อไม่ให้ชนกันมั่ว
          targetH = dirAng + (ai.side > 0 ? 1 : -1) * 1.92;
          throttle = 1;
          if (d < 6.2 && s.boostEnergy >= 40 && s.boostTimer <= 0 && s.boostCd <= 0 && game.time - ai.lastEvade > 2.5) {
            ai.lastEvade = game.time;
            wantBoost = true;
          }
        } else if (dc > edgeFar) {
          const blend = clamp((dc - edgeFar) / 3.4, 0, 0.92);
          targetH = dirAng + wrapAngle(centerAng - dirAng) * blend;
          throttle = 0.8;
        } else {
          // หันกราบเข้าหาเป้าและคุมระยะด้วยคันเร่ง (เล็งเผื่อกระสุนย้อย)
          targetH = sideAngle(s, aimAng, ai.side);
          throttle = d < 9.4 ? -0.32 : (d > 12.8 ? 0.55 : 0.1);
          if (d > 15.5) {
            // อยู่ไกลเกินระยะยิง: โค้งเข้าหาเป้าก่อนเพื่อปิดระยะ (ไม่บินวนกันอยู่ไกล ๆ โดยเฉพาะตอนเรือช้าลง)
            const close = clamp((d - 15.5) / 5.5, 0, 1) * 0.9;
            const intAng = headingOfDir(dx + e.vx * 0.9, dz + e.vz * 0.9);
            targetH = targetH + wrapAngle(intAng - targetH) * close;
            throttle = Math.max(throttle, 0.9);
          }
          if (d < 8.9) {
            const peelH = dirAng + (ai.side > 0 ? 1 : -1) * 1.9;
            const blend = clamp((8.9 - d) / 1.0, 0, 1) * 0.72;
            targetH = targetH + wrapAngle(peelH - targetH) * blend;
            throttle = Math.max(throttle, 0.35);
          }
        }
        const edgeNear = ARENA_R - 4.6;
        if (dc > edgeNear) {
          const blend = clamp((dc - edgeNear) / 3.4, 0, 0.92);
          targetH = targetH + wrapAngle(centerAng - targetH) * blend;
          throttle = Math.max(throttle, 0.55);
        }
      }

      // skill decisions
      if (!useSkillNow && ai.skillThinkT <= 0) {
        ai.skillThinkT = 0.35;
        if (s.skillCd <= 0 && s.buff.time <= 0) {
          if (s.def.id === 'mail') {
            if (d < 18 && minSideErr < 0.3 && (e.hp / e.maxHp < 0.85 || e.status.burn > 0 || e.status.mark > 0)) useSkillNow = true;
          } else if (s.def.id === 'merry') {
            if ((s.status.burn > 0 || s.status.mark > 0) && d < 12) useSkillNow = true;
            else if (s.hp / s.maxHp < 0.5 && d < 12) useSkillNow = true;
          } else if (s.def.id === 'pearl') {
            if (d < 17 && minSideErr < 0.26) useSkillNow = true;
          } else if (s.def.id === 'dutchman' || s.def.id === 'dutchie') {
            if (d < 17.5 && minSideErr < 0.27) useSkillNow = true;
          }
        }
      }
      if (useSkillNow) ctrl.skill = true;

      // steering (reaction lag)
      const delta = diff(targetH, s.hdg);
      ctrl.steer = clamp(delta * 2.0, -1, 1);
      ctrl.throttle = throttle;
      if (wantBoost) ctrl.boost = true;

      // ammo
      if (ai.ammoT <= 0) {
        ai.ammoT = 4.5 + Math.random() * 3.8;
        let pickIdx = Math.floor(Math.random() * 4);
        if (pickIdx === 1 && e.status.burn > 1.4) pickIdx = 0;
        if (pickIdx === 2 && e.status.slow > 1.2) pickIdx = 0;
        if (pickIdx === 3 && e.status.mark > 1.6) pickIdx = 0;
        if (pickIdx !== s.ammo) ctrl.ammo = pickIdx;
      }
      // firing
      const angBow = Math.abs(diff(bowAimAng, s.hdg));
      if (d < 19.5 && errStar < 0.125) ctrl.fireStar = true;
      if (d < 19.5 && errPort < 0.125) ctrl.firePort = true;
      if (d < 14.5 && angBow < 0.085) ctrl.fireBow = true;

      // หลบเมื่อไม่มี Boost: หักเลี้ยวแรงขึ้น
      if (threat && ai.state !== 'evade' && s.boostEnergy < 40) {
        ctrl.steer = clamp(ctrl.steer + (ai.evadeSign >= 0 ? 1 : -1) * 0.55, -1, 1);
        ctrl.throttle = 0.8;
      }
    }

    function frnd() { return Math.random(); }

    /* ── sinking update ───────────────────────────────────── */

    function updateSinking(s, dt) {
      if (!s.dying || s.gone) return;
      s.sinkT += dt;
      s.sinkVy += 7.2 * dt;
      s.sinkDrop += s.sinkVy * dt;
      s.x += s.vx * dt; s.z += s.vz * dt;
      const drag = Math.exp(-0.55 * dt);
      s.vx *= drag; s.vz *= drag;
      s.angVel = damp(s.angVel, s.sinkRollDir * 0.62, 0.7, dt);
      s.hdg += s.angVel * dt;
      s.rollVis = damp(s.rollVis, s.sinkRollDir * 1.35, 1.4, dt);
      s.pitchVis = damp(s.pitchVis, -0.42, 1.0, dt);
      s.y = FLIGHT_Y - s.sinkDrop + Math.sin(game.time * 2.0 + s.bobPhase) * 0.1;
      s.sinkBoomT -= dt;
      if (s.sinkBoomT <= 0 && s.sinkT < 3.6) {
        s.sinkBoomT = 0.26 + Math.random() * 0.24;
        const lx = lerp(-6.2, 6.8, Math.random());
        const lz = lerp(-1.7, 1.7, Math.random());
        const ly = lerp(0.2, 6.5, Math.random());
        emit('sinkExplosion', { ship: s, local: [lx, ly, lz], size: 0.75 + Math.random() * 0.7 });
      }
      if (s.sinkDrop > 36 || s.sinkT > 7.5) s.gone = true;
    }

    /* ── attract mode สำหรับเมนู ──────────────────────────── */

    function attract(dt) {
      game.time += dt;
      for (const s of game.ships) {
        const ph = s.bobPhase;
        s.x = s.baseX + Math.sin(game.time * 0.22 + ph) * 1.05;
        s.z = s.baseZ + Math.cos(game.time * 0.17 + ph * 1.3) * 0.75;
        s.hdg = s.baseHdg + Math.sin(game.time * 0.15 + ph) * 0.12;
        s.y = FLIGHT_Y + Math.sin(game.time * 1.2 + ph) * 0.16;
        s.hdg += 0;
        s.angVel = 0; s.rollVis = Math.sin(game.time * 0.4 + ph) * 0.035; s.pitchVis = Math.sin(game.time * 0.5 + ph) * 0.02;
      }
    }

    /* ── main step ─────────────────────────────────────────── */

    function applyHumanControl(inp, ctrl) {
      ctrl.steer = inp ? inp.steer || 0 : 0;
      ctrl.throttle = inp ? inp.throttle || 0 : 0;
      ctrl.firePort = !!(inp && inp.firePort);
      ctrl.fireStar = !!(inp && inp.fireStar);
      ctrl.fireBow = !!(inp && inp.fireBow);
      ctrl.boost = !!(inp && inp.boost);
      ctrl.skill = !!(inp && inp.skill);
      ctrl.ammo = inp && inp.ammo !== undefined && inp.ammo !== null ? inp.ammo : -1;
      ctrl.charge = true; // มนุษย์ใช้ระบบกดยิงค้างชาร์จ (AI ไม่ใช้)
    }

    function nearestFoe(s) {
      let best = null, bd = Infinity;
      for (const o of game.ships) {
        if (o === s || !o.alive) continue;
        const dx = o.x - s.x, dz = o.z - s.z;
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; best = o; }
      }
      return best;
    }

    /*
      opts.frozen      = true  → แช่แข็ง (countdown) แค่ขยับตัวเรือขึ้นลง
      opts.autoPlayer  = true  → ให้ AI คุมเรือลำที่ 0 (ใช้ในเทสต์/โหมด attract)
      opts.netInputs   = array → โหมด multiplayer: index i (i ≥ 1) = อินพุตของผู้เล่นจริงที่คุมเรือลำที่ i
                                 (ถ้าไม่ส่งมา เรือลำที่ i ≥ 1 จะถูกคุมโดย AI — โหมดเล่นกับ AI เดิม)
    */
    function step(dt, playerInput, opts) {
      opts = opts || {};
      game.events.length = 0;
      game.time += dt;

      if (opts.frozen) {
        for (const s of game.ships) {
          s.y = FLIGHT_Y + Math.sin(game.time * 1.35 + s.bobPhase) * 0.16;
        }
        return;
      }
      if (!game.over) game.roundTime += dt;

      const ships = game.ships;
      const autoPlayer = !!opts.autoPlayer;
      const netInputs = opts.netInputs || null;
      const ctrls = [];

      if (!game.over) {
        for (let i = 0; i < ships.length; i++) {
          const s = ships[i];
          const ctrl = makeEmptyControl();
          ctrls.push(ctrl);
          if (!s.alive) continue;
          if (i === 0) {
            if (autoPlayer) {
              s._auto = true;
              s.ai.startDelay = 0;
              const foe = nearestFoe(s);
              if (foe) updateAI(s, foe, dt, ctrl);
              s._auto = false;
            } else {
              applyHumanControl(playerInput, ctrl);
            }
          } else if (netInputs) {
            s._mpHuman = true;
            applyHumanControl(netInputs[i], ctrl);
          } else {
            s._mpHuman = false;
            const foe = nearestFoe(s);
            if (foe) updateAI(s, foe, dt, ctrl);
          }
        }
      }

      // edges are consumed once
      if (playerInput) { playerInput.boost = false; playerInput.skill = false; playerInput.ammo = -1; }
      if (netInputs) {
        for (let i = 1; i < ships.length; i++) {
          const inp = netInputs[i];
          if (inp) { inp.boost = false; inp.skill = false; inp.ammo = -1; }
        }
      }

      for (let i = 0; i < ships.length; i++) {
        if (ships[i].alive) updateFlight(ships[i], ctrls[i] || makeEmptyControl(), dt);
      }

      if (!game.over) {
        resolveRam();
        if (!game.over) updateProjectiles(dt);
      }
      for (const s of ships) updateSinking(s, dt);
      if (game.over) game.overT += dt;
    }

    game.reset = reset;
    game.resetRoster = resetRoster;
    game.step = step;
    game.attract = attract;
    game.useSkill = useSkill;
    game.tryBoost = tryBoost;
    game.cancelCharge = cancelCharge;
    game.emit = emit;
    game.applyDamage = applyDamage;
    game.applyStatus = applyStatus;
    game.ellipseHit = ellipseHit;

    reset('mail', 'merry');
    return game;
  }

  AM.Game = {
    SHIP_SCALE, FLIGHT_Y, ARENA_R, MAX_SHIPS, BALLISTICS, CHARGE,
    AMMO, STATUS_INFO, CLASSES, CLASS_ORDER, LOOKS, LINES,
    createSimulation, headingOfDir, wrapAngle, fwdOf, stbOf, createShipState, predictShot, chargeMult
  };
})();


