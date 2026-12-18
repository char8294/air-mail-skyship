/* ══════════════════════════════════════════════════════════════
   Air Mail: Sky Duel · multiplayer.js
   Tiny room layer on top of PeerJS (WebRTC DataChannel):
   - host(): opens a room with a short shareable code
   - join(code): connects to that room from another browser
   Once connected, all game traffic flows peer-to-peer — on the
   same LAN it goes straight between the two machines.
   ══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  const AM = window.AM;

  // PeerJS cloud broker is only used for matchmaking (signaling).
  const PREFIX = 'airmail-skyship-v1-';
  const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no I/L/O/0/1 (อ่านง่าย ไม่สับสน)
  const CODE_LEN = 4;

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
       onWaiting(code)            host: room is open on the broker, waiting for a guest
       onOpen()                   data channel is open (both sides)
       onData(msg)                message received
       onClose()                  the other player disconnected after having connected
       onError(type, detail)      'unavailable' | 'not-found' | 'network' | 'no-lib' | 'bad-code' | 'conn-error' | 'unknown'
  ─────────────────────────────────────────────────────────── */

  function Room(handlers) {
    this.h = handlers || {};
    this.peer = null;
    this.conn = null;
    this.role = null;      // 'host' | 'guest'
    this.code = '';
    this.state = 'idle';   // idle | starting | waiting | connecting | connected | closed
    this._closed = false;  // closed by user / teardown
    this._lost = false;    // peer connection lost (emitted once)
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
      if (this.conn) { // ห้องรับได้ 2 คนเท่านั้น
        try { conn.close(); } catch (err) { /* ignore */ }
        return;
      }
      this.conn = conn;
      this._wireConn(conn);
    });

    peer.on('error', (err) => {
      if (this.peer !== peer) return;
      const type = (err && err.type) || 'unknown';
      if (type === 'unavailable-id' && attempt < 5 && !this.conn) {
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
      this.conn = conn;
      this._wireConn(conn);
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

  Room.prototype._wireConn = function (conn) {
    conn.on('open', () => {
      if (this.conn !== conn || this._closed) return;
      this._lost = false;
      this.state = 'connected';
      this._emit('open');
    });
    conn.on('data', (msg) => {
      if (this.conn !== conn || this._closed) return;
      this._emit('data', msg);
    });
    conn.on('close', () => {
      if (this.conn !== conn) return;
      this._connLost();
    });
    conn.on('error', () => {
      if (this.conn !== conn) return;
      if (this.state !== 'connected') this._fail({ type: 'conn-error' });
    });
    if (typeof conn.on === 'function') {
      conn.on('iceStateChanged', (st) => {
        if (this.conn !== conn) return;
        if ((st === 'failed' || st === 'closed') && this.state === 'connected') this._connLost();
      });
    }
  };

  Room.prototype._connLost = function () {
    if (this._lost || this._closed) return;
    this._lost = true;
    this._emit('close');
  };

  Room.prototype._fail = function (err) {
    if (this._closed) return;
    const type = (err && err.type) || 'unknown';
    this.state = 'closed';
    this._closed = true;
    const peer = this.peer;
    this.peer = null;
    this.conn = null;
    if (peer) { try { peer.destroy(); } catch (e) { /* ignore */ } }
    // setImmediate-ish เพื่อให้ผู้เรียกตั้ง handler ครบก่อน (เช่นตอน join ด้วยรหัสสั้น)
    setTimeout(() => this._emit('error', type, err), 0);
  };

  Room.prototype.send = function (obj) {
    if (!this.conn || this.state !== 'connected') return false;
    try { this.conn.send(obj); return true; }
    catch (err) { return false; }
  };

  Room.prototype.isConnected = function () {
    return !!(this.conn && this.state === 'connected');
  };

  Room.prototype.close = function () {
    if (this._closed) return;
    this._closed = true;
    this.state = 'closed';
    clearTimeout(this._retryTimer);
    const conn = this.conn, peer = this.peer;
    this.conn = null;
    this.peer = null;
    if (conn) { try { conn.close(); } catch (err) { /* ignore */ } }
    if (peer) { try { peer.destroy(); } catch (err) { /* ignore */ } }
  };

  AM.MP = {
    Room,
    PREFIX,
    CODE_LEN,
    randomCode,
    normalizeCode,
    peerjsAvailable
  };
})();
