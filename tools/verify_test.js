// Kesalahan berat dari evaluasi yang belum diverifikasi dalam tampil sementara sebagai Inaccuracy (pending);
// setelah kedua posisi diverifikasi, label penuh (Blunder) dipakai.
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext()).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.addInitScript(() => { window.__AXTEST = {}; });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForTimeout(500);
  await page.click('[data-tab=moves]');
  await page.fill('#manualMove', 'e4 e5 Nf3 f6'); await page.click('#bAddMove'); await page.waitForTimeout(300);
  const run = (deep) => page.evaluate((deep) => {
    const T = window.__AXTEST, c = T.cache();
    const put = (n, rec) => { c[T.keyAt(n)] = Object.assign({ pv: [], second: null, secondMove: null, done: true, deep: deep, terminal: false }, rec); };
    put(3, { depth: deep ? T.CLS.DEEP_OK + 2 : T.CLS.DEEP_OK - 1, best: 'b8c6', white: 30 });
    put(4, { depth: deep ? T.CLS.DEEP_OK + 2 : T.CLS.DEEP_OK - 1, best: 'g1f3', white: 600 });
    T.regradeAll();
    const g = T.grades()[3];
    return g && { cls: g.cls, pending: g.pending, verified: g.verified };
  }, deep);
  const g1 = await run(false), g2 = await run(true);
  check('belum diverifikasi: Inaccuracy + pending (' + JSON.stringify(g1) + ')', g1 && g1.cls === 'inaccuracy' && g1.pending);
  check('terverifikasi: Blunder (' + JSON.stringify(g2) + ')', g2 && g2.cls === 'blunder' && g2.verified);
  if (errs.length) { console.log(errs.join('\n')); fail++; }
  await b.close(); process.exit(fail ? 1 : 0);
})();