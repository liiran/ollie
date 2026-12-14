// The page as a player meets it: it loads and runs with no errors, and the real keys work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useGame, gotoGame, runInPage, resetCamera, brief, scenarios, sleep } from './session.mjs';

const game = useGame(''); // the normal page, running in real time

const info = (page) => page.evaluate(() => ({ ...window.__ollie.info(), zoom: window.__ollie.rig.zoom, tubeS0: window.__ollie.tube.s0 }));

test('real keys: W pushes, Space ollies, C switches to the close view, T skips to the pipe', { timeout: 60000 }, async (t) => {
  const page = game.page;
  await page.evaluate(() => window.__ollie.gotoS(window.__ollie.track.laps[0].start + 2));
  await resetCamera(page);
  await sleep(300);

  await t.test('holding W speeds you up', async () => {
    // Timed on the game's own clock: a slow headless frame (over 50 ms) runs less game time
    // than real time, which made a 1.5 s wall-clock hold flaky. 2.5 s of W on flat road gains
    // about 1.8 m/s; with no keys the speed stays within 0.4 m/s of where it was.
    const t0 = await page.evaluate(() => window.__ollie.game.time);
    const v0 = (await info(page)).v;
    await page.keyboard.down('KeyW');
    await page.waitForFunction((t) => window.__ollie.game.time >= t + 2.5, { timeout: 15000, polling: 'raf' }, t0);
    await page.keyboard.up('KeyW');
    const v1 = (await info(page)).v;
    assert.ok(v1 > v0 + 1, `speed went from ${v0.toFixed(2)} to ${v1.toFixed(2)} m/s in 2.5 s of W (game time)`);
  });

  await t.test('holding Space and letting go jumps', async () => {
    await page.keyboard.down('Space');
    await sleep(350);
    await page.keyboard.up('Space');
    const up = await page.waitForFunction(() => !window.__ollie.game.grounded, { timeout: 500, polling: 'raf' }).then(() => true, () => false);
    assert.ok(up, 'did not leave the ground within 0.5 s of letting go of Space');
  });

  await t.test('C switches between the far and the close view', async () => {
    await sleep(1000);
    const before = await info(page);
    await page.keyboard.press('KeyC');
    await sleep(300);
    const after = await info(page);
    await page.keyboard.press('KeyC');
    await sleep(300);
    const back = await info(page);
    assert.ok(before.e > 0.9, `should start in the far view (e ${before.e.toFixed(2)})`);
    assert.ok(after.e < 0.1, `C should switch to the close view (e ${after.e.toFixed(2)})`);
    assert.ok(back.e > 0.9, `a second C should switch back (e ${back.e.toFixed(2)})`);
  });

  await t.test('T puts you just before the pipe', async () => {
    await page.keyboard.press('KeyT');
    const r = await info(page);
    const gap = r.tubeS0 - r.s;
    assert.ok(gap > 20 && gap < 40, `T left you ${gap.toFixed(1)} m before the pipe`);
  });
});

test('no errors on load, while running, and over a full loop', { timeout: 120000 }, async (t) => {
  const page = game.page;
  await sleep(2000); // the real-time loop keeps running
  await gotoGame(page, game.base, '?freeze');
  const r = await runInPage(page, scenarios.rideLoop, { up: true });
  t.diagnostic(`rode ${r.loops.toFixed(2)} loops; warnings: ${brief([...new Set(game.log.warnings)])}`);
  assert.deepEqual(game.log.errors, [], 'errors in the page');
});
