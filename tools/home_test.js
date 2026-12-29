// Layar Main, lawan bot, riwayat, editor FEN, pindai gambar, teka-teki, belajar, profil, pengaturan, pembaruan.
const { chromium } = require('playwright'); const path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? 'OK    ' : 'GAGAL ') + m); if (!c) bad++; };
const SHOTS = process.env.UISHOT;
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 400, height: 860 } });
  page.setDefaultTimeout(8000);
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript(() => { window.__NOHOME = false; });
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.addInitScript(() => {
    window.__opened = [];
    window.Android.appBuild = () => 5; window.Android.openUrl = u => window.__opened.push(u);
    window.fetch = () => Promise.resolve({ ok: true, json: () => Promise.resolve({ tag_name: 'apk-build-9' }) });
  });
  await page.goto('file://' + path.join(__dirname, '../app/src/main/assets/www/index.html'));
  await page.waitForTimeout(1200);
  const vis = s => page.isVisible(s), shot = async n => { if (SHOTS) await page.screenshot({ path: SHOTS + '/' + n + '.png' }); };
  const home = async () => { while (!(await vis('#home.v-main'))) await page.evaluate(() => window.appBack()); };

  ok(await vis('#home.v-main') && await vis('#hmBots') && await vis('#mDaily') && await vis('#nav-settings'), 'layar Main tampil saat dibuka');
  await page.waitForSelector('#updDialog', { timeout: 6000 }).then(() => ok(true, 'pop up pembaruan muncul'), () => ok(false, 'pop up pembaruan muncul'));
  await shot('update');
  await page.click('#updDialog .u-cta');
  ok((await page.evaluate(() => window.__opened[0] || '')).endsWith('/releases/latest'), 'tombol unduh membuka rilis');
  ok(await vis('#mUpdate'), 'tanda pembaruan tetap ada di Main');
  await shot('main');

  await page.click('#hmBots');
  for (const id of ['sari', 'budi', 'dewi', 'arka']) ok(await vis('#bot-' + id), 'bot ' + id);
  await shot('bots');
  await page.click('#bot-budi'); await page.click('#botStart'); await page.waitForTimeout(600);
  ok(!(await vis('#home')) && await vis('#botBar'), 'permainan bot dimulai');
  ok(await page.evaluate(() => document.body.classList.contains('botgame')), 'bantuan disembunyikan');
  ok((await page.textContent('#clocks')).includes('10:00'), 'jam 10 menit');
  await page.click('[data-sq=e2]').catch(() => {});
  await page.evaluate(() => { document.querySelector('#manualMove').value = 'e4'; document.querySelector('#bAddMove').click(); });
  await page.waitForTimeout(2500);
  ok(await page.evaluate(() => window.AX.moveCount()) === 2, 'bot membalas langkah');
  await shot('game');

  await page.click('#bHome'); ok(await vis('#hmContinue'), 'kembali ke Main + Lanjutkan');
  await page.click('#hmHistory'); await page.click('#hSave');
  ok(await page.locator('.h-item').count() === 1, 'riwayat menyimpan satu permainan');
  await page.click('#hSave');
  ok(await page.locator('.h-item').count() === 1, 'tidak diduplikasi');
  ok(await page.evaluate(() => window.appBack() === true && window.appBack() === false), 'tombol kembali: riwayat -> Main -> keluar');

  await page.click('#hmEditor');
  await page.click('#edClear');
  ok(await page.isDisabled('#edAnalyze'), 'papan kosong ditolak');
  await page.click('[data-piece=wK]'); await page.click('#home [data-sq=e1]'); await page.click('[data-piece=bK]'); await page.click('#home [data-sq=e8]');
  await page.click('[data-piece=wR]'); await page.click('#home [data-sq=h1]');
  ok(await page.textContent('#edFen') === '4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'FEN benar dengan hak rokade');
  await shot('editor');

  // Pindai gambar: screenshot papan latihan dengan posisi yang diketahui, lalu baca kembali.
  await page.click('#home [data-piece=wQ]'); await page.click('#home [data-sq=d4]');
  await page.click('[data-piece=bN]'); await page.click('#home [data-sq=f6]');
  await page.click('[data-piece=bP]'); await page.click('#home [data-sq=a7]');
  await page.click('[data-piece=wP]'); await page.click('#home [data-sq=b2]');
  await page.click('[data-piece=wB]'); await page.click('#home [data-sq=c4]');
  const want = await page.textContent('#edFen');
  const png = await page.locator('#home .ed-board').screenshot();
  await page.click('#edClear'); await page.click('[data-seg=scan]');
  await page.setInputFiles('#edFile', { name: 'board.png', mimeType: 'image/png', buffer: png });
  await page.waitForFunction(() => /pieces read|could not/.test((document.querySelector('#scanInfo') || {}).textContent || ''), null, { timeout: 15000 }).catch(() => {});
  const got = await page.textContent('#edFen');
  ok(got.split(' ')[0] === want.split(' ')[0], 'pindai gambar membaca papan: ' + got);
  await page.click('#edAnalyze'); await page.waitForTimeout(500);
  ok((await page.evaluate(() => window.AX.currentFen())).split(' ')[0] === want.split(' ')[0], 'posisi editor dibuka di papan');
  ok(!(await page.evaluate(() => document.body.classList.contains('botgame'))), 'mode bot mati setelah papan baru');

  await page.click('#bHome'); await page.click('#hmReview');
  ok(!(await vis('#home')) && await vis('#board') && !(await vis('#hmPgn')), 'Game Review langsung ke papan');
  await page.click('#bImport'); await page.fill('#hmPgn', '[White "A"]\n[Black "B"]\n\n1.f3 e5 2.g4 Qh4# 0-1'); await page.click('#impGo');
  await page.waitForFunction(() => window.AXHome.history().some(e => e.white === 'A' && e.accuracy), null, { timeout: 60000 }).then(() => ok(true, 'review tersimpan dengan akurasi'), () => ok(false, 'review tersimpan dengan akurasi'));
  await shot('review');

  await home(); await page.click('#hmPuzzles');
  await shot('puzzle');
  const solve = async () => {
    for (let i = 0; i < 6; i++) {
      const u = await page.evaluate(() => { const z = window.Study.current(); return z.state === 'play' ? z.p.moves[z.step] : null; });
      if (!u) break;
      await page.click('#home [data-sq=' + u.slice(0, 2) + ']'); await page.click('#home [data-sq=' + u.slice(2, 4) + ']'); await page.waitForTimeout(800);
    }
    return page.textContent('#pzMsg');
  };
  ok((await solve()).includes('Solved'), 'teka-teki bisa diselesaikan');
  await page.click('#pzNext'); await page.click('#pz-mate'); ok((await solve()).includes('Solved'), 'teka-teki skakmat');
  if (await vis('#pz-brilliant')) { await page.click('#pz-brilliant'); ok((await solve()).includes('Solved'), 'teka-teki brilliant'); }

  await home(); await page.click('#hmLearn'); await shot('learn');
  await page.click('#lesson-pawn');
  for (let i = 0; i < 40 && await vis('#lsNext'); i++) {
    if (await page.isDisabled('#lsNext')) {
      const u = await page.evaluate(() => {
        const L = window.LESSONS.find(l => l.id === 'pawn'), text = document.querySelector('.l-text').textContent;
        const st = L.steps.find(s => s.text.includes(text)), p = window.Chess.Position.fromFen(st.fen);
        (st.demo || '').split(' ').filter(Boolean).forEach(x => p.make(window.Study.sanMove(p, x)));
        return p.moveUci(window.Study.sanMove(p, st.task));
      });
      await page.click('#home [data-sq=' + u.slice(0, 2) + ']'); await page.click('#home [data-sq=' + u.slice(2, 4) + ']');
    } else await page.click('#lsNext');
  }
  ok(await page.evaluate(() => !!window.AX.store.get('lessons', {}).pawn), 'pelajaran pion selesai');

  await home(); await page.click('#nav-profile'); await page.waitForTimeout(550);
  ok(await vis('#pName') && await vis('.p-accuracy') && await vis('.p-insights'), 'Profile menampilkan akurasi dan insight');
  ok(!(await vis('.p-link')), 'Profile tidak memiliki tombol History');
  await shot('profile');
  const nb = await page.locator('#home .u-nav').boundingBox(), y = nb.y + nb.height / 2;
  await page.mouse.move(nb.x + nb.width * 0.5, y); await page.mouse.down(); await page.mouse.move(nb.x + nb.width * 0.15, y, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(550);
  ok(await vis('#home.v-main'), 'tab bawah bisa digeser');
  await page.click('#nav-settings'); await page.waitForTimeout(550);
  ok(await vis('#sLiquid') && await vis('#sChat') && await vis('#sUpdates'), 'Settings hanya menampilkan pengaturan HomeScreen');
  ok(!(await vis('#sDepth')) && !(await vis('#sHash')), 'pengaturan Stockfish tidak tampil di Home Settings');
  await page.click('#sLiquid');
  ok(await page.evaluate(() => document.querySelector('#home').classList.contains('liquid-off')), 'toggle background liquid berfungsi');
  await shot('settings');
  await page.click('#sLang');
  ok((await page.textContent('#home h1')) === 'Pengaturan', 'bahasa Indonesia');
  await page.click('#nav-main'); await page.waitForTimeout(550); await shot('main_id');
  await page.click('#mAbout'); ok((await page.textContent('#home')).includes('build 5'), 'Tentang Aplikasi'); await shot('about');
  await page.evaluate(() => window.appBack());
  await page.evaluate(() => window.AXHome.hide());
  await page.click('#bEngine'); await page.waitForTimeout(400);
  ok(await vis('#engSheet .sh-box') && await vis('#engineSettings'), 'pengaturan mesin naik dari bawah');
  ok(!(await vis('#sectPlay')) && !(await vis('#langSel')), 'bahasa dan lawan mesin tidak ada di pengaturan mesin');
  await shot('sheet');
  await page.click('#shConsole'); await page.waitForTimeout(700);
  ok(await page.evaluate(() => { const r = document.querySelector('#tab-console').getBoundingClientRect(); return Math.abs(r.left) < 3 && r.width > 300; }) && (await page.textContent('#conLog')).includes('uciok'), 'konsol di sebelah kanan');
  await shot('console');
  await page.fill('#conIn', 'd'); await page.press('#conIn', 'Enter'); await page.waitForTimeout(300);
  ok((await page.textContent('#conLog')).includes('Fen'), 'perintah konsol jalan');
  ok(await page.evaluate(() => window.appBack()), 'tombol kembali menutup lembar'); await page.waitForTimeout(400);
  ok(!(await vis('#engSheet')), 'lembar tertutup');
  await home(); await page.click('#hmBots'); await page.click('#home [data-seg=skill]'); await page.fill('#botSkill', '7'); await page.click('#home [data-seg=depth]');
  await page.click('#botStart'); await page.evaluate(() => { document.querySelector('#manualMove').value = 'e4'; document.querySelector('#bAddMove').click(); }); await page.waitForTimeout(1500);
  ok(await page.evaluate(() => window.__sent.some(c => c === 'setoption name Skill Level value 7') && window.__sent.includes('go depth 12')), 'bot kustom memakai Skill Level dan depth');
  await home(); await page.click('#hmReview'); await page.click('#uiModal .u-cta');
  ok(await vis('#board') && !(await page.evaluate(() => document.body.classList.contains('botgame'))), 'Game Review saat bermain: akhiri lalu analisis');

  // Saat dimuat, papan tidak boleh terlihat sebelum layar Main siap.
  const p2 = await b.newPage();
  await p2.addInitScript(() => { window.__NOHOME = false; });
  await p2.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await p2.route('**/ui.js', r => setTimeout(() => r.continue(), 800));
  await p2.goto('file://' + path.join(__dirname, '../app/src/main/assets/www/index.html'), { waitUntil: 'commit' });
  await p2.waitForSelector('#app', { state: 'attached' });
  ok(await p2.evaluate(() => getComputedStyle(document.querySelector('#app')).visibility === 'hidden'), 'papan tersembunyi selama memuat');
  await p2.waitForSelector('#home.v-main'); await p2.close();
  ok(errs.length === 0, 'tanpa galat JS ' + errs.join(' | '));
  await b.close(); process.exit(bad ? 1 : 0);
})();
