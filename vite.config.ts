/// <reference types="vitest" />
import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));
const YOUTUBE = process.env.VITE_CHANNEL === 'youtube';

// YouTube Playables: the SDK must load before any game code, so the YouTube build puts its
// script tag first in <head> (the game's module script is deferred and runs after it).
// No other build gets it.
function youtubeSdk(): Plugin {
  return {
    name: 'youtube-playables-sdk',
    transformIndexHtml() {
      return [{ tag: 'script', attrs: { src: 'https://www.youtube.com/game_api/v1' }, injectTo: 'head-prepend' }];
    },
  };
}

// base './' so the build works from any path: the Capacitor webview, artifact hosting, file://
export default defineConfig({
  base: './',
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },   // shown at the bottom of Settings
  plugins: YOUTUBE ? [youtubeSdk()] : [],
  build: {
    target: 'es2020',
    assetsInlineLimit: 0,
    outDir: YOUTUBE ? 'dist-youtube' : 'dist',                  // the Capacitor app ships dist/, never this
  },
  test: { environment: 'node' },
});
