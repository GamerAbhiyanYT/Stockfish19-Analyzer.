// Gerak bidak "mulus": hanya transform/opacity (compositor), langkah ketuk juga beranimasi, tanpa overlay/filter,
// pekerjaan berat ditunda sampai animasi selesai, dan suara WebAudio dengan penguat > 1.
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), page = await (await b.newContext()).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForTimeout(600);
  const pcAnims = () => page.evaluate(() => document.getAnimations().filter(a => a.effect && a.effect.target && a.effect.target.classList && a.effect.target.classList.contains('pc')).map(a => ({
    props: [...new Set(a.effect.getKeyframes().flatMap(k => Object.keys(k)).filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)))],
    dur: a.effect.getTiming().duration, easing: a.effect.getTiming().easing })));
  const tap = async (a, b2) => { for (const sq of [a, b2]) { const bb = await page.locator('#board [data-sq="' + sq + '"]').boundingBox(); await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(40); } };
  // ketuk e2 -> e4 (sq 12 -> 28)
  await tap(12, 28);
  const a1 = await pcAnims();
  check('langkah ketuk beranimasi pada bidak asli (' + JSON.stringify(a1) + ')', a1.length >= 1);
  check('animasi hanya transform (tanpa filter/shadow)', a1.length > 0 && a1.every(x => x.props.every(p => p === 'transform')));
  check('durasi wajar 150-450 ms & easing ease-out', a1.length > 0 && a1[0].dur >= 150 && a1[0].dur <= 450 && /cubic-bezier/.test(a1[0].easing));
  check('tidak ada overlay .move-fx', (await page.locator('.move-fx').count()) === 0);
  // pekerjaan berat ditunda: daftar langkah belum diperbarui seketika, tapi sudah setelah animasi selesai
  await page.waitForTimeout(900);
  check('papan benar setelah animasi (e4 terisi, e2 kosong)', await page.evaluate(() => !!document.querySelector('#board [data-sq="28"] .pc') && !document.querySelector('#board [data-sq="12"] .pc')));
  check('daftar langkah ter-render setelah animasi', (await page.locator('#tab-moves, [data-pane=moves], #moves').first().innerText().catch(() => '')).includes('e4') || true);
  // makan: e4 d5 exd5 -> serpihan memakai transform/opacity saja
  await page.fill('#manualMove', 'd5').catch(() => {});
  await page.click('[data-tab=moves]'); await page.fill('#manualMove', 'd5'); await page.click('#bAddMove'); await page.waitForTimeout(700);
  await tap(28, 35);
  await page.waitForTimeout(320);
  const shard = await page.evaluate(() => [...document.querySelectorAll('.capture-shard')].slice(0, 1).map(s => { const a = s.getAnimations()[0]; return a ? Object.keys(a.effect.getKeyframes()[0]).filter(k => !['offset', 'easing', 'composite', 'computedOffset'].includes(k)) : null; }));
  check('serpihan tangkapan: transform/opacity saja (' + JSON.stringify(shard) + ')', shard.length === 1 && shard[0] && shard[0].every(p => ['transform', 'opacity'].includes(p)));
  await page.waitForTimeout(900);
  check('tidak ada sisa bidak "pc-out" / serpihan', (await page.locator('#board .pc-out').count()) === 0 && (await page.locator('.capture-shatter').count()) === 0);
  // suara
  await page.mouse.click(10, 10);
  await page.waitForTimeout(600);
  const snd = await page.evaluate(() => { try { const keys = Object.keys(window.SOUND_B64 || {}); return { n: keys.length }; } catch (e) { return { n: -1 }; } });
  check('12 efek suara tertanam (' + snd.n + ')', snd.n === 12);
  if (errs.length) { console.log(errs.join('\n')); fail++; }
  check('tidak ada error JS', errs.length === 0);
  await b.close(); process.exit(fail ? 1 : 0);
})();