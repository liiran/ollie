// Ride scenarios shared by the tools and the checks.
//
// Each one is a plain function fn(o, ...args), where `o` looks like the page's window.__ollie:
// { game, track, L, tube, gotoS(s), sim(seconds, held, events) } and, in the browser only,
// { rig, planet, camera }. In the browser they run through runInPage() in lib.mjs. The physics
// ones also run in Node through tests/unit/game.mjs. Because they are sent into the page as
// source text, every function must be self-contained: no imports, no outside variables, and no
// calls to each other.
//
// Scores are always reported as the change during the scenario, because a restart may or may
// not clear the score depending on the version under test.

// Ride one full loop from the start of lap 1, holding `held` (default: push), and carry on
// `extra` metres so the big jump's landing at the start is included.
export function rideLoop(o, held = { up: true }, opts = {}) {
  const g = o.game;
  const L = o.L;
  const dt = 1 / 30;
  const extra = opts.extra ?? 25;
  const maxSeconds = opts.maxSeconds ?? 240;
  o.gotoS(o.track.laps[0].start + 2);
  const score0 = g.score;
  let dist = 0, last = g.s, t = 0, loopSeconds = null;
  let minSpeed = Infinity, stall = 0, longestStall = 0;
  let bails = 0, wasBail = false, airs = 0, wasAir = false;
  let tubeSeconds = 0, maxTheta = 0;
  const lapsInOrder = [];
  while (dist < L + extra && t < maxSeconds) {
    o.sim(dt, held);
    t += dt;
    const ds = ((((g.s - last) % L) + 1.5 * L) % L) - L / 2; // signed: you can roll backwards
    dist += ds;
    last = g.s;
    if (loopSeconds === null && dist >= L) loopSeconds = t;
    if (t > 3) minSpeed = Math.min(minSpeed, g.v);
    stall = Math.abs(ds) < 0.5 * dt ? stall + dt : 0; // slower than 0.5 m/s
    longestStall = Math.max(longestStall, stall);
    if (g.bailT > 0 && !wasBail) bails++;
    wasBail = g.bailT > 0;
    if (!g.grounded && !wasAir) airs++;
    wasAir = !g.grounded;
    if (g.inTube) {
      tubeSeconds += dt;
      maxTheta = Math.max(maxTheta, Math.abs(g.theta));
    }
    const lap = o.track.lapOf(g.s);
    if (lapsInOrder[lapsInOrder.length - 1] !== lap) lapsInOrder.push(lap);
  }
  return {
    loopSeconds, totalSeconds: t, loops: dist / L, minSpeed, longestStall, bails, airs,
    tubeSeconds, maxWallAngleDeg: (maxTheta * 180) / Math.PI, lapsInOrder, scoreGained: g.score - score0,
  };
}

// First s in [from, to) with `need` metres of plain flat road after it: no ramp, rail or pipe.
export function findFlat(o, from, to, need = 20) {
  const tr = o.track;
  for (let s = from; s < to; s += 0.5) {
    let ok = true;
    for (let d = 0; d <= need && ok; d += 0.25) {
      const q = tr.groundAt(s + d, {});
      if (q.h !== 0 || q.feature || tr.railsNear(s + d).length || tr.inTube(s + d)) ok = false;
    }
    if (ok) return s;
  }
  return null;
}

// Push for a moment at `s`, crouch for `charge` seconds, let go of space, and fly until you land.
// With `trick` (an air event such as 'kick' or 'tre'), start it `trickAt` seconds after take-off.
export function ollieOnFlat(o, s, opts = {}) {
  const g = o.game;
  const dt = 1 / 120;
  const charge = opts.charge ?? 0.35;
  o.gotoS(s);
  o.sim(0.6, { up: true });
  const score0 = g.score;
  o.sim(charge, { space: true });
  const groundH = g.h;
  o.sim(dt, {}, ['spaceUp']);
  const leftGround = !g.grounded;
  let air = dt, peak = g.h - groundH, firedAt = null;
  // more keys in the same air: opts.then = [[trick, secondsAfterTakeOff], ...]
  const then = (opts.then ?? []).map(([trick, at]) => ({ trick, at, done: false }));
  while (!g.grounded && air < 4) {
    let evs = [];
    if (opts.trick && firedAt === null && air >= (opts.trickAt ?? 0)) {
      evs = [opts.trick];
      firedAt = air;
    }
    for (const k of then) if (!k.done && air >= k.at) { evs.push(k.trick); k.done = true; }
    o.sim(dt, {}, evs);
    air += dt;
    peak = Math.max(peak, g.h - groundH);
  }
  const bailed = g.bailT > 0;
  o.sim(0.3, {});
  return { leftGround, airSeconds: air, peakHeight: peak, trickFiredAt: firedAt, bailed, scoreGained: g.score - score0 };
}

// Ride from 34 m before the pipe through it, off the big kicker, and on after the landing.
// Reports the flight, the landing, and (browser only) the camera and the lap name on screen.
export function bigJump(o, held = { up: true }, opts = {}) {
  const g = o.game;
  const tube = o.tube;
  const dt = 1 / 60;
  const after = opts.after ?? 6;
  if (o.rig) { o.rig.zoom = 1; o.rig.dragAz = 0; o.rig.dragEl = 0; }
  o.gotoS(tube.s0 - 34);
  const score0 = g.score;
  let t = 0, launched = null, landed = null, peak = 0, bailedOnTheWay = false;
  let maxEInPipe = null, farAfter = null;
  while (t < 60) {
    o.sim(dt, held);
    t += dt;
    if (g.bailT > 0) bailedOnTheWay = true;
    if (o.rig && g.inTube) maxEInPipe = Math.max(maxEInPipe ?? 0, o.rig.e);
    if (!launched && !g.grounded && g.s > tube.s1) launched = { t, s: g.s, v: g.v };
    if (launched && !landed) peak = Math.max(peak, g.h);
    if (launched && !landed && g.grounded) {
      landed = { t, s: g.s, lap: o.track.lapOf(g.s), bailed: g.bailT > 0, scoreGained: g.score - score0 };
    }
    if (landed && o.rig && farAfter === null && o.rig.e >= 0.95) farAfter = t - landed.t;
    if (landed && t > landed.t + after) break;
  }
  const lapEl = typeof document !== 'undefined' ? document.getElementById('lap') : null;
  return {
    launched, peakHeight: peak, landed, bailedOnTheWay, maxEInPipe,
    farViewSecondsAfterLanding: farAfter, eAtEnd: o.rig ? o.rig.e : null,
    lapAtEnd: o.track.lapOf(g.s), lapNameShown: lapEl ? lapEl.getAttribute('aria-label') : null,
    lapNameExpected: o.track.laps[0].name, scoreGained: g.score - score0,
  };
}


// Browser only. Ride one loop with the camera dragged to (az, el) and watch the wedge swaps.
//  - nearWrong: times a wedge less than 0.28 of a turn ahead did not show the lap you are about
//    to ride there, or a wedge less than 0.28 behind did not show the lap you just rode.
//  - visibleSwaps: swaps that changed the picture. At every swap the frame is drawn twice, once
//    with the old wedge version and once with the new one, and the pixels are compared. A swap
//    counts if any pixel moves by more than 3 colour levels. This does not trust the game's own
//    idea of what the camera can see.
//  - stats: the game's own counters (forcedVisible is the game's count of on-screen swaps).
export function rideLoopWatchingSwaps(o, az = 0, el = 0, opts = {}) {
  const T = o.track, P = o.planet, g = o.game, R = o.renderer;
  const TAU = Math.PI * 2;
  const PHI_MAX = TAU * T.N_LAPS;
  const K = P.shown.length;
  const NEAR = 0.28;
  const loops = opts.loops ?? 1;
  o.rig.zoom = 1;
  o.rig.dragAz = az;
  o.rig.dragEl = el;
  o.gotoS(T.laps[0].start + 5);
  o.sim(0.05, {}); // the first update after a restart swaps everything at once; let it pass
  for (const key of Object.keys(P.stats || {})) if (typeof P.stats[key] === 'number') P.stats[key] = 0;

  const gl = R.getContext();
  const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
  const A = new Uint8Array(w * h * 4), B = new Uint8Array(w * h * 4);
  const show = (k, lap, on) => { P.chunks[lap][k].visible = on; };
  let swaps = 0, visibleSwaps = 0, seenPixels = 0;
  const examples = [];
  const orig = P.updateVisibility;
  P.updateVisibility = function (s, camera, force) {
    const before = this.shown.slice();
    const fv0 = this.stats?.forcedVisible ?? 0;
    const r = orig.call(this, s, camera, force);
    if (force) return r;
    const changed = [];
    for (let k = 0; k < K; k++) if (this.shown[k] !== before[k] && before[k] >= 0) changed.push(k);
    if (!changed.length) return r;
    swaps += changed.length;
    const after = this.shown.slice();
    R.render(o.scene, camera);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, A);
    for (const k of changed) { show(k, after[k], false); show(k, before[k], true); }
    R.render(o.scene, camera);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, B);
    for (const k of changed) { show(k, before[k], false); show(k, after[k], true); }
    let px = 0, x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let i = 0; i < A.length; i += 4) {
      if (Math.abs(A[i] - B[i]) > 3 || Math.abs(A[i + 1] - B[i + 1]) > 3 || Math.abs(A[i + 2] - B[i + 2]) > 3) {
        px++;
        const x = (i >> 2) % w, y = h - 1 - Math.floor((i >> 2) / w); // from the top-left corner
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
    if (px > 0) {
      visibleSwaps += changed.length;
      seenPixels += px;
      if (examples.length < 8) {
        examples.push({
          s: +s.toFixed(1), wedges: changed, fromLap: changed.map((k) => before[k] + 1), toLap: changed.map((k) => after[k] + 1),
          pixels: px, box: [x0, y0, x1, y1], gameCountedIt: (this.stats?.forcedVisible ?? 0) > fv0,
        });
      }
    }
    return r;
  };

  let nearWrong = 0, steps = 0, dist = 0, last = g.s;
  const wrap = (p) => ((p % PHI_MAX) + PHI_MAX) % PHI_MAX;
  try {
    for (let i = 0; i < 20000 && dist < o.L * loops; i++) {
      const sw = Math.sin(i * 0.05);
      const steer = sw > 0.6 ? { right: true } : sw < -0.6 ? { left: true } : {};
      o.sim(1 / 30, { up: true, ...steer });
      dist += ((((g.s - last) % o.L) + 1.5 * o.L) % o.L) - o.L / 2;
      last = g.s;
      steps++;
      const phi = T.phiAtS(g.s);
      const x = phi / TAU;
      for (let k = 0; k < K; k++) {
        const c = (k + 0.5) / K;
        const f = (((c - x) % 1) + 1) % 1; // how far ahead the wedge is, in turns of the planet
        if (f <= NEAR) {
          if (P.shown[k] !== T.lapOf(T.sAtPhi(wrap(phi + f * TAU)))) nearWrong++;
        } else if (f >= 1 - NEAR) {
          if (P.shown[k] !== T.lapOf(T.sAtPhi(wrap(phi - (1 - f) * TAU)))) nearWrong++;
        }
      }
    }
  } finally {
    P.updateVisibility = orig;
    o.rig.dragAz = 0;
    o.rig.dragEl = 0;
  }
  return { az, el, steps, loops: dist / o.L, swaps, visibleSwaps, seenPixels, examples, nearWrong, stats: { ...P.stats } };
}

// Push by tapping W, the way most players do: W down for `down` s, up for `up` s, repeated.
// Each press is also a W key event, which in the air is the kickflip key. Rides lap 1 from its
// start for `seconds`, never pressing Space, and counts falls and flips that start in the air.
export function tapPush(o, opts = {}) {
  const g = o.game;
  const dt = 1 / 120;
  const down = opts.down ?? 0.25, up = opts.up ?? 0.15, seconds = opts.seconds ?? 16;
  o.gotoS(opts.from ?? o.track.laps[0].start + 2);
  let t = 0, lastCycle = -1, bails = 0, wasBail = false, airs = 0, wasAir = false, flips = 0, hadTrick = false, pressesInAir = 0;
  const where = [];
  while (t < seconds) {
    const cycle = Math.floor(t / (down + up) + 1e-9);
    const phase = t - cycle * (down + up);
    const pressed = cycle !== lastCycle; // a new tap: W goes down
    lastCycle = cycle;
    const evs = pressed ? ['kick'] : [];
    if (pressed && !g.grounded) pressesInAir++;
    o.sim(dt, phase < down ? { up: true } : {}, evs);
    t += dt;
    const fell = g.bailT > 0;
    if (fell && !wasBail) { bails++; where.push(+g.s.toFixed(1)); }
    wasBail = fell;
    if (!g.grounded && !wasAir) airs++;
    wasAir = !g.grounded;
    const trick = !!g.trick;
    if (trick && !hadTrick) flips++;
    hadTrick = trick;
  }
  return { seconds, airs, pressesInAir, flipsStarted: flips, bails, bailedAt: where, endS: g.s };
}

// Let go of every key at `s0` and leave the game to play itself, the way a player who walks away
// does. With `brake`, first hold S until you stand still, then let go (stopping somewhere and
// walking off). Counts loops ridden (net, so rolling back counts against you) and finds the
// longest stretch where you got less than 2 m further in 10 s.
export function idleLoops(o, s0, opts = {}) {
  const g = o.game;
  const L = o.L;
  const dt = opts.dt ?? 1 / 30;
  const loops = opts.loops ?? 3;
  const maxSeconds = opts.maxSeconds ?? 100 * loops;
  o.gotoS(s0);
  if (opts.brake) for (let k = 0; k < 8 * 120 && Math.abs(g.v) > 0.01; k++) o.sim(1 / 120, { down: true });
  if (opts.v !== undefined) g.v = opts.v; // for example a slow roll backwards
  if (opts.crouch) o.sim(opts.crouch, { space: true }); // Space held, then its key-up lost (no 'spaceUp')
  if (opts.railSpeed !== undefined) {
    // drop onto the rail nearest ahead at a crawl, as after a slow ollie onto it
    const r = o.track.rails.find((x) => x.s1 > s0 + 1) ?? o.track.rails[0];
    o.gotoS(r.s0 + 0.5);
    g.u = r.u;
    g.v = opts.railSpeed;
    g.grounded = false;
    g.h = o.track.groundAt(g.s, {}).h + r.h + 0.02;
    g.vy = -0.3;
    g.air = { t: 0.5, tricks: [], big: false };
  }
  const rescues0 = g.rescues ?? 0;
  const letGoAt = g.s;
  let dist = 0, last = g.s, t = 0;
  const marks = [];
  let worst = { metres: Infinity };
  while (dist < loops * L && t < maxSeconds) {
    o.sim(dt, {});
    t += dt;
    dist += ((((g.s - last) % L) + 1.5 * L) % L) - L / 2;
    last = g.s;
    marks.push(dist);
    const back = Math.round(10 / dt);
    if (marks.length > back) {
      const metres = dist - marks[marks.length - 1 - back];
      if (metres < worst.metres) worst = { metres: +metres.toFixed(2), s: +g.s.toFixed(1), v: +g.v.toFixed(4), lap: o.track.lapOf(g.s), t: +t.toFixed(1) };
    }
  }
  return { s0, letGoAt: +letGoAt.toFixed(1), loops: +(dist / L).toFixed(2), seconds: +t.toFixed(1), worst10s: worst, rescues: (g.rescues ?? 0) - rescues0 };
}
