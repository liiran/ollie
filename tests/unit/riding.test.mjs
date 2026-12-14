// Riding, jumping and tricks, run on the physics alone at the game's own 120 Hz step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { newRide, track, brief } from './game.mjs';
import { rideLoop, findFlat, ollieOnFlat, tapPush, idleLoops } from '../../tools/scenarios.mjs';

const lap1 = track.laps[0];
const flatAt = findFlat(newRide(), lap1.start, lap1.start + lap1.len - 20, 16);

// The start of a stretch of plain flat road on lap 1, long enough to push, crouch, jump and land.
function flat() {
  assert.ok(flatAt !== null, 'could not find 16 m of flat road on lap 1 to test on');
  return flatAt;
}

test('a loop holding W gets all the way round with no fall and never stalls', (t) => {
  const r = rideLoop(newRide(), { up: true });
  t.diagnostic(brief(r));
  assert.ok(r.loopSeconds !== null, `did not finish the loop in ${r.totalSeconds.toFixed(0)} s`);
  assert.equal(r.bails, 0, 'fell off on a loop where you only hold W');
  assert.equal(r.longestStall, 0, `stood still (under 0.5 m/s) for ${r.longestStall.toFixed(2)} s`);
  assert.ok(r.minSpeed > 2, `speed dropped to ${r.minSpeed.toFixed(2)} m/s`);
  assert.deepEqual(r.lapsInOrder, [0, 1, 2, 0], 'should ride lap 1, 2 and 3 in order, then come back to lap 1');
  assert.ok(r.tubeSeconds > 1, 'should ride through the pipe on lap 3');
});

test('an ollie on flat ground leaves the ground and lands on its feet', (t) => {
  const r = ollieOnFlat(newRide(), flat(), { charge: 0.35 });
  t.diagnostic(brief({ flatAt, ...r }));
  assert.ok(r.leftGround, 'letting go of space did not leave the ground');
  assert.ok(r.peakHeight > 0.3, `only got ${r.peakHeight.toFixed(2)} m up`);
  assert.ok(r.airSeconds > 0.3 && r.airSeconds < 1.5, `air time ${r.airSeconds.toFixed(2)} s`);
  assert.equal(r.bailed, false, 'fell on landing a plain ollie');
});

test('a flip trick started at take-off on flat ground lands clean and scores', async (t) => {
  for (const [key, trick] of [['W', 'kick'], ['S', 'heel'], ['A', 'shove'], ['D', 'tre']]) {
    await t.test(`${key} (${trick})`, (tt) => {
      const r = ollieOnFlat(newRide(), flat(), { charge: 0.45, trick, trickAt: 0 });
      tt.diagnostic(brief(r));
      assert.ok(r.trickFiredAt !== null, 'the trick never started');
      assert.equal(r.bailed, false, 'fell on landing');
      assert.ok(r.scoreGained > 0, 'landing the trick scored nothing');
    });
  }
});

test('a trick pressed right after an ollie lands clean and scores', async (t) => {
  // The common case: ollie, then tap one trick key straight away. With a tap ollie (0.05 s
  // crouch) and a full one (0.45 s), pressed 0.05, 0.1 and 0.2 s after take-off.
  for (const charge of [0.05, 0.45]) {
    const plain = ollieOnFlat(newRide(), flat(), { charge });
    for (const [key, trick, ats] of [['W', 'kick', [0.05, 0.1, 0.2]], ['S', 'heel', [0.05, 0.1, 0.2]], ['A', 'shove', [0.05, 0.1, 0.2]], ['D', 'tre', [0.05, 0.1, 0.2]], ['F', 'flip', [0.05, 0.1]]]) {
      await t.test(`${key} (${trick}) after a ${charge} s crouch`, (tt) => {
        for (const trickAt of ats) {
          const r = ollieOnFlat(newRide(), flat(), { charge, trick, trickAt });
          tt.diagnostic(brief({ trickAt, ...r }));
          assert.equal(r.bailed, false, `fell landing a ${trick} pressed ${trickAt} s after take-off`);
          assert.ok(r.scoreGained > plain.scoreGained, `a ${trick} pressed ${trickAt} s after take-off paid ${r.scoreGained}, the plain ollie ${plain.scoreGained}`);
        }
      });
    }
  }
});

test('a trick pressed with 0.3 s of air left still lands and scores', (t) => {
  const plain = ollieOnFlat(newRide(), flat(), { charge: 0.2 });
  for (const trick of ['kick', 'tre']) {
    const r = ollieOnFlat(newRide(), flat(), { charge: 0.2, trick, trickAt: plain.airSeconds - 0.3 });
    t.diagnostic(brief({ plainAir: plain.airSeconds, trick, ...r }));
    assert.equal(r.bailed, false, `fell landing a ${trick} pressed 0.3 s before touchdown`);
    assert.ok(r.scoreGained > plain.scoreGained, `the ${trick} paid nothing on top of the ollie (${r.scoreGained} vs ${plain.scoreGained})`);
  }
});

test('a trick pressed just before landing is ignored: no fall, and nothing paid for it', (t) => {
  // Since F2 a key too late to finish is refused instead of making you fall.
  const plain = ollieOnFlat(newRide(), flat(), { charge: 0.2 });
  for (const trick of ['kick', 'tre']) {
    const r = ollieOnFlat(newRide(), flat(), { charge: 0.2, trick, trickAt: plain.airSeconds - 0.12 });
    t.diagnostic(brief({ plainAir: plain.airSeconds, trick, ...r }));
    assert.ok(r.trickFiredAt !== null, 'the key was never pressed');
    assert.equal(r.bailed, false, `a ${trick} pressed 0.12 s before landing made you fall`);
    assert.equal(r.scoreGained, plain.scoreGained, `a refused ${trick} should pay nothing on top of the ollie`);
  }
});

test('[T1] if you roll to a stop on a ramp, pushing gets you going again', (t) => {
  // Coast with no keys from a start every 10 m round the loop. Wherever you end up stopped,
  // hold W for 5 s: you should move again, forwards or back down the ramp.
  const trapped = [];
  let stops = 0;
  for (let s0 = 0; s0 < track.L; s0 += 10) {
    const o = newRide();
    o.gotoS(s0);
    o.sim(20, {});
    if (o.game.v > 0.05) continue;
    stops++;
    const at = o.game.s;
    o.sim(5, { up: true });
    const moved = Math.abs((((o.game.s - at) % track.L) + track.L * 1.5) % track.L - track.L / 2);
    if (moved < 2) trapped.push({ from: +s0.toFixed(0), stoppedAt: +at.toFixed(1), groundHeight: +track.groundAt(at, {}).h.toFixed(2) });
  }
  t.diagnostic(`coasting stopped ${stops} of ${Math.ceil(track.L / 10)} rides; trapped: ${JSON.stringify(trapped)}`);
  assert.equal(trapped.length, 0, `stuck for good after holding W 5 s at s = ${[...new Set(trapped.map((x) => x.stoppedAt))].join(', ')}`);
});

test('[A3] tapping W to push through lap 1 never starts a flip or makes you fall', (t) => {
  // W is push on the ground and kickflip in the air. Rolling off ramps while tap-pushing
  // (no Space, so no ollie) must not turn a push into a kickflip (P25, fixed again in F2b).
  const r = tapPush(newRide(), { down: 0.25, up: 0.15, seconds: 16 });
  t.diagnostic(brief(r));
  assert.ok(r.airs > 0 && r.pressesInAir > 0, 'the ride should leave the ground off a ramp with W pressed in the air');
  assert.equal(r.flipsStarted, 0, 'a W tap to push started a kickflip in an air you did not ollie into');
  assert.equal(r.bails, 0, `fell at s = ${r.bailedAt.join(', ')}`);
});

test('[F2b] the first trick of a jump lands whenever you press it', (t) => {
  // One key per jump is the safe one: pressed any time in the air it either lands or is
  // ignored, never a fall. Every 0.03 s from take-off to touchdown, tap and full ollies.
  const falls = [];
  let tries = 0;
  for (const charge of [0.05, 0.45]) {
    const air = ollieOnFlat(newRide(), flat(), { charge }).airSeconds;
    for (const trick of ['kick', 'heel', 'shove', 'tre', 'flip']) {
      for (let at = 0.02; at < air; at += 0.03) {
        tries++;
        const r = ollieOnFlat(newRide(), flat(), { charge, trick, trickAt: at });
        if (r.bailed) falls.push(`${trick} at ${at.toFixed(2)} s of ${air.toFixed(2)} (crouch ${charge})`);
      }
    }
  }
  t.diagnostic(`${tries} single-trick jumps, ${falls.length} falls`);
  assert.deepEqual(falls, [], 'a first trick made you fall');
});

test('[F2b] a second trick that cannot finish on a tap ollie makes you fall', (t) => {
  // A tap ollie has room for one flip. A kickflip straight away, then another trick that has
  // no room to finish: a backflip at any moment, or a heelflip or tre pressed once the
  // kickflip is done, just before touchdown. Extra tricks must really finish, so you bail.
  const air = ollieOnFlat(newRide(), flat(), { charge: 0.05 }).airSeconds;
  const landed = [];
  const tries = [['flip', 0.1], ['flip', 0.2], ['flip', 0.3], ['flip', 0.4], ['heel', air - 0.07], ['tre', air - 0.07], ['heel', air - 0.04]];
  for (const [second, at] of tries) {
    const r = ollieOnFlat(newRide(), flat(), { charge: 0.05, trick: 'kick', trickAt: 0.03, then: [[second, at]] });
    if (!r.bailed) landed.push(`kickflip then ${second} at ${at.toFixed(2)} s of ${air.toFixed(2)}: +${r.scoreGained}`);
  }
  t.diagnostic(brief({ air, landed }));
  assert.deepEqual(landed, [], 'a second trick with no room to finish should end in a fall');
});

test('[F2b] a flip key pressed while the first flip still turns never makes you fall', (t) => {
  // It waits its turn, and if no air is left by then it is dropped (a2b3a38), so a
  // double press on a tap ollie lands the first flip and pays just that.
  const one = ollieOnFlat(newRide(), flat(), { charge: 0.05, trick: 'kick', trickAt: 0.03 });
  const fell = [];
  for (const second of ['heel', 'tre', 'shove']) {
    for (const at of [0.1, 0.2, 0.3]) {
      const r = ollieOnFlat(newRide(), flat(), { charge: 0.05, trick: 'kick', trickAt: 0.03, then: [[second, at]] });
      if (r.bailed || r.scoreGained < one.scoreGained) fell.push(`${second} at ${at} s: ${r.bailed ? 'fell' : `+${r.scoreGained}`}`);
    }
  }
  t.diagnostic(brief({ kickflipAlone: one.scoreGained, fell }));
  assert.deepEqual(fell, [], 'a waiting flip key on a tap ollie made you fall or cost the first flip');
});

test('[F2b] two flips on a full ollie land if the second one fits', (t) => {
  const one = ollieOnFlat(newRide(), flat(), { charge: 0.45, trick: 'kick', trickAt: 0.05 });
  const two = ollieOnFlat(newRide(), flat(), { charge: 0.45, trick: 'kick', trickAt: 0.05, then: [['heel', 0.1]] });
  t.diagnostic(brief({ one: one.scoreGained, two: two.scoreGained, bailed: two.bailed }));
  assert.equal(two.bailed, false, 'a kickflip then a heelflip on a full ollie fell');
  assert.ok(two.scoreGained > one.scoreGained, 'the second flip paid nothing');
});

test('[F1] idle play keeps going round for 3 loops, wherever you let go', (t) => {
  // With no keys held the skater pushes itself along. Let go anywhere and it must ride 3 full
  // loops, never getting less than 2 m further in 10 s, and without the game's last-ditch idle
  // guard (game.rescues, if the game has one) having to step in. The ways in:
  //   every metre round the loop, just letting go, and holding S to a stop first (stopping in
  //   the rollers used to leave you standing for good); rolling back slowly; Space let go with
  //   its key-up lost (the window lost focus); and dropping onto each rail at a crawl.
  const starts = [];
  for (let s0 = 0; s0 < track.L; s0 += 1) starts.push([s0, {}], [s0, { brake: true }]);
  for (const s0 of [62, 131.5, 220.52, 236.5]) starts.push([s0, { v: -0.3 }]);
  for (const s0 of [10, 49, 140, 200]) starts.push([s0, { crouch: 0.2 }]);
  for (const r of track.rails) for (const railSpeed of [0.5, 1.5, 2.5]) starts.push([r.s0 - 2, { railSpeed }]);
  const stuck = [];
  for (const [s0, opts] of starts) {
    const r = idleLoops(newRide(), s0, opts);
    if (r.loops < 3 || r.worst10s.metres < 2 || r.rescues > 0) stuck.push({ how: opts, ...r });
  }
  t.diagnostic(`${starts.length} idle rides, ${stuck.length} stuck; first few: ${brief(stuck.slice(0, 4))}`);
  const where = [...new Set(stuck.map((x) => `s ${x.worst10s.s} (lap ${x.worst10s.lap + 1}, v ${x.worst10s.v}${x.rescues ? `, rescued ${x.rescues}x` : ''})`))];
  assert.equal(stuck.length, 0, `idle play stalled: ${where.slice(0, 8).join('; ')}`);
});

test('after landing a 180 you ride facing forward again within a second', (t) => {
  // An ollie with a short Q tap lands backwards (a 180 that scores). Riding backwards should
  // not last: within 1 s you are facing forward, and the 180 is still paid.
  const at = flat();
  const r = [];
  for (const hold of [0.12, 0.3]) {
    const o = newRide();
    const g = o.game;
    o.gotoS(at);
    o.sim(0.6, { up: true });
    o.sim(0.45, { space: true });
    o.sim(1 / 120, {}, ['spaceUp']);
    o.sim(0.05, {});
    o.sim(hold, { spinL: true });
    for (let k = 0; k < 360 && !g.grounded; k++) o.sim(1 / 120, {});
    const landedBackwards = g.fakie;
    const score = g.score;
    o.sim(1, {});
    r.push({ hold, landedBackwards, bailed: g.bailT > 0, backwardsAfter1s: g.fakie, score });
  }
  t.diagnostic(brief(r));
  for (const x of r) {
    assert.equal(x.bailed, false, `a Q tap of ${x.hold} s fell`);
    assert.equal(x.landedBackwards, true, `a Q tap of ${x.hold} s should land a 180, backwards`);
    assert.ok(x.score > 0, 'the 180 paid nothing');
    assert.equal(x.backwardsAfter1s, false, 'still riding backwards 1 s after landing the 180');
  }
});
