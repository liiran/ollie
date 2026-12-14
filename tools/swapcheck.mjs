// Rides one loop in the default view and one at each camera drag limit, and counts scenery
// wedge swaps that changed the picture (the frame is drawn with the old and the new wedge and
// the pixels compared). The drag limits are found with real mouse drags, so they follow the game.
//   node tools/swapcheck.mjs [baseUrl]
import { parseArgs, openGame, runInPage, dragLimits, brief } from './lib.mjs';
import { rideLoopWatchingSwaps } from './scenarios.mjs';

const { base } = parseArgs();
const game = await openGame({ base });
try {
  const lim = await dragLimits(game.page);
  console.log(`${base}  drag limits: dragAz ${lim.az.join(' to ')}, dragEl ${lim.el.join(' to ')}`);
  const views = [[0, 0]];
  for (const az of [lim.az[0], 0, lim.az[1]]) for (const el of [lim.el[0], 0, lim.el[1]]) if (az || el) views.push([az, el]);
  for (const [az, el] of views) {
    const r = await runInPage(game.page, rideLoopWatchingSwaps, az, el);
    console.log(`az ${az.toFixed(2).padStart(5)} el ${el.toFixed(2).padStart(5)}  seen ${String(r.visibleSwaps).padStart(2)} of ${r.swaps} swaps  near-zone misses ${r.nearWrong}  game's counters ${brief(r.stats)}`);
    for (const ex of r.examples) console.log(`    ${brief(ex)}`);
  }
  console.log(game.log.errors.length ? `errors:\n${game.log.errors.join('\n')}` : 'no page errors');
} finally {
  await game.close();
}
