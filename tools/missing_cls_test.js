// Regresi: bila classification-v5.js hilang/rusak, Live Analysis + Suggestion Arrow TETAP muncul (+ toast jelas).
const { chromium } = require('playwright'); const path = require('path'); const root = path.join(__dirname, '..');
let fail = 0; const check = (n, c, x) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n + (c || !x ? '' : ' -> ' + x)); if (!c) fail++; };
(async () => {
  for (const mode of ['hilang', 'rusak']) {
    const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 412, height: 860 } })).newPage();
    await page.route('**/classification-v5.js', r => mode === 'hilang' ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: 'window.ClassificationV5 = { classify: function () { throw new Error("boom"); } };' }));
    await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
    await page.goto('file://' + path.join(root, 'app/src/main/assets/www/index.html'));
    await page.waitForTimeout(800);
    await page.click('[data-tab=moves]'); await page.fill('#manualMove', 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6'); await page.click('#bAddMove'); await page.click('[data-tab=analysis]');
    let ok = true;
    try { await page.waitForFunction(() => document.querySelectorAll('#lines .line .pv b').length >= 1 && document.querySelectorAll('#arrows g').length >= 1, null, { timeout: 4000 }); } catch (e) { ok = false; }
    check('klasifikasi ' + mode + ': baris analisis + panah tetap ada', ok);
    await b.close();
  }
  process.exit(fail ? 1 : 0);
})();
