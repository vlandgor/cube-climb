// Which build this is. VITE_CHANNEL is set by the build script:
//   (unset)   the Play app and the plain web build
//   "dev"     Cube Climb Dev on GitHub Pages (platform/dev.ts)
//   "youtube" the YouTube Playables bundle (platform/youtube.ts, npm run build:youtube)
// No imports here, so any module (even the save, which loads first) can read it.
export const CHANNEL = String(import.meta.env.VITE_CHANNEL || "");

/** the YouTube Playables build, running with the Playables SDK loaded */
export const IS_YT = CHANNEL === "youtube" && typeof ytgame !== "undefined";
