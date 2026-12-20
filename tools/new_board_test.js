// Papan Baru harus mereset instan walau window.confirm() tidak berfungsi (seperti WebView Android).
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext()).newPage(); let fail = 0;
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.addInitScript(() => { window.confirm = () => false; });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForTimeout(500);
  await page.click('[data-tab=moves]');
  await page.fill('#manualMove', 'e4 e5 Nf3 Nc6 Bb5 a6'); await page.click('#bAddMove');
  const n1 = await page.locator('#movelist .mv').count();
  await page.click('[data-tab=engine]'); await page.click('#bNew'); await page.waitForTimeout(400);
  const n2 = await page.locator('#movelist .mv').count();
  const st = await page.textContent('#status');
  const ok = n1 >= 6 && n2 === 0 && /White to move/.test(st);
  console.log((ok ? 'OK   ' : 'GAGAL') + ` Papan Baru reset instan (${n1} -> ${n2} langkah, status: ${st})`); if (!ok) fail++;
  if (errs.length) { console.log(errs.join('\n')); fail++; }
  await b.close(); process.exit(fail ? 1 : 0);
})();
