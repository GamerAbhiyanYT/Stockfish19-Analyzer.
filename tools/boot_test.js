const { chromium } = require('playwright'); const path = require('path'); let fail = 0;
const check = (n, c, x) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n + (c || !x ? '' : ' -> ' + x)); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 412, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForTimeout(1500);
  check('tidak ada error JS saat startup', errs.length === 0, errs.join(' | '));
  let ready = true; try { await page.waitForFunction(() => /^[+−M]/.test(document.querySelector('#evalBig').textContent), null, { timeout: 6000 }); } catch (e) { ready = false; }
  check('mesin siap dan menganalisis', ready);
  await b.close(); process.exit(fail ? 1 : 0);
})();
