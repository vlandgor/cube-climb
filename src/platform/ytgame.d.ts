// The slice of the YouTube Playables SDK (https://www.youtube.com/game_api/v1) the game uses.
// The YouTube build loads the SDK with a script tag before any game code; every other build
// never sees it, so callers check IS_YT (platform/youtube.ts) first.
// Reference: https://developers.google.com/youtube/gaming/playables/reference/sdk

declare namespace ytgame {
  const IN_PLAYABLES_ENV: boolean;
  const SDK_VERSION: string;
  namespace game {
    function firstFrameReady(): void;
    function gameReady(): void;
    function loadData(): Promise<string>;
    function saveData(data: string): Promise<void>;
  }
  namespace engagement {
    function sendScore(score: { value: number }): Promise<void>;
  }
  namespace system {
    function isAudioEnabled(): boolean;
    function onAudioEnabledChange(cb: (enabled: boolean) => void): () => void;
    function onPause(cb: () => void): () => void;
    function onResume(cb: () => void): () => void;
    function getLanguage(): Promise<string>;
  }
  namespace ads {
    function requestInterstitialAd(): Promise<void>;
    function requestRewardedAd(rewardId: string): Promise<boolean>;
  }
  namespace health {
    function logError(): void;
    function logWarning(): void;
  }
}
