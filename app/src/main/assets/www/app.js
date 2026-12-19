/*
 * Copyright (C) 2026 GamerAbhiyan
 * GPL-3.0-or-later (bagian dari proyek yang memuat Stockfish).
 *
 * Antarmuka aplikasi: papan, analisis multi-line, main lawan mesin, pengaturan mesin,
 * manajemen jaringan NNUE, dan konsol UCI. Logika catur di chess.js, protokol UCI di engine.js.
 */
(function () {
  'use strict';

  var C = window.Chess, U = window.UciEngine;
  var A = window.Android || null;      // jembatan Java (null saat dibuka di browser biasa)

  /* ---------------------------------------------------------------- util */
  function $(s, r) { return (r || document).querySelector(s); }
  function h(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function raf(fn) { return window.requestAnimationFrame ? window.requestAnimationFrame(fn) : setTimeout(fn, 16); }

  var store = {
    get: function (k, d) {
      try {
        var v = A ? A.getPref(k) : window.localStorage.getItem(k);
        if (v === null || v === undefined || v === '') return d;
        return JSON.parse(v);
      } catch (e) { return d; }
    },
    set: function (k, v) {
      try { var s = JSON.stringify(v); if (A) A.setPref(k, s); else window.localStorage.setItem(k, s); } catch (e) { /* abaikan */ }
    }
  };

  var toastTimer = null;
  var autoplayTimer = null, autoplay = false;
  var pendingMoveAnimation = null, soundPool = Object.create(null);
  function motionAllowed() {
    if (S.animate === false) return false;
    try { return !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); }
    catch (e) { return true; }
  }
  function motionScale() { return ({ fast: 0.65, normal: 1, slow: 1.6 })[S.animSpeed] || 1; }
  function playSound(name) { if(S.soundEnabled===false)return; try { var a=soundPool[name]; if(!a){a=new Audio('sounds/default/'+name+'.mp3');a.preload='auto';soundPool[name]=a;} a.volume=clamp(Number(S.soundVolume==null?62:S.soundVolume)/100,0,1);a.currentTime=0;var p=a.play();if(p&&p.catch)p.catch(function(){}); } catch(e){} }
  function animatePiece(fromRect,toRect,node,kind,targetNode) {
    if(!motionAllowed()||!fromRect||!toRect||!node)return 0;
    var layer=document.createElement('div');layer.className='move-fx '+(kind||'moving-anim');
    layer.style.left=fromRect.left+'px';layer.style.top=fromRect.top+'px';
    layer.style.width=fromRect.width+'px';layer.style.height=fromRect.height+'px';
    var piece=node.cloneNode(true);piece.style.width='88%';piece.style.height='88%';piece.style.margin='auto';
    layer.appendChild(piece);document.body.appendChild(layer);
    var finished=false,scale=motionScale();
    /* Hitung animasi aktif per node agar animasi beruntun tidak memunculkan ghost
       atau meninggalkan bidak tujuan dalam keadaan tersembunyi. */
    if(targetNode){
      if(!targetNode._moveAnimHideCount){
        targetNode._moveAnimOldOpacity=targetNode.style.opacity;
        targetNode._moveAnimOldPointerEvents=targetNode.style.pointerEvents;
      }
      targetNode._moveAnimHideCount=(targetNode._moveAnimHideCount||0)+1;
      targetNode.style.opacity='0';targetNode.style.pointerEvents='none';
    }
    function finish(){
      if(finished)return;finished=true;
      if(layer.parentNode)layer.parentNode.removeChild(layer);
      if(targetNode){
        targetNode._moveAnimHideCount=Math.max(0,(targetNode._moveAnimHideCount||1)-1);
        if(!targetNode._moveAnimHideCount){
          targetNode.style.opacity=targetNode._moveAnimOldOpacity||'';
          targetNode.style.pointerEvents=targetNode._moveAnimOldPointerEvents||'';
          delete targetNode._moveAnimOldOpacity;
          delete targetNode._moveAnimOldPointerEvents;
        }
      }
    }
    var dx=toRect.left-fromRect.left,dy=toRect.top-fromRect.top;
    var duration=Math.round((kind&&kind.indexOf('rook')>=0?330:410)*scale);
    var tilt=clamp((dx/Math.max(1,fromRect.width))*3.6,-4.5,4.5);
    if(layer.animate){
      var animation=layer.animate([
        {transform:'translate3d(0,0,0) scale(.96) rotate(0deg)',offset:0},
        {transform:'translate3d('+ (dx*.28) +'px,'+(dy*.28- Math.min(12,fromRect.height*.14))+'px,0) scale(1.08) rotate('+tilt+'deg)',offset:.28},
        {transform:'translate3d('+ (dx*.72) +'px,'+(dy*.72- Math.min(8,fromRect.height*.08))+'px,0) scale(1.1) rotate('+tilt+'deg)',offset:.72},
        {transform:'translate3d('+dx+'px,'+dy+'px,0) scale(1) rotate(0deg)',offset:1}
      ],{duration:duration,easing:'cubic-bezier(.2,.78,.22,1)',fill:'forwards'});
      animation.onfinish=finish;animation.oncancel=finish;
    } else {
      layer.style.transition='transform '+Math.round(duration*.42)+'ms cubic-bezier(.2,.78,.22,1)';
      raf(function(){
        layer.style.transform='translate3d('+(dx*.42)+'px,'+(dy*.42-Math.min(10,fromRect.height*.12))+'px,0) scale(1.08) rotate('+tilt+'deg)';
        setTimeout(function(){
          layer.style.transition='transform '+Math.round(duration*.58)+'ms cubic-bezier(.2,.78,.22,1)';
          layer.style.transform='translate3d('+dx+'px,'+dy+'px,0) scale(1) rotate(0deg)';
        },Math.round(duration*.42));
      });
      setTimeout(finish,duration+50);
    }
    return duration;
  }
  function animateCaptureShatter(rect,node) {
    if(!motionAllowed()||!rect||!node)return;
    var layer=document.createElement('div');layer.className='capture-shatter';
    layer.style.left=rect.left+'px';layer.style.top=rect.top+'px';
    layer.style.width=rect.width+'px';layer.style.height=rect.height+'px';
    var clips=[
      'polygon(0 0,52% 0,42% 48%,0 42%)',
      'polygon(52% 0,100% 0,100% 48%,42% 48%)',
      'polygon(0 42%,42% 48%,50% 100%,0 100%)',
      'polygon(42% 48%,100% 48%,100% 100%,50% 100%)',
      'polygon(52% 0,72% 20%,42% 48%,42% 0)',
      'polygon(42% 48%,72% 20%,100% 48%,100% 72%)'
    ];
    var vectors=[[-19,-22],[20,-19],[-22,17],[22,20],[2,-28],[28,2]];
    for(var i=0;i<clips.length;i++){
      var shard=document.createElement('div');shard.className='capture-shard';
      shard.style.clipPath=clips[i];
      var p=node.cloneNode(true);p.style.width='100%';p.style.height='100%';shard.appendChild(p);
      layer.appendChild(shard);
      var v=vectors[i];
      if(shard.animate)shard.animate([
        {transform:'translate3d(0,0,0) rotate(0deg) scale(1)',opacity:1,filter:'brightness(1)'},
        {transform:'translate3d('+v[0]+'px,'+v[1]+'px,0) rotate('+(i%2?34:-31)+'deg) scale(.72)',opacity:0,filter:'brightness(2) blur(2px)'}
      ],{duration:Math.round(570*motionScale()),delay:Math.round(i*18*motionScale()),easing:'cubic-bezier(.16,.72,.24,1)',fill:'forwards'});
    }
    document.body.appendChild(layer);
    setTimeout(function(){if(layer.parentNode)layer.parentNode.removeChild(layer);},Math.round(700*motionScale()));
  }
  function animatePendingMove() {
    var m=pendingMoveAnimation;pendingMoveAnimation=null;
    if(!m)return;
    if(!motionAllowed())return;
    if(m.capturedNode)animateCaptureShatter(m.capturedRect,m.capturedNode);
    var to=sqEls[m.to],target=to&&to.querySelector('.pc');
    var moveDuration=0;
    if(m.isFromDrag){
      if(target&&m.dragTilt){
        target.style.transition='transform 170ms cubic-bezier(.2,.75,.25,1)';
        target.style.transform='rotate('+m.dragTilt+'deg)';
        raf(function(){target.style.transform='rotate(0deg)';});
        setTimeout(function(){if(target){target.style.transition='';target.style.transform='';}},210);
      }
    } else {
      moveDuration=animatePiece(m.fromRect,m.toRect,m.movingNode,'moving-anim',target);
    }
    if(m.rook&&!m.isFromDrag){
      var rookTo=m.to>m.from?m.from+1:m.from-1;
      var rookTarget=sqEls[rookTo]&&sqEls[rookTo].querySelector('.pc');
      animatePiece(m.rook.fromRect,m.rook.toRect,m.rook.node,'moving-anim rook-anim',rookTarget);
    }
    if(to){to.classList.add('move-arrival');setTimeout(function(){to.classList.remove('move-arrival');},Math.max(420,moveDuration+40));}
    if(m.promo)setTimeout(function(){
      var p=sqEls[m.to].querySelector('.pc');
      if(p){p.classList.add('promotion-pop');}
      var fx=h('span','promotion-stars');
      ['✦','✧','✦','✧','✦'].forEach(function(mark,n){var star=h('i','promotion-star',mark);star.style.setProperty('--star-index',n);fx.appendChild(star);});
      sqEls[m.to].appendChild(fx);
      setTimeout(function(){if(fx.parentNode)fx.parentNode.removeChild(fx);},950);
    },Math.max(330,moveDuration+30));
  }
  function toast(msg, ms) {
    var t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.hidden = true; }, ms || 2600);
  }

  /* ----------------------------------------------------------- pengaturan */
  var cores = 4;
  try { cores = A ? Number(A.cores()) || 4 : (navigator.hardwareConcurrency || 4); } catch (e) { /* default */ }

  var DEF = {
    multipv: 1, threads: Math.max(1, cores), hash: 256, soundEnabled: true, soundVolume: 62, animate: true, animSpeed: 'normal',
    limitMode: 'inf', limitDepth: 99, limitTime: 3600, reviewDepth: 18,
    play: { on: false, color: 'w', limitStrength: true, elo: 1500, skill: 10, mode: 'time', time: 1000, depth: 10 },
    opts: {}, flip: false, arrows: true, arrowMode: 'continuation', coords: true, pieces: 'images', moveClassification: true, liveAnalysis: true, hideBrilliant: false, hideGreat: false, hideBook: false
  };
  var S = (function () {
    var saved = store.get('settings', {}) || {}, s = JSON.parse(JSON.stringify(DEF)), k;
    for (k in saved) if (k !== 'play' && k !== 'opts') s[k] = saved[k];
    if (saved.play) for (k in saved.play) s.play[k] = saved.play[k];
    if (saved.opts) s.opts = saved.opts;
    s.threads = clamp(Number(s.threads) || 1, 1, cores);
    s.reviewDepth = clamp(Number(s.reviewDepth) || 18, 8, 30);
    s.multipv = clamp(Number(s.multipv) || 1, 1, 20);
    return s;
  })();
  function saveSettings() { store.set('settings', S); }

  /* ------------------------------------------------------------ permainan */
  var game;
  try {
    var saved = store.get('game', null);
    game = new C.Game(saved && saved.fen ? saved.fen : undefined);
    if (saved && saved.moves) {
      for (var gi = 0; gi < saved.moves.length; gi++) {
        var gm = game.pos.parseUci(saved.moves[gi]);
        if (!gm) break;
        game.play(gm);
      }
      if (typeof saved.index === 'number') game.goto(saved.index);
    }
  } catch (e) { game = new C.Game(); }

  function saveGame() { store.set('game', { fen: game.startFen, moves: game.uciMoves(game.moves.length), index: game.index }); }

  /* ------------------------------------------------------------ status UI */
  var eng = null, engineReady = false, analyzing = S.liveAnalysis !== false, paused = false;
  var nets = [], netInfo = null;

  var GLYPH = { 1: '♟', 2: '♞', 3: '♝', 4: '♜', 5: '♛', 6: '♚' };
  var LETTER = { 1: 'P', 2: 'N', 3: 'B', 4: 'R', 5: 'Q', 6: 'K' };

  function setChip(kind, text) {
    var c = $('#engStatus');
    c.className = 'chip ' + kind; c.textContent = text;
  }

  function refreshChip() {
    if (!eng) return;
    var s = eng.state, cur = eng.cur;
    if (s === 'dead') setChip('bad', 'Mesin berhenti');
    else if (s === 'booting' || s === 'off') setChip('warn', 'Memuat mesin…');
    else if (s === 'searching' || s === 'stopping') setChip('busy', cur && cur.type === 'play' ? 'Mesin berpikir…' : 'Menganalisis…');
    else setChip('ok', 'Mesin siap');
  }

  /* --------------------------------------------------------------- papan */
  var boardEl = $('#board'), wrapEl = $('#boardWrap'), arrowsEl = $('#arrows'), ghostEl = $('#ghost');
  var sqEls = [], selected = -1, selMoves = [], drag = null, promoPending = null;

  (function buildBoard() {
    for (var i = 0; i < 64; i++) {
      var d = h('div', 'sq');
      d.dataset.sq = String(i);
      var f = i & 7, r = i >> 3;
      d.classList.add((f + r) % 2 === 0 ? 'd' : 'l');   // a1 gelap
      sqEls[i] = d;
    }
  })();

  function layoutBoard() {
    while (boardEl.firstChild) boardEl.removeChild(boardEl.firstChild);
    for (var row = 0; row < 8; row++) for (var col = 0; col < 8; col++) {
      var sq = S.flip ? row * 8 + (7 - col) : (7 - row) * 8 + col;
      var d = sqEls[sq];
      var cf = d.querySelector('.cf'), cr = d.querySelector('.cr');
      if (cf) d.removeChild(cf);
      if (cr) d.removeChild(cr);
      if (S.coords) {
        if (row === 7) d.appendChild(h('span', 'cf', 'abcdefgh'[sq & 7]));
        if (col === 0) d.appendChild(h('span', 'cr', String((sq >> 3) + 1)));
      }
      boardEl.appendChild(d);
    }
    boardEl.className = S.coords ? 'coords' : '';
  }

  function pieceNode(p) {
    var t = C.typeOf(p), w = C.colorOf(p) === 0;
    var names = {}; names[C.P] = 'p'; names[C.N] = 'n'; names[C.B] = 'b'; names[C.R] = 'r'; names[C.Q] = 'q'; names[C.K] = 'k';
    var n = h('i', 'pc ' + (w ? 'w' : 'b') + ' piece-' + (w ? 'w' : 'b') + names[t]);
    if (window.ChessAssets && window.ChessAssets.pieces) {
      n.style.backgroundImage = 'url(' + window.ChessAssets.pieces + ')';
      n.style.backgroundSize = '600% 200%';
      var col = [C.P,C.N,C.B,C.R,C.Q,C.K].indexOf(t);
      n.style.backgroundPosition = (col * 20) + '% ' + (w ? '0%' : '100%');
      n.textContent = '';
    } else n.textContent = S.pieces === 'letters' ? LETTER[t] : GLYPH[t] + '︎';
    return n;
  }

  var FEEDBACK_POS = { brilliant:[0,0], great:[1,0], best:[2,0], excellent:[3,0], good:[4,0], mistake:[5,0], inaccuracy:[0,1], miss:[1,1], forced:[2,1], book:[3,1], blunder:[4,1], tricky:[5,1] };
  function feedbackNode(kind) {
    var xy = FEEDBACK_POS[kind]; if (!xy || !window.ChessAssets || !window.ChessAssets.feedback) return null;
    var n = h('span', 'feedback-icon fb-' + kind);
    n.style.backgroundImage = 'url(' + window.ChessAssets.feedback + ')';
    n.style.backgroundSize = '600% 200%';
    n.style.backgroundPosition = (xy[0] * 20) + '% ' + (xy[1] * 100) + '%';
    return n;
  }

  function kingSquare(pos, color) {
    for (var i = 0; i < 64; i++) if (pos.board[i] === (C.K | (color << 3))) return i;
    return -1;
  }

  /* Animasi berbasis perbedaan posisi untuk navigasi riwayat (maju/mundur). */
  var shownBoard = null;
  function sqDistance(a,b) { return Math.max(Math.abs((a & 7)-(b & 7)), Math.abs((a >> 3)-(b >> 3))); }
  function planHistoryAnimation(prev,next) {
    var diff=[], vanished=[], appeared=[], usedV={}, usedA={}, moves=[];
    for(var i=0;i<64;i++) if(prev[i]!==next[i]) { diff.push(i); if(prev[i])vanished.push(i); if(next[i])appeared.push(i); }
    if(!diff.length || diff.length>4) return null;
    function nearest(a,match) {
      var best=-1,dist=99;
      vanished.forEach(function(v){if(!usedV[v]&&match(v)){var d=sqDistance(v,a);if(d<dist){dist=d;best=v;}}});
      return best;
    }
    appeared.forEach(function(a){
      var v=nearest(a,function(x){return prev[x]===next[a];});
      if(v>=0){usedV[v]=usedA[a]=true;moves.push({from:v,to:a,code:next[a]});}
    });
    appeared.forEach(function(a){
      if(usedA[a])return;
      var v=nearest(a,function(x){return C.typeOf(prev[x])===C.P&&C.colorOf(prev[x])===C.colorOf(next[a]);});
      if(v>=0){usedV[v]=usedA[a]=true;moves.push({from:v,to:a,code:next[a],promo:true});}
    });
    return {moves:moves,out:vanished.filter(function(v){return !usedV[v];}),inn:appeared.filter(function(a){return !usedA[a];})};
  }
  function runHistoryAnimation(plan,origins,nodes) {
    var speed=motionScale(),maxDuration=0;
    plan.moves.forEach(function(m){
      var dst=nodes[m.to],origin=origins[m.from];
      if(!dst||!origin||!dst.animate)return;
      var rect=dst.getBoundingClientRect(),dx=origin.left-rect.left,dy=origin.top-rect.top;
      if(!dx&&!dy)return;
      var dist=Math.max(1,sqDistance(m.from,m.to)),duration=Math.round(clamp(150+36*dist,170,400)*speed);
      var knight=C.typeOf(m.code)===C.N;
      var frames=[{transform:'translate('+dx+'px,'+dy+'px) scale(1)',filter:'drop-shadow(0 0 0 rgba(0,0,0,0))'}];
      frames.push({offset:.52,transform:'translate('+(dx*.48)+'px,'+(dy*.48)+'px) scale('+(knight?1.2:1.09)+')',filter:'drop-shadow(0 4px 3px rgba(0,0,0,.35))'});
      frames.push({transform:'translate(0,0) scale(1)',filter:'drop-shadow(0 0 0 rgba(0,0,0,0))'});
      dst.style.zIndex='25';
      var animation=dst.animate(frames,{duration:duration,easing:'cubic-bezier(.22,.8,.3,1)'});
      var clean=function(){dst.style.zIndex='';};
      animation.onfinish=clean;animation.oncancel=clean;
      maxDuration=Math.max(maxDuration,duration);
      if(m.promo)dst.classList.add('promotion-pop');
    });
    plan.out.forEach(function(q){
      var node=nodes['out'+q];if(!node||!node.animate)return;
      var a=node.animate([{opacity:1,transform:'scale(1)'},{opacity:1,offset:.5},{opacity:0,transform:'scale(.65)'}],
        {duration:Math.max(190,Math.round((maxDuration*.55+100)*speed)),easing:'ease-in'});
      a.onfinish=a.oncancel=function(){if(node.parentNode)node.parentNode.removeChild(node);};
    });
    plan.inn.forEach(function(q){
      var node=nodes[q];if(node&&node.animate)node.animate([{opacity:0,transform:'scale(.65)'},{opacity:1,transform:'scale(1)'}],
        {duration:Math.max(200,Math.round(Math.max(maxDuration*.8,220)*speed)),easing:'ease-out'});
    });
  }

  function renderBoard() {
    var pos = game.pos, last = game.index > 0 ? game.moves[game.index - 1] : null;
    var chk = pos.inCheck() ? kingSquare(pos, pos.turn) : -1;
    var dests = {};
    for (var i = 0; i < selMoves.length; i++) dests[selMoves[i].to] = selMoves[i].flags & C.F_CAP ? 2 : 1;
    var isMate=!!game.status()&&pos.inCheck();
    boardEl.classList.toggle('mate',isMate);
    var nextBoard=Array.prototype.slice.call(pos.board,0,64), plan=null, origins={}, nodes={};
    /* Jangan gandakan animasi input pemain: langkah langsung tetap memakai animasi overlay yang ada. */
    if(shownBoard && !pendingMoveAnimation && motionAllowed()) {
      try {
        plan=planHistoryAnimation(shownBoard,nextBoard);
        if(plan) plan.moves.forEach(function(m){
          var oldNode=sqEls[m.from].querySelector('.pc:not(.pc-out)');
          origins[m.from]=(oldNode||sqEls[m.from]).getBoundingClientRect();
        });
      } catch(e) { plan=null; }
    }
    for (var sq = 0; sq < 64; sq++) {
      var el = sqEls[sq], p = pos.board[sq];
      var cls = 'sq ' + (((sq & 7) + (sq >> 3)) % 2 === 0 ? 'd' : 'l');
      if (last && (last.from === sq || last.to === sq)) {
        cls += ' last';
        var lg = S.moveClassification ? gradeFor(game.index - 1) : null;
        if (lg && !gradeHidden(lg)) cls += ' g-' + lg.cls;
      }
      if (sq === selected) cls += ' sel';
      if (sq === chk) cls += isMate ? ' chk mate-king' : ' chk';
      if (dests[sq] === 1) cls += ' dest'; else if (dests[sq] === 2) cls += ' destcap';
      if (drag && drag.moved && drag.sq === sq) cls += ' hide';
      el.className = cls;
      var old = el.querySelector('.pc:not(.pc-out)');
      var oldBadge = el.querySelector('.board-feedback');
      if (oldBadge) el.removeChild(oldBadge);
      if (old && el._code === (p || 0) && p) { nodes[sq]=old; continue; }
      if (old) {
        if (plan && plan.out.indexOf(sq)>=0) {
          old.classList.add('pc-out');
          old.style.cssText += ';position:absolute;left:6%;top:6%;width:88%;height:88%;z-index:2';
          nodes['out'+sq]=old;
        } else el.removeChild(old);
      }
      el._code=p||0;
      if(p){var nn=pieceNode(p);el.appendChild(nn);nodes[sq]=nn;}
    }
    if (game.index > 0 && S.moveClassification) {
      var grade = gradeFor(game.index - 1);
      if (grade && !gradeHidden(grade)) {
        var badge = feedbackNode(grade.cls);
        if (badge) { badge.classList.add('board-feedback');
          var to = game.moves[game.index - 1].to, file = to & 7, rank = to >> 3;
          if (file === (S.flip ? 0 : 7)) badge.classList.add('edge-r');
          if (rank === (S.flip ? 0 : 7)) badge.classList.add('edge-t');
          sqEls[game.moves[game.index - 1].to].appendChild(badge); }
      }
    }
    if(plan) { try { runHistoryAnimation(plan,origins,nodes); } catch(e) { /* animasi tidak boleh merusak papan */ } }
    shownBoard=nextBoard;
  }

  // Penilaian untuk ply ke-i (0-based): hasil penilaian cepat lebih diutamakan daripada review penuh.
  function gradeFor(i) {
    var key = game.startFen + '|' + game.uciMoves(i + 1).join(' '), q = moveGrades[i];
    if (q && q.key === key) return q;
    if (review && review.rows && review.rows[i] && review.moves[i] === game.uciMoves(i + 1)[i]) return review.rows[i];
    return null;
  }
  function gradeHidden(g) {
    return (g.cls === 'brilliant' && S.hideBrilliant) || (g.cls === 'great' && S.hideGreat) || (g.cls === 'book' && S.hideBook);
  }

  function sqFromPoint(x, y) {
    var r = boardEl.getBoundingClientRect();
    var c = Math.floor((x - r.left) / r.width * 8), rr = Math.floor((y - r.top) / r.height * 8);
    if (c < 0 || c > 7 || rr < 0 || rr > 7) return -1;
    return S.flip ? rr * 8 + (7 - c) : (7 - rr) * 8 + c;
  }

  function humanTurn() {
    if (game.status()) return false;
    if (S.play.on && game.index === game.moves.length) {
      var engineColor = S.play.color === 'w' ? 1 : 0;
      if (game.pos.turn === engineColor) return false;
    }
    return true;
  }

  function select(sq) {
    selected = sq;
    selMoves = game.pos.legalMoves().filter(function (m) { return m.from === sq; });
    renderBoard();
  }
  function clearSel() { selected = -1; selMoves = []; renderBoard(); }

  function tryMove(from, to, isFromDrag, dragTilt) {
    var cands = selMoves.filter(function (m) { return m.from === from && m.to === to; });
    if (!cands.length) { clearSel(); return; }
    if (cands.length > 1 && cands[0].promo) { askPromotion(cands, isFromDrag, dragTilt); return; }
    playMove(cands[0], null, isFromDrag, dragTilt);
  }

  function askPromotion(cands, isFromDrag, dragTilt) {
    promoPending = cands;
    var box = $('#promoBtns'); box.textContent = '';
    var color = game.pos.turn;
    [C.Q, C.R, C.B, C.N].forEach(function (t) {
      var m = cands.filter(function (x) { return x.promo === t; })[0];
      if (!m) return;
      var b = h('button');
      b.appendChild(pieceNode(t | (color << 3)));
      b.onclick = function () { $('#promo').hidden = true; promoPending = null; playMove(m, null, isFromDrag, dragTilt); };
      box.appendChild(b);
    });
    $('#promo').hidden = false;
  }
  $('#promo').addEventListener('click', function (e) {
    if (e.target === this) { this.hidden = true; promoPending = null; clearSel(); }
  });

  function playMove(m, soundKind, isFromDrag, dragTilt) {
    var fromEl=sqEls[m.from],moving=fromEl.querySelector('.pc'),piece=game.pos.board[m.from];
    var capturedSq=m.to;if(m.flags&C.F_EP)capturedSq=m.to+(C.colorOf(piece)===0?-8:8);
    var capEl=sqEls[capturedSq],capNode=capEl&&capEl.querySelector('.pc');
    pendingMoveAnimation={from:m.from,to:m.to,isFromDrag:!!isFromDrag,dragTilt:Number(dragTilt)||0,fromRect:fromEl.getBoundingClientRect(),toRect:sqEls[m.to].getBoundingClientRect(),movingNode:moving?moving.cloneNode(true):pieceNode(piece),capturedNode:capNode?capNode.cloneNode(true):null,capturedRect:capEl?capEl.getBoundingClientRect():null,promo:!!m.promo};
    if(m.flags&C.F_CASTLE){var rookFrom=m.to>m.from?m.from+3:m.from-4,rookTo=m.to>m.from?m.from+1:m.from-1,rookEl=sqEls[rookFrom],rookNode=rookEl&&rookEl.querySelector('.pc');if(rookNode)pendingMoveAnimation.rook={fromRect:rookEl.getBoundingClientRect(),toRect:sqEls[rookTo].getBoundingClientRect(),node:rookNode.cloneNode(true)};}
    game.play(m);var st=game.status();
    if(st){if(game.pos.inCheck()){playSound('move-check');setTimeout(function(){playSound('game-end');},230);}else playSound('game-end');}
    else if(game.pos.inCheck())playSound('move-check');else if(m.promo)playSound('promote');else if(m.flags&C.F_CASTLE)playSound('castle');else if(pendingMoveAnimation.capturedNode)playSound('capture');else playSound(soundKind||'move-self');
    afterChange();
  }

  wrapEl.addEventListener('pointerdown', function (e) {
    if (!$('#promo').hidden) return;
    var sq = sqFromPoint(e.clientX, e.clientY);
    if (sq < 0) return;
    if (selected >= 0 && selMoves.some(function (m) { return m.to === sq; })) { tryMove(selected, sq); return; }
    var p = game.pos.board[sq];
    if (p && C.colorOf(p) === game.pos.turn && humanTurn()) {
      select(sq);
      drag = { sq: sq, x: e.clientX, y: e.clientY, lastX:e.clientX, lastY:e.clientY, lastTime:Date.now(), angle:0, moved: false };
      try { wrapEl.setPointerCapture(e.pointerId); } catch (x) { /* abaikan */ }
    } else clearSel();
  });
  wrapEl.addEventListener('pointermove', function (e) {
    if (!drag) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 8) {
      drag.moved = true;
      ghostEl.textContent = '';
      ghostEl.appendChild(pieceNode(game.pos.board[drag.sq]));
      ghostEl.classList.add('drag-active');
      ghostEl.style.display = 'block';
      renderBoard();
    }
    if (drag.moved) {
      var now=Date.now(),dt=Math.max(1,now-drag.lastTime),vx=(e.clientX-drag.lastX)/dt,vy=(e.clientY-drag.lastY)/dt;
      drag.angle=clamp(vx*1.35+vy*.16,-9,9);
      var ghostPiece=ghostEl.querySelector('.pc');
      if(ghostPiece)ghostPiece.style.transform='scale(1.27) rotate('+drag.angle+'deg)';
      ghostEl.style.left = e.clientX + 'px'; ghostEl.style.top = e.clientY + 'px';
      drag.lastX=e.clientX;drag.lastY=e.clientY;drag.lastTime=now;
    }
  });
  function endDrag(e, cancel) {
    if (!drag) return;
    var d = drag; drag = null;
    ghostEl.style.display = 'none'; ghostEl.classList.remove('drag-active');
    if (d.moved) {
      var sq = cancel ? -1 : sqFromPoint(e.clientX, e.clientY);
      if (sq >= 0 && sq !== d.sq && selMoves.some(function (m) { return m.to === sq; })) tryMove(d.sq, sq, true, d.angle);
      else clearSel();
    } else renderBoard();
  }
  wrapEl.addEventListener('pointerup', function (e) { endDrag(e, false); });
  wrapEl.addEventListener('pointercancel', function (e) { endDrag(e, true); });

  /* -------------------------------------------------------------- panah */
  var SVGNS = 'http://www.w3.org/2000/svg';
  var ARROW_COLORS = ['#3fb27f', '#4a90d9', '#e0a030'];

  function center(sq) {
    var f = sq & 7, r = sq >> 3;
    return { x: (S.flip ? 7 - f : f) + 0.5, y: (S.flip ? r : 7 - r) + 0.5 };
  }

  function svgEl(tag, attrs) {
    var e = document.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    return e;
  }
  // Panah simetris: batang dari pusat petak asal, kepala segitiga sama kaki dengan ujung
  // tepat di pusat petak tujuan. Satu <g> berisi batang + kepala sehingga opasitas tidak menumpuk.
  function drawArrow(pts, color) {
    var n = pts.length, t = pts[n - 1], q = pts[n - 2];
    var dx = t.x - q.x, dy = t.y - q.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
    var HL = 0.5, HW = 0.25, SW = 0.2;
    var bx = t.x - ux * HL, by = t.y - uy * HL;
    var d = 'M ' + pts[0].x + ' ' + pts[0].y;
    for (var i = 1; i < n - 1; i++) d += ' L ' + pts[i].x + ' ' + pts[i].y;
    d += ' L ' + bx + ' ' + by;
    var g = svgEl('g', { opacity: '0.85' });
    g.appendChild(svgEl('path', { d: d, fill: 'none', stroke: color, 'stroke-width': SW, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }));
    g.appendChild(svgEl('polygon', { fill: color, points: t.x + ',' + t.y + ' ' + (bx - uy * HW) + ',' + (by + ux * HW) + ' ' + (bx + uy * HW) + ',' + (by - ux * HW) }));
    arrowsEl.appendChild(g);
  }

  function renderArrows() {
    while (arrowsEl.firstChild) arrowsEl.removeChild(arrowsEl.firstChild);
    if (!S.arrows || game.status()) return;
    var u = null, color = ARROW_COLORS[0];
    if (S.arrowMode === 'alternative') {
      // Top Alternatif: langkah terbaik di posisi SEBELUM langkah yang sedang ditampilkan.
      var g = game.index > 0 ? gradeFor(game.index - 1) : null;
      var prevRec = game.index > 0 ? evalCache[keyAt(game.index - 1)] : null;
      u = (g && g.best) || (prevRec && prevRec.best); color = ARROW_COLORS[2];
    } else {
      // Top Lanjutan: langkah terbaik engine untuk posisi sekarang (bukan langkah yang dimainkan).
      // Gunakan PV terbaik yang sudah tersedia meskipun pencarian baru saja selesai.
      // Job yang selesai tidak membuat suggestion arrow menjadi hilang.
      var ln = an.lines[1]; u = ln && ln.pv && ln.pv[0];
    }
    if (!u || u.length < 4) return;
    var from = C.sqFrom(u.substr(0, 2)), to = C.sqFrom(u.substr(2, 2));
    if (from < 0 || to < 0) return;
    var a = center(from), b = center(to), dx = b.x - a.x, dy = b.y - a.y;
    var pts;
    if (Math.abs(dx) * Math.abs(dy) === 2)   // kuda: bentuk L, sumbu panjang dahulu
      pts = Math.abs(dy) > Math.abs(dx) ? [a, { x: a.x, y: b.y }, b] : [a, { x: b.x, y: a.y }, b];
    else pts = [a, b];
    drawArrow(pts, color);
  }

  /* ------------------------------------------------------------- status */
  function renderStatus() {
    var st = game.status(), el = $('#status');
    el.className = '';
    if (st) { el.textContent = st.reason + ' — ' + st.result; el.className = 'over'; }
    else if (eng && eng.cur && eng.cur.type === 'play' && eng.state === 'searching') el.textContent = 'Mesin berpikir…';
    else {
      var t = game.pos.turn ? 'Giliran hitam' : 'Giliran putih';
      if (game.pos.inCheck()) { t += ' — skak!'; el.className = 'check'; }
      el.textContent = t;
    }
    $('#bStart').disabled = $('#bPrev').disabled = game.index === 0;
    $('#bNext').disabled = $('#bEnd').disabled = game.index === game.moves.length;
  }

  function renderMoves() {
    var box = $('#movelist'); box.textContent = '';
    if (!game.moves.length) { box.appendChild(h('div', 'empty', 'Belum ada langkah.')); }
    var white = game.start.turn === 0, num = game.start.full, i = 0, n = game.moves.length;
    while (i < n) {
      box.appendChild(h('div', 'num', num + '.'));
      if (!white) { box.appendChild(h('div', 'mv', '…')); box.appendChild(plyCell(i)); i++; }
      else {
        box.appendChild(plyCell(i)); i++;
        if (i < n) { box.appendChild(plyCell(i)); i++; } else box.appendChild(h('div'));
      }
      num++; white = true;
    }
    $('#fenShow').textContent = game.pos.fen();
    var cur = box.querySelector('.cur');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }
  function plyCell(i) {
    var d = h('div', 'mv' + (game.index === i + 1 ? ' cur' : ''));
    d.appendChild(h('span', 'san', game.moves[i].san));
    var g = S.moveClassification ? gradeFor(i) : null;
    if (g && !gradeHidden(g)) { var bd = feedbackNode(g.cls); if (bd) d.appendChild(bd); }
    d.onclick = function () { game.goto(i + 1); afterChange(); };
    return d;
  }

  /* ------------------------------------------------------------ analisis */
  var an = freshAn();
  function freshAn() { return { job: null, key: '', lines: {}, depth: 0, seldepth: 0, nps: 0, nodes: 0, hashfull: 0, time: 0, done: false }; }

  // Analisis per langkah: evaluasi posisi sebelum dan sesudah setiap ply.
  var review = { active: false, done: false, index: 0, scores: [], secondScores: [], best: [], rows: [], moves: [], fen: '', depth: 14 };
  var moveGrades = Object.create(null);

  /* Klasifikasi langkah memakai CACHE evaluasi per posisi (kunci = 4 kolom pertama FEN).
   * - Live Analysis selalu mendapat prioritas; hasilnya otomatis disalin ke cache bila sudah cukup dalam.
   * - Pencarian klasifikasi ("cls") hanya mengisi posisi yang belum punya evaluasi, dan hanya berjalan
   *   bila Live Analysis posisi aktif sudah "matang" (depth >= LIVE_READY) serta memberi jeda CLS.SLICE.
   * - Evaluasi "sebelum" suatu langkah = evaluasi "sesudah" langkah sebelumnya (posisi yang sama),
   *   sehingga tidak ada dua pencarian berbeda yang saling bertabrakan noise-nya. */
  var CLS = { DEPTH: 16, MIN: 12, LIVE_READY: 12, DEEP: 20, DEEP_OK: 18, TIME_NEW: 3000, TIME_OLD: 2500, TIME_DEEP: 8000, SLICE: 1500 };
  var evalCache = Object.create(null), clsAttempts = Object.create(null), termChecked = Object.create(null);
  var lastClsEnd = 0, clsTimer = 0;
  var reviewPlayers = { white:'Putih', black:'Hitam' };
  function reviewScore(sc, turn) {
    if (!sc) return null;
    // UCI score selalu dikonversi ke sudut pandang Putih agar posisi sebelum/sesudah
    // dapat dibandingkan tanpa membalik tanda secara keliru.
    var sign = turn === 0 ? 1 : -1;
    return sc.type === 'mate' ? (sc.value > 0 ? 30000 : -30000) * sign : sc.value * sign;
  }
  function reviewJob(index) {
    var pos = game.positionAt(index);
    return { type: 'review', reviewIndex: index, startFen: game.startFen,
      moves: game.uciMoves(index), pos: pos, go: 'depth ' + review.depth,
      options: { MultiPV: 2, UCI_LimitStrength: 'false', 'Skill Level': 20 }, cancelled: false };
  }
  var OPENING_BOOK_LINES = [
    'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7',
    'e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6',
    'd2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8',
    'd2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6',
    'e2e4 e7e6 d2d4 d7d5 b1c3 f8b4',
    'e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5',
    'g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d3 e8g8',
    'c2c4 e7e5 b1c3 g8f6 g2g3 d7d5'
  ].map(function (s) { return s.split(' '); });
  // Book = posisi sesudah langkah ada di jalur teori (openings.js: database ECO). Cadangan: daftar kecil di atas.
  function isBookMove(index, uci) {
    var BK = window.OPENING_BOOK;
    if (BK && index < 40 && index < game.moves.length && BK[keyAt(index + 1)]) return true;
    var prefix = game.uciMoves(index).concat([uci]);
    return prefix.length <= 10 && OPENING_BOOK_LINES.some(function (line) {
      return prefix.length <= line.length && prefix.every(function (m, i) { return line[i] === m; });
    });
  }
  // Expected score 0..1 dari evaluasi centipawn. Aproksimasi, bukan rumus internal Chess.com.
  function expectedPoints(cp) { cp=Math.max(-1500,Math.min(1500,cp)); return 1/(1+Math.exp(-cp/240)); }
  function wpOf(cp) { cp = Math.max(-1000, Math.min(1000, cp)); return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1); }
  var MAT_VAL = {}; MAT_VAL[C.P] = 1; MAT_VAL[C.N] = 3; MAT_VAL[C.B] = 3; MAT_VAL[C.R] = 5; MAT_VAL[C.Q] = 9;
  function matDiff(pos, color) {
    var s = 0;
    for (var i = 0; i < 64; i++) { var p = pos.board[i]; if (!p) continue; s += (MAT_VAL[C.typeOf(p)] || 0) * (C.colorOf(p) === color ? 1 : -1); }
    return s;
  }
  // Pengorbanan nyata: sampai ply ke-4 PV (setelah balasan lawan) materi pemain masih turun >= 2 poin.
  // Pertukaran biasa (kehilangan lalu merebut kembali) tidak dihitung.
  function isSacrifice(before, pv) {
    if (!pv || pv.length < 2) return false;
    var p = before.clone(), us = before.turn, base = matDiff(p, us), last = null;
    for (var i = 0; i < pv.length && i < 4; i++) {
      var m = p.parseUci(pv[i]);
      if (!m) break;
      p.make(m);
      if (i % 2 === 1) last = matDiff(p, us) - base;
    }
    return last !== null && last <= -2;
  }
  // Materi terbesar yang bisa direbut pihak yang jalan lewat pertukaran di petak sq.
  function exchange(pos, sq) {
    var victim = MAT_VAL[C.typeOf(pos.board[sq])] || 0, best = 0;
    pos.legalMoves().forEach(function (m) {
      if (m.to !== sq) return;
      var p = pos.clone(); p.make(m);
      best = Math.max(best, victim - exchange(p, sq));
    });
    return best;
  }
  // Perwira (bukan pion) sengaja dibiarkan bisa direbut dengan rugi bersih >= 2 poin.
  function leavesPiece(before, uci) {
    var p = before.clone(), m = p.parseUci(uci);
    if (!m) return false;
    var us = before.turn, enemyBefore = before.clone(), threatenedBefore = {};
    // Jangan anggap Brilliant bila perwira tersebut memang sudah bisa dimakan sebelumnya.
    enemyBefore.turn = 1 - us; enemyBefore.ep = -1;
    enemyBefore.legalMoves().forEach(function (reply) {
      var victim = enemyBefore.board[reply.to];
      if (victim && C.colorOf(victim) === us && C.typeOf(victim) !== C.P && C.typeOf(victim) !== C.K)
        threatenedBefore[reply.to] = true;
    });
    p.make(m);
    // Hanya perwira yang baru menjadi sasaran taktis setelah langkah ini.
    return p.board.some(function (x, sq) {
      return !!x && C.colorOf(x) === us && C.typeOf(x) !== C.P && C.typeOf(x) !== C.K &&
        !threatenedBefore[sq] && exchange(p, sq) >= 2;
    });
  }
  // Sudah ada perwira kita yang bisa direbut dengan untung >= 2 SEBELUM langkah ini? (pengorbanan lama)
  // Bila ya, PV mesin yang berisi hilangnya perwira itu bukan hasil langkah ini -> bukan Brilliant.
  function alreadyHanging(before) {
    var us = before.turn, e = before.clone();
    e.turn = 1 - us; e.ep = -1;
    return e.board.some(function (x, sq) {
      return !!x && C.colorOf(x) === us && C.typeOf(x) !== C.P && C.typeOf(x) !== C.K && exchange(e, sq) >= 2;
    });
  }
  // Tricky: ancaman baru (skakmat 1 langkah atau garpu) dari buah yang tidak bisa direbut.
  function makesThreat(before, uci) {
    var p = before.clone(), m = p.parseUci(uci);
    if (!m) return false;
    var us = before.turn, fwd = (m.to >> 3) - (m.from >> 3);
    if ((us === 0 ? fwd : -fwd) < 0 || p.board[m.to]) return false; // langkah mundur / makan biasa
    p.make(m);
    if (p.inCheck()) {
      // skak sekaligus menyerang perwira lain
      if (exchange(p, m.to) > 0) return false;
    } else if (exchange(p, m.to) > 0) return false;
    var check = p.inCheck(), mine = MAT_VAL[C.typeOf(p.board[m.to])] || 100;
    var q = p.clone(); q.turn = us; q.ep = -1;
    var seen = {}, targets = check ? 1 : 0, mate = false;
    q.legalMoves().forEach(function (n) {
      var t = q.board[n.to];
      if (n.from === m.to && t && !seen[n.to] && C.typeOf(t) !== C.K) {
        seen[n.to] = true;
        if ((MAT_VAL[C.typeOf(t)] || 0) > mine || (C.typeOf(t) !== C.P && exchange(q, n.to) > 0)) targets++;
      }
      if (!check && !mate) { var r = q.clone(); r.make(n); if (r.inCheck() && !r.legalMoves().length) mate = true; }
    });
    return mate || targets >= 2;
  }
  function zone(w) { return w < 35 ? 0 : w > 65 ? 2 : 1; }
  // Langkah ini merebut kembali bidak yang baru saja memakan (rekaptur sederhana)?
  function isRecapture(index) {
    if (index < 1) return false;
    var prev = game.moves[index - 1], cur = game.moves[index];
    return !!(prev && cur && prev.to === cur.to && /x/.test(prev.san));
  }
  // Urutan: Forced, Book, Brilliant, Great, Best, Miss, Tricky, lalu tabel peluang menang.
  // isBest   : langkah yang dimainkan = langkah terbaik mesin (atau setara).
  // solid    : evaluasi cukup dalam/diverifikasi. Brilliant & Great HANYA diberikan bila solid;
  //            bila belum, hasilnya sementara "Best" dengan penanda pending (diverifikasi lebih dalam).
  // Hasil: [label, simbol, kelas, pending]
  function gradeMove(before, uci, isBest, bestPv, moverBefore, moverAfter, moverSecond, index, solid) {
    var wB = wpOf(moverBefore), wA = wpOf(moverAfter);
    var loss = isBest ? 0 : Math.max(0, expectedPoints(moverBefore) - expectedPoints(moverAfter)), near = isBest || loss <= 0.02;
    if (before.legalMoves().length === 1) return ['Forced', '↗', 'forced'];
    if (isBookMove(index, uci) && loss <= 0.05) return ['Book', '▤', 'book'];
    var wS = (moverSecond === null || moverSecond === undefined) ? null : wpOf(moverSecond);
    var recap = isRecapture(index), pend = false;
    // Brilliant: langkah terbaik/hampir terbaik dengan pengorbanan nyata yang bertahan di PV,
    // posisi sesudahnya tidak buruk, sebelumnya belum menang telak, dan bukan satu-satunya
    // langkah yang "kebetulan" sama baiknya dengan alternatif.
    if (near && wB < 85 && wA >= 50 && !recap && (wS === null || wA - wS >= 4) &&
        (leavesPiece(before, uci) || (isBest && bestPv && bestPv[0] === uci && !alreadyHanging(before) && isSacrifice(before, bestPv)))) {
      if (solid) return ['Brilliant', '!!', 'brilliant'];
      pend = true;
    }
    // Great: langkah terbaik yang kritis — mengubah kalah menjadi imbang / imbang menjadi menang,
    // atau satu-satunya langkah yang mempertahankan posisi. Bukan rekaptur biasa, bukan posisi menang telak.
    if (isBest && wS !== null && !recap && wB < 90) {
      var gap = wA - wS;
      if ((zone(wS) < zone(wA) && gap >= 12) || (gap >= 20 && wA >= 30)) {
        if (solid) return ['Great', '!', 'great'];
        pend = true;
      }
    }
    var out;
    if (isBest) out = ['Best', '★', 'best'];
    else {
      var pg = index > 0 ? gradeFor(index - 1) : null;
      if (pg && (pg.cls === 'mistake' || pg.cls === 'blunder') && wB >= 65 && wA <= 65 && loss > 0.05)
        out = ['Miss', '×', 'miss'];
      else if (loss > 0.02 && loss <= 0.10 && makesThreat(before, uci)) out = ['Tricky', '?!', 'tricky'];
      else if (loss <= 0.02) out = ['Excellent', '✓', 'excellent'];
      else if (loss <= 0.05) out = ['Good', '✓', 'good'];
      else {
        // Tabel Expected Points: <=0.10 Inaccuracy, <=0.20 Mistake, selebihnya Blunder. Batas keparahan bila
        // posisi masih jelas menang sesudah langkah (menghindari "blunder" palsu saat +9 menjadi +6):
        // EP sesudah >=0.90 -> paling buruk Good, >=0.80 -> Inaccuracy, >=0.65 -> Mistake.
        var epA = expectedPoints(moverAfter);
        var cap = epA >= 0.90 ? 2 : epA >= 0.80 ? 3 : epA >= 0.65 ? 4 : 5;
        var lvl = Math.min(loss <= 0.10 ? 3 : loss <= 0.20 ? 4 : 5, cap);
        out = lvl === 2 ? ['Good', '✓', 'good'] : lvl === 3 ? ['Inaccuracy', '?!', 'inaccuracy'] :
          lvl === 4 ? ['Mistake', '?', 'mistake'] : ['Blunder', '??', 'blunder'];
      }
    }
    out.push(pend);
    return out;
  }
  // SUMBER TUNGGAL: baris laporan Review diambil dari klasifikasi cache (moveGrades) yang sama dengan badge di
  // papan, daftar Langkah, dan Live Analysis. Review hanya menambah evaluasi ke cache; tidak punya rumus sendiri.
  function reviewRowFor(index) {
    regradePly(index, game.uciMoves(game.moves.length));
    var g = moveGrades[index];
    if (!g) return { index: index, uci: review.moves[index], loss: null, lossWp: null, label: 'Tidak Dinilai', symbol: '—', cls: 'unknown', best: review.best[index] };
    return { index: index, uci: g.uci, loss: g.loss, lossWp: g.lossWp, label: g.label, symbol: g.symbol, cls: g.cls, best: g.best, pending: g.pending };
  }
  function rebuildReviewRows() {
    if (!review.done) return;
    review.rows = [];
    for (var i = 0; i < review.moves.length; i++) review.rows.push(reviewRowFor(i));
  }
  /* ------------------------------------------- cache evaluasi + antrean klasifikasi */
  function keyOfFen(fen) { return fen.split(' ').slice(0, 4).join(' '); }
  function fenAt(n) { return n <= 0 ? game.startFen : game.moves[n - 1].fen; }
  function keyAt(n) { return keyOfFen(fenAt(n)); }
  function moveKeyAt(i, all) { return game.startFen + '|' + all.slice(0, i + 1).join(' '); }
  function cpWhite(score, turn) { return reviewScore(score, turn); }
  function isDeepRec(r) { return !!r && (r.deep || r.terminal || r.depth >= CLS.DEEP_OK); }
  function recOk(r) { return !!r && (r.terminal || r.depth >= CLS.MIN || r.done); }

  // Posisi berakhir (skakmat/stalemate) tidak perlu mesin.
  function ensureTerminal(n) {
    var key = keyAt(n);
    if (evalCache[key] || termChecked[key]) return;
    termChecked[key] = true;
    var p;
    try { p = C.Position.fromFen(fenAt(n)); } catch (e) { return; }
    if (p.legalMoves().length) return;
    evalCache[key] = { depth: 99, terminal: true, best: null, pv: [], second: null, secondMove: null,
      white: p.inCheck() ? (p.turn === 0 ? -30000 : 30000) : 0 };
  }
  function cacheRec(n) { ensureTerminal(n); return evalCache[keyAt(n)] || null; }

  function cacheMerge(key, rec) {
    var old = evalCache[key];
    if (!old) { evalCache[key] = rec; return true; }
    if (old.terminal) return false;
    var deeper = rec.depth > old.depth || (rec.depth === old.depth && old.second === null && rec.second !== null);
    rec.done = !!(rec.done || old.done); rec.deep = !!(rec.deep || old.deep);
    if (deeper || (rec.deep && !old.deep)) { evalCache[key] = rec; return true; }
    old.done = rec.done; old.deep = rec.deep;
    return false;
  }

  // Salin hasil Live Analysis ke cache. Hanya saat baris 1 dan 2 berasal dari depth yang sama.
  function liveToCache(job) {
    var l1 = an.lines[1], l2 = an.lines[2];
    if (!l1 || !l1.pv.length || l1.depth < CLS.MIN) return false;
    var multi = !!l2 && l2.depth === l1.depth;
    if (!multi && job.pos.legalMoves().length > 1) return false;
    var rec = { depth: l1.depth, best: l1.pv[0], pv: l1.pv.slice(0, 12), white: reviewScore(l1.score, job.pos.turn),
      second: multi ? reviewScore(l2.score, job.pos.turn) : null, secondMove: multi && l2.pv.length ? l2.pv[0] : null,
      done: false, deep: false };
    var changed = cacheMerge(job.key, rec);
    if (changed) regradeKey(job.key);
    return changed;
  }

  // Menilai ply ke-i dari dua rekaman cache. Hasil: [label, simbol, kelas, pending] + info.
  function gradeFromRecs(i, a, b) {
    var uci = game.moves[i].uci, before = C.Position.fromFen(fenAt(i));
    var sg = before.turn === 0 ? 1 : -1, mB = a.white * sg, mA = b.white * sg, mS = a.second === null ? null : a.second * sg;
    var isBest = uci === a.best;
    if (isBest) mA = mB;                                              // satu pencarian yang sama -> konsisten
    else if (a.secondMove === uci && a.second !== null) mA = mS;      // langkah = baris ke-2 dari pencarian yang sama
    if (!isBest && expectedPoints(mA) >= expectedPoints(mB) - 0.003) isBest = true;          // setara terbaik (selisih kebisingan)
    var solid = isDeepRec(a) && (isDeepRec(b) || isBest);
    var res = gradeMove(before, uci, isBest, a.pv, mB, mA, mS, i, solid);
    // Kesalahan berat dari evaluasi yang belum diverifikasi dalam sering keliru (taktik jauh / mat yang baru
    // terlihat di depth tinggi, atau depth kedua posisi tidak sama). Tampilkan sementara paling berat
    // "Inaccuracy" (pending) sampai kedua posisi diverifikasi; setelah itu label penuh dipakai.
    if (!solid && (res[2] === 'mistake' || res[2] === 'blunder' || res[2] === 'miss')) res = ['Inaccuracy', '?!', 'inaccuracy', true];
    return { res: res, solid: solid, lossCp: isBest ? 0 : Math.max(0, mB - mA), lossWp: isBest ? 0 : Math.max(0, wpOf(mB) - wpOf(mA)) };
  }

  function regradePly(i, all) {
    var a = cacheRec(i), b = cacheRec(i + 1);
    if (!a || !b || !recOk(a) || !recOk(b)) return false;
    var key = moveKeyAt(i, all), old = moveGrades[i];
    var sig = [a.depth, a.deep ? 1 : 0, a.second === null ? 0 : 1, a.best, b.depth, b.deep ? 1 : 0, b.white].join(',');
    if (old && old.key === key && old.sig === sig) return false;     // tidak ada yang berubah
    var g = gradeFromRecs(i, a, b);
    moveGrades[i] = { sig: sig, key: key, index: i, uci: game.moves[i].uci, label: g.res[0], symbol: g.res[1], cls: g.res[2], pending: !!g.res[3], verified: g.solid,
      best: a.best, loss: g.lossCp, lossWp: g.lossWp };
    return !old || old.key !== key || old.cls !== g.res[2] || old.pending !== !!g.res[3];
  }

  var regradeQueued = false;
  function regradeKey(key) {
    if (!S.moveClassification) { scheduleLines(); return; }
    var all = game.uciMoves(game.moves.length), prevChanged = false, any = false;
    for (var i = 0; i < game.moves.length; i++) {
      var hit = keyAt(i) === key || keyAt(i + 1) === key;
      if (hit || prevChanged) { prevChanged = regradePly(i, all); any = any || prevChanged; } else prevChanged = false;
    }
    if (any && !regradeQueued) {
      regradeQueued = true;
      raf(function () { regradeQueued = false; renderBoard(); renderMoves(); renderArrows(); if (review.done) { rebuildReviewRows(); renderReview(); } });
    }
  }
  function regradeAll() {
    if (!S.moveClassification) return;
    var all = game.uciMoves(game.moves.length);
    for (var i = 0; i < game.moves.length; i++) regradePly(i, all);
  }

  function clsWanted() { return !!eng && engineReady && !review.active && !paused && (S.moveClassification !== false || S.arrowMode === 'alternative'); }

  function mkClsTask(n, deep) {
    return { key: keyAt(n), fen: fenAt(n), deep: deep, time: Math.round((deep ? CLS.TIME_DEEP : (n >= game.index - 1 ? CLS.TIME_NEW : CLS.TIME_OLD)) * (1 + 1.5 * (clsAttempts[keyAt(n) + (deep ? 'D' : 'S')] || 0))) };
  }
  // Posisi berikutnya yang butuh pencarian. Terbaru dulu; verifikasi dalam hanya untuk kandidat penting.
  function nextClsTask() {
    if (!clsWanted() || game.index < 1) return null;
    var n = game.index, full = S.moveClassification !== false, lo = full ? 0 : n - 1, i, p;
    for (i = n - 1; i >= lo; i--) {
      for (var k = 1; k >= 0; k--) {
        if (!full && k === 1) continue;
        p = i + k;
        var r = cacheRec(p);
        if (r && recOk(r)) continue;
        if ((clsAttempts[keyAt(p) + 'S'] || 0) >= 2) continue;
        return mkClsTask(p, false);
      }
    }
    if (!full) return null;
    var dt = deepTargets();
    return dt.length ? mkClsTask(dt[0], true) : null;
  }
  // Posisi yang perlu diverifikasi lebih dalam (depth 20): kandidat Brilliant/Great (sementara "pending") dan
  // Mistake/Blunder/Miss. Semua langkah yang dinilai Inaccuracy ke atas (seluruh partai) ikut diverifikasi.
  function deepTargets() {
    var out = [], seen = {};
    if (S.moveClassification === false) return out;
    var limit = game.moves.length;
    for (var i = limit - 1; i >= 0; i--) {
      var g = moveGrades[i];
      if (!g || g.verified) continue;
      var bad = g.cls === 'mistake' || g.cls === 'blunder' || g.cls === 'miss' || g.cls === 'inaccuracy' || g.cls === 'tricky';
      if (!(g.pending || g.cls === 'brilliant' || g.cls === 'great' || bad)) continue;
      for (var q = 0; q <= 1; q++) {
        var rr = cacheRec(i + q), k = keyAt(i + q);
        if (!rr || isDeepRec(rr) || seen[k] || (clsAttempts[k + 'D'] || 0) >= 2) continue;
        seen[k] = true; out.push(i + q);
      }
    }
    return out;
  }

  function liveSettled() {
    return !!an.job && an.key === keyAt(game.index) && (an.depth >= CLS.LIVE_READY || an.done);
  }
  // Berapa ms lagi pencarian klasifikasi boleh memakai mesin. 0 = boleh sekarang, Infinity = Live belum matang.
  function liveWait() {
    if (!analyzing || game.status()) return 0;
    if (review.done && deepTargets().length) return 0;     // baru selesai Review: verifikasi taktik dulu
    if (!liveSettled()) return Infinity;
    return Math.max(0, lastClsEnd + CLS.SLICE - Date.now());
  }

  function makeClsJob(t) {
    var turn = 0;
    try { turn = C.Position.fromFen(t.fen).turn; } catch (e) { /* abaikan */ }
    return { type: 'cls', key: t.key, deep: t.deep, startFen: t.fen, moves: [], turn: turn, lines: {},
      go: 'depth ' + (t.deep ? CLS.DEEP : CLS.DEPTH) + ' movetime ' + t.time,
      options: { MultiPV: 2, UCI_LimitStrength: 'false', 'Skill Level': 20 }, cancelled: false };
  }

  function clsStore(job, completed) {
    var l1 = job.lines[1], l2 = job.lines[2];
    var tag = job.key + (job.deep ? 'D' : 'S');
    if (completed) clsAttempts[tag] = (clsAttempts[tag] || 0) + 1;
    if (!l1 || !l1.pv.length) return;
    if (!completed && l1.depth < CLS.MIN) return;
    var multi = !!l2 && l2.pv.length && Math.abs(l2.depth - l1.depth) <= 1;
    var rec = { depth: l1.depth, best: l1.pv[0], pv: l1.pv.slice(0, 12), white: l1.white,
      second: multi ? l2.white : null, secondMove: multi ? l2.pv[0] : null, done: !!completed, deep: !!(completed && job.deep) };
    if (cacheMerge(job.key, rec)) regradeKey(job.key);
  }

  // Dipanggil dari scheduleEngine/onInfo: mulai pencarian klasifikasi bila Live Analysis sudah memberi giliran.
  function clsKick() {
    if (clsTimer) { clearTimeout(clsTimer); clsTimer = 0; }
    if (!clsWanted() || review.active) return;
    if (eng.state === 'searching' && eng.cur && eng.cur.type === 'cls') return;
    if (!game.status() && S.play.on && game.index === game.moves.length && game.pos.turn === (S.play.color === 'w' ? 1 : 0)) return;
    var t = nextClsTask();
    if (!t) return;
    var wait = liveWait();
    if (wait === Infinity) return;                     // onInfo akan memanggil lagi saat Live matang