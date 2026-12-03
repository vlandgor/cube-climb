import { GS } from "../core/state";
import type { Save } from "../core/types";
import { IS_YT } from "../platform/channel";

// ---------------------------------------------------------------------------
// SAVE — best height, unlocked skins and settings.
// Play app and web: localStorage.
// YouTube build: YouTube's cloud save (ytgame.game.loadData / saveData) is the ONLY store,
// as Playables require. The game boots with an empty save, ytLoadSave() fills it before the
// first screen, and writes are batched (the best height changes on every step of a run).
// The best height is also sent as the YouTube score, so YouTube's high score always matches
// the one in the save.
// ---------------------------------------------------------------------------
const SAVE_KEY="cubeClimb.v1"; export const save: Save=loadSave();
function loadSave(): Save{
  if(IS_YT) return {};                  // filled by ytLoadSave() during boot
  try{ var s=JSON.parse(localStorage.getItem(SAVE_KEY)||"{}"); return (s&&typeof s==="object")?s:{}; }
  catch(e){ return {}; }                // storage can be blocked or empty: play on without it
}
export function writeSave(){
  if(IS_YT){ ytQueueSave(); return; }
  try{ localStorage.setItem(SAVE_KEY,JSON.stringify(save)); }catch(e){}
}
export function allBest(){ return Math.max(save.best||0, GS.best||0); }

// ---- YouTube cloud save
let ytLoaded=false;                     // saveData is rejected until loadData has succeeded
let ytTimer: ReturnType<typeof setTimeout> | null=null;
let ytScore=0;                          // the best height YouTube already has

/** boot, YouTube build: load the cloud save into `save`. never throws: a failed or old save starts fresh */
export async function ytLoadSave(){
  try{
    var raw=await ytgame.game.loadData();
    var s=raw ? JSON.parse(raw) : {};
    if(s && typeof s==="object") Object.assign(save, s);
    ytLoaded=true;
  }catch(e){ ytLoaded=false; try{ ytgame.health.logWarning(); }catch(e2){} }
  delete save.lang;                     // YouTube decides the language; it must not live in the cloud save
  ytSendScore();
}
function ytQueueSave(){
  if(!ytLoaded || ytTimer) return;
  ytTimer=setTimeout(ytFlush, 1500);
}
/** write the cloud save now (also called when YouTube pauses the game) */
export function ytFlush(){
  if(ytTimer){ clearTimeout(ytTimer); ytTimer=null; }
  if(!IS_YT || !ytLoaded) return;
  var data=JSON.stringify(save);
  ytgame.game.saveData(data).catch(function(){ try{ ytgame.health.logWarning(); }catch(e){} });
  ytSendScore();
}
function ytSendScore(){
  var best=Math.floor(save.best||0);
  if(best<=ytScore) return;
  ytScore=best;
  ytgame.engagement.sendScore({value:best}).catch(function(){ ytScore=0; });   // retried on the next save
}
