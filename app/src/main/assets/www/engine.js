/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 *
 * Pengendali protokol UCI. Tidak menyentuh DOM, jadi bisa diuji di Node.
 *
 * Aturan penting Stockfish yang dijaga di sini:
 *  - "setoption" saat pencarian berjalan membuat thread UCI menunggu pencarian selesai,
 *    padahal "stop" ada di belakangnya di antrean -> macet. Maka setoption/position/go
 *    HANYA dikirim saat mesin idle (sesudah "bestmove").
 *  - Pencarian lama yang dihentikan tetap mengirim "bestmove"; itu ditandai cancelled.
 */
(function (root) {
  'use strict';
  function tr(s, p) { var f = root && root.tr; if (f) return f(s, p); return p ? s.replace(/\{(\w+)\}/g, function (m, k) { return p[k]; }) : s; }

  var OPT_KEYS = ['name', 'type', 'default', 'min', 'max', 'var'];

  function parseOptionLine(line) {
    // option name <id> type <t> [default <x>] [min <x>] [max <x>] [var <x>]*
    var t = line.trim().split(/\s+/);
    var o = { name: '', type: '', def: '', min: null, max: null, vars: [] };
    var key = null, buf = [];
    function flush() {
      var v = buf.join(' ');
      if (key === 'name') o.name = v;
      else if (key === 'type') o.type = v;
      else if (key === 'default') o.def = v === '<empty>' ? '' : v;
      else if (key === 'min') o.min = Number(v);
      else if (key === 'max') o.max = Number(v);
      else if (key === 'var') o.vars.push(v);
      buf = [];
    }
    for (var i = 1; i < t.length; i++) {
      // Nama opsi boleh berisi spasi; hanya "type" yang mengakhirinya.
      var isKey = OPT_KEYS.indexOf(t[i]) >= 0 && (key !== 'name' || t[i] === 'type');
      if (isKey) { flush(); key = t[i]; } else buf.push(t[i]);
    }
    flush();
    return o.name ? o : null;
  }

  function parseInfo(line) {
    var t = line.trim().split(/\s+/), r = {}, i = 1;
    while (i < t.length) {
      var k = t[i];
      if (k === 'string') { r.string = t.slice(i + 1).join(' '); break; }
      if (k === 'pv') { r.pv = t.slice(i + 1); break; }
      if (k === 'depth' || k === 'seldepth' || k === 'multipv' || k === 'nodes' || k === 'nps' ||
          k === 'time' || k === 'hashfull' || k === 'tbhits' || k === 'currmovenumber') {
        r[k] = Number(t[i + 1]); i += 2; continue;
      }
      if (k === 'score') {
        var sc = { type: t[i + 1], value: Number(t[i + 2]), bound: null };
        i += 3;
        if (t[i] === 'lowerbound' || t[i] === 'upperbound') { sc.bound = t[i]; i++; }
        r.score = sc; continue;
      }
      if (k === 'wdl') { r.wdl = [Number(t[i + 1]), Number(t[i + 2]), Number(t[i + 3])]; i += 4; continue; }
      if (k === 'currmove') { r.currmove = t[i + 1]; i += 2; continue; }
      if (k === 'refutation' || k === 'currline') break;
      i++;
    }
    return r;
  }

  // Perintah konsol yang aman untuk state machine ini.
  var CONSOLE_OK = { uci: 1, isready: 1, d: 1, eval: 1, position: 1, ucinewgame: 1, go: 1, stop: 1, setoption: 1, flip: 1, compiler: 1 };

  function Controller(io, hooks) {
    this.io = io;               // { send(cmd) }
    this.h = hooks || {};       // onLog(dir,line) onInfo(job,info) onBestMove(job,move,ponder,cancelled)
    //                             onState(state) onReady() onOptions(map) onFatal(msg)
    this.state = 'off';         // off | booting | idle | searching | stopping | dead
    this.options = {};          // definisi opsi dari mesin
    this.order = [];
    this.engineVals = {};       // nilai yang DIKETAHUI ada di mesin
    this.base = {};             // nilai yang diinginkan (pengaturan pengguna)
    this.cur = null;            // job yang sedang berjalan
    this.pending = null;        // job berikutnya
    this.wantStop = false;
    this.needNewGame = false;
    this.bootStage = '';
    this.netPath = '';
    this.version = '';
  }

  Controller.prototype._send = function (cmd) {
    if (this.h.onLog) this.h.onLog('>', cmd);
    var sent = this.io.send(cmd);
    if (sent === false) throw new Error('Native Stockfish bridge rejected the command');
  };

  Controller.prototype._setState = function (s) {
    if (this.state === s) return;
    this.state = s;
    if (this.h.onState) this.h.onState(s);
  };

  // Mulai handshake. netPath = jalur absolut berkas .nnue yang dipakai.
  Controller.prototype.boot = function (netPath) {
    this.netPath = netPath || '';
    this.options = {}; this.order = []; this.engineVals = {};
    this.cur = null; this.pending = null; this.wantStop = false;
    this.bootStage = 'uci';
    this._setState('booting');
    this._send('uci');
  };

  // Ganti jaringan NNUE di tengah jalan (mesin harus idle; dihentikan dulu bila perlu).
  Controller.prototype.loadNet = function (netPath, cb) {
    var self = this;
    this.pending = null;
    var go = function () {
      self.netPath = netPath;
      self._netCb = cb;
      self.bootStage = 'warm';
      self._setState('booting');
      self._send('setoption name EvalFile value ' + netPath);
      self._send('position startpos');
      self._send('go depth 1');
    };
    if (this.state === 'searching') { this.cur.cancelled = true; this.wantStop = true; this._afterStop = go; this.pump(); }
    else if (this.state === 'idle') go();
    else this._afterStop = go;
  };

  Controller.prototype.setOptions = function (obj) {
    for (var k in obj) this.base[k] = String(obj[k]);
    this.pump();
  };

  Controller.prototype.pressButton = function (name) {
    this._queuedButtons = (this._queuedButtons || []).concat([name]);
    this.pump();
  };

  Controller.prototype.newGame = function () {
    this.needNewGame = true;
    this.stop();
  };

  // job: { type:'analyze'|'play', startFen, moves:[uci], go:'infinite'|'depth 20'|..., options:{}, tag }
  Controller.prototype.search = function (job) {
    this.pending = job;
    if (this.state === 'searching') { this.cur.cancelled = true; this.wantStop = true; }
    this.pump();
  };

  Controller.prototype.stop = function () {
    this.pending = null;
    if (this.state === 'searching') { this.cur.cancelled = true; this.wantStop = true; }
    this.pump();
  };

  Controller.prototype.isSearching = function () {
    return this.state === 'searching' || this.state === 'stopping';
  };

  Controller.prototype.pump = function () {
    if (this.state === 'searching') {
      if (this.wantStop) { this._send('stop'); this._setState('stopping'); }
      return;
    }
    if (this.state !== 'idle') return;

    if (this._afterStop) { var f = this._afterStop; this._afterStop = null; f(); return; }

    // sinkronkan opsi: dasar + penimpa job
    var want = {}, k;
    for (k in this.base) want[k] = this.base[k];
    if (this.pending && this.pending.options) for (k in this.pending.options) want[k] = String(this.pending.options[k]);
    for (k in want) {
      if (!this.options[k] || this.options[k].type === 'button') continue;
      if (this.engineVals[k] !== want[k]) {
        this._send('setoption name ' + k + ' value ' + want[k]);
        this.engineVals[k] = want[k];
      }
    }
    if (this._queuedButtons && this._queuedButtons.length) {
      var bs = this._queuedButtons; this._queuedButtons = [];
      for (var b = 0; b < bs.length; b++) this._send('setoption name ' + bs[b]);
    }
    if (this.needNewGame) { this._send('ucinewgame'); this.needNewGame = false; }

    var job = this.pending;
    if (!job) return;
    this.pending = null;

    // Register job before sending "go": JNI output can arrive immediately.
    job.cancelled = false;
    this.cur = job;
    this.wantStop = false;
    this._setState('searching');
    try {
      if (job.raw) this._send(job.raw);
      else {
        this._send('position fen ' + job.startFen + (job.moves && job.moves.length ? ' moves ' + job.moves.join(' ') : ''));
        this._send('go ' + job.go);
      }
    } catch (err) {
      this.cur = null;
      this.pending = null;
      this.wantStop = false;
      this._setState('dead');
      if (this.h.onFatal) this.h.onFatal(tr('Could not send a command to Stockfish: {m}', { m: err && err.message ? err.message : String(err) }));
    }
  };

  Controller.prototype.handleLine = function (line) {
    if (this.h.onLog && !(line.indexOf('info depth') === 0 && this.state === 'searching')) this.h.onLog('<', line);
    var t0 = line.split(' ', 1)[0];

    if (t0 === 'option' && this.bootStage === 'uci') {
      var o = parseOptionLine(line);
      if (o) { this.options[o.name] = o; this.order.push(o.name); }
      return;
    }
    if (line.indexOf('id name ') === 0) { this.version = line.substr(8); return; }

    if (line === 'uciok' && this.bootStage === 'uci') {
      if (this.h.onOptions) this.h.onOptions(this.options, this.order);
      // Nilai awal mesin = nilai default miliknya. Opsi yang mungkin tersisa dari sesi
      // sebelumnya (Activity dibuat ulang) tidak diketahui -> kosongkan agar dikirim ulang.
      this.engineVals = {};
      this.bootStage = 'warm';
      if (this.netPath) this._send('setoption name EvalFile value ' + this.netPath);
      // Pemanasan: memaksa Stockfish memverifikasi jaringan NNUE sekarang.
      this._send('position startpos');
      this._send('go depth 1');
      return;
    }

    if (t0 === 'info') {
      if (!this.cur || this.cur.raw && this.cur.type === 'console') return;
      if (this.state !== 'searching' && this.state !== 'stopping') return;
      var info = parseInfo(line);
      if (this.h.onInfo && (info.pv || info.string !== undefined || info.depth !== undefined)) this.h.onInfo(this.cur, info);
      return;
    }

    if (t0 === 'bestmove') {
      var p = line.split(/\s+/);
      var mv = p[1], ponder = p[3];
      if (this.bootStage === 'warm') {
        this.bootStage = '';
        this._setState('idle');
        var cb = this._netCb; this._netCb = null;
        if (cb) cb(true);
        if (this.h.onReady) this.h.onReady();
        this.pump();
        return;
      }
      var done = this.cur; this.cur = null; this.wantStop = false;
      this._setState('idle');
      if (done && this.h.onBestMove) this.h.onBestMove(done, mv, ponder, !!done.cancelled);
      this.pump();
      return;
    }
  };

  // Perintah ketikan pengguna dari konsol. Mengembalikan teks penolakan atau null bila diterima.
  Controller.prototype.userCommand = function (cmd) {
    cmd = cmd.trim();
    if (!cmd) return null;
    var w = cmd.split(/\s+/);
    if (w[0] === 'quit') return tr('Command "quit" is not allowed: Stockfish cannot be restarted inside this app. Just close the app.');
    if (!CONSOLE_OK[w[0]]) return tr('Command "{c}" is not supported in the console (allowed: {l}).', { c: w[0], l: Object.keys(CONSOLE_OK).join(', ') });
    if (w[0] === 'stop') { this.stop(); return null; }
    if (w[0] === 'go') {
      if (w.indexOf('perft') >= 0) return tr('"go perft" is not supported in the console.');
      if (this.state !== 'idle') return tr('The engine is busy. Type "stop" first.');
      this.search({ type: 'console', raw: cmd });
      return null;
    }
    if (this.state !== 'idle') {
      if (w[0] === 'isready' || w[0] === 'd' || w[0] === 'eval' || w[0] === 'uci' || w[0] === 'compiler') {
        // aman dikirim kapan saja kecuali saat boot
        if (this.state === 'booting') return tr('The engine is loading.');
        this._send(cmd); return null;
      }
      return tr('The engine is searching. Type "stop" first, then try again.');
    }
    if (w[0] === 'setoption') {
      var m = /^setoption\s+name\s+(.+?)(?:\s+value\s+(.*))?$/.exec(cmd);
      if (m && this.options[m[1]] && m[2] !== undefined) this.engineVals[m[1]] = m[2];
      else this.engineVals = {};   // tak tentu: paksa sinkron ulang
    }
    this._send(cmd);
    return null;
  };

  Controller.prototype.engineClosed = function () {
    this._setState('dead');
    if (this.h.onFatal) this.h.onFatal(tr('Engine stopped.'));
  };

  var api = { Controller: Controller, parseInfo: parseInfo, parseOptionLine: parseOptionLine };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UciEngine = api;
})(typeof self !== 'undefined' ? self : this);
