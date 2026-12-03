import { GS } from "../core/state";
import { AU, audioResume } from "../audio/audio";
import { doRevive } from "../game/run";
import { $ } from "../ui/dom";
import { IS_DEV } from "./dev";
import { IS_YT } from "./channel";

// ---------------------------------------------------------------------------
// ADS — a short, skippable ad on the Revive button, inside the Android/iOS app only.
// in a browser there is no ad and revive stays free.
// YouTube build: no AdMob (Playables forbid off-platform ads). Both the revive and the Cow
// skin use YouTube's own REWARDED ad (ytgame.ads.requestRewardedAd), which is opt-in, and
// the reward is given only when YouTube says the player earned it.
//
// this is an INTERSTITIAL unit, not a rewarded one: rewarded ads run 15-30s and can't be
// skipped, so players forgot what they were doing. the interstitial unit is set to
// image/text only in AdMob (video off), so the ad can be closed after a few seconds.
// tapping Revive is the opt-in; closing the ad in any way revives you.
// ---------------------------------------------------------------------------
export const ADS={
  // Cube Climb's "Revive" interstitial unit (AdMob -> Apps -> Cube Climb -> Ad units),
  // created with video ads turned off. if no ad loads (new unit, no fill, offline),
  // revive stays free.
  // the dev channel (Cube Climb Dev) always uses Google's test interstitial, so you never
  // tap your own live ads.
  adUnitId: IS_DEV ? "ca-app-pub-3940256099942544/1033173712" : "ca-app-pub-8265696902451604/7737447147",
  testing: IS_DEV,
  ready:false, loading:false, showing:false, canRequest:false,
  privacyRequired:false, left:0
};
// the Cow skin's REWARDED ad: a longer ad the player chooses to watch for the skin. the
// skin unlocks only on the network's reward event; closing early gives nothing.
// Play build: Cube Climb's "Cow skin" rewarded unit (AdMob -> Apps -> Cube Climb -> Ad units),
// video allowed. if no ad loads, the offer card says the ad isn't available.
export const RWD={
  adUnitId: IS_DEV ? "ca-app-pub-3940256099942544/5224354917" : "ca-app-pub-8265696902451604/1631650908",
  ready:false, loading:false, showing:false, earned:false,
  done: null as ((ok: boolean) => void) | null
};
export function rewardPreload(){
  var A=adMob();
  if(!A || !RWD.adUnitId || !ADS.canRequest || RWD.ready || RWD.loading) return;
  RWD.loading=true;
  A.prepareRewardVideoAd({adId:RWD.adUnitId, isTesting:ADS.testing})
    .then(function(){ RWD.ready=true; onRewardChange(); })
    .catch(function(){ RWD.ready=false; })
    .then(function(){ RWD.loading=false; });
}
export function rewardReady(){ return IS_YT || (!!adMob() && RWD.ready); }
let onRewardChange: () => void = function(){};
/** the skins screen re-draws its offer card when an ad becomes ready */
export function whenRewardReady(fn: () => void){ onRewardChange=fn; }
/** play the rewarded ad; done(true) only if the player earned the reward */
export function watchRewarded(done: (ok: boolean) => void){
  if(IS_YT){ ytRewarded("cow_skin", done); return; }
  var A=adMob();
  if(!A || !RWD.ready || RWD.showing){ done(false); return; }
  RWD.showing=true; RWD.ready=false; RWD.earned=false; RWD.done=done;
  if(AU.ctx) AU.ctx.suspend();
  A.showRewardVideoAd().then(function(){ RWD.earned=true; }).catch(function(){ rewardFinished(); });
}
function rewardFinished(){
  if(!RWD.showing) return;
  RWD.showing=false;
  audioResume();
  var fn=RWD.done; RWD.done=null;
  if(fn) fn(RWD.earned);
  rewardPreload();
}
export function adMob(){
  var C=window.Capacitor;
  if(!C || !C.isNativePlatform || !C.isNativePlatform() || !C.Plugins) return null;
  return C.Plugins.AdMob || null;
}
export function adsPreload(){
  var A=adMob();
  if(!A || !ADS.adUnitId || !ADS.canRequest || ADS.ready || ADS.loading) return;
  ADS.loading=true;
  A.prepareInterstitial({adId:ADS.adUnitId, isTesting:ADS.testing})
    .then(function(){ ADS.ready=true; })
    .catch(function(){ ADS.ready=false; })          // no fill / offline: revive stays free
    .then(function(){ ADS.loading=false; });
}
export function adsInit(){
  var A=adMob(); if(!A) return;
  A.addListener("interstitialAdDismissed", function(){ adFinished(); });
  A.addListener("interstitialAdFailedToShow", function(){ adFinished(); });
  A.addListener("onRewardedVideoAdReward", function(){ RWD.earned=true; });
  A.addListener("onRewardedVideoAdDismissed", function(){ rewardFinished(); });
  A.addListener("onRewardedVideoAdFailedToShow", function(){ rewardFinished(); });
  A.initialize({})
    .then(function(){ return A!.requestConsentInfo(); })
    .then(function(info: ConsentInfo){                // GDPR / regional consent, first launch
      if(info && info.isConsentFormAvailable && info.status==="REQUIRED") return A!.showConsentForm();
      return info;
    })
    .then(function(info: ConsentInfo){
      ADS.canRequest = !info || info.canRequestAds!==false;
      ADS.privacyRequired = !!info && info.privacyOptionsRequirementStatus==="REQUIRED";
      $("rowAdPrivacy").style.display = ADS.privacyRequired ? "" : "none";
      adsPreload(); rewardPreload();
    })
    .catch(function(){ ADS.canRequest=true; adsPreload(); rewardPreload(); });
}
/** the Revive button says "watch an ad" (true) or "free" (false) */
export function reviveHasAd(){ return IS_YT || (!!adMob() && ADS.ready); }
// the Revive button: an ad if one is ready, otherwise a free revive
export function onReviveTap(){
  if(!GS.offerOn || ADS.showing) return;
  if(IS_YT){ ytReviveTap(); return; }
  var A=adMob();
  if(!A || !ADS.ready){ doRevive(); adsPreload(); return; }
  ADS.showing=true; ADS.ready=false;
  ADS.left=Math.max(0, GS.offerUntil-GS.now);             // the revive timer freezes during the ad
  if(AU.ctx) AU.ctx.suspend();
  A.showInterstitial().catch(function(){ adFinished(); });
}
// the ad is gone (closed, skipped or failed): revive straight away
function adFinished(){
  if(!ADS.showing) return;
  ADS.showing=false;
  audioResume();
  doRevive();
  adsPreload();                                      // ready for the next run
}

// ---- YouTube rewarded ads. rewardId must be stable per reward type and carry no user data.
// the SDK can't guarantee an ad: `true` means the player earned the reward.
function ytRewarded(rewardId: string, done: (ok: boolean) => void){
  if(AU.ctx) AU.ctx.suspend();
  ytgame.ads.requestRewardedAd(rewardId)
    .then(function(ok){ audioResume(); done(ok===true); })
    .catch(function(){ audioResume(); done(false); });
}
function ytReviveTap(){
  ADS.showing=true;
  ADS.left=Math.max(0, GS.offerUntil-GS.now);             // the revive timer freezes during the ad
  if(AU.ctx) AU.ctx.suspend();
  ytgame.ads.requestRewardedAd("revive")
    .then(function(ok){ ytReviveDone(ok===true ? "earned" : "skipped"); })
    .catch(function(){ ytReviveDone("unavailable"); });
}
function ytReviveDone(how: "earned" | "skipped" | "unavailable"){
  ADS.showing=false;
  audioResume();
  // earned: revive. ads not working at all: revive for free, as in a browser.
  // closed early: no revive, and the offer picks up where its timer stopped.
  if(how!=="skipped"){ doRevive(); return; }
  GS.offerUntil=GS.now+ADS.left;
}
