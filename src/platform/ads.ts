import { GS } from "../core/state";
import { AU } from "../audio/audio";
import { doRevive } from "../game/run";
import { t } from "../i18n";
import { $ } from "../ui/dom";
import { IS_DEV } from "./dev";

// ---------------------------------------------------------------------------
// ADS — a rewarded interstitial on the Revive button, inside the Android/iOS app only.
// in a browser there is no ad and revive stays free.
//
// rewarded interstitials are always skippable (plain rewarded ads ran 15-30s with no skip,
// and players forgot what they were doing). Google requires an intro before the ad that
// names the reward and lets the player back out: after tapping Revive the button counts
// down "Ad in 3…" and "No thanks" becomes "Cancel". closing or skipping the ad in any way
// revives you: the point is a short break, not making players sit through it.
// ---------------------------------------------------------------------------
const INTRO_SECONDS = 3;

export const ADS={
  // Cube Climb's "Revive" rewarded interstitial unit (AdMob -> Apps -> Cube Climb -> Ad
  // units). empty = no ad yet, revive stays free. the dev channel (Cube Climb Dev) always
  // uses Google's test unit, so you never tap your own live ads.
  adUnitId: IS_DEV ? "ca-app-pub-3940256099942544/5354046379" : "",
  testing: IS_DEV,
  ready:false, loading:false, showing:false, counting:false, canRequest:false,
  privacyRequired:false, left:0, timer:0
};
// true while the intro countdown or the ad is up: the revive window is frozen
export function adBusy(){ return ADS.counting || ADS.showing; }

export function adMob(){
  var C=window.Capacitor;
  if(!C || !C.isNativePlatform || !C.isNativePlatform() || !C.Plugins) return null;
  return C.Plugins.AdMob || null;
}
export function adsPreload(){
  var A=adMob();
  if(!A || !ADS.adUnitId || !ADS.canRequest || ADS.ready || ADS.loading) return;
  ADS.loading=true;
  A.prepareRewardInterstitialAd({adId:ADS.adUnitId, isTesting:ADS.testing})
    .then(function(){ ADS.ready=true; })
    .catch(function(){ ADS.ready=false; })          // no fill / offline: revive stays free
    .then(function(){ ADS.loading=false; });
}
export function adsInit(){
  var A=adMob(); if(!A) return;
  A.addListener("onRewardedInterstitialAdDismissed", function(){ adFinished(); });
  A.addListener("onRewardedInterstitialAdFailedToShow", function(){ adFinished(); });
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

// the Revive button: start the intro countdown if an ad is ready, otherwise revive free
export function onReviveTap(){
  if(!GS.offerOn || adBusy()) return;
  if(!adMob() || !ADS.ready){ doRevive(); adsPreload(); return; }
  ADS.counting=true;
  ADS.left=Math.max(0, GS.offerUntil-GS.now);       // the revive timer freezes from here
  $("bNoRev").textContent=t("revive.cancel");
  var n=INTRO_SECONDS;
  $("revLabel").textContent=t("revive.adIn",{n:n});
  ADS.timer=window.setInterval(function(){
    n--;
    if(n>0){ $("revLabel").textContent=t("revive.adIn",{n:n}); return; }
    stopIntro();
    showAd();
  }, 1000);
}
// "Cancel" / back during the intro: back to the revive offer, timer running again
export function cancelIntro(){
  if(!ADS.counting) return;
  stopIntro();
  GS.offerUntil = GS.now + Math.max(ADS.left, 2);
  $("revLabel").textContent=t("revive.ad");
}
function stopIntro(){
  clearInterval(ADS.timer);
  ADS.counting=false;
  $("bNoRev").textContent=t("revive.no");
}
function showAd(){
  var A=adMob();
  if(!A || !ADS.ready){ doRevive(); adsPreload(); return; }
  ADS.showing=true; ADS.ready=false;
  if(AU.ctx) AU.ctx.suspend();
  A.showRewardInterstitialAd().catch(function(){ adFinished(); });
}
// the ad is gone (watched, skipped or failed): revive straight away
function adFinished(){
  if(!ADS.showing) return;
  ADS.showing=false;
  if(AU.ctx) AU.ctx.resume();
  doRevive();
  adsPreload();                                      // ready for the next run
}
