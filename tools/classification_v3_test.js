// Classification V3 unit tests — node tools/classification_v3_test.js
const assert = require('assert');
const V3 = require('../app/src/main/assets/www/classification-v3.js');

const before = { white:0, wdl:[700,200,100] }; // White EP 0.80
const after = { white:0, wdl:[300,400,300] };  // White EP 0.50
const white = V3.measure(before, after, 1);
assert.strictEqual(white.usedWdl, false, 'Classification ignores engine WDL');
assert.strictEqual(white.loss, 0, 'Same CP means no loss');
const drop = V3.measure({ white:0 }, { white:-100 }, 1);
assert(drop.loss > 0.05 && drop.loss < 0.10, '0.00 to -1.00 is an inaccuracy');

const mixed = V3.measure({ white:100, wdl:[700,200,100] }, { white:50 }, 1);
assert.strictEqual(mixed.usedWdl, false, 'Never mix WDL and CP endpoints');
assert(Math.abs(mixed.before - V3.expectedPoints(100)) < 1e-9, 'Fallback before uses sigmoid');
assert(Math.abs(mixed.after - V3.expectedPoints(50)) < 1e-9, 'Fallback after uses sigmoid');
assert(Math.abs(V3.expectedPoints(0) - 0.5) < 1e-9, 'Equal position gives 0.50 EP');
assert.strictEqual(V3.wdlExpectedPoints([0,0,0]), null, 'Invalid WDL is rejected');
console.log('Classification V3: all tests passed');
