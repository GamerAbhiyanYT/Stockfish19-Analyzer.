// Ringkasan gaya Chess.com, suara sesuai jenis langkah (termasuk tombol ← →), posisi nama opening.
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c, extra) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n + (c || !extra ? '' : ' -> ' + extra)); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 412, height: Number(process.env.VH || 880) }, deviceScaleFactor: 2 })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.addInitScript(() => { window.__sfxLog = []; });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForFunction(() => /^[+−]/.test(document.querySelector('#evalBig').textContent), null, { timeout: 8000 });
  const loadPgn = async (pgn, fen) => {
    await page.click('[data-tab=moves]');
    await page.selectOption('#positionType', fen ? 'fen' : 'pgn'); await page.fill('#positionText', fen || pgn); await page.click('#bLoadText');
    await page.waitForTimeout(500);
    if (fen) { await page.fill('#manualMove', pgn); await page.click('#bAddMove'); await page.waitForTimeout(400); }
    await page.click('#bStart'); await page.waitForTimeout(200);
  };
  const walk = async (n) => {            // → n kali, kembalikan suara tiap langkah
    const out = [];
    for (let i = 0; i < n; i++) { await page.evaluate(() => { window.__sfxLog.length = 0; }); await page.click('#bNext'); await page.waitForTimeout(330); out.push(await page.evaluate(() => window.__sfxLog.slice())); }
    return out;
  };
  const back = async (n) => {
    const out = [];
    for (let i = 0; i < n; i++) { await page.evaluate(() => { window.__sfxLog.length = 0; }); await page.click('#bPrev'); await page.waitForTimeout(330); out.push(await page.evaluate(() => window.__sfxLog.slice())); }
    return out;
  };
  const J = x => JSON.stringify(x);

  // --- Skakmat dengan tangkapan (Scholar's mate)
  await loadPgn('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#');
  let fw = await walk(7);
  check('→ langkah biasa = move-self', J(fw[0]) === '["move-self"]' && J(fw[1]) === '["move-self"]', J(fw.slice(0, 2)));
  check('→ skakmat+tangkap = move-check lalu game-end', J(fw[6]) === '["move-check","game-end"]', J(fw[6]));
  let bw = await back(7);
  check('← memainkan suara langkah yang dibatalkan (skakmat dulu)', J(bw[0]) === '["move-check","game-end"]' && J(bw[1]) === '["move-self"]', J(bw.slice(0, 2)));

  // --- Rokade, tangkap, skak
  await loadPgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. O-O Bg4');
  fw = await walk(10);
  check('→ tangkapan = capture (Bxc6, dxc6)', J(fw[6]) === '["capture"]' && J(fw[7]) === '["capture"]', J(fw[6]) + J(fw[7]));
  check('→ rokade = castle (sebelumnya tidak pernah berbunyi)', J(fw[8]) === '["castle"]', J(fw[8]));
  check('→ langkah biasa setelah rokade = move-self', J(fw[9]) === '["move-self"]', J(fw[9]));
  bw = await back(2);
  check('← membatalkan Bg4 lalu rokade: move-self lalu castle', J(bw[0]) === '["move-self"]' && J(bw[1]) === '["castle"]', J(bw));

  // --- Skak dengan tangkapan memakai suara skak
  await loadPgn('1. e4 e5 2. Qh5 Nc6 3. Qxe5+');
  fw = await walk(5);
  check('→ tangkap sambil skak = move-check', J(fw[4]) === '["move-check"]', J(fw[4]));

  // --- Promosi
  await loadPgn('a8=Q', '8/P6k/8/8/8/8/8/K7 w - - 0 1');
  fw = await walk(1);
  check('→ promosi = promote', J(fw[0]) === '["promote"]', J(fw[0]));

  // --- Bermain manual (seret/ketuk) memakai logika yang sama
  await page.evaluate(() => { window.__sfxLog.length = 0; });
  await page.click('[data-tab=engine]'); await page.click('#bNew'); await page.waitForTimeout(400);
  check('Papan Baru = game-start', J(await page.evaluate(() => window.__sfxLog.slice())) === '["game-start"]', J(await page.evaluate(() => window.__sfxLog.slice())));
  await page.evaluate(() => { window.__sfxLog.length = 0; });
  const sq = async (f, t) => { const r = await page.evaluate(([f, t]) => { const bw = document.querySelector('#boardWrap').getBoundingClientRect(), s = bw.width / 8, flip = false; const pos = n => ({ x: bw.left + (n % 8 + .5) * s, y: bw.top + (7 - (n >> 3) + .5) * s }); return [pos(f), pos(t)]; }, [f, t]); await page.mouse.click(r[0].x, r[0].y); await page.waitForTimeout(80); await page.mouse.click(r[1].x, r[1].y); await page.waitForTimeout(350); };
  await sq(12, 28);                       // e2-e4
  check('langkah manual biasa = move-self', J(await page.evaluate(() => window.__sfxLog.slice())) === '["move-self"]', J(await page.evaluate(() => window.__sfxLog.slice())));

  // --- Langkah ilegal: pilih bidak lalu ketuk petak yang tidak boleh
  await page.evaluate(() => { window.__sfxLog.length = 0; });
  await sq(51, 51); await sq(51, 27);   // d7 dipilih, d4 bukan langkah legal
  check('petak ilegal = illegal', (await page.evaluate(() => window.__sfxLog.slice())).includes('illegal'), J(await page.evaluate(() => window.__sfxLog.slice())));

  // --- Nama opening: di ATAS papan, bukan di antara papan dan tombol, dan papan tidak bergeser
  const geo = () => page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(); return { o: r('#openingName'), b: r('#boardWrap'), st: r('#status'), c: r('#controls'), vis: !!document.querySelector('#openingName').textContent }; });
  await loadPgn('1. e4 c5'); await page.click('#bEnd'); await page.waitForTimeout(400); await page.click('[data-tab=analysis]');
  let g1 = await geo();
  check('opening tampil (Sicilian)', g1.vis && /Sicilian/.test(await page.textContent('#openingName')), await page.textContent('#openingName'));
  check('opening ada di atas papan (bukan di antara papan & tombol)', g1.o.bottom <= g1.b.top + 1 && g1.o.height >= 20, J([g1.o.bottom, g1.b.top]));
  check('opening tidak antara status dan tombol navigasi', !(g1.o.top > g1.st.bottom - 2 && g1.o.bottom < g1.c.top + 2));
  check('opening terbaca (lebar penuh, bukan terpotong)', g1.o.width > 250, String(g1.o.width));
  await page.click('#bStart'); await page.waitForTimeout(300);
  const g0 = await geo();
  check('papan tidak bergeser saat opening muncul/hilang', Math.abs(g0.b.top - g1.b.top) < 0.5 && Math.abs(g0.b.height - g1.b.height) < 0.5, J([g0.b.top, g1.b.top]));

  // --- Ringkasan permainan
  await loadPgn('1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Bxc6 dxc6 5. O-O f6 6. d4 exd4 7. Nxd4 c5 8. Nb3 Qxd1 9. Rxd1 Bg4');
  await page.click('[data-tab=analysis]'); await page.click('#bReview');
  await page.waitForFunction(() => document.querySelector('#reviewResults .review-report'), null, { timeout: 30000 });
  await page.waitForTimeout(600);
  const rep = await page.evaluate(() => {
    const q = s => document.querySelector(s), rows = [...document.querySelectorAll('.rc-row:not(.rc-head)')];
    const rc = e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; };
    const r0 = rows[0];
    const kids = r0 ? [...r0.children].map(e => e.className.split(' ')[0]) : [];
    const xs = r0 ? [...r0.children].map(e => e.getBoundingClientRect().x) : [];
    const dots = [...document.querySelectorAll('.eg-dot')].map(e => [e.getBoundingClientRect().width, e.getBoundingClientRect().height]);
    return { rows: rows.length, kids, xs, labels: rows.map(r => r.children[0].textContent), hasGraph: !!q('.eg-wrap svg path.eg-area'), graph: rc(q('.eg-wrap')), dots,
      cursor: q('.eg-cursor') && q('.eg-cursor').style.left, accs: [...document.querySelectorAll('.report-accuracy')].map(e => e.textContent), names: [...document.querySelectorAll('.report-player-name')].map(e => e.textContent),
      icons: rows.filter(r => r.querySelector('.rc-icon .feedback-icon, .rc-icon .rc-fallback')).length };
  });
  check('grafik ada (area putih SVG)', rep.hasGraph);
  check('tabel: 11 baris klasifikasi (+Forced bila ada)', rep.rows >= 11, String(rep.rows));
  check('tabel: urutan label Brilliant, Great, Tricky, Best, Excellent, Good, Book, Inaccuracy, Mistake, Miss, Blunder', J(rep.labels.slice(0, 11)) === J(['Brilliant', 'Great', 'Tricky', 'Best', 'Excellent', 'Good', 'Book', 'Inaccuracy', 'Mistake', 'Miss', 'Blunder']), J(rep.labels));
  check('tabel: 4 kolom label | putih | badge | hitam', J(rep.kids) === '["rc-label","rc-num","rc-icon","rc-num"]' && rep.xs[0] < rep.xs[1] && rep.xs[1] < rep.xs[2] && rep.xs[2] < rep.xs[3], J(rep.xs));
  check('tabel: setiap baris punya badge', rep.icons === rep.rows, rep.icons + '/' + rep.rows);
  check('titik grafik bulat (lebar = tinggi)', rep.dots.every(d => Math.abs(d[0] - d[1]) < 0.6), J(rep.dots.slice(0, 3)));
  check('akurasi & nama dua pemain', rep.accs.length === 2 && rep.names.length === 2, J([rep.accs, rep.names]));
  await page.screenshot({ path: process.env.SHOT || '/tmp/report.png', fullPage: false });
  if (process.env.SHOT2) { await page.waitForTimeout(1200); await page.locator('.review-report').screenshot({ path: process.env.SHOT2 }); }
  // kursor mengikuti posisi, ketuk grafik melompat
  await page.evaluate(() => document.querySelector('#bEnd').click()); await page.waitForTimeout(500);
  const c0 = await page.evaluate(() => document.querySelector('.eg-cursor').style.left);
  await page.evaluate(() => document.querySelector('#bPrev').click()); await page.waitForTimeout(500);
  const c1 = await page.evaluate(() => document.querySelector('.eg-cursor').style.left);
  check('garis posisi grafik ikut bergeser (' + c0 + ' → ' + c1 + ')', c0 !== c1);
  await page.evaluate(() => document.querySelector('.eg-wrap').scrollIntoView({ block: 'center' }));
  const gb = await page.evaluate(() => { const r = document.querySelector('.eg-wrap').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; });
  await page.mouse.click(gb[0] + gb[2] * 0.5, gb[1] + gb[3] / 2); await page.waitForTimeout(500);
  const idx = await page.evaluate(() => document.querySelector('#movelist .mv.cur, #movelist .mv.on, #movelist .mv.active') ? 1 : 0);
  const cur = await page.evaluate(() => parseFloat(document.querySelector('.eg-cursor').style.left));
  check('ketuk grafik di tengah → posisi ±50% (' + cur.toFixed(1) + '%)', cur > 40 && cur < 60);
  if (errs.length) console.log(errs.join('\n'));
  check('tidak ada error JS', errs.length === 0);
  await b.close(); process.exit(fail ? 1 : 0);
})();
