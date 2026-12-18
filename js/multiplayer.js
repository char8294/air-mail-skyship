/* ══════════════════════════════════════════════════════════════
   Air Mail: Sky Duel · multiplayer.js
   Tiny room layer on top of PeerJS (WebRTC DataChannel):
   - host(): opens a room with a short shareable code — รับได้สูงสุด 4 guests (รวม host = 5 คน)
   - join(code): connects to that room from another browser
   Once connected, all game traffic flows peer-to-peer — on the
   same LAN it goes straight between the machines (host เป็นศูนย์กลาง relay/authority).
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;

  // PeerJS cloud broker is only used for matchmaking (signaling).
  const PREFIX = 'airmail-skyship-v1-';
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I/L/O/0/1 (อ่านง่าย ไม่สับสน)
  const CODE_LEN = 4;
  const MAX_GUESTS = 4;                    // host + 4 guests
  const MAX_PLAYERS = MAX_GUESTS + 1;      // 5 คน

  function randomCode() {
    let out = '';
    for (let i = 0; i < CODE_LEN; i++) out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    return out;
  }

  function normalizeCode(raw) {
    return String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
  }

  function peerjsAvailable() {
    return typeof window.Peer === 'function';
  }

  /* ── Room ─────────────────────────────────────────────────
     handlers (all optional):
       onWaiting(code)         host: room is open on the broker
       onOpen(id)              a data channel opened. guest: id = 0 (to host); host: id = 1..4
       onData(id, msg)         message from that channel
       onClose(id)             that channel closed after having been opened
       onError(type, detail)   'unavailable' | 'not-found' | 'network' | 'no-lib' | 'bad-code' | 'conn-error' | 'unknown'
  ─────────────────────────────────────────────────────────── */

  function Room(handlers) {
    this.h = handlers || {};
    this.peer = null;
    this.conns = [];          // [{ id, conn, open, lost }]
    this.role = null;         // 'host' | 'guest'
    this.code = '';
    this.state = 'idle';      // idle | starting | waiting | connecting | connected | closed
    this.rejectReason = 'full';
    this._closed = false;
    this._nextId = 1;
    this._retryTimer = null;
  }

  Room.prototype._emit = function (name, a, b) {
    const key = 'on' + name.charAt(0).toUpperCase() + name.slice(1);
    const fn = this.h[key] || this.h[name];
    if (typeof fn !== 'function') return;
    try { fn(a, b); } catch (err) { console.error('[Air Mail MP]', err); }
  };

  Room.prototype.host = function () {
    if (!peerjsAvailable()) { this._fail({ type: 'no-lib' }); return; }
    this.role = 'host';
    this._hostAttempt(0);
  };

  Room.prototype._hostAttempt = function (attempt) {
    if (this._closed) return;
    const code = randomCode();
    this.code = code;
    this.state = 'starting';
    let peer;
    try { peer = new window.Peer(PREFIX + code, { debug: 0 }); }
    catch (err) { this._fail(err); return; }
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer || this._closed) return;
      this.state = 'waiting';
      this._emit('waiting', code);
    });

    peer.on('connection', (conn) => {
      if (this.peer !== peer || this._closed) return;
      if (this.conns.length >= MAX_GUESTS) { this._acceptOverflow(conn); return; }
      this._acceptConn(conn);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      const type = (err && err.type) || 'unknown';
      if (type === 'unavailable-id' && attempt < 5 && this.conns.length === 0) {
        try { peer.destroy(); } catch (e) { /* ignore */ }
        if (this.peer === peer) this.peer = null;
        this._hostAttempt(attempt + 1);
        return;
      }
      this._fail(err);
    });

    peer.on('disconnected', () => {
      // broker หลุด — ห้องที่เปิดอยู่/การเชื่อมต่อข้อมูลยังทำงานต่อได้ แค่ลองต่อ broker กลับ
      if (this.peer !== peer || this._closed) return;
      clearTimeout(this._retryTimer);
      this._retryTimer = setTimeout(() => {
        if (this.peer === peer && !this._closed && !peer.destroyed) {
          try { peer.reconnect(); } catch (err) { /* ignore */ }
        }
      }, 1500);
    });
  };

  // ห้องเต็ม (มีผู้เล่นครบ 5 คน หรือกำลังแข่งอยู่) — บอกเหตุผลแล้วปิดช่องทางนั้น
  Room.prototype._acceptOverflow = function (conn) {
    let told = false;
    const reject = () => {
      if (told) return;
      told = true;
      try { conn.send({ t: 'reject', reason: this.rejectReason || 'full' }); } catch (err) { /* ignore */ }
      setTimeout(() => { try { conn.close(); } catch (err) { /* ignore */ } }, 320);
    };
    conn.on('open', reject);
    try { if (conn.open) reject(); } catch (err) { /* ignore */ }
  };

  Room.prototype._acceptConn = function (conn) {
    const entry = { id: this._nextId++, conn, open: false, lost: false };
    this.conns.push(entry);
    conn.on('open', () => {
      if (this._closed || entry.lost) return;
      entry.open = true;
      this._emit('open', entry.id);
    });
    conn.on('data', (msg) => {
      if (this._closed || entry.lost) return;
      this._emit('data', entry.id, msg);
    });
    conn.on('close', () => this._loseEntry(entry));
    conn.on('error', () => { if (!entry.open) this._loseEntry(entry); });
    if (typeof conn.on === 'function') {
      conn.on('iceStateChanged', (st) => {
        if (entry.open && (st === 'failed' || st === 'closed')) this._loseEntry(entry);
      });
    }
  };

  Room.prototype._loseEntry = function (entry) {
    if (entry.lost) return;
    // guest ที่ยังต่อไม่สำเร็จแล้วช่องทางปิด → รายงานเป็น error ไม่ใช่หลุดจากห้อง
    if (!entry.open && this.role === 'guest') {
      entry.lost = true;
      this._fail({ type: 'conn-error' });
      return;
    }
    entry.lost = true;
    const i = this.conns.indexOf(entry);
    if (i >= 0) this.conns.splice(i, 1);
    try { entry.conn.close(); } catch (err) { /* ignore */ }
    if (!this._closed) this._emit('close', entry.id);
  };

  Room.prototype.join = function (rawCode) {
    if (!peerjsAvailable()) { this._fail({ type: 'no-lib' }); return; }
    const code = normalizeCode(rawCode);
    if (code.length < CODE_LEN) { this._emit('error', 'bad-code'); return; }
    this.role = 'guest';
    this.code = code;
    this.state = 'connecting';

    let peer;
    try { peer = new window.Peer(undefined, { debug: 0 }); }
    catch (err) { this._fail(err); return; }
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer || this._closed) return;
      let conn;
      try { conn = peer.connect(PREFIX + code, { reliable: true }); }
      catch (err) { this._fail(err); return; }
      const entry = { id: 0, conn, open: false, lost: false };
      this.conns.push(entry);
      conn.on('open', () => {
        if (this._closed || entry.lost) return;
        entry.open = true;
        this.state = 'connected';
        this._emit('open', 0);
      });
      conn.on('data', (msg) => {
        if (this._closed || entry.lost) return;
        this._emit('data', 0, msg);
      });
      conn.on('close', () => this._loseEntry(entry));
      conn.on('error', () => { if (!entry.open) this._loseEntry(entry); });
      if (typeof conn.on === 'function') {
        conn.on('iceStateChanged', (st) => {
          if (entry.open && (st === 'failed' || st === 'closed')) this._loseEntry(entry);
        });
      }
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      const type = (err && err.type) || 'unknown';
      if (type === 'peer-unavailable') { this._fail({ type: 'not-found' }); return; }
      this._fail(err);
    });

    peer.on('disconnected', () => {
      if (this.peer !== peer || this._closed) return;
      clearTimeout(this._retryTimer);
      this._retryTimer = setTimeout(() => {
        if (this.peer === peer && !this._closed && !peer.destroyed) {
          try { peer.reconnect(); } catch (err) { /* ignore */ }
        }
      }, 1500);
    });
  };

  Room.prototype._fail = function (err) {
    if (this._closed) return;
    const type = (err && err.type) || 'unknown';
    this.state = 'closed';
    this._closed = true;
    const peer = this.peer, conns = this.conns;
    this.peer = null; this.conns = [];
    for (const e of conns) { try { e.conn.close(); } catch (e2) { /* ignore */ } }
    if (peer) { try { peer.destroy(); } catch (e2) { /* ignore */ } }
    setTimeout(() => this._emit('error', type, err), 0);
  };

  // host: ส่งถึงทุกคน / guest: ส่งถึง host
  Room.prototype.send = function (obj) {
    if (this._closed) return false;
    let any = false;
    for (const e of this.conns) {
      if (!e.open) continue;
      try { e.conn.send(obj); any = true; } catch (err) { /* ignore */ }
    }
    return any;
  };

  // host: ส่งถึง conn นั้นโดยเฉพาะ (guest: ส่งถึง host)
  Room.prototype.sendTo = function (id, obj) {
    if (this._closed) return false;
    for (const e of this.conns) {
      if (e.id === id && e.open) {
        try { e.conn.send(obj); return true; } catch (err) { return false; }
      }
    }
    return false;
  };

  Room.prototype.isConnected = function () {
    if (this._closed) return false;
    if (this.role === 'guest') { const e = this.conns[0]; return !!(e && e.open); }
    return this.state === 'waiting' || this.state === 'connected';
  };

  Room.prototype.openIds = function () {
    return this.conns.filter((e) => e.open).map((e) => e.id);
  };

  Room.prototype.hasConn = function (id) {
    return this.conns.some((e) => e.id === id && e.open);
  };

  // ปิดช่องทางของ conn นั้นแล้วแจ้ง 'close' (ใช้เมื่อ heartbeat หมดอายุ)
  Room.prototype.dropConn = function (id, delayMs) {
    const e = this.conns.find((x) => x.id === id);
    if (!e) return;
    const finish = () => { try { e.conn.close(); } catch (err) { /* ignore */ } this._loseEntry(e); };
    if (delayMs > 0) setTimeout(finish, delayMs); else finish();
  };

  Room.prototype.close = function () {
    if (this._closed) return;
    this._closed = true;
    this.state = 'closed';
    clearTimeout(this._retryTimer);
    const conns = this.conns, peer = this.peer;
    this.conns = []; this.peer = null;
    for (const e of conns) { try { e.conn.close(); } catch (err) { /* ignore */ } }
    if (peer) { try { peer.destroy(); } catch (err) { /* ignore */ } }
  };

  AM.MP = {
    Room,
    PREFIX,
    CODE_LEN,
    MAX_GUESTS,
    MAX_PLAYERS,
    randomCode,
    normalizeCode,
    peerjsAvailable
  };
})();
