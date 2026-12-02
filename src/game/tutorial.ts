import { GS } from "../core/state";
import { sfx } from "../audio/audio";
import { P } from "../config/params";
import { djHint, type Hint } from "./airLesson";
import { beginRun, goMenu, reset } from "./run";
import { ctx } from "../render/canvas";
import { zoom } from "../render/camera";
import { save, writeSave } from "../storage/save";
import { $, show } from "../ui/dom";
import { syncPad } from "../ui/pad";
import { haptic } from "../ui/menuFx";
import { addPlat } from "../world/grid";
import { t } from "../i18n";
import type { Key } from "../i18n/format";
import type { Plat } from "../core/types";

// ---------------------------------------------------------------------------
// TUTORIAL — "How to play" is a practice run. Each step is a tiny hand-built level with
// one task, shown in a panel at the top with Back / Next and a close button. The pad
// button to press glows, a ghost cube shows the move and a pill says which button.
// Nothing can kill you here: falling past the red line just restarts the step.
// Nothing counts either: no best height, no skin progress.
//   GS.tut     the step being played, -1 outside the tutorial
//   GS.tutLine the red line for this step (world y), replaces the usual death line
// ---------------------------------------------------------------------------

interface Step {
  key: string;                                   // tut.<key> title, tut.<key>Task
  tiles: [number, number][];                     // grid cells, the first is the start
  goal: [number, number];
  holes?: [number, number][];
  cracked?: [number, number];                    // a fragile tile already cracked once
  line: number;                                  // red line, in rows
  back?: boolean;                                // the goal only counts after a back-hop
}
const STEPS: Step[]=[
  { key:"climb", tiles:[[0,0],[1,1],[2,2],[3,3]], goal:[3,3], line:-2.5 },
  { key:"drop",  tiles:[[0,3],[1,2],[2,1],[3,0]], goal:[3,0], line:-2.5 },
  { key:"air",   tiles:[[0,0],[1,1],[3,3],[4,4]], holes:[[2,2]], goal:[4,4], line:-1.5 },
  { key:"back",  tiles:[[2,2],[1,1],[0,0],[3,1],[4,0]], goal:[4,0], line:-2.5, back:true },
  { key:"fall",  tiles:[[0,4],[1,5],[1,1]], cracked:[1,5], goal:[1,1], line:-0.8 },
];
const ARROW: Record<string, string>={"-1,true":"↖","1,true":"↗","-1,false":"↙","1,false":"↘"};

let goal: Plat | null=null;
let done=-1;                    // when this step's task was completed (GS.now), -1 = not yet
let back="menu";                // where closing goes: the menu, or a run (first ever Play)
let advanceT: ReturnType<typeof setTimeout> | null=null;

export function inTutorial(){ return GS.tut>=0; }

/** open the tutorial. from "play" = the very first Play: closing or finishing starts a run */
export function startTutorial(from: string){
  back=from;
  save.seenHow=1; writeSave();
  $("stage").classList.add("tutOn");
  show(null);
  buildStep(0);
}
/** leave the tutorial state without going anywhere (goMenu and beginRun call this) */
export function tutOff(){
  if(advanceT){ clearTimeout(advanceT); advanceT=null; }
  GS.tut=-1; GS.tutLine=null; goal=null; done=-1;
  $("stage").classList.remove("tutOn");
}
function closeTutorial(){ if(back==="play") beginRun(); else goMenu(); }

function buildStep(i: number){
  if(advanceT){ clearTimeout(advanceT); advanceT=null; }
  var s=STEPS[i];
  GS.tut=i;                                      // set first: grow() builds nothing in the tutorial
  reset();
  GS.plats=[]; GS.pmap={}; GS.tips=[]; GS.holes={};
  var start: Plat | null=null; goal=null;
  for(var k=0;k<s.tiles.length;k++){
    var c=s.tiles[k], q=addPlat(c[0]*P.stepX, c[1]*P.stepY, 1);
    if(k===0) start=q;
    if(c[0]===s.goal[0] && c[1]===s.goal[1]) goal=q;
    if(s.cracked && c[0]===s.cracked[0] && c[1]===s.cracked[1]){ q.frag=1; q.hits=1; }
  }
  (s.holes||[]).forEach(function(h){ GS.holes[h[0]+","+h[1]]=true; });
  var p=start!;
  p.v=true; GS.path=[p];
  GS.pl.x=p.x; GS.pl.y=p.y; GS.pl.p=p; GS.pl.ground=true; GS.pl.vx=0; GS.pl.vy=0; GS.pl.sq=1.1;
  GS.maxY=Math.max.apply(null, s.tiles.map(function(c){ return c[1]; }))*P.stepY;
  GS.tutLine=s.line*P.stepY;
  var cam=tutCam()!; GS.camX=cam.x; GS.camY=cam.y;         // no pan: the level is framed at once
  GS.state="play";
  done=-1;
  renderPanel();
  syncPad();
}
function go(i: number){
  if(i<0) return;
  if(i>=STEPS.length){ closeTutorial(); return; }
  sfx("click"); haptic();
  buildStep(i);
}

/** the camera for this step: the whole little level and its red line, framed under the panel */
export function tutCam(){
  if(GS.tut<0) return null;
  var s=STEPS[GS.tut], xs=s.tiles.map(function(c){ return c[0]; }), ys=s.tiles.map(function(c){ return c[1]; });
  var top=Math.max.apply(null,ys)+1.2, bot=s.line;                       // rows, with room for the cube
  var z=zoom(), mid=(top+bot)/2*P.stepY;
  // camY is the world height drawn at camPos of the screen; put the level's middle at ~60%
  return { x:(Math.min.apply(null,xs)+Math.max.apply(null,xs))/2*P.stepX, y: mid-(P.camPos-0.6)*GS.H/z };
}

// ---- every frame -----------------------------------------------------------------------------
export function updateTutorial(){
  if(GS.tut<0 || GS.state!=="play" || done>=0 || !goal) return;
  var s=STEPS[GS.tut];
  if(!GS.pl.ground || GS.pl.p!==goal) return;
  if(s.back && !(GS.lastIntent && GS.lastIntent.up)) return;   // walked down: not a back-hop
  done=GS.now;
  sfx("milestone"); haptic(15);
  GS.puffs.push({x:goal.x,y:goal.y,r:0,life:0.32,col:"90,209,168"});
  renderPanel();
  if(GS.tut<STEPS.length-1){                    // a beat to enjoy it, then the next step
    var at=GS.tut;
    advanceT=setTimeout(function(){ if(GS.tut===at) go(at+1); }, 1300);
  }
}
/** fell past the red line: this step starts over */
export function tutFell(){
  sfx("reject");
  buildStep(GS.tut);
}

// ---- hints: the glowing button, the ghost and the pill ---------------------------------------
export function tutHint(): Hint | null {
  if(GS.tut<0 || done>=0 || GS.state!=="play" || !goal) return null;
  var s=STEPS[GS.tut];
  if(s.key==="air"){ var h=djHint(true); if(h) return h; }   // the real air-jump lesson
  if(!GS.pl.ground || !GS.pl.p) return null;
  var c=GS.pl.p;
  if(s.back && c.gx===2 && c.gy===2) return mk("back", 1, true, goal);   // over the edge, two down
  if(s.cracked){                                            // step onto the cracked tile
    var ck=GS.pmap[s.cracked[0]+","+s.cracked[1]];
    if(ck && ck!==c && Math.abs(ck.gx-c.gx)===1 && ck.gy===c.gy+1) return mk("up", ck.gx-c.gx, true, ck);
  }
  // otherwise, one step toward the goal
  var up=goal.gy>c.gy, d=goal.gx>c.gx ? 1 : goal.gx<c.gx ? -1 : 1;
  if(s.back && c.gy<2) { up=true; d = c.gx<2 ? 1 : -1; }      // walked off the peak: climb back up
  var to=GS.pmap[(c.gx+d)+","+(c.gy+(up?1:-1))] || GS.pmap[(c.gx-d)+","+(c.gy+(up?1:-1))];
  if(!to) return null;
  d=to.gx>c.gx ? 1 : -1;
  return mk(up ? "up" : "down", d, up, to);
}
function mk(kind: string, d: number, up: boolean, to: Plat): Hint {
  var btn=d+","+up;
  return {air:false, dir:d, from:GS.pl.p!, to:to, btn:btn, kind:kind, text:t("tut.tap",{a:ARROW[btn]})};
}

/** the goal tile: a pulsing ring, and a check once it's reached */
export function drawTutorial(sx: (v: number) => number, sy: (v: number) => number){
  if(GS.tut<0 || !goal) return;
  var X=sx(goal.x), Y=sy(goal.y), k=0.5+0.5*Math.sin(GS.now*6);
  if(done<0){
    ctx.strokeStyle="rgba(90,209,168,"+(0.45+0.45*k)+")"; ctx.lineWidth=2.5;
    ctx.beginPath(); ctx.ellipse(X,Y+P.platH*0.5,P.platW*0.5+8+4*k,P.platH+5+2*k,0,0,6.3); ctx.stroke();
  }else{
    var u=Math.min(1,(GS.now-done)/0.25), r=12*u;
    ctx.fillStyle="#5ad1a8"; ctx.beginPath(); ctx.arc(X,Y-52,r,0,6.3); ctx.fill();
    if(u>0.6){
      ctx.strokeStyle="#06281f"; ctx.lineWidth=3; ctx.lineCap="round"; ctx.lineJoin="round";
      ctx.beginPath(); ctx.moveTo(X-5,Y-52); ctx.lineTo(X-1,Y-48); ctx.lineTo(X+6,Y-56); ctx.stroke();
    }
  }
}

// ---- the panel ---------------------------------------------------------------------------------
function renderPanel(){
  var i=GS.tut, s=STEPS[i], last=i===STEPS.length-1;
  $("tutStep").textContent=t("tut.step",{n:i+1,total:STEPS.length});
  $("tutTitle").textContent=t(("tut."+s.key) as Key);
  $("tutTask").innerHTML=t(("tut."+s.key+"Task") as Key);
  $("tutDone").textContent=t("tut.done");
  $("tutClose").setAttribute("aria-label", t("tut.close"));
  $("tut").classList.toggle("done", done>=0);
  var dots="";
  for(var k=0;k<STEPS.length;k++) dots+='<i class="'+(k<i ? "past" : k===i ? "cur" : "")+'"></i>';
  $("tutDots").innerHTML=dots;
  $<HTMLButtonElement>("tutPrev").disabled = i===0;
  $("tutNext").textContent = last ? t("menu.play") : t("tut.next");
  $("tutNext").classList.toggle("ready", done>=0);
}
export function initTutorial(){
  $("tutPrev").addEventListener("click", function(e){ e.preventDefault(); go(GS.tut-1); });
  $("tutNext").addEventListener("click", function(e){ e.preventDefault(); go(GS.tut+1); });
  $("tutClose").addEventListener("click", function(e){ e.preventDefault(); sfx("click"); haptic(); closeTutorial(); });
}
