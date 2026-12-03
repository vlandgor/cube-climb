import { GS } from "../core/state";
import { AU } from "../audio/audio";
import { doRevive } from "../game/run";
import { $ } from "../ui/dom";
import { IS_DEV } from "./dev";

// ---------------------------------------------------------------------------
// ADS — a short, skippable ad on the Revive button, inside the Android/iOS app only.
// in a browser there is no ad and revive stays free.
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
      adsPreload();
    })
    .catch(function(){ ADS.canRequest=true; adsPreload(); });
}
// the Revive button: an ad if one is ready, otherwise a free revive
export function onReviveTap(){
  if(!GS.offerOn || ADS.showing) return;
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
  if(AU.ctx) AU.ctx.resume();
  doRevive();
  adsPreload();                                      // ready for the next run
}
