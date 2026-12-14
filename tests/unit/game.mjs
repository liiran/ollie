// Loads the road and the skating physics straight from the source, with no browser, and gives
// them the same small handle the page offers as window.__ollie (gotoS, sim), so the ride
// scenarios in tools/scenarios.mjs run unchanged.
//
// By default this loads ../../src. Set OLLIE_SRC to test another copy, for example
//   OLLIE_SRC=C:/code/personal/ollie/src npm test
import path from 'node:path';
import { pathToFileURL } from 'node:url';
export { brief } from '../../tools/lib.mjs';

export const SRC = process.env.OLLIE_SRC
  ? pathToFileURL(path.resolve(process.env.OLLIE_SRC) + path.sep).href
  : new URL('../../src/', import.meta.url).href;

export const track = await import(new URL('track.js', SRC).href);
const { Game } = await import(new URL('game.js', SRC).href);

// Stand-in for the HUD and the effects: every call on it (popups, sparks, dust) does nothing.
const quiet = new Proxy(function () {}, { get: () => quiet, apply: () => undefined });

const STEP = 1 / 120; // the page steps the physics at 120 Hz too

// A fresh game with the page's debug handle shape: { game, track, L, tube, gotoS, sim }.
export function newRide() {
  const game = new Game(quiet, quiet);
  return {
    game,
    track,
    L: track.L,
    tube: track.tube,
    gotoS(s) { game.reset(s); },
    sim(seconds, held = {}, events = []) {
      let first = true;
      for (let t = 0; t < seconds; t += STEP) {
        game.step(STEP, { ...held, events: first ? events : [] });
        first = false;
      }
    },
  };
}

