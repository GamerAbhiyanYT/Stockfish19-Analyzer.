// Menanam efek suara (www/sounds/default/*.mp3) ke www/sounds.js sebagai base64 agar bisa didekode WebAudio
// tanpa fetch (fetch file:// diblokir WebView). Jalankan: node tools/build_sounds.js
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'app/src/main/assets/www/sounds/default');
const out = {};
fs.readdirSync(dir).filter(f => f.endsWith('.mp3')).sort().forEach(f => { out[f.replace(/\.mp3$/, '')] = fs.readFileSync(path.join(dir, f)).toString('base64'); });
fs.writeFileSync(path.join(__dirname, '..', 'app/src/main/assets/www/sounds.js'), '/* dibuat oleh tools/build_sounds.js - jangan diedit */\nwindow.SOUND_B64 = ' + JSON.stringify(out) + ';\n');
console.log(Object.keys(out).length + ' suara ditanam');