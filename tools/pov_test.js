// Sudut pandang pengguna: sisi bawah papan = pengguna. Skor, panah, dan status mengikuti.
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
  await page.click('#bFlip');
  await page.waitForFunction(() => document.querySelector('#evalBig').textContent.startsWith('−'), null, { timeout: 4000 }).catch(() => {});
  const f = await read();
  check('papan dibalik (Anda hitam): skor putih unggul tampil negatif (' + f.big + ')', f.big.startsWith('−'));
  check('baris Live Analysis ikut sudut pandang Anda (' + f.sc + ')', /^−/.test(f.sc || ''));
  check('status "(lawan)" saat giliran putih (' + f.st + ')', /\(opponent\)/.test(f.st));
  check('panah merah = perkiraan balasan lawan (' + f.arrow + ')', f.arrow === '#e0584f');
  if (errs.length) { console.log(errs.join('\n')); fail++; }
  check('tidak ada error JS', errs.length === 0);
  await b.close(); process.exit(fail ? 1 : 0);
})();
