// Uji regresi: Live Analysis + panah tidak boleh mati setelah banyak langkah, dan klasifikasi
// tidak boleh menggantikan Live Analysis. Jalankan: node tools/live_queue_test.js (butuh playwright)
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..');
let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(root, 'app/src/main/assets/www/index.html'));
  await page.waitForFunction(() => document.querySelector('#engStatus').textContent.includes('siap') ||
    document.querySelector('#engStatus').textContent.includes('Menganalisis'), null, { timeout: 5000 });

  const board = await page.locator('#board').boundingBox();
  const sq = (f, r) => ({ x: board.x + (f + .5) * board.width / 8, y: board.y + (7 - r + .5) * board.height / 8 });
  async function tap(f, r) { const p = sq(f, r); await page.mouse.click(p.x, p.y); }
  async function liveOk(label, ms = 2500) {
    try {
      await page.waitForFunction(() => document.querySelectorAll('#lines .line .pv b').length >= 1 && document.querySelectorAll('#arrows g').length >= 1,
        null, { timeout: ms });
      check(label + ': baris Live Analysis + panah ada', true);
    } catch (e) { check(label + ': baris Live Analysis + panah ada', false); }
  }

  // 20 ply sekaligus (Ruy Lopez)
  await page.click('[data-tab=moves]');
  await page.fill('#manualMove', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3 Nb8 d4 Nbd7');
  await page.click('#bAddMove');
  await page.click('[data-tab=analysis]');
  check('20 ply masuk', (await page.locator('#movelist .mv').count()) >= 20);
  await liveOk('setelah 20 ply');

  // beri waktu antrean klasifikasi berjalan; Live Analysis harus tetap hidup sesudahnya
  await page.waitForTimeout(6000);
  await liveOk('setelah klasifikasi berjalan');
  // backfill berjalan bergantian dengan Live Analysis; tunggu sampai sebagian besar ply bergrade
  let badges1 = 0;
  for (let t = 0; t < 70 && badges1 < 18; t++) { badges1 = await page.locator('#movelist .feedback-icon').count(); await page.waitForTimeout(1000); }
  check('badge klasifikasi muncul untuk banyak ply (' + badges1 + ')', badges1 >= 18);
  await liveOk('Live Analysis tetap hidup selama backfill');

  // permainkan langkah baru dengan cepat (seperti di video): c4 c6 Nc3 Qc7 ... lewat ketukan papan
  const seq = [[1, 0, 3, 1], [2, 7, 1, 6], [1, 2, 2, 1], [5, 7, 4, 7]];
  for (const [f1, r1, f2, r2] of seq) { await tap(f1, r1); await tap(f2, r2); await page.waitForTimeout(120); }
  await liveOk('sesudah 4 langkah cepat (ply ' + (await page.locator('#movelist .mv').count()) + ')');
  check('4 langkah ditambahkan (24 ply)', (await page.locator('#movelist .mv').count()) >= 24);

  // navigasi mundur/maju berulang
  for (let k = 0; k < 4; k++) { await page.click('#bPrev'); await page.waitForTimeout(80); }
  await liveOk('sesudah mundur 4x');
  for (let k = 0; k < 4; k++) { await page.click('#bNext'); await page.waitForTimeout(80); }
  await liveOk('sesudah maju 4x');
  await page.click('#bStart'); await liveOk('di posisi awal');
  await page.click('#bEnd'); await liveOk('kembali ke akhir');

  // Setelah antrean klasifikasi selesai, mesin harus kembali ke Live Analysis (go infinite) untuk posisi aktif
  let lastGo = '';
  for (let t = 0; t < 60; t++) {
    lastGo = await page.evaluate(() => [...window.__sent].reverse().find(c => c.startsWith('go')));
    if (lastGo === 'go infinite' || /^go depth \d+$/.test(lastGo)) break;
    await page.waitForTimeout(1000);
  }
  const state = await page.evaluate(() => ({ chip: document.querySelector('#engStatus').textContent, sum: document.querySelector('#sumInfo').textContent }));
  check('mesin kembali ke Live Analysis (go infinite): ' + lastGo, (lastGo === 'go infinite' || /^go depth \d+$/.test(lastGo)));
  check('ringkasan depth tampil: ' + state.sum, /depth \d+/.test(state.sum));
  const cls = await page.evaluate(() => window.__sent.filter(c => /^go depth \d+ movetime/.test(c)).length);
  check('pencarian klasifikasi berjalan (' + cls + 'x)', cls >= 1);
  check('tidak ada deadlock', !(await page.evaluate(() => window.__sent.includes('<<DEADLOCK>>'))));

  // klasifikasi nonaktif: Live Analysis tetap normal
  check('tidak ada error JS', errors.length === 0);
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSEMUA LULUS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
