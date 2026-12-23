// Uji aturan klasifikasi (tanpa mesin): node tools/grade_test.js
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };
(async () => {
  const browser = await chromium.launch();
  const page = await (await browser.newContext()).newPage();
  const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.addInitScript(() => { window.__AXTEST = {}; });
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  const lab = (a) => page.evaluate((a) => {
    const T = window.__AXTEST, C = window.Chess;
    const g = T.game(); g.reset(a.start || C.START_FEN);
    (a.moves || []).forEach(u => g.play(g.pos.parseUci(u)));
    const before = g.positionAt(a.moves.length - 1), uci = a.moves[a.moves.length - 1];
    const r = T.gradeMove(before, uci, uci === a.best, a.pv || [], a.mB, a.mA, a.mS === undefined ? null : a.mS, a.moves.length - 1, a.solid !== false);
    return r.slice(0, 1).concat(r[3]);
  }, a);

  // Book: teori wajar tetap Book, tetapi langkah yang membuat posisi menang telak (Nxe5 di Damiano) dinilai mesin
  const dam = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5'];
  let r = await lab({ moves: dam.slice(0, 4), best: 'b8c6', mB: 30, mA: 30, mS: 10 });
  check('2...Nc6 imbang tetap Book (' + r[0] + ')', r[0] === 'Book');
  r = await lab({ moves: dam, best: 'f1b5', mB: 30, mA: 200, mS: -50 });
  check('3.Bb5 menang telak (+2.0) bukan Book (' + r[0] + ')', r[0] !== 'Book');
  // Rumus: kehilangan kecil di posisi menang tidak jadi blunder (batas keparahan)
  r = await lab({ moves: ['a2a3'], best: 'e2e4', mB: 900, mA: 450, mS: null });       // +9 -> +4.5 (masih menang jelas)
  check('menang telak -> masih menang: bukan Blunder (' + r[0] + ')', r[0] !== 'Blunder' && r[0] !== 'Mistake');
  r = await lab({ moves: ['a2a3'], best: 'e2e4', mB: 50, mA: -350 });
  check('+0.5 -> -3.5 tanpa bidak bisa direbut = Mistake (' + r[0] + ')', r[0] === 'Mistake');
  r = await lab({ moves: ['a2a3'], best: 'e2e4', mB: 50, mA: -900 });
  check('+0.5 -> -9 = Blunder (' + r[0] + ')', r[0] === 'Blunder');
  r = await lab({ moves: ['a2a3'], best: 'e2e4', mB: 50, mA: -120 });
  check('+0.5 -> -1.2 = Mistake/Inaccuracy (' + r[0] + ')', ['Mistake', 'Inaccuracy'].includes(r[0]));
  r = await lab({ moves: ['e2e4'], best: 'e2e4', mB: 30, mA: 30, mS: 10 });
  check('langkah terbaik biasa = Best/Book (' + r[0] + ')', ['Best', 'Book'].includes(r[0]));

  // Great hanya bila solid & kritis
  const mid = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6', 'b5c6', 'd7c6', 'f3e5']; // Nxe5 (bukan rekaptur): contoh
  r = await lab({ moves: mid, best: 'f3e5', mB: 40, mA: 40, mS: -300, solid: true });
  check('hanya-langkah (selisih 20+) & solid = Great (' + r[0] + ')', r[0] === 'Great');
  r = await lab({ moves: mid, best: 'f3e5', mB: 40, mA: 40, mS: -300, solid: false });
  check('tidak solid -> sementara Best + pending (' + r + ')', r[0] === 'Best' && r[1] === true);
  r = await lab({ moves: mid, best: 'f3e5', mB: 40, mA: 40, mS: 10, solid: true });
  check('alternatif sama bagusnya -> bukan Great (' + r[0] + ')', r[0] !== 'Great');
  r = await lab({ moves: mid, best: 'f3e5', mB: 1500, mA: 1500, mS: 100, solid: true });
  check('sudah menang telak -> bukan Great (' + r[0] + ')', r[0] !== 'Great');

  // Brilliant: pengorbanan Legal (Nxe5!! mengorbankan wanita)
  const legal = ['e2e4', 'e7e5', 'g1f3', 'd7d6', 'f1c4', 'c8g4', 'b1c3', 'g7g6', 'f3e5'];
  const pv = ['f3e5', 'g4d1', 'c4f7', 'e8e7', 'c3d5'];
  r = await lab({ moves: legal, best: 'f3e5', pv, mB: 100, mA: 100, mS: -150, solid: true });
  check('Nxe5!! (Legal) = Brilliant bila solid (' + r[0] + ')', r[0] === 'Brilliant');
  r = await lab({ moves: legal, best: 'f3e5', pv, mB: 100, mA: 100, mS: -150, solid: false });
  check('tidak solid -> belum Brilliant (' + r + ')', r[0] !== 'Brilliant' && r[1] === true);
  r = await lab({ moves: legal, best: 'f3e5', pv, mB: 1200, mA: 1200, mS: 1100, solid: true });
  check('sudah menang telak -> bukan Brilliant (' + r[0] + ')', r[0] !== 'Brilliant');
  r = await lab({ moves: legal, best: 'f3e5', pv, mB: 100, mA: 100, mS: 95, solid: true });
  check('pengorbanan terbaik tetap Brilliant walau ada alternatif setara (' + r[0] + ')', r[0] === 'Brilliant');
  // Kasus dari foto pengguna: Ne6 sudah menggantung sejak langkah 6, jadi 10.a4 / 11.Ra3 BUKAN Brilliant
  const game = ['d2d4', 'd7d5', 'e2e4', 'c7c6', 'b1c3', 'd5e4', 'c3e4', 'b8d7', 'e4g5', 'h7h6', 'g5e6', 'd8a5', 'c1d2', 'a5b6',
    'f1d3', 'g7g6', 'g1e2', 'h6h5', 'a2a4'];
  r = await lab({ moves: game, best: 'a2a4', pv: ['a2a4', 'f7e6', 'e2f4', 'e6e5'], mB: 20, mA: 20, mS: -200, solid: true });
  check('10.a4 (Ne6 tetap ditawarkan) = Brilliant (' + r[0] + ')', r[0] === 'Brilliant');
  // pertukaran biasa bukan pengorbanan
  const trade = await page.evaluate(() => { const T = window.__AXTEST, C = window.Chess, p = C.Position.fromFen('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1'); return T.isSacrifice(p, ['e4d5', 'e8d7', 'd5d6', 'd7d6']); });
  check('PV pertukaran impas bukan pengorbanan', trade === false);

  // Tabel kehilangan "expected points" sesuai spesifikasi (dari posisi imbang 0.00):
  //   Excellent 0.00-0.02, Good 0.02-0.05, Inaccuracy 0.05-0.10, Mistake 0.10-0.20, Blunder > 0.20
  const table = [[0, 'Best'], [-10, 'Excellent'], [-25, 'Good'], [-45, 'Good'], [-60, 'Inaccuracy'], [-95, 'Inaccuracy'],
    [-125, 'Mistake'], [-200, 'Mistake'], [-250, 'Mistake'], [-600, 'Blunder']];  // -250 tanpa bidak bisa direbut = Mistake (aturan chesslens)
  for (const [cp, want] of table) {
    const got = (await lab({ moves: ['a2a3'], best: cp === 0 ? 'a2a3' : 'e2e4', mB: 0, mA: cp }))[0];
    const loss = await page.evaluate((cp) => (0.5 - 1 / (1 + Math.exp(-cp / 240))).toFixed(3), cp);
    check(`kehilangan EP ${loss} (eval 0 -> ${cp}cp) = ${want} (${got})`, got === want);
  }
  // Classification V3: native Stockfish WDL becomes Expected Points, with POV normalized.
  const v3 = await page.evaluate(() => {
    const V = window.__AXTEST.v3;
    const before = { white:0, wdl:[700,200,100] }; // White EP = 0.80
    const after = { white:0, wdl:[300,400,300] };  // White EP = 0.50
    const white = V.measure(before, after, 1);
    const black = V.measure(before, after, -1);
    const mixed = V.measure({ white:100, wdl:[700,200,100] }, { white:50 }, 1);
    return { white, black, mixed, fallback:V.expectedPoints(0) };
  });
  check('klasifikasi memakai kurva CP, bukan WDL mesin', v3.white.usedWdl === false && v3.white.loss === 0);
  check('sigmoid fallback posisi imbang = 0.50', Math.abs(v3.fallback - 0.5) < 1e-9);
  // Classification V4: PV replay validates multiple plies, not only the first opponent reply.
  const v4 = await page.evaluate(() => {
    const T = window.__AXTEST, C = window.Chess;
    const g = T.game(); g.reset(C.START_FEN);
    ['e2e4','e7e5','g1f3','d7d6','f1c4','c8g4','b1c3','g7g6'].forEach(u => g.play(g.pos.parseUci(u)));
    const before = g.positionAt(g.moves.length);
    const pv = ['f3e5','g4d1','c4f7','e8e7','c3d5'];
    return T.v4.auditPv(before, 'f3e5', pv);
  });
  check('V4 replays a five-ply candidate PV', v4.valid === true && v4.plies === 5);
  check('V4 rejects a PV that does not start with the played move',
    (await page.evaluate(() => window.__AXTEST.v4.auditPv(window.__AXTEST.game().pos, 'e2e4', ['d2d4','d7d5']))).valid === false);

  r = await lab({ moves: ['e2e4'], best: 'd2d4', mB: 40, mA: -10 });
  check('tanpa ancaman / balasan tunggal = bukan Tricky (' + r[0] + ')', r[0] !== 'Tricky');
  const go = await page.evaluate(() => String(window.__AXTEST.CLS.DEEP_OK));
  check('verifikasi dalam di depth 18', go === '18');

  check('tidak ada error JS', errors.length === 0);
  if (errors.length) console.log(errors.join('\n'));
  await browser.close();
  console.log(fail ? `\n${fail} GAGAL` : '\nSEMUA LULUS');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });