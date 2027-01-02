// Uji fungsi murni Coach Game Review: pemilihan momen, urutan Great→Brilliant, dan teks penjelasan.
const K = require('../app/src/main/assets/www/coach.js'); let fail = 0;
const ok = (c, n) => { console.log((c ? 'PASS ' : 'FAIL ') + n); if (!c) fail++; };
const m = (index, cls, ev, extra) => Object.assign({ index, san: 'Nf3', cls, evidence: ev || {} }, extra);
const names = l => l.map(x => x.cls).join();
ok(names(K.pick([m(0, 'brilliant'), m(5, 'blunder', { epLoss: .5 }), m(9, 'great')])) === 'great,blunder,brilliant', 'Great pertama, Brilliant terakhir');
ok(names(K.pick([m(0, 'blunder'), m(1, 'blunder'), m(2, 'mistake'), m(3, 'brilliant'), m(4, 'great')])) === 'great,blunder,brilliant', 'Great & Brilliant selalu dapat tempat');
ok(names(K.pick([m(0, 'brilliant'), m(1, 'brilliant'), m(2, 'brilliant'), m(3, 'blunder'), m(4, 'mistake')])) === 'blunder,mistake,brilliant', 'jenis momen bervariasi');
ok(K.pick([m(0, 'excellent'), m(1, 'good'), m(2, 'book'), m(3, 'forced'), m(4, 'best', { candidateGapCp: 10, epBefore: .5 })]).length === 0, 'langkah biasa tidak disorot');
ok(K.pick([m(0, 'brilliant', {}, { pending: true }), m(1, 'great', {}, { hidden: true })]).length === 0, 'pending/disembunyikan tidak tampil');
ok(K.pick([m(0, 'best', { candidateGapCp: 300, epBefore: .01 })]).length === 0, 'Best di posisi kalah total diabaikan');
ok(K.pick([1, 2, 3, 4, 5].map(i => m(i, 'mistake'))).length === 3, 'maksimal 3');
const t = K.explain(m(3, 'blunder', { epBefore: .62, epAfter: .18 }, { side: 'Putih', bestSan: 'Qd2', replySan: 'Rxe1+' }), 'id');
ok(/62% ke 18%/.test(t) && /Qd2/.test(t) && /Rxe1\+/.test(t), 'penjelasan blunder memakai data: ' + t);
const g = K.explain(m(3, 'great', { candidateGapCp: 260, epBefore: .5, epAfter: .5 }, { side: 'White' }), 'en');
ok(/2\.6 pawns/.test(g), 'penjelasan great memakai jarak kandidat kedua');
ok(!/pion|pawns/.test(K.explain(m(3, 'great', {}, { side: 'Putih' }), 'id')), 'tanpa data: tidak mengarang angka');
process.exit(fail ? 1 : 0);
