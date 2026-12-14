// One headless Chrome per test file, opened before the first test and closed after the last,
// even when a test fails. The game URL comes from $BASE (default http://localhost:5180).
import { before, after } from 'node:test';
import { openGame } from '../../tools/lib.mjs';

export { brief, runInPage, gotoGame, dragLimits, resetCamera } from '../../tools/lib.mjs';
export * as scenarios from '../../tools/scenarios.mjs';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Returns an object that fills in with { page, log, base, close } once the game is open.
export function useGame(query = '?freeze') {
  const session = {};
  before(async () => {
    Object.assign(session, await openGame({ query }));
  });
  after(async () => {
    if (session.close) await session.close();
  });
  return session;
}
