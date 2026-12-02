import { GS, riding } from "../core/state";
import { sfx } from "../audio/audio";
import { P } from "../config/params";
import { maybeCritter, updateCritters } from "../entities/faller";
import { updateBeasts } from "../entities/beasts";
import { trySpawn, updateFoes } from "../entities/walker";
import { learnedAirJump } from "./airLesson";
import { flyRocket, launchRocket } from "./rocket";
import { exec, held, resolve } from "./movement";
import { endRun, noteLanding, offerRevive } from "./run";
import { curSkin } from "../render/skins";
import { spawnBurst } from "../render/burst";
import { feelDie, feelLand, noteAir } from "../render/feel";
import { flashBtn } from "../ui/pad";
import { tutFell } from "./tutorial";
import { save, writeSave } from "../storage/save";
import { syncPad } from "../ui/pad";
import { checkUnlocks } from "../ui/skins";
import { grow } from "../world/generate";
import { DIAG, deathY, neighbour } from "../world/grid";
import { breakPlat, parkLift, raiseShield, touchFragile, tryRide } from "../world/tiles";

// SIMULATION — one fixed step of the world: physics, landings, hazards, creatures, death.
export function step(dt: number){
  if(GS.state!=="play") return;
  noteAir();
  var py=GS.pl.y;
  GS.pl.vy-=P.grav*dt;
  GS.pl.x+=GS.pl.vx*dt; GS.pl.y+=GS.pl.vy*dt;
  if(GS.pl.sq>0) GS.pl.sq=Math.max(0,GS.pl.sq-dt*7);          // landing squash eases out
  else if(GS.pl.sq<0) GS.pl.sq=Math.min(0,GS.pl.sq+dt*5.5);   // takeoff stretch eases out
  if(GS.reject>0) GS.reject-=dt;
  GS.gt+=dt;

  for(var f=GS.fuses.length-1;f>=0;f--){
    if(GS.gt>=GS.fuses[f].fuse!){ breakPlat(GS.fuses[f]); GS.fuses.splice(f,1); }
  }
  trySpawn();
  updateFoes(dt);
  updateCritters(dt);
  updateBeasts(dt);
  if(GS.state!=="play") return;
  if(GS.ride){
    var r=GS.ride;
    r.t += dt/r.dur;
    if(r.t>=1){
      var lift=r.lift, rider=r.rider;
      parkLift();
      if(rider){
        sfx("liftDing");
        GS.pl.x=lift.x; GS.pl.y=lift.y; GS.pl.p=lift; GS.pl.ground=true; GS.pl.vx=0; GS.pl.vy=0; GS.pl.sq=1.1;
        GS.pl.boost=0; GS.pl.djLeft = P.dj ? P.djMax : 0;
        if(GS.pl.y>GS.maxY) GS.maxY=GS.pl.y;
        while(GS.pl.y<deathY()+P.stepY) GS.maxY-=P.stepY;  // a ride down never drops you under the line
        var hh=Math.round(GS.pl.y/P.stepY); if(hh>GS.best){ GS.best=hh; checkUnlocks(); }
        if(P.auto) GS.autoT=P.autoDelay/1000;
        syncPad();
        grow();
        return;
      }
    }else{
      var ez = r.t<0.5 ? 2*r.t*r.t : 1-Math.pow(-2*r.t+2,2)/2;
      r.y = r.from + (r.to-r.from)*ez;
      if(r.rider){
        GS.pl.y = r.y;
        while(GS.pl.y<deathY()+P.stepY) GS.maxY-=P.stepY;   // the line follows a ride down as it happens
        grow();
        return;
      }
    }
  }

  for(var pu=GS.puffs.length-1;pu>=0;pu--){
    GS.puffs[pu].r+=P.stepX*2.6*dt; GS.puffs[pu].life-=dt;
    if(GS.puffs[pu].life<=0) GS.puffs.splice(pu,1);
  }
  for(var e=GS.debris.length-1;e>=0;e--){
    var b=GS.debris[e];
    b.vy-=P.grav*0.45*dt; b.x+=b.vx*dt; b.y+=b.vy*dt; b.rot+=b.vr*dt; b.life-=dt;
    if(b.life<=0) GS.debris.splice(e,1);
  }

  if(GS.rocket){ flyRocket(dt); grow(); return; }       // in flight: nothing can touch you

  if(GS.pl.vy<0){
    for(var i=GS.plats.length-1;i>=0;i--){
      var q=GS.plats[i];
      if(GS.ride && q===GS.ride.lift) continue;             // a lift in transit isn't at its old spot
      if(q.y>py+40 || q.y<GS.pl.y-240) continue;           // cheap window
      if(py>=q.y-0.5 && GS.pl.y<=q.y && Math.abs(GS.pl.x-q.x)<=P.platW*0.5+2){
        // gravity keeps pulling while you stand, so this also runs on every step you stay
        // on a tile: lifts, fuses and critters rely on that. only a real landing (not
        // already standing here) makes a sound, squashes the cube and throws particles.
        var landed = !(GS.pl.ground && GS.pl.p===q);
        GS.pl.y=q.y; GS.pl.vy=0; GS.pl.vx=0; GS.pl.ground=true; GS.pl.p=q;
        if(landed) GS.pl.sq=1.2;
        if(!q.v) q.vt=GS.gt;
        q.lt=GS.gt;
        q.v=true;
        if(GS.path[GS.path.length-1]!==q){ GS.path.push(q); if(GS.path.length>300) GS.path.shift(); }
        if(P.snap) GS.pl.x=q.x;
        if(q.spk && GS.gt<q.spUntil!){ die("spiked"); return; }
        if(GS.pl.y>GS.maxY) GS.maxY=GS.pl.y;
        var h=Math.round(GS.pl.y/P.stepY); if(h>GS.best){ GS.best=h; checkUnlocks(); }
        GS.pl.boost = q.spr ? 1 : 0;
        if(landed){ spawnBurst(curSkin().burst, GS.pl.x, GS.pl.y); sfx(q.spr ? "charge" : "land"); feelLand(q); }
        noteLanding(q);
        if(GS.pl.gapTo===q.gx+","+q.gy) learnedAirJump();
        GS.pl.gapTo=null;
        GS.pl.djLeft = P.dj ? P.djMax : 0;
        touchFragile(q);
        if(q.shd && P.shield) raiseShield(q);
        if(q.rkt && P.rocket){ launchRocket(q); break; }  // a rocket outranks everything, buffered taps included
        tryRide(q);                       // an elevator always rides; it outranks a buffered tap
        if(!riding() && GS.buf){
          if(GS.now-GS.buf.t <= P.buffer/1000){
            var bb=GS.buf;
            if(exec(bb.two ? resolve(bb.dir, held[String(-bb.dir)]) : {dir:bb.dir,up:bb.up}) && !bb.two) flashBtn(bb.dir,bb.up);
          } else GS.buf=null;
        }
        if(!riding() && GS.pl.ground && P.auto) GS.autoT=P.autoDelay/1000;
        if(!riding() && GS.pl.ground) maybeCritter();
        syncPad();
        break;
      }
    }
  }
  if(GS.pl.ground && P.auto && GS.autoT>=0){
    GS.autoT-=dt;
    if(GS.autoT<0){
      var d=GS.lastIntent.dir;
      if(P.four){
        if(!neighbour(GS.pl.p,d,1) && neighbour(GS.pl.p,-d,1)) d=-d;
        exec({dir:d,up:true});
      }else exec(resolve(d,held[String(-d)]));
    }
  }
  // spikes rise while you stand next to them, and linger long enough to cover the
  // jump onto them — so the only ways in are skipping over or arriving from afar
  if(GS.pl.ground && GS.pl.p){
    for(var sd=0;sd<4;sd++){
      var st=GS.pmap[(GS.pl.p.gx+DIAG[sd][0])+","+(GS.pl.p.gy+DIAG[sd][1])];
      if(st && st.spk){
        if(GS.gt>=st.spUntil!) sfx("spike");               // only as they spring up, not every frame
        st.spUntil=GS.gt+P.spikeLinger/1000;
      }
    }
  }
  grow();
  if(GS.pl.y < deathY()){ if(GS.tut>=0) tutFell(); else die(); }
}

export function die(reason?: string){
  if(GS.state!=="play") return;
  GS.state="dead"; GS.flash=1; GS.buf=null;
  sfx("death"); feelDie();
  GS.deathWhy=reason||"fell";
  if(GS.best>(save.best||0)){ save.best=GS.best; writeSave(); }   // saved now, celebrated at the end
  setTimeout(function(){                                  // let the death land first
    if(GS.state!=="dead") return;
    if(GS.revivesLeft>0 && P.revive) offerRevive(); else endRun();
  }, 550);
}
