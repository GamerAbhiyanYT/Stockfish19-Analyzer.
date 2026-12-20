/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 *
 * Aturan catur: FEN, langkah legal, SAN, status permainan.
 * Diuji dengan perft (lihat tools/perft_test.js).
 */
(function (root) {
  'use strict';
  function T(s, p) { var f = root && root.tr; if (f) return f(s, p); return p ? s.replace(/\{(\w+)\}/g, function (m, k) { return p[k]; }) : s; }

  // Potongan: 1..6 = P N B R Q K ; putih = +0, hitam = +8. 0 = kosong.
  var P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  var LETTER = ' PNBRQK';
  var START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

  // flag langkah
  var F_CAP = 1, F_EP = 2, F_DOUBLE = 4, F_OO = 8, F_OOO = 16;

  function sqName(s) { return 'abcdefgh'[s & 7] + ((s >> 3) + 1); }
  function sqFrom(name) { return (name.charCodeAt(1) - 49) * 8 + (name.charCodeAt(0) - 97); }
  function colorOf(p) { return p >> 3; }
  function typeOf(p) { return p & 7; }

  var KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
  var KING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  var DIAG = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  var ORTH = [[1, 0], [0, 1], [-1, 0], [0, -1]];

  function Position() {
    this.board = new Array(64).fill(0);
    this.turn = 0;      // 0 putih, 1 hitam
    this.castle = 0;    // 1=K 2=Q 4=k 8=q
    this.ep = -1;       // kotak tujuan en passant, atau -1
    this.half = 0;
    this.full = 1;
  }

  Position.fromFen = function (fen) {
    var parts = String(fen).trim().split(/\s+/);
    if (parts.length < 4) throw new Error(T('Incomplete FEN'));
    var pos = new Position();
    var rows = parts[0].split('/');
    if (rows.length !== 8) throw new Error(T('FEN: must have 8 rows'));
    var kings = [0, 0];
    for (var r = 0; r < 8; r++) {
      var file = 0, row = rows[r];
      for (var i = 0; i < row.length; i++) {
        var ch = row[i];
        if (ch >= '1' && ch <= '8') { file += +ch; continue; }
        var idx = 'pnbrqk'.indexOf(ch.toLowerCase());
        if (idx < 0 || file > 7) throw new Error(T('FEN: invalid character'));
        var col = ch === ch.toUpperCase() ? 0 : 8;
        pos.board[(7 - r) * 8 + file] = (idx + 1) | col;
        if (idx === 5) kings[col >> 3]++;
        file++;
      }
      if (file !== 8) throw new Error(T('FEN: row {n} does not contain 8 squares', { n: r + 1 }));
    }
    if (kings[0] !== 1 || kings[1] !== 1) throw new Error(T('FEN: each side must have exactly one king'));
    if (parts[1] !== 'w' && parts[1] !== 'b') throw new Error(T('FEN: side to move must be w or b'));
    pos.turn = parts[1] === 'w' ? 0 : 1;
    pos.castle = 0;
    if (parts[2].indexOf('K') >= 0) pos.castle |= 1;
    if (parts[2].indexOf('Q') >= 0) pos.castle |= 2;
    if (parts[2].indexOf('k') >= 0) pos.castle |= 4;
    if (parts[2].indexOf('q') >= 0) pos.castle |= 8;
    pos.ep = parts[3] === '-' ? -1 : sqFrom(parts[3]);
    pos.half = parts[4] !== undefined ? (parseInt(parts[4], 10) || 0) : 0;
    pos.full = parts[5] !== undefined ? (parseInt(parts[5], 10) || 1) : 1;
    pos._sanitizeCastling();
    // Raja pihak yang tidak jalan tidak boleh sedang diskak.
    if (pos._attacked(pos._kingSq(1 - pos.turn), pos.turn)) throw new Error(T('FEN: illegal position (the opponent’s king is in check)'));
    return pos;
  };

  Position.prototype._sanitizeCastling = function () {
    var b = this.board;
    if (b[4] !== (K | 0)) this.castle &= ~3;
    if (b[60] !== (K | 8)) this.castle &= ~12;
    if (b[7] !== (R | 0)) this.castle &= ~1;
    if (b[0] !== (R | 0)) this.castle &= ~2;
    if (b[63] !== (R | 8)) this.castle &= ~4;
    if (b[56] !== (R | 8)) this.castle &= ~8;
  };

  Position.prototype.clone = function () {
    var p = new Position();
    p.board = this.board.slice();
    p.turn = this.turn; p.castle = this.castle; p.ep = this.ep; p.half = this.half; p.full = this.full;
    return p;
  };

  Position.prototype.fen = function () {
    var out = [];
    for (var r = 7; r >= 0; r--) {
      var s = '', empty = 0;
      for (var f = 0; f < 8; f++) {
        var p = this.board[r * 8 + f];
        if (!p) { empty++; continue; }
        if (empty) { s += empty; empty = 0; }
        var ch = LETTER[typeOf(p)];
        s += colorOf(p) ? ch.toLowerCase() : ch;
      }
      if (empty) s += empty;
      out.push(s);
    }
    var c = '';
    if (this.castle & 1) c += 'K';
    if (this.castle & 2) c += 'Q';
    if (this.castle & 4) c += 'k';
    if (this.castle & 8) c += 'q';
    return out.join('/') + ' ' + (this.turn ? 'b' : 'w') + ' ' + (c || '-') + ' ' +
      (this.ep < 0 ? '-' : sqName(this.ep)) + ' ' + this.half + ' ' + this.full;
  };

  Position.prototype._kingSq = function (color) {
    var k = K | (color << 3);
    for (var i = 0; i < 64; i++) if (this.board[i] === k) return i;
    return -1;
  };

  // Apakah kotak sq diserang oleh pihak 'by'?
  Position.prototype._attacked = function (sq, by) {
    var b = this.board, f = sq & 7, r = sq >> 3, i, d, nf, nr, p, col = by << 3;
    // pion
    var pr = r + (by ? 1 : -1);
    if (pr >= 0 && pr < 8) {
      if (f > 0 && b[pr * 8 + f - 1] === (P | col)) return true;
      if (f < 7 && b[pr * 8 + f + 1] === (P | col)) return true;
    }
    for (i = 0; i < 8; i++) {
      nf = f + KNIGHT[i][0]; nr = r + KNIGHT[i][1];
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && b[nr * 8 + nf] === (N | col)) return true;
      nf = f + KING[i][0]; nr = r + KING[i][1];
      if (nf >= 0 && nf < 8 && nr >= 0 && nr < 8 && b[nr * 8 + nf] === (K | col)) return true;
    }
    for (d = 0; d < 4; d++) {
      nf = f + DIAG[d][0]; nr = r + DIAG[d][1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        p = b[nr * 8 + nf];
        if (p) { if (p === (B | col) || p === (Q | col)) return true; break; }
        nf += DIAG[d][0]; nr += DIAG[d][1];
      }
      nf = f + ORTH[d][0]; nr = r + ORTH[d][1];
      while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
        p = b[nr * 8 + nf];
        if (p) { if (p === (R | col) || p === (Q | col)) return true; break; }
        nf += ORTH[d][0]; nr += ORTH[d][1];
      }
    }
    return false;
  };

  Position.prototype.inCheck = function () {
    return this._attacked(this._kingSq(this.turn), 1 - this.turn);
  };

  function mv(from, to, piece, captured, promo, flags) {
    return { from: from, to: to, piece: piece, captured: captured, promo: promo, flags: flags };
  }

  Position.prototype._pseudo = function () {
    var b = this.board, us = this.turn, them = 1 - us, moves = [], sq, p, t, f, r, i, d, nf, nr, to, q;
    for (sq = 0; sq < 64; sq++) {
      p = b[sq];
      if (!p || colorOf(p) !== us) continue;
      t = typeOf(p); f = sq & 7; r = sq >> 3;
      if (t === P) {
        var dir = us ? -1 : 1, startRank = us ? 6 : 1, promoRank = us ? 0 : 7;
        nr = r + dir;
        if (nr < 0 || nr > 7) continue;
        to = nr * 8 + f;
        if (!b[to]) {
          if (nr === promoRank) { for (q = Q; q >= N; q--) moves.push(mv(sq, to, p, 0, q, 0)); }
          else {
            moves.push(mv(sq, to, p, 0, 0, 0));
            if (r === startRank && !b[to + dir * 8]) moves.push(mv(sq, to + dir * 8, p, 0, 0, F_DOUBLE));
          }
        }
        for (d = -1; d <= 1; d += 2) {
          nf = f + d;
          if (nf < 0 || nf > 7) continue;
          to = nr * 8 + nf;
          var cp = b[to];
          if (cp && colorOf(cp) === them) {
            if (nr === promoRank) { for (q = Q; q >= N; q--) moves.push(mv(sq, to, p, cp, q, F_CAP)); }
            else moves.push(mv(sq, to, p, cp, 0, F_CAP));
          } else if (!cp && to === this.ep) {
            moves.push(mv(sq, to, p, P | (them << 3), 0, F_CAP | F_EP));
          }
        }
      } else if (t === N || t === K) {
        var deltas = t === N ? KNIGHT : KING;
        for (i = 0; i < 8; i++) {
          nf = f + deltas[i][0]; nr = r + deltas[i][1];
          if (nf < 0 || nf > 7 || nr < 0 || nr > 7) continue;
          to = nr * 8 + nf;
          var tp = b[to];
          if (!tp) moves.push(mv(sq, to, p, 0, 0, 0));
          else if (colorOf(tp) === them) moves.push(mv(sq, to, p, tp, 0, F_CAP));
        }
        if (t === K) {
          var base = us ? 56 : 0;
          if (sq === base + 4) {
            if ((this.castle & (us ? 4 : 1)) && !b[base + 5] && !b[base + 6] &&
              !this._attacked(base + 4, them) && !this._attacked(base + 5, them) && !this._attacked(base + 6, them))
              moves.push(mv(sq, base + 6, p, 0, 0, F_OO));
            if ((this.castle & (us ? 8 : 2)) && !b[base + 3] && !b[base + 2] && !b[base + 1] &&
              !this._attacked(base + 4, them) && !this._attacked(base + 3, them) && !this._attacked(base + 2, them))
              moves.push(mv(sq, base + 2, p, 0, 0, F_OOO));
          }
        }
      } else {
        var dirs = t === B ? DIAG : t === R ? ORTH : DIAG.concat(ORTH);
        for (d = 0; d < dirs.length; d++) {
          nf = f + dirs[d][0]; nr = r + dirs[d][1];
          while (nf >= 0 && nf < 8 && nr >= 0 && nr < 8) {
            to = nr * 8 + nf;
            var xp = b[to];
            if (!xp) moves.push(mv(sq, to, p, 0, 0, 0));
            else { if (colorOf(xp) === them) moves.push(mv(sq, to, p, xp, 0, F_CAP)); break; }
            nf += dirs[d][0]; nr += dirs[d][1];
          }
        }
      }
    }
    return moves;
  };

  // Jalankan langkah (tanpa cek legalitas). Mengembalikan catatan untuk undo.
  Position.prototype.make = function (m) {
    var b = this.board, us = this.turn;
    var u = { castle: this.castle, ep: this.ep, half: this.half, full: this.full };
    b[m.from] = 0;
    if (m.flags & F_EP) b[m.to + (us ? 8 : -8)] = 0;
    b[m.to] = m.promo ? (m.promo | (us << 3)) : m.piece;
    if (m.flags & F_OO) { b[m.to - 1] = b[m.to + 1]; b[m.to + 1] = 0; }
    if (m.flags & F_OOO) { b[m.to + 1] = b[m.to - 2]; b[m.to - 2] = 0; }
    // hak rokade
    if (typeOf(m.piece) === K) this.castle &= us ? ~12 : ~3;
    if (m.from === 0 || m.to === 0) this.castle &= ~2;
    if (m.from === 7 || m.to === 7) this.castle &= ~1;
    if (m.from === 56 || m.to === 56) this.castle &= ~8;
    if (m.from === 63 || m.to === 63) this.castle &= ~4;
    this.ep = (m.flags & F_DOUBLE) ? (m.from + m.to) >> 1 : -1;
    this.half = (typeOf(m.piece) === P || (m.flags & F_CAP)) ? 0 : this.half + 1;
    if (us) this.full++;
    this.turn = 1 - us;
    return u;
  };

  Position.prototype.unmake = function (m, u) {
    var b = this.board, us = 1 - this.turn;
    this.turn = us;
    b[m.from] = m.piece;
    b[m.to] = 0;
    if (m.flags & F_EP) b[m.to + (us ? 8 : -8)] = m.captured;
    else if (m.flags & F_CAP) b[m.to] = m.captured;
    if (m.flags & F_OO) { b[m.to + 1] = b[m.to - 1]; b[m.to - 1] = 0; }
    if (m.flags & F_OOO) { b[m.to - 2] = b[m.to + 1]; b[m.to + 1] = 0; }
    this.castle = u.castle; this.ep = u.ep; this.half = u.half; this.full = u.full;
  };

  Position.prototype.legalMoves = function () {
    var ps = this._pseudo(), out = [], us = this.turn, i, m, u, k;
    for (i = 0; i < ps.length; i++) {
      m = ps[i];
      u = this.make(m);
      k = this._kingSq(us);
      if (!this._attacked(k, 1 - us)) out.push(m);
      this.unmake(m, u);
    }
    return out;
  };

  Position.prototype.moveUci = function (m) {
    return sqName(m.from) + sqName(m.to) + (m.promo ? LETTER[m.promo].toLowerCase() : '');
  };

  // Cari langkah legal dari string UCI ("e2e4", "e7e8q"). null bila ilegal.
  Position.prototype.parseUci = function (s, legal) {
    if (!s || s.length < 4) return null;
    var from = sqFrom(s.substr(0, 2)), to = sqFrom(s.substr(2, 2));
    var promo = s.length > 4 ? 'pnbrqk'.indexOf(s[4]) + 1 : 0;
    var list = legal || this.legalMoves();
    for (var i = 0; i < list.length; i++) {
      var m = list[i];
      if (m.from === from && m.to === to && (m.promo || 0) === promo) return m;
    }
    return null;
  };

  Position.prototype.san = function (m, legal) {
    var t = typeOf(m.piece), s = '';
    if (m.flags & F_OO) s = 'O-O';
    else if (m.flags & F_OOO) s = 'O-O-O';
    else {
      if (t === P) {
        if (m.flags & F_CAP) s += 'abcdefgh'[m.from & 7] + 'x';
      } else {
        s += LETTER[t];
        var list = legal || this.legalMoves(), sameFile = false, sameRank = false, ambiguous = false;
        for (var i = 0; i < list.length; i++) {
          var o = list[i];
          if (o !== m && o.to === m.to && o.piece === m.piece && o.from !== m.from) {
            ambiguous = true;
            if ((o.from & 7) === (m.from & 7)) sameFile = true;
            if ((o.from >> 3) === (m.from >> 3)) sameRank = true;
          }
        }
        if (ambiguous) {
          if (!sameFile) s += 'abcdefgh'[m.from & 7];
          else if (!sameRank) s += (m.from >> 3) + 1;
          else s += sqName(m.from);
        }
        if (m.flags & F_CAP) s += 'x';
      }
      s += sqName(m.to);
      if (m.promo) s += '=' + LETTER[m.promo];
    }
    var u = this.make(m);
    if (this.inCheck()) s += this.legalMoves().length ? '+' : '#';
    this.unmake(m, u);
    return s;
  };

  Position.prototype.insufficientMaterial = function () {
    var minors = 0, i, p, t;
    for (i = 0; i < 64; i++) {
      p = this.board[i];
      if (!p) continue;
      t = typeOf(p);
      if (t === P || t === R || t === Q) return false;
      if (t === N || t === B) minors++;
    }
    return minors <= 1;
  };

  // Kunci pengulangan: papan + giliran + hak rokade + en passant (hanya bila bisa dimakan).
  Position.prototype.repKey = function () {
    var ep = '-';
    if (this.ep >= 0) {
      var ms = this.legalMoves();
      for (var i = 0; i < ms.length; i++) if (ms[i].flags & F_EP) { ep = sqName(this.ep); break; }
    }
    return this.fen().split(' ').slice(0, 3).join(' ') + ' ' + ep;
  };

  Position.prototype.perft = function (depth) {
    if (depth === 0) return 1;
    var ms = this.legalMoves();
    if (depth === 1) return ms.length;
    var n = 0;
    for (var i = 0; i < ms.length; i++) {
      var u = this.make(ms[i]);
      n += this.perft(depth - 1);
      this.unmake(ms[i], u);
    }
    return n;
  };

  /* ---------------- Game: riwayat langkah + status ---------------- */

  function Game(startFen) {
    this.reset(startFen || START_FEN);
  }

  Game.prototype.reset = function (fen) {
    this.startFen = fen;
    this.start = Position.fromFen(fen);   // lempar error bila FEN buruk
    this.pos = this.start.clone();
    this.moves = [];        // {uci, san, fen, from, to}
    this.index = 0;         // jumlah langkah yang berlaku (0..moves.length)
    this._keys = [this.pos.repKey()];
  };

  Game.prototype.positionAt = function (n) {
    var p = this.start.clone();
    for (var i = 0; i < n; i++) {
      var m = p.parseUci(this.moves[i].uci);
      p.make(m);
    }
    return p;
  };

  Game.prototype.goto = function (n) {
    n = Math.max(0, Math.min(this.moves.length, n));
    this.index = n;
    this.pos = this.positionAt(n);
  };

  // Mainkan langkah (objek langkah legal dari this.pos). Memotong masa depan bila perlu.
  Game.prototype.play = function (m) {
    if (this.index < this.moves.length) this.moves.length = this.index;
    var legal = this.pos.legalMoves();
    var san = this.pos.san(m, legal);
    var uci = this.pos.moveUci(m);
    this.pos.make(m);
    this.moves.push({ uci: uci, san: san, fen: this.pos.fen(), from: m.from, to: m.to });
    this.index = this.moves.length;
    return san;
  };

  Game.prototype.uciMoves = function (n) {
    var out = [];
    for (var i = 0; i < (n === undefined ? this.index : n); i++) out.push(this.moves[i].uci);
    return out;
  };

  // null bila permainan berlanjut; selain itu {over:true, result, reason}
  Game.prototype.status = function () {
    var p = this.pos, legal = p.legalMoves();
    if (!legal.length) {
      if (p.inCheck()) return { over: true, result: p.turn ? '1-0' : '0-1', reason: T('Checkmate') };
      return { over: true, result: '1/2-1/2', reason: T('Draw (stalemate)') };
    }
    if (p.insufficientMaterial()) return { over: true, result: '1/2-1/2', reason: T('Draw (insufficient material)') };
    if (p.half >= 100) return { over: true, result: '1/2-1/2', reason: T('Draw (50-move rule)') };
    var key = p.repKey(), count = 0;
    var q = this.start.clone(), keys = [q.repKey()];
    for (var i = 0; i < this.index; i++) { q.make(q.parseUci(this.moves[i].uci)); keys.push(q.repKey()); }
    for (var j = 0; j < keys.length; j++) if (keys[j] === key) count++;
    if (count >= 3) return { over: true, result: '1/2-1/2', reason: T('Draw (threefold repetition)') };
    return null;
  };

  Game.prototype.pgn = function (headers) {
    var h = headers || {}, out = '';
    var tags = { Event: 'Stockfish Analysis', Site: '?', Date: '????.??.??', Round: '-', White: '?', Black: '?', Result: '*' };
    for (var k in h) tags[k] = h[k];
    var st = this.status();
    if (st && !h.Result) tags.Result = st.result;
    if (this.startFen !== START_FEN) { tags.SetUp = '1'; tags.FEN = this.startFen; }
    for (var t in tags) out += '[' + t + ' "' + String(tags[t]).replace(/"/g, "'") + '"]\n';
    out += '\n';
    var num = this.start.full, white = this.start.turn === 0, line = '';
    for (var i = 0; i < this.moves.length; i++) {
      if (white) line += num + '. ';
      else if (i === 0) line += num + '... ';
      line += this.moves[i].san + ' ';
      if (!white) num++;
      white = !white;
    }
    return out + line + tags.Result + '\n';
  };

  var api = {
    Position: Position, Game: Game, START_FEN: START_FEN, sqName: sqName, sqFrom: sqFrom,
    colorOf: colorOf, typeOf: typeOf, P: P, N: N, B: B, R: R, Q: Q, K: K,
    F_CAP: F_CAP, F_EP: F_EP, F_OO: F_OO, F_OOO: F_OOO
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Chess = api;
})(typeof self !== 'undefined' ? self : this);
