import { GS } from "../core/state";
import { playMoo, sfx } from "../audio/audio";
import { SKINS, curSkin, paintCube, rrc } from "../render/skins";
import { drawBursts, spawnBurst } from "../render/burst";
import type { Burst } from "../render/burst";
import { save, writeSave } from "../storage/save";
import { $ } from "./dom";

// ---------------------------------------------------------------------------
// MENU POLISH — the main menu stays as it is; these make it feel alive.
//   logo        the cube you wear bounces on its tile and throws that skin's landing burst
//   tap it      a big hop with a flip
//   play        the cube jumps off the logo while the buttons slide away, then the run starts
//   buttons     press feedback and a light haptic tick; Play gets a slow shine (CSS)
//   new skin    a dot on Skins while an unlocked skin hasn't been looked at
//   title       letters drop in the first time the menu opens
//   best        a gold star; after a new record it counts up from the old one
//   background  faint tiles drifting up behind everything
// ---------------------------------------------------------------------------

const LW=120, LH=130, BASE=104;         // logo canvas, in CSS px; the tile's top edge
const bursts: Burst[]=[];
let lastBounce=-1;
let hopT=-9;                            // the tap-the-cube hop
let leaveT=-9;                          // Play: the cube jumps off, then the run starts
let shownBest=-1;                       // the best the menu last showed

/** a light tick on phones that allow it (Android; iOS ignores it) */
export function haptic(ms?: number){
  if(save.vib===0) return;                         // switched off in Settings
  try{ if(navigator.vibrate) navigator.vibrate(ms||8); }catch(e){}
}

// ---- the logo ---------------------------------------------------------------------------
export function drawLogo(){
  var cv=$<HTMLCanvasElement>("logoCv"); if(!cv || !cv.getContext) return;
  var c=cv.getContext("2d"); if(!c) return;
  c.setTransform(2,0,0,2,0,0); c.clearRect(0,0,LW,LH);
  var t=GS.now, sk=curSkin();
  var b=Math.abs(Math.sin(t*2.1));                       // the idle bounce, 0 on the tile
  var lift=b*26, rot=0, sq=Math.max(0,1-b*5)*0.25;

  var n=Math.floor(t*2.1/Math.PI);                       // each touchdown throws the skin's burst
  if(n!==lastBounce){ if(lastBounce>=0 && leaveT<0) spawnBurst(sk.burst,LW/2,BASE,bursts,t); lastBounce=n; }

  var h=t-hopT;                                          // tapped: a high hop with a full flip
  if(h>=0 && h<0.62){
    var u=h/0.62; lift=Math.max(lift, 4*u*(1-u)*74); rot=u*Math.PI*2; sq=0;
    if(u>0.96) spawnBurst(sk.burst,LW/2,BASE,bursts,t);
  }
  var gone=false, l=t-leaveT;                            // Play: up, then down and out of sight
  if(leaveT>=0){
    var v=Math.min(1,l/0.34);
    lift=26*4*v*(1-v)*1.4 - (v>0.5 ? (v-0.5)*2*140 : 0);
    sq=0; gone = v>=1;
  }

  var w=40*(1+sq), ht=40*(1-sq), y=BASE-4-lift;
  var tile=function(){ c!.fillStyle="rgba(90,209,168,.9)"; rrc(c!,30,BASE,60,10,5); c!.fill(); };
  var below = lift<0;                                    // leaving: dropping past the tile, behind it
  if(!below) tile();
  if(!gone && lift>-4){
    var sh=Math.max(0,Math.min(1,lift/60));
    c.fillStyle="rgba(0,0,0,"+(0.28-sh*0.15)+")"; c.beginPath(); c.ellipse(LW/2,BASE,22-sh*8,3,0,0,6.3); c.fill();
  }
  if(!gone){
    c.save();
    if(below) c.globalAlpha=Math.max(0,1+lift/24);       // and fading out as it goes
    if(rot){ c.translate(LW/2,y-ht/2+2); c.rotate(rot); c.translate(-LW/2,-(y-ht/2+2)); }
    paintCube(c,sk.id,LW/2,y+2,w,ht,t,0);
    c.restore();
  }
  if(below) tile();
  drawBursts(function(x){ return x; }, function(y2){ return y2; }, bursts, c, t);
  drawMenuBg();
}
export function hopLogo(){
  if(GS.now-hopT<0.62 || leaveT>=0) return;
  hopT=GS.now; sfx("jump"); haptic(10);
  if(curSkin().id==="cow") setTimeout(playMoo, 180);       // the Cow answers
}

// ---- Play: jump into the game -------------------------------------------------------------
export function leaveMenu(go: () => void){
  if(leaveT>=0) return;
  leaveT=GS.now;
  $("sMenu").classList.add("leaving");
  sfx("jump");
  setTimeout(function(){
    go();
    leaveT=-9; $("sMenu").classList.remove("leaving");
    if(GS.state==="play"){                              // the cube lands on the first tile
      GS.pl.sq=1.3; spawnBurst(curSkin().burst,GS.pl.x,GS.pl.y); sfx("land");
    }
  }, 340);
}

// ---- drifting tiles behind the menu ----------------------------------------------------------
const drift: { x: number; y: number; sp: number; a: number; teal: boolean }[]=[];
let lastDrift=0;
function drawMenuBg(){
  var cv=$<HTMLCanvasElement>("menuBg"); if(!cv) return;
  var W=cv.clientWidth, H=cv.clientHeight; if(!W || !H) return;
  var dpr=Math.min(2,window.devicePixelRatio||1);
  if(cv.width!==Math.round(W*dpr) || cv.height!==Math.round(H*dpr)){ cv.width=Math.round(W*dpr); cv.height=Math.round(H*dpr); }
  var c=cv.getContext("2d"); if(!c) return;
  c.setTransform(dpr,0,0,dpr,0,0); c.clearRect(0,0,W,H);
  if(!drift.length){
    for(var i=0;i<11;i++) drift.push({x:Math.random(), y:Math.random()*H, sp:10+Math.random()*14,
      a:0.025+Math.random()*0.035, teal:Math.random()<0.2});   // faint: texture, not content
  }
  var dt=Math.min(0.05,GS.now-lastDrift); lastDrift=GS.now;
  for(i=0;i<drift.length;i++){
    var d=drift[i];
    d.y-=d.sp*dt;
    if(d.y<-20){ d.y=H+20; d.x=Math.random(); }
    c.fillStyle = d.teal ? "rgba(90,209,168,"+d.a+")" : "rgba(150,166,200,"+d.a+")";
    rrc(c, d.x*(W-56), d.y, 56, 11, 4); c.fill();
  }
}

// ---- the "new skin" dot, the title intro and the best line ----------------------------------
export function newSkins(){
  var unl=save.unl||{}, seen=save.seen||{};
  for(var i=0;i<SKINS.length;i++) if(unl[SKINS[i].id] && !seen[SKINS[i].id]) return true;
  return false;
}
export function markSkinsSeen(){
  save.seen=save.seen||{};
  var unl=save.unl||{};
  for(var k in unl) save.seen[k]=1;
}
let introDone=false;
/** called every time the main menu shows */
export function onMenuShown(){
  if(!save.seen){ markSkinsSeen(); writeSave(); }        // first run of this version: nothing old is "new"
  $("skinsDot").classList.toggle("on", newSkins());
  var title=$("menuTitle");
  if(!introDone){                                         // letters drop in, once per launch
    introDone=true;
    var k=0;
    title.querySelectorAll<HTMLElement>(".w1,.w2").forEach(function(w){
      var txt=w.textContent||""; w.textContent="";
      for(var i=0;i<txt.length;i++){
        var s=document.createElement("span"); s.className="drop"; s.textContent=txt[i];
        s.style.animationDelay=(0.08+k++*0.055)+"s"; w.appendChild(s);
      }
    });
  }
  // the best line: count up from the last best shown, after a new record
  var b=$("menuBest").querySelector("b"), best=save.best||0;
  if(shownBest<0) shownBest=best;
  if(b && best>shownBest){
    var from=shownBest, t0=performance.now(), el=b;
    $("menuBest").classList.add("up");
    var stepFn=function(now: number){
      var u=Math.min(1,(now-t0)/900), e=1-Math.pow(1-u,3);
      el.textContent=String(Math.round(from+(best-from)*e));
      if(u<1) requestAnimationFrame(stepFn);
      else setTimeout(function(){ $("menuBest").classList.remove("up"); }, 400);
    };
    el.textContent=String(from);
    setTimeout(function(){ requestAnimationFrame(stepFn); }, 250);
  }
  shownBest=best;
}
