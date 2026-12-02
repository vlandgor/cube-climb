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
  // TEMPORARY, for testing new features in Cube Climb Dev only (the Play build is untouched):
  // elevators, the new enemies and the pickups all show up early in every run.
  // remove before release.
  P.elevStart=12; P.elevChance=0.06; P.elevPeak=0.06;
  // in order: sleeper ~8, mirror ~15, swooper ~22, then a shield ~40 and a rocket ~60
  // (enemies stay away during a shield, so they come first)
  P.slpStart=8; P.slpChance=0.35; P.mirStart=15; P.mirChance=0.5; P.mirGap=6000;
  P.swoopStart=22; P.swoopChance=0.5; P.swoopGap=6000;
  P.teachRewards=true; P.shdStart=40; P.rktStart=60;
  P.darkZones=[[50,30],[120,30]];   // lights out: real game at 300 (50 rows) and 600 (100 rows)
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
