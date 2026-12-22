// Uji state machine UCI (engine.js) memakai mesin PALSU yang meniru perilaku Stockfish:
//  - perintah diproses berurutan dari satu antrean (seperti thread UCI Stockfish),
//  - "go infinite" memblokir antrean sampai "stop",
//  - "setoption" saat pencarian masih berjalan MEMBLOKIR (mensimulasikan wait_for_search_finished)
//    sehingga "stop" di belakangnya tidak pernah terbaca -> DEADLOCK bila controller salah urut.
const path = require('path');
const E = require(path.join(__dirname, '..', 'app/src/main/assets/www/engine.js'));

let fail = 0;
const check = (n, c) => { console.log((c ? 'OK   ' : 'GAGAL') + ' ' + n); if (!c) fail++; };

const OPTION_LINES = [
  'option name Debug Log File type string default <empty>',
  'option name Threads type spin default 1 min 1 max 1024',
  'option name Hash type spin default 16 min 1 max 33554432',
  'option name Clear Hash type button',
  'option name Ponder type check default false',
  'option name MultiPV type spin default 1 min 1 max 256',
  'option name Skill Level type spin default 20 min 0 max 20',
  'option name UCI_LimitStrength type check default false',
  'option name UCI_Elo type spin default 1320 min 1320 max 3190',
  'option name EvalFile type string default nn-1a298aa575a0.nnue',
];

class FakeEngine {
  constructor() { this.q = []; this.searching = null; this.out = []; this.log = []; this.deadlock = false; this.timer = null; this.vals = {}; }
  send(cmd) { this.log.push(cmd); this.q.push(cmd); this.run(); }
  emit(l) { this.out.push(l); }
  run() {
    while (this.q.length && !this.deadlock) {
      const cmd = this.q[0];
      const w = cmd.split(' ');
      if (w[0] === 'setoption') {
        if (this.searching) { this.deadlock = true; this.emit('<<DEADLOCK: setoption saat mencari>>'); return; }
        const m = /name (.+?)(?: value (.*))?$/.exec(cmd);
        this.vals[m[1]] = m[2]; this.q.shift(); continue;
      }
      this.q.shift();
      if (w[0] === 'uci') { this.emit('id name Stockfish 19'); OPTION_LINES.forEach(l => this.emit(l)); this.emit('uciok'); }
      else if (w[0] === 'isready') this.emit('readyok');
      else if (w[0] === 'ucinewgame') { /* ok */ }
      else if (w[0] === 'position') this.pos = cmd;
      else if (w[0] === 'go') {
        if (this.searching) { this.deadlock = true; this.emit('<<go saat mencari>>'); return; }
        if (w[1] === 'depth' && +w[2] <= 1) { this.emit('info depth 1 multipv 1 score cp 10 nodes 20 nps 1000 pv e2e4'); this.emit('bestmove e2e4'); continue; }
        this.searching = { cmd, depth: 0 };
        this.tick();
        // memblokir antrean sampai stop/selesai
        this.blocked = true;
        return;
      }
      else if (w[0] === 'stop') { /* diproses di bawah */ }
    }
  }
  tick() {
    if (!this.searching) return;
    this.searching.depth++;
    this.emit(`info depth ${this.searching.depth} seldepth ${this.searching.depth + 3} multipv 1 score cp ${20 + this.searching.depth} nodes ${this.searching.depth * 1000} nps 500000 hashfull 3 tbhits 0 time ${this.searching.depth * 5} pv e2e4 e7e5 g1f3`);
  }
  // dipanggil oleh uji: kirim 'stop' langsung ke thread pencarian (di Stockfish: thread UCI membaca 'stop' hanya bila tidak terblokir)
}

// Penghubung: karena antrean macet saat pencarian, 'stop' harus bisa lewat seperti di Stockfish asli
// (UCI loop tetap membaca stdin selama go infinite). Hanya setoption/uci/isready/position yang memblokir.
FakeEngine.prototype.send = function (cmd) {
  this.log.push(cmd);
  const w = cmd.split(' ');
  if (this.searching && w[0] === 'stop') {
    const d = this.searching; this.searching = null;
    this.emit('bestmove e2e4 ponder e7e5');
    this.blocked = false;
    this.run();
    return;
  }
  if (this.searching && w[0] !== 'stop') { this.q.push(cmd); if (w[0] === 'setoption') { this.deadlock = true; this.emit('<<DEADLOCK: ' + cmd + '>>'); } return; }
  this.q.push(cmd); this.run();
};

function make() {
  const eng = new FakeEngine();
  const events = { infos: [], best: [], ready: 0, states: [] };
  const ctl = new E.Controller(eng, {
    onInfo: (job, info) => events.infos.push({ job, info }),
    onBestMove: (job, mv, pd, cancelled) => events.best.push({ job, mv, cancelled }),
    onReady: () => events.ready++,
    onState: s => events.states.push(s),
  });
  const pump = () => { while (eng.out.length) ctl.handleLine(eng.out.shift()); };
  return { eng, ctl, events, pump };
}

// 1) parser
{
  const o = E.parseOptionLine('option name Debug Log File type string default <empty>');
  check('parse opsi bernama berspasi', o && o.name === 'Debug Log File' && o.type === 'string' && o.def === '');
  const s = E.parseOptionLine('option name UCI_Elo type spin default 1320 min 1320 max 3190');
  check('parse spin min/max', s.min === 1320 && s.max === 3190 && s.def === '1320');
  const c = E.parseOptionLine('option name Clear Hash type button');
  check('parse button', c.name === 'Clear Hash' && c.type === 'button');
  const i = E.parseInfo('info depth 22 seldepth 31 multipv 2 score cp -34 wdl 120 700 180 nodes 1234567 nps 987654 hashfull 12 tbhits 0 time 1250 pv e2e4 e7e5 g1f3');
  check('parse info lengkap', i.depth === 22 && i.multipv === 2 && i.score.value === -34 && i.score.type === 'cp' && i.wdl[1] === 700 && i.pv.length === 3 && i.nps === 987654);
  const m = E.parseInfo('info depth 30 multipv 1 score mate 5 lowerbound nodes 5 pv h5f7');
  check('parse mate + bound', m.score.type === 'mate' && m.score.value === 5 && m.score.bound === 'lowerbound');
  check('parse info string', E.parseInfo('info string NNUE evaluation using x').string === 'NNUE evaluation using x');
}

// 2) boot + pemanasan
const T = make();
T.ctl.boot('/data/nets/nn-1a298aa575a0.nnue');
T.pump();
check('boot -> idle setelah pemanasan bestmove', T.ctl.state === 'idle' && T.events.ready === 1);
check('EvalFile dikirim sebelum go depth 1', T.eng.log.indexOf('setoption name EvalFile value /data/nets/nn-1a298aa575a0.nnue') < T.eng.log.indexOf('go depth 1'));
check('opsi terbaca (10)', T.ctl.order.length === 10);

// 3) opsi hanya dikirim saat idle & hanya yang berubah
T.ctl.setOptions({ Threads: 4, Hash: 128, MultiPV: 3 });
T.pump();
check('setoption terkirim saat idle', T.eng.log.includes('setoption name Threads value 4') && T.eng.log.includes('setoption name MultiPV value 3'));
const n0 = T.eng.log.filter(l => l.startsWith('setoption name Threads')).length;
T.ctl.setOptions({ Threads: 4 });
check('opsi tak berubah tidak dikirim ulang', T.eng.log.filter(l => l.startsWith('setoption name Threads')).length === n0);

// 4) analisis -> ganti opsi di tengah pencarian TIDAK boleh deadlock
const job = { type: 'analyze', startFen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', moves: [], go: 'infinite', options: { MultiPV: 3 } };
T.ctl.search(job);
T.pump();
check('state searching', T.ctl.state === 'searching');
T.eng.tick(); T.eng.tick(); T.pump();
check('info diteruskan ke hook', T.events.infos.length >= 2 && T.events.infos[1].info.depth === 2);
T.ctl.setOptions({ Threads: 2 });                 // diubah saat mencari
T.pump();
check('setoption saat mencari DITAHAN (tidak deadlock)', !T.eng.deadlock);
T.ctl.search({ type: 'analyze', startFen: job.startFen, moves: ['e2e4'], go: 'infinite', options: { MultiPV: 3 } });
T.pump();
check('job pengganti: stop -> bestmove(cancelled) -> job baru berjalan', T.events.best.length === 1 && T.events.best[0].cancelled === true && T.ctl.state === 'searching');
check('urutan: stop sebelum setoption Threads=2 sebelum position baru',
  (() => { const l = T.eng.log, s = l.lastIndexOf('stop'), t = l.indexOf('setoption name Threads value 2'), p = l.lastIndexOf('position fen ' + job.startFen + ' moves e2e4'); return s < t && t < p; })());
check('deadlock tidak pernah terjadi', !T.eng.deadlock);

// 5) berhenti
T.ctl.stop(); T.pump();
check('stop -> idle', T.ctl.state === 'idle');
check('tidak ada pencarian tertinggal', T.eng.searching === null);

// 6) go dengan batas depth selesai sendiri (bestmove tanpa stop)
const T2 = make();
T2.ctl.boot(''); T2.pump();
T2.ctl.search({ type: 'play', startFen: 'x', moves: [], go: 'movetime 100', options: {} });
T2.pump();
T2.eng.searching = null; T2.eng.emit('bestmove d2d4'); T2.pump();
check('bestmove alami: cancelled=false', T2.events.best.length === 1 && T2.events.best[0].cancelled === false && T2.events.best[0].mv === 'd2d4' && T2.ctl.state === 'idle');

// 7) konsol: perintah berbahaya ditolak
const T3 = make(); T3.ctl.boot(''); T3.pump();
check('quit ditolak', /not allowed/.test(T3.ctl.userCommand('quit')));
check('bench ditolak', /not supported/.test(T3.ctl.userCommand('bench')));
check('go perft ditolak', /not supported/.test(T3.ctl.userCommand('go perft 3')));
T3.ctl.search({ type: 'analyze', startFen: 'x', moves: [], go: 'infinite', options: {} }); T3.pump();
check('setoption konsol saat mencari ditolak', /is searching/.test(T3.ctl.userCommand('setoption name Hash value 64')));
T3.ctl.userCommand('stop'); T3.pump();
check('setelah stop konsol bisa setoption', T3.ctl.userCommand('setoption name Hash value 64') === null && T3.eng.vals['Hash'] === '64');

// 8) ganti jaringan saat mencari
const T4 = make(); T4.ctl.boot('/a.nnue'); T4.pump();
T4.ctl.search({ type: 'analyze', startFen: 'x', moves: [], go: 'infinite', options: {} }); T4.pump();
let netOk = null;
T4.ctl.loadNet('/b.nnue', ok => netOk = ok); T4.pump();
check('loadNet: berhenti dulu lalu muat, tanpa deadlock', !T4.eng.deadlock && netOk === true && T4.ctl.state === 'idle' && T4.eng.vals['EvalFile'] === '/b.nnue');

// 9) keluaran UCI yang tiba langsung saat go dikirim tidak boleh hilang.
{
  const events = { infos: 0, best: 0, fatal: 0 };
  let ctl;
  const io = { send(cmd) {
    if (cmd === 'go depth 1') {
      ctl.handleLine('info depth 1 seldepth 1 multipv 1 score cp 12 nodes 10 nps 1000 time 1 pv e2e4');
      ctl.handleLine('bestmove e2e4');
    }
    return true;
  }};
  ctl = new E.Controller(io, {
    onInfo: () => events.infos++,
    onBestMove: () => events.best++,
    onFatal: () => events.fatal++
  });
  ctl.state = 'idle';
  ctl.search({ type:'analyze', startFen:'startfen', moves:[], go:'depth 1', options:{} });
  check('hasil UCI sinkron diterima karena job sudah terdaftar', events.infos === 1 && events.best === 1);
  check('state kembali idle setelah bestmove sinkron', ctl.state === 'idle' && ctl.cur === null);
  check('tidak ada fatal error pada pengiriman normal', events.fatal === 0);
}
// 10) bridge native yang menolak perintah tidak boleh meninggalkan status searching.
{
  let fatal = 0;
  const ctl = new E.Controller({ send: () => false }, { onFatal: () => fatal++ });
  ctl.state = 'idle';
  ctl.search({ type:'analyze', startFen:'startfen', moves:[], go:'depth 1', options:{} });
  check('bridge menolak perintah: controller berhenti, bukan menggantung', ctl.state === 'dead' && ctl.cur === null && fatal === 1);
}
console.log(fail ? `\n${fail} GAGAL` : '\nSEMUA LULUS');
process.exit(fail ? 1 : 0);
