// The scenery wedges: the planet's surface is cut into wedges, one version per lap, and a wedge
// may only change version while the camera cannot see it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useGame, runInPage, dragLimits, brief, scenarios } from './session.mjs';

const game = useGame('?freeze');
const TIMEOUT = { timeout: 240000 };
const atLimits = [];

const line = (r) => `az ${r.az.toFixed(2)} el ${r.el.toFixed(2)}: ${r.visibleSwaps} of ${r.swaps} swaps seen (${r.seenPixels} px), near-zone misses ${r.nearWrong}, game's own forcedVisible ${r.stats.forcedVisible}`;

test('default view, one loop: wedges near you show the right lap and no swap is ever seen', TIMEOUT, async (t) => {
  const r = await runInPage(game.page, scenarios.rideLoopWatchingSwaps, 0, 0);
  t.diagnostic(line(r));
  t.diagnostic(brief(r));
  assert.ok(r.loops >= 1 && r.swaps > 0, 'the ride should go a full loop and see the wedges change over');
  assert.equal(r.nearWrong, 0, 'a wedge within 0.28 of a turn ahead (or behind) showed the wrong lap');
  assert.equal(r.visibleSwaps, 0, `swaps that changed the picture: ${JSON.stringify(r.examples)}`);
});

test('at every drag limit, wedges near you still show the right lap', TIMEOUT, async (t) => {
  const lim = await dragLimits(game.page);
  t.diagnostic(`drag limits reached with the mouse: dragAz ${lim.az.join(' to ')}, dragEl ${lim.el.join(' to ')}`);
  for (const az of [lim.az[0], 0, lim.az[1]]) {
    for (const el of [lim.el[0], 0, lim.el[1]]) {
      if (az === 0 && el === 0) continue;
      const r = await runInPage(game.page, scenarios.rideLoopWatchingSwaps, az, el);
      atLimits.push(r);
      t.diagnostic(line(r));
    }
  }
  const wrong = atLimits.filter((r) => r.nearWrong > 0);
  assert.equal(wrong.length, 0, `near-zone misses at: ${wrong.map(line).join('; ')}`);
});

// At the drag limits a swap may change at most a few stray pixels on a wedge edge over a whole
// loop (4 px a view, about what one anti-aliased edge pixel row flickers): nothing a player could
// notice, while anything bigger, like the 97 to 4000 px swaps before C2 was done, fails.
const MAX_SEEN_PX = 4;

test('[C2] at every drag limit, no swap can be seen (at most 4 stray pixels a loop)', () => {
  assert.ok(atLimits.length > 0, 'the drag-limit rides did not run');
  const seen = atLimits.filter((r) => r.seenPixels > MAX_SEEN_PX);
  assert.equal(seen.length, 0, `swaps seen at: ${seen.map(line).join('; ')}; e.g. ${JSON.stringify(seen[0]?.examples?.slice(0, 2))}`);
});
