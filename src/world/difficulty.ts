import { P } from "../config/params";
import { GS } from "../core/state";
import { mix, smooth01 } from "../core/math";

// DIFFICULTY — how likely each mechanic is at a given height, and the calm/hard waves.
// tension comes in waves: hazards swell and ease every wavePeriod steps, so the climb
// has breathers. nothing waves during the teaching stretch at the bottom.
function calm(gy: number){
  if(!P.waves || gy<P.waveFrom*P.pace) return 1;
  return 1-P.waveAmp*(0.5+0.5*Math.sin(2*Math.PI*(gy-P.waveFrom*P.pace)/P.wavePeriod));
}
// a mechanic's chance at a height: 0 before it unlocks, then easing from its intro
// chance to its peak. hazards also follow the waves; helpers don't.
export function sched(gy: number, start: number, full: number, base: number, peak: number, hazard: number){
  var st=start*P.pace, fu=Math.max(st+1,full*P.pace);
  if(gy<st) return 0;
  var c=mix(base,peak,smooth01((gy-st)/(fu-st)));
  if(!hazard) return c;
  if(gy<st+P.practiceRows*P.pace) c=Math.max(c,P.practiceChance);   // just unlocked: practise it
  return c*calm(gy)*tail(gy);
}
// past tailFrom the climb keeps getting harder, slowly, so a long run never goes flat
export function tail(gy: number){
  return mix(1, P.tailMul, smooth01((gy-P.tailFrom*P.pace)/Math.max(1,(P.tailTo-P.tailFrom)*P.pace)));
}
// rewards lean into the hard half of a wave: 1 when calm, up to 1+rewardWave at the hardest
export function rewardBoost(gy: number){
  if(!P.waves || P.waveAmp<=0) return 1;
  return 1+P.rewardWave*(1-calm(gy))/P.waveAmp;
}
// overall intensity for the HUD: rises over the first ~350 steps, rides the waves
export function danger(gy: number){ return smooth01(gy/(350*P.pace))*calm(gy); }

// lights out: 0 outside a dark zone, 1 inside, easing over darkFade rows at each edge.
// heights are rows (fractional is fine), scaled by pace like every other unlock.
export function darkness(row: number){
  if(!P.dark || GS.state==="menu") return 0;
  var best=0, f=P.darkFade;
  var zone=function(a: number, len: number){
    var b=a+len, v=Math.min(smooth01((row-a+f)/f), smooth01((b-row)/f));
    if(v>best) best=v;
  };
  for(var i=0;i<P.darkZones.length;i++) zone(P.darkZones[i][0]*P.pace, P.darkZones[i][1]*P.pace);
  var last=P.darkZones.length ? P.darkZones[P.darkZones.length-1][0] : 0;
  if(P.darkEvery>0 && row>last*P.pace){                // and one every darkEvery rows after that
    var k=Math.floor((row/P.pace-last)/P.darkEvery);
    for(var j=Math.max(1,k);j<=k+1;j++) zone((last+j*P.darkEvery)*P.pace, P.darkLen*P.pace);
  }
  return best;
}
