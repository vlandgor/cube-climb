import { GS } from "../core/state";
import { sfx } from "../audio/audio";
import { P } from "../config/params";
import { die } from "../game/sim";
import { onScreen, zoom } from "../render/camera";
import { sched } from "../world/difficulty";
import { isHole, waysUp } from "../world/grid";
import type { Intent, Plat } from "../core/types";

// ---------------------------------------------------------------------------
// MORE ENEMIES, each a different kind of threat from the walker:
//   SWOOPER  a bat. a dashed line flashes across a row, then it dives across it.
//            timing: be in the air, or on another row, when it passes.
//   MIRROR   a cube on a tile ahead that jumps the mirrored way every time you jump
//            (you go left, it goes right). touching it ends the run: plan around it.
//   SLEEPER  dozes on a branch above a fork. land next to it and it wakes, winds up,
//            and lunges onto the tile you're on. keep moving and it can't catch you.
// none of them appear during a shield's calm stretch or a rocket flight.
// ---------------------------------------------------------------------------

export interface Swoop { y: number; dir: number; x: number; st: "warn" | "fly"; t: number; }
export interface Mirror { p: Plat; x: number; y: number; st: "tele" | "rest" | "air"; t: number;
  ax0: number; ay0: number; ax1: number; ay1: number; at: number; left: number; }
export interface Sleeper { p: Plat; x: number; y: number; st: "sleep" | "wake" | "air" | "rest"; t: number;
  ax0: number; ay0: number; ax1: number; ay1: number; at: number; }

export const BE = {
  swoops: [] as Swoop[],
  mirrors: [] as Mirror[],
  sleepers: [] as Sleeper[],
  swoopNext: 0,
  mirrorNext: 0,
};
export function clearBeasts(){ BE.swoops=[]; BE.mirrors=[]; BE.sleepers=[]; }
export function resetBeasts(){ clearBeasts(); BE.swoopNext=0; BE.mirrorNext=0; }

const SZ=function(){ return Math.min(P.platW*0.5,26); };
function calm(){ return !!GS.rocket || (GS.pl.p ? GS.pl.p.gy<=GS.shieldTo : false) || GS.gt<GS.reviveGrace; }
function solid(q: Plat | undefined){ return !!q && GS.pmap[q.gx+","+q.gy]===q; }
function plain(q: Plat){ return solid(q) && !q.eseed && !q.stops && !q.frag && !q.spk && !q.dn && !q.rat && !q.rkt && !q.shd && !q.spr; }
function taken(q: Plat){
  for(var i=0;i<BE.mirrors.length;i++) if(BE.mirrors[i].p===q) return true;
  for(i=0;i<BE.sleepers.length;i++) if(BE.sleepers[i].p===q) return true;
  return false;
}
function touches(x: number, y: number, k?: number){
  var s=SZ()*(k||1);
  return Math.abs(x-GS.pl.x)<s*0.78 && GS.pl.y<y+s*0.85 && y<GS.pl.y+s*0.85;
}
function burst(x: number, y: number, col: string){
  GS.puffs.push({x:x,y:y+P.stepY*0.2,r:0,life:0.32,col:col});
  for(var k=0;k<8;k++){
    var a=Math.random()*Math.PI*2, sp=P.stepX*(1+Math.random()*1.4);
    GS.debris.push({x:x,y:y+P.stepY*0.25,w:6,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp+P.stepY*2,
                    rot:0,vr:(Math.random()-0.5)*14,life:0.4,col:col});
  }
}
function lesson(key: string){ return P.teach && !GS.taught[key]; }

// ---- swooper ---------------------------------------------------------------
function trySwoop(){
  if(!P.swoop || !GS.pl.ground || !GS.pl.p || BE.swoops.length || GS.gt<BE.swoopNext) return;
  var gy=GS.pl.p.gy;
  if(gy<P.swoopStart*P.pace) return;
  BE.swoopNext=GS.gt+P.swoopGap/1000*(0.7+Math.random()*0.6);
  var c = lesson("swoop") ? 1 : sched(gy,P.swoopStart,P.swoopFull,P.swoopChance,P.swoopMax,1);
  if(Math.random()>=c) return;
  GS.taught.swoop=1;
  // the row you're about to climb into: one or two steps up
  var row=gy+1+((Math.random()*2)|0);
  var dir=Math.random()<0.5?1:-1, half=GS.W*0.5/zoom()+60;
  BE.swoops.push({y:row*P.stepY, dir:dir, x:GS.camX-dir*half, st:"warn", t:P.swoopTele/1000});
  sfx("swoopWarn");
}
function updateSwoops(dt: number){
  var half=GS.W*0.5/zoom()+60, sp=half*2/(P.swoopMs/1000);
  for(var i=BE.swoops.length-1;i>=0;i--){
    var w=BE.swoops[i];
    if(w.st==="warn"){
      w.t-=dt; w.x=GS.camX-w.dir*half;
      if(w.t<=0){ w.st="fly"; sfx("swoop"); }
      continue;
    }
    w.x+=w.dir*sp*dt;
    if((w.dir>0 && w.x>GS.camX+half) || (w.dir<0 && w.x<GS.camX-half)){ BE.swoops.splice(i,1); continue; }
    // the bat flies at cube height above its row
    if(GS.state==="play" && !GS.rocket && touches(w.x, w.y+SZ()*0.25, 0.9)){ die("caught"); return; }
  }
}

// ---- mirror ----------------------------------------------------------------
function tryMirror(){
  if(!P.mirror || !GS.pl.ground || !GS.pl.p || BE.mirrors.length || GS.gt<BE.mirrorNext) return;
  var me=GS.pl.p;
  if(me.gy<P.mirStart*P.pace) return;
  BE.mirrorNext=GS.gt+P.mirGap/1000;
  var c = lesson("mirror") ? 1 : sched(me.gy,P.mirStart,P.mirFull,P.mirChance,P.mirMax,1);
  if(Math.random()>=c) return;
  // a plain, visible tile 2-4 rows up (3 preferred), as close to straight above you as there is
  var best: Plat | null=null, bestScore=1e9;
  for(var i=0;i<GS.plats.length;i++){
    var q=GS.plats[i], dy=q.gy-me.gy;
    if(dy<2 || dy>4 || !plain(q) || taken(q) || !onScreen(q)) continue;
    var score=Math.abs(q.gx-me.gx)+Math.abs(dy-3)*0.5;
    if(score<bestScore){ best=q; bestScore=score; }
  }
  if(!best) return;
  GS.taught.mirror=1;
  BE.mirrors.push({p:best, x:best.x, y:best.y, st:"tele", t:0.7, ax0:0, ay0:0, ax1:0, ay1:0, at:0, left:P.mirJumps});
  burst(best.x, best.y, "170,120,255");
  sfx("mirrorIn");
}
// you jumped: every mirror jumps the mirrored way (same up/down, opposite side)
export function mirrorsReact(it: Intent){
  for(var i=0;i<BE.mirrors.length;i++){
    var m=BE.mirrors[i];
    if(m.st==="air") continue;
    m.left--;
    var gx=m.p.gx-it.dir, gy=m.p.gy+(it.up?1:-1), t=GS.pmap[gx+","+gy];
    if(!t || !solid(t) || t.eseed || taken(t) || isHole(gx,gy)) continue;   // nowhere to go: it stays
    m.p=t; m.st="air"; m.at=0; m.ax0=m.x; m.ay0=m.y; m.ax1=t.x; m.ay1=t.y;
  }
  if(BE.mirrors.length) sfx("mirrorHop");
}
function updateMirrors(dt: number){
  for(var i=BE.mirrors.length-1;i>=0;i--){
    var m=BE.mirrors[i], gone=false;
    if(m.st==="tele"){ m.t-=dt; if(m.t<=0) m.st="rest"; }
    else if(m.st==="air"){
      m.at+=dt; var u=Math.min(1,m.at/0.22);
      m.x=m.ax0+(m.ax1-m.ax0)*u; m.y=m.ay0+(m.ay1-m.ay0)*u+P.stepY*0.5*4*u*(1-u);
      if(u>=1) m.st="rest";
    }
    if(m.st==="rest"){
      if(!solid(m.p)) gone=true;                                   // its tile broke away
      else if(m.left<=0 || (GS.pl.p && GS.pl.p.gy>=m.p.gy+3) || m.p.y<GS.pl.y-P.stepY*6) gone=true;
    }
    if(gone){ burst(m.x,m.y,"170,120,255"); sfx("poof"); BE.mirrors.splice(i,1); continue; }
    if(m.st!=="tele" && GS.state==="play" && !GS.rocket && touches(m.x,m.y)){ die("caught"); return; }
  }
}

// ---- sleeper ---------------------------------------------------------------
function trySleeper(){
  if(!P.sleeper || !GS.pl.ground || !GS.pl.p) return;
  var me=GS.pl.p;
  if(me.gy<P.slpStart*P.pace || BE.sleepers.length>=2) return;
  // a fork 2-5 rows ahead: the sleeper takes one of its two branches, the other stays open
  for(var i=0;i<GS.plats.length;i++){
    var F=GS.plats[i];
    if(F.slpDone || F.gy<me.gy+2 || F.gy>me.gy+5 || !solid(F) || waysUp(F)<2) continue;
    F.slpDone=1;
    var c = lesson("sleeper") ? 1 : sched(F.gy,P.slpStart,P.slpFull,P.slpChance,P.slpMax,1);
    if(Math.random()>=c) continue;
    var a=GS.pmap[(F.gx-1)+","+(F.gy+1)], b=GS.pmap[(F.gx+1)+","+(F.gy+1)];
    var opts=[a,b].filter(function(q){ return q && plain(q) && !taken(q) && onScreen(q); }) as Plat[];
    if(!opts.length) continue;
    var p=opts[(Math.random()*opts.length)|0];
    GS.taught.sleeper=1;
    BE.sleepers.push({p:p, x:p.x, y:p.y, st:"sleep", t:0, ax0:0, ay0:0, ax1:0, ay1:0, at:0});
    return;
  }
}
function adjacent(a: Plat, b: Plat){ return Math.abs(a.gx-b.gx)===1 && Math.abs(a.gy-b.gy)===1; }
function updateSleepers(dt: number){
  var me=GS.pl.ground ? GS.pl.p : null;
  for(var i=BE.sleepers.length-1;i>=0;i--){
    var z=BE.sleepers[i];
    if(z.p.y<GS.pl.y-P.stepY*8 || (z.st!=="air" && !solid(z.p))){ BE.sleepers.splice(i,1); continue; }
    if(z.st==="sleep" || z.st==="rest"){
      if(z.st==="rest"){ z.t-=dt; if(z.t<=0) z.st="sleep"; }     // nobody near: dozes off again
      if(me && adjacent(me,z.p)){ z.st="wake"; z.t=P.slpWind/1000; sfx("sleeperWake"); }
    }else if(z.st==="wake"){
      z.t-=dt;
      if(z.t<=0){                                                // lunge at where you stand now
        var tgt=me && !taken(me) && adjacent(me,z.p) ? me : null;
        if(!tgt){ z.st="rest"; z.t=1.2; continue; }             // you got away
        z.p=tgt; z.st="air"; z.at=0; z.ax0=z.x; z.ay0=z.y; z.ax1=tgt.x; z.ay1=tgt.y;
        sfx("lunge");
      }
    }else{
      z.at+=dt; var u=Math.min(1,z.at/0.24);
      z.x=z.ax0+(z.ax1-z.ax0)*u; z.y=z.ay0+(z.ay1-z.ay0)*u+P.stepY*0.7*4*u*(1-u);
      if(u>=1){ z.st="rest"; z.t=1.2; GS.puffs.push({x:z.x,y:z.y,r:0,life:0.28,col:"120,200,140"}); }
    }
    if(GS.state==="play" && !GS.rocket && touches(z.x,z.y)){ die("caught"); return; }
  }
}

// ---- per step ----------------------------------------------------------------
export function updateBeasts(dt: number){
  if(calm()){
    if(BE.swoops.length || BE.mirrors.length) { BE.swoops=[]; BE.mirrors.forEach(function(m){ burst(m.x,m.y,"170,120,255"); }); BE.mirrors=[]; }
    if(GS.pl.p && GS.pl.p.gy<=GS.shieldTo && BE.sleepers.length){
      BE.sleepers.forEach(function(z){ burst(z.x,z.y,"120,200,140"); }); BE.sleepers=[];
    }
  }else{
    trySwoop(); tryMirror(); trySleeper();
  }
  updateSwoops(dt); if(GS.state!=="play") return;
  updateMirrors(dt); if(GS.state!=="play") return;
  updateSleepers(dt);
}
