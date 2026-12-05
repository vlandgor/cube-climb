import { GS } from "../core/state";
import { save, writeSave } from "../storage/save";
import { IS_DEV } from "./dev";
import { toast } from "../ui/skins";

// ---------------------------------------------------------------------------
// RATE US — Google Play's own in-app review card (@capacitor-community/in-app-review).
// Play's rules: show the card as it is, no "Rate us" button, no "do you like it?" question
// first. Play also rations the card itself and never says whether it showed or whether
// the player rated, so we only count how often we asked.
//
// When: back on the menu after a run that set a new best or unlocked a skin, once the
// player has finished at least MIN_RUNS runs. Never after a plain death. At most MAX_ASKS
// times ever, at least GAP_DAYS apart.
// Cube Climb Dev isn't installed from Play, so the real card can't appear there: Dev shows
// a toast at the moment the card would open, and skips the day gap so it can be tested.
// ---------------------------------------------------------------------------
const MIN_RUNS = 5, MAX_ASKS = 3, GAP_DAYS = 14;
let highPoint = false;              // the run that just ended was a good moment to ask

function plugin(){
  var C = window.Capacitor;
  if(!C || !C.isNativePlatform || !C.isNativePlatform() || !C.Plugins) return null;
  return C.Plugins.InAppReview || null;
}

/** endRun: count the run and remember whether it ended on a high point */
export function reviewRunEnded(isNewBest: boolean){
  save.runs = (save.runs || 0) + 1; writeSave();
  highPoint = isNewBest || GS.runUnlocks.length > 0;
}
/** a new run or the tutorial starts: the moment has passed */
export function reviewForget(){ highPoint = false; }

/** goMenu: the player came back to the menu. ask now if everything lines up */
export function reviewMaybeAsk(){
  if(!highPoint) return;
  highPoint = false;
  if((save.runs || 0) < MIN_RUNS || (save.rateN || 0) >= MAX_ASKS) return;
  var now = Date.now();
  if(!IS_DEV && save.rateAt && now - save.rateAt < GAP_DAYS * 864e5) return;
  var R = plugin();
  if(!R && !IS_DEV) return;          // web / no plugin: nothing to show, don't spend an ask
  save.rateN = (save.rateN || 0) + 1; save.rateAt = now; writeSave();
  setTimeout(function(){             // let the menu settle first
    if(GS.state !== "menu") return;
    if(IS_DEV) toast("⭐ Review card would open here (dev · ask " + save.rateN + "/" + MAX_ASKS + ")");
    else if(R) R.requestReview().catch(function(){});
  }, 700);
}
