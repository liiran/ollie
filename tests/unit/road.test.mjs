// The road: distance along it, its angle round the planet, wrapping round the loop, and laps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { track as T } from './game.mjs';

const TAU = Math.PI * 2;
const N = T.N_LAPS;

test('distance along the road and angle round the planet convert back and forth', () => {
  // 3000 points spread round the loop: s -> phi -> s comes back within a millimetre,
  // and phi only ever grows as you ride forward.
  let prev = -Infinity;
  let worst = 0;
  for (let i = 0; i < 3000; i++) {
    const s = ((i + 0.37) / 3000) * T.L;
    const phi = T.phiAtS(s);
    assert.ok(phi > prev, `phi went backwards at s=${s.toFixed(2)}`);
    prev = phi;
    worst = Math.max(worst, Math.abs(T.sAtPhi(phi) - s));
  }
  assert.ok(worst < 1e-3, `s -> phi -> s drifted by ${worst} m`);
  // one loop of the road goes round the planet once per lap
  assert.ok(Math.abs(T.phiAtS(T.L - 1e-6) - TAU * N) < 1e-4, 'the loop should end after one planet turn per lap');
});

test('s really is metres along the road: points 0.5 m apart are 0.5 m apart on the planet', () => {
  const a = T.frameAt(0);
  let worst = 0;
  for (let s = 0; s < T.L; s += 0.5) {
    const pa = a.P.clone().multiplyScalar(T.R);
    T.frameAt(s + 0.5, a);
    const d = pa.distanceTo(a.P.clone().multiplyScalar(T.R));
    worst = Math.max(worst, Math.abs(d - 0.5));
  }
  assert.ok(worst < 0.01, `a 0.5 m step along the road measured up to ${worst.toFixed(4)} m off`);
});

test('going round the loop wraps cleanly: s and s + L are the same place', () => {
  for (const s of [0.2, 57.3, T.L / 2, T.laps[N - 1].start + 3, T.L - 0.2]) {
    for (const k of [-2, -1, 1, 2]) {
      const t = s + k * T.L;
      assert.ok(Math.abs(T.phiAtS(t) - T.phiAtS(s)) < 1e-6, `phi differs between s=${s} and s=${t}`);
      assert.equal(T.lapOf(t), T.lapOf(s), `lap differs between s=${s} and s=${t}`);
      assert.ok(Math.abs(T.groundAt(t, {}).h - T.groundAt(s, {}).h) < 1e-9, `ground height differs between s=${s} and s=${t}`);
    }
  }
  // the road joins itself with no jump and no kink where the loop closes
  const end = T.frameAt(T.L - 0.01);
  const start = T.frameAt(0.01);
  const gap = end.P.clone().multiplyScalar(T.R).distanceTo(start.P.clone().multiplyScalar(T.R));
  assert.ok(Math.abs(gap - 0.02) < 0.005, `the seam is ${gap.toFixed(4)} m wide for a 0.02 m step`);
  assert.ok(end.T.dot(start.T) > 0.9999, 'the road changes direction at the seam');
});

test('each lap starts where lapOf says, one planet turn after the last', () => {
  let total = 0;
  for (let n = 0; n < N; n++) {
    const { start, len } = T.laps[n];
    total += len;
    assert.equal(T.lapOf(start + 0.01), n, `just after lap ${n + 1} starts, lapOf should say lap ${n + 1}`);
    assert.equal(T.lapOf(start - 0.01), (n + N - 1) % N, `just before lap ${n + 1} starts, lapOf should still say the lap before`);
    assert.ok(Math.abs(T.phiAtS(start + 1e-9) - TAU * n) < 1e-4, `lap ${n + 1} should start after exactly ${n} planet turns`);
  }
  assert.ok(Math.abs(total - T.L) < 1e-6, 'the laps should add up to the whole loop');
  // everywhere on the road, the lap shown in the HUD is the number of planet turns so far
  // (that count is what the scenery wedges use to pick their version)
  for (let i = 0; i < 3000; i++) {
    const s = ((i + 0.5) / 3000) * T.L;
    const turns = Math.min(N - 1, Math.floor(T.phiAtS(s) / TAU));
    assert.equal(T.lapOf(s), turns, `at s=${s.toFixed(2)} lapOf says ${T.lapOf(s)} but the planet has turned ${turns} times`);
  }
});
