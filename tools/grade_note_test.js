const { chromium } = require('playwright'); const path = require('path');
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 412, height: 860 } })).newPage();
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html')); await page.waitForTimeout(800);
  await page.click('[data-tab=moves]'); await page.fill('#manualMove', 'e4 e5 Nf3 Nc6'); await page.click('#bAddMove'); await page.click('[data-tab=analysis]');
  let t = ''; for (let i = 0; i < 30 && !t; i++) { await page.waitForTimeout(300); t = await page.evaluate(() => { const n = document.querySelector('#coachCard'); return n && !n.hidden ? n.textContent : ''; }); }
  console.log((t ? 'OK   ' : 'GAGAL') + ' kartu Coach di atas papan: ' + t); await b.close(); process.exit(t ? 0 : 1);
})();
