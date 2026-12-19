// Membuat app/src/main/assets/www/openings.js dari file TSV (eco<TAB>name<TAB>pgn).
// Sumber: tools/openings_seed.tsv (daftar bawaan) + semua file *.tsv di tools/lichess/ bila ada
// (database Lichess chess-openings, CC0: a.tsv ... e.tsv). Kunci = 4 kolom pertama FEN, jadi
// transposisi langkah tetap dikenali. Baris yang tidak legal dilaporkan dan dilewati.
const fs = require('fs'), path = require('path');
const C = require('../app/src/main/assets/www/chess.js');
const dirs = [path.join(__dirname, 'openings_seed.tsv')];
const lich = path.join(__dirname, 'lichess');
if (fs.existsSync(lich)) fs.readdirSync(lich).filter(f => f.endsWith('.tsv')).sort().forEach(f => dirs.push(path.join(lich, f)));

function sanMove(pos, tok) {
  const want = tok.replace(/[+#!?]+$/, '');
  const legal = pos.legalMoves();
  for (const m of legal) if (pos.san(m, legal).replace(/[+#]+$/, '') === want) return m;
  return null;
}
const table = Object.create(null), bookMoves = Object.create(null); let ok = 0, bad = 0, total = 0;
for (const file of dirs) {
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, ln) => {
    if (!line.trim() || /^eco\t/i.test(line)) return;
    const [eco, name, pgn] = line.split('\t');
    if (!eco || !name || !pgn) return;
    total++;
    const toks = pgn.replace(/\{[^}]*\}/g, ' ').split(/\s+/).filter(t => t && !/^\d+\.(\.\.)?$/.test(t) && !/^\d+\.{1,3}/.test(t.replace(/^\d+\.{1,3}/, '')) || /^\d+\.{1,3}\S/.test(t))
      .map(t => t.replace(/^\d+\.{1,3}/, '')).filter(Boolean);
    let pos = C.Position.fromFen(C.START_FEN), good = true; const path_keys = [];
    for (const t of toks) {
      const m = sanMove(pos, t);
      if (!m) { good = false; console.error(`ILEGAL ${path.basename(file)}:${ln + 1} "${name}" pada "${t}"`); break; }
      const parentKey = pos.fen().split(' ').slice(0, 4).join(' ');
      (bookMoves[parentKey] || (bookMoves[parentKey] = [])).push(pos.moveUci(m));
      pos.make(m);
      path_keys.push(pos.fen().split(' ').slice(0, 4).join(' '));
    }
    if (!good) { bad++; return; }
    const key = pos.fen().split(' ').slice(0, 4).join(' ');
    const old = table[key];
    if (!old || toks.length >= old[2]) table[key] = [eco, name, toks.length];   // varian lebih panjang/terbaru menang
    ok++;
  });
}
const out = {}; Object.keys(table).forEach(k => { out[k] = [table[k][0], table[k][1]]; });
const dest = path.join(__dirname, '..', 'app/src/main/assets/www/openings.js');
fs.writeFileSync(dest, '// DIHASILKAN oleh tools/build_openings.js - jangan diedit manual.\nwindow.OPENINGS = ' + JSON.stringify(out) +
  ';\nwindow.OPENING_BOOK_MOVES = ' + JSON.stringify(bookMoves) + ';\n');
console.log(`openings.js: ${Object.keys(out).length} nama, ${Object.keys(bookMoves).length} posisi dengan kelanjutan buku, dari ${ok}/${total} baris (${bad} ilegal) -> ${path.relative(process.cwd(), dest)}`);
process.exit(bad ? 1 : 0);