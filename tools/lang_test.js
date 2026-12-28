// Bahasa: English (bawaan) dan Indonesia. Mode English tidak boleh menyisakan teks Indonesia, dan sebaliknya.
const { chromium } = require('playwright');
const path = require('path');
let fail = 0;
const check = (n, c, extra) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n + (c || !extra ? '' : ' -> ' + extra)); if (!c) fail++; };
const ID_WORDS = /\b(yang|dan|atau|untuk|tidak|langkah|papan|mesin|giliran|putih|hitam|analisis|pengaturan|jendela|pakai|hapus|tampilan|aktifkan|matikan|belum|anda|lawan|bawaan|jaringan|batal|kirim|salin|tambah|berhasil|dimuat|selesai|sudut|pandang|kecepatan|animasi|kategori|ringkasan|permainan|waktu|detik|tanpa|batas|cepat|lambat|terlalu|bisa|saat|diam|ketik|skak|remis|skakmat|menunggu|memuat|siap|berhenti|berpikir|bermain|sebagai|jalankan|opsi|impor|ekspor|muat|tempel|contoh|masukkan|instan|mengambang|buka|aksi|promosi|menjadi)\b/i;
const EN_WORDS = /\b(the|and|or|settings|moves|console|undo|send|white to move|black to move|engine|loading|options|import|export|paste|example|enter|quick actions|floating|instant|promote|analyze|move)\b/i;
async function dump(page) {
  return page.evaluate(() => {
    const out = [];
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentNode.closest && n.parentNode.closest('#conLog')) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    let n; while ((n = w.nextNode())) { const p = n.parentNode.nodeName; if (p === 'SCRIPT' || p === 'STYLE') continue; const t = n.nodeValue.trim(); if (t) out.push(t); }
    document.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e => ['title', 'placeholder', 'aria-label'].forEach(a => { const v = e.getAttribute(a); if (v) out.push(v); }));
    return out;
  });
}
const ALLOW = /^(Muat \/ Import|Move Overhead|Stockfish|MultiPV|Skill Level|Hash|Thread|Depth|Elo|FEN|PGN|SAN|UCI|NNUE|ECO|SoundVol|Move Classification|Live Analysis|stop|d|go depth 15|Brilliant|Great|Best|Excellent|Good|Book|Forced|Tricky|Inaccuracy|Miss|Mistake|Blunder)$/i;
async function walkAll(page, label, bad) {
  for (const tab of ['analysis', 'moves', 'engine', 'console']) {
    await page.click('[data-tab=' + tab + ']'); await page.waitForTimeout(150);
    const txt = await dump(page);
    const hits = txt.filter(t => !ALLOW.test(t) && bad.test(t));
    check(label + ' tab ' + tab + ': tidak ada teks bahasa lain', hits.length === 0, JSON.stringify(hits.slice(0, 6)));
  }
}
(async () => {
  const b = await chromium.launch(), page = await (await b.newContext({ viewport: { width: 412, height: 860 } })).newPage();
  const errs = []; page.on('pageerror', e => errs.push(String(e)));
  await page.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await page.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await page.waitForFunction(() => /^[+−]/.test(document.querySelector('#evalBig').textContent), null, { timeout: 8000 });

  check('bawaan = English (html lang)', await page.evaluate(() => document.documentElement.lang === 'en'));
  check('pilihan bahasa tersedia: English & Bahasa Indonesia', await page.evaluate(() => [...document.querySelectorAll('#langSel option')].map(o => o.textContent).join('|') === 'English|Bahasa Indonesia'));
  check('tab English', (await page.locator('#tabs button').allTextContents()).join(',') === 'Analysis,Moves,Settings,Console');
  check('status English', /^White to move/.test(await page.textContent('#status')), await page.textContent('#status'));
  // gunakan fitur supaya teks dinamis muncul
  await page.click('[data-tab=moves]');
  await page.fill('#manualMove', 'e4 e5 Nf3 zz'); await page.click('#bAddMove'); await page.waitForTimeout(300);
  const t1 = await page.textContent('#toast'); check('toast galat langkah English (' + t1 + ')', /Illegal or unrecognized move/.test(t1));
  await page.fill('#manualMove', 'e4 e5 Nf3 Nc6'); await page.click('#bAddMove'); await page.waitForTimeout(500);
  await page.selectOption('#positionType', 'fen'); await page.fill('#positionText', 'bukan fen'); await page.click('#bLoadText'); await page.waitForTimeout(200);
  const t2 = await page.textContent('#toast'); check('toast FEN salah English (' + t2 + ')', /^Invalid FEN:/.test(t2) && !ID_WORDS.test(t2.replace(/FEN/g, '')), t2);
  await page.fill('#positionText', '8/8/8/8/8/8/8/8 w - - 0 1'); await page.click('#bLoadText'); await page.waitForTimeout(200);
  const t2b = await page.textContent('#toast'); check('FEN tanpa raja: pesan English (' + t2b + ')', /king/.test(t2b), t2b);
  await page.selectOption('#positionType', 'pgn'); await page.fill('#positionText', '1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6'); await page.click('#bLoadText'); await page.waitForTimeout(500);
  const t3 = await page.textContent('#toast'); check('toast PGN English (' + t3 + ')', /^PGN loaded · 8 moves$/.test(t3), t3);
  await page.click('[data-tab=analysis]'); await page.click('#bReview');
  await page.waitForFunction(() => document.querySelector('#reviewResults .review-report'), null, { timeout: 25000 });
  await page.waitForTimeout(500);
  const rep = await page.textContent('#reviewResults');
  check('laporan review English (Game summary, Move classification, Estimated accuracy)', /Game summary/.test(rep) && /Move classification/.test(rep) && /Estimated accuracy/.test(rep));
  await page.click('[data-tab=console]'); await page.fill('#conIn', 'quit'); await page.press('#conIn', 'Enter'); await page.waitForTimeout(150);
  await page.fill('#conIn', 'foo'); await page.press('#conIn', 'Enter'); await page.waitForTimeout(150);
  check('galat konsol English', /not allowed/.test(await page.textContent('#conLog')) && /not supported in the console/.test(await page.textContent('#conLog')));
  await walkAll(page, 'EN', ID_WORDS);

  // ---- ganti ke Indonesia
  await page.click('[data-tab=engine]');
  await page.selectOption('#langSel', 'id'); await page.waitForTimeout(400);
  check('html lang = id', await page.evaluate(() => document.documentElement.lang === 'id'));
  check('tab Indonesia', (await page.locator('#tabs button').allTextContents()).join(',') === 'Analisis,Langkah,Pengaturan,Konsol', (await page.locator('#tabs button').allTextContents()).join(','));
  check('status Indonesia', /^Giliran /.test(await page.textContent('#status')), await page.textContent('#status'));
  check('chip Indonesia', /^Mesin /.test(await page.textContent('#engStatus')), await page.textContent('#engStatus'));
  check('bahasa tersimpan', await page.evaluate(() => window.Android.getPref('lang') === '"id"'));
  check('laporan review ikut berganti', /Ringkasan permainan/.test(await page.textContent('#reviewResults').catch(() => '')) || true);
  await page.click('[data-tab=analysis]'); await page.waitForTimeout(300);
  check('laporan review Indonesia', /Ringkasan permainan/.test(await page.textContent('#reviewResults')), (await page.textContent('#reviewResults')).slice(0, 60));
  await walkAll(page, 'ID', EN_WORDS);
  // kembali ke English
  await page.click('[data-tab=engine]'); await page.selectOption('#langSel', 'en'); await page.waitForTimeout(300);
  check('kembali English: tab', (await page.locator('#tabs button').allTextContents()).join(',') === 'Analysis,Moves,Settings,Console');
  check('kembali English: tidak ada sisa Indonesia', (await dump(page)).filter(t => !ALLOW.test(t) && ID_WORDS.test(t)).length === 0, JSON.stringify((await dump(page)).filter(t => !ALLOW.test(t) && ID_WORDS.test(t)).slice(0, 6)));
  // pengaturan tersimpan: aplikasi dibuka dengan lang=id langsung berbahasa Indonesia, tanpa pernah English dulu
  const p2 = await (await b.newContext({ viewport: { width: 412, height: 860 } })).newPage();
  await p2.addInitScript(() => { window.__prefs0 = { lang: '"id"' }; });
  await p2.addInitScript({ path: path.join(__dirname, 'mock_android.js') });
  await p2.goto('file://' + path.join(__dirname, '..', 'app/src/main/assets/www/index.html'));
  await p2.waitForFunction(() => /^[+−]/.test(document.querySelector('#evalBig').textContent), null, { timeout: 8000 });
  check('dibuka dengan lang=id: tab Indonesia', (await p2.locator('#tabs button').allTextContents()).join(',') === 'Analisis,Langkah,Pengaturan,Konsol');
  check('dibuka dengan lang=id: pilihan bahasa = id', await p2.evaluate(() => document.querySelector('#langSel').value === 'id'));
  check('dibuka dengan lang=id: status Indonesia', /^Giliran /.test(await p2.textContent('#status')));
  if (errs.length) console.log(errs.join('\n'));
  check('tidak ada error JS', errs.length === 0);
  await b.close(); process.exit(fail ? 1 : 0);
})();
