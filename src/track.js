// The track: one long road that circles the planet N_LAPS times before it joins itself.
//
// Planet-local coordinates: the road runs around the great circle in the YZ plane
// (angle phi), and wiggles sideways towards +X / -X by a latitude psi(phi).
// phi goes from 0 to TAU * N_LAPS, so every lap passes over the same ground again,
// but each lap has its own scenery (see planet.js). The distance along the road is s.

import * as THREE from 'three';

export const R = 18;            // planet radius in metres
export const N_LAPS = 3;
export const HALF_W = 2.6;      // half the road width
export const TUBE_R = 3.0;      // inner radius of the pipe
export const TAU = Math.PI * 2;
export const PSI_BAND = 0.8;    // the scenery band covers latitudes -PSI_BAND..PSI_BAND
export const LAP_NAMES = ['Meadow', 'Autumn', 'The Pipe'];

// Sideways wiggle. Integer multipliers of phi / N_LAPS keep it seamless where the road joins itself.
const WA = [0.15, 0.09, 0.05, 0.02];
const WM = [4, 7, 11, 16];
const WC = [0.6, 2.1, 4.0, 1.3];

export function psiOf(phi) {
  const k = phi / N_LAPS;
  let p = 0;
  for (let i = 0; i < 4; i++) p += WA[i] * Math.sin(WM[i] * k + WC[i]);
  return p;
}

export function dpsiOf(phi) {
  const k = phi / N_LAPS;
  let p = 0;
  for (let i = 0; i < 4; i++) p += (WA[i] * WM[i] / N_LAPS) * Math.cos(WM[i] * k + WC[i]);
  return p;
}

// Unit vector for (phi, psi). phi = 0, psi = 0 is the top of the planet (+Y); phi grows towards -Z.
export function pointAt(phi, psi, out) {
  const cp = Math.cos(psi);
  return out.set(Math.sin(psi), cp * Math.cos(phi), -cp * Math.sin(phi));
}

// Arc-length table so we can go from s (metres) to phi and back.
const STEP = 0.0015;
export const PHI_MAX = TAU * N_LAPS;
const NS = Math.ceil(PHI_MAX / STEP);
const phiTab = new Float64Array(NS + 1);
const sTab = new Float64Array(NS + 1);
{
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  let s = 0;
  for (let i = 0; i <= NS; i++) {
    const phi = Math.min(i * STEP, PHI_MAX);
    pointAt(phi, psiOf(phi), b);
    if (i > 0) s += a.distanceTo(b) * R;
    phiTab[i] = phi;
    sTab[i] = s;
    a.copy(b);
  }
}

export const L = sTab[NS]; // total length of the road

export function wrapS(s) {
  s %= L;
  return s < 0 ? s + L : s;
}

export function phiAtS(s) {
  s = wrapS(s);
  let lo = 0;
  let hi = NS;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (sTab[m] <= s) lo = m; else hi = m;
  }
  const t = (s - sTab[lo]) / (sTab[hi] - sTab[lo] || 1);
  return phiTab[lo] + t * (phiTab[hi] - phiTab[lo]);
}

export function sAtPhi(phi) {
  if (phi <= 0) return 0;
  if (phi >= PHI_MAX) return L;
  let i = Math.floor(phi / STEP);
  if (i >= NS) i = NS - 1;
  const t = (phi - phiTab[i]) / (phiTab[i + 1] - phiTab[i]);
  return sTab[i] + t * (sTab[i + 1] - sTab[i]);
}

export function makeFrame() {
  return { phi: 0, psi: 0, P: new THREE.Vector3(), T: new THREE.Vector3(), Rt: new THREE.Vector3() };
}

// Road frame at distance s: P = up (unit, from the planet centre), T = forward, Rt = right.
export function frameAt(s, f = makeFrame()) {
  const phi = phiAtS(s);
  const psi = psiOf(phi);
  const dpsi = dpsiOf(phi);
  const cp = Math.cos(psi), sp = Math.sin(psi), cf = Math.cos(phi), sf = Math.sin(phi);
  f.phi = phi;
  f.psi = psi;
  f.P.set(sp, cp * cf, -cp * sf);
  f.T.set(cp * dpsi, -sp * dpsi * cf - cp * sf, sp * dpsi * sf - cp * cf).normalize();
  f.Rt.crossVectors(f.T, f.P).normalize();
  return f;
}

// Point u metres to the right of the road centre, h metres above the base radius.
export function surfacePoint(f, u, h, out) {
  const a = u / R;
  return out.copy(f.P).multiplyScalar(Math.cos(a)).addScaledVector(f.Rt, Math.sin(a)).multiplyScalar(R + h);
}

const _ca = makeFrame(), _cb = makeFrame(), _cc = makeFrame();
// How sharply the road turns right (1/m). Negative = turning left.
export function curvatureAt(s) {
  frameAt(s - 0.6, _ca);
  frameAt(s + 0.6, _cb);
  frameAt(s, _cc);
  return (_cb.T.dot(_cc.Rt) - _ca.T.dot(_cc.Rt)) / 1.2;
}

// ---- laps
export const laps = [];
for (let n = 0; n < N_LAPS; n++) {
  const a = sAtPhi(TAU * n);
  const b = sAtPhi(TAU * (n + 1));
  laps.push({ start: a, len: b - a, name: LAP_NAMES[n] });
}
export function lapOf(s) {
  s = wrapS(s);
  for (let n = N_LAPS - 1; n >= 0; n--) if (s >= laps[n].start) return n;
  return 0;
}
const at = (n, frac) => laps[n].start + laps[n].len * frac;

// ---- ramps and bumps (they span the whole road width)
export const features = [];
function kicker(n, frac, len, h, extra = {}) {
  features.push({ type: 'kicker', s0: at(n, frac), len, h, ...extra });
}
function funbox(n, frac, h) {
  features.push({ type: 'funbox', s0: at(n, frac), up: 2.6, top: 3.4, down: 2.6, len: 8.6, h });
}
function rollers(n, frac, count, wl, h) {
  features.push({ type: 'rollers', s0: at(n, frac), len: count * wl, wl, h });
}

// ---- grind rails along one edge of the road
export const rails = [];
function rail(n, f0, f1, side) {
  rails.push({ s0: at(n, f0), s1: at(n, f1), u: side * (HALF_W - 0.5), h: 0.46 });
}

// Lap 0: meadow
kicker(0, 0.2, 2.4, 0.9);
rail(0, 0.27, 0.36, -1);
funbox(0, 0.44, 0.8);
rollers(0, 0.55, 3, 5, 0.35);
kicker(0, 0.68, 2.8, 1.1);
rail(0, 0.76, 0.86, 1);
kicker(0, 0.93, 2.4, 0.9);
// Lap 1: autumn
kicker(1, 0.06, 2.6, 1.0);
rollers(1, 0.14, 3, 5, 0.4);
rail(1, 0.24, 0.36, 1);
kicker(1, 0.45, 3.0, 1.25);
funbox(1, 0.55, 0.9);
rail(1, 0.65, 0.76, -1);
kicker(1, 0.84, 2.6, 1.0);
rollers(1, 0.91, 3, 5, 0.35);
// Lap 2: the pipe, then a big kicker out of it
kicker(2, 0.05, 2.2, 0.7);
export const tube = { s0: at(2, 0.16), s1: at(2, 0.8) };
features.push({ type: 'kicker', s0: tube.s1 + 3.2, len: 3.4, h: 1.5, big: true });
export const bigKicker = features[features.length - 1];

features.sort((a, b) => a.s0 - b.s0);

export function makeGround() {
  return { h: 0, dh: 0, feature: null };
}
const _g = makeGround();

// Height of the road surface above the base radius at s, and its slope dh/ds.
export function groundAt(s, out = _g) {
  s = wrapS(s);
  out.h = 0;
  out.dh = 0;
  out.feature = null;
  for (const f of features) {
    const x = s - f.s0;
    if (x < 0 || x >= f.len) continue;
    out.feature = f;
    if (f.type === 'kicker') {
      const t = x / f.len;
      out.h = f.h * Math.pow(t, 1.7);
      out.dh = (f.h * 1.7 * Math.pow(t, 0.7)) / f.len;
    } else if (f.type === 'funbox') {
      if (x < f.up) {
        out.h = (f.h * x) / f.up;
        out.dh = f.h / f.up;
      } else if (x < f.up + f.top) {
        out.h = f.h;
      } else {
        const t = (x - f.up - f.top) / f.down;
        out.h = f.h * (1 - t);
        out.dh = -f.h / f.down;
      }
    } else if (f.type === 'rollers') {
      const w = TAU / f.wl;
      out.h = (f.h * (1 - Math.cos(w * x))) / 2;
      out.dh = (f.h * w * Math.sin(w * x)) / 2;
    }
    break;
  }
  return out;
}

export function inTube(s) {
  s = wrapS(s);
  return s >= tube.s0 && s < tube.s1;
}

// 0 outside the pipe, rising to 1 once you are `ramp` metres inside it.
export function tubeDepth(s, ramp) {
  s = wrapS(s);
  if (s < tube.s0 || s >= tube.s1) return 0;
  const d = Math.min(s - tube.s0, tube.s1 - s);
  return Math.min(1, d / ramp);
}

export function railsNear(s) {
  s = wrapS(s);
  return rails.filter((r) => s >= r.s0 - 1 && s <= r.s1 + 1);
}
