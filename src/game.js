// Skater physics and tricks. Everything is measured along the road:
//   s  = distance along the road, v = speed along it,
//   u  = sideways offset from the centre line, h = height above the base radius.
// Inside the pipe, the sideways position becomes an angle theta around the pipe wall.
import * as THREE from 'three';
import {
  R, HALF_W, TUBE_R, wrapS, groundAt, makeGround, railsNear, tube, frameAt, makeFrame,
  surfacePoint, curvatureAt, inTube, laps, L,
} from './track.js';
import { clamp, smoothstep, lerp } from './rng.js';

const G = 20;
const TAU = Math.PI * 2;
export const TRICKS = {
  kick: { name: 'Kickflip', dur: 0.42, pts: 100 },
  heel: { name: 'Heelflip', dur: 0.42, pts: 100 },
  shove: { name: '360 Shove-it', dur: 0.48, pts: 120 },
  tre: { name: 'Tre Flip', dur: 0.52, pts: 250 },
};
const BACKFLIP = { name: 'Backflip', pts: 450 };
const BIG_BACKFLIP = { name: 'Backflip', pts: 750 }; // the big jump's automatic one
// Landing rules. The first trick of an air is the safe one: touch down with it at least FLIP_OK
// done (a backflip BACK_OK) and it finishes on its own and counts; a spin within SPIN_OK radians
// of a half turn snaps to it. Every trick after that in the same air must really finish:
// EXTRA_OK done (a spin within SPIN_EXTRA of a half turn), or you bail. Extras pay half.
export const FLIP_OK = 0.5;
export const BACK_OK = 0.7;
export const SPIN_OK = 1.35;
export const EXTRA_OK = 0.85;
export const SPIN_EXTRA = 0.47;
// A flip plays up to this much faster when the air is short, and a key is ignored (not a fall)
// when even then it couldn't get to FLIP_OK / BACK_OK before touchdown.
const FLIP_FAST = 0.6;
const BACK_MIN = 0.5;
const SPIN_RATE = 7.2;
const ZERO = { h: 0, dh: 0, feature: null };

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _right = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _qy = new THREE.Quaternion();
const _qx = new THREE.Quaternion();
const _qz = new THREE.Quaternion();
const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);

export const START_S = laps[0].start + laps[0].len * 0.1;

// A body spin of `halves` half turns, scored like a trick.
function spinTrick(halves) {
  const n = Math.abs(halves);
  return { name: `${n * 180}`, pts: n * 150 + (n >= 2 ? n * 50 : 0) };
}

// What an air pays. Tricks: their points (an extra trick in the same air pays half, see `paid`),
// plus a little for the air time. No tricks: an air of 0.45 s or more pays for its air time
// alone, so rolling off a kicker counts.
function airPay(list, t) {
  if (list.length) return list.reduce((sum, x) => sum + x.pts, 0) + Math.round(t * 40);
  return t >= 0.45 ? Math.round(t * 80) : 0;
}

// A trick as it is paid: half points if it was an extra trick in its air.
function paid(trick, extra) {
  return extra ? { name: trick.name, pts: Math.round(trick.pts / 2) } : trick;
}

// Take d off the size of v, stopping at 0 (friction and brakes work both ways).
function slowDown(v, d) {
  return v > 0 ? Math.max(0, v - d) : Math.min(0, v + d);
}

export class Game {
  constructor(hud, fx) {
    this.hud = hud;
    this.fx = fx;
    this.g = makeGround();
    this.g2 = makeGround();
    this.g3 = makeGround();
    this.f = makeFrame();
    this.pos = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.fwd = new THREE.Vector3(0, 0, -1);
    this.score = 0;
    this.best = 0;
    this.rescues = 0; // times the idle guard had to push a stuck skater (should stay 0)
    this.reset(START_S);
  }

  // A fresh run from s: the score goes back to 0 (best keeps the best run so far) and
  // anything half done, a trick, a grind, a fall or air time, is dropped.
  reset(s) {
    this.score = 0;
    this.s = wrapS(s);
    this.v = 5;
    this.u = 0;
    this.vu = 0;
    this.inTube = inTube(this.s);
    this.h = this.inTube ? 0 : groundAt(this.s, this.g).h;
    this.vy = 0;
    this.grounded = true;
    this.theta = 0;
    this.omega = 0;
    this.charge = 0;
    this.pushPhase = 0;
    this.turn = 0;
    this.air = null;
    this.grind = null;
    this.grindT = 0;
    this.offRail = 0;
    this.bailT = 0;
    this.bailV = 0;
    this.takeoffV = 0;
    this.footV = this.v;
    this.spin = 0;
    this.spinVel = 0;
    this.fakie = false;
    this.fakieT = 0;
    this.stance = 0; // the body's turn for riding fakie (0 or a half turn), eased so it pivots
    this.stanceVel = 0;
    this.flip = 0;
    this.flipping = null;
    this.trick = null;
    this.pitch = 0;
    this.popT = 1;
    this.tilt = 0;
    this.hang = 1;
    this.landT = 0;
    this.lean = 0;
    this.lastFeature = null;
    this.time = 0;
    this.sparkT = 0;
    this.airHeight = 0;
    this.idleT = 0;
    this.idleS = this.s;
    this.queued = null; // a flip key pressed while crouching, done as soon as you leave the ground
    this.next = null; // a flip key pressed while another flip turns, done after it
    this.spinDir = 0;
    this.spinFrom = 0;
    this.spinGoal = null;
    this.spinStarted = false;
    this.spinExtra = false;
    this.refusedT = -9;
    this.refusedName = '';
    this.pushTapT = -9;
    this.bailReason = '';
    this.tail = null; // the last bit of a flip finished at touchdown, played out on the ground
    this.spinOff = 0;
    this.flipOff = 0;
  }

  get onGround() {
    return this.grounded || !!this.grind;
  }

  addScore(pts) {
    this.score += pts;
    this.best = Math.max(this.best, this.score);
  }

  step(dt, inp) {
    this.time += dt;
    const tubeNow = inTube(this.s);
    if (tubeNow && !this.inTube) this.enterTube();
    else if (!tubeNow && this.inTube) this.exitTube();
    if (this.bailT > 0) return this.stepBail(dt);

    const events = inp.events || [];
    if (inp.space && this.onGround) this.charge = Math.min(1, this.charge + dt / 0.45);
    if (events.includes('spaceUp')) {
      if (this.onGround && this.charge >= 0) this.ollie();
      this.charge = 0;
    } else if (!inp.space) {
      // Space isn't down but its key-up never came (the window lost focus, say): drop the crouch,
      // or a crouch would block the automatic push for good
      this.charge = 0;
    }
    this.idleWatch(dt, inp, events);

    // ---- speed along the road. v < 0 means rolling backwards: too slow to get up a ramp,
    // you stop on the slope and roll back down it. Nearly stopped counts as stopped, so the
    // automatic push always starts again (a hair below 0 at the foot of a ramp used to block it).
    const gr = this.inTube ? ZERO : groundAt(this.s, this.g);
    const autoPush = this.v > -0.4 && this.v < (this.inTube ? 8 : 4.2);
    const wantPush = !inp.down && this.charge === 0 && (inp.up || autoPush);
    if (this.grounded && !this.grind) {
      if (this.pushPhase === 0 && wantPush && this.v < 12.8) this.pushPhase = 1e-4;
      if (inp.down) this.v = slowDown(this.v, 7 * dt);
      // rolled back off the slope with no keys held: drag a foot to stop, then push off again
      else if (this.v < 0 && !inp.up && gr.dh <= 0.02) this.v = slowDown(this.v, 3 * dt);
      this.v = slowDown(this.v, (0.15 + 0.009 * this.v * this.v) * dt);
      if (!this.inTube) {
        let pull = (G * 0.7 * gr.dh) / Math.sqrt(1 + gr.dh * gr.dh);
        // pushing at a crawl still gets you up any ramp, so you can never get stuck at its foot
        if (pull > 0 && this.pushPhase > 0) pull = Math.min(pull, lerp(1.2, pull, smoothstep(1.5, 3.5, this.v)));
        this.v -= pull * dt;
      }
    } else if (this.grind) {
      this.v = slowDown(this.v, 0.4 * dt);
    } else {
      this.v = slowDown(this.v, 0.003 * this.v * this.v * dt);
    }
    if (this.pushPhase > 0) {
      this.pushPhase += dt / 0.62;
      if (this.pushPhase >= 0.25 && this.pushPhase <= 0.6) this.v += 6.2 * Math.max(0, 1 - this.v / 13.5) * dt;
      if (this.pushPhase >= 1 || !this.grounded || this.grind) this.pushPhase = 0;
    }
    this.turn += ((this.pushPhase > 0 ? 1 : 0) - this.turn) * (1 - Math.exp(-dt * 7));
    if (this.inTube && this.grounded) this.v += Math.max(0, 8.5 - this.v) * 1.2 * dt;
    this.v = clamp(this.v, -8, 17);
    const sPrev = this.s;
    this.s = wrapS(this.s + this.v * dt);

    // ---- sideways
    const steer = (inp.right ? 1 : 0) - (inp.left ? 1 : 0);
    if (this.inTube) this.tubeLateral(dt, steer);
    else this.flatLateral(dt, steer);

    // ---- up and down
    this.vertical(dt, steer, sPrev);
    this.airUpdate(dt, inp, events);
    // landed backwards (fakie, after a 180): pivot back round on the ground after a moment, so
    // you never ride along facing the wrong way for long (the 180 still scores)
    if (this.fakie && this.grounded && !this.grind) {
      this.fakieT += dt;
      if (this.fakieT > 0.45) this.fakie = false;
    } else {
      this.fakieT = 0;
    }

    this.landT = Math.max(0, this.landT - dt * 4);
    this.popT = Math.min(1, this.popT + dt / 0.32);
    this.pitch = this.popT < 1 ? 0.45 * Math.sin(Math.PI * this.popT) : 0;
    const groundNow = this.inTube ? 0 : groundAt(this.s, this.g2).h;
    this.airHeight = Math.max(0, this.h - groundNow);
  }

  // Last-ditch guard for idle play: with no keys held, if the skater has got no further for 8 s
  // (and isn't lying on the ground after a fall), give them a push. Nothing should ever need it;
  // `rescues` counts how often it did, so the checks can make sure it stays 0.
  idleWatch(dt, inp, events) {
    const idle = !events.length && !inp.up && !inp.down && !inp.left && !inp.right && !inp.space && !inp.spinL && !inp.spinR;
    if (!idle || this.bailT > 0 || !this.onGround) {
      this.idleT = 0;
      this.idleS = this.s;
      return;
    }
    this.idleT += dt;
    let d = this.s - this.idleS;
    if (d > L / 2) d -= L;
    if (d < -L / 2) d += L;
    if (d > 0.5) {
      // a new furthest point: rolling back down a ramp and pushing up it again is fine
      this.idleT = 0;
      this.idleS = this.s;
    } else if (this.idleT > 8) {
      this.rescues++;
      if (this.grind) this.endGrind(true, this.grind.u < 0 ? 3 : -3);
      this.v = Math.max(this.v, 3);
      this.idleT = 0;
      this.idleS = this.s;
    }
  }

  flatLateral(dt, steer) {
    if (this.grind) {
      this.u += (this.grind.u - this.u) * Math.min(1, dt * 25);
      this.vu = 0;
      this.lean *= 0.9;
      return;
    }
    const ctrl = this.grounded ? 1 : 0.25;
    this.vu += (steer * 4.2 - this.vu) * (1 - Math.exp(-6 * dt * ctrl));
    this.u += this.vu * dt;
    let lo = -(HALF_W - 0.32);
    let hi = HALF_W - 0.32;
    for (const r of railsNear(this.s)) {
      if (this.s < r.s0 - 0.3 || this.s > r.s1 + 0.3) continue;
      const top = groundAt(this.s, this.g2).h + r.h;
      if (this.h < top + 0.05) {
        if (r.u < 0) lo = Math.max(lo, r.u + 0.33);
        else hi = Math.min(hi, r.u - 0.33);
      }
    }
    if (this.u < lo) { this.u = lo; if (this.vu < 0) this.vu = 0; }
    if (this.u > hi) { this.u = hi; if (this.vu > 0) this.vu = 0; }
    const target = this.grounded ? clamp(this.vu * 0.07 + steer * 0.1, -0.32, 0.32) : 0;
    this.lean += (target - this.lean) * (1 - Math.exp(-dt * 8));
  }

  // Pipe: a pendulum. Gravity pulls you to the bottom, the bends throw you up the outer wall,
  // and steering lets you carve up either side.
  tubeLateral(dt, steer) {
    const k = curvatureAt(this.s);
    const aLat = -k * this.v * this.v;
    const geff = Math.max(3, G - (this.v * this.v) / R);
    let acc = (-geff * Math.sin(this.theta) + aLat * Math.cos(this.theta)) / TUBE_R + steer * 6 - 1.0 * this.omega;
    const dEnd = tube.s1 - this.s;
    if (dEnd < 16) acc += (-6 * this.theta - 3.5 * this.omega) * smoothstep(16, 5, dEnd);
    this.omega += acc * dt;
    this.theta += this.omega * dt;
    const lim = 2.2;
    if (Math.abs(this.theta) > lim) {
      this.theta = Math.sign(this.theta) * lim;
      this.omega *= -0.3;
    }
    this.lean += (clamp(this.omega * 0.12 + steer * 0.08, -0.3, 0.3) - this.lean) * (1 - Math.exp(-dt * 8));
  }

  enterTube() {
    this.inTube = true;
    this.theta = Math.asin(clamp(this.u / TUBE_R, -0.9, 0.9));
    this.omega = this.vu / TUBE_R;
    if (this.grind) { this.grind = null; }
    this.h = this.grounded ? 0 : Math.max(0, this.airHeight);
  }

  exitTube() {
    this.inTube = false;
    this.u = clamp(TUBE_R * Math.sin(this.theta), -(HALF_W - 0.35), HALF_W - 0.35);
    this.vu = this.omega * TUBE_R * Math.cos(this.theta);
    this.theta = 0;
    this.omega = 0;
    if (this.grounded) this.h = groundAt(this.s, this.g).h;
  }

  vertical(dt, steer, sPrev) {
    const gr = this.inTube ? ZERO : groundAt(this.s, this.g);
    if (this.grind) return this.grindUpdate(dt, steer, gr);
    if (this.grounded && this.v < 0 && gr.h > this.h + 0.3) {
      // rolling backwards into the tall end of a ramp: bump into it and stop
      this.s = sPrev;
      this.v = 0;
      this.vy = 0;
      return;
    }
    if (this.grounded) {
      const pred = this.h + this.vy * dt - 0.5 * G * dt * dt;
      const groundVy = gr.dh * this.v;
      const dropped = gr.h < pred - 0.02;
      const fallsAway = this.vy > 0.3 && groundVy < this.vy - G * dt - 0.05;
      if (!this.inTube && (dropped || fallsAway)) {
        this.h = Math.max(pred, gr.h);
        this.takeoff(this.lastFeature);
      } else {
        this.h = gr.h;
        this.vy = groundVy;
        this.lastFeature = gr.feature;
        if (gr.dh <= 0.01) this.footV = this.v; // speed before any climb, kept up a ramp
      }
    } else {
      const prevH = this.h;
      this.vy -= G * this.hang * dt;
      this.h += this.vy * dt;
      if (!this.inTube && this.vy < 0) this.tryRail(prevH);
      if (!this.grind && this.h <= gr.h) this.land(gr);
    }
  }

  takeoff(feature) {
    this.grounded = false;
    this.pushPhase = 0;
    if (!this.air) this.air = { t: 0, tricks: [], big: false };
    if (feature && feature.big) {
      this.vy = Math.max(this.vy, 11.5);
      this.v = Math.max(this.v, 10.5);
      this.hang = 0.5;
      this.air.big = true;
      if (!this.flipping) this.flipping = { t: -0.15, dur: 1.15, auto: true };
    }
    // off a ramp, the speed you had at its foot (the climb took the rest)
    this.takeoffV = Math.max(this.v, this.footV);
    this.predictLanding();
  }

  ollie() {
    const feature = this.inTube ? null : groundAt(this.s, this.g2).feature;
    if (this.grind) this.endGrind(false);
    const base = this.grounded ? Math.max(0, this.vy) : 0;
    this.vy = base + 5.0 + 2.6 * this.charge;
    this.popT = 0;
    this.charge = 0;
    this.takeoff(feature);
    this.air.ollie = true;
  }

  // When this air will touch down, flying on with no keys (rails left out). Tricks use it to fit
  // the air you have: a trick speeds up a little to finish in time, or doesn't start if it can't.
  predictLanding() {
    const g = G * this.hang;
    const dt = 1 / 60;
    let h = this.h, vy = this.vy, s = this.s, t = 0;
    while (t < 4) {
      vy -= g * dt;
      h += vy * dt;
      s += this.v * dt;
      t += dt;
      const w = wrapS(s);
      if (vy < 0 && h <= (this.inTube || inTube(w) ? 0 : groundAt(w, this.g3).h)) break;
    }
    this.air.land = this.air.t + t;
  }

  // Seconds of air left (from the prediction at take-off).
  airLeft() {
    return this.air && this.air.land !== undefined ? Math.max(0, this.air.land - this.air.t) : 0;
  }

  tryRail(prevH) {
    for (const r of railsNear(this.s)) {
      if (this.s < r.s0 || this.s > r.s1 - 0.5) continue;
      const top = groundAt(this.s, this.g2).h + r.h;
      if (Math.abs(this.u - r.u) < 0.42 && prevH >= top - 0.03 && this.h <= top + 0.03) {
        if (!this.cleanCheck()) return this.doBail();
        this.bankAir();
        this.grind = r;
        this.grindT = 0;
        this.offRail = 0;
        this.h = top;
        this.vy = 0;
        this.vu = 0;
        this.hud.popup('50-50', 'grinding…', 'grind');
        return;
      }
    }
  }

  grindUpdate(dt, steer, gr) {
    const r = this.grind;
    this.grindT += dt;
    this.h = gr.h + r.h;
    this.vy = 0;
    const away = r.u < 0 ? steer > 0 : steer < 0;
    this.offRail = away ? this.offRail + dt : 0;
    this.sparkT += dt;
    if (this.sparkT > 0.03) {
      this.sparkT = 0;
      this.fx.sparks(this.pos, this.up, _a.copy(this.fwd).negate(), 2);
    }
    // too slow to keep sliding: hop off to the road side, where the automatic push takes over
    // (standing still on a rail used to stop idle play for good)
    if (Math.abs(this.v) < 1.2) this.endGrind(true, r.u < 0 ? 3 : -3);
    else if (this.s > r.s1 || this.s < r.s0 || this.offRail > 0.12) this.endGrind(true, away ? steer * 3 : 0);
  }

  endGrind(pop, side = 0) {
    const pts = Math.round(50 + this.grindT * 160);
    this.addScore(pts);
    this.hud.popup('50-50', `+${pts}`, 'grind');
    this.grind = null;
    this.grounded = false;
    this.vy = pop ? 2.6 : 0;
    this.vu = side;
    this.air = { t: 0, tricks: [], big: false };
    this.takeoffV = this.v;
    this.predictLanding();
  }

  land(gr) {
    const impact = Math.max(0, gr.dh * this.v - this.vy); // how fast you hit the ground
    this.h = gr.h;
    this.vy = gr.dh * this.v;
    this.grounded = true;
    this.hang = 1;
    if (!this.cleanCheck()) return this.doBail();
    // a clean landing turns part of the drop into forward speed, back up to the take-off speed
    if (this.v > 0 && this.takeoffV > this.v) this.v = Math.min(this.takeoffV, this.v + 0.25 * impact);
    const big = this.air && this.air.big;
    this.bankAir();
    this.landT = 1;
    this.fx.puff(this.pos, this.up, big ? 16 : 7);
  }

  // Would touching down right now be clean? If not, bailReason says why (for the bail pop-up).
  cleanCheck() {
    this.bailReason = '';
    if (this.trick && this.trick.t / this.trick.dur < (this.trick.extra ? EXTRA_OK : FLIP_OK)) {
      this.bailReason = `${TRICKS[this.trick.type].name.toLowerCase()} not finished`;
      return false;
    }
    const halves = Math.round(this.spin / Math.PI);
    if (Math.abs(this.spin - halves * Math.PI) > (this.spinExtra ? SPIN_EXTRA : SPIN_OK)) {
      this.bailReason = 'landed mid-spin';
      return false;
    }
    if (this.flipping) {
      const p = this.flipping.t / this.flipping.dur;
      if (p > 0.08 && p < (this.flipping.extra ? EXTRA_OK : BACK_OK)) {
        this.bailReason = 'backflip not finished';
        return false;
      }
    }
    return true;
  }

  // Touchdown after a clean check: anything nearly finished counts as finished, and the last bit
  // of it plays out on the ground (tail, spinOff, flipOff) so nothing jumps.
  bankAir() {
    const a = this.air;
    const list = a ? a.tricks : [];
    if (this.trick) {
      list.push(paid(TRICKS[this.trick.type], this.trick.extra));
      this.tail = { type: this.trick.type, p: clamp(this.trick.t / this.trick.dur, 0, 1), t: 0 };
    }
    this.trick = null;
    this.next = null;
    this.queued = null;
    if (this.flipping && this.flipping.t / this.flipping.dur >= this.backNeed()) {
      list.push(this.flipTrick());
      this.flipOff = this.flip - TAU;
    }
    this.flipping = null;
    this.flip = 0;
    const halves = Math.round(this.spin / Math.PI);
    this.spinOff = this.spin - halves * Math.PI;
    if (halves !== 0) {
      list.push(paid(spinTrick(halves), this.spinExtra));
      if (halves % 2 !== 0) this.fakie = !this.fakie;
      // the spin's half turns move into the stance, so the body doesn't jump on landing
      this.stance += halves * Math.PI;
      const target = this.fakie ? Math.PI : 0;
      this.stance = target + Math.atan2(Math.sin(this.stance - target), Math.cos(this.stance - target));
    }
    this.spin = 0;
    this.spinVel = 0;
    this.spinDir = 0;
    this.spinGoal = null;
    this.spinStarted = false;
    this.spinExtra = false;
    this.air = null;
    if (!a) return;
    const pts = airPay(list, a.t);
    if (!pts) return;
    this.addScore(pts);
    if (list.length) {
      const names = list.map((x) => x.name).join(' + ');
      this.hud.popup(names, `+${pts.toLocaleString()}`, a.big ? 'big' : '');
    } else {
      this.hud.popup(a.big ? 'Big air' : 'Air', `+${pts}`);
    }
  }

  // What landing right now would pay (for the HUD).
  airPoints() {
    if (!this.air || this.onGround) return 0;
    // tricks that would count if you landed now, including ones still finishing
    const list = this.air.tricks.slice();
    if (this.trick && this.trick.t / this.trick.dur >= this.flipNeed()) list.push(paid(TRICKS[this.trick.type], this.trick.extra));
    if (this.flipping && this.flipping.t / this.flipping.dur >= this.backNeed()) list.push(this.flipTrick());
    const halves = Math.round(this.spin / Math.PI);
    if (halves !== 0 && Math.abs(this.spin - halves * Math.PI) <= (this.spinExtra ? SPIN_EXTRA : SPIN_OK)) {
      list.push(paid(spinTrick(halves), this.spinExtra));
    }
    return airPay(list, this.air.t);
  }

  // How far the flip / backflip going now must be at touchdown to count.
  flipNeed() {
    return this.trick && this.trick.extra ? EXTRA_OK : FLIP_OK;
  }

  backNeed() {
    return this.flipping && this.flipping.extra ? EXTRA_OK : BACK_OK;
  }

  // The backflip going now, as it is paid.
  flipTrick() {
    return this.flipping.auto ? BIG_BACKFLIP : paid(BACKFLIP, this.flipping.extra);
  }

  // For the HUD's air strip, once a frame. charge: 0..1 while Space is held on the ground.
  // In the air, one chip per trick this air: p = how far towards landable (1 = done or safe),
  // ok = it would land clean right now (the same rule as cleanCheck), extra = a 2nd or later trick
  // (it must really finish). A spin is never ok while Q/E is held, so it doesn't flash green every
  // half turn. refused / refusedName: a key was ignored in the last 0.8 s for coming too late.
  // waiting: a flip key heard while another flip turns; it starts when that one is done.
  airInfo() {
    const air = !!this.air && !this.onGround && this.bailT <= 0;
    const refused = air && this.time - this.refusedT < 0.8;
    const info = {
      charge: this.onGround && this.bailT <= 0 ? this.charge : 0,
      air,
      canFlip: air,
      chips: [],
      pts: 0,
      refused,
      refusedName: refused ? this.refusedName : '',
      waiting: air && this.next ? TRICKS[this.next].name : '',
      landable: air ? this.cleanCheck() : true,
    };
    if (!air) return info;
    for (const x of this.air.tricks) info.chips.push({ name: x.name, p: 1, ok: true });
    if (this.trick) {
      const p = this.trick.t / this.trick.dur;
      const need = this.flipNeed();
      info.chips.push({ name: TRICKS[this.trick.type].name, p: Math.min(1, p / need), ok: p >= need, extra: !!this.trick.extra });
    }
    if (this.flipping && this.flipping.t > 0) {
      const p = this.flipping.t / this.flipping.dur;
      const need = this.backNeed();
      info.chips.push({ name: BACKFLIP.name, p: Math.min(1, p / need), ok: p >= need, extra: !!this.flipping.extra });
    }
    if (this.spinDir) {
      const a = Math.abs(this.spin);
      // the half turn you are heading for (if a first-trick spin can't make the next one in the
      // air left, it will settle on the nearest instead, so show that)
      let halves = this.spinGoal !== null ? Math.abs(Math.round(this.spinGoal / Math.PI)) : Math.max(1, Math.ceil(a / Math.PI - 0.12));
      if (this.spinGoal === null && !this.spinExtra && halves * Math.PI - a > 12 * Math.max(0, this.airLeft() - 0.03)) {
        halves = Math.round(a / Math.PI);
      }
      const off = Math.abs(this.spin - Math.round(this.spin / Math.PI) * Math.PI);
      const ok = !this.spinHeld && Math.round(a / Math.PI) > 0 && off <= (this.spinExtra ? SPIN_EXTRA : SPIN_OK);
      if (halves > 0) info.chips.push({ name: spinTrick(halves).name, p: ok ? 1 : Math.min(1, a / (halves * Math.PI)), ok, extra: !!this.spinExtra });
    }
    info.pts = this.airPoints();
    return info;
  }

  doBail() {
    this.bailT = 1.4;
    this.grounded = true;
    this.grind = null;
    this.trick = null;
    this.flipping = null;
    this.flip = 0;
    this.spin = 0;
    this.spinVel = 0;
    this.spinDir = 0;
    this.spinGoal = null;
    this.spinStarted = false;
    this.spinExtra = false;
    this.fakie = false; // a fall always gets you up facing forward
    this.next = null;
    this.queued = null;
    this.air = null;
    this.hang = 1;
    this.charge = 0;
    this.pushPhase = 0;
    this.bailV = Math.abs(this.v);
    this.v *= 0.5;
    this.vy = 0;
    this.hud.popup('Bail!', this.bailReason || 'shake it off', 'bail');
    this.fx.puff(this.pos, this.up, 12);
  }

  stepBail(dt) {
    this.bailT -= dt;
    this.v *= Math.exp(-2.4 * dt);
    this.s = wrapS(this.s + this.v * dt);
    if (this.inTube) {
      this.h = 0;
      this.theta *= Math.exp(-3 * dt);
      this.omega = 0;
    } else {
      this.h = groundAt(this.s, this.g).h;
      this.vu *= Math.exp(-4 * dt);
    }
    this.vy = 0;
    this.airHeight = 0;
    if (this.bailT <= 0) {
      // get up and go at about 60% of the speed you fell at
      this.bailT = 0;
      this.v = Math.max(this.v, 3, 0.6 * this.bailV);
      this.fakie = false;
    }
  }

  // A key was ignored for being too late (for the HUD's "too late").
  refuse(name) {
    this.refusedT = this.time;
    this.refusedName = name;
  }

  // A flip key in the air (any air: an ollie, a ramp, off a rail). A flip fits the air you have:
  // it plays up to FLIP_FAST of its time when the air is short. The first trick of an air is safe:
  // too late even for that, the key is ignored. A later trick always starts, and must reach
  // EXTRA_OK by touchdown or you bail (so a second flip wants a high ollie, pressed promptly).
  // While another flip turns, a different flip key waits for it (the same key again is ignored, so
  // a double tap is one flip). In an air you didn't ollie into (rolling off a ramp) you get one flip:
  // tapping W to push over a ramp can never stack flips and make you fall (the big jump is free).
  startFlip(type) {
    if (this.trick) {
      if (!this.next && type !== this.trick.type) this.next = type;
      return;
    }
    const full = TRICKS[type].dur;
    if (this.air.n > 0 && !this.air.ollie && !this.air.big) return;
    const left = this.airLeft();
    const fast = full * FLIP_FAST;
    const dur = clamp(left * 0.95, fast, full);
    if (this.air.n++ > 0) {
      this.trick = { type, t: 0, dur, extra: true };
      return;
    }
    if (left < fast * FLIP_OK) {
      this.air.n--;
      return this.refuse(TRICKS[type].name);
    }
    this.trick = { type, t: 0, dur };
  }

  startBackflip() {
    if (this.flipping) return;
    if (this.air.n > 0 && !this.air.ollie && !this.air.big) return;
    const left = this.airLeft();
    if (this.air.n++ > 0) {
      this.flipping = { t: 0, dur: clamp(left * 0.97, BACK_MIN, 0.75), extra: true };
      return;
    }
    if (left < BACK_MIN * BACK_OK) {
      this.air.n--;
      return this.refuse(BACKFLIP.name);
    }
    this.flipping = { t: 0, dur: clamp(left * 0.97, BACK_MIN, 0.75) };
  }

  airUpdate(dt, inp, events) {
    if (this.onGround) {
      this.spinVel = 0;
      // a flip key pressed while crouching for an ollie is done as soon as you're up
      if (this.charge > 0) {
        for (const ev of events) if (TRICKS[ev] || ev === 'flip') this.queued = ev;
      } else if (events.includes('kick')) {
        this.pushTapT = this.time; // W pressed to push
      }
      return;
    }
    if (!this.air) this.air = { t: 0, tricks: [], big: false };
    this.air.t += dt;
    this.air.n = this.air.n || 0; // tricks started by keys in this air (the first is the safe one)
    if (this.queued) {
      events = [this.queued, ...events];
      this.queued = null;
    }
    for (const ev of events) {
      // tapping W to push over a ramp: in an air you didn't ollie into, a W that is part of a run
      // of push taps (one in the last second) is one more push, not a kickflip
      if (ev === 'kick' && !this.air.ollie && this.time - this.pushTapT < 1) {
        this.pushTapT = this.time;
        continue;
      }
      if (TRICKS[ev]) this.startFlip(ev);
      if (ev === 'flip') this.startBackflip();
    }
    if (this.trick) {
      this.trick.t += dt;
      if (this.trick.t >= this.trick.dur) {
        this.air.tricks.push(paid(TRICKS[this.trick.type], this.trick.extra));
        this.trick = null;
        if (this.next) {
          // the waiting key's turn: only if it can still finish (else it is dropped, "too late")
          const n = this.next;
          this.next = null;
          if (this.airLeft() < TRICKS[n].dur * FLIP_FAST * EXTRA_OK) this.refuse(TRICKS[n].name);
          else this.startFlip(n);
        }
      }
    }
    if (this.flipping) {
      this.flipping.t += dt;
      const p = clamp(this.flipping.t / this.flipping.dur, 0, 1);
      this.flip = TAU * p * p * (3 - 2 * p);
      if (this.flipping.t >= this.flipping.dur) {
        this.air.tricks.push(this.flipTrick());
        this.flipping = null;
        this.flip = 0;
      }
    }
    this.spinHeld = !!(inp.spinR || inp.spinL);
    this.spinUpdate(dt, (inp.spinR ? 1 : 0) - (inp.spinL ? 1 : 0));
  }

  // Q/E: hold to keep turning; let go and you carry on to the next half turn and stop there,
  // so a tap is a clean 180. Short of air, the last bit turns faster to make it in time.
  spinUpdate(dt, dir) {
    const HALF = Math.PI;
    if (dir) {
      // a new press: from the half turn you are heading for, so each tap adds one more
      if (dir === this.spinDir && this.spinGoal !== null) this.spinFrom = Math.round(this.spinGoal / HALF);
      else if (dir !== this.spinDir) this.spinFrom = Math.round(this.spin / HALF);
      // the spin's first press in this air: is it the air's first trick or an extra one?
      if (!this.spinDir && !this.spinStarted) {
        this.spinStarted = true;
        this.spinExtra = this.air.n++ > 0;
      }
      this.spinDir = dir;
      this.spinGoal = null;
      this.spinVel += (dir * SPIN_RATE - this.spinVel) * Math.min(1, dt * 10);
      this.spin += this.spinVel * dt;
      return;
    }
    if (!this.spinDir) return;
    if (this.spinGoal === null) {
      // the next half turn ahead, or the one just passed if you are barely over it,
      // but always at least one half turn on from where this press started
      const k = (this.spin / HALF) * this.spinDir;
      let goal = k - Math.floor(k) < 0.12 ? Math.floor(k) : Math.ceil(k);
      goal = Math.max(goal, this.spinFrom * this.spinDir + 1);
      // not enough air left to get there even turning fast: settle on the nearest half turn
      // instead (a late tap is a little wiggle, not a fall)
      // (only for a spin that is the air's first trick; an extra spin must make it or you bail)
      const reach = 12 * Math.max(0, this.airLeft() - 0.03);
      if (!this.spinExtra && (goal - k) * HALF > reach) {
        goal = Math.ceil(k) > k && (Math.ceil(k) - k) * HALF <= reach ? Math.ceil(k) : Math.round(k);
        if (goal <= this.spinFrom * this.spinDir) this.refuse('Spin');
      }
      this.spinGoal = goal * this.spinDir * HALF;
    }
    const rem = this.spinGoal - this.spin;
    if (Math.abs(rem) < 1e-3) {
      this.spin = this.spinGoal;
      this.spinVel = 0;
      return;
    }
    const left = Math.max(0.06, this.airLeft() - 0.04);
    const speed = clamp(Math.abs(rem) / left, 5, 12);
    const want = Math.sign(rem) * Math.min(speed, Math.abs(rem) * 12 + 1.5);
    this.spinVel += (want - this.spinVel) * Math.min(1, dt * 16);
    const next = this.spin + this.spinVel * dt;
    if ((this.spinGoal - next) * rem <= 0) {
      this.spin = this.spinGoal;
      this.spinVel = 0;
    } else {
      this.spin = next;
    }
  }

  boardPose() {
    let roll = 0, yaw = 0, lift = 0;
    let type = null, p = 0;
    if (this.trick) {
      type = this.trick.type;
      p = clamp(this.trick.t / this.trick.dur, 0, 1);
    } else if (this.tail) {
      // a flip finished at touchdown: its last bit, quickly
      type = this.tail.type;
      p = lerp(this.tail.p, 1, smoothstep(0, 0.1, this.tail.t));
    }
    if (type) {
      const e = 1 - Math.pow(1 - p, 2.2);
      lift = Math.sin(Math.PI * p);
      if (type === 'kick') roll = TAU * e;
      else if (type === 'heel') roll = -TAU * e;
      else if (type === 'shove') yaw = TAU * e;
      else { roll = TAU * e; yaw = -TAU * e; }
    }
    return { roll, yaw, lift };
  }

  // Put the skater model where the physics says, in planet space.
  placeSkater(sk, dt, lamp) {
    const f = frameAt(this.s, this.f);
    const pos = this.pos, up = this.up, fwd = this.fwd;
    if (this.inTube) {
      const ctr = _a.copy(f.P).multiplyScalar(R + 0.03 + TUBE_R);
      const n = _b.copy(f.P).multiplyScalar(-Math.cos(this.theta)).addScaledVector(f.Rt, Math.sin(this.theta));
      up.copy(n).negate();
      pos.copy(ctr).addScaledVector(n, TUBE_R).addScaledVector(up, this.h);
      fwd.copy(f.T);
    } else {
      surfacePoint(f, this.u, this.h, pos);
      up.copy(pos).normalize();
      const yaw = this.grind ? 0 : Math.atan2(this.vu, Math.max(2, this.v)) * 0.85;
      fwd.copy(f.T).multiplyScalar(Math.cos(yaw)).addScaledVector(f.Rt, Math.sin(yaw));
    }
    fwd.addScaledVector(up, -fwd.dot(up)).normalize();

    // lean the board with the ramp while on it, level out in the air
    const dh = !this.inTube && this.grounded && !this.grind ? groundAt(this.s, this.g2).dh : 0;
    const tiltTarget = this.onGround ? Math.atan(dh) : 0;
    this.tilt += (tiltTarget - this.tilt) * (1 - Math.exp(-dt * (this.onGround ? 18 : 3)));
    const bodyUp = _a.copy(up).multiplyScalar(Math.cos(this.tilt)).addScaledVector(fwd, -Math.sin(this.tilt));
    const bodyFwd = _b.copy(fwd).multiplyScalar(Math.cos(this.tilt)).addScaledVector(up, Math.sin(this.tilt));
    _right.crossVectors(bodyFwd, bodyUp);
    _m.makeBasis(_right, bodyUp, bodyFwd.clone().negate());
    sk.root.position.copy(pos);
    sk.root.quaternion.setFromRotationMatrix(_m);

    let bailRoll = 0, bailT = 0;
    if (this.bailT > 0) {
      bailT = 1.4 - this.bailT;
      bailRoll = 1.45 * smoothstep(0, 0.3, bailT) * (1 - smoothstep(1.0, 1.4, bailT));
    }
    // what a touchdown snapped (a spin to its half turn, a backflip to done) eases out here
    if (this.tail) {
      this.tail.t += dt;
      if (this.tail.t > 0.1 || this.trick) this.tail = null;
    }
    this.spinOff *= Math.exp(-dt * 25);
    // stance: a smooth pivot (a critically damped spring, about half a second) to regular or fakie
    this.stanceVel += (60 * ((this.fakie ? Math.PI : 0) - this.stance) - 15.5 * this.stanceVel) * Math.min(dt, 0.05);
    this.stance += this.stanceVel * Math.min(dt, 0.05);
    this.flipOff *= Math.exp(-dt * 25);
    _qy.setFromAxisAngle(AY, this.spin + this.spinOff + this.stance);
    _qx.setFromAxisAngle(AX, this.flip + this.flipOff);
    _qz.setFromAxisAngle(AZ, -this.lean - bailRoll);
    sk.spinner.quaternion.copy(_qy).multiply(_qx).multiply(_qz);
    // lying down after a bail: drop a little so the body rests on the road, not into it
    sk.spinner.position.set(0, -0.1 * smoothstep(0.1, 0.4, bailT) * (1 - smoothstep(1.0, 1.4, bailT)), 0);

    const b = this.boardPose();
    const airAmt = this.onGround ? 0 : 1;
    sk.pose({
      crouch: Math.min(1, Math.max(0.12, this.charge * 0.9, airAmt * 0.42, this.grind ? 0.38 : 0, this.landT * 0.55, this.bailT > 0 ? 0.7 : 0)),
      turn: this.turn,
      pushPhase: this.pushPhase,
      pitch: this.pitch,
      roll: b.roll,
      yaw: b.yaw,
      lift: b.lift,
      tuck: airAmt,
      arms: Math.min(1, this.grind ? 1 : airAmt ? 0.75 : 0.22 + Math.abs(this.lean) * 1.6),
      air: airAmt,
      land: this.landT,
      time: this.time,
      speed: this.v,
      lamp,
    });
    if (this.bailT > 0) {
      const t = Math.min(bailT, 0.6);
      sk.boardPivot.position.z -= t * 2.2;
      sk.boardPivot.rotation.y += bailT * 5;
    }
  }
}
