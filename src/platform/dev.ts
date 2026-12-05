import { GS } from "../core/state";
import { save, writeSave } from "../storage/save";

// ---------------------------------------------------------------------------
// DEV CHANNEL — the build on GitHub Pages that the "Cube Climb Dev" app loads. The
// "Dev web build" workflow builds it on every push to any branch, with VITE_CHANNEL=dev,
// VITE_COMMIT=<sha> and VITE_BRANCH=<branch>; the newest push is what Dev runs.
// Every other build (the Play app, npm run dev) leaves IS_DEV false and this does nothing.
// ---------------------------------------------------------------------------
export const IS_DEV = import.meta.env.VITE_CHANNEL === "dev";
const COMMIT = String(import.meta.env.VITE_COMMIT || "local").slice(0, 7);
const BRANCH = String(import.meta.env.VITE_BRANCH || "");

// GitHub Pages lets browsers cache the page for up to 10 minutes, so a fresh deploy can
// open as the previous build. on start and on resume, ask for version.json (never cached);
// if a newer commit is live, reload with ?v=<commit>, which the cache has never seen.
// a guard stops a reload loop if Pages itself is still serving the old build.
function checkForUpdate(){
  fetch("./version.json?t=" + Date.now(), { cache: "no-store" })
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(v: { commit?: string } | null){
      if(!v || !v.commit || v.commit.slice(0, 7) === COMMIT) return;
      if(GS.state !== "menu") return;          // never drop a run; the next resume checks again
      var tried = "";
      try{ tried = sessionStorage.getItem("devReload") || ""; }catch(e){}
      if(tried === v.commit) return;           // already tried this one: don't loop
      try{ sessionStorage.setItem("devReload", v.commit); }catch(e){}
      location.replace(location.pathname + "?v=" + v.commit.slice(0, 7));
    })
    .catch(function(){});                      // offline: keep playing this build
}

export function initDev(){
  if(!IS_DEV) return;
  // Dev plays exactly like the Play build, so the difficulty curve can be judged as players
  // will feel it. (the early-features overrides used while building the new mechanics are gone.)
  // which branch and commit is running, on the main menu only
  var tag = document.createElement("div");
  tag.textContent = "DEV · " + (BRANCH ? BRANCH + " · " : "") + COMMIT;
  tag.style.cssText = "position:absolute;left:0;right:0;bottom:calc(10px + env(safe-area-inset-bottom));"
    + "text-align:center;font:11px ui-monospace,monospace;opacity:.45;pointer-events:none";
  var menu = document.getElementById("sMenu");
  if(menu) menu.appendChild(tag);

  var App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if(App && App.addListener) App.addListener("resume", checkForUpdate);
  checkForUpdate();                          // a cold start can come from the cache too
}

// ---- dev-only progress tools (Settings) -----------------------------------------------
/** the "Unlock everything" switch: every skin open while it's on. it never touches the
 *  progress itself, so turning it off shows exactly what this save has earned */
export function devAll(){ return IS_DEV && !!save.devAll; }
// everything a player earns or gets taught. settings (sound, music, vibration, language,
// tuning, the unlock switch) stay
const PROGRESS = ["best", "unl", "skin", "stats", "seen", "seenHow", "djDone", "runs", "rateN", "rateAt"] as const;
/** Dev's Reset: back to a brand-new player (the first Play opens How to play again) */
export function devResetAll(){
  for(var i=0;i<PROGRESS.length;i++) delete save[PROGRESS[i]];
  writeSave();
  GS.best=0;
}
