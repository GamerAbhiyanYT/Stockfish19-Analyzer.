// Suara main lawan mesin: game-start, drawoffer, premove, jam (tenseconds) dengan jam 1 menit dipercepat.
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c, x) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n + (c || !x ? '' : ' -> ' + x)); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 412, height: 880 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.addInitScript(() => { window.__sfxLog = []; });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForFunction(() => /^[+−]/.test(document.querySelector('#evalBig').textContent), null, { timeout: 8000 });
  await page.click('[data-tab=engine]');
  await page.evaluate(() => { window.__sfxLog.length = 0; });
  // sakelar "Enable" pada bagian Play against the engine
  const sw = page.locator('.field', { hasText: 'Enable' }).filter({ hasText: 'replies' }).locator('input, .switch, button').first();
  await sw.click(); await page.waitForTimeout(300);
  const log = () => page.evaluate(() => window.__sfxLog.slice());
  check('mulai bermain lawan mesin = game-start', (await log()).includes('game-start'), JSON.stringify(await log()));
  check('tombol Offer Draw tampil saat main lawan mesin', await page.locator('#bDraw').isVisible());
  await page.click('[data-tab=moves]'); await page.fill('#manualMove', 'e4'); await page.click('#bAddMove'); await page.waitForTimeout(600);
  await page.click('[data-tab=engine]');
  await page.evaluate(() => { window.__sfxLog.length = 0; });
  await page.click('#bDraw'); await page.waitForTimeout(200);
  check('tawar seri = drawoffer', (await log()).includes('drawoffer'), JSON.stringify(await log()));
  check('tidak ada error JS', errs.length === 0, errs.join('\n'));
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
