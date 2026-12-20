// Tombol Float & Papan Baru ada di tab Pengaturan; angka Evaluation Bar muat dan bertanda menang/kalah.
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 392, height: 851 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForFunction(() => /^[+−]/.test(document.querySelector('#evalBig').textContent), null, { timeout: 8000 });
  // 1. Float
  check('tidak ada tombol FLOAT melayang di header', await page.evaluate(() => !document.querySelector('#top #bFloat')));
  check('tombol Float tersembunyi di tab Analisis (tab lain)', await page.evaluate(() => document.querySelector('#bFloat').offsetParent === null));
  await page.click('[data-tab=engine]');
  check('tombol Float tampil di tab Pengaturan', await page.isVisible('#bFloat'));
  const fb = await page.evaluate(() => document.querySelector('#bFloat').getBoundingClientRect().height);
  check('tombol Float besar (tinggi ' + Math.round(fb) + ' px)', fb >= 56);
  await page.click('#bFloat');
  check('klik Float memanggil Android.openFloat', await page.evaluate(() => window.__floatOpened === 1));
  // 2. Papan Baru
  check('tombol Papan Baru tidak lagi di tab Langkah', await page.evaluate(() => !document.querySelector('#tab-moves #bNew')));
  check('tombol Papan Baru tampil di Pengaturan', await page.isVisible('#bNew'));
  const gap = await page.evaluate(() => document.querySelector('#bNew').getBoundingClientRect().top - document.querySelector('#bFloat').getBoundingClientRect().bottom);
  check('jarak aman antar tombol (' + Math.round(gap) + ' px)', gap >= 14);
  await page.click('[data-tab=moves]'); await page.fill('#manualMove', 'e4'); await page.click('#bAddMove'); await page.waitForTimeout(500);
  check('ada 1 langkah', await page.evaluate(() => document.querySelectorAll('#movelist .mv').length === 1));
  await page.click('[data-tab=engine]'); await page.click('#bNew'); await page.waitForTimeout(500);
  check('Papan Baru: langkah kosong dalam satu ketukan', await page.evaluate(() => document.querySelectorAll('#movelist .mv').length === 0));
  // 3. Evaluation bar
  await page.evaluate(() => { window.__d = 1; });
  await page.click('[data-tab=analysis]');
  await page.waitForFunction(() => (document.querySelector('#evalW').textContent || document.querySelector('#evalB').textContent), null, { timeout: 8000 }).catch(async () => { console.log(JSON.stringify(await page.evaluate(() => [document.querySelector('#evalBig').textContent, document.querySelector('#sumInfo').textContent, document.querySelector('#engStatus').textContent, window.__sent.slice(-8)]))); });
  const m = await page.evaluate(() => { const bar = document.querySelector('#evalbar').getBoundingClientRect(), W = document.querySelector('#evalW'), B = document.querySelector('#evalB');
    const t = (W.textContent || B.textContent); const e = (W.textContent ? W : B);
    return { barW: bar.width, text: t, fs: e.style.fontSize, sw: e.scrollWidth, cw: e.clientWidth, board: document.querySelector('#boardWrap').getBoundingClientRect(), bar };});
  check('bar tidak menyusut (lebar ' + m.barW + ')', m.barW >= 25.5);
  check('angka bar bertanda +/− atau 0 (' + m.text + ')', /^[+−]?(\d+(\.\d)?|M\d+)$/.test(m.text));
  check('angka muat di bar (scrollWidth ' + m.sw + ' ≤ clientWidth ' + m.cw + ')', m.sw <= m.cw + 1);
  check('papan + bar tidak melebihi layar', m.board.right + 12 <= 392);
  // tanda mengikuti sudut pandang: jalankan format langsung lewat putar papan
  const before = await page.evaluate(() => (document.querySelector('#evalW').textContent || document.querySelector('#evalB').textContent));
  await page.click('#bFlip'); await page.waitForTimeout(900);
  await page.waitForFunction(() => (document.querySelector('#evalW').textContent || document.querySelector('#evalB').textContent), null, { timeout: 8000 }).catch(async () => { console.log('DUMP', JSON.stringify(await page.evaluate(() => [document.querySelector('#evalBig').textContent, document.querySelector('#sumInfo').textContent, document.querySelector('#evalW').textContent, document.querySelector('#evalB').textContent, window.__sent.slice(-8)]))); });
  const after = await page.evaluate(() => (document.querySelector('#evalW').textContent || document.querySelector('#evalB').textContent));
  const num = t => t.replace(/^[+−]/, ''), sg = t => t[0] === '+' ? 1 : t[0] === '−' ? -1 : 0;
  check('papan dibalik: angka sama, tanda berbalik (' + before + ' → ' + after + ')', num(before) === num(after) && (sg(before) === 0 || sg(before) === -sg(after)));
  if (errs.length) console.log(errs.join('\n'));
  check('tidak ada error JS', errs.length === 0);
  await b.close(); process.exit(fail ? 1 : 0);
})();
