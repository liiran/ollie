// Rides from 34 m before the pipe, through it and off the big kicker, holding W and then with
// no keys, and prints the flight, the landing, the camera and the lap name on screen.
//   node tools/landing.mjs [baseUrl]
import { parseArgs, openGame, runInPage, brief } from './lib.mjs';
import { bigJump } from './scenarios.mjs';

const { base } = parseArgs();
const game = await openGame({ base });
try {
  for (const [label, held] of [['holding W', { up: true }], ['no keys', {}]]) {
    console.log(`${label}:`, brief(await runInPage(game.page, bigJump, held)));
  }
} finally {
  await game.close();
}
