// Membuat assets/www/puzzles.js dari permainan mesin lawan mesin. Butuh biner Stockfish 19.
//   node tools/gen_puzzles.js /path/ke/stockfish [jumlah] [menit]
const { spawn } = require('child_process'); const fs = require('fs'); const path = require('path');
const C = require('../app/src/main/assets/www/chess.js');
const [bin, want = 200, minutes = 20] = process.argv.slice(2);
const OUT = path.join(__dirname, '../app/src/main/assets/www/puzzles.js');
const sf = spawn(bin, [], { cwd: path.dirname(bin) });
let buf = '', waiter = null, lines = [];
sf.stdout.on('data', d => { buf += d; const ls = buf.split('\n'); buf = ls.pop(); for (const l of ls) { lines.push(l); if (waiter && l.startsWith(waiter.tok)) { const w = waiter; waiter = null; const r = lines; lines = []; w.res(r); } } });
const cmd = c => sf.stdin.write(c + '\n');
const until = tok => new Promise(res => { waiter = { tok, res }; });
async function analyse(fen, depth, mpv) {
  cmd('setoption name MultiPV value ' + mpv); cmd('position fen ' + fen); const p = until('bestmove'); cmd('go depth ' + depth);
  const out = await p, res = [];
  for (const l of out) { const m = /^info .*?depth \d+ .*?multipv (\d+) score (cp|mate) (-?\d+)(?! (lower|upper)bound).*? pv (.+)$/.exec(l); if (m) res[m[1] - 1] = { mate: m[2] === 'mate' ? +m[3] : null, cp: m[2] === 'mate' ? (m[3] > 0 ? 30000 - m[3] : -30000 - m[3]) : +m[3], pv: m[5].trim().split(' ') }; }
  return res;
}
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
// Langkah solver harus satu-satunya yang menang.
function unique(a) {
  if (!a[0]) return false; if (!a[1]) return false;
  if (a[0].mate > 0) return !(a[1].mate > 0);
  return a[0].cp >= 200 && a[1].cp <= 80 && a[0].cp - a[1].cp >= 200;
}
const VAL = [0, 1, 3, 3, 5, 9, 0];
async function build(fen, prevCapSq) {
  let pos = C.Position.fromFen(fen);
  let a = await analyse(fen, 14, 2);
  if (!unique(a) || (a[0].mate > 4)) return null;
  const first = pos.parseUci(a[0].pv[0]);
  if (first.to === prevCapSq) return null;                                   // rekaptur biasa bukan teka-teki
  const shallow = await analyse(fen, 4, 1);
  const isMate = a[0].mate > 0, moves = []; let p = fen, cur = a;
  for (let k = 0; k < 3; k++) {
    const P = C.Position.fromFen(p); const mv = cur[0].pv[0]; moves.push(mv); P.make(P.parseUci(mv));
    if (P.legalMoves().length === 0) break;
    const reply = cur[0].pv[1]; if (!reply) break;
    const R = P.parseUci(reply); if (!R) break; P.make(R); p = P.fen();
    const next = await analyse(p, 14, 2);
    if (!next[0] || !next[1] || !unique(next)) break;
    if (!isMate && k >= 1) break;
    moves.push(reply); cur = next;
  }
  if (moves.length % 2 === 0) moves.pop();
  if (isMate) { const P = C.Position.fromFen(fen); moves.forEach(u => P.make(P.parseUci(u))); if (!(P.inCheck() && !P.legalMoves().length)) return null; }
  const plies = (moves.length + 1) / 2;
  const cap = pos.board[first.to], mover = pos.board[first.from];
  const q = C.Position.fromFen(fen); q.make(first); const check = q.inCheck();
  let rating = 600 + 280 * (plies - 1);
  if (!shallow[0] || shallow[0].pv[0] !== moves[0]) rating += 400;
  if (!cap && !check) rating += 250;
  if (cap && VAL[C.typeOf(cap)] < VAL[C.typeOf(mover)]) rating += 150;
  if (q.legalMoves().some(m => m.to === first.to) && VAL[C.typeOf(mover)] > VAL[C.typeOf(cap || 0)]) rating += 200;
  const theme = isMate ? 'mate' + plies : (cap && plies === 1 ? 'capture' : 'tactic');
  return { fen, moves, rating, theme };
}
(async () => {
  const net = fs.readdirSync(path.dirname(bin)).find(f => f.endsWith('.nnue'));
  cmd('uci'); await until('uciok'); if (net) cmd('setoption name EvalFile value ' + net); cmd('setoption name Hash value 64'); cmd('isready'); await until('readyok');
  const out = [], seen = new Set(), t0 = Date.now(), byTheme = {};
  while (out.length < +want && Date.now() - t0 < minutes * 60000) {
    const P = C.Position.fromFen(C.START_FEN); let prevCap = -1, used = 0; const skill = 2 + Math.floor(rnd() * 9);
    for (let ply = 0; ply < 140 && used < 4; ply++) {
      const legal = P.legalMoves(); if (!legal.length || P.half > 80) break;
      const fen = P.fen();
      if (ply > 10) {
        const s = await analyse(fen, 9, 2);
        if (unique(s)) {
          const z = await build(fen, prevCap), key = fen.split(' ')[0];
          if (z && !seen.has(key) && (byTheme[z.theme] || 0) < want * 0.45) { seen.add(key); out.push(z); byTheme[z.theme] = (byTheme[z.theme] || 0) + 1; used++; fs.writeFileSync(OUT, '// Dibuat oleh tools/gen_puzzles.js (Stockfish 19). Jangan disunting manual.\nwindow.PUZZLES = ' + JSON.stringify(out) + ';\n'); }
        }
      }
      let m;
      if (ply < 8 || rnd() < 0.08) m = legal[Math.floor(rnd() * legal.length)];
      else { cmd('setoption name Skill Level value ' + skill); const a = await analyse(fen, 6, 1); cmd('setoption name Skill Level value 20'); m = a[0] && P.parseUci(a[0].pv[0]); if (!m) break; }
      prevCap = P.board[m.to] ? m.to : -1; P.make(m);
    }
    console.log(out.length, JSON.stringify(byTheme));
  }
  sf.kill();
})();
