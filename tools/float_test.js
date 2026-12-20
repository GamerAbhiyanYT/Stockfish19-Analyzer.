// Mode jendela float (?float=1): antarmuka aplikasi yang sama, class "float", papan dapat dimainkan,
// analisis mesin tampil, dan tata letak muat di jendela kecil tanpa gulir horizontal.
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };
(async () => {
  const b = await chromium.launch();
  for (const [w, h] of [[380, 640], [300, 420], [400, 700]]) {
    const page = await (await b.newContext({ viewport: { width: w, height: h } })).newPage();
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
    await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html') + '?float=1');
    await page.waitForTimeout(900);
    check(w + 'x' + h + ': class float aktif', await page.evaluate(() => document.documentElement.classList.contains('float')));
    const bb = await page.locator('#board').boundingBox();
    check(w + 'x' + h + ': papan persegi & muat (' + Math.round(bb.width) + 'x' + Math.round(bb.height) + ')', Math.abs(bb.width - bb.height) < 2 && bb.width <= w && bb.height <= h);
    check(w + 'x' + h + ': tanpa gulir horizontal', await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    check(w + 'x' + h + ': tab Analisis/Langkah/Mesin/Konsol ada', (await page.locator('#tabs button').count()) === 4);
    // mainkan e2-e4 dengan ketukan
    const tap = async (sq) => { const r = await page.locator('#board [data-sq="' + sq + '"]').boundingBox(); await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2); await page.waitForTimeout(60); };
    await tap(12); await tap(28); await page.waitForTimeout(500);
    check(w + 'x' + h + ': langkah e4 dimainkan', await page.evaluate(() => !!document.querySelector('#board [data-sq="28"] .pc')));
    check(w + 'x' + h + ': Live Analysis menampilkan baris (' + (await page.locator('#lines').innerText()).slice(0, 30).replace(/\n/g, ' ') + ')', (await page.locator('#lines').innerText()).length > 0);
    check(w + 'x' + h + ': tidak ada error JS', errs.length === 0);
    if (errs.length) console.log(errs.join('\n'));
    await page.close();
  }
  // mode biasa tidak terpengaruh
  const page = await (await b.newContext({ viewport: { width: 380, height: 640 } })).newPage();
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForTimeout(600);
  check('mode biasa: tanpa class float', !(await page.evaluate(() => document.documentElement.classList.contains('float'))));
  await b.close(); process.exit(fail ? 1 : 0);
})();
