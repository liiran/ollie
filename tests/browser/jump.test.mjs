// The big jump at the end of the pipe: fly, flip, land back at the start, and the camera pulls
// back out to the far view.
import test from 'node:test';
import assert from 'node:assert/strict';
import { useGame, runInPage, brief, scenarios } from './session.mjs';

const game = useGame('?freeze');

test('the big jump after the pipe lands without a fall, scores, and ends on lap 1 in the far view', { timeout: 120000 }, async (t) => {
  for (const [label, held] of [['holding W', { up: true }], ['no keys', {}]]) {
    await t.test(label, async (tt) => {
      const r = await runInPage(game.page, scenarios.bigJump, held);
      tt.diagnostic(brief(r));
      assert.ok(r.maxEInPipe !== null && r.maxEInPipe < 0.05, `the camera should be in the close view in the pipe (e up to ${r.maxEInPipe})`);
      assert.ok(r.launched, 'never took off after the pipe');
      assert.ok(r.peakHeight > 4, `the big jump only got ${r.peakHeight.toFixed(2)} m up`);
      assert.ok(r.landed, 'never landed');
      assert.equal(r.bailedOnTheWay, false, 'fell somewhere between the pipe and the landing');
      assert.ok(r.landed.scoreGained > 0, 'the big jump scored nothing');
      assert.equal(r.landed.lap, 0, `landed on lap ${r.landed.lap + 1}, not lap 1`);
      assert.ok(r.farViewSecondsAfterLanding !== null, `the camera did not pull back to the far view (e ${r.eAtEnd?.toFixed(2)} after 6 s)`);
      if (r.lapNameShown !== null) assert.equal(r.lapNameShown, r.lapNameExpected, 'the HUD shows the wrong lap name after landing');
    });
  }
});
