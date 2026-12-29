// Navigasi bawah "liquid glass": ketuk, tahan, geser, dinding, pointercancel, papan ketik, gerak dikurangi.
const { chromium } = require('playwright'); const path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? 'OK    ' : 'GAGAL ') + m); if (!c) bad++; };
(async () => {
  const b = await chromium.launch();
  for (const width of [360, 412]) {
    const page = await b.newPage({ viewport: { width, height: 780 } });
    const errs = []; page.on('pageerror', e => errs.push(String(e)));
    await page.addInitScript(() => { window.__NOHOME = false; });
    await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
    await page.goto('file://' + path.join(__dirname, '../app/src/main/assets/www/index.html'));
    await page.waitForSelector('#home.v-main'); await page.waitForTimeout(300);
    console.log('--- lebar ' + width);
    await page.evaluate(() => {
      window.__nav = document.querySelector('.u-nav'); window.__opens = [];
      let last = 'v-main';
      new MutationObserver(() => { const c = document.querySelector('#home').classList[0]; if (c !== last) { last = c; window.__opens.push(c); } })
        .observe(document.querySelector('#home'), { attributes: true, attributeFilter: ['class'] });
      // Catat bentuk dan posisi lensa tiap frame.
      window.__rec = [];
      window.__measure = () => {
        const n = window.__nav.getBoundingClientRect(), l = document.querySelector('.u-lens');
        const r = l.getBoundingClientRect(), m = new DOMMatrix(getComputedStyle(l).transform);
        return { sx: m.a, sy: m.d, left: r.left - n.left, right: n.right - r.right, top: r.top - n.top, bottom: n.bottom - r.bottom, c: r.left + r.width / 2 };
      };
      (function f() { window.__rec.push(window.__measure()); requestAnimationFrame(f); })();
    });
    const box = await page.locator('.u-nav').boundingBox(), y = box.y + box.height / 2, T = (box.width - 12) / 3;
    const cx = i => box.x + 6 + T * (i + 0.5);
    const now = () => page.evaluate(() => window.__measure());
    const rec = () => page.evaluate(() => window.__rec.splice(0));
    const view = () => page.evaluate(() => document.querySelector('#home').classList[0]);
    const opens = () => page.evaluate(() => window.__opens.splice(0));
    const inBar = rows => rows.every(r => r.left >= 0.4 && r.right >= 0.4 && r.top >= 0.4 && r.bottom >= 0.4);
    const rested = async i => { const r = await now(); return Math.abs(r.c - cx(i)) < 1.5 && Math.abs(r.sx - 1) < 0.01 && Math.abs(r.sy - 1) < 0.01; };
    ok(await rested(0), 'diam: kapsul selebar satu tab di Main');

    // ketuk tiap tab
    for (const [i, v] of [[1, 'v-profile'], [2, 'v-settings'], [0, 'v-main']]) {
      await rec(); const t0 = Date.now();
      await page.mouse.click(cx(i), y);
      await page.waitForFunction(v => document.querySelector('#home').classList[0] === v, v, { polling: 'raf' });
      const ms = Date.now() - t0; await page.waitForTimeout(350);
      const rows = await rec();
      ok(ms >= 340 && ms < 650, 'ketuk ' + v + ' terbuka setelah animasi (' + ms + ' ms)');
      ok((await opens()).join() === v && await rested(i) && inBar(rows), 'sekali buka, lensa berhenti pas dan tetap di dalam bar');
      ok(Math.max(...rows.map(r => r.sx)) > 1.07 && Math.min(...rows.map(r => r.sy)) < 0.96, 'meregang lalu memantul');
    }
    ok(await page.evaluate(() => document.querySelector('.u-nav') === window.__nav && document.querySelectorAll('.u-nav').length === 1), 'nav dibuat sekali saja');

    // tahan lalu lepas
    await page.mouse.move(cx(2), y); await page.mouse.down(); await page.waitForTimeout(350);
    let r = await now();
    ok(Math.abs(r.sx - 0.8) < 0.02 && Math.abs(r.sy - 1.08) < 0.02 && Math.abs(r.c - cx(2)) < 2, 'ditahan: membulat (80% x 108%) di bawah jari');
    ok(await view() === 'v-main', 'halaman belum berganti saat ditahan');
    await page.mouse.up(); await page.waitForTimeout(750);
    ok(await view() === 'v-settings' && await rested(2) && (await opens()).length === 1, 'dilepas: Settings terbuka');

    // geser pelan: pusat lensa = jari, tab yang dilewati menyala
    await rec(); await page.mouse.move(cx(2), y); await page.mouse.down();
    let maxErr = 0;
    for (let px = cx(2) - 12; px >= cx(1); px -= 6) { await page.mouse.move(px, y); await page.waitForTimeout(30); r = await now(); maxErr = Math.max(maxErr, Math.abs(r.c - px)); }
    ok(maxErr < 4, 'geser pelan: lensa mengikuti jari (selisih ' + maxErr.toFixed(1) + ' px)');
    await page.mouse.move(cx(1), y); await page.waitForTimeout(250);
    const hot = await page.evaluate(() => [...document.querySelectorAll('.u-nav button')].map(x => getComputedStyle(x).color));
    ok(hot[1] === 'rgb(123, 240, 168)' && hot[2] !== hot[1] && await view() === 'v-settings', 'tab yang dilewati menyala, halaman belum berganti');
    r = await now(); ok(Math.abs(r.sx - 0.8) < 0.02, 'jari diam: kembali membulat');

    // lepas di antara dua tab
    await page.mouse.move(cx(1) - T * 0.3, y); await page.waitForTimeout(60); await page.mouse.up(); await page.waitForTimeout(750);
    ok(await view() === 'v-profile' && await rested(1), 'lepas di antara dua tab: tab terdekat (Profile)');
    await opens();

    // geser cepat
    await rec(); await page.mouse.move(cx(1), y); await page.mouse.down();
    await page.mouse.move(cx(2), y, { steps: 3 }); await page.mouse.move(cx(0), y, { steps: 4 }); await page.mouse.up(); await page.waitForTimeout(750);
    let rows = await rec();
    ok(await view() === 'v-main' && await rested(0) && (await opens()).join() === 'v-main' && inBar(rows), 'geser cepat: hanya Main yang dibuka');

    // dinding kiri dan kanan
    for (const [dir, i] of [[-1, 0], [1, 2]]) {
      await rec(); await page.mouse.move(cx(1), y); await page.mouse.down();
      const edge = dir < 0 ? box.x : box.x + box.width;
      await page.mouse.move(edge + dir * 60, y, { steps: 10 }); await page.waitForTimeout(300);
      r = await now(); const gap = dir < 0 ? r.left : r.right;
      ok(Math.abs(r.sx - 0.7) < 0.02 && Math.abs(r.sy - 1.12) < 0.02 && gap >= 0.4 && gap < 3, 'dinding ' + (dir < 0 ? 'kiri' : 'kanan') + ': memipih 70% x 112% dan menempel (' + gap.toFixed(1) + ' px)');
      await page.mouse.up(); await page.waitForTimeout(750);
      rows = await rec();
      ok(inBar(rows) && await rested(i), 'tidak pernah keluar bar, bentuk pulih');
    }
    await opens();

    // gerak < 8 px = ketukan
    await page.mouse.move(cx(1), y); await page.mouse.down(); await page.mouse.move(cx(1) + 6, y); await page.mouse.up(); await page.waitForTimeout(750);
    ok(await view() === 'v-profile' && (await opens()).length === 1, 'geser 6 px dianggap ketukan');

    // pointercancel
    await page.evaluate(([x, y]) => {
      const n = window.__nav, o = (t, x) => n.dispatchEvent(new PointerEvent(t, { pointerId: 7, clientX: x, clientY: y, bubbles: true, button: 0 }));
      o('pointerdown', x[0]); o('pointermove', x[1]); o('pointercancel', x[1]);
    }, [[cx(1), cx(2)], y]);
    await page.waitForTimeout(750);
    ok(await view() === 'v-profile' && await rested(1), 'pointercancel: kembali ke tab aktif');

    // papan ketik
    await page.focus('#nav-settings'); await page.keyboard.press('Enter'); await page.waitForTimeout(750);
    ok(await view() === 'v-settings' && await rested(2), 'tombol bisa dipakai dengan papan ketik');

    // kembali dari layar lain
    await page.mouse.click(cx(0), y); await page.waitForTimeout(600);
    await page.click('#hmBots'); ok(!(await page.isVisible('.u-nav')), 'nav disembunyikan di layar lain');
    await page.evaluate(() => window.appBack()); await page.waitForTimeout(150);
    ok(await page.isVisible('.u-nav') && await rested(0), 'muncul lagi di tempat yang benar');

    // gerak dikurangi
    await page.emulateMedia({ reducedMotion: 'reduce' }); await rec();
    await page.mouse.click(cx(2), y); await page.waitForTimeout(100);
    rows = await rec();
    ok(await view() === 'v-settings' && rows.every(q => Math.abs(q.sx - 1) < 0.01 && Math.abs(q.sy - 1) < 0.01), 'gerak dikurangi: langsung pindah tanpa regang');
    ok(errs.length === 0, 'tanpa galat JS ' + errs.join(' | '));
    await page.close();
  }
  await b.close(); process.exit(bad ? 1 : 0);
})();
