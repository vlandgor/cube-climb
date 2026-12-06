import { GS } from "../core/state";
import { musOn, sfx, sfxOn } from "../audio/audio";
import { P } from "../config/params";
import { rnd } from "../core/math";
import { consumed, held } from "./movement";
import { ADS, adMob, adsPreload } from "../platform/ads";
import { resize } from "../render/canvas";
import { allBest, save, writeSave } from "../storage/save";
import { $, show } from "../ui/dom";
import { syncPad } from "../ui/pad";
import { parkLift } from "../world/tiles";
import { feelRevive, resetFeel } from "../render/feel";
import { onMenuShown } from "../ui/menuFx";
import { IS_DEV, devAll } from "../platform/dev";
import { reviewForget, reviewMaybeAsk, reviewRunEnded } from "../platform/review";
import { startTutorial, tutOff } from "./tutorial";
import { clearBeasts, resetBeasts } from "../entities/beasts";
import { bankSteps, nextGoal } from "../ui/skins";
import { grow, newTip } from "../world/generate";
import { addPlat, waysUp } from "../world/grid";
import type { Plat } from "../core/types";
import { LOCALES, locale, t } from "../i18n";
import type { Key } from "../i18n/format";

// ---------------------------------------------------------------------------
// MENUS & RUN FLOW. states: "menu" → "play" ⇄ "paused" → "dead" → "play" | "menu".
// the world keeps drawing behind every menu; it only simulates while playing.
// ---------------------------------------------------------------------------
export function reset(){
  GS.plats=[]; GS.pmap={}; GS.tips=[]; GS.holes={};
  var root=addPlat(0,0,1); root.v=true; GS.path=[root];
  GS.tips.push(newTip(root, 1, rnd(P.segMin,P.segMax), [root]));
  GS.pl={x:0,y:0,vx:0,vy:0,ground:true,p:root,sq:0,boost:0,djLeft:P.dj?P.djMax:0};
  GS.best=0; GS.maxY=0; GS.autoT=-1; GS.flash=0; GS.buf=null; GS.reject=0;
  GS.gt=0; GS.fuses=[]; GS.debris=[]; GS.puffs=[]; GS.bursts=[]; GS.clearQ=[]; GS.ride=null; GS.rocket=null; GS.shieldTo=-1; GS.lastLift=null;
  GS.turns=[]; GS.foes=[]; GS.critters=[]; GS.critNext=0; GS.taught={}; resetBeasts();
  GS.lastIntent={dir:1,up:true};
  held["-1"]=held["1"]=false; consumed["-1"]=consumed["1"]=false;
  forks=[]; lastSafe=root; GS.offerOn=false; GS.reviveGrace=0;
  grow(); syncPad();
  GS.camY=GS.pl.y; GS.camX=0;                     // a new world starts with the camera on the cube
  resetFeel(save.best||0);                        // the record line marks the best from before this run
}
// a run is open from beginRun until its steps are banked. leaving it any other way (Menu or
// Restart from pause, the back button mid-death) still keeps its best height and its steps.
let runOpen=false;
function closeRun(){
  if(!runOpen) return;
  runOpen=false;
  if(GS.best>(save.best||0)){ save.best=GS.best; writeSave(); }
  bankSteps();
}
export function goMenu(){
  closeRun(); tutOff(); reset(); GS.state="menu";
  $("menuBest").innerHTML = save.best ? '<span class="star" aria-hidden="true">★</span> '+t("menu.best",{n:save.best}) : t("menu.first");
  show("sMenu"); onMenuShown();
  reviewMaybeAsk();                      // after a run that ended on a high point
}
export function startRun(){
  if(!save.seenHow){ startTutorial("play"); return; }   // first ever run: the practice run first
  beginRun();
}
export function beginRun(){
  closeRun(); tutOff(); reset(); runPrevBest=save.best||0; GS.revivesLeft=P.reviveMax; GS.reviveGrace=0;
  runOpen=true; reviewForget();
  GS.runUnlocks=[]; GS.trail=[];
  adsPreload();                          // have the revive ad ready before it's needed
  GS.state="play"; show(null);
}

// ---- revive: one per run, offered for a short window after you die (behind an ad in the app).
// you come back on the last safe platform you landed on.
let runPrevBest=0;
let forks: Plat[]=[]; let lastSafe: Plat | null=null;
function safeGround(q: Plat | null): q is Plat{
  return !!q && GS.pmap[q.gx+","+q.gy]===q && !q.frag && !q.spk && !q.dn && !q.eseed && !q.stops;
}
export function noteLanding(q: Plat){                       // remember where you could safely come back
  if(!safeGround(q)) return;
  lastSafe=q;
  if(waysUp(q)>1 && forks[forks.length-1]!==q){ forks.push(q); if(forks.length>8) forks.shift(); }
}
function revivePoint(){
  if(safeGround(lastSafe)) return lastSafe;                                      // last safe tile
  for(var i=forks.length-1;i>=0;i--) if(safeGround(forks[i])) return forks[i];   // else the last fork that still stands
  var bestQ=null;                                                                // nearest safe below
  for(var j=0;j<GS.plats.length;j++){ var q=GS.plats[j];
    if(safeGround(q) && q.y<=GS.maxY && (!bestQ || q.y>bestQ.y)) bestQ=q; }
  return bestQ || GS.plats[0];
}
export function offerRevive(){
  GS.offerOn=true; GS.offerUntil=GS.now+P.reviveWindow/1000;
  $("revWhy").textContent=t(("death."+GS.deathWhy) as Key);
  $("revH").textContent=String(GS.best); $("revB").textContent=String(Math.max(runPrevBest,GS.best));
  var gap=runPrevBest-GS.best;                       // how close: the reason to say yes
  $("revClose").innerHTML = GS.best>runPrevBest && runPrevBest>0 ? t("revive.ahead")
    : gap>0 && runPrevBest>0 ? t("revive.close",{n:gap, u:t("over.unit",{n:gap})}) : "";
  var ad=adMob() && ADS.ready;
  $("revLabel").textContent = (ad ? t("revive.ad") : t("revive.free")).replace(/^▶\s*/,"");
  $("revAdIcon").style.display = ad ? "" : "none";
  show("sRevive");
}
export function doRevive(){
  if(!GS.offerOn || GS.revivesLeft<=0) return;
  GS.offerOn=false; GS.revivesLeft--;
  var q=revivePoint();
  if(GS.ride) parkLift();                            // a lift you jumped off still arrives
  GS.foes=[]; GS.critters=[]; clearBeasts(); GS.buf=null; GS.flash=0;
  GS.pl.x=q.x; GS.pl.y=q.y; GS.pl.vx=0; GS.pl.vy=0; GS.pl.ground=true; GS.pl.p=q; GS.pl.sq=1.2;
  GS.pl.boost=0; GS.pl.djLeft=P.dj?P.djMax:0;
  GS.maxY=q.y;                                   // the death line restarts from here
  GS.camY=q.y; GS.camX=q.x;                         // no long pan back down
  GS.reviveGrace=GS.gt+P.reviveGrace/1000;
  GS.puffs.push({x:q.x,y:q.y,r:0,life:0.32,col:"90,209,168"});
  feelRevive(q);
  GS.state="play"; show(null); syncPad(); sfx("revive");
}
export function endRun(){                            // the run is really over: results
  GS.offerOn=false;
  if(runOpen){ runOpen=false; bankSteps(); }
  var isNew = GS.best>runPrevBest && GS.best>0;
  $("overWhy").textContent=t(("death."+GS.deathWhy) as Key);
  $("overUnit").textContent=t("over.unit",{n:GS.best});
  $("overH").classList.toggle("gold", isNew);         // a new best: the number turns gold, no confetti
  countUp($("overH"), GS.best);
  var star='<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>';
  var by=GS.best-runPrevBest, toBeat=(save.best||0)-GS.best;
  $("overBest").innerHTML = isNew ? '<span class="nbadge">'+star+(runPrevBest>0 ? t("over.newBestBy",{n:by}) : t("over.newBest"))+'</span>'
    : '<span class="overline">'+(toBeat>0 ? t("over.toBeat",{b:save.best||0, n:toBeat}) : t("over.best",{n:save.best||0}))+'</span>';
  var g=nextGoal();                                  // the skin you're closest to
  $("overGoal").style.display = g ? "" : "none";
  if(g){
    $("ogWhat").textContent="· "+g.label; $("ogNum").textContent=g.have+" / "+g.req;
    var bar=$("ogBar"); bar.style.transition="none"; bar.style.width="0";
    void bar.offsetWidth; bar.style.transition=""; bar.style.width=Math.round(100*g.have/g.req)+"%";
  }
  var names=GS.runUnlocks.map(function(id){ return t(("skin."+id) as Key); });
  $("overUnlock").textContent = names.length
    ? t("over.newSkins",{n:names.length, names:new Intl.ListFormat(locale()).format(names)}) : "";
  reviewRunEnded(isNew);
  show("sOver"); if(isNew) sfx("best");
}
// the result rolls up from 0
function countUp(el: HTMLElement, to: number){
  var t0=performance.now(), dur=Math.min(900, 300+to*4);
  var tick=function(now: number){
    var u=Math.min(1,(now-t0)/dur), e=1-Math.pow(1-u,3);
    el.textContent=String(Math.round(to*e));
    if(u<1 && GS.state!=="play") requestAnimationFrame(tick);
  };
  el.textContent="0"; requestAnimationFrame(tick);
}
export function pauseRun(){
  if(GS.state!=="play" || GS.tut>=0) return;        // the tutorial has its own close button
  GS.state="paused";
  $("pauseH").textContent=String(Math.max(0,Math.round(GS.pl.y/P.stepY)));
  $("pauseB").textContent=String(allBest());
  syncQuick();
  show("sPause");
}
export function resumeRun(){ if(GS.state!=="paused") return; GS.state="play"; show(null); }

export function openHow(back: string){ closeRun(); reviewForget(); startTutorial(back); }
// the tuning panel switch is a developer tool: Cube Climb Dev shows it; elsewhere a long
// press on the version number reveals it for this session
let tuneShown=false;
export function revealTuning(){ tuneShown=true; $("rowTune").style.display=""; }
/** the Reset row: the best height for players; in Dev it wipes all progress */
export function syncResetRow(){
  if(IS_DEV){
    $("setBestLbl").textContent="All progress";
    $("setBest").textContent="best, skins, stats, tutorial";
  }else $("setBest").textContent = save.best ? t("set.bestSteps",{n:save.best})+" · "+t("set.undo") : t("set.bestNone");
}
/** the pause screen's quick toggles show the current switches */
export function syncQuick(){
  $("qSfx").classList.toggle("off",!sfxOn()); $("qMus").classList.toggle("off",!musOn()); $("qVib").classList.toggle("off",save.vib===0);
  $("qSfx").setAttribute("aria-pressed",String(sfxOn())); $("qMus").setAttribute("aria-pressed",String(musOn()));
  $("qVib").setAttribute("aria-pressed",String(save.vib!==0));
}
export function openSettings(){
  $<HTMLInputElement>("optTune").checked=!!save.tuning;
  $<HTMLInputElement>("optSfx").checked=sfxOn(); $<HTMLInputElement>("optMus").checked=musOn();
  syncResetRow();
  $("rowDevAll").style.display = IS_DEV ? "" : "none";
  $<HTMLInputElement>("optDevAll").checked = devAll();
  $<HTMLInputElement>("optVib").checked = save.vib!==0;
  $("rowTune").style.display = (IS_DEV || tuneShown || save.tuning) ? "" : "none";
  $("appVersion").textContent = "Cube Climb v"+__APP_VERSION__;
  $("bResetBest").textContent=t("set.reset"); $("bResetBest").classList.remove("arm");
  // language picker: "device language" first, then every language in its own name
  var sel=$<HTMLSelectElement>("optLang");
  sel.innerHTML="";
  sel.add(new Option(t("set.langAuto"),""));
  for(var i=0;i<LOCALES.length;i++) sel.add(new Option(LOCALES[i].name,LOCALES[i].code));
  sel.value=save.lang||"";
  show("sSet");
}
export function applyTuning(){
  $("gear").classList.toggle("show", !!save.tuning);
  if(!save.tuning) $("panel").classList.remove("on");
  resize();
}
