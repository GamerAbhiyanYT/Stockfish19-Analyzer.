/* Classification V4 — multi-ply tactical evidence for Stockfish 19.
 * Uses legal PV replay, material trajectories and forcing continuations.
 * This module is original application code; it does not import upstream classifier source.
 */
(function(root){
 'use strict';
 var VALUE={p:1,n:3,b:3,r:5,q:9,k:0};
 function material(pos,color){var n=0;for(var i=0;i<64;i++){var p=pos.board[i];if(p)n+=(VALUE[String(p).toLowerCase()]||0)*(pos.constructor && root.Chess && root.Chess.colorOf(p)===color?1:-1);}return n;}
 function auditPv(before,uci,pv){
  if(!before||!Array.isArray(pv)||pv.length<3||pv[0]!==uci)return {valid:false,sacrifice:false,forcing:false,plies:0,materialLoss:0};
  var p=before.clone(),us=before.turn,base=material(p,us),snap=[],forcing=false,valid=0;
  for(var i=0;i<Math.min(pv.length,10);i++){
   var m=p.parseUci(pv[i]);if(!m)return {valid:false,sacrifice:false,forcing:false,plies:valid,materialLoss:0};
   var captured=p.board[m.to],wasCheck=p.inCheck();p.make(m);valid++;
   var gain=captured? (VALUE[String(captured).toLowerCase()]||0):0;
   if(i>=2&&(p.inCheck()||gain>=3))forcing=true;
   if(valid>=2)snap.push({ply:valid,material:material(p,us)-base});
  }
  var last=snap.length?snap[snap.length-1].material:0;
  var min=0;snap.forEach(function(x){min=Math.min(min,x.material);});
  // Require a real net material concession that remains after several best replies.
  var sacrifice=valid>=4&&last<=-2&&min<=-2;
  return {valid:true,sacrifice:sacrifice,forcing:forcing,plies:valid,materialLoss:Math.max(0,-last),minimumLoss:Math.max(0,-min)};
 }
 function multiPlyThreat(before,uci,pv){
  var a=auditPv(before,uci,pv);
  if(!a.valid||a.plies<4)return false;
  // A threat must appear after the opponent's reply, not merely be the initial move.
  return a.forcing;
 }
 root.ClassificationV4={VERSION:4,auditPv:auditPv,multiPlyThreat:multiPlyThreat};
 if(typeof module!=='undefined'&&module.exports)module.exports=root.ClassificationV4;
})(typeof self!=='undefined'?self:this);
