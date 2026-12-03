import { GS } from "../core/state";
import { AU, audioResume, sfx } from "../audio/audio";
import { IS_YT } from "../platform/channel";
import { applyTuning, endRun, goMenu, openHow, openSettings, pauseRun, resumeRun, revealTuning, startRun, syncQuick } from "../game/run";
import { adMob, onReviveTap } from "../platform/ads";
import { resize } from "../render/canvas";
import { save, writeSave } from "../storage/save";
import { $ } from "./dom";
import { detect, setLocale, t } from "../i18n";
import { openSkins } from "./skins";
import { haptic, hopLogo, leaveMenu } from "./menuFx";

// MENUS — button wiring for every screen, settings toggles, and pausing when hidden.
export function initMenus(){
  $("gear").addEventListener("click",function(){
    $("panel").classList.toggle("on"); resize();
  });

  // menu wiring
  function tap(id: string, fn: () => void){ $(id).addEventListener("click",function(e){ e.preventDefault(); sfx("click"); haptic(); fn(); }); }
  tap("bPlay", function(){ leaveMenu(startRun); });      // the cube jumps into the game
  $("logoCv").addEventListener("pointerdown", function(e){ e.preventDefault(); hopLogo(); });
  tap("bHow", function(){ openHow("menu"); });
  tap("bSkins", openSkins);
  tap("bSkinsBack", goMenu);
  tap("bSet", openSettings);
  tap("bSetBack", goMenu);
  $("optTune").addEventListener("change",function(this: HTMLInputElement){ save.tuning=this.checked?1:0; writeSave(); applyTuning(); });
  $("optSfx").addEventListener("change",function(this: HTMLInputElement){ save.sfx=this.checked?1:0; writeSave(); sfx("click"); });
  $("optMus").addEventListener("change",function(this: HTMLInputElement){ save.music=this.checked?1:0; writeSave(); });
  // pause: quick toggles for the same switches
  $("qSfx").addEventListener("click",function(e){ e.preventDefault(); save.sfx=save.sfx===0?1:0; writeSave(); sfx("click"); haptic(); syncQuick(); });
  $("qMus").addEventListener("click",function(e){ e.preventDefault(); save.music=save.music===0?1:0; writeSave(); sfx("click"); haptic(); syncQuick(); });
  $("qVib").addEventListener("click",function(e){ e.preventDefault(); save.vib=save.vib===0?1:0; writeSave(); sfx("click"); haptic(12); syncQuick(); });
  $("optVib").addEventListener("change",function(this: HTMLInputElement){ save.vib=this.checked?1:0; writeSave(); haptic(12); });
  var pressT: ReturnType<typeof setTimeout> | null=null;      // long press on the version: the tuning switch
  $("appVersion").addEventListener("pointerdown",function(){ pressT=setTimeout(function(){ revealTuning(); haptic(20); sfx("click"); }, 900); });
  ["pointerup","pointerleave","pointercancel"].forEach(function(ev){ $("appVersion").addEventListener(ev,function(){ if(pressT) clearTimeout(pressT); }); });
  $("optLang").addEventListener("change",function(this: HTMLSelectElement){
    if(this.value) save.lang=this.value; else delete save.lang;      // "" = follow the device
    writeSave(); sfx("click");
    setLocale(save.lang||detect()).then(openSettings);              // redraw this screen in the new language
  });
  tap("bResetBest", function(){                 // two taps, so it can't happen by accident
    var b=$("bResetBest");
    if(!b.classList.contains("arm")){ b.classList.add("arm"); b.textContent=t("set.resetArm"); return; }
    save.best=0; writeSave(); GS.best=0;
    b.classList.remove("arm"); b.textContent=t("set.resetDone"); $("setBest").textContent=t("set.bestNone");
  });
  tap("pauseBtn", function(){ if(GS.state==="play") pauseRun(); });
  tap("bResume", resumeRun);
  tap("bRestart", startRun);
  tap("bMenu1", goMenu);
  tap("bAgain", startRun);
  tap("bMenu2", goMenu);
  tap("bRevive", onReviveTap);
  // privacy policy and terms. Inside the app, leaving the app's own pages makes Capacitor
  // open the phone's browser; in a plain browser a new tab keeps the game where it was.
  ["lnkPrivacy","lnkTerms"].forEach(function(id){
    var a=$(id) as HTMLAnchorElement;
    a.addEventListener("click",function(e: Event){
      e.preventDefault(); sfx("click");
      var C=window.Capacitor;
      if(C && C.isNativePlatform && C.isNativePlatform()) window.location.href=a.href;
      else window.open(a.href,"_blank","noopener");
    });
  });
  tap("bAdPrivacy", function(){ var A=adMob(); if(A) A.showPrivacyOptionsForm().catch(function(){}); });
  tap("bNoRev", function(){ if(GS.offerOn) endRun(); });
  // leaving the app mid-run pauses it. not on YouTube: Playables must use only the SDK's
  // onPause/onResume (platform/youtube.ts), never the Page Visibility API
  if(!IS_YT) document.addEventListener("visibilitychange",function(){
    if(document.hidden){ pauseRun(); if(AU.ctx) AU.ctx.suspend(); }
    else audioResume();                               // silence in your pocket, back on return
  });
}
