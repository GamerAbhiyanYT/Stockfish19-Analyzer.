// Uji aturan catur (chess.js) memakai nilai perft baku (Chess Programming Wiki).
// Jalankan:  node tools/perft_test.js
const path = require('path');
const C = require(path.join(__dirname, '..', 'app/src/main/assets/www/chess.js'));

const suites = [
  ['startpos', C.START_FEN, [20, 400, 8902, 197281]],
  ['kiwipete', 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['posisi 3', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['posisi 4', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467, 422333]],
  ['posisi 4 (cermin)', 'r2q1rk1/pP1p2pp/Q4n2/bbp1p3/Np6/1B3NBn/pPPP1PPP/R3K2R b KQ - 0 1', [6, 264, 9467, 422333]],
  ['posisi 5', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
  ['posisi 6', 'r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', [46, 2079, 89890]],
];

let fail = 0;
for (const [name, fen, expect] of suites) {
  const pos = C.Position.fromFen(fen);
  if (pos.fen() !== fen) { console.log('FEN round-trip BEDA:', name, '\n ', pos.fen(), '\n ', fen); fail++; }
  expect.forEach((n, i) => {
    const t0 = Date.now();
    const got = pos.perft(i + 1);
    const ok = got === n;
    if (!ok) fail++;
    console.log(`${ok ? 'OK  ' : 'GAGAL'} ${name} depth ${i + 1}: ${got}${ok ? '' : ' (seharusnya ' + n + ')'}  ${Date.now() - t0}ms`);
  });
}

// SAN, status permainan, PGN
function playSan(g, sans) {
  for (const s of sans) {
    const legal = g.pos.legalMoves();
    const m = legal.find(x => g.pos.san(x, legal) === s);
    if (!m) throw new Error('langkah tidak ditemukan: ' + s);
    g.play(m);
  }
}
function check(name, cond) { console.log((cond ? 'OK   ' : 'GAGAL') + ' ' + name); if (!cond) fail++; }

let g = new C.Game();
playSan(g, ['f3', 'e5', 'g4', 'Qh4#']);
check('skakmat terdeteksi (fool\'s mate)', g.status() && g.status().result === '0-1' && g.status().reason === 'Checkmate');

g = new C.Game();
playSan(g, ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7']);
check('rokade O-O dimainkan', g.pos.fen().startsWith('r1bqk2r/1pppbppp/p1n2n2/4p3/B3P3/5N2/PPPP1PPP/RNBQ1RK1'));
check('PGN berisi langkah', /1\. e4 e5 2\. Nf3 Nc6 3\. Bb5 a6 4\. Ba4 Nf6 5\. O-O Be7/.test(g.pgn()));

g = new C.Game('4k3/8/8/8/8/8/4K3/R6R w - - 0 1');
let l = g.pos.legalMoves(), names = l.map(m => g.pos.san(m, l));
check('SAN disambiguasi file: Rad1 dan Rhd1', names.includes('Rad1') && names.includes('Rhd1') && !names.includes('Rd1'));
g = new C.Game('R7/7k/8/8/8/8/4K3/R7 w - - 0 1');
l = g.pos.legalMoves(); names = l.map(m => g.pos.san(m, l));
check('SAN disambiguasi rank: R1a4 dan R8a4', names.includes('R1a4') && names.includes('R8a4'));
g = new C.Game('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');
l = g.pos.legalMoves(); names = l.map(m => g.pos.san(m, l));
check('SAN: O-O dan O-O-O ada', names.includes('O-O') && names.includes('O-O-O'));

g = new C.Game('r3k3/1P6/8/8/8/8/8/R3K2R w KQq - 0 1');
const l2 = g.pos.legalMoves(), n2 = l2.map(m => g.pos.san(m, l2));
check('SAN: promosi dengan skak/tangkap (bxa8=Q+, b8=Q+)', n2.includes('bxa8=Q+') && n2.includes('b8=Q+'));

g = new C.Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
check('stalemate terdeteksi', g.status() && g.status().reason.indexOf('stalemate') >= 0);

g = new C.Game();
playSan(g, ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1', 'Ng8']);
check('pengulangan 3x terdeteksi', g.status() && g.status().reason.indexOf('repetition') >= 0);

g = new C.Game();
playSan(g, ['e4', 'e5', 'Nf3']);
g.goto(1);
check('goto(1) -> giliran hitam', g.pos.turn === 1 && g.index === 1);
playSan(g, ['c5']);
check('main di tengah riwayat memotong masa depan', g.moves.length === 2 && g.moves[1].san === 'c5');

// Rentetan FEN buruk harus melempar error, bukan menghasilkan papan rusak.
for (const bad of ['', 'abc', '8/8/8/8/8/8/8/8 w - - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN w KQkq - 0 1']) {
  let threw = false;
  try { C.Position.fromFen(bad); } catch (e) { threw = true; }
  check('FEN buruk ditolak: "' + bad + '"', threw);
}

console.log(fail ? `\n${fail} GAGAL` : '\nSEMUA LULUS');
process.exit(fail ? 1 : 0);
