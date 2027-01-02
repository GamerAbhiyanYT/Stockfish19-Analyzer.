// Layar Main, lawan bot, riwayat, editor FEN, pindai gambar, teka-teki, belajar, profil, pengaturan, pembaruan.
const { chromium } = require('playwright'); const path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? 'OK    ' : 'GAGAL ') + m); if (!c) bad++; };
const SHOTS = process.env.UISHOT;
(async () => {
  const b = await chromium.launch(); const page = await b.newPage({ viewport: { width: 400, height: 860 } });
  page.setDefaultTimeout(8000);
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript(() => { window.__NOHOME = false; });
  await page.addInitScript({ path: path.join(__dirname, "mock_android.js") });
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
  { const at = async q => { const r = await page.locator('.ed-sq[data-sq=' + q + ']').boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
    const drag = async (from, to) => { const a = await at(from), z = typeof to === 'string' ? await at(to) : to; await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(z.x, z.y, { steps: 6 }); await page.mouse.up(); };
    await drag('h1', 'h4');
    ok(await page.textContent('#edFen') === '4k3/8/8/8/7R/8/8/4K3 w - - 0 1', 'FEN Maker: bidak bisa diseret');
    await drag('h4', { x: 5, y: 5 });
    ok(await page.textContent('#edFen') === '4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'FEN Maker: seret keluar papan menghapus');
    await page.click('.ed-pick[data-piece=wR]'); await page.click('.ed-sq[data-sq=h1]');
    ok(await page.textContent('#edFen') === '4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'FEN Maker: ketuk tetap bekerja'); }
  await shot('editor');

  // Pindai gambar: screenshot papan latihan dengan posisi yang diketahui, lalu baca kembali.
  await page.click('#home [data-piece=wQ]'); await page.click('#home [data-sq=d4]');
  await page.click('[data-piece=bN]'); await page.click('#home [data-sq=f6]');
  await page.click('[data-piece=bP]'); await page.click('#home [data-sq=a7]');
  await page.click('[data-piece=wP]'); await page.click('#home [data-sq=b2]');
  await page.click('[data-piece=wB]'); await page.click('#home [data-sq=c4]');
  const want = await page.textContent('#edFen');
  const coords = () => page.evaluate(() => [...document.querySelectorAll('#home .ed-rank')].map(e => e.textContent).join('') + '/' + [...document.querySelectorAll('#home .ed-file')].map(e => e.textContent).join(''));
  ok(await coords() === '87654321/abcdefgh' && /White|Putih/.test(await page.textContent('#edOrient')), 'FEN Maker manual: koordinat, Putih di bawah');
  await page.click('.ed-flip');
  ok(await coords() === '12345678/hgfedcba' && /Black|Hitam/.test(await page.textContent('#edOrient')) && await page.textContent('#edFen') === want, 'FEN Maker manual: balik papan tidak mengubah FEN');
  await page.click('.ed-flip');
  const png = await page.locator('#home .ed-board').screenshot();
  await page.click('#edClear'); await page.click('[data-seg=scan]');
  await page.setInputFiles('#file', { name: 'board.png', mimeType: 'image/png', buffer: png });
  await page.waitForSelector('#h0');
  // Geser keempat sudut tepat ke tepi papan, lalu luruskan dan pindai.
  const cb = await page.locator('#home .crop canvas').first().boundingBox();
  const corners = [[cb.x + 1, cb.y + 1], [cb.x + cb.width - 1, cb.y + 1], [cb.x + cb.width - 1, cb.y + cb.height - 1], [cb.x + 1, cb.y + cb.height - 1]];
  for (let i = 0; i < 4; i++) {
    const h = await page.locator('#h' + i).boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await page.mouse.down(); await page.mouse.move(corners[i][0], corners[i][1], { steps: 6 }); await page.mouse.up();
  }
  await shot('crop');
  await page.click('#straight'); await page.click('#scan'); await page.waitForSelector('#result', { timeout: 15000 });
  const got = await page.textContent('#fenOut');
  ok(got.split(' ')[0] === want.split(' ')[0], 'pindai gambar membaca papan: ' + got + ' (mau ' + want + ')');
  await shot('result');
  const marks = () => page.evaluate(() => [...document.querySelectorAll('#result .xsq b')].map(e => e.textContent).join(''));
  const marks0 = await marks();
  await page.click('#flipBoard');
  ok((await marks()) !== marks0 && (await page.textContent('#fenOut')) !== got && /Black|Hitam/.test(await page.textContent('#orient')) && await page.locator('#side-w').count() === 0, 'Scan: satu tombol balik mengubah orientasi dan koordinat');
  await page.click('#flipBoard');
  ok((await page.textContent('#fenOut')) === got && (await marks()) === marks0, 'Scan: dibalik lagi kembali semula');
  // crop terlalu lebar + panah di atas papan + Hitam di bawah
  const wide = Buffer.from(await page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const k = img.width / 8, m = Math.round(img.width * .035), c = document.createElement('canvas'); c.width = c.height = img.width + 2 * m;
    const g = c.getContext('2d'); g.fillStyle = '#223'; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) g.drawImage(img, (7 - x) * k, (7 - y) * k, k, k, m + x * k, m + y * k, k, k);   // diputar 180, bidak tetap tegak
    g.strokeStyle = 'rgba(255,170,0,.85)'; g.lineWidth = k * .22; g.beginPath(); g.moveTo(m + .5 * k, m + 2.5 * k); g.lineTo(m + 3.5 * k, m + 5.5 * k); g.moveTo(m + 7.5 * k, m + 2.5 * k); g.lineTo(m + 7.5 * k, m + 5.5 * k); g.stroke();
    return c.toDataURL('image/png').split(',')[1];
  }, png.toString('base64')), 'base64');
  await page.getByText(/Scan another image|Scan gambar lain/).click();
  await page.setInputFiles('#file', { name: 'w.png', mimeType: 'image/png', buffer: wide });
  await page.waitForSelector('#h0');
  const wb = await page.locator('#home .crop>canvas:not(.loupe)').boundingBox();
  const wc = [[wb.x + 1, wb.y + 1], [wb.x + wb.width - 1, wb.y + 1], [wb.x + wb.width - 1, wb.y + wb.height - 1], [wb.x + 1, wb.y + wb.height - 1]];
  for (let i = 0; i < 4; i++) { const h = await page.locator('#h' + i).boundingBox(); await page.mouse.move(h.x + 22, h.y + 22); await page.mouse.down(); await page.mouse.move(wc[i][0], wc[i][1], { steps: 6 }); await page.mouse.up(); }
  await page.click('#straight'); await page.click('#scan'); await page.waitForSelector('#result', { timeout: 15000 });
  const wgot = (await page.textContent('#fenOut')).split(' ')[0];
  ok(wgot === want.split(' ')[0], 'crop terlalu lebar dan panah tetap terbaca: ' + wgot);
  ok(/Black|Hitam/.test(await page.textContent('#orient')), 'Hitam di bawah terdeteksi otomatis');
  await shot('wide');
  // petak ragu: silau di dua petak kosong, koreksi berurutan; crop pada gambar tinggi
  const glare = Buffer.from(await page.evaluate(async b64 => {
    const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = Math.round(img.height * 1.8); const g = c.getContext('2d');
    g.fillStyle = '#223'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0);
    const k = img.width / 8; g.fillStyle = 'rgba(255,255,255,.85)'; [[3, 3], [4, 4]].forEach(([x, y]) => { g.beginPath(); g.arc((x + .5) * k, (y + .5) * k, k * .33, 0, 7); g.fill(); });
    return c.toDataURL('image/png').split(',')[1];
  }, png.toString('base64')), 'base64');
  await page.getByText(/Scan another image|Scan gambar lain/).click();
  await page.setInputFiles('#file', { name: 'g.png', mimeType: 'image/png', buffer: glare });
  await page.waitForSelector('#h0');
  await page.locator('#h0').scrollIntoViewIfNeeded();
  const view = await page.locator('#home .crop>canvas:not(.loupe)').boundingBox(), h0 = await page.locator('#h0').boundingBox();
  await page.mouse.move(h0.x + 22, h0.y + 22); await page.mouse.down(); await page.mouse.move(view.x + 2, view.y + 2, { steps: 5 });
  let loupe = await page.locator('#home .loupe').boundingBox();
  ok(Math.abs(loupe.width - loupe.height) < 1 && loupe.width < 130 && Math.hypot(loupe.x + loupe.width / 2 - view.x, loupe.y + loupe.height / 2 - view.y) < 150, 'kaca pembesar bulat dan dekat titik: ' + Math.round(loupe.width) + 'x' + Math.round(loupe.height));
  await shot('loupe');
  await page.mouse.up();
  ok(!(await page.locator('#home .loupe').isVisible()), 'kaca pembesar hilang saat dilepas');
  const side = view.width;   // papan = bagian atas gambar, selebar gambar
  const pts = [[view.x + 1, view.y + 1], [view.x + side - 1, view.y + 1], [view.x + side - 1, view.y + side - 1], [view.x + 1, view.y + side - 1]];
  for (let i = 0; i < 4; i++) { await page.locator('#h' + i).scrollIntoViewIfNeeded(); const dy = (await page.locator('#home .crop>canvas:not(.loupe)').boundingBox()).y - view.y; const h = await page.locator('#h' + i).boundingBox(); await page.mouse.move(h.x + 22, h.y + 22); await page.mouse.down(); await page.mouse.move(pts[i][0], pts[i][1] + dy, { steps: 6 }); await page.mouse.up(); }
  await page.click('#straight'); await page.click('#scan'); await page.waitForSelector('#result', { timeout: 15000 });
  const doubtful = await page.locator('#result .xsq.unsure').count();
  ok(doubtful >= 2, 'silau ditandai ragu: ' + doubtful + ' petak');
  await page.locator('#result .xsq.unsure').first().click();
  ok(await page.isVisible('.sheet.pick .square-zoom') && await page.isVisible('#set-keep'), 'lembar koreksi menampilkan potongan petak asli');
  await page.waitForTimeout(500); await shot('pick');
  const truth = {}; want.split(' ')[0].split('/').forEach((row, r) => { let f = 0; for (const ch of row) { if (/\d/.test(ch)) f += +ch; else { truth['abcdefgh'[f] + (8 - r)] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase(); f++; } } });
  for (let i = 0; i < doubtful; i++) { const sq = (await page.textContent('.scrim.open #pickTitle')).slice(0, 2); await page.click('.scrim.open #set-' + (truth[sq] || 'empty')); await page.waitForTimeout(80); }
  await page.waitForTimeout(400);
  ok(await page.locator('#result .xsq.unsure').count() === 0 && await page.locator('.sheet').count() === 0, 'petak ragu dikoreksi berurutan lalu lembar tertutup');
  await page.locator('#result [data-sq=a4]').click(); await page.waitForTimeout(400);
  const pick = await page.locator('.sheet.pick h2').boundingBox();
  await page.mouse.move(pick.x + 10, pick.y + 5); await page.mouse.down(); await page.mouse.move(pick.x + 10, pick.y + 160, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
  ok(await page.locator('.sheet').count() === 0, 'geser turun menutup lembar');
  await page.locator('#result [data-sq=a4]').click(); await page.waitForTimeout(400); await page.mouse.click(200, 30); await page.waitForTimeout(400);
  ok(await page.locator('.sheet').count() === 0, 'ketuk area kosong menutup lembar');
  ok((await page.textContent('#fenOut')).split(' ')[0] === want.split(' ')[0], 'setelah koreksi FEN sama dengan asli');
  await page.click('#anFen'); await page.waitForTimeout(500);
  ok((await page.evaluate(() => window.AX.currentFen())).split(' ')[0] === got.split(' ')[0], 'posisi hasil pindai dibuka di papan');
  ok(!(await page.evaluate(() => document.body.classList.contains('botgame'))), 'mode bot mati setelah papan baru');

  await page.click('#bHome'); await page.click('#hmReview');
  ok(!(await vis('#home')) && await vis('#board') && !(await vis('#hmPgn')), 'Game Review langsung ke papan');
  await page.click('#bImport');
  ok(await vis('.sheet #hmPgn') && await vis('#board') && await page.isDisabled('#impGo'), 'lembar impor dari bawah, papan tetap terlihat');
  await page.fill('#hmPgn', '1. e4 zz9'); await page.click('#impGo');
  ok(await vis('#hmPgn') && (await page.textContent('#impErr')).length > 0, 'format salah: pesan muncul, lembar tetap terbuka');
  ok(await page.evaluate(() => window.appBack()), 'tombol Back menutup lembar impor'); await page.waitForTimeout(400);
  ok(!(await vis('#hmPgn')), 'lembar impor tertutup');
  await page.click('#bImport'); await page.fill('#hmPgn', '[White "A"]\n[Black "B"]\n\n1.f3 e5 2.g4 Qh4# 0-1'); await shot('import'); await page.click('#impGo');
  await page.waitForFunction(() => window.AXHome.history().some(e => e.white === 'A' && e.accuracy), null, { timeout: 60000 }).then(() => ok(true, 'review tersimpan dengan akurasi'), () => ok(false, 'review tersimpan dengan akurasi'));
  await shot('review');

  await home(); await page.click('#hmPuzzles');
  await shot('puzzle');
  // puzzle pertama acak: pasang ulang beberapa kali
  const firsts = new Set();
  for (let i = 0; i < 8; i++) { const p = await (await b.newContext()).newPage(); await p.addInitScript(() => { window.__NOHOME = false; }); await p.addInitScript({ path: path.join(__dirname, "mock_android.js") }); await p.goto(page.url().split('#')[0]); await p.waitForTimeout(900); await p.click('#hmPuzzles'); await p.waitForTimeout(600); firsts.add(await p.evaluate(() => window.Study.current().p.fen)); await p.context().close(); }
  ok(firsts.size >= 5, 'puzzle pertama berbeda antar pemasangan: ' + firsts.size + ' dari 8');
  const cur = () => page.evaluate(() => { const z = window.Study.current(); return { s: z.state, left: z.left, fen: z.p && z.p.fen }; });
  const tap = async u => { await page.click('#home [data-sq=' + u.slice(0, 2) + ']'); await page.click('#home [data-sq=' + u.slice(2, 4) + ']'); };
  const move = right => page.evaluate(right => {
    const z = window.Study.current(); if (z.state !== 'play') return null; if (right) return z.p.moves[z.step];
    const m = z.pos.legalMoves().find(m => { const q = z.pos.clone(); q.make(m); return z.pos.moveUci(m) !== z.p.moves[z.step] && !(q.inCheck() && !q.legalMoves().length); });
    return m ? z.pos.moveUci(m) : null;   // null: satu-satunya langkah legal adalah solusinya
  }, right);
  await page.waitForTimeout(300);
  for (let i = 0; i < 6; i++) { const u = await move(true); if (!u) break; await tap(u); await page.waitForTimeout(900); }
  ok((await cur()).s === 'right', 'puzzle bisa diselesaikan');
  await shot('puzzle_right');
  await page.click('#next'); await page.waitForTimeout(600);   // sesudah berhasil: sekali ketuk
  ok((await cur()).s === 'play', 'Next sekali ketuk memuat puzzle baru');
  await page.click('#next');
  ok((await page.textContent('#next')).match(/Sure\?|Yakin\?/) && await page.evaluate(() => getComputedStyle(document.querySelector('#next')).backgroundColor) === 'rgb(217, 58, 58)', 'Next pertama: Yakin? berwarna merah');
  await page.click('#next'); await page.waitForTimeout(600);
  // Puzzle acak bisa hanya punya satu langkah legal (tidak ada jawaban salah): ganti puzzle.
  for (let i = 0; i < 10 && !(await move(false)); i++) { await page.click('#next'); await page.click('#next'); await page.waitForTimeout(600); }
  const first = await cur();
  for (let k = 1; k <= 3; k++) { await tap(await move(false)); await page.waitForTimeout(1200); if (k < 3) ok((await cur()).left === 3 - k && (await cur()).fen === first.fen, 'sisa kesempatan ' + (3 - k)); }
  ok((await cur()).s === 'coach' && (await cur()).fen === first.fen, 'kesempatan habis: Coach menunjukkan solusi');
  const look = () => page.evaluate(() => {
    const z = window.Study.current(), u = z.p.moves[z.step], board = document.querySelector('#home .boardwrap .board'), svg = board.querySelector('svg.board-arrow');
    const b = board.getBoundingClientRect(), r = svg && svg.getBoundingClientRect(), tip = svg && svg.querySelector('polygon').getAttribute('points').split(' ')[0].split(',').map(Number);
    const to = board.querySelector('[data-sq=' + u.slice(2, 4) + ']').getBoundingClientRect(), k = b.width / 8;
    const bg = s => getComputedStyle(board.querySelector('[data-sq=' + s + ']')).backgroundImage;
    const bot = document.querySelector('.coach-bot svg');
    return {
      over: !!r && Math.abs(r.x - b.x) < 3 && Math.abs(r.y - b.y) < 3 && Math.abs(r.width - b.width) < 5,
      tip: !!r && Math.abs(r.x + tip[0] * r.width / 8 - (to.x + to.width / 2)) < k * .15 && Math.abs(r.y + tip[1] * r.height / 8 - (to.y + to.height / 2)) < k * .15,
      marks: bg(u.slice(0, 2)) !== 'none' && bg(u.slice(2, 4)) !== 'none',
      bot: bot ? bot.getBoundingClientRect().width : 0, anim: bot ? getComputedStyle(bot.querySelector('.bot-mouth')).animationName : ''
    };
  });
  let v = await look();
  ok(v.over && v.tip && v.marks, 'solusi: panah di atas papan, ujung di petak tujuan, dua petak disorot');
  ok(v.bot > 50 && v.bot < 120 && v.anim !== 'none', 'Coach ringkas dan beranimasi');
  await shot('puzzle_coach');
  await page.click('#next'); await page.click('#next'); await page.waitForTimeout(600);
  ok((await cur()).fen !== first.fen && (await cur()).left === 3, 'ganti puzzle setelah Next dua kali');
  await page.click('#bulb1');
  ok(await page.evaluate(() => { const z = window.Study.current(), c = document.querySelector('#home [data-sq=' + z.p.moves[z.step].slice(0, 2) + ']'); return getComputedStyle(c).backgroundImage !== 'none' && !document.querySelector('#home svg.board-arrow'); }), 'hint 1 menyorot petak asal, belum ada panah');
  await page.click('#bulb2'); v = await look();
  ok(v.over && v.tip && v.marks, 'hint 2: panah dan petak tujuan tepat');
  await page.click('#bulb3');
  ok((await page.textContent('#hintText')).length > 0, 'tiga hint bisa dibuka');
  // keadaan Coach dan hint pada puzzle banyak langkah
  const mood = () => page.getAttribute('.puzzle-coach', 'data-mood');
  const nextPuzzle = async () => { await page.click('#next'); await page.click('#next'); await page.waitForTimeout(600); };
  const freshPuzzle = async () => { await nextPuzzle(); for (let i = 0; i < 20 && !(await move(false)); i++) await nextPuzzle(); };
  await freshPuzzle();
  ok(await mood() === 'idle', 'Coach: diam');
  await page.click('#home [data-sq=' + (await move(false)).slice(0, 2) + ']'); ok(await mood() === 'think', 'Coach: berpikir saat bidak dipilih');
  await freshPuzzle(); await tap(await move(false)); ok(await mood() === 'wrong', 'Coach: salah'); await page.waitForTimeout(1200);
  // puzzle banyak langkah yang ditentukan (pengorbanan menteri), supaya tes tidak bergantung pada acakan
  await page.evaluate(() => window.Study.open({ fen: 'rn1qkbnr/ppp2p1p/3p2p1/4p3/2B1P1b1/2N2N2/PPPP1PPP/R1BQK2R w KQkq - 0 5', moves: 'f3e5 g4d1 c4f7 e8e7 c3d5'.split(' '), rating: 1000 }));
  await home(); await page.click('#hmPuzzles'); await page.waitForTimeout(600);
  ok(await page.evaluate(() => window.Study.current().p.moves.length === 5), 'puzzle banyak langkah dibuka');
  await page.click('#bulb1'); await page.click('#bulb2'); ok(await mood() === 'explain', 'Coach: menjelaskan saat memberi hint');
  await tap(await move(true)); ok(await mood() === 'right', 'Coach: benar'); await page.waitForTimeout(1100);
  ok(await page.evaluate(() => !document.querySelector('#hintText') && !document.querySelector('#home svg.board-arrow') && !document.querySelector('#home .hint-from, #home .hint-to') && !document.querySelector('#bulb1').disabled), 'hint direset pada langkah berikutnya');
  ok(await page.evaluate(() => window.Study.current().used) === 2, 'pemakaian hint tetap dihitung untuk rating');
  const quiet = await page.evaluate(() => window.PxKit.explain('2k5/6R1/2K5/8/8/8/8/8 b - - 0 1', 'c8d8'));
  ok(quiet.split('. ').length > 1, 'langkah tenang punya penjelasan: ' + quiet);
  await nextPuzzle();
  // sorotan dan cincin makan sama dengan Game Review
  const css = await page.evaluate(() => {
    const host = document.createElement('div'); host.className = 'px'; host.innerHTML = '<div class="board" style="width:320px"><button class="xsq dot cap"></button><button class="xsq good"></button><button class="xsq last"></button></div>';
    document.body.appendChild(host); const c = host.querySelectorAll('.xsq'), a = getComputedStyle(c[0], '::after'), w = c[0].getBoundingClientRect().width;
    const out = { ring: parseFloat(a.width), cell: w, left: parseFloat(a.left), box: a.boxSizing, good: getComputedStyle(c[1]).boxShadow, goodBg: getComputedStyle(c[1]).backgroundImage, last: getComputedStyle(c[2]).boxShadow }; host.remove(); return out;
  });
  ok(css.box === 'border-box' && css.ring <= css.cell && Math.abs(css.left * 2 + css.ring - css.cell) < 1, 'cincin makan pas di tengah dan di dalam kotak');
  ok(css.good === 'none' && css.last === 'none' && /255, 221, 51/.test(css.goodBg), 'sorotan langkah kuning tanpa garis tepi');
  // berhasil -> pindah sendiri
  await freshPuzzle();
  const solvedFen = (await cur()).fen;
  for (let i = 0; i < 6 && (await move(true)); i++) { await tap(await move(true)); await page.waitForTimeout(800); }
  ok((await cur()).s === 'right' && (await cur()).fen === solvedFen, 'puzzle terpecahkan');
  ok((await page.textContent('#solvedText')).length > 40 && /\([45]\)/.test(await page.textContent('#next')), 'penjelasan dan hitung mundur setelah berhasil');
  await page.waitForTimeout(2500);
  ok((await cur()).s === 'right', 'belum pindah sebelum 5 detik');
  await page.waitForTimeout(2600);
  ok((await cur()).s === 'play' && (await cur()).fen !== solvedFen, 'pindah otomatis setelah 5 detik');
  // Next sekali ketuk sesudah berhasil; ketuk meluncur, seret tidak diluncurkan ulang
  const sliding = sq => page.evaluate(sq => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(document.querySelector('#home [data-sq=' + sq + '] .xpc').getAnimations().length)))), sq);
  await freshPuzzle();
  let mv = await move(true); await tap(mv);
  ok(await sliding(mv.slice(2, 4)) === 1, 'ketuk: bidak meluncur ke petak tujuan');
  for (let i = 0; i < 6; i++) { await page.waitForTimeout(800); if (!(await move(true))) break; await tap(await move(true)); }
  const done = (await cur()).fen; await page.click('#next'); await page.waitForTimeout(600);
  ok((await cur()).fen !== done && (await cur()).s === 'play', 'Next sekali ketuk setelah berhasil');
  await freshPuzzle();
  mv = await move(true);
  await page.locator('#home .boardwrap').scrollIntoViewIfNeeded();
  const box = async q => { const r = await page.locator('#home [data-sq=' + q + ']').boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  const s0 = await box(mv.slice(0, 2)), s1 = await box(mv.slice(2, 4));
  await page.mouse.move(s0.x, s0.y); await page.mouse.down(); await page.mouse.move(s1.x, s1.y, { steps: 8 }); await page.mouse.up();
  ok(await sliding(mv.slice(2, 4)) === 0, 'seret: tidak diluncurkan ulang');
  await page.waitForTimeout(1200);
  await freshPuzzle();
  // seret dengan sentuhan sungguhan (CDP), bukan klik
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true });
  const du = await move(true), mid = async q => { const r = await page.locator('#home [data-sq=' + q + ']').boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  await page.locator('#home .boardwrap').scrollIntoViewIfNeeded();
  const p0 = await mid(du.slice(0, 2)), p1 = await mid(du.slice(2, 4)), before = await page.evaluate(() => window.Study.current().step);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p0] });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p0.x + (p1.x - p0.x) * i / 8, y: p0.y + (p1.y - p0.y) * i / 8 }] }); await page.waitForTimeout(16); }
  ok(await page.evaluate(() => !!document.querySelector('.px-ghost') && !!document.querySelector('#home .xsq.lifted')), 'bidak mengikuti jari');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await page.waitForTimeout(400);
  ok(await page.evaluate(() => !document.querySelector('.px-ghost')), 'bayangan bidak hilang setelah dilepas');
  ok(await page.evaluate(() => window.Study.current().step) > before, 'bidak bisa diseret dengan jari');
  // Coach tidak boleh menyebut skakmat sebagai skak biasa
  const mate = await page.evaluate(() => window.PxKit.explain('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', 'd1d8'));
  ok(/checkmate|skakmat/.test(mate) && !/gives check|memberi skak/.test(mate), 'penjelasan skakmat benar');
  ok(!(await page.textContent('#home')).match(/Mate in|Brilliant|Show answer/), 'jenis puzzle dan Show Answer tidak tampil');

  await home(); await page.click('#hmLearn'); await page.waitForTimeout(400); await shot('learn');
  await page.click('#node0');
  ok(await vis('#introTask') && await page.isDisabled('#lsNext'), 'pengenalan wajib: Lanjut terkunci');
  await shot('intro');
  const playIntro = async () => {
    for (let i = 0; i < 12 && await page.isDisabled('#lsNext'); i++) {
      const m = await page.evaluate(() => { const l = window.Study.lesson(), L = window.COURSE[l.i]; return l.st.pos.moveUci(window.Study.sanMove(l.st.pos, L.d[1].split(' ')[l.k])); });
      await page.click('.px-modal [data-sq=' + m.slice(0, 2) + ']'); await page.click('.px-modal [data-sq=' + m.slice(2, 4) + ']'); await page.waitForTimeout(80);
    }
  };
  // Setiap pelajaran: semua langkah pengenalan harus bisa dimainkan.
  let broken = [];
  const total = await page.evaluate(() => window.COURSE.length);
  await playIntro();
  ok(!(await page.isDisabled('#lsNext')), 'pengenalan selesai setelah semua langkah dimainkan');
  await page.click('#introFree'); ok((await page.textContent('#introTask')).includes('Free'), 'coba bebas');
  await page.click('#lsNext');
  for (let i = 0; i < 6 && await page.evaluate(() => window.Study.lesson().step !== 4); i++) {   // soal ujian pertama bisa berupa soal papan
    if (await vis('#lsPlay')) await page.click('#lsNext');
    else if (await vis('#pracMsg')) {
      if (await page.isDisabled('#lsNext')) { const m = await page.evaluate(() => { const l = window.Study.lesson(), pr = window.COURSE[l.i].p[l.prac], p = window.Chess.Position.fromFen(pr[0]); return p.moveUci(window.Study.sanMove(p, pr[1])); }); await page.click('.px-modal [data-sq=' + m.slice(0, 2) + ']'); await page.click('.px-modal [data-sq=' + m.slice(2, 4) + ']'); }
      await page.click('#lsNext');
    } else await page.click('#lsNext');
  }
  for (let i = 0; i < 5; i++) {
    const a = await page.evaluate(() => { const l = window.Study.lesson(), q = l.exam[l.q]; return q.fen ? { uci: (() => { const p = window.Chess.Position.fromFen(q.fen); return p.moveUci(window.Study.sanMove(p, q.san)); })() } : { i: q.opts.indexOf(q.right) }; });
    if (a.uci) { await page.click('.px-modal [data-sq=' + a.uci.slice(0, 2) + ']'); await page.click('.px-modal [data-sq=' + a.uci.slice(2, 4) + ']'); } else await page.click('#opt' + a.i);
    await page.click('#lsNext');
  }
  await page.waitForTimeout(300); await shot('passed');
  ok(await page.evaluate(() => { const p = window.AX.store.get('path', null); return p.done === 1 && p.stat[0].stars === 3; }), 'pelajaran pertama lulus dengan 3 bintang');
  ok(await page.evaluate(() => window.appBack()), 'tombol Back menutup pelajaran');
  await page.evaluate(n => window.AX.store.set('path', { done: n - 1, seen: {}, stat: {}, intro: {} }), total);
  for (let i = 0; i < total; i++) {
    await home(); await page.click('#hmLearn'); await page.click('#node' + i);
    if (await vis('#introTask')) { try { await playIntro(); } catch (e) { broken.push(i); } } else { await page.click('#lsClose'); await page.click('#node' + i); }
    await page.evaluate(() => window.appBack());
  }
  ok(!broken.length, 'pengenalan semua pelajaran bisa dimainkan ' + broken.join(','));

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
  await p2.addInitScript({ path: path.join(__dirname, "mock_android.js") });
  await p2.route('**/ui.js', r => setTimeout(() => r.continue(), 800));
  await p2.goto('file://' + path.join(__dirname, '../app/src/main/assets/www/index.html'), { waitUntil: 'commit' });
  await p2.waitForSelector('#app', { state: 'attached' });
  ok(await p2.evaluate(() => getComputedStyle(document.querySelector('#app')).visibility === 'hidden'), 'papan tersembunyi selama memuat');
  await p2.waitForSelector('#home.v-main'); await p2.close();
  ok(errs.length === 0, 'tanpa galat JS ' + errs.join(' | '));
  await b.close(); process.exit(bad ? 1 : 0);
})();
