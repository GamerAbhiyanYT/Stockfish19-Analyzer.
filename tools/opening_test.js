// Regression checks for legal opening continuation edges.
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../app/src/main/assets/www/openings.js'), 'utf8');
const context = { window: {} };
vm.runInNewContext(src, context);
const db = context.window.OPENING_BOOK_MOVES;
if (!db || !Object.keys(db).length) throw new Error('Opening move database is empty');
const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -';
if (!Array.isArray(db[start]) || db[start].indexOf('e2e4') < 0 || db[start].indexOf('d2d4') < 0)
  throw new Error('Initial legal opening continuations are missing');
// a2a5 is illegal from the initial position (a pawn cannot move three squares).
if (db[start].indexOf('a2a5') >= 0) throw new Error('Illegal move incorrectly marked as Book');
for (const key of Object.keys(db)) if (!Array.isArray(db[key]) || db[key].some(m => typeof m !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m)))
  throw new Error('Invalid opening edge at ' + key);
console.log('Opening continuation tests passed: ' + Object.keys(db).length + ' positions.');
