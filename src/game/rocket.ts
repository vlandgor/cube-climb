import { GS } from "../core/state";
import { sfx } from "../audio/audio";
import { P } from "../config/params";
import { mix, smooth01 } from "../core/math";
import { noteLanding } from "./run";
import { curSkin } from "../render/skins";
import { spawnBurst } from "../render/burst";
import { syncPad } from "../ui/pad";
import { addStat, checkUnlocks } from "../ui/skins";
import { waysUp } from "../world/grid";
import { calmRows } from "../world/tiles";
import { clearBeasts } from "../entities/beasts";
import { hitStop } from "../render/feel";
import type { Plat } from "../core/types";

// ROCKET — a rare tile that blasts you rocketRows up the climb. you fly through
// everything, hugging the stairs, and touch down on safe ground with the hazards
// around the landing cleared away. a reward, never a threat.

function solid(q: Plat){ return GS.pmap[q.gx+","+q.gy]===q; }
function safe(q: Plat){
  return solid(q) && !q.frag && !q.spk && !q.dn && !q.rat && !q.eseed && !q.stops && !q.rkt && !q.spr;
}
// the platform in row gy closest to x (any kind: it's only for steering)
function rowPlat(gy: number, x: number, ok?: (q: Plat) => boolean){
  var best: Plat | null=null;
  for(var i=0;i<GS.plats.length;i++){
    var q=GS.plats[i];
    if(q.gy!==gy || !solid(q) || (ok && !ok(q))) continue;
    if(!best || Math.abs(q.x-x)<Math.abs(best.x-x)) best=q;
  }
  return best;
}
// the landing: a safe tile with a way up, as close to the planned row as possible
function pickLanding(gy: number, x: number){
  var good=function(q: Plat){ return safe(q) && waysUp(q)>0; };
  for(var d=0; d<=8; d++){
    var q=rowPlat(gy-d,x,good) || (d ? rowPlat(gy+d,x,good) : null);
    if(q) return q;
  }
  for(d=0; d<=8; d++){ q=rowPlat(gy-d,x); if(q) return q; }
  return null;
}
export function launchRocket(q: Plat){
  var hook=q.rkt===2, rows=hook ? P.hookRows : P.rocketRows;
  if(hook){                                      // one hook per run: the other branches' go plain
    GS.taught.hook=1;
    for(var i=0;i<GS.plats.length;i++) if(GS.plats[i].rkt===2) GS.plats[i].rkt=0;
  }
  q.rkt=0;                                       // spent: a normal tile from now on
  GS.rocket={t:0, dur:P.rocketMs/1000*Math.sqrt(rows/P.rocketRows), rows:rows, y0:q.y, gy0:q.gy, x:q.x, tgt:null, lockT:0, xLock:0, pt:0};
  GS.foes=[]; clearBeasts(); GS.buf=null;
  GS.pl.ground=false; GS.pl.p=null; GS.pl.vx=0; GS.pl.vy=0; GS.pl.boost=0; GS.pl.gapTo=null;
  GS.pl.sq=1.3;
  sfx("rocket"); hitStop(P.hitStop);
  if(!hook) addStat("rockets");                  // the hook is every run's: it doesn't count for Galaxy
  syncPad();
}

export function flyRocket(dt: number){
  var R=GS.rocket!;
  R.t=Math.min(1, R.t+dt/R.dur);
  var planned=R.y0+R.rows*P.stepY, endY=planned;
  if(!R.tgt && R.t>=0.5){                      // halfway up: choose where to come down
    R.tgt=pickLanding(R.gy0+R.rows, R.x);
    if(R.tgt) calmRows(R.tgt.gy-P.rocketSafe, R.tgt.gy+P.rocketSafe);
    R.lockT=R.t; R.xLock=R.x;
  }
  if(R.tgt){                                    // glide onto it
    var k=smooth01((R.t-R.lockT)/(1-R.lockT));
    endY=mix(planned,R.tgt.y,k); R.x=mix(R.xLock,R.tgt.x,k);
  }else{                                        // follow the stairs a little ahead
    var ahead=rowPlat(Math.round(GS.pl.y/P.stepY)+2, R.x);
    if(ahead) R.x+=(ahead.x-R.x)*Math.min(1,dt*8);
  }
  var py=GS.pl.y;
  GS.pl.x=R.x; GS.pl.y=mix(R.y0,endY,smooth01(R.t));
  GS.pl.vy=(GS.pl.y-py)/dt;                     // for anything that reads speed (the camera, skins)
  if(GS.pl.y>GS.maxY) GS.maxY=GS.pl.y;          // the death line and best height rise with you
  var h=Math.round(GS.pl.y/P.stepY); if(h>GS.best){ GS.best=h; checkUnlocks(); }
  GS.foes=[];                                   // nothing catches a rocket

  R.pt-=dt;                                     // flame trail
  if(R.pt<=0 && R.t<0.94){
    R.pt=0.018;
    var cow=curSkin().id==="cow";                 // the Cow's UFO leaves green sparkles, not fire
    for(var n=0;n<2;n++){
      GS.debris.push({x:GS.pl.x+(Math.random()-0.5)*12, y:GS.pl.y-4, w:5+Math.random()*5,
        vx:(Math.random()-0.5)*60, vy:-60-Math.random()*80, rot:0, vr:(Math.random()-0.5)*8,
        life:0.25+Math.random()*0.2, col: cow ? (Math.random()<0.5?"140,255,170":"225,255,235") : (Math.random()<0.5?"255,150,50":"255,220,110")});
    }
  }
  if(R.t<1) return;

  // touchdown
  var q=R.tgt || pickLanding(Math.round(GS.pl.y/P.stepY), GS.pl.x);
  GS.rocket=null;
  if(!q){ GS.pl.vy=0; return; }                 // nothing to land on: just fall (shouldn't happen)
  GS.pl.x=q.x; GS.pl.y=q.y; GS.pl.vx=0; GS.pl.vy=0; GS.pl.ground=true; GS.pl.p=q; GS.pl.sq=1.3;
  GS.pl.boost=0; GS.pl.djLeft = P.dj ? P.djMax : 0;
  if(!q.v) q.vt=GS.gt;
  q.lt=GS.gt; q.v=true;
  if(GS.path[GS.path.length-1]!==q){ GS.path.push(q); if(GS.path.length>300) GS.path.shift(); }
  if(GS.pl.y>GS.maxY) GS.maxY=GS.pl.y;
  spawnBurst(curSkin().burst, GS.pl.x, GS.pl.y);
  sfx("land");
  noteLanding(q);
  syncPad();
}
