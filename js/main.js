/* ══════════════════════════════════════════════════════════════
   Air Mail: Sky Duel · main.js
   Renderer, camera, input, VFX, comic bubbles and HUD glue.
   Game rules & AI live in js/game.js (pure simulation).
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  const { V, M, clamp, lerp, smoothstep, damp, hex, mixC, scaleC, rng, TAU, PI } = AM;
  const C = hex;
  const $ = (id) => document.getElementById(id);

  const app = $('app');
  const canvas = $('scene');

  function showFallback(err) {
    if (err) console.error('[Air Mail]', err);
    const fb = $('fallback');
    if (fb) fb.hidden = false;
    app.classList.remove('is-loading');
  }

  /* ── WebGL ──────────────────────────────────────────────── */

  let gl = null;
  try {
    const attrs = { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' };
    gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs);
  } catch (e) { gl = null; }
  if (!gl) { showFallback('WebGL 不可用'); return; }

  const G = AM.Game;
  const SHIP_SCALE = G.SHIP_SCALE;
  const FLIGHT_Y = G.FLIGHT_Y;
  const ARENA_R = G.ARENA_R;

  // ไฟประภาคารรอบขอบแผนที่ (บอกเขตสนามที่กว้างขึ้น ~1.5 เท่า)
  const ARENA_BEACONS = 36;
  const BEACON_BODY = C('#7c4a3c');
  const BEACON_GLOW = C('#ffb45e');
  const beaconRing = [];
  for (let bi = 0; bi < ARENA_BEACONS; bi++) {
    const ba = (bi / ARENA_BEACONS) * TAU;
    beaconRing.push({ x: Math.sin(ba) * (ARENA_R + 1.0), z: Math.cos(ba) * (ARENA_R + 1.0), ry: -ba, phase: bi * 1.73 });
  }

  /* ── Dynamic atmosphere (day/night + weather, haunted by Dutchman) ─ */
  // ENV is refreshed every frame from js/atmosphere.js: sky, sun/moon, lights, fog, wind, rain…
  const atmo = AM.Atmosphere.create();
  let ENV = atmo.env;
  const WIND = [-0.55, 0.68, 0.25]; // visual wind for steam puffs (x/z overwritten from ENV)

  const AMMO_VIS = [
    { color: C('#fff0d6'), glow: 0.45, glowCol: scaleC(C('#ffd9a0'), 1.0), size: 0.26 },
    { color: C('#ff8c3a'), glow: 1.9, glowCol: scaleC(C('#ff7a2a'), 1.5), size: 0.27 },
    { color: C('#8d63df'), glow: 1.0, glowCol: scaleC(C('#9165ee'), 1.15), size: 0.27 },
    { color: C('#8cecff'), glow: 2.0, glowCol: scaleC(C('#70e4ff'), 1.45), size: 0.25 }
  ];

  /* ── DOM cache ──────────────────────────────────────────── */

  const dom = {
    sunBloom: $('sunBloom'), windLayer: $('windLayer'), fxBoost: $('fxBoost'), fxHit: $('fxHit'), fxLow: $('fxLow'),
    fxLightning: $('fxLightning'), weatherRain: $('weatherRain'), weatherFog: $('weatherFog'), lightningBolt: $('lightningBolt'), lightningPath: $('lightningPath'),
    skyDock: $('skyDock'), skyTimeBtn: $('skyTimeBtn'), skyWeatherBtn: $('skyWeatherBtn'),
    skyIcon: $('skyIcon'), skyPhase: $('skyPhase'), skyClock: $('skyClock'), skyWIcon: $('skyWIcon'), skyWeather: $('skyWeather'), skyWSub: $('skyWSub'),
    skyToast: $('skyToast'), skyHint: $('skyHint'), skyTimeMini: $('skyTimeMini'), skyWeatherMini: $('skyWeatherMini'),
    brand: $('brand'), btnMute: $('btnMute'), hud: $('hud'),
    hudPName: $('hudPName'), hudPSub: $('hudPSub'), hudPHp: $('hudPHp'), hudPHpTxt: $('hudPHpTxt'), hudPStatus: $('hudPStatus'),
    hudEName: $('hudEName'), hudESub: $('hudESub'), hudEHp: $('hudEHp'), hudEHpTxt: $('hudEHpTxt'), hudEStatus: $('hudEStatus'),
    hudTimer: $('hudTimer'), hpP: document.querySelector('.hp-bar--player'), hpE: document.querySelector('.hp-bar--enemy'),
    boostBar: $('boostBar'), boostFill: $('boostFill'), boostState: $('boostState'), boostSub: $('boostSub'),
    skillBtn: $('skillBtn'), skillGlyph: $('skillGlyph'), skillName: $('skillName'), skillState: $('skillState'), skillTh: $('skillTh'),
    passiveLine: $('passiveLine'),
    gunPort: $('gunPort'), gunBow: $('gunBow'), gunStar: $('gunStar'),
    gunPortFill: $('gunPortFill'), gunBowFill: $('gunBowFill'), gunStarFill: $('gunStarFill'),
    ammoRow: $('ammoRow'), hintsCard: $('hintsCard'),
    bubbleLayer: $('bubbleLayer'), floatLayer: $('floatLayer'),
    announce: $('announce'), announceText: $('announceText'),
    countdown: $('countdown'), countdownText: $('countdownText'), countdownSub: $('countdownSub'),
    menu: $('menu'), shipCards: $('shipCards'), shipCarousel: $('shipCarousel'), shipSlider: $('shipSlider'),
    shipPrev: $('shipPrev'), shipNext: $('shipNext'), shipDots: $('shipDots'), rivalPreview: $('rivalPreview'), btnStart: $('btnStart'),
    pauseScreen: $('pauseScreen'), btnQuitPause: $('btnQuitPause'),
    pauseKicker: $('pauseKicker'), pauseTitle: $('pauseTitle'), pauseDesc: $('pauseDesc'),
    btnQuitPauseLabel: $('btnQuitPauseLabel'), btnQuitPauseSmall: $('btnQuitPauseSmall'), btnResumePause: $('btnResumePause'),
    resultScreen: $('resultScreen'), resultKicker: $('resultKicker'), resultTitle: $('resultTitle'), resultSub: $('resultSub'),
    resultStats: $('resultStats'), btnRematch: $('btnRematch'), btnChangeShip: $('btnChangeShip'), curtain: $('curtain'),
    shipHints: $('shipHints'), shPort: $('shPort'), shStar: $('shStar'), shBow: $('shBow'),
    aimArrows: $('aimArrows'), aimPort: $('aimPort'), aimStar: $('aimStar'), aimBow: $('aimBow'),
    // multiplayer UI
    btnMp: $('btnMp'), mpScreen: $('mpScreen'), mpHome: $('mpHome'), mpWait: $('mpWait'), mpLobby: $('mpLobby'),
    mpNick: $('mpNick'), mpCodeInput: $('mpCodeInput'), mpMsg: $('mpMsg'),
    btnMpBack: $('btnMpBack'), btnMpCreate: $('btnMpCreate'), btnMpJoin: $('btnMpJoin'),
    mpCodeBig: $('mpCodeBig'), btnMpCopy: $('btnMpCopy'), mpWaitStatus: $('mpWaitStatus'), btnMpCancel: $('btnMpCancel'),
    mpShipCards: $('mpShipCards'), mpPlayers: $('mpPlayers'), mpLobbyCode: $('mpLobbyCode'), mpLobbyCount: $('mpLobbyCount'),
    mpLobbyHint: $('mpLobbyHint'), btnMpLeave: $('btnMpLeave'), btnMpReady: $('btnMpReady'),
    duelRivals: $('duelRivals'), nameTagLayer: $('nameTagLayer'),
    // touch UI
    btnPause: $('btnPause'), mobileControls: $('mobileControls'), mStick: $('mStick'), mStickKnob: $('mStickKnob'),
    mAmmoRow: $('mAmmoRow'), mBoost: $('mBoost'), mBoostFill: $('mBoostFill'), mBoostPct: $('mBoostPct'),
    mSkill: $('mSkill'), mSkillRing: $('mSkillRing'), mSkillGlyph: $('mSkillGlyph'),
    mFirePort: $('mFirePort'), mFireStar: $('mFireStar'), mFireBow: $('mFireBow')
  };
  const gunUI = {
    port: { box: dom.gunPort, fill: dom.gunPortFill, state: dom.gunPort.querySelector('.gun-head em') },
    bow: { box: dom.gunBow, fill: dom.gunBowFill, state: dom.gunBow.querySelector('.gun-head em') },
    star: { box: dom.gunStar, fill: dom.gunStarFill, state: dom.gunStar.querySelector('.gun-head em') }
  };

  /* ── In-world key hints attached to the player's ship ───── */

  let hintSafeDirty = true;
  let hintSafe = { top: 86, bottom: 600, left: 8, right: 800 };
  const HINT_SPECS = [
    { key: 'port', anchor: [0.6, 2.6, -3.4], fallback: [-1, 0.2] },
    { key: 'star', anchor: [0.6, 2.6, 3.4], fallback: [1, 0.2] },
    { key: 'bow', anchor: [11.6, 3.4, 0], fallback: [0.2, -1] }
  ];
  const hintUI = {};
  (function setupHintUI() {
    const map = { port: dom.shPort, star: dom.shStar, bow: dom.shBow };
    for (const k of Object.keys(map)) {
      const root = map[k];
      hintUI[k] = {
        root, key: root.querySelector('.sh-key'), pin: root.querySelector('.sh-pin'), stem: root.querySelector('.sh-stem'),
        fill: root.querySelector('.sh-key-fill'), cd: root.querySelector('.sh-cd'),
        lastCls: '', lastRel: -1, lastCd: '', wasReload: false, popUntil: -1, denyUntil: -1, measured: false, cw: 26, ch: 22
      };
    }
  })();
  function invalidateHints() {
    for (const k of Object.keys(hintUI)) { hintUI[k].lastCls = ''; hintUI[k].lastRel = -1; hintUI[k].lastCd = ''; hintUI[k].measured = false; }
  }

  // ลูกศรพรีวิวจุดกระทบขณะชาร์จ (port/star/bow) + ข้อมูลพรีวิวสำหรับ glow
  const aimUI = {
    port: { el: dom.aimPort || null, cls: '', on: false },
    star: { el: dom.aimStar || null, cls: '', on: false },
    bow: { el: dom.aimBow || null, cls: '', on: false }
  };
  const aimPreviews = { port: null, star: null, bow: null };

  function updateAimUI() {
    const p = sim && sim.ships[0];
    const active = phase === 'fight' && p && p.alive && !p.gone && p.charge && shipMatrices[0] && state.viewProj;
    const keys = ['port', 'star', 'bow'];
    for (let ki = 0; ki < keys.length; ki++) {
      const key = keys[ki], ui = aimUI[key];
      const c = active ? p.charge[key] : null;
      if (!ui.el) continue;
      if (!c || !c.active) {
        aimPreviews[key] = null;
        if (ui.on) { ui.on = false; ui.cls = ''; ui.el.className = 'aim-arrow'; }
        continue;
      }
      const side = key === 'port' ? -1 : key === 'star' ? 1 : 0;
      const pv = G.predictShot(p, key, side, c.t, sim.ships.filter((s) => s !== p && s.alive));
      aimPreviews[key] = pv;
      const sp = projectWorld(pv.x, pv.y + 0.1, pv.z);
      const pts = pv.pts, pn = pts.length;
      const prev = pn >= 9 ? projectWorld(pts[pn - 9], pts[pn - 8] + 0.1, pts[pn - 7]) : null;
      if (!sp || !prev) { ui.el.className = 'aim-arrow'; ui.on = false; ui.cls = 'aim-arrow'; continue; }
      let ang = Math.atan2(sp.y - prev.y, sp.x - prev.x);
      if (!isFinite(ang)) ang = 0;
      // ถ้าจุดกระทบอยู่นอกจอ ให้ปักหัวลูกศรไว้ที่ขอบจอแทน (ยังชี้ทิศทางเดิม)
      const pad = 20;
      const ax = clamp(sp.x, pad, Math.max(pad, state.width - pad));
      const ay = clamp(sp.y, pad, Math.max(pad, state.height - pad));
      ui.el.style.transform = 'translate3d(' + ax.toFixed(1) + 'px,' + ay.toFixed(1) + 'px,0) rotate(' + ang.toFixed(3) + 'rad)';
      const cls = 'aim-arrow is-on' + (pv.inWindow ? ' is-perfect' : '');
      if (cls !== ui.cls) { ui.cls = cls; ui.el.className = cls; }
      ui.on = true;
    }
  }

  function cancelPlayerCharge() {
    if (sim && sim.cancelCharge && sim.ships && sim.ships[0]) sim.cancelCharge(sim.ships[0]);
    for (const k of ['port', 'star', 'bow']) {
      const ui = aimUI[k];
      aimPreviews[k] = null;
      if (ui.el && ui.on) { ui.on = false; ui.cls = ''; ui.el.className = 'aim-arrow'; }
    }
  }

  // ระหว่างจังหวะ PERFECT (PING!) ให้ตัวเรือกระพริบแสงเป็นจังหวะ (0 = ไม่อยู่ในจังหวะ)
  function perfectWindowPulse(t) {
    const p = sim && sim.ships[0];
    if (!p || !p.charge || phase !== 'fight' || !p.alive) return 0;
    for (let k = 0; k < 3; k++) {
      const key = k === 0 ? 'port' : k === 1 ? 'star' : 'bow';
      const c = p.charge[key];
      if (!c.active) continue;
      const pr = G.CHARGE[key === 'bow' ? 'bow' : 'side'];
      if (c.t >= pr.perfectStart && c.t <= pr.perfectEnd) return 0.58 + 0.42 * Math.sin(t * 78);
    }
    return 0;
  }

  /* ── Renderer state ─────────────────────────────────────── */

  let P, world, islands, textures;
  let skyBuf, planeBuf, spriteBuf, spriteBufData, glowBuf, glowBufData, fxBuf, rainBuf, rainBufData;
  const spriteCap = 840, glowCap = 200;
  const spriteItems = [], glowItems = [], motes = [];
  const state = {
    width: 1, height: 1, dpr: 1, aspect: 1, t: 0,
    eye: [0, 20, 34], fwd: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0],
    viewProj: null, tanHalf: Math.tan(22 * PI / 180), camDist: 34
  };

  const cam = {
    yaw: 0.52, pitch: 0.24, dist: 34.5, tx: 0, ty: 9.3, tz: 0,
    yawOff: 0, pitchOff: 0, zoom: 1, shake: 0, fovKick: 0
  };

  /* ── Game runtime state ─────────────────────────────────── */

  let sim = null;
  let phase = 'menu';
  let phaseBeforePause = 'fight';
  let selectedClass = 'mail';
  let rivalClass = 'merry';
  let debugAuto = false;

  const MAX_SHIPS = G.MAX_SHIPS; // สูงสุด 5 ลำ (free-for-all)
  const shipCache = {};      // per lookKey visuals
  const extrasCache = {};    // per extras kind mesh
  const shipVisuals = new Array(MAX_SHIPS).fill(null);
  const shipExtrasUI = new Array(MAX_SHIPS).fill(null);
  // Going Merry (js/goingmerry.js) and Black Pearl (js/blackpearl.js) carry dedicated models
  // and need no add-on extras mesh; only enemy Corsairs use buildExtras('corsair').
  let extraKindFor = { mail: 'mail', merry: 'merry', pearl: 'pearl', dutchman: 'dutchman', dutchie: 'dutchie' };
  const shipMatrices = new Array(MAX_SHIPS).fill(null);
  const shipLooks = new Array(MAX_SHIPS).fill(G.LOOKS.mail);
  const CLASS_ACCENT = { mail: '#f49455', merry: '#f2b84b', pearl: '#5fd0c6', dutchman: '#7dffbe', dutchie: '#c6ff48' };
  function nships() { return sim ? sim.ships.length : 0; }
  // ข้อมูลผู้เล่น (nick/class) ของเรือ local index นั้น ๆ — ใช้ใน HUD/nameplate (โหมดเพื่อน)
  function localPlayerInfo(li) {
    if (!mp.active) return null;
    if (mp.inMatch) {
      const h = mp.order[li];
      return mp.matchPlayers[h] || null;
    }
    const h = mp.order[li];
    return mp.players[h] || null;
  }

  // timers
  let countdownT = 0, lastCountNum = -1, roundOverT = 0, resultShown = false;
  let suppressSlideClickUntil = 0;
  let hitstop = 0, slowmoT = 0;
  let playerHitFlash = 0;
  let announceUntil = 0;
  let lastHudCache = {};

  // input
  const keys = { left: false, right: false, up: false, down: false, q: false, e: false, space: false };
  const pending = { boost: false, skill: false, ammo: -1 };

  // ── Touch UI (มือถือ/แท็บเล็ต): ตรวจว่าอุปกรณ์ใช้การแตะเป็นหลักไหม ──
  function detectTouchUI() {
    try {
      if (window.matchMedia) {
        if (window.matchMedia('(pointer: coarse)').matches) return true;
        if (window.matchMedia('(pointer: fine)').matches) return false;
      }
      return ('ontouchstart' in window) || (navigator.maxTouchPoints > 0);
    } catch (e) { return false; }
  }
  const touchUI = detectTouchUI();
  // สถานะจอยเสมือน (steer: -1..1 ซ้าย/ขวา, throttle: -1..1 ถอย/เร่ง)
  const touchInput = { active: false, id: null, cx: 0, cy: 0, steer: 0, throttle: 0 };
  function resetTouchInputs() {
    touchInput.active = false; touchInput.id = null; touchInput.steer = 0; touchInput.throttle = 0;
    if (dom.mStick) dom.mStick.classList.remove('is-active');
    if (dom.mStickKnob) dom.mStickKnob.style.transform = 'translate3d(0px,0px,0)';
    for (const id of ['mFirePort', 'mFireStar', 'mFireBow', 'mBoost', 'mSkill']) {
      if (dom[id]) dom[id].classList.remove('is-down');
    }
  }

  // ── Multiplayer (PeerJS/WebRTC, host-authoritative, 2–5 players) ──────
  const MP_SNAP_HZ = 30;
  function mpMakeNetInput() {
    return { steer: 0, throttle: 0, firePort: false, fireStar: false, fireBow: false, boost: false, skill: false, ammo: -1 };
  }
  const mp = {
    room: null,
    active: false,       // อยู่ในห้อง (waiting / lobby / match)
    busy: false,         // กำลังสร้าง/กำลังเชื่อมต่อ
    role: null,          // 'host' | 'guest'
    code: '',
    nick: '',
    view: 'home',        // home | wait | lobby (หน้าจอใน mpScreen)
    players: [],         // เรียงตาม host index: [{ nick, cls, ready }]
    cids: [],            // host เท่านั้น: cids[i] = room conn id ของ players[i] (0 = host เอง)
    myIdx: 0,            // host index ของเรา (host = 0; guest ได้จาก welcome/roster)
    myClass: 'mail',
    myReady: false,
    inMatch: false,
    matchPlayers: [],    // เรียงตาม host index: [{ nick, cls }] ของแมตช์ปัจจุบัน
    order: [0],          // local index → host index
    toLocal: [0],        // host index → local index
    remoteInputs: [],    // host: [localIdx] → input ของ guest แต่ละคน (index 0 = ตัวเอง = null)
    inputAt: [],         // host: [localIdx] → state.t ที่ได้อินพุตล่าสุด
    cidMatch: {},        // host: cid → host ship index ของแมตช์ปัจจุบัน
    heardAt: {},         // conn id → state.t ล่าสุดที่ได้ข้อความจาก conn นั้น
    snapAcc: 0,
    eventQueue: [],
    chargeHold: { port: false, star: false, bow: false },
    chargeLock: { port: false, star: false, bow: false },
    confirmOpen: false,
    rematchPending: false,
    lobbyNotice: '',
    startTimer: null,
    snapCount: 0,
    recvCount: 0,
    pingAcc: 0,
    killQueue: []
  };
  function mpIsLobbyLike() { return phase === 'menu' || phase === 'mp'; }
  function mpPublicPlayers() {
    return mp.players.map((p) => ({ nick: p.nick, cls: p.cls, ready: p.ready ? 1 : 0 }));
  }

  // particles & VFX
  const smoke = [], sparks = [], debris = [], floaters = [];
  // 3D rain streaks (weather). Each drop lives in a wrap-around box centred on the camera target.
  const RAIN_CAP = 560;
  const rainDrops = [];
  const rainRng = rng(9137);
  for (let i = 0; i < RAIN_CAP; i++) {
    rainDrops.push({
      x: (rainRng() - 0.5) * 68, y: (rainRng() - 0.5) * 34, z: (rainRng() - 0.5) * 68,
      speed: 15 + rainRng() * 13, len: 1.0 + rainRng() * 1.25, width: 0.028 + rainRng() * 0.03, a: 0.35 + rainRng() * 0.45
    });
  }
  const funnelAcc = new Array(MAX_SHIPS * 2).fill(0);
  const ghostAcc = new Array(MAX_SHIPS).fill(0);
  const wakeAcc = new Array(MAX_SHIPS * 2).fill(0);
  const burnAcc = new Array(MAX_SHIPS).fill(0), damageAcc = new Array(MAX_SHIPS).fill(0);
  const sinkAcc = new Array(MAX_SHIPS).fill(0), slowAcc = new Array(MAX_SHIPS).fill(0);
  let ventTimer = 2.8, rndFx = rng(90210);

  /* ── Textures & buffers ─────────────────────────────────── */

  function createGLTexture(cv, opts) {
    opts = opts || {};
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, cv);
    const wrap = opts.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    if (opts.mipmap !== false) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    } else {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    }
    return tex;
  }

  function makeFullscreenBuffer() {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    return buf;
  }
  function makePlaneBuffer() {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, -1, 1, 0, 1, -1, 0, 1]), gl.STATIC_DRAW);
    return buf;
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const maxPixels = 2.8e6;
    if (w * h * dpr * dpr > maxPixels) dpr = Math.sqrt(maxPixels / (w * h));
    state.width = w; state.height = h; state.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    state.aspect = w / h;
    hintSafeDirty = true;
    invalidateHints();
  }

  /* ── World building (islands, clouds, wreck) ────────────── */

  function faceOrigin(az) { return Math.atan2(Math.cos(az), -Math.sin(az)); }

  function buildWorld() {
    P = AM.Shaders.create(gl);
    skyBuf = makeFullscreenBuffer();
    planeBuf = makePlaneBuffer();
    spriteBufData = new Float32Array(spriteCap * 72);
    glowBufData = new Float32Array(glowCap * 72);
    spriteBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
    gl.bufferData(gl.ARRAY_BUFFER, spriteBufData.byteLength, gl.DYNAMIC_DRAW);
    glowBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf);
    gl.bufferData(gl.ARRAY_BUFFER, glowBufData.byteLength, gl.DYNAMIC_DRAW);
    fxBuf = gl.createBuffer();
    rainBuf = gl.createBuffer();
    rainBufData = new Float32Array(RAIN_CAP * 6 * 7);
    gl.bindBuffer(gl.ARRAY_BUFFER, rainBuf);
    gl.bufferData(gl.ARRAY_BUFFER, rainBufData.byteLength, gl.DYNAMIC_DRAW);

    textures = {
      puff: createGLTexture(AM.makePuffAtlasCanvas(), { mipmap: true }),
      glow: createGLTexture(AM.makeGlowCanvas(), { mipmap: true }),
      cloud: createGLTexture(AM.makeCloudSeaCanvas(), { repeat: true, mipmap: true })
    };

    world = AM.createWorld(gl);

    const defs = [];
    const addDef = (o) => defs.push(o);
    addDef({ name: 'hero', style: 'hero', R: 10.2, seed: 7, segs: 11, waterfall: 0.8, pos: [2.2, 5.9, -57.5], bobAmp: 0.4, bobSpeed: 0.26, phase: 0.4 });
    addDef({ name: 'arch', style: 'arch', R: 9.1, seed: 21, segs: 10, pos: [-2.8, 5.2, 63.0], bobAmp: 0.42, bobSpeed: 0.23, phase: 2.2 });
    addDef({ name: 'windmill', style: 'windmill', R: 8.4, seed: 33, segs: 10, pos: [56.4, 4.8, 30.2], bobAmp: 0.38, bobSpeed: 0.25, phase: 4.1 });
    const farDefs = [
      { az: 4.05, r: 126, R: 15, y: 2.2, seed: 51 }, { az: 3.30, r: 146, R: 19, y: 3.8, seed: 52 },
      { az: 2.42, r: 122, R: 12, y: 3.2, seed: 53 }, { az: 5.42, r: 130, R: 14, y: 4.0, seed: 54 },
      { az: 0.95, r: 124, R: 15, y: 3.0, seed: 55 }, { az: -0.55, r: 132, R: 16, y: 4.2, seed: 56 },
      { az: 1.85, r: 142, R: 18, y: 2.0, seed: 57 }, { az: 5.98, r: 124, R: 13, y: 5.2, seed: 58 }
    ];
    farDefs.forEach((f, i) => {
      addDef({
        name: 'far' + i, style: 'far', R: f.R, seed: f.seed, segs: 9,
        pos: [Math.sin(f.az) * f.r, f.y, Math.cos(f.az) * f.r],
        rotY: faceOrigin(f.az) + (i % 2 ? 0.4 : -0.3),
        bobAmp: 0.22, bobSpeed: 0.1 + (i % 3) * 0.03, phase: i * 1.3, far: true
      });
    });
    islands = defs.map((d) => {
      const isl = AM.buildIsland(gl, d);
      const az = Math.atan2(d.pos[0], d.pos[2]);
      isl.name = d.name; isl.pos = d.pos;
      isl.rotY = d.rotY !== undefined ? d.rotY : faceOrigin(az);
      isl.bobAmp = d.bobAmp; isl.bobSpeed = d.bobSpeed; isl.phase = d.phase; isl.far = !!d.far;
      isl._model = M.ident();
      return isl;
    });

    const mr = rng(7719);
    for (let i = 0; i < 16; i++) {
      motes.push({
        ang: mr() * TAU, rad: 6 + mr() * 12, y: 2.0 + mr() * 10,
        speed: (0.012 + mr() * 0.026) * (i % 2 ? 1 : -1),
        bob: 0.3 + mr() * 0.7, bobPhase: mr() * TAU, bobSpeed: 0.35 + mr() * 0.5,
        size: 0.12 + mr() * 0.18, alpha: 0.22 + mr() * 0.26,
        twinkle: 0.4 + mr() * 1.2, phase: mr() * TAU,
        color: mixC(C('#ffcf88'), C('#ffedc9'), mr())
      });
    }

    dom.sunBloom.style.left = '0px';
    dom.sunBloom.style.top = '0px';
  }

  /* ── Ships visuals (cached per look) ────────────────────── */

  function getShipVisual(lookKey) {
    if (!shipCache[lookKey]) shipCache[lookKey] = AM.createShip(gl, { look: G.LOOKS[lookKey] });
    return shipCache[lookKey];
  }
  function getExtras(kind) {
    if (!kind || kind === 'mail' || kind === 'merry' || kind === 'pearl' || kind === 'dutchman' || kind === 'dutchie') return null;
    if (!(kind in extrasCache)) extrasCache[kind] = AM.buildExtras(gl, kind);
    return extrasCache[kind];
  }
  function lookKeyFor(ship) {
    if (mp.active) return ship.classId;
    return ship.side === 'enemy' ? 'corsair' : ship.classId;
  }
  function extrasFor(ship) {
    if (!mp.active && ship.side === 'enemy') return getExtras('corsair');
    return getExtras(extraKindFor[ship.classId]);
  }
  function attachShipVisuals() {
    const n = sim.ships.length;
    for (let i = 0; i < MAX_SHIPS; i++) {
      if (i >= n) { shipVisuals[i] = null; shipExtrasUI[i] = null; shipMatrices[i] = null; continue; }
      const s = sim.ships[i];
      // SP: เรือลำที่ 2 เป็น Corsair ศัตรู (ยกเว้นเรือผีสิง Flying Dutchman / SpongeBob ที่ใช้โมเดลผีสิงจริง) / โหมดเพื่อน: ทุกลำใช้ลุคตามคลาสของตัวเอง
      const key = (mp.active || i === 0 || s.classId === 'dutchman' || s.classId === 'dutchie') ? s.classId : 'corsair';
      let vis = getShipVisual(key);
      // คลาสเดียวกันหลายลำ: ต้องแยกโมเดลไม่ให้แชร์สถานะความเสียหาย/ใบเรือ
      for (let j = 0; j < i; j++) if (shipVisuals[j] === vis) { vis = AM.createShip(gl, { look: G.LOOKS[key] }); break; }
      shipVisuals[i] = vis;
      shipExtrasUI[i] = key === 'corsair' ? getExtras('corsair') : null;
      shipLooks[i] = G.LOOKS[key];
      s.visual = vis;
      AM.resetShip(vis, gl);
    }
  }

  /* ── Menu ───────────────────────────────────────────────── */

  function chooseRival() {
    const others = G.CLASS_ORDER.filter((x) => x !== selectedClass);
    rivalClass = others[Math.floor(Math.random() * others.length)];
  }

  function shipCardHTML(id, idx, activeId) {
    const d = G.CLASSES[id];
    const sel = activeId || selectedClass;
    const stats = [['HP', 'hp'], ['ความเร็ว', 'speed'], ['ปืนใหญ่', 'guns'], ['พลังชน', 'ram'], ['คล่องตัว', 'turn']];
    const bars = stats.map(([label, key]) => {
      let pips = '';
      for (let i = 1; i <= 5; i++) pips += '<i class="' + (i <= d.bars[key] ? 'on' : '') + '"></i>';
      return '<div class="sc-stat"><b>' + label + '</b><span class="sc-pips">' + pips + '</span></div>';
    }).join('');
    const imm = G.STATUS_INFO[d.immunity] ? G.STATUS_INFO[d.immunity].name : d.immunity;
    return (
      '<button type="button" class="ship-card ship-card--' + id + (id === sel ? ' is-selected' : '') + '" data-class="' + id + '" aria-pressed="' + (id === sel) + '">' +
        '<span class="sc-check">' + (id === sel ? '✓' : (idx + 1)) + '</span>' +
        '<div class="sc-preview" data-class="' + id + '" aria-hidden="true">' +
          '<span class="sc-preview-ghost">' + d.glyph + '</span>' +
          '<img class="sc-preview-img" alt="" draggable="false">' +
        '</div>' +
        '<div class="sc-body">' +
          '<div class="sc-head"><span class="sc-emblem">' + d.glyph + '</span>' +
            '<div class="sc-titles"><div class="sc-name">' + d.name + '</div><div class="sc-en">' + d.en + '</div><div class="sc-th">' + d.th + '</div></div></div>' +
          '<div class="sc-stats">' + bars + '</div>' +
          '<div class="sc-tag">' + d.tag + '</div>' +
          '<div class="sc-block"><span class="sc-label">PASSIVE · ความสามารถติดตัว</span><span>' + d.passiveText + '</span></div>' +
          '<div class="sc-block sc-skill">' +
            '<div class="sc-skill-head"><b>F · ' + d.skillName + '</b><span>' + d.skillTh + '</span><span class="sc-immunity">กัน ' + imm + '</span></div>' +
            '<small>' + d.skillDesc + '</small>' +
          '</div>' +
        '</div>' +
      '</button>'
    );
  }

  // Fill any rendered ship cards with the cached real-model preview image (or leave the
  // CSS sky + glyph fallback in place if previews are unavailable / still rendering).
  function refreshCardPreviews() {
    const SP = AM.ShipPreviews;
    if (!SP) return;
    const boxes = document.querySelectorAll('.sc-preview');
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      const id = box.getAttribute('data-class');
      const src = SP.get(id);
      const img = box.querySelector('.sc-preview-img');
      if (src && img) {
        if (img.getAttribute('src') !== src) img.src = src;
        box.classList.add('has-img');
        box.classList.remove('is-fallback');
      } else if (!box.classList.contains('has-img')) {
        box.classList.add('is-fallback');
      }
    }
  }

  /* ── Ship-select cover-flow slider (sideways slides, arrows, dots, swipe) ── */

  function sliderMetrics() {
    const vw = window.innerWidth, vh = window.innerHeight;
    let w, sideScale = 0.80, sideShiftMul = 0.865, hideSides = false;
    if (vw <= 560) {
      // phones: active card sits between two round arrow buttons; side cards hide
      w = Math.max(258, vw - 92);
      sideScale = 0.74; sideShiftMul = 0.86; hideSides = true;
    } else if (vw <= 900) {
      // tablets / small laptops: neighbours peek out behind the active card
      w = Math.min(450, vw - 170);
      sideScale = 0.78; sideShiftMul = 0.84;
    } else if (vw <= 1160) {
      // compact desktops (e.g. 1024×768): all three ships visible side by side,
      // with room left & right for the arrow buttons
      w = Math.round(Math.min(344, Math.max(302, (vw - 96) * 0.38)));
      sideScale = 0.80; sideShiftMul = 0.86;
    } else {
      // wide desktops: width scales down with viewport height so the whole menu fits
      w = Math.round(Math.min(456, Math.max(340, Math.min(vw * 0.30, vh * 0.56))));
      sideScale = 0.79; sideShiftMul = 0.865;
    }
    return { w, sideScale, sideShiftMul, hideSides };
  }

  function shortestSlideOffset(i, active, n) {
    let d = (i - active + n) % n;
    if (d > n / 2) d -= n;
    return d;
  }

  function layoutShipSlider(animate) {
    if (!dom.shipCards) return;
    const cards = Array.from(dom.shipCards.querySelectorAll('.ship-card'));
    if (!cards.length) return;
    const track = dom.shipCards;
    const vw = window.innerWidth;
    const { w, sideScale, sideShiftMul, hideSides } = sliderMetrics();
    if (animate) track.classList.add('is-anim');
    else track.classList.remove('is-anim');
    track.style.setProperty('--slide-w', w + 'px');
    const activeIdx = Math.max(0, G.CLASS_ORDER.indexOf(selectedClass));
    const n = cards.length;
    const sideShift = w * sideShiftMul;
    let activeH = 0, sideH = 0;
    for (let i = 0; i < n; i++) {
      const card = cards[i];
      const off = shortestSlideOffset(i, activeIdx, n);
      const isActive = off === 0;
      const absOff = Math.abs(off);
      const scale = isActive ? 1 : sideScale * (absOff > 1 ? 0.86 : 1);
      card.style.transform = 'translate(-50%, -50%) translateX(' + (off * sideShift).toFixed(1) + 'px) scale(' + scale.toFixed(3) + ')';
      card.style.zIndex = String(isActive ? 5 : (off < 0 ? 3 : 2));
      // with 4 ships show the active card plus its two neighbours (far cards cycle around)
      const hidden = (hideSides && !isActive) || absOff > 1;
      card.style.opacity = hidden ? '0' : (isActive ? '1' : '0.82');
      card.style.visibility = hidden ? 'hidden' : 'visible';
      card.style.pointerEvents = hidden ? 'none' : 'auto';
      card.style.filter = isActive ? 'none' : 'saturate(0.82) brightness(0.86)';
      card.classList.toggle('is-slide-active', isActive);
      const h = card.offsetHeight || 0;
      if (isActive) activeH = h;
      else sideH = Math.max(sideH, h * scale);
    }
    track.style.height = Math.ceil(Math.max(activeH, sideH + 14)) + 'px';
    // Park the arrow buttons just outside the side cards (or at the stage edge on phones).
    if (dom.shipSlider) {
      const half = (track.clientWidth || dom.shipSlider.clientWidth) * 0.5;
      const outer = sideShift + (w * sideScale) * 0.5;
      const arrowSize = vw <= 560 ? 40 : 48;
      const edge = hideSides ? 0 : Math.max(-6, Math.min(72, half - outer - arrowSize - 10));
      dom.shipSlider.style.setProperty('--arrow-edge', edge.toFixed(1) + 'px');
    }
    if (!animate) {
      // Enable transitions only after the first (un-animated) placement has painted.
      requestAnimationFrame(() => { if (dom.shipCards) dom.shipCards.classList.add('is-anim'); });
    }
  }

  function renderSliderDots() {
    if (!dom.shipDots) return;
    if (!dom.shipDots.children.length) {
      dom.shipDots.innerHTML = G.CLASS_ORDER.map((id) =>
        '<button type="button" class="ship-dot" data-class="' + id + '" aria-label="เลือก ' + G.CLASSES[id].name + '"></button>'
      ).join('');
    }
    dom.shipDots.querySelectorAll('.ship-dot').forEach((b) => {
      const on = b.getAttribute('data-class') === selectedClass;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function updateRivalPreview() {
    const rd = G.CLASSES[rivalClass];
    if (!dom.rivalPreview || !rd) return;
    dom.rivalPreview.textContent = rd.id === 'dutchie'
      ? 'คู่แข่ง: ' + rd.name + ' (' + rd.en + ') · ราตรีผีสิง'
      : (rd.id === 'dutchman'
        ? 'คู่แข่ง: Flying Dutchman (' + rd.en + ') · ราตรีผีสิง'
        : 'คู่แข่ง: Corsair ' + rd.name + ' (' + rd.en + ')');
  }

  // Update card selection states in place (keeps the DOM alive so the slider glides smoothly).
  function syncMenuCards() {
    if (dom.shipCards) {
      dom.shipCards.querySelectorAll('.ship-card').forEach((el) => {
        const id = el.getAttribute('data-class');
        const sel = id === selectedClass;
        el.classList.toggle('is-selected', sel);
        el.setAttribute('aria-pressed', sel ? 'true' : 'false');
        const chk = el.querySelector('.sc-check');
        if (chk) chk.textContent = sel ? '✓' : String(G.CLASS_ORDER.indexOf(id) + 1);
      });
    }
    updateRivalPreview();
    renderSliderDots();
    layoutShipSlider(true);
  }

  function renderMenuCards() {
    dom.shipCards.classList.remove('is-anim');
    dom.shipCards.innerHTML = G.CLASS_ORDER.map((id, i) => shipCardHTML(id, i)).join('');
    dom.shipCards.querySelectorAll('.ship-card').forEach((el) => {
      el.addEventListener('click', () => {
        if (performance.now() < suppressSlideClickUntil) return;
        AM.Audio.unlock();
        selectClass(el.getAttribute('data-class'));
      });
    });
    refreshCardPreviews();
    updateRivalPreview();
    if (dom.shipDots) dom.shipDots.innerHTML = '';
    renderSliderDots();
    layoutShipSlider(false);
  }

  function selectClass(id, silent) {
    if (!G.CLASSES[id] || id === selectedClass) return;
    selectedClass = id;
    chooseRival();
    if (phase === 'menu') {
      syncMenuCards();
      sim.reset(selectedClass, rivalClass);
      attachShipVisuals();
      clearWorldFx();
    } else {
      renderMenuCards();
    }
    if (!silent) AM.Audio.play.ui();
  }

  function cycleClass(dir) {
    const i = G.CLASS_ORDER.indexOf(selectedClass);
    selectClass(G.CLASS_ORDER[(i + dir + G.CLASS_ORDER.length) % G.CLASS_ORDER.length]);
  }

  function selectClassByIndex(idx) {
    if (idx >= 0 && idx < G.CLASS_ORDER.length) selectClass(G.CLASS_ORDER[idx]);
  }

  /* ── Phase / flow ───────────────────────────────────────── */

  function setPhase(p) {
    phase = p;
    app.classList.remove('phase-menu', 'phase-mp', 'phase-countdown', 'phase-fight', 'phase-roundOver', 'phase-result', 'phase-paused');
    app.classList.add('phase-' + p);
    dom.hud.setAttribute('aria-hidden', (p === 'menu' || p === 'mp') ? 'true' : 'false');
    hintSafeDirty = true;
    if (p !== 'fight' && p !== 'countdown' && p !== 'roundOver') dom.shipHints.classList.remove('is-visible');
  }

  function clearWorldFx() {
    smoke.length = 0; sparks.length = 0; debris.length = 0;
    while (dom.floatLayer.firstChild) dom.floatLayer.removeChild(dom.floatLayer.firstChild);
    floaters.length = 0;
    for (const b of bubbles) {
      if (!b) continue;
      b.active = false; b.until = 0; b.el.classList.remove('is-visible');
    }
    bubbleTimes.length = 0;
    scheduled.length = 0;
    for (let i = 0; i < funnelAcc.length; i++) funnelAcc[i] = 0;
    for (let i = 0; i < wakeAcc.length; i++) wakeAcc[i] = 0;
    for (let i = 0; i < MAX_SHIPS; i++) { burnAcc[i] = 0; damageAcc[i] = 0; sinkAcc[i] = 0; slowAcc[i] = 0; ghostAcc[i] = 0; }
    playerHitFlash = 0; dom.fxHit.style.opacity = 0;
    announceUntil = 0; dom.announce.classList.remove('is-visible');
    cam.shake = 0; hitstop = 0; slowmoT = 0;
    dom.countdown.classList.remove('is-visible');
    for (const nt of nameTags) { if (nt && nt.el) { nt.el.classList.remove('is-visible'); nt.lastText = ''; } }
    resetTouchInputs();
  }

  function configureHudForMatch() {
    const ships = sim.ships;
    const p = ships[0], e = ships[1] || ships[0];
    const opp = localPlayerInfo(1);
    dom.hudPName.textContent = p.def.name;
    dom.hudPSub.textContent = p.def.en;
    dom.hudEName.textContent = e.def.name;
    dom.hudPName.parentElement.classList.toggle('is-long', p.def.name.length > 17);
    dom.hudEName.parentElement.classList.toggle('is-long', e.def.name.length > 17);
    dom.hudESub.textContent = mp.active ? (((opp && opp.nick) || 'RIVAL') + ' · ' + e.def.en) : (((e.classId === 'dutchman' || e.classId === 'dutchie') ? 'GHOST SHIP · ' : 'CORSAIR · ') + e.def.en);
    dom.skillName.textContent = p.def.skillName;
    dom.skillTh.textContent = p.def.skillTh;
    dom.passiveLine.textContent = p.def.passiveText;
    dom.hudTimer.textContent = '0:00';
    lastHudCache = {};
    prevGunReady = [true, true, true];
    lastStatusHtml = new Array(MAX_SHIPS).fill('');
    prevAmmoActive = -1;
    buildRivalsPanel();
  }

  function goToMenu() {
    blurFocus();
    if (mp.room || mp.active) mpCloseRoom();
    mp.inMatch = false; mp.confirmOpen = false; mp.busy = false;
    clearWorldFx();
    resetPauseCopy();
    dom.pauseScreen.hidden = true;
    dom.mpScreen.hidden = true;
    dom.menu.hidden = false;
    dom.resultScreen.hidden = true;
    dom.menu.style.display = '';
    selectRivalIfNeeded();
    sim.reset(selectedClass, rivalClass);
    attachShipVisuals();
    cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1;
    countdownT = 0; resultShown = false; roundOverT = 0;
    renderMenuCards();
    setPhase('menu');
    AM.Audio.play.ui();
  }

  function selectRivalIfNeeded() {
    if (!rivalClass || rivalClass === selectedClass) chooseRival();
  }

  function startMatch(forcedRival) {
    blurFocus();
    AM.Audio.unlock();
    if (forcedRival && G.CLASSES[forcedRival] && forcedRival !== selectedClass) rivalClass = forcedRival;
    selectRivalIfNeeded();
    clearWorldFx();
    sim.reset(selectedClass, rivalClass);
    attachShipVisuals();
    configureHudForMatch();
    cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1;
    keys.left = keys.right = keys.up = keys.down = keys.q = keys.e = keys.space = false;
    pending.boost = false; pending.skill = false; pending.ammo = -1;
    dom.menu.hidden = true;
    dom.pauseScreen.hidden = true;
    dom.resultScreen.hidden = true;
    dom.announce.classList.remove('is-visible');
    announceUntil = 0;
    lastCountNum = -1; countdownT = 3.7; roundOverT = 0; resultShown = false;
    dom.countdown.classList.remove('is-visible');
    setPhase('countdown');
    AM.Audio.play.ui();
  }

  function blurFocus() {
    const ae = document.activeElement;
    if (ae && ae !== document.body && typeof ae.blur === 'function') { try { ae.blur(); } catch (e) { /* ignore */ } }
  }
  function resetPauseCopy() {
    dom.pauseKicker.textContent = 'PAUSED';
    dom.pauseTitle.textContent = 'พักการต่อสู้';
    dom.pauseDesc.innerHTML = touchUI ? 'แตะ “เล่นต่อ” เพื่อกลับเข้าดวล' : 'กด <kbd>P</kbd> หรือ <kbd>ESC</kbd> เพื่อเล่นต่อ';
    dom.btnQuitPauseLabel.textContent = 'กลับเมนูหลัก';
    dom.btnQuitPauseSmall.textContent = 'ออกจากรอบ';
  }
  function showMpLeaveConfirm() {
    mp.confirmOpen = true;
    dom.pauseKicker.textContent = 'ONLINE MATCH';
    dom.pauseTitle.textContent = 'ยอมแพ้รอบนี้?';
    dom.pauseDesc.textContent = 'โหมดเพื่อนพักเกมไม่ได้ — ถ้ายืนยัน เรือของคุณจะจมทันที (รอบดวลยังเล่นต่อจนจบ) แล้วค่อยกลับห้องพร้อมเพื่อน';
    dom.btnQuitPauseLabel.textContent = 'ยอมแพ้ / จมเรือ';
    dom.btnQuitPauseSmall.textContent = 'FORFEIT';
    dom.pauseScreen.hidden = false;
    AM.Audio.play.ui();
  }
  function hideMpLeaveConfirm() {
    mp.confirmOpen = false;
    dom.pauseScreen.hidden = true;
    resetPauseCopy();
  }
  function pauseGame() {
    // โหมด multiplayer: พักเกมไม่ได้ (อีกฝ่ายยังเล่นอยู่) — เปิดแผงถามว่าออกจากการต่อสู้ไหมแทน
    if (mp.inMatch) {
      if (mp.confirmOpen) hideMpLeaveConfirm(); else showMpLeaveConfirm();
      return;
    }
    if (phase !== 'fight' && phase !== 'countdown') return;
    cancelPlayerCharge();
    phaseBeforePause = phase;
    resetPauseCopy();
    setPhase('paused');
    dom.pauseScreen.hidden = false;
    AM.Audio.play.ui();
  }
  function resumeGame() {
    if (phase !== 'paused') return;
    dom.pauseScreen.hidden = true;
    resetPauseCopy();
    setPhase(phaseBeforePause);
    AM.Audio.play.ui();
  }

  function showCountdownNumber(n) {
    if (n > 0) {
      dom.countdownText.textContent = String(n);
      dom.countdownSub.textContent = n === 3
        ? (touchUI ? 'กดปุ่มยิงค้างเพื่อชาร์จ · ปล่อยตอนขึ้น PING! = PERFECT' : 'กดยิงค้างเพื่อชาร์จ · ปล่อยตอนแสง PING! = PERFECT')
        : n === 2
          ? (touchUI ? 'จอยซ้ายบังคับเรือ · ปุ่มยิงอยู่ขวา · กระสุนอยู่กลาง' : 'A / D เลี้ยว · Q ยิงกราบซ้าย · E ยิงกราบขวา')
          : (touchUI ? 'ปุ่ม BOOST = หลบ/กลับลำ · ปุ่มสกิลข้าง ๆ กัน' : 'Shift = Boost หลบหรือกลับลำ');
      dom.countdown.classList.add('is-visible');
      dom.countdownText.classList.remove('is-pop');
      void dom.countdownText.offsetWidth;
      dom.countdownText.classList.add('is-pop');
      AM.Audio.play.count(n);
    } else {
      dom.countdownText.textContent = 'FIGHT!';
      dom.countdownSub.textContent = 'ลุยได้!';
      dom.countdown.classList.add('is-visible');
      dom.countdownText.classList.remove('is-pop');
      void dom.countdownText.offsetWidth;
      dom.countdownText.classList.add('is-pop');
      AM.Audio.play.count(0);
      AM.Audio.play.fight();
      announce('FIGHT!', 'gold', 1.2);
      showBubble(0, pickLine('start'), 'attack', 2, 1.6);
      showBubble(1, pickLine('start'), 'attack', 2, 1.6);
      setPhase('fight');
      setTimeout(() => { if (phase !== 'countdown') dom.countdown.classList.remove('is-visible'); }, 560);
    }
  }

  /* ── Multiplayer flow: ห้อง PeerJS (2–5 คน), lobby, host/guest sync ── */

  function mpErrText(type) {
    switch (type) {
      case 'no-lib': return 'โหลด PeerJS ไม่สำเร็จ — ตรวจว่ามีไฟล์ js/vendor/peerjs.min.js และเปิดเกมผ่านเว็บ/เซิร์ฟเวอร์';
      case 'bad-code': return 'รหัสห้องต้องมี 4 ตัวอักษร';
      case 'not-found': case 'peer-unavailable': return 'ไม่พบห้องนี้ — ตรวจรหัสอีกครั้ง และให้เจ้าของห้องเปิดหน้าห้องค้างไว้';
      case 'full': return 'ห้องเต็มแล้ว! ห้องรับได้สูงสุด 5 คน (เจ้าของห้อง + เพื่อน 4 คน)';
      case 'busy': return 'ห้องนี้กำลังดวลกันอยู่ — รอให้จบรอบก่อน แล้วค่อยเข้าร่วมใหม่';
      case 'unavailable-id': case 'unavailable': return 'สร้างห้องไม่สำเร็จ ลองใหม่อีกครั้ง';
      case 'network': case 'server-error': case 'socket-error': case 'socket-closed': case 'ssl-unavailable':
        return 'เชื่อมต่อเซิร์ฟเวอร์จับคู่ไม่ได้ — ตรวจสอบอินเทอร์เน็ตแล้วลองใหม่';
      case 'conn-error': case 'webrtc':
        return 'เชื่อมต่อกับคู่ต่อสู้ไม่สำเร็จ — ลองใหม่อีกครั้ง (ถ้าใช้ VPN/ไฟร์วอลล์เข้ม อาจบล็อก WebRTC)';
      case 'browser-incompatible': return 'เบราว์เซอร์นี้ไม่รองรับ WebRTC — ลอง Chrome / Edge / Firefox รุ่นใหม่';
      default: return 'เกิดข้อผิดพลาดในการเชื่อมต่อ (' + type + ') — ลองใหม่อีกครั้ง';
    }
  }

  function mpRandomNick() {
    return 'PILOT-' + Math.floor(10 + Math.random() * 90);
  }
  function mpLoadNick() {
    let n = '';
    try { n = localStorage.getItem('airmail_nick') || ''; } catch (e) { /* ignore */ }
    return n || mpRandomNick();
  }
  function mpSaveNick(n) {
    try { localStorage.setItem('airmail_nick', n); } catch (e) { /* ignore */ }
  }
  function mpSanitizeNick(n) {
    n = String(n == null ? '' : n).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 14);
    return n || mpRandomNick();
  }
  function escapeHtml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function mpShowView(view) {
    mp.view = view;
    dom.mpHome.hidden = view !== 'home';
    dom.mpWait.hidden = view !== 'wait';
    dom.mpLobby.hidden = view !== 'lobby';
  }
  function mpSetMsg(text, kind) {
    dom.mpMsg.textContent = text || '';
    dom.mpMsg.className = 'mp-msg' + (kind ? ' mp-msg--' + kind : '');
  }
  function mpSetHomeBusy(busy) {
    mp.busy = busy;
    dom.btnMpJoin.disabled = busy;
    dom.btnMpCreate.disabled = busy;
  }

  function mpResetInputs() {
    for (const inp of mp.remoteInputs) {
      if (!inp) continue;
      inp.steer = 0; inp.throttle = 0;
      inp.firePort = inp.fireStar = inp.fireBow = false;
      inp.boost = false; inp.skill = false; inp.ammo = -1;
    }
    mp.chargeHold.port = mp.chargeHold.star = mp.chargeHold.bow = false;
    mp.chargeLock.port = mp.chargeLock.star = mp.chargeLock.bow = false;
  }

  // ลำดับเรือฝั่ง local: local[0] = เราเสมอ, local[1..] = ผู้เล่นคนอื่นเรียงตาม host index
  // เก็บ mp.order (local → host) และ mp.toLocal (host → local)
  function mpComputeOrder(total, me) {
    me = clamp(me | 0, 0, Math.max(0, total - 1));
    const order = [me];
    for (let h = 0; h < total; h++) if (h !== me) order.push(h);
    const inv = new Array(total);
    for (let li = 0; li < order.length; li++) inv[order[li]] = li;
    mp.order = order;
    mp.toLocal = inv;
    return inv;
  }

  // คลาสเรือที่จะใช้โชว์ใน lobby (local order: เรา + คนอื่น)
  function mpRosterClassesForAttract() {
    const list = mp.players, me = mp.myIdx, n = list.length;
    const myPl = list[me];
    const myCls = (myPl && G.CLASSES[myPl.cls]) ? myPl.cls : (G.CLASSES[mp.myClass] ? mp.myClass : 'mail');
    const out = [myCls];
    for (let h = 0; h < n; h++) {
      if (h === me) continue;
      const pl = list[h];
      out.push(pl && G.CLASSES[pl.cls] ? pl.cls : 'merry');
    }
    if (out.length < 2) out.push(myCls === 'merry' ? 'mail' : 'merry');
    return out;
  }

  // ฉากฉายพื้นหลังในหน้า lobby (แสดงเรือของทุกคนในห้องตามคลาสที่เลือกจริง)
  function mpStartAttract() {
    if (mp.active) {
      const cls = mpRosterClassesForAttract();
      mpComputeOrder(cls.length, mp.myIdx);
      sim.resetRoster(cls);
    } else {
      sim.reset(selectedClass, rivalClass);
    }
    attachShipVisuals();
    cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1;
    keys.left = keys.right = keys.up = keys.down = keys.q = keys.e = keys.space = false;
    pending.boost = false; pending.skill = false; pending.ammo = -1;
    dom.countdown.classList.remove('is-visible');
    dom.announce.classList.remove('is-visible');
    announceUntil = 0;
    cancelPlayerCharge();
    clearWorldFx();
  }

  function mpCloseRoom(notify) {
    clearTimeout(mp.startTimer); mp.startTimer = null;
    const room = mp.room;
    mp.room = null;
    if (room) {
      try { if (notify !== false && mp.role === 'guest' && room.isConnected()) room.send({ t: 'leave' }); } catch (e) { /* ignore */ }
      room.close();
    }
    mp.active = false; mpSetHomeBusy(false); mp.role = null; mp.code = '';
    mp.players = []; mp.cids = []; mp.matchPlayers = []; mp.cidMatch = {};
    mp.myIdx = 0; mp.myReady = false; mp.inMatch = false; mp.rematchPending = false;
    mp.order = [0]; mp.toLocal = [0];
    mp.remoteInputs = []; mp.inputAt = []; mp.heardAt = {};
    mp.eventQueue.length = 0; mp.killQueue.length = 0;
    mpResetInputs();
    app.classList.remove('is-ffa');
    if (dom.duelRivals) { dom.duelRivals.hidden = true; dom.duelRivals.innerHTML = ''; }
  }

  function openMpScreen(msg, kind) {
    AM.Audio.unlock();
    cancelPlayerCharge();
    clearWorldFx();
    dom.menu.hidden = true;
    dom.pauseScreen.hidden = true;
    dom.resultScreen.hidden = true;
    dom.mpScreen.hidden = false;
    blurFocus();
    dom.mpNick.value = mp.nick || mpLoadNick();
    dom.mpCodeInput.value = '';
    mpShowView('home');
    mpSetMsg(msg || '', kind || '');
    mp.inMatch = false; mpSetHomeBusy(false); mp.confirmOpen = false; mp.rematchPending = false;
    resetPauseCopy();
    mpStartAttract();
    setPhase('mp');
    AM.Audio.play.ui();
  }

  function mpBackFromHome() {
    if (mp.busy) return;
    mpCloseRoom(false);
    dom.mpScreen.hidden = true;
    goToMenu();
  }

  function mpLeaveLobbyToHome() {
    const wasActive = mp.active;
    const wasHost = mp.role === 'host';
    if (wasActive && mp.role === 'guest' && mp.room && mp.room.isConnected()) {
      try { mp.room.send({ t: 'leave' }); } catch (e) { /* ignore */ }
    }
    mpCloseRoom(false);
    mpShowView('home');
    dom.mpNick.value = mp.nick || mpLoadNick();
    mpSetMsg(wasActive ? (wasHost ? 'ปิดห้องแล้ว' : 'ออกจากห้องแล้ว') : '', 'info');
    mpStartAttract();
    setPhase('mp');
    AM.Audio.play.ui();
  }

  function mpEscape() {
    if (mp.busy) return;
    if (mp.view === 'home') { mpBackFromHome(); return; }
    mpLeaveLobbyToHome();
  }

  function mpNewRoom() {
    const room = new AM.MP.Room({});
    room.h = {
      onWaiting: (code) => { if (mp.room !== room) return; mpOnWaiting(code); },
      onOpen: (cid) => { if (mp.room !== room) return; mpOnConnOpen(cid); },
      onData: (cid, msg) => { if (mp.room !== room) return; mpOnData(cid, msg); },
      onClose: (cid) => { if (mp.room !== room) return; mpOnConnClose(cid); },
      onError: (type) => { if (mp.room !== room) return; mpOnRoomError(type); }
    };
    return room;
  }

  function mpCreateRoom() {
    if (mp.active || mp.busy) return;
    AM.Audio.unlock();
    mp.nick = mpSanitizeNick(dom.mpNick.value); mpSaveNick(mp.nick);
    dom.mpNick.value = mp.nick;
    mp.myClass = G.CLASSES[selectedClass] ? selectedClass : 'mail';
    mp.players = [{ nick: mp.nick, cls: mp.myClass, ready: false }];
    mp.cids = [0];
    mp.matchPlayers = []; mp.cidMatch = {}; mp.heardAt = {};
    mp.myIdx = 0; mp.myReady = false; mp.rematchPending = false;
    mp.code = '';
    mp.remoteInputs = []; mp.inputAt = [];
    mpResetInputs();
    mpSetMsg('');
    const room = mpNewRoom();
    room.rejectReason = 'full';
    mp.room = room;
    mp.active = true; mpSetHomeBusy(true); mp.role = 'host';
    mpShowView('wait');
    dom.mpCodeBig.textContent = '····';
    dom.mpWaitStatus.textContent = 'กำลังสร้างห้อง…';
    mpStartAttract();
    room.host();
  }

  function mpJoinRoom() {
    if (mp.active || mp.busy) return;
    AM.Audio.unlock();
    const code = AM.MP.normalizeCode(dom.mpCodeInput.value);
    if (code.length < AM.MP.CODE_LEN) { mpSetMsg('กรุณาใส่รหัสห้อง 4 ตัวอักษร', 'error'); return; }
    mp.nick = mpSanitizeNick(dom.mpNick.value); mpSaveNick(mp.nick);
    dom.mpNick.value = mp.nick;
    mp.myClass = G.CLASSES[selectedClass] ? selectedClass : 'mail';
    mp.players = []; mp.cids = []; mp.matchPlayers = []; mp.cidMatch = {}; mp.heardAt = {};
    mp.myIdx = 0; mp.myReady = false; mp.rematchPending = false;
    mp.code = code;
    mp.remoteInputs = []; mp.inputAt = [];
    mpResetInputs();
    dom.mpCodeInput.value = code;
    const room = mpNewRoom();
    mp.room = room;
    mp.active = true; mpSetHomeBusy(true); mp.role = 'guest';
    mpSetMsg('กำลังเชื่อมต่อห้อง ' + code + '…', 'info');
    room.join(code);
  }

  function mpOnWaiting(code) {
    mp.code = code;
    mpSetHomeBusy(false);
    dom.mpCodeBig.textContent = code;
    dom.mpWaitStatus.textContent = 'รอเพื่อนเข้าห้อง… (เปิดหน้านี้ค้างไว้)';
    AM.Audio.play.ui();
  }

  function mpOnConnOpen(cid) {
    mp.heardAt[cid] = state.t;
    if (mp.role === 'guest') {
      // guest ทักทายเจ้าของห้องก่อน
      mp.room.send({ t: 'hello', nick: mp.nick, cls: mp.myClass });
    } else if (mp.role === 'host') {
      if (mp.view === 'wait') dom.mpWaitStatus.textContent = 'มีเพื่อนต่อเข้ามาแล้ว — กำลังเข้าห้องรอ…';
    }
  }

  function mpOnConnClose(cid) {
    if (mp.role === 'host') { mpHostRemovePlayer(cid); return; }
    // guest: เจ้าของห้อง/การเชื่อมต่อขาดหาย
    mpOnPeerGone(mp.inMatch ? 'เจ้าของห้องหลุดการเชื่อมต่อ — การต่อสู้ถูกยกเลิก' : 'การเชื่อมต่อกับห้องขาดหาย');
  }

  // ── roster sync (host เป็นคนถือ roster จริง แล้วกระจายให้ทุก guest) ──
  function mpHostBroadcastRoster() {
    if (mp.role !== 'host' || !mp.room) return;
    const players = mpPublicPlayers();
    for (let i = 1; i < mp.players.length; i++) {
      const cid = mp.cids[i];
      if (cid) mp.room.sendTo(cid, { t: 'roster', you: i, players });
    }
  }
  function mpHostSyncSelf() {
    if (mp.role !== 'host' || !mp.players[0]) return;
    mp.myClass = mp.players[0].cls;
    mp.myReady = !!mp.players[0].ready;
  }
  // guest: รับ roster จาก host
  function mpApplyRoster(players, you) {
    if (!Array.isArray(players)) return;
    mp.players = players.slice(0, MAX_SHIPS).map((p) => ({
      nick: mpSanitizeNick(p.nick),
      cls: G.CLASSES[p.cls] ? p.cls : 'mail',
      ready: !!p.ready
    }));
    mp.myIdx = clamp(you | 0, 0, Math.max(0, mp.players.length - 1));
    if (mp.players[mp.myIdx]) {
      mp.myClass = mp.players[mp.myIdx].cls;
      mp.myReady = !!mp.players[mp.myIdx].ready;
    }
  }

  function mpHostOnHello(cid, msg) {
    if (mp.role !== 'host' || !mp.room || !mp.room.isConnected()) return;
    if (mp.cids.indexOf(cid) >= 0) return; // hello ซ้ำ
    if (mp.inMatch || mp.players.length >= MAX_SHIPS) {
      mp.room.sendTo(cid, { t: 'reject', reason: mp.inMatch ? 'busy' : 'full' });
      mp.room.dropConn(cid, 320);
      return;
    }
    const cls = G.CLASSES[msg.cls] ? msg.cls : 'mail';
    mp.players.push({ nick: mpSanitizeNick(msg.nick), cls, ready: false });
    mp.cids.push(cid);
    // มีคนใหม่เข้า: รีเซ็ตความพร้อมของทุกคน กันเริ่มเกมก่อนคนใหม่เลือกเรือ
    for (const p of mp.players) p.ready = false;
    mpHostSyncSelf();
    mp.room.sendTo(cid, { t: 'welcome', you: mp.players.length - 1, players: mpPublicPlayers() });
    mpHostBroadcastRoster();
    if (phase === 'mp') {
      if (mp.view === 'wait') mpEnterLobby(null);
      else if (mp.view === 'lobby') { mp.lobbyNotice = ''; mpStartAttract(); mpRenderLobby(); }
    }
    AM.Audio.play.ui();
  }

  function mpHostRemovePlayer(cid) {
    if (mp.role !== 'host') return;
    const i = mp.cids.indexOf(cid);
    if (i <= 0) return;
    const pl = mp.players[i];
    mp.players.splice(i, 1);
    mp.cids.splice(i, 1);
    // ถ้าอยู่ระหว่างดวล: เรือของผู้เล่นที่หลุดจะจมทันที (ผ่าน killQueue ในสเต็ปถัดไป) — รอบดวลเล่นต่อจนจบ
    if (mp.inMatch) {
      const mi = mp.cidMatch[cid];
      if (mi !== undefined && mi > 0) mp.killQueue.push(mi);
      delete mp.cidMatch[cid];
    }
    if (!mp.inMatch && phase === 'mp' && mp.view === 'lobby') {
      for (const p of mp.players) p.ready = false;
      mpHostSyncSelf();
      mpHostBroadcastRoster();
      const who = pl ? (pl.nick + ' ออกจากห้องแล้ว') : 'มีผู้เล่นออกจากห้อง';
      mp.lobbyNotice = mp.players.length < 2 ? (who + ' — แชร์รหัส ' + mp.code + ' ชวนเพื่อนใหม่เข้าได้เลย') : who;
      mpStartAttract();
      mpRenderLobby();
      AM.Audio.play.ui();
    } else {
      // ระหว่างดวล: แค่กระจาย roster ใหม่ให้คนที่เหลือ (มีผลรอบถัดไป / ตอนกลับ lobby)
      mpHostBroadcastRoster();
    }
  }

  // host: กลับเข้าห้องรอ (แจ้งทุก guest) — ใช้ตอนจบรอบกด "กลับห้องเลือกเรือ", ผู้เล่นออกหมด, ขอ rematch ไม่ได้ ฯลฯ
  function mpHostGoLobby(notice) {
    if (mp.role !== 'host') return;
    mp.inMatch = false; mp.rematchPending = false; mp.confirmOpen = false;
    mp.killQueue.length = 0; mp.cidMatch = {};
    for (const p of mp.players) p.ready = false;
    mpHostSyncSelf();
    const players = mpPublicPlayers();
    const room = mp.room;
    if (room && room.isConnected()) {
      room.rejectReason = 'full';
      for (let i = 1; i < mp.players.length; i++) {
        const cid = mp.cids[i];
        if (cid) room.sendTo(cid, { t: 'toLobby', you: i, players, msg: notice || '' });
      }
    }
    const keepNotice = notice || null;
    mpEnterLobby(keepNotice);
  }

  function mpEnterLobby(msg) {
    clearTimeout(mp.startTimer); mp.startTimer = null;
    if (!mp.room || !mp.room.isConnected()) return;
    blurFocus();
    mpSetHomeBusy(false);
    if (mp.role === 'host' && mp.room) mp.room.rejectReason = 'full';
    mp.inMatch = false;
    mp.myReady = false; mp.rematchPending = false;
    if (mp.role === 'host') {
      for (const p of mp.players) p.ready = false;
      mpHostSyncSelf();
      mp.cidMatch = {};
    } else if (mp.players[mp.myIdx]) {
      mp.players[mp.myIdx].ready = false;
    }
    mp.confirmOpen = false;
    mp.lobbyNotice = msg ? String(msg) : '';
    resetPauseCopy();
    dom.menu.hidden = true; dom.pauseScreen.hidden = true; dom.resultScreen.hidden = true;
    dom.mpScreen.hidden = false;
    mpShowView('lobby');
    mpSetMsg('');
    mpStartAttract();
    setPhase('mp');
    mpRenderLobby();
    AM.Audio.play.ui();
  }

  function mpRenderLobby() {
    const list = mp.players;
    const n = list.length;
    const me = mp.myIdx;
    if (list[me]) { mp.myClass = list[me].cls; mp.myReady = !!list[me].ready; }
    let html = '';
    for (let h = 0; h < n; h++) {
      const pl = list[h];
      const def = G.CLASSES[pl.cls] || G.CLASSES.mail;
      const isSelf = h === me;
      const isHost = h === 0;
      const tag = isSelf ? 'YOU' : (isHost ? 'HOST' : 'RIVAL');
      const tagCls = 'mp-ptag' + (isSelf ? '' : (isHost ? ' mp-ptag--host' : ' mp-ptag--rival'));
      const cardCls = 'mp-player ' + (isSelf ? 'mp-player--you' : 'mp-player--rival');
      html += '<div class="' + cardCls + '" style="--accent:' + (CLASS_ACCENT[pl.cls] || '#f49455') + '">' +
        '<div class="mp-player-top"><span class="' + tagCls + '">' + tag + '</span>' +
        '<span class="mp-ready' + (pl.ready ? ' is-on' : '') + '">' + (pl.ready ? 'พร้อม ✓' : 'ยังไม่พร้อม') + '</span></div>' +
        '<strong>' + escapeHtml(pl.nick) + '</strong>' +
        '<em>' + def.name + ' · ' + def.th + '</em></div>';
    }
    if (n < MAX_SHIPS) {
      html += '<div class="mp-player mp-player--empty">' +
        '<div class="mp-player-top"><span class="mp-ptag mp-ptag--empty">OPEN</span></div>' +
        '<strong>ช่องว่าง</strong><em>รหัส ' + escapeHtml(mp.code || '----') + ' · เข้าได้อีก ' + (MAX_SHIPS - n) + ' คน</em></div>';
    }
    dom.mpPlayers.innerHTML = html;
    dom.mpPlayers.classList.toggle('is-solo', n < 2);
    dom.mpLobbyCode.textContent = mp.code || '----';
    dom.mpLobbyCount.textContent = 'ผู้เล่น ' + n + ' / ' + MAX_SHIPS;
    dom.mpShipCards.innerHTML = G.CLASS_ORDER.map((id, i) => shipCardHTML(id, i, mp.myClass)).join('');
    dom.mpShipCards.querySelectorAll('.ship-card').forEach((el) => {
      el.addEventListener('click', () => {
        AM.Audio.unlock();
        mpSetClass(el.getAttribute('data-class'));
      });
    });
    refreshCardPreviews();
    const label = dom.btnMpReady.querySelector('span');
    if (label) label.textContent = mp.myReady ? 'ยกเลิกพร้อม' : 'พร้อม!';
    dom.btnMpReady.classList.toggle('is-ready-on', mp.myReady);
    let hint;
    const others = [];
    for (let h = 0; h < n; h++) if (h !== me) others.push(list[h]);
    const allReady = n >= 2 && list.every((p) => p.ready);
    const othersReady = others.length > 0 && others.every((p) => p.ready);
    if (allReady) hint = 'ทุกคนพร้อมแล้ว! กำลังเริ่มการต่อสู้…';
    else if (othersReady && !mp.myReady) hint = (others.length === 1 ? 'คู่ต่อสู้พร้อมแล้ว! ' : 'เพื่อนทุกคนพร้อมแล้ว! ') + 'กด “พร้อม!” เพื่อเริ่ม';
    else if (mp.myReady) hint = 'คุณพร้อมแล้ว — รอเพื่อนคนอื่นกดพร้อม…';
    else if (n < 2) hint = 'แชร์รหัสห้อง ' + (mp.code || '----') + ' ให้เพื่อนเปิดเว็บนี้ → เล่นกับเพื่อน → ใส่รหัส → เข้าร่วม (ห้องละได้ถึง 5 คน)';
    else hint = 'เลือกเรือของคุณ แล้วกด “พร้อม!” — เมื่อทุกคนในห้องพร้อม การต่อสู้จะเริ่มทันที';
    if (mp.lobbyNotice && !mp.myReady) hint = mp.lobbyNotice;
    dom.mpLobbyHint.textContent = hint;
  }

  function mpSetClass(id) {
    if (phase !== 'mp' || mp.view !== 'lobby' || !mp.room || !mp.room.isConnected() || mp.inMatch) return;
    if (!G.CLASSES[id] || id === mp.myClass) return;
    const me = mp.myIdx;
    if (!mp.players[me]) return;
    mp.players[me].cls = id;
    mp.players[me].ready = false;
    mp.myClass = id; mp.myReady = false; mp.lobbyNotice = '';
    clearTimeout(mp.startTimer); mp.startTimer = null;
    if (mp.role === 'host') { mpHostSyncSelf(); mpHostBroadcastRoster(); }
    else mp.room.send({ t: 'lobby', cls: id, ready: 0 });
    mpStartAttract();
    mpRenderLobby();
    mpMaybeStartMp();
    AM.Audio.play.ui();
  }
  function mpCycleClass(dir) {
    const i = G.CLASS_ORDER.indexOf(mp.myClass);
    mpSetClass(G.CLASS_ORDER[(i + dir + G.CLASS_ORDER.length) % G.CLASS_ORDER.length]);
  }

  function mpToggleReady() {
    if (phase !== 'mp' || mp.view !== 'lobby' || !mp.room || !mp.room.isConnected() || mp.inMatch) return;
    const me = mp.myIdx;
    if (!mp.players[me]) return;
    const next = !mp.players[me].ready;
    mp.players[me].ready = next;
    mp.myReady = next; mp.lobbyNotice = '';
    clearTimeout(mp.startTimer); mp.startTimer = null;
    if (mp.role === 'host') { mpHostSyncSelf(); mpHostBroadcastRoster(); }
    else mp.room.send({ t: 'lobby', cls: mp.players[me].cls, ready: next ? 1 : 0 });
    mpRenderLobby();
    AM.Audio.play.ui();
    mpMaybeStartMp();
  }

  function mpMaybeStartMp() {
    if (mp.role !== 'host' || mp.inMatch || phase !== 'mp' || mp.view !== 'lobby') return;
    const ok = !!(mp.room && mp.room.isConnected() && mp.players.length >= 2 && mp.players.every((p) => p.ready));
    if (!ok) { clearTimeout(mp.startTimer); mp.startTimer = null; return; }
    if (mp.startTimer) return;
    mp.startTimer = setTimeout(() => {
      mp.startTimer = null;
      if (mp.role === 'host' && mp.active && !mp.inMatch && phase === 'mp' && mp.view === 'lobby' &&
          mp.room && mp.room.isConnected() && mp.players.length >= 2 && mp.players.every((p) => p.ready)) {
        mpHostBeginMatch();
      }
    }, 800);
  }

  // host: เริ่มแมตช์ให้ทุกคน (ส่ง start แบบ personalize: you = host index ของผู้รับ, players = roster เรียง host index)
  function mpHostBeginMatch() {
    if (mp.role !== 'host' || !mp.room || !mp.room.isConnected()) return;
    if (mp.players.length < 2) { mpHostGoLobby('ต้องมีผู้เล่นอย่างน้อย 2 คน — รอเพื่อนเข้าห้องก่อนแล้วค่อยเริ่ม'); return; }
    const roster = mp.players.map((p, i) => ({ nick: p.nick, cls: G.CLASSES[p.cls] ? p.cls : (i === 0 ? 'mail' : 'merry') }));
    mp.matchPlayers = roster;
    mp.cidMatch = {};
    for (let i = 1; i < mp.players.length; i++) {
      const cid = mp.cids[i];
      if (!cid) continue;
      mp.cidMatch[cid] = i;
      mp.room.sendTo(cid, { t: 'start', you: i, players: roster });
    }
    mp.myIdx = 0;
    mpStartMpMatch();
  }

  function mpHostRematch() {
    if (mp.role !== 'host' || !mp.room || !mp.room.isConnected()) return;
    mpHostBeginMatch();
  }

  // เริ่มแมตช์ multiplayer ฝั่ง local — ใช้ mp.matchPlayers (host index) + mp.myIdx ของเรา
  function mpStartMpMatch() {
    blurFocus();
    if (!mp.matchPlayers || !mp.matchPlayers.length) mp.matchPlayers = mp.players.map((p) => ({ nick: p.nick, cls: p.cls }));
    if (mp.matchPlayers.length < 2) { if (mp.role === 'host') mpHostGoLobby(null); return; }
    const n = mp.matchPlayers.length;
    mp.myIdx = clamp(mp.myIdx | 0, 0, n - 1);
    mpComputeOrder(n, mp.myIdx);
    const classes = mp.order.map((h, li) => {
      const pl = mp.matchPlayers[h];
      return (pl && G.CLASSES[pl.cls]) ? pl.cls : (li === 0 ? 'mail' : 'merry');
    });
    clearTimeout(mp.startTimer); mp.startTimer = null;
    mp.inMatch = true; mp.rematchPending = false; mp.confirmOpen = false; mp.busy = false; mp.lobbyNotice = '';
    for (const p of mp.players) p.ready = false;
    mp.myReady = false;
    // host: เตรียม input ของ guest แต่ละคน (index = host index = local index ของ host)
    mp.remoteInputs = [];
    mp.inputAt = [];
    for (let i = 0; i < n; i++) {
      mp.remoteInputs.push(i === 0 ? null : mpMakeNetInput());
      mp.inputAt.push(state.t);
    }
    mp.chargeHold.port = mp.chargeHold.star = mp.chargeHold.bow = false;
    mp.chargeLock.port = mp.chargeLock.star = mp.chargeLock.bow = false;
    mp.snapAcc = 0; mp.eventQueue.length = 0; mp.killQueue.length = 0;
    if (mp.role === 'host' && mp.room) mp.room.rejectReason = 'busy';
    resetPauseCopy();
    cancelPlayerCharge();
    clearWorldFx();
    dom.mpScreen.hidden = true;
    dom.menu.hidden = true;
    dom.pauseScreen.hidden = true;
    dom.resultScreen.hidden = true;
    sim.resetRoster(classes);
    attachShipVisuals();
    configureHudForMatch();
    cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1;
    keys.left = keys.right = keys.up = keys.down = keys.q = keys.e = keys.space = false;
    pending.boost = false; pending.skill = false; pending.ammo = -1;
    dom.announce.classList.remove('is-visible');
    announceUntil = 0;
    lastCountNum = -1; countdownT = 3.7; roundOverT = 0; resultShown = false;
    dom.countdown.classList.remove('is-visible');
    setPhase('countdown');
    AM.Audio.play.ui();
  }

  function mpResultRematch() {
    if (!mp.room || !mp.room.isConnected()) { mpOnPeerGone(); return; }
    if (mp.role === 'host') { mpHostRematch(); return; }
    if (mp.rematchPending) return;
    mp.rematchPending = true;
    mp.room.send({ t: 'rematch' });
    const label = dom.btnRematch.querySelector('span');
    if (label) label.textContent = 'ขอสู้ใหม่แล้ว — รอเจ้าของห้อง…';
    AM.Audio.play.ui();
  }

  // ปุ่ม "กลับห้องเลือกเรือ" / Esc ตอนหน้าผล
  function mpReturnToLobby(sendMsg, notice) {
    if (!mp.room || !mp.room.isConnected()) { mpOnPeerGone(); return; }
    if (mp.role === 'host') mpHostGoLobby(null);
    else mp.room.send({ t: 'toLobby' });
  }

  // ยอมแพ้ระหว่างดวล (จากแผงยืนยันออกจากห้อง) — เรือ שלנוจม รอบดวลยังเล่นต่อจนจบ
  function mpForfeitToLobby() {
    if (!mp.inMatch) return;
    mp.confirmOpen = false;
    resetPauseCopy(); dom.pauseScreen.hidden = true;
    if (mp.role === 'host') mp.killQueue.push(0);
    else if (mp.room && mp.room.isConnected()) mp.room.send({ t: 'forfeit' });
    AM.Audio.play.ui();
  }

  // กลับหน้า "เล่นกับเพื่อน" (ใช้เมื่อเจ้าของห้องหลุด / ห้องปิด / ข้อผิดพลาดร้ายแรง)
  function mpOnPeerGone(note) {
    const wasMatch = mp.inMatch;
    mpCloseRoom(false);
    dom.mpScreen.hidden = false;
    dom.menu.hidden = true; dom.pauseScreen.hidden = true; dom.resultScreen.hidden = true;
    mp.confirmOpen = false;
    resetPauseCopy();
    clearWorldFx();
    mpShowView('home');
    dom.mpNick.value = mp.nick || mpLoadNick();
    mpSetMsg(note || (wasMatch ? 'คู่ต่อสู้หลุดการเชื่อมต่อ — การต่อสู้ถูกยกเลิก' : 'คู่ต่อสู้หลุดการเชื่อมต่อ'), 'error');
    mpStartAttract();
    setPhase('mp');
    AM.Audio.play.denied();
  }

  function mpOnRoomError(type) {
    mpCloseRoom(false);
    mpShowView('home');
    mpSetMsg(mpErrText(type), 'error');
    if (phase !== 'mp') { openMpScreen(mpErrText(type), 'error'); return; }
    mpStartAttract();
    AM.Audio.play.denied();
  }

  /* ── ระหว่างดวล: ข้อความ + snapshot ── */

  function mpOnHostData(cid, msg) {
    switch (msg.t) {
      case 'ping':
        mp.room.sendTo(cid, { t: 'pong' });
        break;
      case 'hello':
        mpHostOnHello(cid, msg);
        break;
      case 'lobby': {
        const i = mp.cids.indexOf(cid);
        if (i <= 0 || mp.inMatch) return;
        const pl = mp.players[i];
        if (!pl) return;
        if (G.CLASSES[msg.cls]) pl.cls = msg.cls;
        pl.ready = !!msg.ready;
        clearTimeout(mp.startTimer); mp.startTimer = null;
        mpHostBroadcastRoster();
        if (phase === 'mp' && mp.view === 'lobby') { mpStartAttract(); mpRenderLobby(); mpMaybeStartMp(); }
        break;
      }
      case 'in': {
        if (!mp.inMatch) return;
        const hi = mp.cidMatch[cid];
        if (hi === undefined || hi <= 0) return;
        const inp = mp.remoteInputs[hi];
        if (!inp) return;
        inp.steer = clamp(+msg.steer || 0, -1, 1);
        inp.throttle = clamp(+msg.throttle || 0, -1, 1);
        inp.firePort = !!msg.fp; inp.fireStar = !!msg.fs; inp.fireBow = !!msg.fb;
        if (msg.boost) inp.boost = true;
        if (msg.skill) inp.skill = true;
        if (msg.ammo >= 0 && msg.ammo <= 3) inp.ammo = msg.ammo;
        mp.inputAt[hi] = state.t;
        break;
      }
      case 'rematch':
        if (!mp.inMatch) return;
        if (phase === 'result' || phase === 'roundOver') mpHostRematch();
        break;
      case 'toLobby':
        if (mp.inMatch || phase === 'result' || phase === 'roundOver') mpHostGoLobby(null);
        break;
      case 'forfeit': {
        if (!mp.inMatch) return;
        const hi = mp.cidMatch[cid];
        if (hi !== undefined && hi > 0) mp.killQueue.push(hi);
        break;
      }
      case 'leave':
        mpHostRemovePlayer(cid);
        break;
      default: break;
    }
  }

  function mpOnGuestData(cid, msg) {
    switch (msg.t) {
      case 'pong': break;
      case 'welcome': {
        if (mp.role !== 'guest') return;
        mpApplyRoster(msg.players, msg.you);
        mpEnterLobby(null);
        break;
      }
      case 'roster': {
        if (mp.role !== 'guest' || mp.inMatch) return;
        mpApplyRoster(msg.players, msg.you);
        mp.rematchPending = false;
        if (phase === 'mp' && mp.view === 'lobby') {
          mpStartAttract();
          mpRenderLobby();
        }
        break;
      }
      case 'start': {
        if (mp.role !== 'guest') return;
        if (!Array.isArray(msg.players) || msg.players.length < 2) return;
        mp.matchPlayers = msg.players.slice(0, MAX_SHIPS).map((p) => ({
          nick: mpSanitizeNick(p.nick), cls: G.CLASSES[p.cls] ? p.cls : 'mail'
        }));
        mp.myIdx = clamp(msg.you | 0, 0, mp.matchPlayers.length - 1);
        mp.rematchPending = false;
        mpStartMpMatch();
        break;
      }
      case 'snap':
        if (mp.role === 'guest') mpOnSnapshot(msg);
        break;
      case 'toLobby': {
        if (mp.role !== 'guest') return;
        mp.inMatch = false; mp.rematchPending = false; mp.confirmOpen = false;
        if (Array.isArray(msg.players)) mpApplyRoster(msg.players, msg.you);
        mpEnterLobby(msg.msg ? String(msg.msg) : null);
        break;
      }
      case 'reject': {
        mpCloseRoom(false);
        const txt = mpErrText(msg.reason === 'busy' ? 'busy' : 'full');
        mpShowView('home');
        mpSetMsg(txt, 'error');
        mpStartAttract();
        if (phase !== 'mp') { openMpScreen(txt, 'error'); } else { AM.Audio.play.denied(); }
        break;
      }
      default: break;
    }
  }

  function mpOnData(cid, msg) {
    if (!msg || typeof msg !== 'object') return;
    mp.heardAt[cid] = state.t;
    if (mp.role === 'host') mpOnHostData(cid, msg); else mpOnGuestData(cid, msg);
  }

  function mpSendInput(inp) {
    if (!mp.room || !mp.room.isConnected()) return;
    mp.room.send({
      t: 'in', steer: inp.steer, throttle: inp.throttle,
      fp: inp.firePort ? 1 : 0, fs: inp.fireStar ? 1 : 0, fb: inp.fireBow ? 1 : 0,
      boost: inp.boost ? 1 : 0, skill: inp.skill ? 1 : 0, ammo: inp.ammo >= 0 ? inp.ammo : -1
    });
  }

  // guest: รับ snapshot จาก host (host index → local index ผ่าน mp.toLocal)
  function mpOnSnapshot(msg) {
    if (mp.role !== 'guest' || !mp.inMatch) return;
    mp.recvCount++;
    const evs = AM.Net.applySnapshot(sim, msg, {
      toLocal: mp.toLocal,
      localIdx: 0,
      localChargeFilter: (key, netCharge) => {
        if (mp.chargeHold[key]) return false; // กำลังชาร์จเองอยู่ → ใช้ค่าที่ทำนายไว้
        if (mp.chargeLock[key]) {             // เพิ่งปล่อยไก → รอจนกว่า host จะยิงจบ
          if (!netCharge[0] && !netCharge[2]) { mp.chargeLock[key] = false; return true; }
          return false;
        }
        return true;
      }
    });
    if (evs.length) for (let i = 0; i < evs.length; i++) sim.events.push(evs[i]);
  }

  // guest: ทำนายสถานะการชาร์จของเรือเราเองล่วงหน้า (ให้หลอดชาร์จ/ลูกศรเล็ง/จังหวะ PERFECT ตอบสนองทันที)
  function mpPredictLocalCharge(dt) {
    const p = sim.ships[0];
    if (!p || !p.charge) return;
    const map = [['port', keys.q], ['star', keys.e], ['bow', keys.space]];
    for (let i = 0; i < 3; i++) {
      const key = map[i][0], down = map[i][1];
      const c = p.charge[key];
      const params = G.CHARGE[key === 'bow' ? 'bow' : 'side'];
      if (down) {
        mp.chargeHold[key] = true;
        if (!c.down) {
          c.down = true; c.t = 0; c.pinged = false;
          if (p.guns[key] <= 0.001) { c.active = true; c.wait = false; }
          else { c.wait = true; c.active = false; }
        } else if (c.active) {
          c.t = Math.min(params.full, c.t + dt);
          if (!c.pinged && c.t >= params.perfectStart) c.pinged = true;
        } else if (c.wait && p.guns[key] <= 0.001) {
          c.wait = false; c.active = true; c.t = 0; c.pinged = false;
        }
      } else {
        mp.chargeHold[key] = false;
        if (c.down || c.active || c.wait) {
          if (c.active) mp.chargeLock[key] = true;
          c.down = false; c.wait = false; c.active = false; c.t = 0; c.pinged = false;
        }
      }
    }
  }

  // guest: ระหว่างรับ snapshot ห่าง ๆ ให้ extrapolate การเคลื่อนที่ล่วงหน้าแบบ dead-reckoning
  function mpGuestAdvance(dtReal) {
    const projs = sim.projectiles;
    for (let i = projs.length - 1; i >= 0; i--) {
      const p = projs[i];
      p.age += dtReal;
      if (p.age >= p.life) { projs.splice(i, 1); continue; }
      p.vy -= p.g * dtReal;
      p.y += p.vy * dtReal; p.x += p.vx * dtReal; p.z += p.vz * dtReal;
      if (p.y < FLIGHT_Y - 4.3) projs.splice(i, 1);
    }
    if (phase === 'fight') {
      for (let i = 0; i < sim.ships.length; i++) {
        const s = sim.ships[i];
        if (!s || !s.alive) continue;
        s.hdg += s.angVel * dtReal;
        s.x += s.vx * dtReal; s.z += s.vz * dtReal;
      }
      // ลด timer ของเรือเราเองระหว่างรอ snapshot (ให้หลอด reload/คูลดาวน์ลื่นขึ้น)
      const lp = sim.ships[0];
      if (lp && lp.alive) {
        for (let k = 0; k < 3; k++) { const kk = k === 0 ? 'port' : k === 1 ? 'star' : 'bow'; if (lp.guns[kk] > 0) lp.guns[kk] = Math.max(0, lp.guns[kk] - dtReal); }
        if (lp.ammoSwitchCd > 0) lp.ammoSwitchCd = Math.max(0, lp.ammoSwitchCd - dtReal);
        if (lp.boostCd > 0) lp.boostCd = Math.max(0, lp.boostCd - dtReal);
        if (lp.ramCd > 0) lp.ramCd = Math.max(0, lp.ramCd - dtReal);
        if (lp.skillCd > 0) lp.skillCd = Math.max(0, lp.skillCd - dtReal);
        if (lp.buff.time > 0) lp.buff.time = Math.max(0, lp.buff.time - dtReal);
      }
      sim.time += dtReal;
      mpPredictLocalCharge(dtReal);
      mpSendInput(buildPlayerInput());
    } else {
      sim.time += dtReal;
    }
  }

  // heartbeat + host ส่ง snapshot 30Hz พร้อม event ที่เกิดตั้งแต่รอบที่แล้ว (broadcast ให้ทุก guest)
  function mpNetTick(dtReal) {
    if (!mp.active || !mp.room || !mp.room.isConnected()) return;
    mp.pingAcc += dtReal;
    if (mp.pingAcc >= 1.0) {
      mp.pingAcc = 0;
      if (mp.role === 'guest') {
        if (state.t - (mp.heardAt[0] || 0) > 6.0) { mpOnPeerGone('การเชื่อมต่อกับห้องขาดหาย — กลับมาอยู่หน้าเล่นกับเพื่อนแล้ว'); return; }
        mp.room.send({ t: 'ping' });
      } else if (mp.role === 'host') {
        for (const cid of mp.room.openIds()) {
          const last = mp.heardAt[cid] || 0;
          if (state.t - last > 6.5) mp.room.dropConn(cid);
        }
      }
    }
    if (!mp.inMatch || mp.role !== 'host') return;
    if (phase === 'mp' || phase === 'menu') return;
    mp.snapAcc += dtReal;
    const interval = 1 / MP_SNAP_HZ;
    if (mp.snapAcc < interval) return;
    mp.snapAcc = mp.snapAcc % interval;
    const snap = AM.Net.snapshot(sim);
    snap.t = 'snap';
    if (mp.eventQueue.length) { snap.ev = mp.eventQueue.slice(); mp.eventQueue.length = 0; }
    mp.room.send(snap);
    mp.snapCount++;
  }

  /* ── Input ──────────────────────────────────────────────── */

  function buildPlayerInput() {
    // คีย์บอร์ด + จอยสัมผัสรวมกัน (จอยให้ค่า analog เต็มช่วง -1..1)
    const kSteer = (keys.left ? 1 : 0) - (keys.right ? 1 : 0);
    const kThr = (keys.up ? 1 : 0) - (keys.down ? 1 : 0);
    const inp = {
      steer: clamp(kSteer + (touchInput.active ? touchInput.steer : 0), -1, 1),
      throttle: clamp(kThr + (touchInput.active ? touchInput.throttle : 0), -1, 1),
      firePort: keys.q, fireStar: keys.e, fireBow: keys.space,
      boost: pending.boost, skill: pending.skill, ammo: pending.ammo
    };
    pending.boost = false; pending.skill = false; pending.ammo = -1;
    return inp;
  }

  function onKeyDown(e) {
    const code = e.code;
    const tag = e.target && e.target.tagName;
    const typing = (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') && e.target.offsetParent !== null;
    if (!typing && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(code)) e.preventDefault();
    if (e.repeat) return;
    AM.Audio.unlock();
    if (typing && code !== 'Escape') return;

    // day/night + weather hotkeys work in every phase (menu, lobby, battle, results)
    if (code === 'KeyT') { skyCycleTime(); return; }
    if (code === 'KeyR') { skyCycleWeather(); return; }

    if (phase === 'menu') {
      if (code === 'ArrowLeft' || code === 'KeyA') { cycleClass(-1); return; }
      if (code === 'ArrowRight' || code === 'KeyD') { cycleClass(1); return; }
      if (code === 'Digit1' || code === 'Numpad1') { selectClassByIndex(0); return; }
      if (code === 'Digit2' || code === 'Numpad2') { selectClassByIndex(1); return; }
      if (code === 'Digit3' || code === 'Numpad3') { selectClassByIndex(2); return; }
      if (code === 'Digit4' || code === 'Numpad4') { selectClassByIndex(3); return; }
      if (code === 'Digit5' || code === 'Numpad5') { selectClassByIndex(4); return; }
      if (code === 'Enter' || code === 'Space') { startMatch(); return; }
      if (code === 'KeyM') { toggleMute(); return; }
      return;
    }
    if (phase === 'mp') {
      if (code === 'Escape') { mpEscape(); return; }
      if (code === 'KeyM') { toggleMute(); return; }
      if (mp.view === 'lobby' && mp.active) {
        if (code === 'Enter') { e.preventDefault(); mpToggleReady(); return; }
        if (code === 'ArrowLeft' || code === 'KeyA') { mpCycleClass(-1); return; }
        if (code === 'ArrowRight' || code === 'KeyD') { mpCycleClass(1); return; }
        if (code === 'Digit1' || code === 'Numpad1') { mpSetClass(G.CLASS_ORDER[0]); return; }
        if (code === 'Digit2' || code === 'Numpad2') { mpSetClass(G.CLASS_ORDER[1]); return; }
        if (code === 'Digit3' || code === 'Numpad3') { mpSetClass(G.CLASS_ORDER[2]); return; }
        if (code === 'Digit4' || code === 'Numpad4') { mpSetClass(G.CLASS_ORDER[3]); return; }
        if (code === 'Digit5' || code === 'Numpad5') { mpSetClass(G.CLASS_ORDER[4]); return; }
      }
      return;
    }
    if (phase === 'result') {
      if (code === 'Enter') {
        if (mp.active && mp.inMatch) mpResultRematch(); else startMatch();
        return;
      }
      if (code === 'Escape') {
        if (mp.active && mp.inMatch) mpReturnToLobby(true, null); else goToMenu();
        return;
      }
      if (code === 'KeyM') { toggleMute(); return; }
      return;
    }
    if (phase === 'paused') {
      if (code === 'KeyP' || code === 'Escape') { resumeGame(); return; }
      if (code === 'KeyM') { toggleMute(); return; }
      return;
    }

    switch (code) {
      case 'KeyA': case 'ArrowLeft': keys.left = true; break;
      case 'KeyD': case 'ArrowRight': keys.right = true; break;
      case 'KeyW': case 'ArrowUp': keys.up = true; break;
      case 'KeyS': case 'ArrowDown': keys.down = true; break;
      case 'KeyQ': keys.q = true; break;
      case 'KeyE': keys.e = true; break;
      case 'Space': keys.space = true; break;
      case 'ShiftLeft': case 'ShiftRight': pending.boost = true; break;
      case 'KeyF': pending.skill = true; break;
      case 'Digit1': case 'Numpad1': pending.ammo = 0; break;
      case 'Digit2': case 'Numpad2': pending.ammo = 1; break;
      case 'Digit3': case 'Numpad3': pending.ammo = 2; break;
      case 'Digit4': case 'Numpad4': pending.ammo = 3; break;
      case 'KeyP': case 'Escape': pauseGame(); break;
      case 'KeyM': toggleMute(); break;
      default: break;
    }
  }

  function onKeyUp(e) {
    switch (e.code) {
      case 'KeyA': case 'ArrowLeft': keys.left = false; break;
      case 'KeyD': case 'ArrowRight': keys.right = false; break;
      case 'KeyW': case 'ArrowUp': keys.up = false; break;
      case 'KeyS': case 'ArrowDown': keys.down = false; break;
      case 'KeyQ': keys.q = false; break;
      case 'KeyE': keys.e = false; break;
      case 'Space': keys.space = false; break;
      default: break;
    }
  }

  let muted = false;
  function toggleMute() {
    muted = AM.Audio.toggleMute();
    dom.btnMute.classList.toggle('is-muted', muted);
    dom.btnMute.setAttribute('aria-pressed', muted ? 'true' : 'false');
  }

  function bindInput() {
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', () => {
      for (const k of Object.keys(keys)) keys[k] = false;
      cancelPlayerCharge();
      camDragging = false;
      app.classList.remove('is-dragging');
    });

    // Camera drag & wheel (optional, keyboard is the main control)
    let camDragging = false, lastX = 0, lastY = 0;
    canvas.addEventListener('pointerdown', (e) => {
      AM.Audio.unlock();
      if (mpIsLobbyLike()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      camDragging = true; lastX = e.clientX; lastY = e.clientY;
      app.classList.add('is-dragging');
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!camDragging) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      cam.yawOff -= dx * 0.0048;
      cam.pitchOff = clamp(cam.pitchOff + dy * 0.0032, -0.2, 0.55);
    });
    const endDrag = (e) => {
      camDragging = false;
      app.classList.remove('is-dragging');
      try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    };
    canvas.addEventListener('pointerup', endDrag);
    canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', (e) => {
      if (mpIsLobbyLike()) return;
      e.preventDefault();
      cam.zoom = clamp(cam.zoom * Math.exp(e.deltaY * 0.00085), 0.72, 1.3);
    }, { passive: false });
    canvas.addEventListener('dblclick', () => { cam.yawOff = 0; cam.pitchOff = 0; cam.zoom = 1; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // UI buttons
    dom.btnStart.addEventListener('click', () => startMatch());
    dom.btnRematch.addEventListener('click', () => {
      if (mp.active && mp.inMatch) mpResultRematch(); else startMatch();
    });
    dom.btnChangeShip.addEventListener('click', () => {
      if (mp.active && mp.inMatch) mpReturnToLobby(true, null); else goToMenu();
    });
    dom.btnQuitPause.addEventListener('click', () => {
      dom.pauseScreen.hidden = true;
      if (mp.inMatch) { mpForfeitToLobby(); return; }
      goToMenu();
    });
    if (dom.btnResumePause) dom.btnResumePause.addEventListener('click', () => {
      if (mp.confirmOpen) { hideMpLeaveConfirm(); return; }
      if (phase === 'paused') resumeGame();
    });
    dom.btnMute.addEventListener('click', () => { AM.Audio.unlock(); toggleMute(); });
    if (dom.btnPause) dom.btnPause.addEventListener('click', () => {
      AM.Audio.unlock();
      if (mp.inMatch) { if (phase === 'fight' || phase === 'countdown' || phase === 'roundOver') pauseGame(); return; }
      if (phase === 'fight' || phase === 'countdown') pauseGame();
    });
    dom.skillBtn.addEventListener('click', () => { if (phase === 'fight') pending.skill = true; });
    dom.ammoRow.addEventListener('click', (e) => {
      const btn = e.target.closest('.ammo-btn');
      if (!btn) return;
      const idx = parseInt(btn.getAttribute('data-ammo'), 10);
      if (phase === 'fight' && idx >= 0) { pending.ammo = idx; AM.Audio.unlock(); }
    });

    // Ship-select slider: arrows, dots, horizontal swipe / drag + responsive relayout
    if (dom.shipPrev) dom.shipPrev.addEventListener('click', () => { if (phase !== 'menu') return; AM.Audio.unlock(); cycleClass(-1); });
    if (dom.shipNext) dom.shipNext.addEventListener('click', () => { if (phase !== 'menu') return; AM.Audio.unlock(); cycleClass(1); });
    if (dom.shipDots) dom.shipDots.addEventListener('click', (e) => {
      const dot = e.target.closest ? e.target.closest('.ship-dot') : null;
      if (!dot || phase !== 'menu') return;
      AM.Audio.unlock();
      selectClass(dot.getAttribute('data-class'));
    });
    if (dom.shipSlider) {
      let slideDown = false, slideX = 0, slideY = 0, slideMoved = false;
      dom.shipSlider.addEventListener('pointerdown', (e) => {
        if (phase !== 'menu') return;
        if (e.target.closest && e.target.closest('.ship-slider-arrow')) return;
        slideDown = true; slideMoved = false; slideX = e.clientX; slideY = e.clientY;
      });
      window.addEventListener('pointermove', (e) => {
        if (!slideDown) return;
        const dx = e.clientX - slideX, dy = e.clientY - slideY;
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) slideMoved = true;
      }, { passive: true });
      const endSlide = (e) => {
        if (!slideDown) return;
        slideDown = false;
        const dx = e.clientX - slideX, dy = e.clientY - slideY;
        if (slideMoved && Math.abs(dx) >= 38 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          suppressSlideClickUntil = performance.now() + 340;
          AM.Audio.unlock();
          cycleClass(dx < 0 ? 1 : -1);
        }
        slideMoved = false;
      };
      window.addEventListener('pointerup', endSlide);
      window.addEventListener('pointercancel', () => { slideDown = false; slideMoved = false; });
    }
    window.addEventListener('resize', () => {
      if (phase === 'menu') layoutShipSlider(false);
    });

    // Multiplayer UI
    dom.btnMp.addEventListener('click', () => { AM.Audio.unlock(); openMpScreen(); });
    dom.btnMpBack.addEventListener('click', () => mpBackFromHome());
    dom.btnMpCreate.addEventListener('click', () => mpCreateRoom());
    dom.btnMpJoin.addEventListener('click', () => mpJoinRoom());
    dom.mpCodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); mpJoinRoom(); }
    });
    dom.mpCodeInput.addEventListener('input', () => {
      const raw = dom.mpCodeInput.value;
      const clean = AM.MP.normalizeCode(raw);
      if (clean !== raw) dom.mpCodeInput.value = clean;
    });
    dom.mpNick.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); dom.mpNick.blur(); }
    });
    dom.btnMpCopy.addEventListener('click', () => mpCopyCode());
    dom.btnMpCancel.addEventListener('click', () => mpLeaveLobbyToHome());
    dom.btnMpLeave.addEventListener('click', () => mpLeaveLobbyToHome());
    dom.btnMpReady.addEventListener('click', () => { AM.Audio.unlock(); mpToggleReady(); });
    window.addEventListener('beforeunload', () => {
      if (mp.room) { try { if (mp.room.isConnected()) mp.room.send({ t: 'leave' }); } catch (e) { /* ignore */ } }
    });
    window.addEventListener('resize', resize);
  }

  function mpCopyCode() {
    const code = mp.code || dom.mpCodeBig.textContent || '';
    if (!code || code.indexOf('·') >= 0) return;
    const label = dom.btnMpCopy.querySelector('span');
    const done = () => {
      if (!label) return;
      label.textContent = 'คัดลอกแล้ว ✓';
      setTimeout(() => { if (label) label.textContent = 'คัดลอกรหัส'; }, 1400);
    };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(done, () => {});
      }
    } catch (e) { /* clipboard อาจไม่พร้อมบน http — รหัสโชว์ใหญ่ให้อยู่แล้ว */ }
  }

  /* ── Touch controls: จอยเสมือน (ซ้าย) + ปุ่ม Boost/สกิล/ยิง 3 ปุ่ม (ขวา) + แถบกระสุน ──
     ปุ่มยิงและจอยเขียนค่าลงตัวแปรเดียวกับคีย์บอร์ด (keys / pending / touchInput)
     เพื่อให้ทั้งโหมด AI และ multiplayer (host/guest) ใช้ตรรกะเดิมได้ทันที */
  function bindTouchControls() {
    if (!dom.mobileControls) return;
    dom.mobileControls.addEventListener('contextmenu', (e) => e.preventDefault());

    // แถบเลือกชนิดกระสุน
    const ammoLabels = { standard: 'เหล็ก', incendiary: 'เพลิง', tar: 'ทาร์', marker: 'เป้า' };
    dom.mAmmoRow.innerHTML = G.AMMO.map((a, i) =>
      '<button type="button" class="m-ammo-btn" data-ammo="' + i + '" style="--c:' + a.color + '" aria-label="' + a.name + '">' +
        '<i class="m-ammo-dot"></i><span>' + (ammoLabels[a.id] || a.name) + '</span></button>'
    ).join('');
    dom.mAmmoRow.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const btn = e.target.closest('.m-ammo-btn');
      if (!btn) return;
      AM.Audio.unlock();
      const idx = parseInt(btn.getAttribute('data-ammo'), 10);
      if (phase === 'fight' && idx >= 0) pending.ammo = idx;
    });

    // ปุ่มยิง 3 ปุ่ม: กดค้าง = ชาร์จ (keys นั้นเป็น true), ปล่อย = ยิง
    const fireMap = [['mFirePort', 'q'], ['mFireStar', 'e'], ['mFireBow', 'space']];
    for (let i = 0; i < fireMap.length; i++) {
      const el = dom[fireMap[i][0]], k = fireMap[i][1];
      if (!el) continue;
      let held = false;
      const down = (e) => {
        if (phase !== 'fight' && phase !== 'countdown') return;
        e.preventDefault();
        AM.Audio.unlock();
        try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        held = true;
        keys[k] = true;
        el.classList.add('is-down');
      };
      const up = () => {
        if (!held) return;
        held = false;
        keys[k] = false;
        el.classList.remove('is-down');
      };
      el.addEventListener('pointerdown', down);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('lostpointercapture', up);
    }

    // Boost / สกิล: แตะครั้งเดียว
    const tapBtn = (el, fn) => {
      if (!el) return;
      el.addEventListener('pointerdown', (e) => {
        if (phase !== 'fight') return;
        e.preventDefault();
        AM.Audio.unlock();
        el.classList.add('is-down');
        fn();
      });
      const up = () => el.classList.remove('is-down');
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      el.addEventListener('pointerleave', up);
    };
    tapBtn(dom.mBoost, () => { pending.boost = true; });
    tapBtn(dom.mSkill, () => { pending.skill = true; });

    // จอยเสมือน: ลากซ้าย/ขวา = เลี้ยว, ลากขึ้น/ลง = เร่ง/ผ่อน (analog)
    const stick = dom.mStick, knob = dom.mStickKnob;
    if (!stick || !knob) return;
    const setKnob = (dx, dy) => { knob.style.transform = 'translate3d(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px,0)'; };
    const resetStick = () => {
      touchInput.active = false; touchInput.id = null; touchInput.steer = 0; touchInput.throttle = 0;
      setKnob(0, 0); stick.classList.remove('is-active');
    };
    const moveStick = (e) => {
      const rect = stick.getBoundingClientRect();
      const r = Math.min(rect.width, rect.height) * 0.34;
      let dx = e.clientX - touchInput.cx, dy = e.clientY - touchInput.cy;
      const len = Math.hypot(dx, dy);
      if (len > r) { dx = dx / len * r; dy = dy / len * r; }
      setKnob(dx, dy);
      const nx = dx / r, ny = dy / r;
      const dead = 0.14;
      touchInput.steer = Math.abs(nx) < dead ? 0 : clamp(nx, -1, 1);
      touchInput.throttle = Math.abs(ny) < dead ? 0 : clamp(-ny, -1, 1);
    };
    stick.addEventListener('pointerdown', (e) => {
      if (phase !== 'fight' && phase !== 'countdown') return;
      e.preventDefault();
      AM.Audio.unlock();
      if (touchInput.active) return;
      const rect = stick.getBoundingClientRect();
      touchInput.active = true; touchInput.id = e.pointerId;
      touchInput.cx = rect.left + rect.width / 2; touchInput.cy = rect.top + rect.height / 2;
      try { stick.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      stick.classList.add('is-active');
      moveStick(e);
    });
    stick.addEventListener('pointermove', (e) => {
      if (!touchInput.active || e.pointerId !== touchInput.id) return;
      e.preventDefault();
      moveStick(e);
    });
    const stickUp = (e) => { if (touchInput.active && e.pointerId === touchInput.id) resetStick(); };
    stick.addEventListener('pointerup', stickUp);
    stick.addEventListener('pointercancel', stickUp);
    stick.addEventListener('lostpointercapture', stickUp);

    window.addEventListener('blur', () => {
      resetStick();
      for (let i = 0; i < fireMap.length; i++) { const el = dom[fireMap[i][0]]; if (el) el.classList.remove('is-down'); }
    });
  }

  /* ── Particles: smoke / fire puffs ──────────────────────── */

  function spawnPuff(x, y, z, vx, vy, vz, o) {
    if (smoke.length > 380) smoke.shift();
    const c0 = o.color || C('#fff8ee');
    const c1 = o.colorEnd || mixC(C('#f2b48f'), C('#bfa2e4'), 0.45);
    smoke.push({
      x, y, z, vx, vy, vz, age: 0, life: o.life,
      s0: o.s0, s1: o.s1,
      rot: rndFx() * TAU, rotVel: (rndFx() - 0.5) * (o.rotVel === undefined ? 0.6 : o.rotVel),
      alpha: o.alpha, fadeIn: o.fadeIn === undefined ? 0.08 : o.fadeIn,
      cell: o.cell === undefined ? (rndFx() < 0.55 ? 0 : 1) : o.cell,
      color0: c0, color1: c1,
      drag: o.drag === undefined ? 0.5 : o.drag,
      windMul: o.windMul === undefined ? 0.8 : o.windMul,
      lift: o.lift === undefined ? 0.35 : o.lift,
      swirl: (rndFx() - 0.5) * (o.swirl === undefined ? 0.5 : o.swirl),
      fadePow: o.fadePow === undefined ? 1.1 : o.fadePow
    });
  }

  function updateSmoke(dt) {
    for (let i = smoke.length - 1; i >= 0; i--) {
      const p = smoke[i];
      p.age += dt;
      if (p.age >= p.life) { smoke.splice(i, 1); continue; }
      const dk = 1 - Math.exp(-p.drag * dt);
      p.vx += (WIND[0] * p.windMul - p.vx) * dk + Math.sin(p.age * 1.3 + p.rot) * p.swirl * dt;
      p.vy += (p.lift - p.vy) * dk * 0.8;
      p.vz += (WIND[2] * p.windMul - p.vz) * dk + Math.cos(p.age * 1.1 + p.rot * 1.7) * p.swirl * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.rot += p.rotVel * dt;
    }
  }

  function spawnSparks(x, y, z, count, power, color, sizeScale) {
    for (let i = 0; i < count; i++) {
      if (sparks.length > 180) sparks.shift();
      const a = rndFx() * TAU, up = 0.4 + rndFx() * 1.2, sp = power * (0.35 + rndFx() * 0.85);
      sparks.push({
        x, y, z, vx: Math.cos(a) * sp, vy: up * sp * 0.7, vz: Math.sin(a) * sp,
        age: 0, life: 0.3 + rndFx() * 0.45, size: (0.35 + rndFx() * 0.45) * (sizeScale || 1),
        color, drag: 1.8, grav: -9.5
      });
    }
  }

  function updateSparks(dt) {
    for (let i = sparks.length - 1; i >= 0; i--) {
      const p = sparks[i];
      p.age += dt;
      if (p.age >= p.life) { sparks.splice(i, 1); continue; }
      p.vy += p.grav * dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vy *= d; p.vz *= d;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    }
  }

  function spawnDebris(x, y, z, count, power, colors, opts) {
    opts = opts || {};
    const palette = colors && colors.length ? colors : [C('#8c5636'), C('#a3683f'), C('#5c3830'), C('#d19a52'), C('#3c2a3a')];
    for (let i = 0; i < count; i++) {
      if (debris.length > 150) debris.shift();
      const a = rndFx() * TAU, up = 0.25 + rndFx() * 1.1, sp = power * (0.3 + rndFx() * 0.9);
      const plank = rndFx() < 0.45;
      const s = (0.16 + rndFx() * 0.22) * (opts.size || 1);
      debris.push({
        x: x + (rndFx() - 0.5) * 1.2, y: y + (rndFx() - 0.5) * 0.9, z: z + (rndFx() - 0.5) * 1.2,
        vx: Math.cos(a) * sp + (opts.vx || 0), vy: up * sp + (opts.vy || 0) + 1.8, vz: Math.sin(a) * sp + (opts.vz || 0),
        rx: rndFx() * TAU, ry: rndFx() * TAU, rz: rndFx() * TAU,
        wx: (rndFx() - 0.5) * 8, wy: (rndFx() - 0.5) * 8, wz: (rndFx() - 0.5) * 8,
        sx: plank ? s * 2.6 : s, sy: s * 0.55, sz: plank ? s * 0.7 : s * 0.9,
        color: palette[Math.floor(rndFx() * palette.length)],
        age: 0, life: 2.4 + rndFx() * 1.7,
        glow: rndFx() < 0.12 ? 0.6 : 0
      });
    }
  }

  function updateDebris(dt) {
    for (let i = debris.length - 1; i >= 0; i--) {
      const d = debris[i];
      d.age += dt;
      if (d.age >= d.life || d.y < -7.5) { debris.splice(i, 1); continue; }
      d.vy -= 13 * dt;
      const k = Math.exp(-0.35 * dt);
      d.vx *= k; d.vz *= k;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt;
      d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
    }
  }

  function fireBurst(x, y, z, scale, colors) {
    const s = scale || 1;
    const hot = colors && colors.hot ? colors.hot : [C('#fff2be'), C('#ffb043'), C('#ff5a1f')];
    const dark = colors && colors.dark ? colors.dark : [C('#463451'), C('#261b33')];
    const nf = Math.round(5 * s) + 2;
    for (let i = 0; i < nf; i++) {
      const a = rndFx() * TAU, r = rndFx() * 1.6 * s, sp = 1.4 + rndFx() * 2.8 * s;
      spawnPuff(
        x + Math.cos(a) * r * 0.4, y + (rndFx() - 0.3) * 1.1 * s, z + Math.sin(a) * r * 0.4,
        Math.cos(a) * sp + (rndFx() - 0.5) * 1.2, 1.0 + rndFx() * 2.0 * s, Math.sin(a) * sp + (rndFx() - 0.5) * 1.2,
        {
          life: 0.45 + rndFx() * 0.55, s0: 0.5 * s, s1: (1.9 + rndFx() * 1.3) * s,
          alpha: 0.82, fadeIn: 0.03, fadePow: 0.9, cell: rndFx() < 0.35 ? 3 : (rndFx() < 0.5 ? 0 : 1),
          drag: 0.9, windMul: 0.35, lift: 0.95, swirl: 0.7, rotVel: 1.3,
          color: hot[Math.floor(rndFx() * hot.length)], colorEnd: C('#7a2c1d')
        }
      );
    }
    const ns = Math.round(4 * s) + 1;
    for (let i = 0; i < ns; i++) {
      const a = rndFx() * TAU, sp = 0.5 + rndFx() * 1.3;
      spawnPuff(
        x + (rndFx() - 0.5) * 0.9, y + rndFx() * 1.2 * s, z + (rndFx() - 0.5) * 0.9,
        Math.cos(a) * sp, 0.7 + rndFx() * 1.3, Math.sin(a) * sp,
        {
          life: 1.3 + rndFx() * 1.1, s0: 0.55 * s, s1: (2.5 + rndFx() * 1.2) * s,
          alpha: 0.62, fadeIn: 0.08, fadePow: 1.05, cell: rndFx() < 0.5 ? 0 : 1,
          drag: 0.55, windMul: 0.8, lift: 0.55, swirl: 0.5, rotVel: 0.5,
          color: dark[0], colorEnd: dark[1]
        }
      );
    }
    spawnSparks(x, y, z, Math.round(12 * s) + 4, 8.5 * Math.sqrt(s), scaleC(C('#ffb050'), 1.4), 1.1);
    // flash glow
    sparks.push({ x, y, z, vx: 0, vy: 0, vz: 0, age: 0, life: 0.22, size: 7.2 * s, color: scaleC(C('#ffd18a'), 1.5), drag: 0, grav: 0, flash: true });
  }

  /* ── Emotion bubbles & floaters ─────────────────────────── */

  function makeBubbleEl(isEnemy) {
    const el = document.createElement('div');
    el.className = 'bubble' + (isEnemy ? ' is-enemy' : '');
    dom.bubbleLayer.appendChild(el);
    return { el, inner: null, active: false, until: 0, since: 0, priority: 0, kind: '' };
  }
  const bubbles = new Array(MAX_SHIPS).fill(null); // filled after DOM exists in init
  const bubbleTimes = [];
  const scheduled = [];
  const nameTags = new Array(MAX_SHIPS).fill(null); // ป้ายชื่อนักบินเหนือเรือ (โหมดเพื่อน)

  function makeNameTagEl() {
    const el = document.createElement('div');
    el.className = 'nametag';
    el.style.display = 'none';
    dom.nameTagLayer.appendChild(el);
    return { el, lastText: '', lastCls: '', shown: false };
  }

  // ป้ายชื่อเหนือเรือทุกลำในโหมดเพื่อน — บอกว่าใครเป็นใครตอนเล่น 3–5 คน (พร้อมสีประจำคลาส)
  function updateNameTags() {
    const show = mp.active && mp.inMatch && !mpIsLobbyLike() && !!state.viewProj && state.width > 0;
    const n = nships();
    for (let i = 0; i < MAX_SHIPS; i++) {
      const nt = nameTags[i];
      if (!nt) continue;
      const s = i < n ? sim.ships[i] : null;
      const mat = shipMatrices[i];
      if (!show || !s || !mat || s.gone) {
        if (nt.shown) { nt.shown = false; nt.el.style.display = 'none'; }
        continue;
      }
      const info = localPlayerInfo(i);
      const nick = i === 0 ? ((mp.players[mp.myIdx] && mp.players[mp.myIdx].nick) || mp.nick || 'YOU') : ((info && info.nick) || 'RIVAL');
      const text = nick + ' · ' + s.def.name;
      if (text !== nt.lastText) { nt.lastText = text; nt.el.textContent = text; }
      const cls = 'nametag' + (i === 0 ? ' is-self' : ' is-rival') + (s.alive ? '' : ' is-dead');
      if (cls !== nt.lastCls) { nt.lastCls = cls; nt.el.className = cls; }
      const anchor = M.point(mat, [0.4, 21.6, 0]);
      const p = projectWorld(anchor[0], anchor[1], anchor[2]);
      // ป้ายชื่ออยู่ชั้นล่างกว่า HUD (z-index ต่ำกว่า .hud) — ถ้าเลื่อนไปอยู่ใต้แถบ HP/RIVALS จะถูกแผง HUD บังเองอย่างเรียบร้อย
      // จอแนวนอนเตี้ย (มือถือ): ซ่อนป้ายที่เลยขึ้นไปแถบปุ่มด้านบนสุด (brand / พัก / เสียง) เพื่อไม่ให้ทับปุ่ม
      const topGuard = (touchUI && state.height <= 540) ? 74 : -30;
      if (!p || p.y < topGuard || p.x < -140 || p.x > state.width + 140) { if (nt.shown) { nt.shown = false; nt.el.style.display = 'none'; } continue; }
      nt.el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) translate(-50%,-100%)';
      nt.el.style.opacity = s.alive ? '1' : '0.4';
      nt.el.style.setProperty('--accent', CLASS_ACCENT[s.classId] || '#f49455');
      if (!nt.shown) { nt.shown = true; nt.el.style.display = ''; }
    }
  }

  function pickLine(cat) {
    const arr = G.LINES[cat];
    if (!arr || !arr.length) return String(cat).toUpperCase();
    return arr[Math.floor(Math.random() * arr.length)];
  }

  function showBubble(idx, text, kind, priority, dur) {
    if (idx < 0 || idx >= MAX_SHIPS) return;
    const b = bubbles[idx];
    if (!b) return;
    const now = sim ? sim.time : state.t;
    if (b.active && now < b.until) {
      if (priority < b.priority) return;
      if (priority === b.priority && now - b.since < 0.35) return;
    }
    b.kind = kind || 'info';
    b.el.className = 'bubble' + (idx !== 0 ? ' is-enemy' : '') + ' bubble--' + b.kind + (b.active ? ' is-visible' : '');
    const inner = document.createElement('div');
    inner.className = 'bubble-inner';
    inner.textContent = text;
    b.el.replaceChildren(inner);
    b.inner = inner;
    b.el.classList.add('is-visible');
    b.active = true; b.until = now + (dur || 1.9); b.since = now; b.priority = priority || 1;
  }

  function tryBubble(idx, cat, kind, priority, dur, chance, gap) {
    const now = sim ? sim.time : state.t;
    const key = idx + ':' + cat;
    const last = bubbleTimes[key];
    if (last !== undefined && now - last < (gap || 1.8)) return false;
    if (Math.random() > chance) return false;
    bubbleTimes[key] = now;
    showBubble(idx, pickLine(cat), kind, priority, dur);
    return true;
  }

  function spawnFloater(text, x, y, z, cls, opts) {
    opts = opts || {};
    if (floaters.length > 34) {
      const old = floaters.shift();
      if (old.el.parentNode) old.el.parentNode.removeChild(old.el);
    }
    const el = document.createElement('div');
    el.className = 'floater ' + (cls || '');
    el.textContent = text;
    dom.floatLayer.appendChild(el);
    floaters.push({
      el, x, y, z, age: 0, life: opts.life || 1.0,
      vy: opts.vy || 2.0, vx: opts.vx || 0, vz: opts.vz || 0, scale: opts.scale || 1
    });
  }

  function localPoint(idx, local) {
    const mat = shipMatrices[idx];
    if (!mat) return null;
    return M.point(mat, local);
  }
  function shipForward(s) { return [Math.cos(s.hdg), -Math.sin(s.hdg)]; }
  function shipStarboard(s) { return [Math.sin(s.hdg), Math.cos(s.hdg)]; }
  function idxOf(s) { return sim.ships.indexOf(s); }
  function panOfWorld(x, z) {
    const dx = x - state.eye[0], dz = z - state.eye[2];
    const vl = Math.hypot(state.fwd[0], state.fwd[2]) || 1;
    const dotR = dx * state.right[0] + dz * state.right[2];
    const dist = Math.hypot(dx, dz) || 1;
    return clamp((dotR / dist) * 0.55, -0.55, 0.55);
  }

  /* ── Combat events → visual / audio / comic feedback ────── */

  function announce(text, cls, dur) {
    dom.announceText.textContent = text;
    dom.announce.className = 'announce is-visible' + (cls ? ' announce--' + cls : '');
    void dom.announceText.offsetWidth;
    const sp = dom.announceText;
    sp.style.animation = 'none';
    void sp.offsetWidth;
    sp.style.animation = '';
    announceUntil = state.t + (dur || 1.25);
  }

  function handleEvents() {
    const evs = sim.events;
    if (!evs || !evs.length) return;
    // คัดลอกลิสต์แล้วล้างทันที: กันเหตุการณ์เดิมถูกเล่นซ้ำตอน hitstop/slow-mo
    // (ไม่งั้น event ชนจะรีเซ็ต hitstop ทุกเฟรมจนเกมค้าง)
    const batch = evs.slice();
    evs.length = 0;
    for (let ei = 0; ei < batch.length; ei++) {
      const ev = batch[ei];
      const idx = ev.ship ? idxOf(ev.ship) : -1;
      switch (ev.type) {
        case 'chargeStart': {
          if (ev.ship === sim.ships[0]) AM.Audio.play.chargeStart();
          break;
        }
        case 'fireDenied': {
          // กดยิงตอนปืนยังรีโหลด/ไม่มีกระสุน → แจ้งเตือน + เสียงไกเปล่า + HUD สั่น
          if (ev.ship === sim.ships[0]) {
            AM.Audio.play.empty();
            const spec = ev.key === 'bow' ? HINT_SPECS[2] : (ev.key === 'port' ? HINT_SPECS[0] : HINT_SPECS[1]);
            const mat = shipMatrices[0];
            const wp = mat ? M.point(mat, spec.anchor) : [ev.ship.x, ev.ship.y + 1.5, ev.ship.z];
            spawnFloater('RELOADING!', wp[0], wp[1] + 1.9, wp[2], 'floater--deny', { life: 0.8, vy: 1.8, scale: 0.85 });
            const ui = gunUI[ev.key];
            if (ui) { ui.box.classList.remove('is-denied'); void ui.box.offsetWidth; ui.box.classList.add('is-denied'); }
            const hui = hintUI[ev.key];
            if (hui) hui.denyUntil = state.t + 0.34;
          }
          break;
        }
        case 'chargePing': {
          if (ev.ship === sim.ships[0]) {
            // แสง "ปิ๊ง" ที่ตำแหน่งปืนบนเรือ + เสียงบอกจังหวะ PERFECT
            AM.Audio.play.chargePing();
            const spec = ev.key === 'bow' ? HINT_SPECS[2] : (ev.key === 'port' ? HINT_SPECS[0] : HINT_SPECS[1]);
            const mat = shipMatrices[0];
            const wp = mat ? M.point(mat, spec.anchor) : [ev.ship.x, ev.ship.y + 1.5, ev.ship.z];
            sparks.push({ x: wp[0], y: wp[1] + 0.35, z: wp[2], vx: 0, vy: 0, vz: 0, age: 0, life: 0.3, size: 5.0, color: scaleC(C('#fff6d0'), 1.5), drag: 0, grav: 0, flash: true });
            spawnSparks(wp[0], wp[1] + 0.25, wp[2], 12, 5.6, scaleC(C('#ffe08a'), 1.45), 0.95);
            spawnFloater('PING!', wp[0], wp[1] + 2.0, wp[2], 'floater--ping', { life: 0.62, vy: 2.0, scale: 0.9 });
          }
          break;
        }
        case 'fireBroadside': {
          const s = ev.ship, i = idxOf(s), f = shipForward(s), sb = shipStarboard(s);
          const side = ev.side;
          const chg = ev.charge || 0, perfect = !!ev.perfect;
          const gx = [-0.92, 0.35, 1.4];
          const flashCol = perfect ? scaleC(C('#fff4cc'), 1.55) : (ev.forced ? scaleC(C('#ff8a36'), 1.5) : scaleC(C('#ffd497'), 1.25));
          for (let k = 0; k < 3; k++) {
            const off = gx[k];
            const mx = s.x + f[0] * off + sb[0] * 1.28 * side;
            const mz = s.z + f[1] * off + sb[1] * 1.28 * side;
            const my = s.y + 0.32;
            const dx = sb[0] * side, dz = sb[1] * side;
            // muzzle smoke
            const kick = 3.2 + chg * 2.4 + (perfect ? 1.6 : 0);
            spawnPuff(mx, my, mz, dx * kick + s.vx * 0.3, 0.6 + rndFx() * 0.5, dz * kick + s.vz * 0.3, {
              life: 0.55 + rndFx() * 0.3 + chg * 0.25, s0: 0.32 + chg * 0.1, s1: (1.35 + rndFx() * 0.4) * (1 + chg * 0.35 + (perfect ? 0.25 : 0)),
              alpha: 0.6, cell: 1,
              drag: 1.8, windMul: 0.4, lift: 0.28, color: C('#fff4e2'), colorEnd: C('#dfc8d6'), fadeIn: 0.04, fadePow: 1.2
            });
            sparks.push({ x: mx, y: my, z: mz, vx: dx * (2.5 + chg * 2), vy: 0.4, vz: dz * (2.5 + chg * 2), age: 0, life: 0.16 + chg * 0.06, size: (1.5 + chg * 0.6 + (perfect ? 0.6 : 0)), color: flashCol, drag: 3, grav: 0, flash: true });
            if (ev.forced || perfect) {
              spawnPuff(mx + dx * 0.4, my, mz + dz * 0.4, dx * (2.2 + chg * 2), 0.6, dz * (2.2 + chg * 2), {
                life: 0.35 + chg * 0.2, s0: 0.25, s1: 0.9 + chg * 0.5 + (perfect ? 0.35 : 0), alpha: 0.8, cell: 3, drag: 1.5, windMul: 0.3, lift: 0.4,
                color: C('#fff0b0'), colorEnd: C('#ff6a24'), fadeIn: 0.02, fadePow: 0.9
              });
            }
            if (perfect) {
              sparks.push({ x: mx, y: my, z: mz, vx: dx * 1.2, vy: 0.3, vz: dz * 1.2, age: 0, life: 0.3, size: 4.2, color: scaleC(C('#fff5cf'), 1.5), drag: 2, grav: 0, flash: true });
            }
          }
          cam.shake = Math.min(1.3, Math.max(cam.shake, (idx === 0 ? 0.17 : 0.1) * (1 + chg * 0.5 + (perfect ? 0.6 : 0))));
          AM.Audio.play.shoot(clamp((Math.sin(s.hdg) * side) * 0.45, -0.5, 0.5));
          if (perfect) {
            AM.Audio.play.perfect();
            spawnFloater('PERFECT!', s.x, s.y + 6.6, s.z, 'floater--perfect', { life: 1.0, vy: 2.4 });
          }
          tryBubble(i, 'broadside', 'attack', 1, 1.4, idx === 0 ? 0.38 : 0.45, 1.8);
          break;
        }
        case 'fireBow': {
          const s = ev.ship, i = idxOf(s), f = shipForward(s);
          const chg = ev.charge || 0, perfect = !!ev.perfect;
          const mx = s.x + f[0] * 5.45, my = s.y + 1.45, mz = s.z + f[1] * 5.45;
          spawnPuff(mx, my, mz, f[0] * (3.4 + chg * 2.4), 0.5, f[1] * (3.4 + chg * 2.4), {
            life: 0.42 + chg * 0.2, s0: 0.22 + chg * 0.08, s1: (0.85 + chg * 0.5 + (perfect ? 0.3 : 0)), alpha: 0.5, cell: 1, drag: 1.9, windMul: 0.4, lift: 0.25,
            color: C('#fff3df'), colorEnd: C('#e2cfd8'), fadeIn: 0.03
          });
          sparks.push({ x: mx, y: my, z: mz, vx: f[0] * 2, vy: 0.2, vz: f[1] * 2, age: 0, life: 0.12 + chg * 0.06, size: (1.1 + chg * 0.6 + (perfect ? 0.5 : 0)), color: perfect ? scaleC(C('#fff4cc'), 1.5) : scaleC(C('#ffe0a8'), 1.2), drag: 3, grav: 0, flash: true });
          if (perfect) sparks.push({ x: mx, y: my, z: mz, vx: 0, vy: 0, vz: 0, age: 0, life: 0.24, size: 3.4, color: scaleC(C('#fff5cf'), 1.5), drag: 0, grav: 0, flash: true });
          cam.shake = Math.min(1.25, Math.max(cam.shake, 0.05 * (1 + chg * 0.6 + (perfect ? 0.8 : 0))));
          AM.Audio.play.bow(clamp(s.hdg * 0.1, -0.3, 0.3));
          if (perfect) {
            AM.Audio.play.perfect();
            spawnFloater('PERFECT!', s.x, s.y + 6.4, s.z, 'floater--perfect', { life: 0.95, vy: 2.3, scale: 0.86 });
          }
          tryBubble(i, 'bow', 'attack', 1, 1.2, 0.16, 4.0);
          break;
        }
        case 'hit': {
          const ti = idxOf(ev.target), ai = idxOf(ev.attacker);
          const p = !ev.target.side || ev.target.side === 'enemy' ? 0 : 1; // player dealt damage? 0 = player attacker
          const hy = ev.y !== undefined ? ev.y : FLIGHT_Y + 0.7 + rndFx() * 1.4;
          const hx = ev.x, hz = ev.z;
          const ammoIdx = ev.ammoIndex !== undefined ? ev.ammoIndex : 0;
          // impact particles
          spawnSparks(hx, hy, hz, ammoIdx === 1 ? 12 : 8, 6.2, ammoIdx === 3 ? scaleC(C('#7fe8ff'), 1.4) : scaleC(C('#ffc06a'), 1.25), 1.0);
          if (ammoIdx === 1) {
            spawnPuff(hx, hy, hz, 0.2, 0.9, 0.2, { life: 0.6, s0: 0.35, s1: 1.5, alpha: 0.82, cell: 3, drag: 0.9, windMul: 0.4, lift: 0.7, color: C('#ffe9a6'), colorEnd: C('#ff5b22'), fadeIn: 0.02, fadePow: 0.9, rotVel: 1.2 });
          } else if (ammoIdx === 2) {
            spawnPuff(hx, hy, hz, 0.1, 0.5, 0.1, { life: 0.7, s0: 0.3, s1: 1.35, alpha: 0.7, cell: 0, drag: 0.8, windMul: 0.4, lift: 0.4, color: C('#5e4396'), colorEnd: C('#2c2048'), fadeIn: 0.03 });
          } else {
            spawnPuff(hx, hy, hz, 0.2, 0.6, 0.2, { life: 0.5, s0: 0.28, s1: 1.15, alpha: 0.58, cell: 0, drag: 1.1, windMul: 0.5, lift: 0.4, color: C('#f0dccb'), colorEnd: C('#b39fb8'), fadeIn: 0.03 });
          }
          spawnDebris(hx, hy, hz, 3, 4.2, null, { size: 0.55 });
          // localized hull damage: กระสุนโดนส่วนไหน ชิ้นส่วนตรงนั้นหักและหายไปจากโมเดล
          if (ev.kind !== 'ram' && ev.kind !== 'bump') {
            const tgt = ev.target, vis = shipVisuals[ti];
            if (vis && tgt) {
              const tf = shipForward(tgt), ts = shipStarboard(tgt);
              const dwx = hx - tgt.x, dwz = hz - tgt.z;
              const lx = (dwx * tf[0] + dwz * tf[1]) / SHIP_SCALE;
              const lz = (dwx * ts[0] + dwz * ts[1]) / SHIP_SCALE;
              const ly = clamp((hy - tgt.y) / SHIP_SCALE, -2.2, 5.0);
              const broken = AM.damageShip(vis, gl, lx, ly, lz);
              if (broken) {
                const mat = shipMatrices[ti];
                const wp = mat ? M.point(mat, [broken.x, broken.y, broken.z]) : [hx, hy, hz];
                const woodCol = mixC(broken.color, C('#c98a54'), 0.35);
                spawnDebris(wp[0], wp[1], wp[2], 9, 7.4, [woodCol, C('#d19a52'), C('#8a5a3c'), C('#3c2a3a'), C('#f1dfbf')], { size: 0.8, vx: tgt.vx * 0.55, vz: tgt.vz * 0.55 });
                spawnPuff(wp[0], wp[1], wp[2], (rndFx() - 0.5) * 3, 1.0 + rndFx() * 0.9, (rndFx() - 0.5) * 3, {
                  life: 0.8, s0: 0.42, s1: 1.9, alpha: 0.62, cell: rndFx() < 0.5 ? 0 : 1,
                  drag: 0.9, windMul: 0.5, lift: 0.5, color: C('#f0dccb'), colorEnd: C('#a58fa8'), fadeIn: 0.03
                });
                spawnSparks(wp[0], wp[1], wp[2], 5, 5.2, scaleC(C('#ffcf80'), 1.2), 0.8);
                cam.shake = Math.min(1.35, Math.max(cam.shake, 0.24));
              }
            }
          }
          cam.shake = Math.min(1.25, Math.max(cam.shake, ev.target === sim.ships[0] ? 0.28 : 0.16));
          AM.Audio.play.hit(panOfWorld(hx, hz), ev.damage >= 15);
          if (ev.target === sim.ships[0]) {
            playerHitFlash = Math.max(playerHitFlash, ev.damage >= 15 ? 0.85 : 0.55);
          }
          // damage floater
          const dealtByPlayer = ev.attacker === sim.ships[0];
          spawnFloater('-' + ev.damage, hx, hy + 0.8, hz,
            dealtByPlayer ? (ev.damage >= 15 ? 'floater--crit' : 'floater--dmg') : 'floater--hurt',
            { life: 0.95, vy: 2.5, vx: (rndFx() - 0.5) * 0.8 });
          // bubbles
          if (ev.target.alive) {
            tryBubble(ti, 'hurt', 'hurt', 1, 1.4, 0.34, 2.3);
          }
          if (dealtByPlayer && ev.target.alive) {
            if (tryBubble(ai, 'hit', 'attack', 1, 1.4, 0.28, 2.4)) { /* proud postal pilot */ }
          }
          break;
        }
        case 'dot': {
          const s = ev.ship, i = idxOf(s);
          const mat = shipMatrices[i];
          if (mat) {
            const lp = [(rndFx() - 0.5) * 5, 1.6 + rndFx() * 4.2, (rndFx() - 0.5) * 2.2];
            const wp = M.point(mat, lp);
            spawnPuff(wp[0], wp[1], wp[2], 0.2, 1.3, 0.2, { life: 0.55, s0: 0.3, s1: 1.25, alpha: 0.78, cell: 3, drag: 0.8, windMul: 0.4, lift: 0.8, color: C('#ffe4a0'), colorEnd: C('#ff5e24'), fadeIn: 0.02, fadePow: 0.9 });
            spawnPuff(wp[0], wp[1] + 0.4, wp[2], 0.3, 1.2, 0.3, { life: 1.0, s0: 0.28, s1: 1.35, alpha: 0.46, cell: 0, drag: 0.7, windMul: 0.6, lift: 0.75, color: C('#3b2d44'), colorEnd: C('#231a2e'), fadeIn: 0.08 });
            spawnFloater('-' + ev.damage, wp[0], wp[1] + 1.2, wp[2], 'floater--burn', { life: 0.78, vy: 1.9, scale: 0.8 });
          }
          tryBubble(i, 'burn', 'fire', 2, 1.6, 0.5, 3.2);
          break;
        }
        case 'statusApplied': {
          const s = ev.ship, i = idxOf(s);
          const st = ev.status;
          const labels = { burn: 'BURN!', slow: 'SLOWED!', mark: 'MARKED!' };
          const cls = { burn: 'floater--burn', slow: 'floater--status', mark: 'floater--mark' };
          const mat = shipMatrices[i];
          if (mat) {
            const wp = M.point(mat, [0.4, 9.5, 0]);
            spawnFloater(labels[st] || st.toUpperCase(), wp[0], wp[1] + 1.6, wp[2], cls[st] || 'floater--status', { life: 1.05, vy: 2.0, scale: 0.95 });
          }
          const cat = st;
          const kind = st === 'burn' ? 'fire' : st === 'slow' ? 'slow' : st === 'mark' ? 'mark' : 'info';
          bubbleTimes[i + ':' + cat] = -99;
          tryBubble(i, cat, kind, 2, 1.8, 0.9, 0.4);
          AM.Audio.play.status(st);
          break;
        }
        case 'immune': {
          const s = ev.ship, i = idxOf(s);
          const mat = shipMatrices[i];
          if (mat) {
            const wp = M.point(mat, [0.4, 9.5, 0]);
            spawnFloater('IMMUNE', wp[0], wp[1] + 1.5, wp[2], 'floater--immune', { life: 0.95, vy: 1.8, scale: 0.9 });
          }
          tryBubble(i, 'immune', 'immune', 2, 1.6, 0.65, 1.8);
          AM.Audio.play.immune();
          break;
        }
        case 'ram': {
          const ai = idxOf(ev.attacker), ti = idxOf(ev.target);
          const hx = ev.x, hy = (ev.y || FLIGHT_Y + 0.5), hz = ev.z;
          const strong = !!ev.bow;
          spawnSparks(hx, hy + 0.8, hz, strong ? 26 : 8, strong ? 9.5 : 5.2, scaleC(C('#ffca78'), 1.3), strong ? 1.2 : 0.9);
          spawnDebris(hx, hy + 0.8, hz, strong ? 16 : 5, strong ? 8.2 : 4.2, null, { size: strong ? 1.0 : 0.7 });
          for (let k = 0; k < (strong ? 4 : 2); k++) {
            spawnPuff(hx + (rndFx() - 0.5) * 1.4, hy + 0.5 + rndFx(), hz + (rndFx() - 0.5) * 1.4, (rndFx() - 0.5) * 3, 1.1 + rndFx(), (rndFx() - 0.5) * 3, {
              life: 0.8, s0: 0.5, s1: 2.2, alpha: strong ? 0.7 : 0.45, cell: rndFx() < 0.5 ? 0 : 1,
              drag: 0.9, windMul: 0.5, lift: 0.5, color: C('#f4dcc6'), colorEnd: C('#b49ab8'), fadeIn: 0.04
            });
          }
          if (strong) {
            sparks.push({ x: hx, y: hy + 0.8, z: hz, vx: 0, vy: 0, vz: 0, age: 0, life: 0.22, size: 8.5, color: scaleC(C('#ffd590'), 1.4), drag: 0, grav: 0, flash: true });
            cam.shake = Math.min(1.35, Math.max(cam.shake, ev.strong ? 0.85 : 0.55));
            hitstop = Math.max(hitstop, 0.075);
            slowmoT = Math.max(slowmoT, 0.12);
            AM.Audio.play.ram(true);
            showBubble(ai, pickLine('ram'), 'attack', 3, 1.7);
            if (ev.target.alive) showBubble(ti, pickLine('rammed'), 'hurt', 2, 1.6);
            spawnFloater('-' + ev.damage, hx, hy + 1.9, hz, 'floater--crit', { life: 1.1, vy: 2.4 });
          } else {
            cam.shake = Math.min(1.25, Math.max(cam.shake, 0.2));
            AM.Audio.play.ram(false);
            if (ev.damage >= 4) spawnFloater('-' + ev.damage, hx, hy + 1.5, hz, 'floater--dmg', { life: 0.8, vy: 2.0, scale: 0.85 });
          }
          break;
        }
        case 'ramBump': {
          if (ev.force > 4.5) {
            spawnSparks(ev.x, (ev.y || FLIGHT_Y + 0.5) + 0.7, ev.z, 5, 4.2, scaleC(C('#ffd08a'), 1.2), 0.8);
            spawnDebris(ev.x, ev.y || FLIGHT_Y + 0.5, ev.z, 2, 3.2, null, { size: 0.55 });
            cam.shake = Math.min(1.25, Math.max(cam.shake, 0.09));
            AM.Audio.play.ram(false);
          }
          break;
        }
        case 'ramCry': {
          const i = idxOf(ev.ship);
          showBubble(i, pickLine('ram'), 'attack', 2, 1.4);
          break;
        }
        case 'evadeAI': {
          const i = idxOf(ev.ship);
          tryBubble(i, 'evade', 'boost', 1, 1.3, 0.7, 1.4);
          break;
        }
        case 'boost': {
          const s = ev.ship, i = idxOf(s);
          const f = shipForward(s), sb = shipStarboard(s);
          const mat = shipMatrices[i], vis = shipVisuals[i];
          if (mat) {
            const jets = (vis && vis.jets) || [[-6.5, 0.6, 2.88], [-6.5, 0.6, -2.88]];
            const bLook = shipLooks[i] || G.LOOKS.mail;
            const jetCol = bLook.wake ? hex(bLook.boostWake || bLook.wake) : C('#fff7ef');
            const jetEnd = bLook.wakeEnd ? hex(bLook.boostWakeEnd || bLook.wakeEnd) : C('#cdb9e6');
            const p1 = M.point(mat, jets[0]), p2 = M.point(mat, jets[1] || jets[0]);
            for (const pp of [p1, p2]) {
              for (let k = 0; k < 3; k++) {
                spawnPuff(pp[0], pp[1], pp[2], -f[0] * (4.5 + rndFx() * 3), 0.4 + rndFx() * 0.6, -f[1] * (4.5 + rndFx() * 3), {
                  life: 0.45 + rndFx() * 0.25, s0: 0.35, s1: 1.45, alpha: 0.6, cell: 1, drag: 1.5, windMul: 0.3, lift: 0.25,
                  color: jetCol, colorEnd: jetEnd, fadeIn: 0.03, fadePow: 1.15
                });
              }
            }
            const wp = M.point(mat, (vis && vis.wakes && vis.wakes[0]) || [-5.5, 0.6, 0]);
            spawnSparks(wp[0], wp[1], wp[2], 8, 5.5, scaleC(hex(bLook.wake ? '#9fe8ea' : '#8fe7ff'), 1.3), 0.8);
          }
          cam.shake = Math.min(1.25, Math.max(cam.shake, idx === 0 ? 0.18 : 0.1));
          AM.Audio.play.boost();
          tryBubble(i, 'boost', 'boost', 2, 1.35, 0.7, 2.6);
          if (idx === 0) spawnFloater('BOOST!', s.x, s.y + 6.2, s.z, 'floater--boost', { life: 0.7, vy: 2.6, scale: 0.85 });
          break;
        }
        case 'boostDenied': {
          if (idx === 0) {
            AM.Audio.play.denied();
            spawnFloater(ev.energy < 40 ? 'NO BOOST!' : 'NOT READY', ev.ship.x, ev.ship.y + 6.0, ev.ship.z, 'floater--boost', { life: 0.75, vy: 2.0, scale: 0.75 });
          }
          break;
        }
        case 'skill': {
          const s = ev.ship, i = idxOf(s);
          const mat = shipMatrices[i];
          const isCurse = ev.id === 'curse';
          const isGhost = ev.id === 'maelstrom';
          const isToonGhost = isGhost && s.classId === 'dutchie';
          const flashCol = hex(isToonGhost ? '#f0ffb0' : (isGhost ? '#b6ffd6' : (isCurse ? '#9ff3e9' : '#ffe1a0')));
          const sparkCol = hex(isToonGhost ? '#c6ff48' : (isGhost ? '#7dffb8' : (isCurse ? '#8cebe5' : '#ffd489')));
          const ringA = hex(isToonGhost ? '#ecffa2' : (isGhost ? '#d8ffe8' : (isCurse ? '#c9fff6' : '#ffe9b0')));
          const ringB = hex(isToonGhost ? '#5f9a22' : (isGhost ? '#1f8f6a' : (isCurse ? '#3f93c9' : '#e6a86a')));
          if (mat) {
            const wp = M.point(mat, [0.4, 4.0, 0]);
            sparks.push({ x: wp[0], y: wp[1], z: wp[2], vx: 0, vy: 0, vz: 0, age: 0, life: 0.5, size: 13, color: scaleC(flashCol, 1.4), drag: 0, grav: 0, flash: true });
            spawnSparks(wp[0], s.y + 2.0, wp[2], 26, 9.5, scaleC(sparkCol, 1.35), 1.15);
            for (let k = 0; k < 6; k++) {
              const a = (k / 6) * TAU;
              spawnPuff(s.x + Math.cos(a) * 2.4, s.y + 1.8 + rndFx(), s.z + Math.sin(a) * 2.4, Math.cos(a) * 3, 0.6, Math.sin(a) * 3, {
                life: 0.6, s0: 0.4, s1: 1.5, alpha: 0.5, cell: 3, drag: 1.2, windMul: 0.3, lift: 0.4, color: ringA, colorEnd: ringB, fadeIn: 0.04
              });
            }
          }
          cam.shake = Math.min(1.25, Math.max(cam.shake, 0.32));
          AM.Audio.play.skill();
          const sCat = ev.id === 'express' ? 'skill_mail' : ev.id === 'ram' ? 'skill_merry' : ev.id === 'curse' ? 'skill_pearl' : (s.classId === 'dutchie' ? 'skill_dutchie' : 'skill_dutchman');
          showBubble(i, pickLine(sCat), 'skill', 3, 2.0);
          announce(s.def.skillName, 'gold small', 1.15);
          break;
        }
        case 'buffEnd': break;
        case 'ammoSwitch': {
          if (idx === 0) {
            AM.Audio.play.ammo();
            const a = G.AMMO[ev.ammo];
            spawnFloater(a.name, ev.ship.x, ev.ship.y + 6.0, ev.ship.z, 'floater--boost', { life: 0.85, vy: 2.2, scale: 0.72 });
            bubbleTimes[0 + ':ammo'] = -99;
          }
          break;
        }
        case 'lowHp': {
          const i = idxOf(ev.ship);
          showBubble(i, pickLine('low'), 'hurt', 2, 1.9);
          break;
        }
        case 'boundary': {
          if (idx === 0) spawnFloater('RETURN TO ARENA!', ev.ship.x, ev.ship.y + 6.2, ev.ship.z, 'floater--boost', { life: 1.1, vy: 1.6, scale: 0.8 });
          break;
        }
        case 'shellDrop': {
          // กระสุนยิงพลาดร่วงพ้นแนวเรือ → ควัน/ประกายจาง ๆ ให้เห็นวิถีโค้งชัดขึ้น
          const ai = ev.ammoIndex || 0;
          const col = AMMO_VIS[ai] ? AMMO_VIS[ai].glowCol : scaleC(C('#ffcf8a'), 1.1);
          spawnPuff(ev.x, ev.y, ev.z, 0.15, 0.35, 0.15, {
            life: 0.5, s0: 0.2, s1: 1.0, alpha: 0.46, cell: ai === 1 ? 3 : 0, drag: 1.2, windMul: 0.6, lift: 0.3,
            color: col, colorEnd: C('#7a5a8e'), fadeIn: 0.03
          });
          spawnSparks(ev.x, ev.y, ev.z, 3, 2.0, col, 0.5);
          break;
        }
        case 'sinkStart': {
          const i = idxOf(ev.ship);
          const mat = shipMatrices[i];
          const c = mat ? M.point(mat, [0.4, 3.0, 0]) : [ev.ship.x, FLIGHT_Y, ev.ship.z];
          fireBurst(c[0], c[1], c[2], 2.4);
          const c2 = mat ? M.point(mat, [-4.0, 2.0, 1.2]) : c;
          fireBurst(c2[0], c2[1], c2[2], 1.6);
          spawnDebris(c[0], c[1] + 1.5, c[2], 42, 11.5, [
            C('#8c5636'), C('#a3683f'), C('#5c3830'), C('#d19a52'), C('#3c2a3a'), C('#e0763f'), C('#f1dfbf'), C('#70437b')
          ], { size: 1.05, vx: ev.ship.vx * 0.5, vz: ev.ship.vz * 0.5 });
          cam.shake = 1.25;
          hitstop = Math.max(hitstop, 0.12);
          slowmoT = 1.2;
          AM.Audio.play.boom(1.25);
          announce('K.O.!', 'danger', 1.9);
          showBubble(i, pickLine('dead'), 'hurt', 3, 2.3);
          // เรือลำอื่นที่ยังรอดอยู่ได้บับเบิลสมน้ำหน้า (โหมด 2 คน = ผู้ชนะ; 5 คน = ทุกลำที่ยังบินอยู่)
          if (i >= 0) {
            for (let k = 0; k < sim.ships.length; k++) {
              if (k === i) continue;
              scheduled.push({ at: sim.time + 0.75, fn: () => {
                if (mpIsLobbyLike()) return;
                const sk = sim.ships[k];
                if (sk && sk.alive && !sk.dying) showBubble(k, pickLine('kill'), 'kill', 3, 2.2);
              } });
            }
          }
          break;
        }
        case 'sinkExplosion': {
          const s = ev.ship, i = idxOf(s);
          const mat = shipMatrices[i];
          if (mat) {
            const wp = M.point(mat, ev.local);
            fireBurst(wp[0], wp[1], wp[2], 0.85 + (ev.size || 0.6) * 0.5);
            spawnDebris(wp[0], wp[1], wp[2], 5, 6.5, null, { size: 0.8, vx: s.vx * 0.5, vz: s.vz * 0.5 });
            cam.shake = Math.min(1.25, Math.max(cam.shake, 0.28));
            if (phase !== 'result') AM.Audio.play.boom(0.55);
          }
          break;
        }
        case 'roundOver': {
          cancelPlayerCharge();
          setPhase('roundOver');
          roundOverT = 0; resultShown = false;
          slowmoT = Math.max(slowmoT, 1.15);
          break;
        }
        case 'skillDenied': {
          if (ev.ship === sim.ships[0]) {
            AM.Audio.play.denied();
            spawnFloater('SKILL COOLDOWN', ev.ship.x, ev.ship.y + 6.0, ev.ship.z, 'floater--boost', { life: 0.75, vy: 2.0, scale: 0.7 });
          }
          break;
        }
        default: break;
      }
    }
  }

  /* ── Simulation stepping & phases ───────────────────────── */

  function updatePhase(dtReal) {
    if (phase === 'countdown') {
      countdownT -= dtReal;
      const n = countdownT > 2.7 ? 3 : countdownT > 1.7 ? 2 : countdownT > 0.7 ? 1 : 0;
      if (n !== lastCountNum) {
        lastCountNum = n;
        showCountdownNumber(n);
        if (n === 0) return;
      }
    } else if (phase === 'roundOver' || phase === 'result') {
      if (sim.over) roundOverT += dtReal;
      if (!resultShown && roundOverT >= 3.05) {
        resultShown = true;
        showResult();
      }
    }
    // scheduled bubbles
    if (sim) {
      for (let i = scheduled.length - 1; i >= 0; i--) {
        if (sim.time >= scheduled[i].at) {
          const item = scheduled.splice(i, 1)[0];
          try { item.fn(); } catch (e) { /* ignore */ }
        }
      }
    }
    // announce hide
    if (announceUntil > 0 && state.t > announceUntil) {
      announceUntil = 0;
      dom.announce.classList.remove('is-visible');
    }
  }

  function showResult() {
    const ships = sim.ships;
    const p = ships[0], e = ships[1] || ships[0];
    const n = ships.length;
    const draw = !sim.winner;
    const win = !draw && sim.winner === p;
    const mpMatch = mp.active && mp.inMatch;
    setPhase('result');
    dom.resultKicker.textContent = win ? 'VICTORY · SKY POST PREVAILS' : (draw ? 'DRAW · ALL SHIPS DOWN' : 'DEFEAT · MAIL LOST IN THE CLOUDS');
    dom.resultTitle.textContent = win ? 'VICTORY!' : (draw ? 'DRAW!' : 'DEFEATED!');
    if (mpMatch) {
      const rl = dom.btnRematch.querySelector('span');
      if (rl) rl.textContent = 'สู้ใหม่อีกครั้ง';
      const cl = dom.btnChangeShip.querySelector('span');
      if (cl) cl.textContent = 'กลับห้องเลือกเรือ';
      mp.rematchPending = false;
      if (n > 2) {
        if (win) dom.resultSub.textContent = 'เรือลำสุดท้ายที่ยังบินอยู่! ยิงคู่ต่อสู้ครบ ' + (n - 1) + ' ลำร่วงลงทะเลเมฆ';
        else if (draw) dom.resultSub.textContent = 'ทุกฝ่ายจมพร้อมกัน — ไม่มีผู้ชนะในรอบนี้';
        else {
          const wi = ships.indexOf(sim.winner);
          const wInfo = localPlayerInfo(wi);
          const wName = (wInfo && wInfo.nick) || 'คู่ต่อสู้';
          dom.resultSub.textContent = wName + ' (' + sim.winner.def.name + ') เป็นเรือลำสุดท้ายที่รอด — กด Enter เพื่อขอสู้ใหม่!';
        }
      } else {
        const oppName = (localPlayerInfo(1) && localPlayerInfo(1).nick) || 'คู่ต่อสู้';
        dom.resultSub.textContent = win
          ? 'ยิง ' + oppName + ' (' + e.def.name + ') ร่วงลงสู่ทะเลเมฆ!'
          : oppName + ' (' + e.def.name + ') เป็นฝ่ายชนะ — กด Enter เพื่อขอสู้ใหม่อีกครั้ง!';
      }
    } else {
      const eGhost = e.classId === 'dutchman' || e.classId === 'dutchie';
      const eLabel = (eGhost ? '' : 'Corsair ') + e.def.name;
      dom.resultSub.textContent = win
        ? 'ส่งจดหมายถึงเป้าหมายสำเร็จ! ' + eLabel + ' ร่วงลงสู่ทะเลเมฆ'
        : 'เรือของคุณถูกยิงร่วง ' + eLabel + ' ยังครองท้องฟ้าอยู่ — ลองใหม่อีกครั้ง!';
      const rl = dom.btnRematch.querySelector('span');
      if (rl) rl.textContent = 'สู้ใหม่อีกครั้ง';
      const cl = dom.btnChangeShip.querySelector('span');
      if (cl) cl.textContent = 'เปลี่ยนเรือ';
    }
    const st = p.stats;
    const acc = st.shots > 0 ? Math.round((st.hits / st.shots) * 100) : 0;
    const boxes = [
      ['เวลารบ', Math.round(sim.roundTime) + '<small>วิ</small>'],
      ['ดาเมจที่ทำได้', Math.round(st.dealt).toString()],
      ['ความแม่นยำ', acc + '<small>%</small>'],
      ['กระสุนที่ยิง', st.shots.toString()],
      ['พุ่งชนสำเร็จ', st.rams.toString() + '<small>ครั้ง</small>'],
      ['ใช้ Boost', st.boosts.toString() + '<small>ครั้ง</small>']
    ];
    dom.resultStats.innerHTML = boxes.map(([label, val]) => '<div class="rs-box"><span>' + label + '</span><strong>' + val + '</strong></div>').join('');
    const card = dom.resultScreen.querySelector('.result-card');
    card.classList.toggle('is-defeat', !win && !draw);
    card.classList.toggle('is-draw', draw);
    dom.resultScreen.hidden = false;
    if (win) AM.Audio.play.victory(); else AM.Audio.play.defeat();
  }

  function mpHostStepping() { return mp.active && mp.role === 'host' && mp.inMatch; }
  function mpGuestStepping() { return mp.active && mp.role === 'guest' && mp.inMatch; }

  function stepSimulation(dtReal) {
    // hitstop / slowmo
    let dtSim = dtReal;
    if (hitstop > 0) {
      hitstop -= dtReal;
      dtSim = 0;
    } else if (slowmoT > 0) {
      slowmoT -= dtReal;
      dtSim *= 0.34;
    }
    if (mpIsLobbyLike()) {
      sim.attract(dtReal);
      return;
    }
    // ── guest: ไม่จำลองเกมเอง รับ snapshot จาก host แล้ว extrapolate ระหว่างรอ ──
    if (mpGuestStepping()) {
      if (phase === 'countdown') return; // ตำแหน่ง/timer มาจาก snapshot ของ host
      mpGuestAdvance(dtReal, dtSim);
      return;
    }
    if (phase === 'countdown') {
      sim.step(dtReal, null, { frozen: true });
      return;
    }
    if (phase === 'fight' || phase === 'roundOver' || phase === 'result') {
      if (dtSim <= 0) return;
      if (!sim.over) {
        if (phase === 'fight') {
          if (mpHostStepping()) {
            const myInput = buildPlayerInput();
            // กันเรือค้างถ้าข้อมูล guest คนนั้นขาดหายเกิน 0.6 วิ
            for (let i = 1; i < mp.remoteInputs.length; i++) {
              const inp = mp.remoteInputs[i];
              if (!inp) continue;
              if (state.t - (mp.inputAt[i] || 0) > 0.6) { inp.steer = 0; inp.throttle = 0; inp.firePort = inp.fireStar = inp.fireBow = false; }
            }
            sim.step(dtSim, myInput, { netInputs: mp.remoteInputs });
          } else if (debugAuto) sim.step(dtSim, null, { autoPlayer: true });
          else sim.step(dtSim, buildPlayerInput(), {});
          // คำสั่งจบรอบจากนอกสเต็ป (ยอมแพ้/ผู้เล่นหลุด/debug) — ทำหลัง step ในเฟรมเดียวกับ event จะได้ไม่ถูกล้าง
          while (mp.killQueue.length) {
            const vi = mp.killQueue.shift();
            if (sim.over) continue;
            const victim = sim.ships[vi];
            if (victim && victim.alive) sim.applyDamage(victim, 99999, 'forfeit', null);
          }
        }
      } else {
        sim.step(dtSim, null, {});
      }
      // host: เก็บ event ไว้ส่งให้ guest พร้อม snapshot ถัดไป (ก่อน handleEvents จะล้าง sim.events)
      if (mpHostStepping() && sim.events.length) {
        for (let i = 0; i < sim.events.length; i++) mp.eventQueue.push(AM.Net.serializeEvent(sim.events[i], sim));
      }
    }
  }

  /* ── Camera ─────────────────────────────────────────────── */

  function updateCamera(dt) {
    const t = state.t;
    let wantYaw, wantPitch, wantDist, tx, ty, tz;
    const lobbyLike = mpIsLobbyLike();
    if (lobbyLike) {
      wantYaw = 0.52 + Math.sin(t * 0.085) * 0.5;
      wantPitch = 0.23 + Math.sin(t * 0.11 + 0.5) * 0.03;
      wantDist = 34.5;
      tx = 0; tz = 0; ty = 9.2;
    } else {
      const ships = sim.ships;
      const p = ships[0];
      const aspectBoost = state.aspect < 1 ? clamp(1.02 / state.aspect, 1, 2.2) : 1;
      wantYaw = 0.52 + cam.yawOff;
      wantPitch = clamp(0.335 + cam.pitchOff, 0.12, 0.9);
      ty = 9.0;
      if (ships.length > 2) {
        // 3–5 คน (free-for-all): กล้องตามเรือของเรา พร้อมมองล่วงหน้าตามทิศที่บินอยู่เล็กน้อย
        tx = p.x + p.vx * 0.22;
        tz = p.z + p.vz * 0.22;
        wantDist = clamp(33 * aspectBoost, 27 * Math.min(aspectBoost, 1.5), 48 * aspectBoost) * cam.zoom;
      } else {
        const e = ships[1] || p;
        tx = p.x * 0.55 + e.x * 0.45 + p.vx * 0.15;
        tz = p.z * 0.55 + e.z * 0.45 + p.vz * 0.15;
        const sep = Math.hypot(p.x - e.x, p.z - e.z);
        // จอแนวตั้ง (aspect < 1) มุมมองกว้างน้อยลง → ถอยกล้องออกเพื่อให้เห็นเรือทั้งสองลำ
        wantDist = clamp((20.5 + sep * 0.74) * aspectBoost, 27 * Math.min(aspectBoost, 1.5), 47 * aspectBoost) * cam.zoom;
      }
    }
    cam.yaw = damp(cam.yaw, wantYaw, lobbyLike ? 1.5 : 3.0, dt);
    cam.pitch = damp(cam.pitch, wantPitch, 2.6, dt);
    cam.dist = damp(cam.dist, wantDist, 2.8, dt);
    cam.tx = damp(cam.tx, tx, 3.8, dt);
    cam.ty = damp(cam.ty, ty, 2.4, dt);
    cam.tz = damp(cam.tz, tz, 3.8, dt);

    const boosting = (phase === 'fight' || phase === 'roundOver') && sim.ships[0].alive && sim.ships[0].boosting;
    cam.fovKick = damp(cam.fovKick, boosting ? 3.6 : 0, 5.0, dt);
    const fovRad = (44 + cam.fovKick) * PI / 180;
    const tanHalf = Math.tan(fovRad / 2);

    cam.shake = damp(cam.shake, 0, 6.2, dt);
    const cp = Math.cos(cam.pitch), sp = Math.sin(cam.pitch);
    const target = [cam.tx, cam.ty, cam.tz];
    let eye = [cam.tx + Math.sin(cam.yaw) * cp * cam.dist, cam.ty + sp * cam.dist, cam.tz + Math.cos(cam.yaw) * cp * cam.dist];
    let fwd = V.norm(V.sub(target, eye));
    let right = V.norm(V.cross(fwd, [0, 1, 0]));
    let up = V.cross(right, fwd);
    if (cam.shake > 0.002) {
      const sh = Math.min(1.3, cam.shake);
      const sx = (Math.sin(t * 91 + 1.3) * 0.6 + Math.sin(t * 53 + 0.2) * 0.4) * sh * 0.42;
      const sy = (Math.cos(t * 83 + 0.7) * 0.6 + Math.sin(t * 61 + 1.1) * 0.4) * sh * 0.32;
      eye = [eye[0] + right[0] * sx + up[0] * sy, eye[1] + right[1] * sx + up[1] * sy, eye[2] + right[2] * sx + up[2] * sy];
      fwd = V.norm(V.sub(target, eye));
      right = V.norm(V.cross(fwd, [0, 1, 0]));
      up = V.cross(right, fwd);
    }
    const view = M.lookAt(eye, target, [0, 1, 0]);
    const proj = M.perspective(fovRad, state.aspect, 0.1, 900);
    state.eye = eye; state.fwd = fwd; state.right = right; state.up = up;
    state.viewProj = M.mul(proj, view);
    state.tanHalf = tanHalf; state.camDist = cam.dist;
  }

  /* ── Ship transforms & world updates ────────────────────── */

  function computeShipMatrices() {
    const n = sim.ships.length;
    for (let i = 0; i < MAX_SHIPS; i++) {
      const s = i < n ? sim.ships[i] : null;
      if (!s || s.gone) { shipMatrices[i] = null; continue; }
      const extraRoll = s.dying ? s.sinkRollDir * Math.min(1.6, s.sinkT * 0.62) : 0;
      shipMatrices[i] = M.mulAll(
        M.t(s.x, s.y, s.z), M.ry(s.hdg), M.rz(s.pitchVis), M.rx(s.rollVis + extraRoll), M.s(SHIP_SCALE)
      );
    }
  }

  function updateVisuals(dt) {
    // island models keep bobbing
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      const y = isl.pos[1] + Math.sin(state.t * isl.bobSpeed + isl.phase) * isl.bobAmp;
      isl._model = M.mulAll(M.t(isl.pos[0], y, isl.pos[2]), M.ry(isl.rotY), M.rz(Math.sin(state.t * 0.23 + isl.phase) * 0.012));
    }
    // visual ship anims
    for (let i = 0; i < nships(); i++) {
      const s = sim.ships[i], vis = shipVisuals[i];
      if (!vis) continue;
      const spd = Math.hypot(s.vx, s.vz);
      vis.s.propTarget = s.alive ? (s.boosting ? 20 : 6.2 + spd * 0.38) : 1.4;
      AM.updateShipAnim(vis, dt, state.t);
    }
    computeShipMatrices();
    // exhaust / status / boost visual emitters
    if (phase !== 'paused') {
      for (let i = 0; i < nships(); i++) {
        const s = sim.ships[i], vis = shipVisuals[i], mat = shipMatrices[i];
        if (!mat || !vis) continue;
        // funnel / ghost-thruster mist (colors can be themed per ship look)
        const sLook = shipLooks[i] || G.LOOKS.mail;
        const steamCol = sLook.steam ? C(sLook.steam) : C('#fffbf4');
        const steamEnd = sLook.steamEnd ? C(sLook.steamEnd) : mixC(C('#f1c5a6'), C('#c6b0e6'), 0.5);
        const steamRate = sLook.steamRate || 1, steamSize = sLook.steamSize || 1, steamAlpha = sLook.steamAlpha || 1;
        const rate = s.alive ? (mpIsLobbyLike() ? 3.0 : (s.boosting ? 9.0 : 5.6)) * steamRate : 0;
        const nFunnels = vis.funnels ? vis.funnels.length : 0;
        for (let k = 0; k < nFunnels && k < 2; k++) {
          const accIdx = i * 2 + k;
          if (rate > 0) {
            funnelAcc[accIdx] += rate * dt;
            while (funnelAcc[accIdx] >= 1) {
              funnelAcc[accIdx] -= 1;
              const p = M.point(mat, vis.funnels[k].localMouth);
              spawnPuff(p[0], p[1] + 0.1, p[2], s.vx * 0.2 + (rndFx() - 0.5) * 0.35, 1.35 + rndFx() * 0.55, s.vz * 0.2 + (rndFx() - 0.5) * 0.35, {
                life: 3.6 + rndFx() * 1.4, s0: (0.36 + rndFx() * 0.12) * steamSize, s1: (1.95 + rndFx() * 0.75) * steamSize,
                alpha: (0.56 + rndFx() * 0.1) * steamAlpha, cell: rndFx() < 0.2 ? 2 : (rndFx() < 0.52 ? 0 : 1),
                drag: 0.55, windMul: 1.0, lift: 0.45, swirl: 0.45,
                color: steamCol, colorEnd: steamEnd
              });
            }
          }
        }
        // Flying Dutchman / Flying Dutchman SpongeBob: ethereal emerald / neon-lime mist curling off the hull (stronger while the tide skill burns)
        if (s.alive && (s.classId === 'dutchman' || s.classId === 'dutchie')) {
          const toon = s.classId === 'dutchie';
          const mael = s.buff.id === 'maelstrom' ? 1.65 : 1;
          ghostAcc[i] += dt * (mpIsLobbyLike() ? 4.4 : (toon ? 8.8 : 7.6)) * mael;
          while (ghostAcc[i] >= 1) {
            ghostAcc[i] -= 1;
            const lp = toon
              ? [-6.0 + rndFx() * 12.8, 0.2 + rndFx() * 4.9, (rndFx() - 0.5) * 5.2]
              : [-7.5 + rndFx() * 16.5, 0.4 + rndFx() * 5.2, (rndFx() - 0.5) * 5.4];
            const wp = M.point(mat, lp);
            const a = rndFx();
            spawnPuff(wp[0], wp[1], wp[2], s.vx * 0.25 + (rndFx() - 0.5) * 0.5, 0.55 + rndFx() * 0.75, s.vz * 0.25 + (rndFx() - 0.5) * 0.5, {
              life: 1.35 + rndFx() * 0.85, s0: 0.3 + rndFx() * 0.22, s1: (toon ? 1.3 : 1.45) + rndFx() * 0.75,
              alpha: (0.26 + a * 0.2) * (mael > 1 ? 1.25 : 1), cell: rndFx() < 0.55 ? 2 : 0,
              drag: 0.55, windMul: 0.45, lift: 0.5, swirl: 0.55, rotVel: 0.5,
              color: toon ? mixC(C('#b6ff4a'), C('#ecffa2'), rndFx() * 0.5) : mixC(C('#8dffc8'), C('#d8ffee'), rndFx() * 0.5),
              colorEnd: toon ? C('#3f8f3a') : C('#1e8f78'), fadeIn: 0.12, fadePow: 1.05
            });
          }
        }
        // burning status FX
        if (s.alive && s.status.burn > 0) {
          burnAcc[i] += dt * 30;
          while (burnAcc[i] >= 1) {
            burnAcc[i] -= 1;
            const lp = [-3.5 + rndFx() * 7.5, 1.2 + rndFx() * 4.8, (rndFx() - 0.5) * 2.4];
            const wp = M.point(mat, lp);
            const big = rndFx() < 0.4;
            spawnPuff(wp[0], wp[1], wp[2], s.vx * 0.25 + (rndFx() - 0.5) * 0.7, 1.2 + rndFx() * 1.1, s.vz * 0.25 + (rndFx() - 0.5) * 0.7, {
              life: 0.45 + rndFx() * 0.3, s0: 0.22, s1: big ? 1.25 : 0.95, alpha: 0.85, cell: rndFx() < 0.5 ? 3 : 0,
              drag: 0.9, windMul: 0.4, lift: 0.9, swirl: 0.5, color: C('#fff0ae'), colorEnd: C('#ff5a22'), fadeIn: 0.03, fadePow: 0.9, rotVel: 1.2
            });
            if (rndFx() < 0.25) {
              spawnPuff(wp[0], wp[1] + 0.4, wp[2], 0.3, 1.2, 0.3, {
                life: 1.25, s0: 0.25, s1: 1.35, alpha: 0.45, cell: 0, drag: 0.6, windMul: 0.7, lift: 0.8,
                color: C('#3b2d44'), colorEnd: C('#231a2e'), fadeIn: 0.1
              });
            }
          }
        }
        // slow status: purple tar vapours & bubbles around the hull
        if (s.alive && s.status.slow > 0) {
          slowAcc[i] += dt * 9;
          while (slowAcc[i] >= 1) {
            slowAcc[i] -= 1;
            const lp = [-3.2 + rndFx() * 6.4, 0.4 + rndFx() * 1.6, (rndFx() - 0.5) * 2.4];
            const wp = M.point(mat, lp);
            spawnPuff(wp[0], wp[1], wp[2], s.vx * 0.3 + (rndFx() - 0.5) * 0.5, 0.5 + rndFx() * 0.5, s.vz * 0.3 + (rndFx() - 0.5) * 0.5, {
              life: 0.9 + rndFx() * 0.5, s0: 0.22, s1: 0.95 + rndFx() * 0.3, alpha: 0.42, cell: 0,
              drag: 0.8, windMul: 0.5, lift: 0.45, color: C('#7b56c4'), colorEnd: C('#3a2860'), fadeIn: 0.08
            });
          }
        } else slowAcc[i] = 0;
        // low HP damage smoke
        if (s.alive && s.hp / s.maxHp < 0.4) {
          damageAcc[i] += dt * (s.hp / s.maxHp < 0.2 ? 8.5 : 4.2);
          while (damageAcc[i] >= 1) {
            damageAcc[i] -= 1;
            const lp = [-2.5 + rndFx() * 5, 1.5 + rndFx() * 2.2, (rndFx() - 0.5) * 1.6];
            const wp = M.point(mat, lp);
            spawnPuff(wp[0], wp[1], wp[2], s.vx * 0.2 + (rndFx() - 0.5) * 0.4, 1.3 + rndFx() * 0.8, s.vz * 0.2 + (rndFx() - 0.5) * 0.4, {
              life: 1.4 + rndFx() * 0.8, s0: 0.3, s1: 1.8, alpha: 0.5, cell: rndFx() < 0.5 ? 0 : 1,
              drag: 0.55, windMul: 0.9, lift: 0.65, color: C('#4e3d58'), colorEnd: C('#2a1f35'), fadeIn: 0.1, fadePow: 1.05
            });
            if (rndFx() < 0.25) spawnSparks(wp[0], wp[1], wp[2], 2, 3.0, scaleC(C('#ffb054'), 1.25), 0.7);
          }
        }
        // sinking: continuous fire & black smoke
        if (s.dying && !s.gone) {
          sinkAcc[i] += dt * 24;
          while (sinkAcc[i] >= 1) {
            sinkAcc[i] -= 1;
            const lp = [-5 + rndFx() * 10, 0.5 + rndFx() * 5.5, (rndFx() - 0.5) * 2.4];
            const wp = M.point(mat, lp);
            spawnPuff(wp[0], wp[1], wp[2], s.vx * 0.3 + (rndFx() - 0.5) * 1.2, 1.5 + rndFx() * 1.8, s.vz * 0.3 + (rndFx() - 0.5) * 1.2, {
              life: 1.5 + rndFx() * 1.2, s0: 0.45, s1: 2.2 + rndFx() * 0.8, alpha: 0.58, cell: rndFx() < 0.5 ? 0 : 1,
              drag: 0.55, windMul: 0.8, lift: 0.75, color: C('#33263e'), colorEnd: C('#1c1428'), fadeIn: 0.08
            });
            if (rndFx() < 0.55) {
              spawnPuff(wp[0], wp[1], wp[2], (rndFx() - 0.5) * 1.5, 1.6 + rndFx() * 1.4, (rndFx() - 0.5) * 1.5, {
                life: 0.5 + rndFx() * 0.3, s0: 0.38, s1: 1.55, alpha: 0.85, cell: rndFx() < 0.5 ? 3 : 1,
                drag: 0.9, windMul: 0.4, lift: 0.9, color: C('#fff0ae'), colorEnd: C('#ff5a22'), fadeIn: 0.03, fadePow: 0.9
              });
            }
          }
        }
        // boosting jets
        if (s.alive && s.boosting) {
          const jetCol = sLook.wake ? C(sLook.boostWake || sLook.wake) : C('#fff8ee');
          const jetEnd = sLook.wakeEnd ? C(sLook.boostWakeEnd || sLook.wakeEnd) : C('#c5b4ea');
          for (let k = 0; k < 2; k++) {
            if (rndFx() < dt * 26) {
              const jl = (vis.jets && vis.jets[k]) || [-6.6, 0.6, k === 0 ? 2.88 : -2.88];
              const pp = M.point(mat, jl);
              const f = shipForward(s);
              spawnPuff(pp[0], pp[1], pp[2], -f[0] * 5 + s.vx * 0.4, 0.3 + rndFx() * 0.5, -f[1] * 5 + s.vz * 0.4, {
                life: 0.38, s0: 0.3, s1: 1.1, alpha: 0.5, cell: 1, drag: 1.4, windMul: 0.3, lift: 0.2,
                color: jetCol, colorEnd: jetEnd, fadeIn: 0.02
              });
            }
          }
        }
        // stern contrail: หางไอน้ำ/ลมจากท้ายเรือทั้งสองลำ ยาวตามความเร็ว (ชัดขึ้นตอน Boost)
        if (!mpIsLobbyLike() && s.alive && !s.dying) {
          const spd = Math.hypot(s.vx, s.vz);
          const boost = s.boosting ? 1 : 0;
          const rate = 8 + spd * 2.0 + boost * 12;
          const f = shipForward(s);
          for (let k = 0; k < 2; k++) {
            const wIdx = i * 2 + k;
            wakeAcc[wIdx] += rate * dt;
            while (wakeAcc[wIdx] >= 1) {
              wakeAcc[wIdx] -= 1;
              const lp = (vis.wakes && vis.wakes[k]) || [-6.85 - boost * 0.5, 0.68, k === 0 ? 2.88 : -2.88];
              const pp = M.point(mat, lp);
              const wakeCol = sLook.wake
                ? C(boost ? (sLook.boostWake || sLook.wake) : sLook.wake)
                : (boost ? C('#eef6ff') : C('#fff3e2'));
              const wakeEnd = sLook.wakeEnd
                ? C(boost ? (sLook.boostWakeEnd || sLook.wakeEnd) : sLook.wakeEnd)
                : (boost ? C('#a9c5ff') : mixC(C('#fff0dd'), C('#c9b9ec'), 0.55));
              spawnPuff(pp[0], pp[1], pp[2],
                -f[0] * (0.9 + boost * 2.2) + s.vx * 0.2 + (rndFx() - 0.5) * 0.4,
                0.12 + rndFx() * 0.2 + boost * 0.25,
                -f[1] * (0.9 + boost * 2.2) + s.vz * 0.2 + (rndFx() - 0.5) * 0.4,
                {
                  life: (boost ? 1.15 : 1.5) + rndFx() * 0.45,
                  s0: boost ? 0.36 : 0.28,
                  s1: (boost ? 1.35 : 1.15) + rndFx() * 0.4,
                  alpha: boost ? 0.56 : 0.4,
                  cell: rndFx() < 0.6 ? 0 : 1,
                  drag: 1.05, windMul: 0.55, lift: 0.2, swirl: 0.18,
                  color: wakeCol,
                  colorEnd: wakeEnd,
                  fadeIn: 0.05, fadePow: 1.15, rotVel: 0.35
                });
            }
          }
        }
      }
    }
    // projectile trails
    if (phase !== 'paused') {
      for (let i = 0; i < sim.projectiles.length; i++) {
        const p = sim.projectiles[i];
        p.trailT = (p.trailT || 0) - dt;
        if (p.trailT <= 0) {
          // ตามแนววิถีโค้งของกระสุนทุกชนิด; กระสุน PERFECT จะทิ้งหางควันถี่/ใหญ่/ยาวขึ้น
          const pf = !!p.perfect, pch = p.charge || 0;
          p.trailT = pf ? 0.012 : (pch > 0.55 ? 0.017 : 0.022);
          const tm = pf ? 1.65 : (1 + pch * 0.35); // ตัวคูณขนาดควันหาง
          const lm = pf ? 1.35 : (1 + pch * 0.2);  // ตัวคูณอายุควัน
          const ai = p.ammoIndex || 0;
          if (ai === 1) {
            spawnPuff(p.x, p.y, p.z, (rndFx() - 0.5) * 0.5, 0.2, (rndFx() - 0.5) * 0.5, {
              life: 0.36 * lm, s0: 0.16, s1: 0.64 * tm, alpha: 0.72, cell: 3, drag: 1.2, windMul: 0.3, lift: 0.4, color: C('#ffe6a0'), colorEnd: C('#ff5e24'), fadeIn: 0.02, fadePow: 0.9
            });
          } else if (ai === 2) {
            if (rndFx() < 0.85 || pf) spawnPuff(p.x, p.y, p.z, 0, 0.15, 0, {
              life: 0.52 * lm, s0: 0.14, s1: 0.6 * tm, alpha: 0.5, cell: 0, drag: 1.0, windMul: 0.3, lift: 0.2, color: C('#5b4190'), colorEnd: C('#2f2350'), fadeIn: 0.04
            });
          } else if (ai === 3) {
            if (rndFx() < 0.82 || pf) spawnPuff(p.x, p.y, p.z, 0, 0.1, 0, {
              life: 0.34 * lm, s0: 0.13, s1: 0.5 * tm, alpha: 0.46, cell: 3, drag: 1.4, windMul: 0.3, lift: 0.15, color: C('#9af0ff'), colorEnd: C('#6fb8ff'), fadeIn: 0.02
            });
          } else if (ai === 0) {
            if (rndFx() < 0.82 || pf) spawnPuff(p.x, p.y, p.z, 0, 0.1, 0, {
              life: 0.34 * lm, s0: 0.13, s1: 0.5 * tm, alpha: 0.4, cell: 3, drag: 1.4, windMul: 0.3, lift: 0.15, color: C('#fff0da'), colorEnd: C('#cbb8d6'), fadeIn: 0.02
            });
          }
        }
      }
    }
    updateSmoke(dt);
    updateSparks(dt);
    updateDebris(dt);
    // wreck vent steam
    if (phase !== 'paused') {
      ventTimer -= dt;
      if (ventTimer <= 0) {
        ventTimer = 3.0 + rndFx() * 2.8;
        const wreck = world.wrecks[0];
        const em = wreck.emitters && wreck.emitters[0];
        if (em) {
          const p = M.point(wreck.root, em);
          spawnPuff(p[0] + (rndFx() - 0.5) * 0.5, p[1] + 0.1, p[2] + (rndFx() - 0.5) * 0.5, WIND[0] * 0.3 + 0.3, 1.4 + rndFx() * 0.8, WIND[2] * 0.3, {
            life: 4.0 + rndFx() * 1.4, s0: 0.55, s1: 3.2, alpha: 0.42, cell: rndFx() < 0.5 ? 0 : 1, drag: 0.35, windMul: 1.0, lift: 0.4, color: C('#fff0de'), colorEnd: C('#eab9b4')
          });
        }
      }
    }
  }

  /* ── Overlay projection: bubbles & floaters ─────────────── */

  function projectWorld(x, y, z) {
    const vp = state.viewProj;
    if (!vp) return null;
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    if (cw <= 0.08) return null;
    return { x: (cx / cw * 0.5 + 0.5) * state.width, y: (1 - (cy / cw * 0.5 + 0.5)) * state.height, w: cw };
  }

  function updateWorldUI(dt) {
    updateAimUI();
    // bubbles
    for (let i = 0; i < nships(); i++) {
      const b = bubbles[i];
      if (!b) continue;
      const s = sim.ships[i], mat = shipMatrices[i];
      if (!b.active) continue;
      const now = sim.time;
      const fading = b.until - now;
      if (now >= b.until || !s || s.gone || mpIsLobbyLike() || !mat) {
        b.active = false; b.el.classList.remove('is-visible');
        continue;
      }
      const anchor = M.point(mat, [0.4, 19.4, 0]);
      const p = projectWorld(anchor[0], anchor[1], anchor[2]);
      if (!p) { b.el.style.opacity = 0; continue; }
      const bw = b.el.offsetWidth || 160, bh = b.el.offsetHeight || 40;
      let px = clamp(p.x, bw / 2 + 10, state.width - bw / 2 - 10);
      let py = clamp(p.y, 104 + bh, state.height - 170);
      const bob = Math.sin(state.t * 3.2 + i * 2.1) * 3;
      b.el.style.transform = 'translate3d(' + (px - bw / 2).toFixed(1) + 'px,' + (py - bh + bob - 30).toFixed(1) + 'px,0)';
      b.el.style.opacity = fading < 0.22 ? clamp(fading / 0.22, 0, 1) : 1;
      b.el.classList.add('is-visible');
    }
    // floaters
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.age += dt;
      if (f.age >= f.life) {
        if (f.el.parentNode) f.el.parentNode.removeChild(f.el);
        floaters.splice(i, 1);
        continue;
      }
      f.y += f.vy * dt; f.x += f.vx * dt; f.z += f.vz * dt;
      f.vy *= Math.exp(-1.8 * dt);
      const p = projectWorld(f.x, f.y, f.z);
      if (!p) { f.el.style.opacity = 0; continue; }
      const tt = f.age / f.life;
      const pop = f.age < 0.14 ? 1.35 - (f.age / 0.14) * 0.35 : 1.0;
      const alpha = tt > 0.62 ? clamp((1 - tt) / 0.38, 0, 1) : 1;
      f.el.style.transform = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) translate(-50%,-50%) scale(' + (f.scale * pop).toFixed(3) + ')';
      f.el.style.opacity = alpha.toFixed(3);
    }
    updateNameTags();
    // sun / moon bloom (follows the animated sun & moon direction, dimmed by clouds and weather)
    const sunDir = ENV.sunDir;
    const sf = V.dot(sunDir, state.fwd);
    if (sf > 0.1) {
      const nx = V.dot(sunDir, state.right) / (sf * state.aspect * state.tanHalf);
      const ny = V.dot(sunDir, state.up) / (sf * state.tanHalf);
      const sx = (nx * 0.5 + 0.5) * state.width;
      const sy = (1 - (ny * 0.5 + 0.5)) * state.height;
      const edge = Math.max(Math.abs(nx), Math.abs(ny));
      const vis = smoothstep(0.1, 0.42, sf) * (1 - smoothstep(1.05, 1.7, edge)) * clamp(ENV.sunBloom * 1.45, 0.05, 0.72);
      dom.sunBloom.style.transform = 'translate(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px) translate(-50%,-50%) scale(' + (1 + 0.05 * Math.sin(state.t * 0.5)).toFixed(3) + ')';
      dom.sunBloom.style.opacity = vis.toFixed(3);
    } else {
      dom.sunBloom.style.opacity = '0';
    }
  }

  /* ── HUD update ─────────────────────────────────────────── */

  let prevGunReady = [true, true, true];
  let lastStatusHtml = new Array(MAX_SHIPS).fill('');
  let prevAmmoActive = -1;
  const rivalUI = new Array(MAX_SHIPS).fill(null);

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  }

  // แผงคู่ต่อสู้ด้านขวาบน (แสดงเมื่อมีผู้เล่น 3–5 คน — ในเกม 2 คนใช้แถบ VS เดิม)
  function buildRivalsPanel() {
    const ships = sim.ships;
    for (let i = 0; i < MAX_SHIPS; i++) rivalUI[i] = null;
    dom.hudEStatus.innerHTML = '';
    lastStatusHtml[1] = '';
    if (!dom.duelRivals) return;
    if (ships.length <= 2) {
      dom.duelRivals.hidden = true; dom.duelRivals.innerHTML = '';
      app.classList.remove('is-ffa');
      return;
    }
    app.classList.add('is-ffa');
    dom.duelRivals.hidden = false;
    let html = '<div class="rv-head"><span>RIVALS</span><em>' + (ships.length - 1) + ' ลำในสนาม</em></div>';
    for (let i = 1; i < ships.length; i++) {
      const s = ships[i];
      const info = localPlayerInfo(i);
      const nick = (info && info.nick) || ('RIVAL ' + i);
      const col = CLASS_ACCENT[s.classId] || '#f49455';
      html += '<div class="rv-row" data-i="' + i + '" style="--accent:' + col + '">' +
        '<span class="rv-dot"></span>' +
        '<div class="rv-main">' +
          '<div class="rv-line"><strong class="rv-name">' + escapeHtml(nick) + '</strong><span class="rv-cls">' + s.def.name + '</span><span class="rv-status"></span></div>' +
          '<div class="rv-bar"><i></i></div>' +
        '</div>' +
        '<span class="rv-hp"></span>' +
      '</div>';
    }
    dom.duelRivals.innerHTML = html;
    dom.duelRivals.querySelectorAll('.rv-row').forEach((row) => {
      const i = parseInt(row.getAttribute('data-i'), 10);
      rivalUI[i] = { row, fill: row.querySelector('.rv-bar i'), hp: row.querySelector('.rv-hp'), st: row.querySelector('.rv-status'), lastSt: '', lastHp: '', lastDead: null, lastLow: null };
    });
  }

  function updateRivals() {
    const ships = sim.ships;
    for (let i = 1; i < ships.length; i++) {
      const ui = rivalUI[i];
      if (!ui) continue;
      const s = ships[i];
      const pct = clamp(s.hp / s.maxHp, 0, 1) * 100;
      ui.fill.style.width = pct.toFixed(1) + '%';
      const hpTxt = s.alive ? String(Math.ceil(Math.max(0, s.hp))) : 'DOWN';
      if (hpTxt !== ui.lastHp) { ui.lastHp = hpTxt; ui.hp.textContent = hpTxt; }
      const dead = !s.alive;
      if (dead !== ui.lastDead) { ui.lastDead = dead; ui.row.classList.toggle('is-dead', dead); }
      const low = s.alive && s.hp / s.maxHp < 0.3;
      if (low !== ui.lastLow) { ui.lastLow = low; ui.row.classList.toggle('is-low', low); }
      let st = '';
      if (s.alive) {
        if (s.buff.id && s.buff.time > 0) {
          const bm = buffChipMeta(s.buff.id, s);
          st += '<b class="rv-chip rv-chip--' + bm.key + '">' + bm.rival + '</b>';
        }
        if (s.status.burn > 0) st += '<b class="rv-chip rv-chip--burn">BURN</b>';
        if (s.status.slow > 0) st += '<b class="rv-chip rv-chip--slow">SLOW</b>';
        if (s.status.mark > 0) st += '<b class="rv-chip rv-chip--mark">MARK</b>';
      }
      if (st !== ui.lastSt) { ui.lastSt = st; ui.st.innerHTML = st; }
    }
  }

  function buffChipMeta(id, s) {
    if (id === 'express') return { key: 'express', rival: 'EXPRESS', name: 'EXPRESS MAIL' };
    if (id === 'ram') return { key: 'ram', rival: 'MERRY RAM', name: 'MERRY RAM' };
    if (id === 'curse') return { key: 'curse', rival: 'CURSED', name: 'CURSED TIDE' };
    if (id === 'maelstrom') {
      if (s && s.classId === 'dutchie') return { key: 'maelstrom', rival: 'BUBBLE', name: (s.def && s.def.skillName) || 'BUBBLE TIDE' };
      return { key: 'maelstrom', rival: 'MAELSTROM', name: 'ABYSSAL TIDE' };
    }
    return { key: 'buff', rival: 'BUFF', name: 'BUFF' };
  }

  function renderAmmoRow() {
    dom.ammoRow.innerHTML = G.AMMO.map((a, i) =>
      '<button type="button" class="ammo-btn' + (i === 0 ? ' is-active' : '') + '" data-ammo="' + i + '">' +
        '<span class="am-top"><kbd>' + (i + 1) + '</kbd><span class="ammo-name">' + a.name + '</span></span>' +
        '<small>' + a.short + '</small>' +
      '</button>'
    ).join('');
  }

  function updateHUD(dt) {
    if (mpIsLobbyLike()) return;
    const ships = sim.ships;
    const p = ships[0], e = ships[1] || ships[0];
    const pd = p.def, ed = e.def;
    const nShips = ships.length;

    // HP bars
    const pPct = clamp(p.hp / p.maxHp, 0, 1) * 100;
    const ePct = clamp(e.hp / e.maxHp, 0, 1) * 100;
    dom.hudPHp.style.width = pPct.toFixed(1) + '%';
    dom.hudEHp.style.width = ePct.toFixed(1) + '%';
    dom.hudPHpTxt.textContent = Math.ceil(Math.max(0, p.hp)) + ' / ' + p.maxHp;
    dom.hudEHpTxt.textContent = Math.ceil(Math.max(0, e.hp)) + ' / ' + e.maxHp;
    dom.hpP.classList.toggle('is-low', p.alive && p.hp / p.maxHp < 0.3);
    dom.hpE.classList.toggle('is-low', e.alive && e.hp / e.maxHp < 0.3);
    dom.hudTimer.textContent = fmtTime(sim.roundTime);

    // status chips (แถบหลัก: ผู้เล่น + คู่ต่อสู้ลำแรกเมื่อเล่น 2 คน; โหมด 3–5 คนใช้แผง RIVALS ด้านขวา)
    for (let i = 0; i < Math.min(nShips, 2); i++) {
      const s = ships[i];
      let html = '';
      if (s.alive) {
        if (s.buff.id && s.buff.time > 0) {
          const bm = buffChipMeta(s.buff.id, s);
          html += '<span class="st-chip st-chip--' + bm.key + '">' + bm.name + ' <b>' + s.buff.time.toFixed(1) + '</b></span>';
        }
        if (s.status.burn > 0) html += '<span class="st-chip st-chip--burn">BURN <b>' + s.status.burn.toFixed(1) + '</b></span>';
        if (s.status.slow > 0) html += '<span class="st-chip st-chip--slow">SLOW <b>' + s.status.slow.toFixed(1) + '</b></span>';
        if (s.status.mark > 0) html += '<span class="st-chip st-chip--mark">MARK <b>' + s.status.mark.toFixed(1) + '</b></span>';
      }
      if (html !== lastStatusHtml[i]) {
        lastStatusHtml[i] = html;
        (i === 0 ? dom.hudPStatus : dom.hudEStatus).innerHTML = html;
      }
    }
    if (nShips > 2) updateRivals();

    // Boost
    const boostReady = p.boostEnergy >= 40 && p.boostCd <= 0 && p.boostTimer <= 0;
    dom.boostFill.style.width = clamp(p.boostEnergy, 0, 100).toFixed(1) + '%';
    dom.boostBar.classList.toggle('is-boosting', p.boosting);
    dom.boostBar.classList.toggle('is-empty', p.boostEnergy < 40 && !p.boosting);
    let bState, bCls;
    if (p.boosting) { bState = 'BOOSTING!'; bCls = 'is-active'; }
    else if (p.boostTimer > 0) { bState = 'BOOSTING'; bCls = 'is-active'; }
    else if (p.boostEnergy < 40) { bState = 'Charging ' + Math.floor(p.boostEnergy) + '%'; bCls = 'is-off'; }
    else if (p.boostCd > 0) { bState = 'COOLDOWN'; bCls = 'is-off'; }
    else { bState = 'READY'; bCls = ''; }
    if (dom.boostState.textContent !== bState) dom.boostState.textContent = bState;
    dom.boostState.className = 'pl-state ' + bCls;
    const bSub = p.status.slow > 0 && p.boostEnergy >= 40 ? 'ติด Slow — Boost อ่อนลง!' : 'พลังงาน ' + Math.round(p.boostEnergy) + '% · ใช้ 40';
    if (dom.boostSub.textContent !== bSub) dom.boostSub.textContent = bSub;

    // Skill
    const active = p.buff.time > 0;
    // While cooling the dark ring shrinks (cd remaining => fraction of circle)
    const cdFrac = active ? 0 : clamp(p.skillCd / pd.skillCd, 0, 1);
    dom.skillBtn.style.setProperty('--cd', cdFrac.toFixed(3));
    dom.skillBtn.classList.toggle('is-active', active);
    dom.skillBtn.classList.toggle('is-cooling', !active && p.skillCd > 0);
    dom.skillBtn.classList.toggle('is-ready', !active && p.skillCd <= 0);
    let skState, skCls;
    if (active) { skState = 'ทำงาน ' + p.buff.time.toFixed(1) + ' วิ'; skCls = 'is-active'; }
    else if (p.skillCd > 0) { skState = 'คูลดาวน์ ' + p.skillCd.toFixed(1) + ' วิ'; skCls = 'is-cooling'; }
    else { skState = 'พร้อมใช้!'; skCls = ''; }
    if (dom.skillState.textContent !== skState) dom.skillState.textContent = skState;
    dom.skillState.className = 'skill-state ' + skCls;
    dom.skillGlyph.textContent = active ? '★' : 'F';

    // Guns
    const gunDefs = [
      ['port', p.guns.port, pd.reloadSide * pd.reloadMul],
      ['bow', p.guns.bow, pd.reloadBow * pd.reloadMul],
      ['star', p.guns.star, pd.reloadSide * pd.reloadMul]
    ];
    for (let gi = 0; gi < gunDefs.length; gi++) {
      const [key, rem, maxReload] = gunDefs[gi];
      const ui = gunUI[key];
      const ch = p.charge && p.charge[key];
      const charging = phase === 'fight' && !!(ch && ch.active);
      const params = G.CHARGE[key === 'bow' ? 'bow' : 'side'];
      const ready = rem <= 0.0001;
      const inPerfect = charging && ch.t >= params.perfectStart && ch.t <= params.perfectEnd;
      let frac = ready ? 1 : clamp(1 - rem / Math.max(0.12, maxReload), 0, 1);
      if (charging) frac = clamp(ch.t / params.full, 0.02, 1);
      ui.fill.style.width = (frac * 100).toFixed(1) + '%';
      ui.box.style.setProperty('--rel', frac.toFixed(3));
      ui.box.classList.toggle('is-reloading', !ready && !charging);
      ui.box.classList.toggle('is-charging', charging);
      ui.box.classList.toggle('is-perfect', inPerfect);
      const txt = charging ? (inPerfect ? 'PING!' : 'CHARGE') : (ready ? 'READY' : rem.toFixed(1) + 's');
      if (ui.state.textContent !== txt) ui.state.textContent = txt;
      if (ready && !charging && !prevGunReady[gi]) {
        ui.box.classList.remove('is-ready-flash');
        void ui.box.offsetWidth;
        ui.box.classList.add('is-ready-flash');
      }
      prevGunReady[gi] = ready;
    }

    // Ammo highlight
    if (prevAmmoActive !== p.ammo) {
      prevAmmoActive = p.ammo;
      const btns = dom.ammoRow.querySelectorAll('.ammo-btn');
      btns.forEach((b, i) => b.classList.toggle('is-active', i === p.ammo));
      if (dom.mAmmoRow) dom.mAmmoRow.querySelectorAll('.m-ammo-btn').forEach((b, i) => b.classList.toggle('is-active', i === p.ammo));
    }
    dom.ammoRow.classList.toggle('is-locked', p.ammoSwitchCd > 0);
    if (dom.mAmmoRow) dom.mAmmoRow.classList.toggle('is-locked', p.ammoSwitchCd > 0);

    // app FX classes
    app.classList.toggle('is-boosting', !!p.boosting && phase === 'fight');
    app.classList.toggle('is-low-hp', phase === 'fight' && p.alive && p.hp / p.maxHp < 0.3);
    playerHitFlash = Math.max(0, playerHitFlash - dt * 3.2);
    dom.fxHit.style.opacity = playerHitFlash > 0.01 ? playerHitFlash.toFixed(2) : '0';

    if (touchUI) updateMobileHud(p, pd);
  }

  // อัปเดตสถานะบนปุ่มสัมผัส (リングชาร์จ/รีโหลด, พลัง Boost, คูลดาวน์สกิล) ให้ตรงกับ HUD เดิม
  function updateMobileHud(p, pd) {
    const gunDefs = [
      ['port', dom.mFirePort, p.guns.port, pd.reloadSide * pd.reloadMul],
      ['star', dom.mFireStar, p.guns.star, pd.reloadSide * pd.reloadMul],
      ['bow', dom.mFireBow, p.guns.bow, pd.reloadBow * pd.reloadMul]
    ];
    for (let i = 0; i < gunDefs.length; i++) {
      const el = gunDefs[i][1], rem = gunDefs[i][2], maxReload = gunDefs[i][3];
      if (!el) continue;
      const key = gunDefs[i][0];
      const ch = p.charge && p.charge[key];
      const charging = phase === 'fight' && !!(ch && ch.active);
      const params = G.CHARGE[key === 'bow' ? 'bow' : 'side'];
      const ready = rem <= 0.0001;
      const inPerfect = charging && ch.t >= params.perfectStart && ch.t <= params.perfectEnd;
      let frac = ready ? 1 : clamp(1 - rem / Math.max(0.12, maxReload), 0, 1);
      if (charging) frac = clamp(ch.t / params.full, 0.02, 1);
      el.style.setProperty('--chg', frac.toFixed(3));
      const reloading = !ready && !charging;
      if (el._reloading !== reloading) { el._reloading = reloading; el.classList.toggle('is-reloading', reloading); }
      if (el._charging !== charging) { el._charging = charging; el.classList.toggle('is-charging', charging); }
      if (el._perfect !== inPerfect) { el._perfect = inPerfect; el.classList.toggle('is-perfect', inPerfect); }
      const txt = charging ? (inPerfect ? 'PING!' : 'ชาร์จ') : (ready ? '' : rem.toFixed(1));
      if (el._st !== txt) {
        el._st = txt;
        const stEl = el.querySelector('.m-fire-st');
        if (stEl) stEl.textContent = txt;
      }
    }
    // Boost
    const be = dom.mBoost;
    if (be) {
      const pct = clamp(p.boostEnergy, 0, 100);
      const ready = p.boostEnergy >= 40 && p.boostCd <= 0 && p.boostTimer <= 0;
      const empty = p.boostEnergy < 40 && !p.boosting;
      dom.mBoostFill.style.height = pct.toFixed(1) + '%';
      if (be._empty !== empty) { be._empty = empty; be.classList.toggle('is-empty', empty); }
      if (be._act !== !!p.boosting) { be._act = !!p.boosting; be.classList.toggle('is-active', !!p.boosting); }
      if (be._rdy !== ready) { be._rdy = ready; be.classList.toggle('is-ready', ready); }
      const ptxt = Math.round(pct) + '%';
      if (dom.mBoostPct && dom.mBoostPct.textContent !== ptxt) dom.mBoostPct.textContent = ptxt;
    }
    // Skill
    const sk = dom.mSkill;
    if (sk) {
      const active = p.buff.time > 0;
      const cdFrac = active ? 0 : clamp(p.skillCd / pd.skillCd, 0, 1);
      sk.style.setProperty('--cd', cdFrac.toFixed(3));
      const cooling = !active && p.skillCd > 0;
      const ready = !active && p.skillCd <= 0;
      if (sk._act !== active) { sk._act = active; sk.classList.toggle('is-active', active); }
      if (sk._cool !== cooling) { sk._cool = cooling; sk.classList.toggle('is-cooling', cooling); }
      if (sk._rdy !== ready) { sk._rdy = ready; sk.classList.toggle('is-ready', ready); }
      const glyph = active ? '★' : 'F';
      if (dom.mSkillGlyph && dom.mSkillGlyph.textContent !== glyph) dom.mSkillGlyph.textContent = glyph;
    }
  }

  /* ── Ship key hints: ป้ายติดเรือ บอกปืน/กระสุน/ปุ่ม/ฝั่งซ้ายขวา ── */

  function measureHintSafe() {
    hintSafeDirty = false;
    const W = state.width, H = state.height;
    let top = 10, bottom = H - 10;
    const duel = document.querySelector('.duel-bar');
    if (duel) {
      const r = duel.getBoundingClientRect();
      if (r.height > 0) top = Math.max(top, r.bottom + 12);
    }
    let hudTop = H;
    for (const sel of ['.pilot-panel', '.weapons-panel']) {
      const el = document.querySelector(sel);
      if (!el) continue;
      const r = el.getBoundingClientRect();
      if (r.height > 0 && r.width > 0) hudTop = Math.min(hudTop, r.top);
    }
    if (hudTop < H - 16) bottom = hudTop - 12;
    // ถ้าพื้นที่ระหว่างแถบบนกับ HUD ล่างเตี้ยกว่า 1 การ์ด (เช่น จอแนวนอนเตี้ยมาก) ค่อยผ่อนเป็นขอบจอ
    if (bottom - top < 44) { top = 10; bottom = H - 10; }
    hintSafe = { top, bottom, left: 8, right: W - 8 };
  }

  function updateShipHints() {
    const p = sim && sim.ships[0];
    const active = (phase === 'fight' || phase === 'countdown' || phase === 'roundOver') &&
      p && p.alive && !p.gone && shipMatrices[0] && state.viewProj && state.width > 0;
    if (!active) {
      if (dom.shipHints.classList.contains('is-visible')) dom.shipHints.classList.remove('is-visible');
      return;
    }
    if (hintSafeDirty) measureHintSafe();
    const W = state.width;
    const mat = shipMatrices[0];
    const cw0 = M.point(mat, [0.6, 3.0, 0]);
    const center = projectWorld(cw0[0], cw0[1], cw0[2]);
    if (!center) { dom.shipHints.classList.remove('is-visible'); return; }

    const pending = [];
    for (let k = 0; k < HINT_SPECS.length; k++) {
      const spec = HINT_SPECS[k], ui = hintUI[spec.key];
      const wp = M.point(mat, spec.anchor);
      const a = projectWorld(wp[0], wp[1], wp[2]);
      if (!a) { ui.root.style.display = 'none'; continue; }
      if (ui.root.style.display === 'none') ui.root.style.display = '';
      if (!ui.measured) {
        ui.cw = ui.key.offsetWidth || 26;
        ui.ch = ui.key.offsetHeight || 22;
        ui.measured = true;
      }

      // ทิศทางจากกลางเรือไปยังจุดปืนบนจอ → ไอคอนอยู่ฝั่งเดียวกับปืนจริง ๆ ของเรือ
      let dx = a.x - center.x, dy = a.y - center.y;
      let dl = Math.hypot(dx, dy);
      if (dl < 4) { dx = spec.fallback[0]; dy = spec.fallback[1]; dl = Math.hypot(dx, dy) || 1; }
      dx /= dl; dy /= dl;

      // สถานะปืนของปุ่มนี้ → แสดงบนไอคอน: ปกติ (ยิงได้) / กำลังรีโหลด (แถบวิ่ง + เวลา) / กำลังชาร์จ
      const pd = p.def;
      const rem = p.guns[spec.key] || 0;
      const maxReload = (spec.key === 'bow' ? pd.reloadBow : pd.reloadSide) * pd.reloadMul;
      const chg = p.charge && p.charge[spec.key];
      const charging = phase === 'fight' && !!(chg && chg.active);
      const params = G.CHARGE[spec.key === 'bow' ? 'bow' : 'side'];
      const ready = rem <= 0.0001;
      const reloading = !ready && !charging;
      const inPerfect = charging && chg.t >= params.perfectStart && chg.t <= params.perfectEnd;
      if (reloading) ui.wasReload = true;
      else if (ui.wasReload) { ui.wasReload = false; if (ready) ui.popUntil = state.t + 0.32; }
      let frac = ready ? 1 : clamp(1 - rem / Math.max(0.12, maxReload), 0, 1);
      if (charging) frac = clamp(chg.t / params.full, 0.02, 1);
      const keyDown = phase === 'fight' && (
        (spec.key === 'port' && keys.q) ||
        (spec.key === 'star' && keys.e) ||
        (spec.key === 'bow' && keys.space)
      );
      const firing = keyDown && !reloading && !charging;
      const cls = 'ship-hint ship-hint--' + spec.key +
        (reloading ? ' is-reload' : '') +
        (charging ? ' is-charge' : '') +
        (inPerfect ? ' is-perfect' : '') +
        (firing ? ' is-fire' : '') +
        (state.t < ui.popUntil ? ' is-pop' : '') +
        (state.t < ui.denyUntil ? ' is-deny' : '');
      if (cls !== ui.lastCls) { ui.lastCls = cls; ui.root.className = cls; }
      const relQ = Math.round(frac * 100) / 100;
      if (relQ !== ui.lastRel && ui.key) { ui.lastRel = relQ; ui.key.style.setProperty('--rel', relQ.toFixed(2)); }
      const cdTxt = reloading ? rem.toFixed(1) + 's' : '';
      if (ui.cd && cdTxt !== ui.lastCd) { ui.lastCd = cdTxt; ui.cd.textContent = cdTxt; }

      const cw = ui.cw, ch = ui.ch;
      const off = clamp(W * 0.022, 15, 30);
      const ext = Math.abs(dx) * cw * 0.5 + Math.abs(dy) * ch * 0.5;
      let cx = a.x + dx * (off + ext), cy = a.y + dy * (off + ext);
      cx = clamp(cx, hintSafe.left + cw / 2, Math.max(hintSafe.left + cw / 2, hintSafe.right - cw / 2));
      cy = clamp(cy, hintSafe.top + ch / 2, Math.max(hintSafe.top + ch / 2, hintSafe.bottom - ch / 2));
      pending.push({ ui, a, cw, ch, cx, cy });
    }

    // กันไอคอนซ้อนกัน (ตอนเรือชิดขอบจอ): ขยับแนวตั้งหาช่องว่าง
    const placed = [];
    for (let k = 0; k < pending.length; k++) {
      const it = pending[k];
      const gap = 4;
      const minY = hintSafe.top + it.ch / 2, maxY = Math.max(minY, hintSafe.bottom - it.ch / 2);
      const hits = (x, y) => placed.some((o) => Math.abs(x - o.x) < (it.cw + o.w) / 2 + gap && Math.abs(y - o.y) < (it.ch + o.h) / 2 + gap);
      let cx = it.cx, cy = it.cy;
      if (hits(cx, cy)) {
        const step = it.ch + gap + 2;
        const cands = [step, -step, step * 2, -step * 2, step * 3, -step * 3];
        for (let ci = 0; ci < cands.length; ci++) {
          const ny = clamp(it.cy + cands[ci], minY, maxY);
          if (!hits(cx, ny)) { cy = ny; break; }
        }
      }
      placed.push({ x: cx, y: cy, w: it.cw, h: it.ch });

      const ui = it.ui, a = it.a, cw = it.cw, ch = it.ch;
      const vx = cx - a.x, vy = cy - a.y;
      const dist = Math.hypot(vx, vy) || 1;
      const ang = Math.atan2(vy, vx);
      const stemLen = Math.max(0, dist - Math.min(cw, ch) * 0.42);
      ui.pin.style.transform = 'translate3d(' + a.x.toFixed(1) + 'px,' + a.y.toFixed(1) + 'px,0)';
      ui.stem.style.width = stemLen.toFixed(1) + 'px';
      ui.stem.style.transform = 'translate3d(' + a.x.toFixed(1) + 'px,' + a.y.toFixed(1) + 'px,0) rotate(' + ang.toFixed(3) + 'rad)';
      ui.key.style.transform = 'translate3d(' + (cx - cw / 2).toFixed(1) + 'px,' + (cy - ch / 2).toFixed(1) + 'px,0)';
    }
    dom.shipHints.classList.add('is-visible');
  }

  /* ── Atmosphere: day/night cycle, weather & haunted spectral lock ── */

  const skyUiCache = { key: '', hint: '', toastUntil: 0 };
  let boltShownRef = null;

  function showSkyToast(icon, title, sub, kind) {
    if (!dom.skyToast) return;
    dom.skyToast.className = 'sky-toast' + (kind ? ' sky-toast--' + kind : '');
    dom.skyToast.innerHTML = '<span class="st-ico">' + icon + '</span><span class="st-copy"><b>' + title + '</b><small>' + sub + '</small></span>';
    void dom.skyToast.offsetWidth;
    dom.skyToast.classList.add('is-visible');
    skyUiCache.toastUntil = state.t + 2.8;
  }

  function buildBoltSvg(bolt) {
    if (!dom.lightningPath) return;
    let s = (bolt.seed || 1) >>> 0;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    let x = 60, y = 0, d = 'M' + x + ' ' + y;
    const segs = 8;
    for (let i = 1; i <= segs; i++) {
      const ny = (i / segs) * 232;
      x = 60 + (rnd() - 0.5) * 56 * (1 - i * 0.04);
      d += ' L' + x.toFixed(1) + ' ' + ny.toFixed(1);
      if (i === 3 || i === 5) {
        const bx = x + (rnd() < 0.5 ? -1 : 1) * (26 + rnd() * 26);
        const by = ny + 26 + rnd() * 24;
        d += ' M' + x.toFixed(1) + ' ' + ny.toFixed(1) + ' L' + ((x + bx) * 0.5).toFixed(1) + ' ' + (ny + 14).toFixed(1) + ' L' + bx.toFixed(1) + ' ' + by.toFixed(1) + ' M' + x.toFixed(1) + ' ' + ny.toFixed(1);
      }
    }
    dom.lightningPath.setAttribute('d', d);
  }

  function syncSkyDock(info, env) {
    if (!dom.skyDock) return;
    const key = info.phaseId + '|' + info.weatherId + '|' + info.clock;
    if (skyUiCache.key !== key) {
      skyUiCache.key = key;
      if (dom.skyIcon) dom.skyIcon.textContent = info.phaseIcon;
      if (dom.skyPhase) dom.skyPhase.textContent = info.phaseName;
      if (dom.skyClock) dom.skyClock.textContent = info.clock + (info.locked ? ' · ล็อก' : '');
      if (dom.skyWIcon) dom.skyWIcon.textContent = info.weatherIcon;
      if (dom.skyWeather) dom.skyWeather.textContent = info.weatherName;
      if (dom.skyWSub) dom.skyWSub.textContent = info.weatherEn;
      app.dataset.skyPhase = info.phaseId;
      app.dataset.weather = info.weatherId;
      app.classList.toggle('is-haunted', !!info.locked);
      dom.skyDock.classList.toggle('is-haunted', !!info.locked);
      dom.skyTimeBtn.title = info.locked ? ghostShipLabel() + ' ตรึงเวลาไว้ที่ราตรีผีสิง (T)' : 'เปลี่ยนช่วงเวลา (T)';
      dom.skyWeatherBtn.title = info.locked ? ghostShipLabel() + ' ตรึงพายุผีสิงไว้ (R)' : 'เปลี่ยนสภาพอากาศ (R)';
      if (dom.skyTimeMini) {
        dom.skyTimeMini.textContent = info.phaseIcon;
        dom.skyTimeMini.title = info.phaseName + ' · ' + info.phaseEn + ' (T)';
        dom.skyTimeMini.classList.toggle('is-haunted', !!info.locked);
      }
      if (dom.skyWeatherMini) {
        dom.skyWeatherMini.textContent = info.weatherIcon;
        dom.skyWeatherMini.title = info.weatherName + ' · ' + info.weatherEn + ' (R)';
        dom.skyWeatherMini.classList.toggle('is-haunted', !!info.locked);
      }
    }
    dom.skyDock.classList.toggle('is-transitioning', !!info.transitioning);
    const hint = info.locked ? '👻 ' + ghostShipLabel() + ' ตรึงท้องฟ้าเป็นราตรีผีสิง' : 'T เปลี่ยนเวลา · R เปลี่ยนอากาศ';
    if (skyUiCache.hint !== hint && dom.skyHint) { skyUiCache.hint = hint; dom.skyHint.textContent = hint; }
    if (dom.weatherRain) dom.weatherRain.style.opacity = (clamp(env.rain * 0.44, 0, 0.6)).toFixed(3);
    if (dom.weatherFog) dom.weatherFog.style.opacity = (clamp(env.fogHaze * 0.38 + (env.spectral ? 0.02 : 0), 0, 0.62)).toFixed(3);
    const flash = clamp(atmo.flash * 0.72, 0, 1);
    if (dom.fxLightning) {
      dom.fxLightning.style.opacity = flash.toFixed(3);
      dom.fxLightning.classList.toggle('is-green', !!env.spectral);
    }
    if (dom.lightningBolt) {
      const bolt = atmo.bolt;
      if (bolt) {
        if (boltShownRef !== bolt) {
          boltShownRef = bolt;
          buildBoltSvg(bolt);
          dom.lightningBolt.classList.add('is-on');
          dom.lightningBolt.classList.toggle('is-green', bolt.color === 'green');
          dom.lightningBolt.style.left = bolt.x.toFixed(1) + '%';
          dom.lightningBolt.style.top = Math.max(-8, bolt.y - 32).toFixed(1) + '%';
          dom.lightningBolt.style.transform = 'scaleX(' + (bolt.flip * bolt.scale).toFixed(2) + ') scaleY(' + bolt.scale.toFixed(2) + ')';
        }
        dom.lightningBolt.style.opacity = clamp(atmo.flash * 1.8, 0, 1).toFixed(3);
      } else if (boltShownRef) {
        boltShownRef = null;
        dom.lightningBolt.classList.remove('is-on');
        dom.lightningBolt.style.opacity = '0';
      }
    }
    if (skyUiCache.toastUntil && state.t > skyUiCache.toastUntil && dom.skyToast) {
      skyUiCache.toastUntil = 0;
      dom.skyToast.classList.remove('is-visible');
    }
  }

  function ghostShipInArena() {
    return (sim && sim.ships && sim.ships.find((s) => s.classId === 'dutchman' || s.classId === 'dutchie')) || null;
  }
  function ghostShipLabel() {
    const g = ghostShipInArena();
    return g && g.classId === 'dutchie' ? 'Flying Dutchman SpongeBob' : 'Flying Dutchman';
  }

  function updateAtmosphere(dt) {
    const forced = !!ghostShipInArena();
    ENV = atmo.update(dt, forced);
    WIND[0] = ENV.windX; WIND[2] = ENV.windZ;
    syncSkyDock(atmo.info, ENV);
  }

  function skyCycleTime() {
    AM.Audio.unlock();
    const lab = atmo.cycleTime();
    AM.Audio.play.ui();
    if (atmo.info.locked) showSkyToast('🌕', 'ราตรีผีสิงถูกตรึงไว้', ghostShipLabel() + ' ครอบงำท้องฟ้า — เวลาจะเปลี่ยนหลังเรือผีออกไป', 'ghost');
    return lab;
  }

  function skyCycleWeather() {
    AM.Audio.unlock();
    const w = atmo.cycleWeather();
    AM.Audio.play.ui();
    if (!w) {
      showSkyToast('👻', 'พายุผีสิงถูกตรึงไว้', 'ถอด ' + ghostShipLabel() + ' ออกจากสนามก่อน จึงจะเปลี่ยนอากาศได้', 'ghost');
      return null;
    }
    return w;
  }

  function initAtmosphereUI() {
    if (dom.skyTimeBtn) dom.skyTimeBtn.addEventListener('click', () => skyCycleTime());
    if (dom.skyWeatherBtn) dom.skyWeatherBtn.addEventListener('click', () => skyCycleWeather());
    if (dom.skyTimeMini) dom.skyTimeMini.addEventListener('click', () => skyCycleTime());
    if (dom.skyWeatherMini) dom.skyWeatherMini.addEventListener('click', () => skyCycleWeather());
    atmo.onChange((info) => {
      if (info.phaseId === 'haunted') {
        showSkyToast('👻', ghostShipLabel() + ' ปรากฏ!', 'ท้องฟ้าเปลี่ยนเป็นราตรีผีสิง · พายุผีสิงพัดปกคลุมสนาม', 'ghost');
      } else if (info.weatherId === 'spectral') {
        showSkyToast(info.phaseIcon, info.phaseName + ' · ' + info.weatherName, info.phaseEn + ' · ' + info.weatherEn, 'ghost');
      } else {
        showSkyToast(info.weatherIcon, info.weatherName + ' · ' + info.phaseName, info.weatherEn + ' · ' + info.phaseEn, info.weatherId);
      }
    });
  }

  /* ── GL render helpers ──────────────────────────────────── */

  function setU1(prog, name, v) { gl.uniform1f(prog.locU(name), v); }
  function setU2(prog, name, a, b) { gl.uniform2f(prog.locU(name), a, b); }
  function setU3(prog, name, v) { gl.uniform3f(prog.locU(name), v[0], v[1], v[2]); }
  function setUMat(prog, name, m) { gl.uniformMatrix4fv(prog.locU(name), false, m); }
  function attrib(loc, size, stride, offset) {
    if (loc < 0) return;
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
  }

  function lightingState() {
    const eyeDir = V.norm(V.sub(state.eye, [cam.tx, cam.ty, cam.tz]));
    const fillDir = V.norm(V.add(V.add(V.scale(eyeDir, 1.0), [0, 0.55, 0]), V.scale(state.right, -0.24)));
    const nightBoost = clamp(ENV.starAmt, 0, 1) * 0.28 + (ENV.spectral ? 0.38 : 0);
    return {
      camPos: state.eye,
      fogStart: state.camDist + 8.0 - (ENV.fogHaze || 0) * 4.0,
      fogDensity: ENV.fogDensity,
      fillDir,
      emissive: 2.15 + nightBoost
    };
  }

  function setLitUniforms(prog, S, withEmissive) {
    setUMat(prog, 'uViewProj', state.viewProj);
    setU3(prog, 'uCamPos', S.camPos);
    setU3(prog, 'uSunDir', ENV.sunDir);
    setU3(prog, 'uKeyDir', ENV.keyDir);
    setU3(prog, 'uKeyColor', ENV.keyColor);
    setU3(prog, 'uSunColor', ENV.sunColor);
    setU3(prog, 'uFillDir', S.fillDir);
    setU3(prog, 'uFillColor', ENV.fillColor);
    setU3(prog, 'uAmbSky', ENV.ambSky);
    setU3(prog, 'uAmbGround', ENV.ambGround);
    setU3(prog, 'uFogWarm', ENV.fogWarm);
    setU3(prog, 'uFogCool', ENV.fogCool);
    setU3(prog, 'uTint', [1, 1, 1]);
    setU1(prog, 'uFogStart', S.fogStart);
    setU1(prog, 'uFogDensity', S.fogDensity);
    setU1(prog, 'uExposure', ENV.exposure);
    if (withEmissive) setU1(prog, 'uEmissive', S.emissive || 2.15);
  }

  function drawMesh(mesh, model) {
    setUMat(P.mesh, 'uModel', model);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    const a = P.mesh.meshAttribs;
    attrib(a.aPos, 3, 40, 0);
    attrib(a.aNormal, 3, 40, 12);
    attrib(a.aColor, 3, 40, 24);
    attrib(a.aGlow, 1, 40, 36);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  function drawSail(s, model) {
    setUMat(P.sail, 'uModel', model);
    setU1(P.sail, 'uFurl', s.furl);
    setU1(P.sail, 'uPhase', s.phase);
    setU1(P.sail, 'uBulge', s.bulge);
    gl.bindBuffer(gl.ARRAY_BUFFER, s.mesh.buffer);
    const a = P.sail.attribs;
    attrib(a.aOpen, 3, 64, 0);
    attrib(a.aFurl, 3, 64, 12);
    attrib(a.aNormal, 3, 64, 24);
    attrib(a.aColor, 3, 64, 36);
    attrib(a.aSail, 4, 64, 48);
    gl.drawArrays(gl.TRIANGLES, 0, s.mesh.count);
  }

  function renderSky(t) {
    const prog = P.sky;
    const sunDir = ENV.sunDir;
    const sunRight = V.norm(V.cross(sunDir, [0, 1, 0]));
    const sunUp = V.norm(V.cross(sunRight, sunDir));
    gl.useProgram(prog.program);
    setU3(prog, 'uFwd', state.fwd); setU3(prog, 'uRight', state.right); setU3(prog, 'uUp', state.up);
    setU3(prog, 'uSunDir', sunDir); setU3(prog, 'uSunRight', sunRight); setU3(prog, 'uSunUp', sunUp);
    setU1(prog, 'uTanHalf', state.tanHalf); setU1(prog, 'uAspect', state.aspect);
    setU1(prog, 'uTime', t); setU1(prog, 'uExposure', ENV.exposure); setU1(prog, 'uSunRadius', ENV.sunRadius);
    setU3(prog, 'uZenith', ENV.skyZenith); setU3(prog, 'uUpper', ENV.skyUpper); setU3(prog, 'uMid', ENV.skyMid);
    setU3(prog, 'uHorCool', ENV.skyHorCool); setU3(prog, 'uHorWarm', ENV.skyHorWarm);
    setU3(prog, 'uSeaCool', ENV.skySeaCool); setU3(prog, 'uSeaWarm', ENV.skySeaWarm);
    setU3(prog, 'uSunCore', ENV.sunCore); setU3(prog, 'uSunMid', ENV.sunMid); setU3(prog, 'uSunEdge', ENV.sunEdge);
    setU3(prog, 'uCloudLitWarm', ENV.cloudLitWarm); setU3(prog, 'uCloudLitCool', ENV.cloudLitCool); setU3(prog, 'uCloudShade', ENV.cloudShade);
    setU1(prog, 'uStarAmt', ENV.starAmt); setU1(prog, 'uCloudCover', ENV.cloudCover);
    setU1(prog, 'uLightning', ENV.lightningFlash); setU1(prog, 'uSpectral', ENV.spectral ? 1 : 0);
    setU3(prog, 'uLightningColor', ENV.flashColor);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuf);
    attrib(prog.locA('aPos'), 2, 8, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function renderEnvironment(t, S) {
    // clouds
    gl.useProgram(P.mesh.program);
    setLitUniforms(P.mesh, S, true);
    for (let i = 0; i < world.clouds.length; i++) {
      const c = world.clouds[i];
      let x, z, y;
      if (c.orbit) {
        const ang = c.orbit.a0 + t * c.orbit.speed * 1.25 * ENV.cloudSpeed;
        x = Math.sin(ang) * c.orbit.r; z = Math.cos(ang) * c.orbit.r;
        y = c.base[1] + Math.sin(t * c.bobSpeed + c.bobPhase) * c.bobAmp;
      } else {
        x = c.base[0]; z = c.base[2];
        y = c.base[1] + Math.sin(t * c.bobSpeed + c.bobPhase) * c.bobAmp;
      }
      drawMesh(c.mesh, M.mulAll(M.t(x, y, z), M.ry(c.rotY + t * c.spin), M.s(c.scale)));
    }
    // islands
    for (let i = 0; i < islands.length; i++) drawMesh(islands[i].mesh, islands[i]._model);
    // wrecks
    for (let i = 0; i < world.wrecks.length; i++) {
      const w = world.wrecks[i];
      drawMesh(w.body, w.root);
      for (let k = 0; k < w.moving.length; k++) {
        const m = w.moving[k];
        drawMesh(m.mesh, M.mulAll(w.root, M.t(m.center[0], m.center[1], m.center[2]), M.rz(m.angle0 + t * m.speed)));
      }
    }
    // balloons
    for (let i = 0; i < world.balloons.length; i++) {
      const b = world.balloons[i];
      const y = b.pos[1] + Math.sin(t * 0.27 + b.phase) * b.bob;
      const x = b.pos[0] + Math.sin(t * 0.07 + b.phase) * 1.6;
      drawMesh(b.mesh, M.mulAll(M.t(x, y, b.pos[2]), M.ry(b.rot + Math.sin(t * 0.11 + b.phase) * 0.08), M.s(b.scale)));
    }
    // birds (stay in their nests during storms, heavy rain and spectral nights)
    if (ENV.birdAmt > 0.08) {
      gl.bindBuffer(gl.ARRAY_BUFFER, world.birds.buffer);
      const birdCount = world.birds.update(t);
      if (birdCount > 0) {
        const a = P.mesh.meshAttribs;
        attrib(a.aPos, 3, 40, 0); attrib(a.aNormal, 3, 40, 12); attrib(a.aColor, 3, 40, 24); attrib(a.aGlow, 1, 40, 36);
        setUMat(P.mesh, 'uModel', M.ident());
        gl.drawArrays(gl.TRIANGLES, 0, birdCount);
      }
    }
  }

  function renderShips(t, S) {
    gl.useProgram(P.mesh.program);
    for (let i = 0; i < nships(); i++) {
      const s = sim.ships[i], vis = shipVisuals[i], mat = shipMatrices[i];
      const extras = shipExtrasUI[i];
      if (!vis || !mat) continue;
      const look = shipLooks[i];
      // CURSED TIDE: the cursed galleon glows with a cold ghost-fire aura while its buff is active
      let baseTint = look.hullTint || [1, 1, 1];
      if (s.alive && s.buff.id === 'curse') {
        const pulse = 0.5 + 0.5 * Math.sin(t * 6.4 + i * 1.7);
        baseTint = [
          look.hullTint[0] * 0.82 + 0.02,
          look.hullTint[1] * 0.98 + 0.05 + pulse * 0.05,
          look.hullTint[2] * 1.06 + 0.12 + pulse * 0.07
        ];
      }
      // Flying Dutchman / SpongeBob Dutchman: ever-present spectral aura (stronger while the tide skill is active)
      if (s.alive && (s.classId === 'dutchman' || s.classId === 'dutchie')) {
        const gp = 0.5 + 0.5 * Math.sin(t * 2.6 + i * 1.3);
        const gm = s.buff.id === 'maelstrom' ? 1 : 0.4;
        if (s.classId === 'dutchie') {
          baseTint = [
            look.hullTint[0] * (1.0 + 0.05 * gp * gm) + 0.01 * gm,
            look.hullTint[1] * (1.0 + 0.09 * gp * gm) + 0.03 * gm,
            look.hullTint[2] * (1 - 0.04 * gp * gm)
          ];
        } else {
          baseTint = [
            look.hullTint[0] * (1 - 0.05 * gp * gm),
            look.hullTint[1] * (1.0 + 0.08 * gp * gm) + 0.02 * gm,
            look.hullTint[2] * (1.0 + 0.05 * gp * gm) + 0.03 * gm
          ];
        }
      }
      // จังหวะ PERFECT: ตัวเรือสว่างวาบกระพริบเป็นจังหวะ (uTint > 1)
      const blink = i === 0 ? perfectWindowPulse(t) : 0;
      const hullTint = blink > 0.01
        ? [baseTint[0] + blink * 1.05, baseTint[1] + blink * 0.88, baseTint[2] + blink * 0.5]
        : baseTint;
      setLitUniforms(P.mesh, S, true);
      setU3(P.mesh, 'uTint', hullTint);
      drawMesh(vis.hull, mat);
      setU3(P.mesh, 'uTint', [1, 1, 1]);
      // flags (buffer updated in AM.updateShipAnim)
      const flagCount = vis.flags._lastCount || 0;
      if (flagCount > 0) drawMesh({ buffer: vis.flags.buffer, count: flagCount }, mat);
      // propellers
      for (let k = 0; k < vis.propellers.length; k++) {
        const p = vis.propellers[k];
        drawMesh(vis.propMesh, M.mulAll(mat, M.t(p.hub[0], p.hub[1], p.hub[2]), M.rx(p.angle)));
      }
      // class / corsair extras
      if (extras) {
        const exBase = (!mp.active && s.side === 'enemy') ? [0.95, 0.9, 0.95] : baseTint;
        const exTint = blink > 0.01
          ? [exBase[0] + blink * 1.0, exBase[1] + blink * 0.84, exBase[2] + blink * 0.48]
          : exBase;
        setU3(P.mesh, 'uTint', exTint);
        drawMesh(extras, mat);
        setU3(P.mesh, 'uTint', [1, 1, 1]);
      }
    }
    // sails
    gl.useProgram(P.sail.program);
    setLitUniforms(P.sail, S, false);
    setU1(P.sail, 'uTime', t);
    for (let i = 0; i < nships(); i++) {
      const vis = shipVisuals[i], mat = shipMatrices[i];
      if (!vis || !mat) continue;
      for (let k = 0; k < vis.sails.length; k++) drawSail(vis.sails[k], mat);
    }
  }

  function renderFxMeshes() {
    // projectiles + debris into a dynamic mesh (colored, some emissive)
    const mb = new AM.MeshBuilder();
    for (let i = 0; i < sim.projectiles.length; i++) {
      const p = sim.projectiles[i];
      const vis = AMMO_VIS[p.ammoIndex || 0];
      const pch = p.charge || 0;
      // กระสุนชาร์จใหญ่ขึ้น และกระสุน PERFECT ใหญ่ขึ้นชัดเจน
      const r = (p.kind === 'bow' ? 0.2 : 0.27) * (1 + 0.08 * Math.sin(state.t * 30 + i)) * (1 + pch * 0.24 + (p.perfect ? 0.55 : 0));
      AM.addBlob(mb, p.x, p.y + 0.32, p.z, r, r, r, 0, 3 + i, 0, () => (p.perfect ? mixC(vis.color, [1, 0.97, 0.9], 0.35) : vis.color), p.perfect ? vis.glow + 1.1 : vis.glow + pch * 0.35);
    }
    // ไฟประภาคารรอบขอบแผนที่
    for (let i = 0; i < beaconRing.length; i++) {
      const b = beaconRing[i];
      const by = FLIGHT_Y - 2.15 + Math.sin(state.t * 1.15 + b.phase) * 0.2;
      AM.addBox(mb, b.x, by, b.z, 0.32, 2.0, 0.32, BEACON_BODY, { ry: b.ry, colors: { top: BEACON_GLOW, bottom: C('#3a2530') }, glow: 0.06 });
      AM.addBlob(mb, b.x, by + 1.3, b.z, 0.36, 0.42, 0.36, 0, 70 + i, 0.05, () => BEACON_GLOW, 1.25);
    }
    for (let i = 0; i < debris.length; i++) {
      const d = debris[i];
      const tt = d.age / d.life;
      const s = 1 - smoothstep(0.82, 1, tt) * 0.75;
      AM.addBox(mb, d.x, d.y, d.z, d.sx * s, d.sy * s, d.sz * s, d.color, { rx: d.rx, ry: d.ry, rz: d.rz, glow: d.glow });
    }
    if (mb.count === 0) return;
    gl.useProgram(P.mesh.program);
    const S = lightingState();
    setLitUniforms(P.mesh, S, true);
    setUMat(P.mesh, 'uModel', M.ident());
    gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mb.data), gl.DYNAMIC_DRAW);
    const a = P.mesh.meshAttribs;
    attrib(a.aPos, 3, 40, 0); attrib(a.aNormal, 3, 40, 12); attrib(a.aColor, 3, 40, 24); attrib(a.aGlow, 1, 40, 36);
    gl.drawArrays(gl.TRIANGLES, 0, mb.count);
  }

  function drawCloudLayer(t, model, opacity, layer, tintWarm, tintCool) {
    const prog = P.cloud;
    const speed = 0.75 + ENV.cloudSpeed * 0.35;
    setUMat(prog, 'uModel', model);
    setU1(prog, 'uTime', t * speed); setU1(prog, 'uExposure', ENV.exposure); setU1(prog, 'uOpacity', opacity);
    setU1(prog, 'uLayer', layer); setU1(prog, 'uFogDensity', ENV.fogDensity);
    setU1(prog, 'uLightning', ENV.lightningFlash);
    setU3(prog, 'uLightningColor', ENV.flashColor);
    setU3(prog, 'uCamPos', state.eye); setU3(prog, 'uSunDir', ENV.sunDir);
    setU3(prog, 'uFogWarm', ENV.fogWarm); setU3(prog, 'uFogCool', ENV.fogCool);
    setU3(prog, 'uTintWarm', tintWarm); setU3(prog, 'uTintCool', tintCool);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.cloud);
    gl.uniform1i(prog.locU('uTex'), 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, planeBuf);
    attrib(prog.locA('aPos'), 3, 12, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function renderCloudLayers(t) {
    gl.useProgram(P.cloud.program);
    setUMat(P.cloud, 'uViewProj', state.viewProj);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    drawCloudLayer(t, M.mulAll(M.t(0, -8.05, 0), M.s(440, 1, 440)), ENV.cloudOpacity1, 1.0, ENV.seaWarm1, ENV.seaCool1);
    drawCloudLayer(t, M.mulAll(M.t(0, -6.5, 0), M.s(350, 1, 350)), ENV.cloudOpacity2, 1.9, ENV.seaWarm2, ENV.seaCool2);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  function renderWaterfalls(t, S) {
    const prog = P.ribbon;
    gl.useProgram(prog.program);
    setUMat(prog, 'uViewProj', state.viewProj);
    setU3(prog, 'uCamPos', state.eye); setU3(prog, 'uSunDir', ENV.sunDir);
    setU3(prog, 'uFogWarm', ENV.fogWarm); setU3(prog, 'uFogCool', ENV.fogCool);
    setU3(prog, 'uColA', ENV.waterA); setU3(prog, 'uColB', ENV.waterB);
    setU1(prog, 'uTime', t); setU1(prog, 'uExposure', ENV.exposure);
    setU1(prog, 'uFogDensity', ENV.fogDensity); setU1(prog, 'uFogStart', S.fogStart);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    const la = prog.locA('aPos'), lu = prog.locA('aUv');
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      if (!isl.waterfall) continue;
      setUMat(prog, 'uModel', isl._model);
      gl.bindBuffer(gl.ARRAY_BUFFER, isl.waterfall);
      attrib(la, 3, 20, 0); attrib(lu, 2, 20, 12);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, isl.waterfallCount);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  function pushSpriteQuad(arr, slot, x, y, z, size, rot, col, alpha, cell) {
    const o = slot * 72;
    const cr = Math.cos(rot), sr = Math.sin(rot);
    const cx = [-0.5, 0.5, 0.5, -0.5, 0.5, -0.5];
    const cy = [-0.5, -0.5, 0.5, -0.5, 0.5, 0.5];
    for (let k = 0; k < 6; k++) {
      const i = o + k * 12;
      const rx = cx[k] * cr - cy[k] * sr;
      const ry = cx[k] * sr + cy[k] * cr;
      arr[i] = x; arr[i + 1] = y; arr[i + 2] = z;
      arr[i + 3] = rx; arr[i + 4] = ry;
      arr[i + 5] = size; arr[i + 6] = 0;
      arr[i + 7] = col[0]; arr[i + 8] = col[1]; arr[i + 9] = col[2];
      arr[i + 10] = alpha; arr[i + 11] = cell;
    }
  }

  function renderSprites(t, S) {
    const eye = state.eye;
    spriteItems.length = 0;
    // soft wisps — tinted by the living sky (warm by day, cool silver at night, emerald in spectral weather)
    const wispMix = clamp(ENV.wispAmount, 0, 1);
    const wispAlpha = ENV.wispAlpha;
    for (let i = 0; i < world.wisps.length; i++) {
      const w = world.wisps[i], ph = w.phase;
      const pulse = 1 + w.pulse * Math.sin(t * w.speed * 1.4 + ph * 2.0);
      const x = w.pos[0] + Math.sin(t * w.speed * 0.32 + ph) * 2.2 + Math.sin(t * 0.05 + ph) * ENV.windX * 1.4;
      const y = w.pos[1] + Math.sin(t * w.speed + ph) * 0.35;
      const z = w.pos[2] + Math.cos(t * w.speed * 0.27 + ph) * 1.4 + Math.cos(t * 0.04 + ph * 1.3) * ENV.windZ * 1.4;
      const dx = x - eye[0], dy = y - eye[1], dz = z - eye[2];
      const col = mixC(w.color, ENV.wispTint, wispMix);
      spriteItems.push({ d2: dx * dx + dy * dy + dz * dz, x, y, z, size: w.size * pulse, rot: w.rot + t * w.spin, color: col, alpha: clamp(w.alpha * wispAlpha * (0.9 + 0.1 * Math.sin(t * 0.23 + ph)), 0, 1), cell: w.cell });
    }
    // weather fog banks & ghost mist rolling between camera and the ships (dense fog / spectral storm)
    const fogBank = clamp((ENV.fogHaze || 0) * 0.56 + (ENV.spectral ? 0.02 : 0), 0, 0.72);
    if (fogBank > 0.03) {
      const fx = cam.tx, fy = cam.ty, fz = cam.tz;
      const fogCol = ENV.spectral ? mixC(ENV.fogCool, C('#55cfa2'), 0.28) : mixC(ENV.fogCool, ENV.fogWarm, 0.5);
      const nBanks = ENV.spectral ? 11 : 14;
      for (let k = 0; k < nBanks; k++) {
        const a = k * 2.399 + t * (0.018 + (k % 3) * 0.006) * (k % 2 ? 1 : -1);
        const rad = 8 + (k % 5) * 5.5;
        const x = fx + Math.cos(a) * rad + Math.sin(t * 0.11 + k) * 2.5;
        const z = fz + Math.sin(a) * rad * 0.85 + Math.cos(t * 0.09 + k * 1.7) * 2.5;
        const y = fy - 2.6 + (k % 4) * 1.5 + Math.sin(t * 0.21 + k * 2.1) * 0.45;
        const dx = x - eye[0], dy = y - eye[1], dz = z - eye[2];
        spriteItems.push({
          d2: dx * dx + dy * dy + dz * dz + 40, x, y, z,
          size: (ENV.spectral ? 11 : 13) + (k % 4) * 4.0, rot: k * 0.7 + Math.sin(t * 0.13 + k) * 0.3,
          color: fogCol, alpha: clamp(fogBank * (0.22 + 0.08 * Math.sin(t * 0.27 + k * 1.3)), 0, 0.5), cell: k % 2 ? 2 : 3
        });
      }
    }
    // waterfall mist
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      if (!isl.wfMist || !isl.wfMist.length) continue;
      for (let k = 0; k < isl.wfMist.length; k++) {
        const m = isl.wfMist[k];
        const p = M.point(isl._model, m.local);
        const dx = p[0] - eye[0], dy = p[1] - eye[1], dz = p[2] - eye[2];
        const mcol = mixC(C('#e9e2f6'), ENV.wispTint, wispMix * 0.5);
        spriteItems.push({ d2: dx * dx + dy * dy + dz * dz, x: p[0], y: p[1], z: p[2], size: m.size * (1 + 0.15 * Math.sin(t * 0.9 + m.phase)), rot: 0.2 + Math.sin(t * 0.2 + m.phase) * 0.25, color: mcol, alpha: m.alpha * (0.85 + 0.15 * Math.sin(t * 0.8 + m.phase)), cell: k % 2 ? 2 : 3 });
      }
    }
    // smoke & fire puffs
    for (let i = 0; i < smoke.length; i++) {
      const p = smoke[i];
      const tt = p.age / p.life;
      const size = p.s0 + (p.s1 - p.s0) * Math.pow(tt, 0.62);
      const fadeIn = Math.min(1, tt / Math.max(p.fadeIn, 0.001));
      const alpha = p.alpha * fadeIn * Math.pow(Math.max(0, 1 - tt), p.fadePow);
      if (alpha < 0.006) continue;
      const col = mixC(p.color0, p.color1, smoothstep(0.08, 1.0, tt));
      const dx = p.x - eye[0], dy = p.y - eye[1], dz = p.z - eye[2];
      spriteItems.push({ d2: dx * dx + dy * dy + dz * dz, x: p.x, y: p.y, z: p.z, size, rot: p.rot, color: col, alpha, cell: p.cell });
    }
    spriteItems.sort((a, b) => b.d2 - a.d2);
    const count = Math.min(spriteItems.length, spriteCap);
    for (let i = 0; i < count; i++) {
      const s = spriteItems[i];
      pushSpriteQuad(spriteBufData, i, s.x, s.y, s.z, s.size, s.rot, s.color, s.alpha, s.cell);
    }
    gl.useProgram(P.sprite.program);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    setUMat(P.sprite, 'uViewProj', state.viewProj);
    setU3(P.sprite, 'uCamRight', state.right); setU3(P.sprite, 'uCamUp', state.up);
    setU2(P.sprite, 'uGrid', 2, 2); setU1(P.sprite, 'uPad', 0.035);
    setU3(P.sprite, 'uCamPos', eye); setU3(P.sprite, 'uSunDir', ENV.sunDir);
    setU3(P.sprite, 'uFogWarm', ENV.fogWarm); setU3(P.sprite, 'uFogCool', ENV.fogCool);
    setU1(P.sprite, 'uFogDensity', ENV.fogDensity); setU1(P.sprite, 'uExposure', ENV.exposure); setU1(P.sprite, 'uFogStart', S.fogStart);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.puff);
    gl.uniform1i(P.sprite.locU('uTex'), 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
    if (count > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, spriteBufData.subarray(0, count * 72));
    const sa = P.sprite.attribs;
    attrib(sa.aCenter, 3, 48, 0); attrib(sa.aCorner, 2, 48, 12); attrib(sa.aSize, 1, 48, 20);
    attrib(sa.aRot, 1, 48, 24); attrib(sa.aColor, 3, 48, 28); attrib(sa.aAlpha, 1, 48, 40); attrib(sa.aCell, 1, 48, 44);
    if (count > 0) gl.drawArrays(gl.TRIANGLES, 0, count * 6);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  function renderGlows(t) {
    const eye = state.eye;
    glowItems.length = 0;
    const add = (x, y, z, size, color, alpha) => {
      const dx = x - eye[0], dy = y - eye[1], dz = z - eye[2];
      glowItems.push({ x, y, z, size, color, alpha, d2: dx * dx + dy * dy + dz * dz });
    };
    const flick = (phase) => 1 + 0.1 * (Math.sin(t * 7.1 + phase) * 0.7 + Math.sin(t * 13.3 + phase * 2.1) * 0.3);
    // ship lights
    for (let i = 0; i < nships(); i++) {
      const vis = shipVisuals[i], mat = shipMatrices[i];
      const s = sim.ships[i];
      if (!vis || !mat || !s.alive) continue;
      const glowCol = C(shipLooks[i].glow || '#ffb162');
      for (let k = 0; k < vis.glows.length; k++) {
        const g = vis.glows[k];
        const p = M.point(mat, g.local);
        add(p[0], p[1], p[2], g.size * 0.82, mixC(g.color, glowCol, g.custom ? 0 : 0.5), g.alpha * 0.85 * flick(k + i * 3));
      }
      // Flying Dutchman / SpongeBob Dutchman: large spectral aura + drifting souls that orbit the hull (always on, stronger during its skill)
      if (s.classId === 'dutchman' || s.classId === 'dutchie') {
        const toon = s.classId === 'dutchie';
        const ap = 0.5 + 0.5 * Math.sin(t * 2.3 + i * 1.4);
        const buffed = s.buff.id === 'maelstrom';
        const auraCol = toon ? scaleC(C('#b7ff3a'), 1.05) : scaleC(C('#46e5a4'), 1.05);
        const cA = M.point(mat, toon ? [0.5, 4.4, 0] : [0.3, 4.9, 0]);
        add(cA[0], cA[1], cA[2], (toon ? 14.2 : 16.5) + ap * 2.4 + (buffed ? 3.5 : 0), auraCol, 0.11 + ap * 0.045 + (buffed ? 0.08 : 0));
        const cB = M.point(mat, toon ? [-4.4, 2.8, 0] : [-4.6, 3.2, 0]);
        add(cB[0], cB[1], cB[2], (toon ? 9.0 : 10.5) + ap * 1.6, toon ? scaleC(C('#d6ff68'), 1.05) : scaleC(C('#57f0b5'), 1.05), 0.11 + (buffed ? 0.07 : 0));
        const cC = M.point(mat, toon ? [5.4, 2.0, 0] : [5.8, 1.8, 0]);
        add(cC[0], cC[1], cC[2], (toon ? 7.4 : 8.0) + ap * 1.2, toon ? scaleC(C('#9dff3a'), 1.0) : scaleC(C('#3fd39b'), 1.0), 0.1 + (buffed ? 0.06 : 0));
        for (let k = 0; k < 7; k++) {
          const ang = t * (0.42 + (k % 3) * 0.09) * (k % 2 ? 1 : -1) + k * 1.87;
          const lx = (toon ? 0.5 : 0) + Math.sin(ang) * (toon ? 5.2 + (k % 3) * 1.1 : 6.4 + (k % 3) * 1.5);
          const lz = Math.cos(ang) * (toon ? 2.1 + (k % 2) * 0.8 : 2.3 + (k % 2) * 0.9);
          const ly = 1.0 + ((k * 1.63 + t * (0.34 + (k % 3) * 0.08)) % (toon ? 4.6 : 5.4));
          const p = M.point(mat, [lx, ly, lz]);
          const tw = 0.55 + 0.45 * Math.sin(t * 3.1 + k * 2.1);
          add(p[0], p[1], p[2], 1.15 + 0.45 * tw + (buffed ? 0.45 : 0), scaleC(toon ? C('#c6ff48') : C('#8dffc8'), 1.12), (0.28 + 0.28 * tw) * (buffed ? 1.3 : 1));
        }
      }
    }
    // islands
    for (let i = 0; i < islands.length; i++) {
      const isl = islands[i];
      if (!isl.glows || !isl.glows.length) continue;
      for (let k = 0; k < isl.glows.length; k++) {
        const g = isl.glows[k];
        const p = M.point(isl._model, g.local);
        add(p[0], p[1], p[2], g.size, g.color, g.alpha * flick(k + i * 2));
      }
    }
    // wrecks
    for (let i = 0; i < world.wrecks.length; i++) {
      const w = world.wrecks[i];
      if (!w.glows || !w.glows.length) continue;
      const sc = Math.hypot(w.root[0], w.root[1], w.root[2]) || 1;
      for (let k = 0; k < w.glows.length; k++) {
        const g = w.glows[k];
        const p = M.point(w.root, g.local);
        add(p[0], p[1], p[2], g.size * sc, g.color, g.alpha * flick(k + i));
      }
    }
    // motes — tinted by atmosphere (golden dust by day, cyan/green fireflies at night, ghost embers in spectral weather)
    const moteSize = ENV.moteSize || 0.9;
    const moteAmt = clamp(ENV.moteAlpha * 1.55, 0, 1.2);
    const moteCol = mixC(motes[0] ? motes[0].color : C('#ffcf88'), ENV.moteColor, 0.78);
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const ang = m.ang + t * m.speed * (0.8 + (ENV.cloudSpeed - 1) * 0.25);
      const x = Math.sin(ang) * m.rad + Math.sin(t * 0.21 + m.phase) * 0.9;
      const z = Math.cos(ang) * m.rad * 0.92 + Math.cos(t * 0.17 + m.phase) * 0.8;
      const y = m.y + Math.sin(t * m.bobSpeed + m.bobPhase) * m.bob;
      const tw = 0.55 + 0.45 * Math.sin(t * m.twinkle + m.phase);
      const c = mixC(m.color, moteCol, 0.82);
      add(x, y, z, m.size * moteSize, c, clamp(m.alpha * (0.3 + 0.7 * Math.max(0, tw)) * moteAmt, 0, 0.9));
    }
    // spectral weather / storm: drifting ghost-fire embers around the battlefield
    const emberAmt = ENV.ember || 0;
    if (emberAmt > 0.03) {
      const tc = ENV.spectral ? C('#7dffbc') : C('#ffd49a');
      for (let k = 0; k < 26; k++) {
        const ang = k * 2.399 + t * (0.08 + (k % 4) * 0.025) * (k % 2 ? 1 : -1);
        const rad = 4.5 + (k % 7) * 2.8 + Math.sin(t * 0.4 + k) * 0.8;
        const rise = ((k * 2.37 + t * (0.55 + (k % 3) * 0.22)) % 11);
        const x = cam.tx + Math.cos(ang) * rad;
        const z = cam.tz + Math.sin(ang) * rad * 0.86;
        const y = FLIGHT_Y - 3.6 + rise + Math.sin(t * 1.3 + k * 1.7) * 0.35;
        const tw = 0.45 + 0.55 * Math.sin(t * (2.4 + (k % 5) * 0.3) + k * 1.3);
        add(x, y, z, 0.75 + (k % 4) * 0.22 + Math.max(0, tw) * 0.4, tc, clamp(emberAmt * (0.2 + 0.32 * Math.max(0, tw)), 0, 0.85));
      }
    }
    // sparks & flashes
    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i];
      const tt = p.age / p.life;
      const alpha = Math.pow(Math.max(0, 1 - tt), 1.15);
      if (p.flash) add(p.x, p.y, p.z, p.size * (0.7 + tt * 1.6), p.color, alpha);
      else add(p.x, p.y, p.z, p.size * (1 - 0.45 * tt), p.color, alpha * 0.95);
    }
    // projectile glows + comet tail (หางแสงต่อเนื่องตามความเร็วกระสุน)
    for (let i = 0; i < sim.projectiles.length; i++) {
      const p = sim.projectiles[i], vis = AMMO_VIS[p.ammoIndex || 0];
      const hy0 = p.y + 0.32;
      const pch = p.charge || 0, pf = !!p.perfect;
      const hs = 1 + pch * 0.22 + (pf ? 0.44 : 0);
      add(p.x, hy0, p.z, (vis.size + 0.18) * hs, vis.glowCol, 0.88);
      add(p.x, hy0, p.z, vis.size * 0.85 * hs, scaleC(C('#fff8ec'), 1.2), 0.64);
      if (pf) {
        add(p.x, hy0, p.z, vis.size * 3.1, scaleC(C('#fff0c0'), 1.35), 0.4);
        add(p.x, hy0, p.z, vis.size * 1.55, scaleC(C('#fffbe8'), 1.5), 0.5);
      }
      // กระสุน PERFECT: หางยาวขึ้นชัดเจน + หนายาวกว่าเดิม
      const tailN = pf ? 16 : 9 + Math.round(pch * 3);
      const tailStep = pf ? 0.0105 : 0.008 + pch * 0.0015;
      const tailSize = 1 + pch * 0.16 + (pf ? 0.3 : 0);
      for (let k = 1; k <= tailN; k++) {
        const a = k / (tailN + 0.4);
        const dtB = k * tailStep;
        const tx = p.x - p.vx * dtB;
        const ty = hy0 - p.vy * dtB + 0.5 * p.g * dtB * dtB;
        const tz = p.z - p.vz * dtB;
        add(tx, ty, tz, (vis.size + 0.14) * (1.35 - a * 1.18) * hs * tailSize, pf && a < 0.35 ? scaleC(C('#fff3cf'), 1.35) : vis.glowCol, (pf ? 0.76 : 0.66) * Math.pow(1 - a, 1.3) + 0.03);
      }
    }
    // charge aim preview: dotted arc + impact glint (ลูกศรจะเปลี่ยนเป็นสีทองช่วง PERFECT)
    const aimKeys = ['port', 'star', 'bow'];
    for (let k = 0; k < aimKeys.length; k++) {
      const pv = aimPreviews[aimKeys[k]];
      if (!pv) continue;
      const inW = pv.inWindow;
      const dotCol = inW ? scaleC(C('#fff3c2'), 1.4) : scaleC(C('#ffd88a'), 1.12);
      const pts = pv.pts, pn = pts.length / 3;
      const baseA = inW ? 0.86 : 0.58;
      for (let i = 0; i < pn - 1; i++) {
        const f = i / Math.max(1, pn - 1);
        const sz = (inW ? 0.52 : 0.44) * (0.72 + pv.c * 0.42) * (1 - f * 0.38);
        add(pts[i * 3], pts[i * 3 + 1] + 0.08, pts[i * 3 + 2], sz, dotCol, baseA * (1 - f * 0.55));
      }
      add(pv.x, pv.y + 0.12, pv.z, inW ? 2.3 : 1.35, inW ? scaleC(C('#fff2c0'), 1.4) : scaleC(C('#ffd88a'), 1.15), inW ? 0.9 : 0.55);
    }
    // charge glint on the player's ship during the PERFECT window (แสงปิ๊งที่เรือ)
    {
      const p0 = sim.ships[0], m0 = shipMatrices[0];
      if (p0 && m0 && p0.charge) {
        for (let k = 0; k < aimKeys.length; k++) {
          const key = aimKeys[k], c = p0.charge[key];
          if (!c.active) continue;
          const params = G.CHARGE[key === 'bow' ? 'bow' : 'side'];
          if (c.t >= params.perfectStart && c.t <= params.perfectEnd) {
            const spec = key === 'bow' ? HINT_SPECS[2] : (key === 'port' ? HINT_SPECS[0] : HINT_SPECS[1]);
            const wp = M.point(m0, spec.anchor);
            const pulse = 0.62 + 0.38 * Math.sin(t * 78);
            add(wp[0], wp[1] + 0.35, wp[2], 3.8 + pulse * 1.2, scaleC(C('#fff0b8'), 1.45), 0.85 * pulse);
            add(wp[0], wp[1] + 0.35, wp[2], 6.2, scaleC(C('#ffb860'), 1.25), 0.26);
          }
        }
        // ตัวเรือกระพริบแสงทั้งลำในช่วงจังหวะ PING!
        const blink = perfectWindowPulse(t);
        if (blink > 0.02) {
          const c1 = M.point(m0, [0.3, 3.2, 0]);
          add(c1[0], c1[1], c1[2], 8.2 + blink * 2.6, scaleC(C('#ffe0a0'), 1.35), 0.15 + blink * 0.24);
          add(c1[0], c1[1] + 0.4, c1[2], 4.4 + blink * 1.4, scaleC(C('#fff6da'), 1.45), 0.11 + blink * 0.26);
          const c2 = M.point(m0, [-3.4, 2.2, 0]);
          add(c2[0], c2[1], c2[2], 4.6 + blink * 1.2, scaleC(C('#ffe8b4'), 1.3), 0.1 + blink * 0.2);
          const c3 = M.point(m0, [4.2, 2.6, 0]);
          add(c3[0], c3[1], c3[2], 4.2 + blink * 1.2, scaleC(C('#ffe8b4'), 1.3), 0.1 + blink * 0.2);
        }
      }
    }
    // ไฟประภาคารรอบขอบแผนที่
    for (let i = 0; i < beaconRing.length; i++) {
      const b = beaconRing[i];
      const by = FLIGHT_Y - 2.15 + Math.sin(t * 1.15 + b.phase) * 0.2 + 1.3;
      const tw = 0.72 + 0.28 * Math.sin(t * 2.2 + b.phase);
      add(b.x, by, b.z, 2.5, scaleC(BEACON_GLOW, 1.2), 0.24 * tw + 0.08);
    }
    // burning-status glow & lowHP embers
    for (let i = 0; i < nships(); i++) {
      const s = sim.ships[i], mat = shipMatrices[i];
      if (!mat || !s.alive) continue;
      if (s.status.burn > 0) {
        const p = M.point(mat, [0.4, 3.4, 0]);
        const f = 0.55 + 0.45 * Math.sin(t * 17 + i);
        add(p[0] + Math.sin(t * 9 + i) * 1.2, p[1] + Math.cos(t * 7) * 0.8, p[2] + Math.cos(t * 8 + i) * 1.2, 5.0, scaleC(C('#ff822e'), 1.4), 0.42 + 0.18 * f);
      }
      if (s.status.mark > 0) {
        const p = M.point(mat, [0.4, 3.2, 0]);
        add(p[0], p[1] + Math.sin(t * 5 + i) * 0.3, p[2], 8.2 + Math.sin(t * 7 + i) * 1.1, scaleC(C('#6fe4ff'), 1.25), 0.28 + 0.1 * Math.sin(t * 6 + i));
      }
      if (s.status.slow > 0) {
        const p = M.point(mat, [-2.0, 1.2, 0]);
        add(p[0], p[1], p[2], 5.2 + Math.sin(t * 4 + i) * 0.5, scaleC(C('#9a6ce6'), 1.1), 0.24);
      }
      if (s.buff.id === 'ram' || s.buff.id === 'express' || s.buff.id === 'curse' || s.buff.id === 'maelstrom') {
        const p = M.point(mat, [0.4, 3.2, 0]);
        const col = s.buff.id === 'express' ? C('#ffd67f') : s.buff.id === 'ram' ? C('#ffe3a0') : s.buff.id === 'maelstrom' ? C('#7dffbe') : C('#8ff0e8');
        add(p[0], p[1], p[2], (s.buff.id === 'maelstrom' ? 11.5 : 8.5) + Math.sin(t * 8 + i) * 1.0, scaleC(col, 1.3), s.buff.id === 'maelstrom' ? 0.38 : 0.3);
      }
    }
    glowItems.sort((a, b) => b.d2 - a.d2);
    const gcount = Math.min(glowItems.length, glowCap);
    for (let i = 0; i < gcount; i++) {
      const g = glowItems[i];
      pushSpriteQuad(glowBufData, i, g.x, g.y, g.z, g.size, 0, g.color, clamp(g.alpha, 0, 1), 0);
    }
    gl.useProgram(P.glow.program);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    setUMat(P.glow, 'uViewProj', state.viewProj);
    setU3(P.glow, 'uCamRight', state.right); setU3(P.glow, 'uCamUp', state.up);
    setU2(P.glow, 'uGrid', 1, 1); setU1(P.glow, 'uPad', 0);
    setU1(P.glow, 'uExposure', ENV.exposure);
    setU3(P.glow, 'uCamPos', eye);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, textures.glow);
    gl.uniform1i(P.glow.locU('uTex'), 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf);
    if (gcount > 0) gl.bufferSubData(gl.ARRAY_BUFFER, 0, glowBufData.subarray(0, gcount * 72));
    const ga = {
      aCenter: P.glow.locA('aCenter'), aCorner: P.glow.locA('aCorner'), aSize: P.glow.locA('aSize'),
      aRot: P.glow.locA('aRot'), aColor: P.glow.locA('aColor'), aAlpha: P.glow.locA('aAlpha'), aCell: P.glow.locA('aCell')
    };
    attrib(ga.aCenter, 3, 48, 0); attrib(ga.aCorner, 2, 48, 12); attrib(ga.aSize, 1, 48, 20);
    attrib(ga.aRot, 1, 48, 24); attrib(ga.aColor, 3, 48, 28); attrib(ga.aAlpha, 1, 48, 40); attrib(ga.aCell, 1, 48, 44);
    if (gcount > 0) gl.drawArrays(gl.TRIANGLES, 0, gcount * 6);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  /* ── 3D rain / sleet streaks ─────────────────────────────── */

  function renderRain(t) {
    const intensity = clamp(ENV.rain + Math.max(0, (ENV.ember || 0) - 0.5) * 0.08, 0, 1);
    if (intensity <= 0.02) return;
    const dt = Math.min(0.05, Math.max(0.001, state.dt || 0.016));
    const cx = cam.tx, cy = cam.ty, cz = cam.tz;
    const count = Math.min(RAIN_CAP, Math.floor(RAIN_CAP * intensity));
    const wx = ENV.windX, wz = ENV.windZ;
    const col = ENV.rainColor || [0.7, 0.82, 1.0];
    const baseA = clamp(0.34 + intensity * 0.36, 0, 0.8);
    const rx = state.right[0], ry = state.right[1], rz = state.right[2];
    // precompute fall direction & half-width vector components (camera-facing)
    let arr = rainBufData, w = 0;
    for (let i = 0; i < count; i++) {
      const d = rainDrops[i];
      d.y -= d.speed * dt;
      d.x += wx * 5.2 * dt; d.z += wz * 5.2 * dt;
      if (d.y < -17) { d.y += 34; d.x = (rainRng() - 0.5) * 68 - (cx - cam.tx); d.z = (rainRng() - 0.5) * 68; }
      if (d.x < -34) d.x += 68; else if (d.x > 34) d.x -= 68;
      if (d.z < -34) d.z += 68; else if (d.z > 34) d.z -= 68;
      const px = cx + d.x, py = cy + d.y, pz = cz + d.z;
      const dx = wx * 0.16, dz = wz * 0.16, dy = -1.0;
      const inv = 1 / Math.hypot(dx, dy, dz);
      const ux = dx * inv * d.len, uy = dy * inv * d.len, uz = dz * inv * d.len;
      const hw = d.width * (0.75 + intensity * 0.45);
      const sx = rx * hw, sy = ry * hw, sz = rz * hw;
      // six vertices: two triangles forming a tapered streak
      arr[w++] = px - sx; arr[w++] = py - sy; arr[w++] = pz - sz; arr[w++] = col[0]; arr[w++] = col[1]; arr[w++] = col[2]; arr[w++] = baseA * 0.25 * d.a;
      arr[w++] = px + sx; arr[w++] = py + sy; arr[w++] = pz + sz; arr[w++] = col[0]; arr[w++] = col[1]; arr[w++] = col[2]; arr[w++] = baseA * 0.25 * d.a;
      arr[w++] = px + ux + sx * 0.25; arr[w++] = py + uy + sy * 0.25; arr[w++] = pz + uz + sz * 0.25; arr[w++] = col[0]; arr[w++] = col[1]; arr[w++] = col[2]; arr[w++] = baseA * d.a;
      arr[w++] = px + sx; arr[w++] = py + sy; arr[w++] = pz + sz; arr[w++] = col[0]; arr[w++] = col[1]; arr[w++] = col[2]; arr[w++] = baseA * 0.25 * d.a;
      arr[w++] = px + ux - sx * 0.25; arr[w++] = py + uy - sy * 0.25; arr[w++] = pz + uz - sz * 0.25; arr[w++] = col[0]; arr[w++] = col[1]; arr[w++] = col[2]; arr[w++] = baseA * d.a;
      arr[w++] = px - sx; arr[w++] = py - sy; arr[w++] = pz - sz; arr[w++] = col[0]; arr[w++] = col[1]; arr[w++] = col[2]; arr[w++] = baseA * 0.25 * d.a;
    }
    if (w === 0) return;
    gl.useProgram(P.rain.program);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.disable(gl.CULL_FACE);
    setUMat(P.rain, 'uViewProj', state.viewProj);
    gl.bindBuffer(gl.ARRAY_BUFFER, rainBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, rainBufData.subarray(0, w));
    const pa = P.rain.locA('aPos'), ca = P.rain.locA('aColor'), aa = P.rain.locA('aAlpha');
    attrib(pa, 3, 28, 0); attrib(ca, 3, 28, 12); attrib(aa, 1, 28, 24);
    gl.drawArrays(gl.TRIANGLES, 0, w / 7);
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  function render() {
    const t = state.t;
    const S = lightingState();
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.CULL_FACE);

    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
    gl.clearColor(ENV.skyZenith[0], ENV.skyZenith[1], ENV.skyZenith[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    renderSky(t);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);

    renderEnvironment(t, S);
    renderShips(t, S);
    renderFxMeshes();

    renderCloudLayers(t);
    renderWaterfalls(t, S);
    renderSprites(t, S);
    renderGlows(t);
    renderRain(t);
  }

  /* ── Main loop ──────────────────────────────────────────── */

  let lastNow = 0;
  let frameCount = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    if (!lastNow) lastNow = now;
    let dt = (now - lastNow) / 1000;
    lastNow = now;
    if (dt > 0.05) dt = 0.05;
    if (dt <= 0) dt = 1 / 60;
    frameCount++;

    if (phase !== 'paused') {
      state.t += dt;
      updateAtmosphere(dt);
      stepSimulation(dt);
      computeShipMatrices();
      handleEvents();
      mpNetTick(dt);
      if (phase === 'result') { /* keep sinking behind overlay */ }
      updateVisuals(dt);
      updatePhase(dt);
      updateCamera(dt);
      updateWorldUI(dt);
      updateHUD(dt);
      updateShipHints();
    } else {
      // paused: keep static frame, only refresh camera projection state
      updateCamera(0.0001);
    }
    render();

    if (frameCount === 2) app.classList.remove('is-loading');
  }

  /* ── Start ──────────────────────────────────────────────── */

  function initGame() {
    resize();
    buildWorld();

    // Offscreen model previews for the menu/lobby ship cards (generated in the background from
    // the real WebGL ships; cards show a CSS sky + emblem fallback until ready).
    if (AM.ShipPreviews) AM.ShipPreviews.init(G, refreshCardPreviews);

    sim = G.createSimulation();
    chooseRival();
    sim.reset(selectedClass, rivalClass);

    for (let i = 0; i < MAX_SHIPS; i++) {
      bubbles[i] = makeBubbleEl(i !== 0);
      nameTags[i] = makeNameTagEl();
    }

    // โหมด UI สัมผัส (มือถือ/แท็บเล็ต): แสดงจอย + ปุ่มยิงบนจอ และซ่อนแผงคีย์บอร์ด
    app.classList.toggle('is-touch', touchUI);
    if (dom.mAmmoRow) dom.mAmmoRow.querySelectorAll('.m-ammo-btn').forEach((b, i) => b.classList.toggle('is-active', i === 0));
    bindTouchControls();

    attachShipVisuals();
    renderMenuCards();
    renderAmmoRow();
    sim.attract(0.001);

    // initial menu camera
    cam.yaw = 0.52; cam.pitch = 0.24; cam.dist = 34.5; cam.tx = 0; cam.ty = 9.3; cam.tz = 0;

    // face colours etc
    dom.btnMute.classList.remove('is-muted');
    setPhase('menu');
    bindInput();
    initAtmosphereUI();
    updateAtmosphere(0);
    computeShipMatrices();
    updateCamera(0.016);
    updateVisuals(0.016);

    requestAnimationFrame(frame);

    // Debug / automated QA hooks (harmless for players)
    window.__airmail = {
      get phase() { return phase; },
      get frame() { return frameCount; },
      get sim() { return sim; },
      get selectedClass() { return selectedClass; },
      get rivalClass() { return rivalClass; },
      get aimPreviews() { return aimPreviews; },
      get aimUI() { return aimUI; },
      get perfectPulse() { return perfectWindowPulse(state.t); },
      cam, state, keys, pending, mp, touchInput,
      get touchUI() { return touchUI; },
      get env() { return ENV; },
      atmo, skyCycleTime, skyCycleWeather,
      setTime(tod, instant) { atmo.setTime(tod, instant !== false); updateAtmosphere(0); },
      setWeather(id, instant) { if (atmo.setWeather(id, {})) { if (instant !== false) atmo.wBlend = 1; updateAtmosphere(0); } },
      selectClass, startMatch, goToMenu, pauseGame, resumeGame,
      openMpScreen, mpCreateRoom, mpJoinRoom, mpSetClass, mpToggleReady, mpResultRematch, mpReturnToLobby,
      mpEnterLobby, mpHostBeginMatch, mpForfeitToLobby,
      get mpView() { return mp.view; },
      debugKill(idx) { mp.killQueue.push(idx | 0); },
      setAuto(v) { debugAuto = !!v; },
      skipCountdown() { if (phase === 'countdown') countdownT = 0.66; },
      finishRoundOver() { if (!resultShown && sim.over) { roundOverT = 3.2; updatePhase(0.016); } },
      fastStep(sec) {
        let left = sec, guard = 0;
        while (left > 1e-5 && guard < 4000) {
          const step = Math.min(1 / 40, left);
          if (phase === 'fight' && !sim.over) {
            if (debugAuto) sim.step(step, null, { autoPlayer: true });
            else sim.step(step, buildPlayerInput(), {});
          } else if (sim.over) {
            sim.step(step, null, {});
          }
          computeShipMatrices();
          handleEvents();
          left -= step; guard++;
        }
        computeShipMatrices();
        updateAtmosphere(0.016);
        updateVisuals(0.016);
        updateCamera(0.016);
        updateWorldUI(0.016);
        updateHUD(0.016);
        updateShipHints();
        render();
      },
      advanceGame(sec, opts) {
        opts = opts || {};
        let left = sec, guard = 0;
        const dt = 1 / 60;
        while (left > 1e-6 && guard < 24000 && phase !== 'paused') {
          if (hitstop > 0) hitstop = Math.max(0, hitstop - dt);
          if (slowmoT > 0) slowmoT = Math.max(0, slowmoT - dt);
          if (mpIsLobbyLike()) {
            sim.attract(dt);
          } else if (phase === 'countdown') {
            sim.step(dt, null, { frozen: true });
          } else if (phase === 'fight' || phase === 'roundOver' || phase === 'result') {
            if (!sim.over) {
              if (phase === 'fight') {
                if (mpHostStepping()) {
                  const myInput = buildPlayerInput();
                  for (let i = 1; i < mp.remoteInputs.length; i++) {
                    const inp = mp.remoteInputs[i];
                    if (inp && state.t - (mp.inputAt[i] || 0) > 0.6) { inp.steer = 0; inp.throttle = 0; inp.firePort = inp.fireStar = inp.fireBow = false; }
                  }
                  sim.step(dt, myInput, { netInputs: mp.remoteInputs });
                  while (mp.killQueue.length) {
                    const vi = mp.killQueue.shift();
                    if (sim.over) continue;
                    const victim = sim.ships[vi];
                    if (victim && victim.alive) sim.applyDamage(victim, 99999, 'forfeit', null);
                  }
                  for (let qi = 0; qi < sim.events.length; qi++) mp.eventQueue.push(AM.Net.serializeEvent(sim.events[qi], sim));
                } else if (opts.autoPlayer || debugAuto) sim.step(dt, null, { autoPlayer: true });
                else {
                  sim.step(dt, buildPlayerInput(), {});
                  while (mp.killQueue.length) {
                    const vi = mp.killQueue.shift();
                    if (sim.over) continue;
                    const victim = sim.ships[vi];
                    if (victim && victim.alive) sim.applyDamage(victim, 99999, 'forfeit', null);
                  }
                }
              }
            } else {
              sim.step(dt, null, {});
            }
          }
          state.t += dt;
          updateAtmosphere(dt);
          computeShipMatrices();
          handleEvents();
          mpNetTick(dt);
          updateVisuals(dt);
          if (phase === 'roundOver' || phase === 'result') computeShipMatrices();
          updatePhase(dt);
          updateCamera(dt);
          updateWorldUI(dt);
          updateHUD(dt);
          updateShipHints();
          left -= dt; guard++;
        }
        render();
      }
    };
  }

  try {
    initGame();
  } catch (err) {
    showFallback(err);
  }
})();

