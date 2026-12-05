import { GS } from "../core/state";
import { sfx } from "../audio/audio";
import { SKINS, curSkin, paintCube, rrc, skinById, unlocked } from "../render/skins";
import { rewardPreload, rewardReady, watchRewarded, whenRewardReady } from "../platform/ads";
import type { Skin } from "../render/skins";
import { devAll } from "../platform/dev";
import { save, writeSave } from "../storage/save";
import { $, show } from "./dom";
import { t } from "../i18n";
import type { Key } from "../i18n/format";
import { markSkinsSeen } from "./menuFx";

// SKINS UI — unlock toasts, the skins grid and the animated menu logo.
function skinName(id: string){ return t(("skin."+id) as Key); }

// unlocks happen mid-run the moment you pass the height
let toastT: ReturnType<typeof setTimeout> | null=null;
export function toast(html: string){
  var el=$("toast"); el.innerHTML=html; el.classList.add("on");
  clearTimeout(toastT!); toastT=setTimeout(function(){ el.classList.remove("on"); },2400);
}
// a skin goal's progress: the height this run, or a lifetime counter. steps climbed are
// banked at the end of each run, so this run's height counts toward them live.
export function progress(s: Skin){
  if(!s.goal) return GS.best||0;
  var st=save.stats||{}, n=st[s.goal]||0;
  return s.goal==="steps" ? n+(GS.state==="menu" ? 0 : (GS.best||0)) : n;
}
export function addStat(k: string){
  save.stats=save.stats||{}; save.stats[k]=(save.stats[k]||0)+1; writeSave();
  checkUnlocks();
}
export function bankSteps(){
  save.stats=save.stats||{}; save.stats.steps=(save.stats.steps||0)+(GS.best||0); writeSave();
}
export function checkUnlocks(){
  save.unl=save.unl||{};
  for(var i=0;i<SKINS.length;i++){
    var s=SKINS[i];
    if(s.req>0 && progress(s)>=s.req && !save.unl[s.id]){
      save.unl[s.id]=1; writeSave(); GS.runUnlocks.push(s.id);
      toast(t("toast.skin",{name:skinName(s.id)})); sfx("unlock");
    }
  }
}
export function openSkins(){
  markSkinsSeen(); writeSave();                  // the menu's "new" dot is answered
  var grid=$("skinGrid"), n=0, cur=curSkin();
  grid.innerHTML="";
  drawOffer();
  SKINS.forEach(function(s){
    var open=unlocked(s); if(open) n++;
    if(s.special) return;                        // the Cow has its own card above the grid
    var b=document.createElement("button");
    b.className="skincard"+(s===cur?" sel":"")+(open?"":" locked");
    var cv=document.createElement("canvas"), dpr=Math.min(2,window.devicePixelRatio||1);
    cv.width=56*dpr; cv.height=56*dpr;
    var c=cv.getContext("2d")!; c.scale(dpr,dpr);
    if(open) paintCube(c,s.id,28,48,30,30,0.6,0);
    else{ c.fillStyle="#252c3d"; rrc(c,13,18,30,30,6); c.fill();
      c.fillStyle="#5b6680"; c.font="bold 15px system-ui,sans-serif"; c.textAlign="center"; c.fillText("?",28,39); }
    b.appendChild(cv);
    var nm=document.createElement("div"); nm.textContent=open?skinName(s.id):t("skins.unknown"); b.appendChild(nm);
    var sub=document.createElement("small");
    // the goal while it's still locked (Cube Climb Dev opens every skin but shows goals
    // that this save hasn't reached yet, so the progress can be tested)
    var earned = s.req===0 || !!(save.unl && save.unl[s.id]);
    sub.textContent = s===cur ? t("skins.selected") : earned ? t("skins.wear")
      : goalText(s) + (open && devAll() ? " (dev)" : "");
    b.appendChild(sub);
    if(!earned){                                 // how far along the goal is
      var bar=document.createElement("div"); bar.className="prog";
      var fill=document.createElement("i"); fill.style.width=Math.round(100*Math.min(1,shown(s)/s.req))+"%";
      bar.appendChild(fill); b.appendChild(bar);
    }
    b.addEventListener("click",function(e){ e.preventDefault(); if(!open){ sfx("reject"); return; }
      save.skin=s.id; writeSave(); sfx("click"); openSkins(); });
    grid.appendChild(b);
  });
  $("skinsInfo").innerHTML=t("skins.count",{n:n, total:SKINS.length});
  show("sSkins");
}
/** the locked skin you're closest to, after a run (steps already banked), or null when all are yours */
export function nextGoal(){
  var st=save.stats||{}, best: Skin | null=null, bf=-1, bh=0;
  for(var i=0;i<SKINS.length;i++){
    var s=SKINS[i];
    if(s.req===0 || (save.unl && save.unl[s.id])) continue;
    var have = s.goal ? (st[s.goal]||0) : Math.max(save.best||0, GS.best||0);
    if(have>=s.req) continue;                    // already there: it unlocks, it isn't a goal
    if(have/s.req>bf){ bf=have/s.req; best=s; bh=have; }
  }
  if(!best) return null;
  return { label: best.goal ? t(("skins.goal."+best.goal) as Key) : t("skins.reach",{n:best.req}), have: Math.min(bh,best.req), req: best.req };
}
// ---- the Cow: a special offer card, unlocked by one rewarded ad -------------------------------
function drawOffer(){
  var cow=skinById("cow"), box=$("cowOffer"), owned=!!(save.unl && save.unl.cow), wear=unlocked(cow), sel=curSkin()===cow;
  box.className="offer"+(sel ? " sel" : "")+(wear ? " owned" : "");
  box.innerHTML="";
  var cv=document.createElement("canvas"), dpr=Math.min(2,window.devicePixelRatio||1);
  cv.width=76*dpr; cv.height=76*dpr; cv.className="ocube";
  var c=cv.getContext("2d")!; c.scale(dpr,dpr); paintCube(c,"cow",38,64,44,44,0.6,0);
  box.appendChild(cv);
  ["s1","s2","s3"].forEach(function(k){ var i=document.createElement("i"); i.className="spark "+k; i.textContent="✦"; i.setAttribute("aria-hidden","true"); box.appendChild(i); });
  var txt=document.createElement("div"); txt.className="otext";
  var nm=document.createElement("div"); nm.className="oname"; nm.textContent=skinName("cow"); txt.appendChild(nm);
  var sub=document.createElement("div"); sub.className="osub";
  sub.textContent = sel ? t("skins.selected") : owned || wear ? t("skins.wear") : t("skins.special");
  txt.appendChild(sub); box.appendChild(txt);
  if(!owned){                                    // still to unlock: the Watch button
    var side=document.createElement("div"); side.className="oside";
    var btn=document.createElement("button"); btn.className="btn owatch";
    var ready=rewardReady();
    btn.disabled=!ready;
    btn.innerHTML='<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>';
    btn.appendChild(document.createTextNode(t("skins.watch")));
    btn.addEventListener("click",function(e){
      e.preventDefault(); e.stopPropagation(); sfx("click");
      watchRewarded(function(ok){
        if(!ok){ drawOffer(); return; }          // closed early, or it failed: nothing unlocked
        save.unl=save.unl||{}; save.unl.cow=1; save.skin="cow"; writeSave();
        toast(t("toast.skin",{name:skinName("cow")})); sfx("unlock");
        openSkins();
      });
    });
    var note=document.createElement("small"); note.textContent = ready ? t("skins.watchTime") : t("skins.adNone");
    side.appendChild(btn); side.appendChild(note); box.appendChild(side);
  }
  box.onclick = wear ? function(){ save.skin="cow"; writeSave(); sfx("click"); openSkins(); } : null;
  box.setAttribute("role", wear ? "button" : "group");
  rewardPreload();
  whenRewardReady(function(){ if($("sSkins").classList.contains("on")) drawOffer(); });
}
// progress as the skins screen shows it: a height goal counts your best ever, since any run can reach it
function shown(s: Skin){ return s.goal ? progress(s) : Math.max(save.best||0, GS.best||0); }
function goalText(s: Skin){
  var n=Math.min(shown(s),s.req) + "/" + s.req;
  if(!s.goal) return t("skins.reach",{n:s.req});          // the bar shows how close your best is
  return t(("skins.goal."+s.goal) as Key) + " " + n;
}
// the menu's logo lives in ui/menuFx.ts
