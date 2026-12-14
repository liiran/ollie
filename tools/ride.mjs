// Rides the game in the browser and prints what happened: a full loop holding W, a flat-ground
// kickflip, a kickflip started too late, and a few real key presses on the running page.
//   node tools/ride.mjs [baseUrl]
import { parseArgs, openGame, gotoGame, runInPage, brief } from './lib.mjs';
import { rideLoop, findFlat, ollieOnFlat } from './scenarios.mjs';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { base } = parseArgs();
const game = await openGame({ base });
const { page } = game;
try {
  console.log('full loop holding W:', brief(await runInPage(page, rideLoop, { up: true })));

  const flatAt = await runInPage(page, findFlat, 0, 100, 16);
  const plain = await runInPage(page, ollieOnFlat, flatAt, { charge: 0.2 });
  console.log('flat ollie:', brief({ flatAt, ...plain }));
  console.log('flat kickflip at take-off:', brief(await runInPage(page, ollieOnFlat, flatAt, { charge: 0.45, trick: 'kick', trickAt: 0 })));
  console.log('kickflip 0.12 s before landing:', brief(await runInPage(page, ollieOnFlat, flatAt, { charge: 0.2, trick: 'kick', trickAt: plain.airSeconds - 0.12 })));

  // real keyboard on the normal, running page
  await gotoGame(page, base, '');
  const state = () => page.evaluate(() => ({ ...window.__ollie.info(), tubeS0: window.__ollie.tube.s0 }));
  await page.evaluate(() => window.__ollie.gotoS(window.__ollie.track.laps[0].start + 2));
  await sleep(200);
  const v0 = (await state()).v;
  await page.keyboard.down('KeyW'); await sleep(1500); await page.keyboard.up('KeyW');
  const afterW = await state();
  await page.keyboard.down('Space'); await sleep(350); await page.keyboard.up('Space');
  await sleep(60);
  const afterSpace = await state();
  await page.keyboard.press('KeyT'); await sleep(200);
  const afterT = await state();
  console.log('real keys:', brief({
    speedBeforeW: v0, speedAfterW: afterW.v,
    afterSpace: { grounded: afterSpace.grounded, h: afterSpace.h },
    afterT: { metresBeforePipe: afterT.tubeS0 - afterT.s },
  }));
  console.log(game.log.errors.length ? `errors:\n${game.log.errors.join('\n')}` : 'no errors');
} finally {
  await game.close();
}
