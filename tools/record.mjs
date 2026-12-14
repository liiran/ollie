// Records one full loop of the game as a seamless video: 1280 x 720 PNG frames at 30 fps, then
// (with FFMPEG set) an mp4, the README's GIF (docs/ride.gif) and an animated WebP.
//   node tools/record.mjs <outDir> [baseUrl]
//   FFMPEG=path/to/ffmpeg    encode after capturing (without it you get the frames only)
//   GIFSICLE=path/to/gifsicle  also squeeze the GIF with gifsicle --lossy (needed to stay under 10 MB)
//   DRY=1                    ride the loops and print the checks, no frames
//   ENCODE_ONLY=1            skip the browser and encode the frames already in outDir
// outDir must be outside the repo. ffmpeg and gifsicle are not project dependencies: for example
// `npm i ffmpeg-static gifsicle` in a scratch folder.
//
// How it works. Everything runs on the game's own clock, never the wall clock: the page's own
// animation loop is stopped, the physics is stepped one 1/120 s step at a time, CSS animations and
// timers are stepped per output frame, and each frame is one screenshot. The keys come from RIDE
// below and depend only on where the skater is (s), so every loop is ridden the same way.
// The video starts and ends mid-air on the big jump: it rides warm-up loops until the moment
// SEAM_AFTER seconds after the big take-off repeats exactly, then records the next loop.
// Most of the pipe is sped up (more physics steps per frame, eased in and out); the rest is 1x.
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs, openGame } from './lib.mjs';

const FPS = 30;
const STEPS_PER_FRAME = 4; // 4 physics steps of 1/120 s = one frame at 1x
const SEAM_AFTER = 1.3; // the loop point, in seconds after the big take-off (the backflip is done by then)
const HELP_FOR = 2; // seconds the controls card shows at the start
const FAST = { from: 6, to: 9, peak: 4 }; // pipe speed-up: from 6 m in to 9 m before the end, up to 4x
const OVERRUN = 10; // frames recorded past the loop point, for the cross-fade
const XFADE = Math.min(OVERRUN, Number(process.env.XFADE ?? 10)); // cross-fade at the loop point, in frames (0 = none)
// The GIF has to stay under 10 MB, and every pixel changes every frame as the planet turns, so it is
// small and 10 fps (a third of the frames, so the loop stays even). The WebP looks much better at the same size.
const GIF = { width: 480, fps: 10, lossy: 80 };
const WEBP = { width: 640, fps: 15, quality: 60 };

// The ride. W is held all the way. lane: the skater steers towards u (metres right of the centre
// line) between s0 and s1. ollie: crouch for `crouch` s from s, then let go. trick: the event
// sent `delay` s after the first take-off past s. spin: Q or E held for `hold` s once airborne.
// `big` marks the trick off the big jump. Ramps, rails and the pipe are in src/track.js.
const RIDE = {
  lanes: [
    { s0: 14, s1: 41, u: -2.1 }, // line up with the left rail, over the first kicker and onto the rail
    { tube: [8, 24], u: 1.6 }, // in the pipe: carve up the right wall, then the left
    { tube: [28, 44], u: -1.6 },
  ],
  ollies: [
    { s: 24.0, crouch: 0.12 }, // pop off the first kicker's lip and come down on the rail
    { s: 47.0, crouch: 0.3 }, // a high ollie over the funbox
  ],
  tricks: [
    { s: 47.5, ev: 'shove' }, // over the funbox
    { s: 78, ev: 'kick' }, // kicker
    { s: 106.5, ev: 'heel' }, // last meadow kicker, into autumn
    { s: 121.5, spin: 'spinR', hold: 0.05 }, // first autumn kicker: a 180
    { s: 166.5, ev: 'tre' }, // big autumn kicker
    { s: 212, ev: 'kick' }, // last autumn kicker
    { s: 'big', ev: 'tre', delay: 0.35, big: true }, // off the big jump, with its backflip
  ],
};

// Runs in the page: stops the page's loop and wall-clock timers, and sets up the ride.
function install(ride, cfg) {
  const o = window.__ollie;
  const g = o.game;
  const T = o.track;
  const STEP = 1 / 120;
  const realRender = o.renderer.render.bind(o.renderer);
  o.renderer.render = () => {};

  // the screen's clock (ms): CSS animations and timers run on it
  let clock = 0;
  const timers = new Map();
  let nextId = 1;
  window.setTimeout = (fn, ms = 0, ...args) => { const id = nextId++; timers.set(id, { due: clock + ms, fn, args }); return id; };
  window.clearTimeout = (id) => { timers.delete(id); };
  const started = new WeakMap();
  function tick(ms) {
    clock += ms;
    for (const [id, t] of [...timers]) {
      if (t.due > clock) continue;
      timers.delete(id);
      if (typeof t.fn === 'function') t.fn(...t.args);
    }
    for (const a of document.getAnimations()) {
      if (!started.has(a)) { started.set(a, clock); a.pause(); }
      a.currentTime = clock - started.get(a);
    }
  }
  // finish the help card's fade at once (so it is fully there on the first frame)
  function finishHelp() {
    tick(0);
    for (const a of document.getAnimations()) {
      const el = a.effect && a.effect.target;
      if (el && (el.id === 'help' || el.id === 'helppill')) started.set(a, clock - 1e6);
    }
    tick(0);
  }

  // the same fx particles every loop
  let seed = 1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const style = document.createElement('style');
  style.textContent = '#score { display: none !important; } #beams { transition: none !important; }';
  document.head.appendChild(style);

  // what happened, for the checks
  const log = { pops: [], grinds: [], bails: 0, laps: [], bigLandings: 0, keys: [] };
  const popup = g.hud.popup.bind(g.hud);
  g.hud.popup = (title, sub = '', kind = '') => {
    log.pops.push({ title, sub, kind, s: +g.s.toFixed(1), step: n });
    if (kind === 'big') log.bigLandings++;
    return popup(title, sub, kind);
  };

  const wrap = (x) => ((x % o.L) + o.L) % o.L;
  const crossed = (at, a, b) => {
    const ds = wrap(b - a);
    if (ds > o.L / 2) return false; // rolling backwards
    const d = wrap(at - a);
    return d > 0 && d <= ds;
  };
  const laneAt = (s) => {
    for (const l of ride.lanes) {
      if (l.tube) { if (s >= T.tube.s0 + l.tube[0] && s < T.tube.s0 + l.tube[1]) return l.u; }
      else if (s >= l.s0 && s < l.s1) return l.u;
    }
    return 0;
  };

  let n = 0; // physics steps so far
  let prevS = g.s;
  let crouch = 0;
  let release = false;
  let armed = [];
  let spinLeft = 0;
  let spinKey = null;
  let wasBig = false;
  let bigAt = -1;
  let wasGrind = false;
  let wasBail = false;
  let lap = T.lapOf(g.s);
  const seams = []; // step numbers of each loop point

  function inputs() {
    const s = g.s;
    const held = { up: true };
    const evs = [];
    // steer towards the lane: in the pipe the lane is the wall position, TUBE_R sin(theta)
    const u = g.inTube ? 3 * Math.sin(g.theta) : g.u;
    const want = laneAt(s);
    if (!g.grind) {
      if (u < want - 0.12) held.right = true;
      else if (u > want + 0.12) held.left = true;
    }
    for (const ol of ride.ollies) if (crossed(ol.s, prevS, s)) crouch = Math.round(ol.crouch / STEP);
    if (crouch > 0) {
      held.space = true;
      if (--crouch === 0) release = true;
    } else if (release) {
      evs.push('spaceUp');
      release = false;
    }
    for (const tr of ride.tricks) {
      if (tr.s !== 'big' && crossed(tr.s, prevS, s)) armed.push({ tr, t: 0, up: false });
    }
    armed = armed.filter((a) => {
      if (!a.up) { if (g.onGround) return true; a.up = true; }
      a.t += STEP;
      if (a.t < (a.tr.delay ?? 0.05)) return true;
      if (a.tr.ev) evs.push(a.tr.ev);
      if (a.tr.spin) { spinKey = a.tr.spin; spinLeft = Math.max(1, Math.round(a.tr.hold / STEP)); }
      return false;
    });
    if (spinLeft > 0) { held[spinKey] = true; spinLeft--; }
    return { held, evs };
  }

  function step() {
    const { held, evs } = inputs();
    if (evs.length) log.keys.push({ evs: evs.join(','), s: +g.s.toFixed(1), step: n, air: !g.onGround });
    prevS = g.s;
    o.sim(0.5 * STEP, held, evs); // exactly one physics step
    n++;
    const big = !!(g.air && g.air.big);
    if (big && !wasBig) {
      bigAt = n;
      for (const tr of ride.tricks) if (tr.s === 'big') armed.push({ tr, t: 0, up: false });
    }
    wasBig = big;
    if (bigAt >= 0 && n - bigAt === Math.round(cfg.seamAfter / STEP)) seams.push(n);
    if (g.grind && !wasGrind) log.grinds.push({ s: +g.s.toFixed(1), step: n, t: 0 });
    if (g.grind) log.grinds[log.grinds.length - 1].t = +g.grindT.toFixed(2);
    wasGrind = !!g.grind;
    if (g.bailT > 0 && !wasBail) log.bails++;
    wasBail = g.bailT > 0;
    const lp = T.lapOf(g.s);
    if (lp !== lap) { log.laps.push(lp); lap = lp; }
  }

  // the state that must be the same at both ends of the loop
  function state() {
    const c = o.camera.position, q = o.planet.group.quaternion;
    return {
      s: g.s, u: g.u, v: g.v, h: g.h, vy: g.vy, theta: g.theta, spin: g.spin, flip: g.flip, stance: g.stance,
      cam: [c.x, c.y, c.z], planet: [q.x, q.y, q.z, q.w],
    };
  }

  window.__rec = {
    log, seams,
    // ride on until loop point number k, keeping the screen clock in step
    runToSeam(k) {
      const sLog = [];
      const from = n;
      while (seams.length < k && n - from < 120 * 200) {
        step();
        sLog.push(g.s);
        if (n % 4 === 0) tick(1000 / 30);
      }
      return { steps: n - from, sLog, state: state(), n };
    },
    // the ride is at a loop point: put the controls card up, fully faded in
    startLoop() {
      seed = 1;
      g.hud.toggleHelp(); // pill -> card, as H does
      finishHelp();
    },
    hideHelp() { g.hud.toggleHelp(); },
    // physics steps only (no frame); atSeam: the last of them was a loop point
    steps(k) {
      for (let i = 0; i < k; i++) step();
      return { atSeam: seams[seams.length - 1] === n, state: state() };
    },
    // n physics steps, then one frame on the screen clock
    frame(steps) {
      for (let i = 0; i < steps; i++) step();
      tick(1000 / 30);
      realRender(o.scene, o.camera);
      return { n, s: g.s, u: g.u, v: g.v };
    },
    state,
    info: () => ({ score: g.score, rescues: g.rescues }),
  };
  // the card starts as the small pill, so the loop's own start can bring it up
  g.hud.setHelpMode('pill');
  finishHelp();
  o.gotoS(0.5);
}

// Steps per frame for one loop of `total` steps, from the s of every step in a loop.
// 1x everywhere except the stretch of pipe in FAST, which eases up to FAST.peak and back.
function schedule(sLog, tube) {
  const total = sLog.length;
  const a = sLog.findIndex((s) => s >= tube.s0 + FAST.from && s < tube.s1);
  const b = sLog.findIndex((s) => s >= tube.s1 - FAST.to && s < tube.s1);
  const A = Math.floor(a / STEPS_PER_FRAME) * STEPS_PER_FRAME;
  let tail = Math.ceil((total - b) / STEPS_PER_FRAME);
  const B = total - tail * STEPS_PER_FRAME;
  const Q = B - A;
  const ease = (x) => { const r = 0.3; const k = Math.min(1, x / r, (1 - x) / r); return k * k * (3 - 2 * k); };
  const M = 400;
  let mean = 0;
  for (let i = 0; i < M; i++) mean += ease((i + 0.5) / M) / M;
  let F = Math.round(Q / (STEPS_PER_FRAME * (1 + (FAST.peak - 1) * mean)));
  const head = A / STEPS_PER_FRAME;
  while ((head + F + tail) % 6) F++; // so taking every 2nd or 3rd frame (15 or 10 fps) still loops evenly
  const want = [];
  for (let j = 0; j < F; j++) want.push(1 + (FAST.peak - 1) * ease((j + 0.5) / F));
  const sum = want.reduce((x, y) => x + y, 0);
  const steps = [];
  let acc = 0, done = 0;
  for (let j = 0; j < F; j++) {
    acc += (want[j] / sum) * Q;
    const k = Math.round(acc) - done;
    steps.push(k);
    done += k;
  }
  return {
    perFrame: [...Array(head).fill(STEPS_PER_FRAME), ...steps, ...Array(tail).fill(STEPS_PER_FRAME)],
    fast: { firstFrame: head, frames: F, steps: Q, sFrom: sLog[A], sTo: sLog[B], peak: Math.max(...steps) / STEPS_PER_FRAME },
  };
}

function diffState(x, y) {
  const out = {};
  for (const k of Object.keys(x)) {
    const a = [].concat(x[k]), b = [].concat(y[k]);
    out[k] = Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  }
  return out;
}

const { base, rest } = parseArgs();
const [outArg] = rest;
const dry = !!process.env.DRY;
if (!outArg && !dry) {
  console.error('usage: node tools/record.mjs <outDir> [baseUrl]   (FFMPEG=path to encode, DRY=1 to only check)');
  process.exit(2);
}
const out = outArg ? path.resolve(outArg) : null;
const repo = path.resolve(fileURLToPath(new URL('..', import.meta.url)));
if (out && (out + path.sep).toLowerCase().startsWith(repo.toLowerCase() + path.sep)) {
  console.error(`${out} is inside the repo; put the frames somewhere else`);
  process.exit(2);
}

const encodeOnly = !!process.env.ENCODE_ONLY;
const game = encodeOnly ? null : await openGame({ base, width: 1280, height: 720 });
const page = game && game.page;
let failed = false;
if (game) try {
  // stop the page's own loop first, and let its last queued frame go by
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await new Promise((r) => setTimeout(r, 300));
  await page.evaluate(install, RIDE, { seamAfter: SEAM_AFTER });

  // warm-up: ride to the first loop point and one loop on to settle, then two loops that must match
  await page.evaluate(() => window.__rec.runToSeam(1));
  await page.evaluate(() => window.__rec.runToSeam(2));
  const l3 = await page.evaluate(() => window.__rec.runToSeam(3));
  const l4 = await page.evaluate(() => window.__rec.runToSeam(4));
  const log = await page.evaluate(() => window.__rec.log);
  const info = await page.evaluate(() => window.__rec.info());
  const tube = await page.evaluate(() => ({ s0: window.__ollie.tube.s0, s1: window.__ollie.tube.s1 }));
  const sched = schedule(l4.sLog, tube);
  const frames = sched.perFrame.length;
  const lastLoop = log.pops.filter((p) => p.step > l3.n);
  const checks = {
    'steps per loop the same': l3.steps === l4.steps,
    'loop point state the same': Math.max(...Object.values(diffState(l3.state, l4.state))) < 1e-4, // metres, radians
    'a grind of 0.8 s or more in each settled loop': log.grinds.filter((x) => x.t >= 0.8).length >= 3 && log.grinds.some((x) => x.step > l3.n && x.t >= 0.8),
    'no bails': log.bails === 0 && !log.pops.some((p) => p.kind === 'bail'),
    'no rescues': info.rescues === 0,
    'laps 0, 1, 2, 0 every loop': log.laps.join('') === `12${'012'.repeat(3)}`,
    'the big jump trick lands every loop': log.bigLandings === 3 && lastLoop.some((p) => p.kind === 'big' && /Tre Flip/.test(p.title)),
    'no page errors': game.log.errors.length === 0,
  };
  console.log('loop', l4.steps, 'steps =', (l4.steps / 120).toFixed(2), 's of game time');
  console.log('video', frames, 'frames =', (frames / FPS).toFixed(2), 's; pipe speed-up', JSON.stringify(sched.fast));
  console.log('loop point drift between loops', JSON.stringify(diffState(l3.state, l4.state)));
  console.log('last loop:', lastLoop.map((p) => `${p.s} ${p.title} ${p.sub}`).join(' | '));
  console.log('grinds', JSON.stringify(log.grinds), 'laps', log.laps.join(''));
  console.log('keys', log.keys.filter((k) => k.step > l3.n).map((k) => `${k.s} ${k.evs}${k.air ? ' (air)' : ''}`).join(' | '));
  for (const [k, ok] of Object.entries(checks)) console.log(ok ? 'ok  ' : 'FAIL', k);
  if (game.log.errors.length) console.log(game.log.errors.join('\n'));
  failed = Object.values(checks).some((ok) => !ok);

  if (!dry && !failed) {
    const fdir = path.join(out, 'frames');
    const odir = path.join(out, 'over');
    for (const d of [fdir, odir]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
    const rows = [];
    const shot = (file) => page.screenshot({ path: file, type: 'png' });
    const helpOff = Math.round(HELP_FOR * FPS);
    await page.evaluate(() => window.__rec.startLoop());
    for (let j = 0; j < frames; j++) {
      if (j === helpOff) await page.evaluate(() => window.__rec.hideHelp());
      const r = await page.evaluate((k) => window.__rec.frame(k), j === 0 ? 0 : sched.perFrame[j - 1]);
      rows.push({ j, steps: j === 0 ? 0 : sched.perFrame[j - 1], ...r });
      await shot(path.join(fdir, `f${String(j).padStart(5, '0')}.png`));
      if (j % 100 === 0) console.log('frame', j, '/', frames);
    }
    // the last frame's steps bring the ride back to the loop point, where the overrun starts:
    // the next loop's first frames, with the card brought up the same way as on frame 0
    const end = await page.evaluate((k) => window.__rec.steps(k), sched.perFrame[frames - 1]);
    const back = end.atSeam && Math.max(...Object.values(diffState(l4.state, end.state))) < 1e-4;
    console.log('back at the loop point:', back, 'drift', JSON.stringify(diffState(l4.state, end.state)));
    if (!back) failed = true;
    await page.evaluate(() => window.__rec.startLoop());
    for (let j = 0; j < OVERRUN; j++) {
      await page.evaluate((k) => window.__rec.frame(k), j === 0 ? 0 : STEPS_PER_FRAME);
      await shot(path.join(odir, `o${String(j).padStart(5, '0')}.png`));
    }
    fs.writeFileSync(path.join(out, 'frames.json'), JSON.stringify({ sched: sched.fast, rows, log: lastLoop }, null, 1));
    console.log('frames in', fdir);
    if (game.log.errors.length) { console.log(game.log.errors.join('\n')); failed = true; }
  }
} finally {
  await game.close();
}
if (failed) process.exit(1);
if (dry || !process.env.FFMPEG) process.exit(0);

// ---- encode: cross-fade the loop point, then the mp4 and the GIF
const ff = (...args) => execFileSync(process.env.FFMPEG, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: 'inherit' });
const fdir = path.join(out, 'frames');
const odir = path.join(out, 'over');
const ldir = path.join(out, 'loop');
fs.rmSync(ldir, { recursive: true, force: true });
fs.mkdirSync(ldir);
const names = fs.readdirSync(fdir).filter((f) => f.endsWith('.png')).sort();
names.forEach((f, j) => {
  const src = path.join(fdir, f);
  const dst = path.join(ldir, f);
  if (j < XFADE) {
    // the end of the loop runs on into its overrun; blend that into the start
    const w = ((j + 1) / (XFADE + 1)).toFixed(4);
    ff('-i', path.join(odir, `o${String(j).padStart(5, '0')}.png`), '-i', src,
      '-filter_complex', `[0][1]blend=all_expr='A*(1-${w})+B*${w}'`, '-frames:v', '1', dst);
  } else {
    fs.copyFileSync(src, dst);
  }
});
const mp4 = path.join(out, 'ride.mp4');
ff('-framerate', String(FPS), '-i', path.join(ldir, 'f%05d.png'), '-c:v', 'libx264', '-preset', 'slow', '-crf', '16',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', mp4);
const gif = path.join(out, 'ride.gif');
ff('-i', mp4, '-filter_complex',
  `fps=${GIF.fps},scale=${GIF.width}:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse=dither=none`,
  '-loop', '0', gif);
if (process.env.GIFSICLE) {
  execFileSync(process.env.GIFSICLE, ['-O3', `--lossy=${GIF.lossy}`, '--batch', gif], { stdio: 'inherit' });
}
const webp = path.join(out, 'ride.webp');
ff('-i', mp4, '-vf', `fps=${WEBP.fps},scale=${WEBP.width}:-1:flags=lanczos`, '-c:v', 'libwebp', '-quality', String(WEBP.quality),
  '-compression_level', '6', '-loop', '0', webp);
for (const f of [mp4, gif, webp]) console.log(f, (fs.statSync(f).size / 1e6).toFixed(2), 'MB');
