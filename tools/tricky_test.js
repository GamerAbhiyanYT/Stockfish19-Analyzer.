// Tricky: sedikit kurang akurat (EPL 0.02-0.10) + lawan hanya punya satu balasan tepat.
const V5 = require('../app/src/main/assets/www/classification-v5.js'); let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };
const base = { isBest: false, solid: true, loss: 0.03, epBefore: 0.55, epAfter: 0.52, epSecond: 0.5, cpBefore: 20, cpAfter: 10, cpSecond: 0, gapCp: 20, bestGapCp: 0,
  draw: 300, allowsMate: false, prevLoss: 0, legalCount: 30, inCheck: false, recapture: false, inBook: () => false, sacrifice: () => false, escapes: () => false,
  givesCheck: () => false, givesMate: () => false, trap: () => true, hanging: () => 0, materialCollapse: () => false, bestWinsMaterial: () => false, bestForcing: () => false };
check('loss 0.03 + balasan tunggal = Tricky', V5.classify(base)[0] === 'Tricky');
check('loss 0.07 + balasan tunggal = Tricky', V5.classify(Object.assign({}, base, { loss: 0.07, epAfter: 0.48 }))[0] === 'Tricky');
check('rekaptur sederhana = bukan Tricky', V5.classify(Object.assign({}, base, { recapture: true }))[0] !== 'Tricky');
check('mundur = bukan Tricky', V5.classify(Object.assign({}, base, { retreat: () => true }))[0] !== 'Tricky');
check('tanpa jebakan = Good', V5.classify(Object.assign({}, base, { trap: () => false }))[0] === 'Good');
check('loss 0.15 = bukan Tricky', V5.classify(Object.assign({}, base, { loss: 0.15, epAfter: 0.4 }))[0] !== 'Tricky');
check('describe(tricky) ada warna + komentar', !!V5.describe('tricky', 'id').comment && V5.describe('tricky', 'id').color === '#a873e8');
process.exit(fail ? 1 : 0);
