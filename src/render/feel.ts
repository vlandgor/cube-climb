import { GS, riding } from "../core/state";
import { P } from "../config/params";
import { setJumpPitch, setTension, sfx } from "../audio/audio";
import { ctx } from "./canvas";
import { zoom } from "./camera";
import { curSkin, paintCube } from "./skins";
import { deathY } from "../world/grid";
import { darkness } from "../world/difficulty";
import type { Plat } from "../core/types";

// ---------------------------------------------------------------------------
// GAME FEEL — small reactions that make the climb feel physical, without changing how it
// plays. nothing here touches the rules or delays input: a press always fires at once.
//   tile dip       a tile gives a little under every landing
//   pixel dust     a few square specks kicked off the tile
//   recovery       a long fall caught by a platform lands heavier: thump and shake
//   streak         quick climbs in a row leave an afterimage and lift the jump pitch a notch
//   best line      your record height from earlier runs, broken with a flash
//   milestones     every 100 rows a number pops beside the cube
//   tension        falling toward the death line drains colour and closes in the edges
//   hit-stop       a few frames' freeze on a pickup or a near miss with a bat
//   dark zones     the lights flicker out on entry; a soft flash of relief on the way out
//   death          slow motion, and the cube shatters into its own squares
// P.juice turns all of it off for comparison (tuning panel).
// ---------------------------------------------------------------------------
interface Pix { x: number; y: number; vx: number; vy: number; age: number; life: number; col: string; }
interface Pop { x: number; y: number; t0: number; text: string; }
interface Shard { x: number; y: number; vx: number; vy: number; rot: number; vr: number; w: number; age: number; }
interface Echo { x: number; y: number; t: number; }

const STREAK_GAP=0.35;          // a jump within this long of landing keeps the streak going
const STREAK_1=5, STREAK_2=12;  // two levels: afterimage + a notch of pitch, then a bit more
const RECOVER_ROWS=3;           // a landing this many rows below where you left the ground

export const FX={
  shake: 0,                    // screen shake amplitude, px
  stopUntil: 0,                // hit-stop, real time
  slowUntil: 0,                // death slow motion, real time
  streak: 0, landT: -9, fromY: 0, wasGround: true,
  prevBest: 0, crossT: -1, lastBest: 0,
  dark: 0, relief: 0, flickT: -9,
  tension: 0,
  dead: false,
  pix: [] as Pix[], pops: [] as Pop[], shards: [] as Shard[], echo: [] as Echo[], echoAt: 0,
};

const on=function(){ return P.juice; };
const cubeSize=function(){ return Math.min(P.platW*0.5,26); };

/** a new world: the record line is the best from before this run */
export function resetFeel(prevBest: number){
  FX.shake=0; FX.stopUntil=0; FX.slowUntil=0;
  FX.streak=0; FX.landT=-9; FX.fromY=0; FX.wasGround=true;
  FX.prevBest=prevBest; FX.crossT=-1; FX.lastBest=0;
  FX.dark=0; FX.relief=0; FX.flickT=-9; FX.tension=0; FX.dead=false;
  FX.pix=[]; FX.pops=[]; FX.shards=[]; FX.echo=[];
  setJumpPitch(1); setTension(0);
}
export function feelRevive(q: Plat){
  FX.dead=false; FX.shards=[]; FX.slowUntil=0; FX.fromY=q.y; FX.wasGround=true; FX.streak=0;
  setJumpPitch(1);
}

// ---- hooks the simulation calls ---------------------------------------------------------
export function hitStop(ms: number){ if(on()) FX.stopUntil=Math.max(FX.stopUntil, GS.now+ms/1000); }
export function frozen(){ return GS.now<FX.stopUntil; }
export function kick(px: number){ if(on()) FX.shake=Math.max(FX.shake, Math.min(P.shakeMax, px)); }

function streakLvl(){ return FX.streak>=STREAK_2 ? 2 : FX.streak>=STREAK_1 ? 1 : 0; }
function setStreak(n: number){
  FX.streak=n;
  setJumpPitch(on() ? [1,1.06,1.12][streakLvl()] : 1);   // one fixed notch per level, never a melody
}
/** a normal jump left the ground: climbing quickly builds the streak, a drop ends it */
export function noteJump(up: boolean){
  if(!up){ setStreak(0); return; }
  setStreak(GS.gt-FX.landT<STREAK_GAP ? FX.streak+1 : 1);
}
/** every simulation step: remember the height you left the ground from */
export function noteAir(){
  if(GS.rocket || riding()){ FX.fromY=GS.pl.y; FX.wasGround=true; return; }
  if(FX.wasGround && !GS.pl.ground) FX.fromY=GS.pl.y;
  FX.wasGround=GS.pl.ground;
}
/** a real landing on q (not standing still on it) */
export function feelLand(q: Plat){
  FX.landT=GS.gt;
  if(!on()) return;
  q.bt=GS.gt;
  var rows=(FX.fromY-q.y)/P.stepY;
  if(rows>=RECOVER_ROWS){                       // caught after a real fall
    GS.pl.sq=1.6;
    kick(3+Math.min(rows,10)*0.5);
    dust(q.x,q.y,10,"220,228,245");
    sfx("recover");
    setStreak(0);
  }else dust(q.x,q.y,4,"200,210,232");
  if(rows>=1) setStreak(0);                     // fell off a broken tile and the like
}
export function dust(x: number, y: number, n: number, col: string){
  if(!on()) return;
  for(var i=0;i<n;i++){
    var side=i%2 ? 1 : -1;
    FX.pix.push({x:x+side*P.platW*(0.15+0.2*Math.random()), y:y+1, vx:side*(40+90*Math.random()),
                 vy:40+80*Math.random(), age:0, life:0.28+0.15*Math.random(), col:col});
  }
}
/** chips flaking off a fragile tile */
export function chips(q: Plat, n: number){
  if(!on()) return;
  for(var i=0;i<n;i++)
    FX.pix.push({x:q.x+(Math.random()-0.5)*P.platW*0.8, y:q.y-P.platH*0.5, vx:(Math.random()-0.5)*50,
                 vy:-10-Math.random()*30, age:0, life:0.45, col:"201,166,122"});
}
/** how far a tile sits below its spot right now (screen px, + is down): it gives and springs back */
export function dipY(q: Plat | null | undefined){
  if(!q || q.bt===undefined || !on()) return 0;
  var a=GS.gt-q.bt;
  if(a<0 || a>0.45) return 0;
  return 3.2*Math.exp(-a*11)*Math.cos(a*34);
}
/** the run ended on the spot: shatter the cube and slow time for a moment */
export function feelDie(){
  if(!on()) return;
  FX.dead=true; FX.slowUntil=GS.now+0.4; kick(5);
  var s=cubeSize(), n=3, w=s/n;
  for(var i=0;i<n;i++) for(var j=0;j<n;j++){
    var ox=(i-1)*w, oy=(j+0.5)*w;
    FX.shards.push({x:GS.pl.x+ox, y:GS.pl.y+oy, w:w*0.9,
      vx:ox*9+(Math.random()-0.5)*70, vy:110+(j-1)*60+Math.random()*90,
      rot:0, vr:(Math.random()-0.5)*14, age:0});
  }
  setTension(0);
}
/** a bat just shot past without touching you */
export function nearMiss(){ hitStop(P.hitStop*0.8); kick(2.5); }

// ---- per frame -------------------------------------------------------------------------------
export function updateFeel(raw: number){
  FX.shake = FX.shake>0.1 ? FX.shake*Math.exp(-raw*12) : 0;
  var i;
  for(i=FX.pix.length-1;i>=0;i--){
    var p=FX.pix[i], dt=frozen() ? 0 : raw;
    p.age+=dt; p.vy-=900*dt; p.x+=p.vx*dt; p.y+=p.vy*dt; p.vx*=Math.exp(-dt*4);
    if(p.age>p.life) FX.pix.splice(i,1);
  }
  var sdt = raw*(GS.now<FX.slowUntil ? 0.22 : 1);              // the shatter starts in slow motion
  for(i=FX.shards.length-1;i>=0;i--){
    var s=FX.shards[i];
    s.age+=sdt; s.vy-=P.grav*0.3*sdt; s.x+=s.vx*sdt; s.y+=s.vy*sdt; s.rot+=s.vr*sdt;
    if(s.age>1.4) FX.shards.splice(i,1);
  }
  for(i=FX.pops.length-1;i>=0;i--) if(GS.now-FX.pops[i].t0>1.1) FX.pops.splice(i,1);
  FX.relief=Math.max(0,FX.relief-raw*1.8);
  if(GS.state!=="play"){ if(FX.tension>0){ FX.tension=0; setTension(0); } return; }
  if(!on()){ FX.tension=0; setTension(0); FX.lastBest=GS.best; return; }

  // the streak fades if you stand still
  if(GS.pl.ground && !riding() && FX.streak && GS.gt-FX.landT>STREAK_GAP) setStreak(0);

  // falling toward the death line
  var falling=!GS.pl.ground && !riding() && !GS.rocket && GS.pl.vy<0;
  var rows=(GS.pl.y-deathY())/P.stepY;
  var want=falling ? Math.max(0,Math.min(1,(6.5-rows)/4.5)) : 0;          // from ~6 rows out, full at 2
  FX.tension+=(want-FX.tension)*Math.min(1,raw*(want>FX.tension ? 16 : 5));
  setTension(FX.tension);

  // the record line and the hundreds
  if(GS.best>FX.lastBest){
    for(var m=Math.floor(FX.lastBest/100)+1; m*100<=GS.best; m++){
      FX.pops.push({x:GS.pl.x, y:GS.pl.y, t0:GS.now, text:String(m*100)});
      sfx("milestone");
    }
    if(FX.prevBest>0 && FX.crossT<0 && GS.best>FX.prevBest){
      FX.crossT=GS.now; sfx("bestCross");
      GS.puffs.push({x:GS.pl.x,y:GS.pl.y,r:0,life:0.32,col:"255,223,143"});
    }
    FX.lastBest=GS.best;
  }

  // lights out: a flicker going in, a breath of light coming out
  var d=darkness(GS.pl.y/P.stepY);
  if(FX.dark<0.5 && d>=0.5){ FX.flickT=GS.now; sfx("darkIn"); }
  else if(FX.dark>=0.5 && d<0.5){ FX.relief=1; sfx("darkOut"); }
  FX.dark=d;

  // a fragile tile about to go sheds a few chips
  for(i=0;i<GS.fuses.length;i++) if(Math.random()<raw*30) chips(GS.fuses[i],1);
}

// ---- drawing -----------------------------------------------------------------------------------
type Proj=(v: number) => number;
/** screen shake: applied to the world layer only, never the HUD */
export function shakeWorld(){
  if(FX.shake<=0.1) return;
  ctx.translate(Math.sin(GS.now*93)*FX.shake, Math.cos(GS.now*71)*FX.shake*0.7);
}
/** under the cube: the record line, pixel dust, the streak's afterimages */
export function drawUnder(sx: Proj, sy: Proj, w: number, h: number){
  if(!on()) return;
  var s=cubeSize();
  if(FX.prevBest>0 && GS.state!=="menu"){
    var since = FX.crossT<0 ? -1 : GS.now-FX.crossT;
    var a = since<0 ? 0.4 : since<0.25 ? 1 : Math.max(0,1-(since-0.25)/0.7);
    if(a>0){
      var Y=sy(FX.prevBest*P.stepY)-s*0.5, half=GS.W*0.5/zoom();
      ctx.strokeStyle="rgba(255,223,143,"+a+")"; ctx.lineWidth = since>=0 && since<0.25 ? 3 : 1.5;
      ctx.setLineDash([4,6]);
      ctx.beginPath(); ctx.moveTo(sx(GS.camX-half-20),Y); ctx.lineTo(sx(GS.camX+half+20),Y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle="rgba(255,223,143,"+a+")"; ctx.font="bold 12px system-ui,sans-serif"; ctx.textAlign="left";
      ctx.fillText("★ "+FX.prevBest, sx(GS.camX-half+10), Y-5);
    }
  }
  for(var i=0;i<FX.pix.length;i++){
    var p=FX.pix[i], k=1-p.age/p.life;
    var ps=2+2*k;
    ctx.fillStyle="rgba("+p.col+","+k+")";
    ctx.fillRect(sx(p.x)-ps/2, sy(p.y)-ps/2, ps, ps);
  }
  // streak: afterimages in the cube's own colours (skins with a trail of their own keep theirs)
  var sk=curSkin(), lvl=streakLvl();
  if(lvl && !sk.trail && !GS.pl.ground && GS.state==="play" && GS.gt-FX.echoAt>0.028){
    FX.echo.push({x:GS.pl.x,y:GS.pl.y,t:GS.gt}); FX.echoAt=GS.gt;
  }
  while(FX.echo.length && GS.gt-FX.echo[0].t>0.22) FX.echo.shift();
  if(!lvl && GS.pl.ground) FX.echo=[];
  ctx.save();
  ctx.globalCompositeOperation="lighter";        // added light: a glow on the dark sky, not a dark box
  for(i=0;i<FX.echo.length;i++){
    var e=FX.echo[i], age=(GS.gt-e.t)/0.22;
    ctx.globalAlpha=(lvl>1 ? 0.42 : 0.3)*(1-age);
    paintCube(ctx, sk.id, sx(e.x), sy(e.y), w*(1-0.2*age), h*(1-0.2*age), GS.gt, 0);
  }
  ctx.restore();
}
export function cubeHidden(){ return FX.dead; }
/** over the cube: milestone numbers, death shards */
export function drawOver(sx: Proj, sy: Proj){
  var s=cubeSize(), i;
  for(i=0;i<FX.pops.length;i++){
    var p=FX.pops[i], t=GS.now-p.t0;
    var sc = t<0.12 ? 0.6+0.8*(t/0.12) : t<0.24 ? 1.4-0.4*((t-0.12)/0.12) : 1;
    var a = t<0.7 ? 1 : Math.max(0,1-(t-0.7)/0.4);
    ctx.save();
    ctx.translate(sx(GS.pl.x)+s*1.4, sy(GS.pl.y)-s*1.2-34*t);   // rides along with the cube
    ctx.scale(sc,sc);
    ctx.font="800 16px system-ui,sans-serif"; ctx.textAlign="left";
    ctx.fillStyle="rgba(20,14,4,"+(0.5*a)+")"; ctx.fillText(p.text,1,1.5);
    ctx.fillStyle="rgba(255,223,143,"+a+")"; ctx.fillText(p.text,0,0);
    ctx.restore();
  }
  if(!FX.shards.length) return;
  var col=SHARD[curSkin().id]||SHARD.classic;
  for(i=0;i<FX.shards.length;i++){
    var sh=FX.shards[i];
    ctx.save();
    ctx.globalAlpha=Math.max(0,Math.min(1,(1.4-sh.age)/0.5));
    ctx.translate(sx(sh.x),sy(sh.y)); ctx.rotate(sh.rot);
    ctx.fillStyle = curSkin().id==="cow" ? (i%3===1 ? "#1d1d22" : "#f4f1ea")       // the Cow pops into spots
      : typeof col==="string" ? col : "hsl("+((sh.x*3+GS.now*90)%360)+",85%,62%)";
    ctx.fillRect(-sh.w/2,-sh.w/2,sh.w,sh.w);
    ctx.restore();
  }
  ctx.globalAlpha=1;
}
// each skin's main colour, for the pieces it breaks into (rainbow cycles)
const SHARD: Record<string, string | null>={
  classic:"#4b8bff", shades:"#4b8bff", grape:"#7a5cff", ghost:"rgba(214,228,255,.85)", robot:"#6f82a8",
  gold:"#e8b53c", galaxy:"#2a2f80", rainbow:null, diamond:"#bfe8f7",
};
/** screen space, after the world: the fall vignette, the dark-zone flicker and relief flash */
export function drawScreen(){
  if(!on()) return;
  var W=GS.W, H=GS.H, t=FX.tension;
  if(t>0.01){
    ctx.save();
    ctx.globalCompositeOperation="saturation";               // drain the colour
    ctx.fillStyle="rgba(128,128,128,"+(0.8*t)+")"; ctx.fillRect(0,0,W,H);
    ctx.restore();
    var pulse=0.85+0.15*Math.sin(GS.now*14*t);
    var g=ctx.createRadialGradient(W/2,H/2,Math.min(W,H)*(0.55-0.2*t),W/2,H/2,Math.max(W,H)*0.75);
    g.addColorStop(0,"rgba(70,0,14,0)"); g.addColorStop(1,"rgba(70,0,14,"+(0.85*t*pulse)+")");
    ctx.fillStyle=g; ctx.fillRect(0,0,W,H);
  }
  var f=GS.now-FX.flickT;                                     // lights failing: two dips, then out
  if(f>=0 && f<0.3 && ((f<0.06) || (f>0.13 && f<0.2))){
    ctx.fillStyle="rgba(4,6,10,.55)"; ctx.fillRect(0,0,W,H);
  }
  if(FX.relief>0){ ctx.fillStyle="rgba(255,248,230,"+(0.22*FX.relief*FX.relief)+")"; ctx.fillRect(0,0,W,H); }
}
