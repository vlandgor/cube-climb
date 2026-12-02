import { GS } from "../core/state";
import { P } from "../config/params";

// ---------------------------------------------------------------------------
// DEV CHANNEL — the build on GitHub Pages that the "Cube Climb Dev" app loads. The
// "Dev web build" workflow builds it on every push to any branch, with VITE_CHANNEL=dev,
// VITE_COMMIT=<sha> and VITE_BRANCH=<branch>; the newest push is what Dev runs.
// Every other build (the Play app, npm run dev) leaves IS_DEV false and this does nothing.
// ---------------------------------------------------------------------------
export const IS_DEV = import.meta.env.VITE_CHANNEL === "dev";
const COMMIT = String(import.meta.env.VITE_COMMIT || "local").slice(0, 7);
const BRANCH = String(import.meta.env.VITE_BRANCH || "");

// a cold start always fetches the newest page. this covers the other case: the app was in
// the background and is brought back while a newer build is live.
function checkForUpdate(){
  fetch("./version.json", { cache: "no-store" })
    .then(function(r){ return r.ok ? r.json() : null; })
    .then(function(v: { commit?: string } | null){
      if(!v || !v.commit || v.commit.slice(0, 7) === COMMIT) return;
      if(GS.state !== "menu") return;          // never drop a run; the next resume checks again
      location.reload();
    })
    .catch(function(){});                      // offline: keep playing this build
}

export function initDev(){
  if(!IS_DEV) return;
  // TEMPORARY, for testing new features in Cube Climb Dev only (the Play build is untouched):
  // elevators, rockets and shields show up right at the start of a run. remove before release.
  P.elevStart=12; P.elevChance=0.06; P.elevPeak=0.06;
  P.rktStart=8; P.rktFull=9; P.rocketChance=0.03; P.rocketMax=0.03;
  P.shdStart=5; P.shdFull=6; P.shieldChance=0.04; P.shieldMax=0.04;
  // which branch and commit is running, on the main menu only
  var tag = document.createElement("div");
  tag.textContent = "DEV · " + (BRANCH ? BRANCH + " · " : "") + COMMIT;
  tag.style.cssText = "position:absolute;left:0;right:0;bottom:calc(10px + env(safe-area-inset-bottom));"
    + "text-align:center;font:11px ui-monospace,monospace;opacity:.45;pointer-events:none";
  var menu = document.getElementById("sMenu");
  if(menu) menu.appendChild(tag);

  var App = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.App;
  if(App && App.addListener) App.addListener("resume", checkForUpdate);
}
