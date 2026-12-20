// Animasi gerak bidak: ada saat langkah/maju/mundur, tidak untuk lompatan jauh, mati bila dimatikan, papan akhir benar.
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext()).newPage(); let fail = 0;
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForTimeout(500);
  const nAnim = () => page.evaluate(() => document.getAnimations().filter(a=>a.effect&&a.effect.target&&a.effect.target.classList&&a.effect.target.classList.contains('pc')).length);
  const check = (ok, msg) => { console.log((ok ? 'OK   ' : 'GAGAL') + ' ' + msg); if (!ok) fail++; };
  const pcAt = sq => page.evaluate(s => { const e = document.querySelector('#board [data-sq="' + s + '"] .pc:not(.pc-out)'); return e ? e.className : null; }, sq);
  await page.click('[data-tab=moves]');
  await page.fill('#manualMove', 'e4 e5 Nf3 Nc6');
  await page.click('#bAddMove');
  await page.waitForTimeout(900);
  // maju/mundur satu langkah
  await page.click('#bPrev'); const a1 = await nAnim(); await page.waitForTimeout(700);
  check(a1 > 0, 'mundur satu langkah menganimasikan bidak (' + a1 + ' animasi)');
  check((await nAnim()) === 0, 'animasi selesai & dibersihkan');
  await page.click('#bNext'); const a2 = await nAnim(); await page.waitForTimeout(700);
  check(a2 > 0, 'maju satu langkah menganimasikan bidak');
  // lompatan jauh
  await page.click('#bStart'); const a3 = await nAnim(); await page.waitForTimeout(700);
  check(a3 === 0, 'lompat ke awal (4 langkah) tidak dianimasikan');
  await page.click('#bEnd'); await page.waitForTimeout(700);
  // papan akhir: Nf3 di f3 (sq 21), Nc6 di c6 (sq 42)
  check(!!(await pcAt(21)) && !!(await pcAt(42)) && !(await pcAt(6)), 'papan akhir benar setelah animasi');
  // makan: tangkap lalu cek salinan memudar dibersihkan
  await page.fill('#manualMove', 'Bb5 a6 Bxc6 dxc6'); await page.click('#bAddMove'); await page.waitForTimeout(1500);
  await page.click('#bPrev'); await page.waitForTimeout(100); await page.click('#bNext');
  await page.waitForTimeout(900);
  check((await page.locator('#board .pc-out').count()) === 0, 'salinan bidak dimakan dibersihkan');
  check((await page.locator('#board .pc').count()) === 30, 'jumlah bidak benar (30)');
  // klik cepat berkali-kali tanpa error
  for (let i = 0; i < 10; i++) { await page.click('#bPrev'); await page.click('#bNext'); }
  await page.waitForTimeout(900);
  check((await page.locator('#board .pc').count()) === 30 && (await page.locator('#board .pc-out').count()) === 0, 'navigasi cepat tidak merusak papan');
  // dimatikan lewat pengaturan (tab Mesin)
  await page.click('[data-tab=engine]'); await page.waitForTimeout(200);
  await page.evaluate(() => { const f = [...document.querySelectorAll('.field')].find(e => /Piece move animation|Animasi gerak bidak/.test(e.textContent)); const i = f.querySelector('input[type=checkbox]'); i.checked = false; i.dispatchEvent(new Event('change')); });
  await page.click('[data-tab=moves]'); await page.waitForTimeout(200);
  await page.click('#bPrev'); const a4 = await nAnim(); await page.waitForTimeout(500);
  check(a4 === 0, 'animasi mati saat sakelar dimatikan');
  if (errs.length) { console.log(errs.join('\n')); fail++; }
  await b.close(); process.exit(fail ? 1 : 0);
})();
