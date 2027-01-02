// Sisi bawah papan = pengguna: panah dan status mengikuti. Angka skor dan bar evaluasi selalu dari sudut Putih.
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 412, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForFunction(() => document.querySelectorAll('#arrows g').length >= 1 && /^[+−]/.test(document.querySelector('#evalBig').textContent), null, { timeout: 6000 });
  const read = () => page.evaluate(() => ({ big: document.querySelector('#evalBig').textContent, st: document.querySelector('#status').textContent,
    arrow: (document.querySelector('#arrows g path') || {}).getAttribute ? document.querySelector('#arrows g path').getAttribute('stroke') : null,
    sc: (document.querySelector('#lines .line .sc') || {}).textContent }));
  const a = await read();
  check('putih di bawah, giliran putih: skor positif dari sudut putih (' + a.big + ')', a.big.startsWith('+'));
  check('status "(Anda)" (' + a.st + ')', /\(you\)/.test(a.st));
  check('panah hijau untuk saran Anda (' + a.arrow + ')', a.arrow === '#3fb27f');
  // Bar: bagian berwarna putih = porsi Putih; di bawah saat Putih di bawah, di atas saat papan dibalik.
  const bar = () => page.evaluate(() => { const r = s => document.querySelector(s).getBoundingClientRect(), b = r('#evalbar'), f = r('#evalFill'), n = r('#evalW');
    return { share: f.height / b.height, whiteAtBottom: Math.abs(f.bottom - b.bottom) < 3, num: document.querySelector('#evalW').textContent, numInWhite: n.top + n.height / 2 > f.top && n.top + n.height / 2 < f.bottom }; });
  await page.waitForTimeout(600);
  const n1 = await bar();
  check('bar normal: Putih di bawah, porsi > 50%, angka + di bagian putih (' + n1.share.toFixed(2) + ' ' + n1.num + ')', n1.whiteAtBottom && n1.share > .5 && /^\+/.test(n1.num) && n1.numInWhite);
  await page.click('#bFlip');
  await page.waitForFunction(() => /opponent/.test(document.querySelector('#status').textContent), null, { timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(900);
  const f = await read(), n2 = await bar();
  check('bar dibalik: Putih di atas, porsi tetap milik Putih, angka tetap + (' + n2.share.toFixed(2) + ' ' + n2.num + ')', !n2.whiteAtBottom && n2.share > .5 && /^\+/.test(n2.num) && n2.numInWhite);
  check('papan dibalik: skor Putih unggul tetap positif (' + f.big + ')', f.big.startsWith('+'));
  check('baris Live Analysis tetap dari sudut Putih (' + f.sc + ')', /^\+/.test(f.sc || ''));
  check('status "(lawan)" saat giliran putih (' + f.st + ')', /\(opponent\)/.test(f.st));
  check('panah merah = perkiraan balasan lawan (' + f.arrow + ')', f.arrow === '#e0584f');
  if (errs.length) { console.log(errs.join('\n')); fail++; }
  check('tidak ada error JS', errs.length === 0);
  await b.close(); process.exit(fail ? 1 : 0);
})();
