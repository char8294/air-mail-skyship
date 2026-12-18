/* ══════════════════════════════════════════════════════════════
   Air Mail: Sky Duel · audio.js
   Tiny WebAudio synthesizer — every sound is generated in code,
   no audio files are loaded.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;
  let ctx = null, master = null, noiseBuf = null;
  let muted = false;
  const lastPlay = {};
  const MASTER_VOL = 0.52;

  function init() {
    if (ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : MASTER_VOL;
      master.connect(ctx.destination);
      // 1 second of white noise, reused by all noise-based sounds
      const len = Math.floor(ctx.sampleRate * 1.0);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) {
      ctx = null; master = null;
      return false;
    }
    return true;
  }

  function unlock() {
    if (!init()) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }

  function now() { return ctx.currentTime; }

  function envGain(g, t0, attack, peak, decay, sustain) {
    g.gain.cancelScheduledValues(t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + attack);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0001, sustain || 0.0001), t0 + attack + decay);
  }

  function pannerNode(pan) {
    if (!ctx.createStereoPanner || !pan) return null;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    return p;
  }

  function glideTime(o) {
    const dur = o.dur || 0.2;
    if (o.glide === undefined) return dur;
    if (o.glide === true) return dur;
    return o.glide;
  }

  function tone(o) {
    if (!ctx) return;
    const t0 = (o.at || 0) + now();
    const dur = o.dur || 0.2;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(Math.max(10, o.f0 || 220), t0);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(10, o.f1), t0 + glideTime(o));
    envGain(g, t0, o.attack || 0.008, o.gain || 0.2, dur);
    const pan = pannerNode(o.pan);
    osc.connect(g);
    if (pan) { g.connect(pan); pan.connect(master); } else g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.08);
  }

  function noise(o) {
    if (!ctx) return;
    const t0 = (o.at || 0) + now();
    const dur = o.dur || 0.2;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = o.type || 'lowpass';
    filt.frequency.setValueAtTime(Math.max(30, o.f0 || 1200), t0);
    if (o.f1) filt.frequency.exponentialRampToValueAtTime(Math.max(30, o.f1), t0 + glideTime(o));
    filt.Q.value = o.q || 0.8;
    const g = ctx.createGain();
    envGain(g, t0, o.attack || 0.005, o.gain || 0.2, dur);
    src.connect(filt); filt.connect(g);
    const pan = pannerNode(o.pan);
    if (pan) { g.connect(pan); pan.connect(master); } else g.connect(master);
    src.start(t0, Math.random() * 0.5);
    src.stop(t0 + dur + 0.1);
  }

  function canPlay(key, minGap) {
    const t = performance.now();
    if (lastPlay[key] && t - lastPlay[key] < minGap) return false;
    lastPlay[key] = t;
    return true;
  }

  const play = {
    shoot(pan) {
      if (!canPlay('shoot', 40)) return;
      noise({ type: 'lowpass', f0: 1400, f1: 160, dur: 0.36, gain: 0.42, pan });
      tone({ type: 'sine', f0: 110, f1: 42, dur: 0.34, gain: 0.42, pan });
      tone({ type: 'triangle', f0: 190, f1: 70, dur: 0.12, gain: 0.16, pan });
      noise({ type: 'bandpass', f0: 2400, f1: 700, q: 1.2, dur: 0.09, gain: 0.16, pan });
    },
    bow(pan) {
      if (!canPlay('bow', 55)) return;
      noise({ type: 'bandpass', f0: 1800, f1: 600, q: 1.4, dur: 0.1, gain: 0.2, pan });
      tone({ type: 'triangle', f0: 280, f1: 95, dur: 0.12, gain: 0.2, pan });
    },
    chargeStart() {
      if (!canPlay('chargeStart', 50)) return;
      noise({ type: 'bandpass', f0: 520, f1: 820, q: 2.2, dur: 0.07, gain: 0.09 });
      tone({ type: 'triangle', f0: 200, f1: 260, dur: 0.07, gain: 0.07 });
    },
    chargePing() {
      if (!canPlay('chargePing', 70)) return;
      // เสียง "ปิ๊ง" สั้นใส บอกจังหวะ PERFECT
      tone({ type: 'sine', f0: 1175, dur: 0.14, gain: 0.2 });
      tone({ type: 'sine', f0: 1760, dur: 0.22, gain: 0.16, at: 0.012 });
      tone({ type: 'triangle', f0: 2637, dur: 0.24, gain: 0.08, at: 0.024 });
      noise({ type: 'highpass', f0: 4200, f1: 7200, dur: 0.14, gain: 0.05, at: 0.01 });
    },
    perfect() {
      if (!canPlay('perfect', 70)) return;
      tone({ type: 'triangle', f0: 784, dur: 0.12, gain: 0.16 });
      tone({ type: 'sine', f0: 1568, dur: 0.3, gain: 0.16, at: 0.03 });
      tone({ type: 'sine', f0: 2093, dur: 0.28, gain: 0.1, at: 0.07 });
    },
    empty() {
      // ปืนยังไม่มีกระสุน: เสียงไกเปล่า/สัญญาณเตือนสั้น ๆ
      if (!canPlay('empty', 90)) return;
      noise({ type: 'bandpass', f0: 2200, f1: 600, q: 3.0, dur: 0.05, gain: 0.18 });
      tone({ type: 'square', f0: 165, f1: 95, dur: 0.09, gain: 0.1, at: 0.02 });
      tone({ type: 'triangle', f0: 98, f1: 70, dur: 0.12, gain: 0.11, at: 0.03 });
    },
    hit(pan, strong) {
      if (!canPlay('hit', 35)) return;
      noise({ type: 'bandpass', f0: 1300, f1: 380, q: 1.6, dur: 0.14, gain: strong ? 0.34 : 0.24, pan });
      tone({ type: 'triangle', f0: 210, f1: 95, dur: 0.13, gain: 0.22, pan });
      if (strong) tone({ type: 'square', f0: 620, f1: 180, dur: 0.07, gain: 0.09, pan });
    },
    ram(strong) {
      if (!canPlay('ram', 70)) return;
      noise({ type: 'lowpass', f0: 800, f1: 110, dur: strong ? 0.55 : 0.3, gain: strong ? 0.62 : 0.36 });
      tone({ type: 'sine', f0: 92, f1: 34, dur: strong ? 0.5 : 0.28, gain: strong ? 0.55 : 0.3 });
      noise({ type: 'bandpass', f0: 320, f1: 140, q: 2.2, dur: 0.26, gain: strong ? 0.38 : 0.2 });
      if (strong) tone({ type: 'square', f0: 160, f1: 60, dur: 0.22, gain: 0.14 });
    },
    boom(size) {
      if (!canPlay('boom', 60)) return;
      const s = size || 1;
      noise({ type: 'lowpass', f0: 1300, f1: 70, dur: 0.95 * s, gain: 0.55 * Math.min(1.3, s) });
      tone({ type: 'sine', f0: 82, f1: 24, dur: 0.85 * s, gain: 0.6 });
      noise({ type: 'bandpass', f0: 500, f1: 160, q: 1.0, dur: 0.5, gain: 0.26, at: 0.04 });
      tone({ type: 'sawtooth', f0: 140, f1: 42, dur: 0.4, gain: 0.12, at: 0.02 });
    },
    boost() {
      if (!canPlay('boost', 120)) return;
      noise({ type: 'bandpass', f0: 380, f1: 2200, q: 0.9, dur: 0.55, gain: 0.34, attack: 0.06 });
      tone({ type: 'sawtooth', f0: 70, f1: 150, dur: 0.45, gain: 0.12, attack: 0.04 });
      noise({ type: 'highpass', f0: 1000, f1: 2600, dur: 0.32, gain: 0.1, at: 0.08 });
    },
    skill() {
      if (!canPlay('skill', 150)) return;
      tone({ type: 'sawtooth', f0: 196, f1: 392, dur: 0.28, gain: 0.16 });
      tone({ type: 'triangle', f0: 294, f1: 588, dur: 0.3, gain: 0.2, at: 0.08 });
      tone({ type: 'sine', f0: 587, dur: 0.35, gain: 0.18, at: 0.16 });
      noise({ type: 'bandpass', f0: 900, f1: 2400, q: 1.2, dur: 0.35, gain: 0.12, at: 0.05 });
    },
    status(kind) {
      if (!canPlay('status', 90)) return;
      if (kind === 'burn') {
        noise({ type: 'highpass', f0: 1200, f1: 2600, dur: 0.3, gain: 0.14 });
      } else if (kind === 'slow') {
        tone({ type: 'sine', f0: 330, f1: 110, dur: 0.28, gain: 0.17 });
        tone({ type: 'triangle', f0: 220, f1: 82, dur: 0.3, gain: 0.12, at: 0.05 });
      } else {
        tone({ type: 'square', f0: 880, dur: 0.06, gain: 0.1 });
        tone({ type: 'square', f0: 1175, dur: 0.08, gain: 0.1, at: 0.07 });
      }
    },
    immune() {
      if (!canPlay('immune', 140)) return;
      tone({ type: 'triangle', f0: 520, f1: 760, dur: 0.12, gain: 0.16 });
      tone({ type: 'triangle', f0: 760, f1: 520, dur: 0.12, gain: 0.13, at: 0.09 });
    },
    denied() {
      if (!canPlay('denied', 160)) return;
      tone({ type: 'square', f0: 170, f1: 120, dur: 0.1, gain: 0.08 });
    },
    ammo() {
      if (!canPlay('ammo', 60)) return;
      noise({ type: 'bandpass', f0: 1500, f1: 900, q: 2.5, dur: 0.06, gain: 0.12 });
      tone({ type: 'square', f0: 420, f1: 300, dur: 0.05, gain: 0.06 });
    },
    count(n) {
      tone({ type: 'sine', f0: n > 0 ? 440 : 660, dur: n > 0 ? 0.16 : 0.32, gain: 0.24 });
      if (n <= 0) tone({ type: 'triangle', f0: 880, dur: 0.36, gain: 0.18, at: 0.02 });
    },
    fight() {
      tone({ type: 'sawtooth', f0: 220, dur: 0.55, gain: 0.15, attack: 0.03 });
      tone({ type: 'sawtooth', f0: 277, dur: 0.55, gain: 0.12, attack: 0.03 });
      tone({ type: 'sawtooth', f0: 330, dur: 0.6, gain: 0.15, attack: 0.03 });
      noise({ type: 'bandpass', f0: 800, f1: 1800, q: 1.2, dur: 0.4, gain: 0.2 });
    },
    victory() {
      const seq = [523, 659, 784, 1047];
      seq.forEach((f, i) => {
        tone({ type: 'triangle', f0: f, dur: 0.3, gain: 0.2, at: i * 0.12 });
        tone({ type: 'sine', f0: f / 2, dur: 0.36, gain: 0.12, at: i * 0.12 });
      });
    },
    defeat() {
      const seq = [392, 330, 262, 196];
      seq.forEach((f, i) => {
        tone({ type: 'sawtooth', f0: f, dur: 0.34, gain: 0.1, at: i * 0.16 });
        tone({ type: 'sine', f0: f / 2, dur: 0.42, gain: 0.14, at: i * 0.16 });
      });
    },
    ui() {
      tone({ type: 'sine', f0: 660, dur: 0.07, gain: 0.12 });
      tone({ type: 'sine', f0: 880, dur: 0.07, gain: 0.08, at: 0.04 });
    }
  };

  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.value = muted ? 0 : MASTER_VOL;
  }

  // Audio must never break gameplay: wrap every synth entry point in try/catch.
  const safePlay = {};
  for (const key of Object.keys(play)) {
    safePlay[key] = function () {
      if (!ctx || muted) return;
      try { play[key].apply(null, arguments); } catch (e) { /* ignore audio errors */ }
    };
  }

  AM.Audio = {
    unlock,
    play: safePlay,
    setMuted,
    isMuted: () => muted,
    toggleMute() { setMuted(!muted); return muted; }
  };
})();
