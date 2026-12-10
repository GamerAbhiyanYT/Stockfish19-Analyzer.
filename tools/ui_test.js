// Uji UI end-to-end di Chromium dengan mesin palsu. Jalankan: node tools/ui_test.js
const { chromium } = require('playwright');
const path = require('path');
const root = path.join(__dirname, '..');
const out = process.env.SHOTS || '/tmp/ui_shots';
require('fs').mkdirSync(out, { recursive: true });
let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };

(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(root, 'app/src/main/assets/www/index.html'));

  await page.waitForFunction(() => document.querySelector('#engStatus').textContent.includes('siap'), null, { timeout: 5000 });
  check('mesin siap setelah handshake', true);
  check('versi mesin tampil', (await page.textContent('#engVersion')).includes('Stockfish 19'));
  check('32 bidak di papan awal', (await page.locator('.pc').count()) === 32);
  check('tidak ada deadlock mock di awal', !(await page.evaluate(() => window.__sent.some(c => c === '<<DEADLOCK>>'))));
  await page.screenshot({ path: out + '/1_awal.png' });

  // klik e2 lalu e4
  const board = await page.locator('#board').boundingBox();
  const sq = (f, r) => ({ x: board.x + (f + .5) * board.width / 8, y: board.y + (7 - r + .5) * board.height / 8 });
  async function tap(f, r) { const p = sq(f, r); await page.mouse.click(p.x, p.y); }
  await tap(4, 1);
  check('langkah legal e2 ditandai (2 titik)', (await page.locator('.sq.dest').count()) === 2);
  await tap(4, 3);
  check('e4 dimainkan', (await page.textContent('#movelist')).includes('e4'));
  check('status giliran hitam', (await page.textContent('#status')).includes('hitam'));

  // drag e7 -> e5
  const a = sq(4, 6), b = sq(4, 4);
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(a.x, a.y + 20, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
  check('drag e7-e5 dimainkan', (await page.textContent('#movelist')).includes('e5'));

  // analisis
  await page.click('#bAnalyze');
  await page.waitForSelector('.line .pv b', { timeout: 4000 });
  check('baris analisis muncul (MultiPV=3)', (await page.locator('.line').count()) === 3);
  check('PV dalam SAN (huruf langkah)', /[NBRQK]?[a-h][1-8]/.test(await page.textContent('.line .pv')));
  check('panah dirender', (await page.locator('#arrows g').count()) >= 1);
  check('layar dijaga menyala saat analisis', await page.evaluate(() => window.__awake === true));
  check('ringkasan depth tampil', /depth \d+/.test(await page.textContent('#sumInfo')));
  check('WDL tampil bila ada', await page.isVisible('#wdlBox'));
  await page.screenshot({ path: out + '/2_analisis.png' });

  // ubah MultiPV di tab Mesin tanpa deadlock
  await page.click('[data-tab=engine]');
  await page.screenshot({ path: out + '/3_mesin.png', fullPage: false });
  await page.evaluate(() => { const r = document.querySelector('#engineSettings input[type=range]'); r.value = 2; r.dispatchEvent(new Event('input')); r.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(500);
  await page.click('[data-tab=analysis]');
  await page.waitForTimeout(300);
  check('MultiPV 2 -> 2 baris', (await page.locator('.line').count()) === 2);
  check('tidak ada setoption saat mencari (no deadlock)', !(await page.evaluate(() => window.__sent.includes('<<DEADLOCK>>'))));
  const sentOpts = await page.evaluate(() => window.__sent.filter(c => c.startsWith('setoption') || c === 'stop' || c.startsWith('go')));
  check('urutan: stop sebelum setoption MultiPV 2', sentOpts.indexOf('stop') >= 0 && sentOpts.indexOf('setoption name MultiPV value 2') > sentOpts.lastIndexOf('stop', sentOpts.indexOf('setoption name MultiPV value 2')));

  // ketuk baris -> mainkan langkah
  const before = await page.locator('#movelist .mv').count();
  await page.click('.line >> nth=0');
  await page.waitForTimeout(100);
  check('ketuk baris memainkan langkah', (await page.locator('#movelist .mv').count()) === before + 1);

  // navigasi
  await page.click('#bStart');
  check('navigasi ke awal', (await page.textContent('#status')).includes('putih') && (await page.locator('#bPrev').isDisabled()));
  await page.click('#bEnd');

  // berhenti
  await page.click('#bAnalyze');
  await page.waitForTimeout(300);
  check('tombol kembali "Mulai analisis"', (await page.textContent('#bAnalyze')).includes('Mulai'));

  // konsol
  await page.click('[data-tab=console]');
  await page.fill('#conIn', 'd'); await page.press('#conIn', 'Enter');
  await page.fill('#conIn', 'quit'); await page.press('#conIn', 'Enter');
  await page.waitForTimeout(200);
  const log = await page.textContent('#conLog');
  check('konsol: perintah d terkirim & balasan tampil', log.includes('> d') && log.includes('Fen: x'));
  check('konsol: quit ditolak', log.includes('tidak diizinkan'));
  await page.screenshot({ path: out + '/4_konsol.png' });

  // main lawan mesin
  await page.click('[data-tab=engine]');
  await page.click('button:has-text("Papan baru")').catch(() => {});
  await page.click('[data-tab=moves]'); page.once('dialog', d => d.accept()); await page.click('#bNew');
  await page.click('[data-tab=engine]');
  await page.evaluate(() => { const sw = [...document.querySelectorAll('#engineSettings .field')].find(f => f.textContent.includes('Aktifkan')).querySelector('input'); sw.checked = true; sw.dispatchEvent(new Event('change')); });
  await page.waitForTimeout(200);
  await tap(4, 1); await tap(4, 3);
  await page.waitForFunction(() => document.querySelectorAll('#movelist .mv').length >= 2, null, { timeout: 4000 });
  check('mesin membalas langkah pemain', (await page.locator('#movelist .mv').count()) >= 2);
  const sent = await page.evaluate(() => window.__sent);
  check('pencarian main memakai movetime + Elo terbatas', sent.some(c => c.startsWith('go movetime')) && sent.includes('setoption name UCI_LimitStrength value true') && sent.some(c => c.startsWith('setoption name UCI_Elo value')));
  await page.click('[data-tab=moves]');
  await page.screenshot({ path: out + '/5_main.png' });

  // papan terbalik + FEN buruk
  await page.click('#bFlip');
  await page.evaluate(() => { window.__paste = 'bukan fen'; });
  page.once('dialog', d => d.accept());
  await page.click('#bPasteFen');
  await page.waitForTimeout(200);
  check('FEN buruk ditolak dengan toast', (await page.textContent('#toast')).includes('FEN tidak valid'));
  await page.evaluate(() => { window.__paste = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1'; });
  await page.click('#bPasteFen'); await page.waitForTimeout(200);
  check('FEN valid dimuat', (await page.textContent('#fenShow')).startsWith('4k3/8/8/8/8/8/4P3/4K3'));

  // layar kecil & lanskap
  await page.setViewportSize({ width: 360, height: 640 }); await page.waitForTimeout(150);
  await page.screenshot({ path: out + '/6_kecil.png' });
  await page.setViewportSize({ width: 860, height: 400 }); await page.waitForTimeout(150);
  await page.screenshot({ path: out + '/7_lanskap.png' });

  check('tidak ada error JS/console', errors.length === 0);
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSEMUA LULUS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
