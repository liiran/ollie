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
const BACKFLIP = { name: 'Backflip', pts: 750 };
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

// What an air pays. Tricks: their points times how many there were (at most ×3, so one long
// air can't outweigh everything), plus a little for the air time. No tricks: an air of 0.45 s
// or more pays for its air time alone, so rolling off a kicker counts.
function airPay(list, t) {
  if (list.length) {
    const mult = Math.min(3, list.length);
    return { pts: list.reduce((sum, x) => sum + x.pts, 0) * mult + Math.round(t * 40), mult };
  }
  return { pts: t >= 0.45 ? Math.round(t * 80) : 0, mult: 1 };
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
      if (!this.flipping) this.flipping = { t: -0.15, dur: 1.15 };
    }
    // off a ramp, the speed you had at its foot (the climb took the rest)
    this.takeoffV = Math.max(this.v, this.footV);
  }

  ollie() {
    const feature = this.inTube ? null : groundAt(this.s, this.g2).feature;
    if (this.grind) this.endGrind(false);
    const base = this.grounded ? Math.max(0, this.vy) : 0;
    this.vy = base + 5.0 + 2.6 * this.charge;
    this.popT = 0;
    this.charge = 0;
    this.takeoff(feature);
    // flip tricks need an ollie, and a key pressed after it (so a W tap to push never flips)
    this.air.ollie = true;
    this.air.fresh = true;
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

  cleanCheck() {
    if (this.trick && this.trick.t / this.trick.dur < 0.8) return false;
    const halves = Math.round(this.spin / Math.PI);
    if (Math.abs(this.spin - halves * Math.PI) > 0.8) return false;
    if (this.flipping) {
      const p = this.flipping.t / this.flipping.dur;
      if (p > 0.08 && p < 0.88) return false;
    }
    return true;
  }

  bankAir() {
    const a = this.air;
    const list = a ? a.tricks : [];
    if (this.trick) list.push(TRICKS[this.trick.type]);
    this.trick = null;
    if (this.flipping && this.flipping.t / this.flipping.dur >= 0.88) list.push(BACKFLIP);
    this.flipping = null;
    this.flip = 0;
    const halves = Math.round(this.spin / Math.PI);
    if (halves !== 0) {
      list.push(spinTrick(halves));
      if (halves % 2 !== 0) this.fakie = !this.fakie;
    }
    this.spin = 0;
    this.spinVel = 0;
    this.air = null;
    if (!a) return;
    const { pts, mult } = airPay(list, a.t);
    if (!pts) return;
    this.addScore(pts);
    if (list.length) {
      const names = list.map((x) => x.name).join(' + ');
      this.hud.popup(names, `+${pts.toLocaleString()}${mult > 1 ? `  ×${mult}` : ''}`, a.big ? 'big' : '');
    } else {
      this.hud.popup(a.big ? 'Big air' : 'Air', `+${pts}`);
    }
  }

  // What landing right now would pay for the tricks already finished in this air (for the HUD).
  airPoints() {
    if (!this.air || this.onGround) return 0;
    const list = this.air.tricks.slice();
    const halves = Math.round(this.spin / Math.PI);
    if (halves !== 0) list.push(spinTrick(halves));
    return airPay(list, this.air.t).pts;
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
    this.air = null;
    this.hang = 1;
    this.charge = 0;
    this.pushPhase = 0;
    this.bailV = Math.abs(this.v);
    this.v *= 0.5;
    this.vy = 0;
    this.hud.popup('Bail!', 'shake it off', 'bail');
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

  airUpdate(dt, inp, events) {
    if (this.onGround) {
      this.spinVel = 0;
      return;
    }
    if (!this.air) this.air = { t: 0, tricks: [], big: false };
    this.air.t += dt;
    const canFlip = this.air.ollie && !this.air.fresh;
    this.air.fresh = false;
    for (const ev of events) {
      if (TRICKS[ev] && canFlip && !this.trick) this.trick = { type: ev, t: 0, dur: TRICKS[ev].dur };
      if (ev === 'flip' && !this.flipping) this.flipping = { t: 0, dur: 0.75 };
    }
    if (this.trick) {
      this.trick.t += dt;
      if (this.trick.t >= this.trick.dur) {
        this.air.tricks.push(TRICKS[this.trick.type]);
        this.trick = null;
      }
    }
    if (this.flipping) {
      this.flipping.t += dt;
      const p = clamp(this.flipping.t / this.flipping.dur, 0, 1);
      this.flip = TAU * p * p * (3 - 2 * p);
      if (this.flipping.t >= this.flipping.dur) {
        this.air.tricks.push(BACKFLIP);
        this.flipping = null;
        this.flip = 0;
      }
    }
    const spinTarget = ((inp.spinR ? 1 : 0) - (inp.spinL ? 1 : 0)) * 7.2;
    this.spinVel += (spinTarget - this.spinVel) * Math.min(1, dt * 10);
    this.spin += this.spinVel * dt;
  }

  boardPose() {
    let roll = 0, yaw = 0, lift = 0;
    if (this.trick) {
      const p = clamp(this.trick.t / this.trick.dur, 0, 1);
      const e = 1 - Math.pow(1 - p, 2.2);
      lift = Math.sin(Math.PI * p);
      if (this.trick.type === 'kick') roll = TAU * e;
      else if (this.trick.type === 'heel') roll = -TAU * e;
      else if (this.trick.type === 'shove') yaw = TAU * e;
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
    _qy.setFromAxisAngle(AY, this.spin + (this.fakie ? Math.PI : 0));
    _qx.setFromAxisAngle(AX, this.flip);
    _qz.setFromAxisAngle(AZ, -this.lean - bailRoll);
    sk.spinner.quaternion.copy(_qy).multiply(_qx).multiply(_qz);
    sk.spinner.position.set(0, -0.25 * smoothstep(0.1, 0.4, bailT) * (1 - smoothstep(1.0, 1.4, bailT)), 0);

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
      lamp,
    });
    if (this.bailT > 0) {
      const t = Math.min(bailT, 0.6);
      sk.boardPivot.position.z -= t * 2.2;
      sk.boardPivot.rotation.y += bailT * 5;
    }
  }
}
