// Restarting: R, T, goto and gotoS all start a fresh run.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useGame, runInPage, brief, scenarios, sleep } from './session.mjs';

const game = useGame('?freeze');

// Score some points with a kickflip on flat road, so there is something to reset.
async function scoreSomething(page) {
  const s = await runInPage(page, scenarios.findFlat, 0, 100, 16);
  const r = await runInPage(page, scenarios.ollieOnFlat, s, { charge: 0.45, trick: 'kick', trickAt: 0 });
  const score = await page.evaluate(() => window.__ollie.game.score);
  assert.ok(r.scoreGained > 0 && score > 0, 'could not score points to test the restart with');
  return { flatAt: s, score };
}

const hudPoints = (page) => page.evaluate(() => {
  const el = document.getElementById('points');
  return el ? Number(el.textContent.replace(/[^\d-]/g, '')) : null;
});

test('restarting in the middle of a trick drops it: you stand on the ground and nothing is scored or failed', { timeout: 60000 }, async (t) => {
  const { flatAt } = await scoreSomething(game.page);
  const r = await game.page.evaluate((s) => {
    const o = window.__ollie, g = o.game;
    o.gotoS(s);
    o.sim(0.6, { up: true });
    o.sim(0.45, { space: true });
    o.sim(1 / 120, {}, ['spaceUp']);
    o.sim(0.05, {}, ['kick']);
    const midAir = !g.grounded;
    o.gotoS(s + 2);
    const right = { grounded: g.grounded, falling: g.bailT > 0 };
    const score = g.score;
    o.sim(1, {});
    return { midAir, right, fellWithin1s: g.bailT > 0, groundedAfter1s: g.grounded, scoreChange: g.score - score };
  }, flatAt);
  t.diagnostic(brief(r));
  assert.ok(r.midAir, 'the set-up should be in the air, mid kickflip');
  assert.ok(r.right.grounded && !r.right.falling, 'right after the restart you should be standing on the ground');
  assert.equal(r.fellWithin1s, false, 'the old trick made you fall after the restart');
  assert.equal(r.scoreChange, 0, 'the old trick scored after the restart');
});

test('[C1] restarting (gotoS, goto, R, T) gives a fresh run with score 0, and the HUD shows 0', { todo: 'triage C1: expected to fail on the baseline until C1 is done', timeout: 60000 }, async (t) => {
  const page = game.page;
  const ways = {
    'gotoS(lap 1 start + 30)': () => page.evaluate(() => window.__ollie.gotoS(window.__ollie.track.laps[0].start + 30)),
    'goto(0.5)': () => page.evaluate(() => window.__ollie.goto(0.5)),
    'R key': () => page.keyboard.press('KeyR'),
    'T key': () => page.keyboard.press('KeyT'),
  };
  const results = [];
  for (const [name, restart] of Object.entries(ways)) {
    const { score } = await scoreSomething(page);
    await restart();
    const after = await page.evaluate(() => window.__ollie.game.score);
    await sleep(500); // the HUD counts towards the score on screen, give it a moment
    results.push({ restart: name, scoreBefore: score, scoreAfter: after, hudAfterHalfASecond: await hudPoints(page) });
  }
  t.diagnostic(brief(results));
  const bad = results.filter((r) => r.scoreAfter !== 0 || (r.hudAfterHalfASecond !== null && r.hudAfterHalfASecond !== 0));
  assert.equal(bad.length, 0, `not a fresh run after: ${bad.map((r) => `${r.restart} (score ${r.scoreAfter}, HUD ${r.hudAfterHalfASecond})`).join('; ')}`);
});
