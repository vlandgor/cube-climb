import { setSystemMute } from "../audio/audio";
import { pauseRun } from "../game/run";
import { detect } from "../i18n";
import { ytFlush, ytLoadSave } from "../storage/save";
import { $ } from "../ui/dom";
import { IS_YT } from "./channel";

// ---------------------------------------------------------------------------
// YOUTUBE PLAYABLES — the glue for the YouTube build (npm run build:youtube). Every other
// build has IS_YT false and never calls in here.
//
// What YouTube requires, and where it's done:
//  - SDK loaded before any game code ............ vite.config.ts injects the script tag
//  - firstFrameReady on a loading screen ........ ytBoot()
//  - gameReady only once the menu is usable ..... ytReady()
//  - cloud save only, best = YouTube score ...... storage/save.ts
//  - YouTube mute / audio setting ............... setSystemMute() below
//  - onPause/onResume, no Page Visibility API ... below; ui/menus.ts skips visibilitychange
//  - language from YouTube, not stored .......... ytBoot(); the language row is hidden
//  - no off-platform ads, no external links ..... platform/ads.ts; hidePlatformRows()
// ---------------------------------------------------------------------------

/**
 * Boot, before the first screen: show "loading", tell YouTube frames are up, load the cloud
 * save and YouTube's language. Resolves with the language code to start in.
 */
export async function ytBoot(): Promise<string>{
  var boot=document.createElement("div");
  boot.id="ytBoot";
  boot.textContent="Loading…";
  boot.style.cssText="position:fixed;inset:0;display:flex;align-items:center;justify-content:center;"
    + "background:#0b0e14;color:#9fb3c8;font:600 16px system-ui,sans-serif;letter-spacing:.04em;z-index:99";
  document.body.appendChild(boot);
  ytgame.game.firstFrameReady();

  var lang="en";
  try{ lang=detect([await ytgame.system.getLanguage()]); }catch(e){}
  await ytLoadSave();
  return lang;
}

/**
 * The menu is on screen and can be tapped: drop the loading screen and tell YouTube.
 * halt/resume stop and restart the frame loop (main.ts) when YouTube pauses the game.
 */
export function ytReady(halt: () => void, resume: () => void){
  if(!IS_YT) return;
  var boot=document.getElementById("ytBoot"); if(boot) boot.remove();
  hidePlatformRows();

  setSystemMute(!ytgame.system.isAudioEnabled());
  ytgame.system.onAudioEnabledChange(function(on){ setSystemMute(!on); });

  // pause stops EVERYTHING: the run, the loop, drawing and sound. it may never come back,
  // so the save is written straight away.
  ytgame.system.onPause(function(){
    pauseRun(); halt(); setSystemMute(true); ytFlush();
  });
  ytgame.system.onResume(function(){
    setSystemMute(!ytgame.system.isAudioEnabled()); resume();
  });

  ytgame.game.gameReady();
}

// Settings rows that don't belong inside YouTube: links out of the game (privacy/terms —
// YouTube's own policies apply), AdMob's privacy form, the language picker (YouTube sets the
// language) and "reset best" (the best must keep matching the score YouTube already has).
function hidePlatformRows(){
  var legal=document.querySelector<HTMLElement>("#sSet .legal"); if(legal) legal.style.display="none";
  $("rowAdPrivacy").style.display="none";
  var lang=$("optLang").closest<HTMLElement>(".setrow"); if(lang) lang.style.display="none";
  var reset=$("bResetBest").closest<HTMLElement>(".dangerrow"); if(reset) reset.style.display="none";
}
