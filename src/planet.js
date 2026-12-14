// The planet. Its surface is split into K_SLOTS wedges around the road's great circle.
// Each wedge has one prebuilt chunk per lap (terrain, road, rails, props, the pipe), and at
// any moment it shows the chunk of the lap nearest the skater. Chunks change over on the far
// side of the planet, which the camera never sees, so the world feels bigger than the ball.
// The two polar caps (a mountain and a lake) never change.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  R, N_LAPS, HALF_W, TUBE_R, TAU, PSI_BAND, psiOf, pointAt, sAtPhi, phiAtS, frameAt, makeFrame,
  surfacePoint, groundAt, makeGround, features, rails, tube, laps, L,
} from './track.js';
import { mulberry32, makeNoise, smoothstep, clamp, lerp } from './rng.js';
import * as Props from './props.js';
import { concreteTexture, graffitiTexture } from './textures.js';
import { windy, spinner, fountainWater, ripples, windsock, Pigeons, fallingLeaves, uTime } from './ambient.js';

export const K_SLOTS = 24;
const DPHI = TAU / K_SLOTS;
const T_NI = 16, T_NJ = 60; // terrain grid of one wedge: columns along phi, rows across

const C = (hex) => new THREE.Color(hex);
const THEMES = [
  {
    name: 'Meadow',
    grass: [C('#79b94b'), C('#62a541'), C('#9acb5c')],
    dirt: C('#c98d57'),
    hill: 2.3,
    bump: 0.35,
    leaves: ['#4f9a3a', '#5fae45', '#3f8838', '#79bf4c', '#8fc957'],
    props: [['roundTree', 0.03], ['bush', 0.03], ['flower', 0.14], ['rock', 0.008], ['pine', 0.005]],
    ponds: 2,
    tip: C('#b7da7c'), crest: C('#b3d46e'), hollow: C('#4c9255'), moss: '#7f9a5c', lily: true,
  },
  {
    name: 'Autumn',
    grass: [C('#adaa4a'), C('#999a3e'), C('#c4b65a')],
    dirt: C('#b8743f'),
    hill: 2.6,
    bump: 0.4,
    leaves: ['#e0782f', '#d4472c', '#f0b335', '#c9622a', '#e89a3a', '#b8402a'],
    props: [['roundTree', 0.03], ['birch', 0.012], ['bush', 0.02], ['pumpkin', 0.012], ['hayBale', 0.004], ['rock', 0.008], ['leafPile', 0.03]],
    ponds: 1,
    tip: C('#d6c37a'), crest: C('#cdbf6a'), hollow: C('#7f8a45'), moss: null, lily: false,
  },
  {
    name: 'The Pipe',
    grass: [C('#7d9b5d'), C('#6a8a50'), C('#8fa766')],
    dirt: C('#9b8f7c'),
    hill: 3.0,
    bump: 0.5,
    leaves: ['#3c6e3e', '#44784a', '#335f37', '#4f8650'],
    props: [['pine', 0.026], ['rock', 0.03], ['boulder', 0.006], ['bush', 0.015], ['barrel', 0.002]],
    ponds: 0,
    tip: C('#93b97a'), crest: C('#9db574'), hollow: C('#5a7d5a'), moss: '#7f9a5c', lily: false,
  },
];
const CAP_GRASS = C('#6da84b');
const ROCK = C('#8b8e92');
const SAND = C('#e2cf9c');
const SNOW = C('#f3f6f8');
const WET = C('#c9b88a');
// The shared ground at the lap borders: hill sizes between the laps', and a band (radians of phi)
// from w0 (all shared) to w1 (all the lap's own).
const POND_RIM = 1.6; // the sand round a pond, past the water's edge (m)
const SEAM = { hill: 2.6, bump: 0.42, o: 51.7, w0: 0.2, w1: 0.5 };
const GROUT = C('#a39a8a');

// How far from the road (beyond its edge) each prop must stay, in metres.
// How much each kind of prop leans with the slope (0 upright, 1 flat on the ground).
const TILT = { rock: 0.6, boulder: 0.4, pumpkin: 1, hayBale: 0.8, leafPile: 1, bush: 0.3 };
const CLEAR = { roundTree: 2.4, birch: 2.0, pine: 2.4, bush: 1.0, flower: 0.4, rock: 1.0, boulder: 2.4, pumpkin: 0.8, hayBale: 1.4, leafPile: 0.6, barrel: 1.2, reed: 0.5 };

const GRAFFITI = [
  ['OLLIE', ['#ffd23f', '#ff4f8b', '#ff7a1a']],
  ['KICK', ['#7cf0ff', '#2b59ff', '#7a2bff']],
  ['POP!', ['#b6ff5c', '#16a34a', '#0f766e']],
  ['ROLL', ['#ffffff', '#ff3b3b', '#ff9f1c']],
  ['RAD', ['#ff9bf5', '#8b2bff', '#ff2b7a']],
  ['SKATE', ['#fff27a', '#f97316', '#e11d48']],
];

const _p = new THREE.Vector3();
const _q = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const _ref = new THREE.Vector3();
const _c = new THREE.Color();
const _c2 = new THREE.Color();
const _wp = new THREE.Vector3();
const _wd = new THREE.Vector3();
const _wn = new THREE.Vector3();
const _fa = new THREE.Vector3();
const _fb = new THREE.Vector3();

// Matrix that stands a prop at unit vector `dir`, h metres above the base radius, turned by yaw,
// with its y axis along `up` (the radial direction unless the prop leans with the slope).
function placeMatrix(dir, h, yaw, scale, out, up = dir) {
  _ref.set(0, 1, 0);
  if (Math.abs(up.y) > 0.9) _ref.set(1, 0, 0);
  const t = _x.crossVectors(_ref, up).normalize();
  const b = _z.crossVectors(up, t);
  const x = new THREE.Vector3().copy(t).multiplyScalar(Math.cos(yaw)).addScaledVector(b, Math.sin(yaw));
  const z = new THREE.Vector3().crossVectors(x, up);
  out.makeBasis(x, up, z);
  out.scale(new THREE.Vector3(scale, scale, scale));
  out.setPosition(dir.x * (R + h), dir.y * (R + h), dir.z * (R + h));
  return out;
}

// How far the base of a prop reaches out from its centre (m, before scaling): the widest
// vertex in the lowest 30% of its height, which is where it meets the ground.
// How far a prop reaches out from its centre at any height (m, before scaling): its crown.
function spreadOf(geo) {
  const p = geo.attributes.position;
  let r = 0;
  for (let i = 0; i < p.count; i++) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)));
  return r;
}

function footOf(geo) {
  const p = geo.attributes.position;
  let y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const cut = Math.max(0.05, y0 + 0.3 * (y1 - y0));
  let r = 0;
  for (let i = 0; i < p.count; i++) if (p.getY(i) <= cut) r = Math.max(r, Math.hypot(p.getX(i), p.getZ(i)));
  return r;
}

// Matrix with x along the road, y up, z to the right of the road.
function roadMatrix(f, u, h, flip, out) {
  surfacePoint(f, u, h, _q);
  const up = _p.copy(_q).normalize();
  const x = new THREE.Vector3().copy(f.T).addScaledVector(up, -f.T.dot(up)).normalize();
  if (flip) x.negate();
  const z = new THREE.Vector3().crossVectors(x, up);
  out.makeBasis(x, up, z);
  out.setPosition(_q);
  return out;
}

function gridIndices(nI, nJ, flip) {
  const idx = [];
  for (let i = 0; i < nI; i++) {
    for (let j = 0; j < nJ; j++) {
      const a = i * (nJ + 1) + j, b = a + 1, c = a + nJ + 1, d = c + 1;
      if (flip) idx.push(a, c, b, b, c, d);
      else idx.push(a, b, c, b, d, c);
    }
  }
  return idx;
}

const LIP = 0.3; // length of the white stripe at the top of each kicker

function samplesFor(a, b, step) {
  const out = [];
  const n = Math.max(1, Math.ceil((b - a) / step));
  for (let i = 0; i <= n; i++) out.push(a + ((b - a) * i) / n);
  for (const f of features) {
    const bps = [f.s0, f.s0 + f.len - 0.004, f.s0 + f.len];
    // a kicker's white lip stripe needs a sharp edge, so two rows right next to each other
    if (f.type === 'kicker') bps.push(f.s0 + f.len - LIP - 0.004, f.s0 + f.len - LIP);
    for (const bp of bps) if (bp > a && bp < b) out.push(bp);
  }
  out.sort((x, y) => x - y);
  return out.filter((v, i) => i === 0 || v - out[i - 1] > 1e-4);
}

export class Planet {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'planet';
    this.noise = makeNoise(5);
    this.noise2 = makeNoise(9);
    this.frame = makeFrame();
    this.ground = makeGround();

    const roadTex = concreteTexture(7, true);
    const tubeTex = concreteTexture(13, true);
    this.mats = {
      terrain: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true }),
      // plants bend in the wind (each vertex's `sway`, see ambient.js)
      deco: windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true })),
      sails: spinner(0.7),
      blades: spinner(0.9),
      // a touch darker than white, so the road stops being the brightest thing on screen
      road: new THREE.MeshStandardMaterial({ map: roadTex, vertexColors: true, roughness: 0.8, color: '#e3ded5' }),
      metal: new THREE.MeshStandardMaterial({ color: '#cfd5dd', metalness: 0.8, roughness: 0.28 }),
      tubeIn: new THREE.MeshStandardMaterial({ map: tubeTex, vertexColors: true, roughness: 0.92 }),
      tubeOut: new THREE.MeshStandardMaterial({ map: tubeTex, color: '#c9c3b7', roughness: 0.95 }),
      lamp: new THREE.MeshStandardMaterial({ color: '#fff1d6', emissive: '#ffb860', emissiveIntensity: 3 }),
      water: new THREE.MeshStandardMaterial({ color: '#3a9fc6', roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.86 }),
      under: new THREE.MeshStandardMaterial({ color: '#4d7a36', roughness: 1 }),
    };
    this.graffiti = GRAFFITI.map(([w, cols], i) => new THREE.MeshStandardMaterial({
      map: graffitiTexture(w, cols, 50 + i), transparent: true, depthWrite: false, roughness: 0.9,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));

    this.lampS = [];
    for (let s = tube.s0 + 4.5; s < tube.s1 - 2; s += 9) this.lampS.push(s);

    this._hc = new Map();
    this._hi = {};
    this._st = new THREE.Vector3();
    this._sb = new THREE.Vector3();
    this.propLog = []; // every prop's footprint and base, for the ground check (tools: world-ground)
    this.ponds = THEMES.map((th, n) => this.makePonds(n, th.ponds));
    this.spots = this.makeSpots();
    this.buildStatic();

    // probe grid per wedge (patches ni x nj, bare-ground points gi x gj), the occluding sphere's depth
    // below R and the screen margin; a check script can set globalThis.__ollieProbeCfg to try others
    this.probeCfg = { ni: 4, nj: 8, gi: 2, gj: 4, occ: 1.05, margin: 1.1, ...globalThis.__ollieProbeCfg };
    this.chunks = [];
    for (let n = 0; n < N_LAPS; n++) {
      this.chunks[n] = [];
      for (let k = 0; k < K_SLOTS; k++) {
        const c = this.buildChunk(n, k);
        c.visible = false;
        this.group.add(c);
        c.userData.probes = this.probesFor(c, k);
        if (c.userData.extraProbes) c.userData.probes.push(...c.userData.extraProbes);
        this.chunks[n][k] = c;
      }
    }
    this.shown = new Array(K_SLOTS).fill(-1);
    this.stats = { lazy: 0, forced: 0, forcedVisible: 0 };
    this.makeAmbient();
  }

  // Pigeons by the road and the Autumn leaves: they need the skater's place, so they are
  // stepped from updateVisibility, which runs every frame.
  makeAmbient() {
    this.clock = uTime; // the world's animation clock (set by sky.update), handy from the console
    const rnd = mulberry32(4242);
    const f = makeFrame();
    const info = {};
    const groups = [];
    for (const [s, u] of [[45, -4], [100, 4.5], [160, -4]]) {
      const lap = s < laps[1].start ? 0 : 1;
      frameAt(s, f);
      const up = surfacePoint(f, u, 0, new THREE.Vector3()).normalize();
      let phi = Math.atan2(-up.z, up.y);
      phi = ((phi % TAU) + TAU) % TAU;
      const away = up.clone().sub(f.P).addScaledVector(up, -up.clone().sub(f.P).dot(up)).normalize();
      const side = new THREE.Vector3().crossVectors(up, away);
      const pos = [];
      const n = 4 + Math.floor(rnd() * 2);
      for (let i = 0; i < n; i++) {
        const d = this.nearDir(up, 0.25 + rnd() * 0.75, rnd() * TAU);
        pos.push(d.multiplyScalar(R + this.meshHeight(lap, d, f.phi)));
      }
      groups.push({ lap, k: Math.floor(phi / DPHI) % K_SLOTS, s, pos, up, away, side });
    }
    this.pigeons = new Pigeons(this.group, groups, rnd);
    this.leaves = fallingLeaves(rnd);
    this.leaves.visible = false;
    this.group.add(this.leaves);
    this._camLocal = new THREE.Vector3();
    this._qi = new THREE.Quaternion();
    this._lf = makeFrame();
  }

  stepAmbient(s, camera) {
    const t = uTime.value;
    this.pigeons.update(t, s, (g) => this.shown[g.k] === g.lap, (g) => this.wedgeHidden(g.k, camera, -1), L);
    // leaves: only in Autumn, fading in and out over the lap's first and last 10 m, and only
    // while the camera is close enough to see them
    const a = laps[1];
    const fade = smoothstep(a.start, a.start + 10, s) * (1 - smoothstep(a.start + a.len - 10, a.start + a.len, s));
    let size = 0;
    if (fade > 0) {
      const f = frameAt(s, this._lf);
      const box = this.leaves.userData.uniforms;
      box.uBox.value.copy(f.P).multiplyScalar(R + 1.5); // leaves from 0 to 3 m above the road
      box.uUp.value.copy(f.P);
      this._qi.copy(this.group.quaternion).invert();
      const d = this._camLocal.copy(camera.position).applyQuaternion(this._qi).distanceTo(box.uBox.value);
      size = fade * (1 - smoothstep(14, 24, d));
      box.uSize.value = size;
    }
    this.leaves.visible = size > 0.01;
  }

  // Pick which lap's chunk each wedge shows. A wedge less than FAR laps ahead must show the lap
  // you are about to ride; one less than FAR behind keeps the lap you just rode. In between
  // (round the far side) it changes over only once the camera cannot see any of it, and is
  // forced to change once it reaches the near zone ahead.
  updateVisibility(s, camera, force = false) {
    const FAR = 0.28;
    const x = phiAtS(s) / TAU;
    for (let k = 0; k < K_SLOTS; k++) {
      const c = (k + 0.5) / K_SLOTS;
      const f = (((c - x) % 1) + 1) % 1; // how far ahead the wedge is, in laps
      const ahead = ((Math.floor(x + f) % N_LAPS) + N_LAPS) % N_LAPS;
      const behind = (ahead + N_LAPS - 1) % N_LAPS;
      const cur = this.shown[k];
      let want = cur;
      if (force || (cur !== ahead && cur !== behind)) want = f < 0.5 ? ahead : behind;
      else if (f <= FAR) want = ahead;
      else if (f >= 1 - FAR) want = behind;
      else if (cur === behind && this.wedgeHidden(k, camera, ahead)) want = ahead;
      if (want !== cur) {
        if (!force && f <= FAR && cur === behind) {
          this.stats.forced++;
          if (!this.wedgeHidden(k, camera, want)) this.stats.forcedVisible++;
        } else if (!force) this.stats.lazy++;
        if (cur >= 0) this.chunks[cur][k].visible = false;
        this.chunks[want][k].visible = true;
        this.shown[k] = want;
      }
    }
    this.stepAmbient(s, camera);
  }

  // A few points that stand for a chunk's outline: for each patch of the wedge, its highest
  // vertex, plus the bare ground at the patch corners.
  probesFor(chunk, k) {
    const NI = this.probeCfg.ni, NJ = this.probeCfg.nj;
    const best = new Array(NI * NJ).fill(null);
    const bestR = new Float32Array(NI * NJ);
    const v = new THREE.Vector3();
    chunk.updateMatrixWorld(true);
    chunk.traverse((o) => {
      if (!o.isMesh) return;
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
        const r = v.length();
        const psi = Math.asin(clamp(v.x / r, -1, 1));
        let phi = Math.atan2(-v.z, v.y);
        phi = ((phi % TAU) + TAU) % TAU;
        const fi = clamp(Math.floor(((phi / DPHI - k + K_SLOTS * 1.5) % K_SLOTS - K_SLOTS / 2) * NI), 0, NI - 1);
        const fj = clamp(Math.floor(((psi + PSI_BAND) / (2 * PSI_BAND)) * NJ), 0, NJ - 1);
        const c = fi * NJ + fj;
        if (r > bestR[c]) { bestR[c] = r; best[c] = v.clone(); }
      }
    });
    const out = best.filter(Boolean);
    const GI = this.probeCfg.gi, GJ = this.probeCfg.gj;
    for (let i = 0; i <= GI; i++) {
      for (let j = 0; j <= GJ; j++) {
        out.push(pointAt((k + i / GI) * DPHI, -PSI_BAND + (2 * PSI_BAND * j) / GJ, new THREE.Vector3()).multiplyScalar(R));
      }
    }
    return out;
  }

  // True when nothing of the chunks in wedge k is on screen: every probe point is either
  // behind the planet or outside the camera's view.
  wedgeHidden(k, camera, other) {
    const q = this.group.quaternion;
    const cp = camera.position;
    const occ = R - this.probeCfg.occ;
    const mg = this.probeCfg.margin;
    const b = cp.lengthSq() - occ * occ;
    const lists = [this.chunks[this.shown[k]][k].userData.probes];
    if (other >= 0) lists.push(this.chunks[other][k].userData.probes);
    for (const probes of lists) {
      for (const p of probes) {
        _wp.copy(p).applyQuaternion(q);
        _wd.subVectors(_wp, cp);
        const dist = _wd.length();
        _wd.divideScalar(dist);
        const bq = cp.dot(_wd);
        const disc = bq * bq - b;
        // a point inside the occluding ball (down in the pipe's trench) is only judged by the screen
        if (disc > 0 && p.lengthSq() > occ * occ) {
          const t = -bq - Math.sqrt(disc);
          if (t > 0 && t < dist) continue;
        }
        _wn.copy(_wp).project(camera);
        if (_wn.z < 1 && Math.abs(_wn.x) < mg && Math.abs(_wn.y) < mg) return false;
      }
    }
    return true;
  }

  // Landmarks, one place each: the Meadow fountain, the Autumn windmill, the Pipe lap's wind
  // turbine and the windsock by the pipe's mouth. u > 0 is right of the road as you ride.
  makeSpots() {
    const spots = [[], [], []];
    const f = makeFrame();
    const add = (n, type, s, u, extra = {}) => {
      frameAt(s, f);
      const dir = surfacePoint(f, u, 0, new THREE.Vector3()).normalize();
      const roadDir = f.P.clone();
      let phi = Math.atan2(-dir.z, dir.y);
      phi = f.phi + ((((phi - f.phi) % TAU) + TAU * 1.5) % TAU) - TAU / 2;
      const sp = { type, n, s, u, dir, phi, psi: Math.asin(clamp(dir.x, -1, 1)), roadDir, flat: [], clear: 2, h0: 0, ...extra };
      // the frame faces the road: z points from the spot towards the road's centre line
      const toward = roadDir.clone().addScaledVector(dir, -roadDir.dot(dir)).normalize();
      sp.toward = toward;
      return sp;
    };
    const pondGap = (n, sp, r) => Math.min(Infinity, ...this.ponds[n].map((pd) => pd.dir.angleTo(sp.dir) * R - pd.r - r));
    // fountain: right of the road between the funbox and the rollers, or the backup spot further on
    const P = Props.FOUNTAIN;
    let fo = null;
    for (const s of [57, 74, 76]) {
      const u = HALF_W + 1.7 + P.plazaR;
      fo = add(0, 'fountain', s, u);
      if (pondGap(0, fo, P.plazaR) >= 2) break;
    }
    frameAt(fo.s, f);
    const edge = surfacePoint(f, HALF_W - 0.3, 0, new THREE.Vector3()).normalize();
    fo.flat = [{ disc: fo.dir, r: P.plazaR + 0.25 }, { a: fo.dir, b: edge, w: 0.85 }];
    fo.clear = P.plazaR + 0.3;
    fo.h0 = 0.05;
    spots[0].push(fo);
    const info = {};
    const settle = (sp, r) => {
      sp.h0 = this.height(sp.n, sp.phi, sp.psi, info);
      sp.flat = [{ disc: sp.dir, r }];
      return sp;
    };
    spots[1].push(settle(add(1, 'windmill', 185, -11, { clear: 2.6 }), 1.7));
    // turbine: left of the pipe's approach, behind the headwall's left shoulder, so it frames the way in
    spots[2].push(settle(add(2, 'turbine', 242, -11, { clear: 1.4 }), 0.6));
    const sock = add(2, 'sock', tube.s0 - 2.2, 6.3, { clear: 0.6 });
    sock.h0 = this.stand(2, sock.dir, sock.phi, 0.2).h - 0.03;
    spots[2].push(sock);
    return spots;
  }

  // Height of lap n's ground as drawn (the terrain mesh, flat between its vertices) under the
  // unit vector d. phiRef is any phi of the same lap close by.
  meshHeight(n, d, phiRef) {
    const psi = Math.asin(clamp(d.x, -1, 1));
    let phi = Math.atan2(-d.z, d.y);
    phi = phiRef + ((((phi - phiRef) % TAU) + TAU * 1.5) % TAU) - TAU / 2;
    const du = DPHI / T_NI, dv = (2 * PSI_BAND) / T_NJ;
    const u = phi / du, v = clamp((psi + PSI_BAND) / dv, 0, T_NJ - 1e-6);
    const i0 = Math.floor(u), j0 = Math.floor(v);
    const fu = u - i0, fv = v - j0;
    const H = (i, j) => {
      const key = (n * 4096 + i) * 64 + j;
      let h = this._hc.get(key);
      if (h === undefined) {
        h = this.height(n, i * du, -PSI_BAND + j * dv, this._hi);
        if (this._hc.size > 200000) this._hc.clear();
        this._hc.set(key, h);
      }
      return h;
    };
    // the grid's two triangles per cell, as gridIndices() makes them
    if (fu + fv <= 1) {
      const ha = H(i0, j0);
      return ha + fu * (H(i0 + 1, j0) - ha) + fv * (H(i0, j0 + 1) - ha);
    }
    const hd = H(i0 + 1, j0 + 1);
    return hd + (1 - fu) * (H(i0, j0 + 1) - hd) + (1 - fv) * (H(i0 + 1, j0) - hd);
  }

  // Where a prop stands: its footprint (radius foot, m) must touch the drawn ground all round,
  // so nothing floats. `tilt` 0 keeps it upright, 1 leans it with the slope. Returns the base
  // height h (m above the base radius) and the up vector to build it on.
  stand(n, dir, phiRef, foot, tilt = 0, ground = (d) => this.meshHeight(n, d, phiRef)) {
    const hc = ground(dir);
    let up = dir;
    let gt = 0, gb = 0; // slope along the two tangents (m per m)
    if (tilt > 0) {
      const e = 0.3;
      gt = (ground(this.nearDir(dir, e, 0)) - ground(this.nearDir(dir, e, Math.PI))) / (2 * e);
      gb = (ground(this.nearDir(dir, e, Math.PI / 2)) - ground(this.nearDir(dir, e, -Math.PI / 2))) / (2 * e);
      const t = this._st.crossVectors(this.tanRef(dir), dir).normalize();
      const b = this._sb.crossVectors(dir, t);
      up = dir.clone().addScaledVector(t, -gt * tilt).addScaledVector(b, -gb * tilt).normalize();
    }
    let h = hc;
    if (foot > 0) {
      const rings = foot > 1 ? [[foot * 0.25, 6], [foot * 0.5, 12], [foot * 0.75, 16], [foot, 24]]
        : foot > 0.6 ? [[foot * 0.35, 6], [foot * 0.7, 12], [foot, 20]] : [[foot * 0.5, 6], [foot, 12]];
      for (const [r, k] of rings) {
        for (let i = 0; i < k; i++) {
          const a = ((i + 0.5) / k) * TAU;
          const g = ground(this.nearDir(dir, r, a));
          h = Math.min(h, g - tilt * r * (gt * Math.cos(a) + gb * Math.sin(a)));
        }
      }
    }
    const rec = { n, dir, phiRef, foot, tilt, gt, gb, base: h, type: '' };
    if (this.propLog) this.propLog.push(rec);
    return { h, up, rec };
  }

  tanRef(dir) {
    _ref.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.9) _ref.set(1, 0, 0);
    return _ref;
  }

  // How far (m) the unit vector p is outside a landmark's flattened ground (0 or less: inside).
  flatDist(sp, p) {
    let d = Infinity;
    for (const z of sp.flat) {
      if (z.disc) d = Math.min(d, z.disc.angleTo(p) * R - z.r);
      else {
        _fa.subVectors(z.b, z.a);
        const t = clamp(_fb.subVectors(p, z.a).dot(_fa) / _fa.lengthSq(), 0, 1);
        d = Math.min(d, _fb.copy(z.a).addScaledVector(_fa, t).distanceTo(p) * R - z.w);
      }
    }
    return d;
  }

  nearSpot(n, dir, clear) {
    for (const sp of this.spots[n]) if (sp.dir.angleTo(dir) * R < sp.clear + clear) return true;
    for (const sp of this.spots[n]) if (sp.flat.length > 1 && this.flatDist(sp, dir) < clear) return true;
    return false;
  }

  // y = up at the spot, z = towards the road.
  spotMatrix(sp, out = new THREE.Matrix4()) {
    const y = sp.dir, z = sp.toward;
    const x = new THREE.Vector3().crossVectors(y, z);
    out.makeBasis(x, y, z);
    out.setPosition(y.x * (R + sp.h0), y.y * (R + sp.h0), y.z * (R + sp.h0));
    return out;
  }

  makePonds(n, count) {
    const rnd = mulberry32(300 + n);
    const out = [];
    for (let i = 0; i < count; i++) {
      for (let tries = 0; tries < 20; tries++) {
        const phi = TAU * n + TAU * (0.1 + 0.8 * rnd());
        const r = 2.2 + rnd() * 1.4;
        const side = rnd() < 0.5 ? -1 : 1;
        const psi = psiOf(phi) + (side * (HALF_W + r + 3 + rnd() * 4)) / R;
        if (Math.abs(psi) > PSI_BAND - (r + 2) / R) continue;
        const dir = pointAt(phi, psi, new THREE.Vector3());
        if (out.some((p) => p.dir.angleTo(dir) * R < p.r + r + 4)) continue;
        out.push({ phi, psi, r, dir });
        break;
      }
    }
    return out;
  }

  // 1 within about 3.5 m of the border between two laps' wedges (phi a whole number of turns), so a
  // prop reaching over the border stands on the same ground either side; 0 from about 9 m away.
  seamWeight(phi, w0 = SEAM.w0, w1 = SEAM.w1) {
    const pl = ((phi % TAU) + TAU) % TAU;
    return 1 - smoothstep(w0, w1, Math.min(pl, TAU - pl));
  }

  // Terrain height (above the base radius) in the scenery band, for lap n.
  height(n, phi, psi, info) {
    const th = THEMES[n];
    pointAt(phi, psi, _p);
    const x = _p.x, y = _p.y, z = _p.z;
    const nz = this.noise;
    const dist = Math.abs(psi - psiOf(phi)) * R;
    const hillsOf = (hill, bumpAmp, o) => {
      const b = nz(x * 5.5 + o, y * 5.5, z * 5.5);
      const v = hill * (0.55 + 0.45 * nz(x * 1.7 + o, y * 1.7, z * 1.7)) * (0.6 + 0.4 * nz(x * 0.8 - o, y * 0.8 + 3, z * 0.8)) +
        bumpAmp * b + 0.1 * nz(x * 12 - o, y * 12 + 5, z * 12);
      return [v, b];
    };
    let [hills, bump] = hillsOf(th.hill, th.bump, n * 17.3);
    // Where one lap's wedges meet the next lap's (the wedge border at every lap start), all laps
    // fade to one shared ground, so the two versions meet without a step.
    const ws = this.seamWeight(phi);
    if (ws > 0) {
      const [hs, bs] = hillsOf(SEAM.hill, SEAM.bump, SEAM.o);
      hills = lerp(hills, hs, ws);
      bump = lerp(bump, bs, ws);
    }
    hills = Math.max(0, hills);
    const m = smoothstep(HALF_W + 0.8, HALF_W + 6.5, dist);
    let h = -0.2 + m * (hills + 0.2);
    info.rocky = 0;
    info.pond = 0;
    info.paved = 0;
    info.bump = bump * m;
    if (n === 2) {
      const s = sAtPhi(phi);
      const along = smoothstep(tube.s0 - 1, tube.s0 + 2.5, s) * (1 - smoothstep(tube.s1 - 2.5, tube.s1 + 1, s));
      if (along > 0) {
        const inner = TUBE_R + 0.55;
        if (dist < inner) {
          h = lerp(h, -0.32, along);
        } else {
          const bank = (2.4 + 1.3 * nz(x * 4 + 9, y * 4, z * 4)) *
            (1 - smoothstep(inner + 1.0, inner + 6.5, dist)) * smoothstep(inner, inner + 0.7, dist);
          h = Math.max(h, lerp(h, bank, along));
          info.rocky = along * (1 - smoothstep(inner + 1.0, inner + 6.0, dist));
        }
      }
    }
    for (const pd of this.ponds[n]) {
      const d = _p.angleTo(pd.dir) * R;
      if (d < pd.r + POND_RIM) {
        const k = 1 - smoothstep(pd.r - 0.8, pd.r + POND_RIM, d);
        h = lerp(h, -0.85, k);
        info.pond = Math.max(info.pond, k);
      }
    }
    const spots = this.spots?.[n];
    if (spots) {
      for (const sp of spots) {
        if (!sp.flat.length) continue;
        const d = this.flatDist(sp, _p);
        if (d < 2.2) {
          h = lerp(h, sp.h0, 1 - smoothstep(0, 2.2, d));
          if (sp.type === 'fountain') info.paved = Math.max(info.paved, 1 - smoothstep(-0.1, 0.15, d));
        }
      }
    }
    const e = smoothstep(PSI_BAND, PSI_BAND - 0.18, Math.abs(psi));
    info.dist = dist;
    info.edge = e;
    return h * e;
  }

  // Ground colour: the lap's three grass colours blended at two scales (about 9 m and 2.5 m),
  // crests a step lighter and yellower, hollows a step darker and bluer, a worn dirt shoulder
  // with a darker band where the grass starts, wet sand round the ponds.
  terrainColor(n, phi, psi, h, info, out) {
    this.ownColor(n, phi, psi, h, info, out);
    // near a lap border, blend half way towards the next (or last) lap's colours, so both sides meet
    const ws = this.seamWeight(phi, 0, SEAM.w1);
    if (ws > 0) {
      // the lap on the far side of the nearest border: the next lap near this lap's end
      const other = (n + (phi - TAU * n > Math.PI ? 1 : N_LAPS - 1)) % N_LAPS;
      const inf2 = this._ci || (this._ci = {});
      const h2 = this.height(other, phi, psi, inf2);
      this.ownColor(other, phi, psi, h2, inf2, _c2);
      out.lerp(_c2, 0.5 * ws);
    }
    return out;
  }

  ownColor(n, phi, psi, h, info, out) {
    const th = THEMES[n];
    pointAt(phi, psi, _p);
    const nb = this.noise2(_p.x * 2 + n * 5, _p.y * 2, _p.z * 2);
    const nv = this.noise2(_p.x * 7.2 + n * 5, _p.y * 7.2, _p.z * 7.2);
    out.copy(th.grass[0]).lerp(th.grass[1], clamp(0.5 + nb * 0.9 + nv * 0.6, 0, 1));
    out.lerp(th.grass[2], clamp(h / (th.hill + 0.5), 0, 1) * 0.5);
    out.lerp(th.crest, smoothstep(0.1, 0.55, info.bump) * 0.4);
    out.lerp(th.hollow, smoothstep(-0.1, -0.55, info.bump) * 0.35);
    const dn = this.noise2(_p.x * 2.2 - n * 3, _p.y * 2.2 + 7, _p.z * 2.2);
    if (dn > 0.3) out.lerp(th.dirt, smoothstep(0.3, 0.55, dn) * 0.45);
    const band = smoothstep(HALF_W + 0.9, HALF_W + 1.3, info.dist) * (1 - smoothstep(HALF_W + 1.5, HALF_W + 1.9, info.dist));
    out.multiplyScalar(1 - 0.12 * band);
    out.lerp(th.dirt, (1 - smoothstep(HALF_W - 0.1, HALF_W + 1.3, info.dist)) * 0.8);
    if (info.rocky > 0) out.lerp(ROCK, info.rocky * 0.85);
    if (info.pond > 0) {
      out.lerp(SAND, smoothstep(0.0, 0.45, info.pond));
      out.lerp(WET, smoothstep(0.5, 0.62, info.pond));
    }
    if (info.paved > 0) out.lerp(GROUT, info.paved);
    out.lerp(CAP_GRASS, 1 - info.edge);
    return out;
  }

  terrainMesh(n, phiA, phiB, trees = []) {
    const nI = T_NI, nJ = T_NJ;
    const pos = new Float32Array((nI + 1) * (nJ + 1) * 3);
    const col = new Float32Array((nI + 1) * (nJ + 1) * 3);
    const info = {};
    let w = 0;
    for (let i = 0; i <= nI; i++) {
      const phi = phiA + ((phiB - phiA) * i) / nI;
      for (let j = 0; j <= nJ; j++) {
        const psi = -PSI_BAND + (2 * PSI_BAND * j) / nJ;
        const h = this.height(n, phi, psi, info);
        pointAt(phi, psi, _q).multiplyScalar(R + h);
        this.terrainColor(n, phi, psi, h, info, _c);
        pos[w] = _q.x; pos[w + 1] = _q.y; pos[w + 2] = _q.z;
        col[w] = _c.r; col[w + 1] = _c.g; col[w + 2] = _c.b;
        w += 3;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setIndex(gridIndices(nI, nJ, false));
    geo.computeVertexNormals();
    // steep slopes a little darker, and a soft darker circle in the shade under each tree
    const nrm = geo.attributes.normal;
    for (let i = 0, w2 = 0; i < pos.length / 3; i++, w2 += 3) {
      _q.set(pos[w2], pos[w2 + 1], pos[w2 + 2]);
      const r = _q.length();
      const slope = 1 - (nrm.getX(i) * _q.x + nrm.getY(i) * _q.y + nrm.getZ(i) * _q.z) / r;
      let k = 1 - 0.14 * smoothstep(0.06, 0.3, slope);
      _q.divideScalar(r);
      // tree shade fades out towards a lap border, where the other lap's trees stand instead
      const shade = 0.13 * (1 - this.seamWeight(phiA + ((phiB - phiA) * Math.floor(i / (nJ + 1))) / nI, 0, SEAM.w1));
      for (const t of trees) {
        const d = t.angleTo(_q) * R;
        if (d < 2) k *= 1 - shade * (1 - smoothstep(0.6, 2, d));
      }
      col[w2] *= k; col[w2 + 1] *= k; col[w2 + 2] *= k;
    }
    const mesh = new THREE.Mesh(geo, this.mats.terrain);
    mesh.receiveShadow = true;
    return mesh;
  }

  // ---- static parts: underlay sphere, mountain cap, lake cap
  capHeight(sign, phi, psi) {
    const a = Math.abs(psi);
    pointAt(phi, psi, _p);
    const nz = this.noise(_p.x * 3 + 40, _p.y * 3, _p.z * 3);
    const t = smoothstep(PSI_BAND, PSI_BAND + 0.18, a);
    if (sign > 0) {
      const k = smoothstep(PSI_BAND + 0.12, Math.PI / 2, a);
      return t * (0.6 + 0.5 * nz) + Math.pow(k, 1.7) * (7.5 + 2.5 * nz) + k * 1.2 * this.noise(_p.x * 9, _p.y * 9 + 3, _p.z * 9);
    }
    const k = smoothstep(PSI_BAND + 0.22, PSI_BAND + 0.4, a);
    return t * (0.5 + 0.4 * nz) * (1 - k) - 1.5 * k;
  }

  capColor(sign, phi, psi, h, out) {
    pointAt(phi, psi, _p);
    const nv = this.noise2(_p.x * 6 + 20, _p.y * 6, _p.z * 6);
    out.copy(CAP_GRASS).lerp(C('#5b9a40'), clamp(0.5 + nv, 0, 1));
    if (sign > 0) {
      out.lerp(ROCK, smoothstep(1.6 + nv, 3.2 + nv, h));
      out.lerp(SNOW, smoothstep(5.9, 6.6, h + nv * 0.6));
    } else {
      out.lerp(SAND, smoothstep(0.25, -0.15, h));
      out.lerp(C('#c6b07e'), smoothstep(-0.6, -1.2, h));
    }
    return out;
  }

  buildStatic() {
    const g = new THREE.Group();
    // inner ball that fills any gaps; kept below the pond floors and the pipe trench
    g.add(new THREE.Mesh(new THREE.SphereGeometry(R - 1.0, 48, 24), this.mats.under));
    const rnd = mulberry32(77);
    const deco = [];
    for (const sign of [1, -1]) {
      const nI = 180, nJ = 26;
      const pos = new Float32Array((nI + 1) * (nJ + 1) * 3);
      const col = new Float32Array((nI + 1) * (nJ + 1) * 3);
      let w = 0;
      for (let i = 0; i <= nI; i++) {
        const phi = (TAU * i) / nI;
        for (let j = 0; j <= nJ; j++) {
          const t = j / nJ;
          const psi = sign > 0 ? lerp(PSI_BAND, Math.PI / 2, t) : lerp(-Math.PI / 2, -PSI_BAND, t);
          const h = this.capHeight(sign, phi, psi);
          pointAt(phi, psi, _q).multiplyScalar(R + h);
          this.capColor(sign, phi, psi, h, _c);
          pos[w] = _q.x; pos[w + 1] = _q.y; pos[w + 2] = _q.z;
          col[w] = _c.r; col[w + 1] = _c.g; col[w + 2] = _c.b;
          w += 3;
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(gridIndices(nI, nJ, false));
      geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, this.mats.terrain);
      mesh.receiveShadow = true;
      g.add(mesh);

      // props on the caps
      const count = sign > 0 ? 70 : 60;
      for (let i = 0; i < count; i++) {
        const phi = rnd() * TAU;
        const a = lerp(PSI_BAND + 0.06, Math.PI / 2 - 0.05, Math.sqrt(rnd()));
        const psi = sign * a;
        const h = this.capHeight(sign, phi, psi);
        let geo2;
        if (sign > 0) {
          if (h > 4.5) continue;
          geo2 = rnd() < 0.7 ? Props.pine(rnd, ['#3d7440', '#467d45', '#356b3a']) : Props.rock(rnd);
        } else {
          if (h < -0.9) continue;
          if (h < -0.2) geo2 = Props.reed(rnd);
          else geo2 = rnd() < 0.5 ? Props.roundTree(rnd, ['#4f9a3a', '#5fae45', '#79bf4c']) : Props.bush(rnd, ['#4f9a3a', '#6aa84a']);
        }
        pointAt(phi, psi, _q);
        const dir = _q.clone();
        const yaw = rnd() * TAU, sc = 0.85 + rnd() * 0.4;
        const capGround = (d) => {
          let ph = Math.atan2(-d.z, d.y);
          ph = ((ph % TAU) + TAU) % TAU;
          return this.capHeight(sign, ph, Math.asin(clamp(d.x, -1, 1)));
        };
        const st = this.stand(-1, dir, phi, footOf(geo2) * sc, 0, capGround);
        geo2.applyMatrix4(placeMatrix(dir, st.h - 0.06, yaw, sc, _m));
        deco.push(geo2);
      }
    }
    // a little dock on the lake
    {
      const phi = 0.4, psiEdge = -(PSI_BAND + 0.3);
      for (let i = 0; i < 6; i++) {
        const psi = psiEdge - i * 0.05;
        const plank = Props.paint(new THREE.BoxGeometry(1.1, 0.08, 0.95), '#a0703f', rnd, 0.1);
        pointAt(phi, psi, _q);
        plank.applyMatrix4(placeMatrix(_q, -0.25, 0.0, 1, _m));
        deco.push(plank);
      }
    }
    const decoMesh = new THREE.Mesh(this.finalize(deco), this.mats.deco);
    decoMesh.castShadow = true;
    decoMesh.receiveShadow = true;
    g.add(decoMesh);

    const lakeTheta = Math.PI / 2 - (PSI_BAND + 0.33);
    const water = new THREE.SphereGeometry(R - 0.6, 48, 6, 0, TAU, 0, lakeTheta);
    water.rotateZ(Math.PI / 2);
    const wm = new THREE.Mesh(water, this.mats.water);
    wm.receiveShadow = true;
    g.add(wm);
    this.group.add(g);
  }

  finalize(list) {
    const geo = mergeGeometries(list, false);
    geo.computeVertexNormals();
    return geo;
  }

  // ---- one wedge of one lap
  buildChunk(n, k) {
    const g = new THREE.Group();
    g.name = `chunk-${n}-${k}`;
    const phiA = TAU * n + k * DPHI;
    const phiB = phiA + DPHI;
    const sA = sAtPhi(phiA);
    const sB = sAtPhi(phiB);
    const rnd = mulberry32(1000 + n * 97 + k * 13);
    const extra = { trees: [], grass: [] };
    const deco = [];
    if (n === 2) this.tubeParts(sA, sB, g, deco);
    this.decorate(n, phiA, phiB, sA, sB, rnd, deco, extra);
    this.landmarks(n, phiA, phiB, rnd, g, deco);

    g.add(this.terrainMesh(n, phiA, phiB, extra.trees));

    const road = this.roadGeometry(sA, sB);
    if (road) {
      const m = new THREE.Mesh(road, this.mats.road);
      m.receiveShadow = true;
      m.castShadow = true;
      g.add(m);
    }
    const metal = this.railGeometry(sA, sB);
    if (metal) {
      const m = new THREE.Mesh(metal, this.mats.metal);
      m.castShadow = true;
      g.add(m);
    }

    for (const pd of this.ponds[n]) {
      if (pd.phi < phiA || pd.phi >= phiB) continue;
      const w = new THREE.SphereGeometry(R - 0.5, 28, 3, 0, TAU, 0, (pd.r + 0.25) / R);
      w.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), pd.dir));
      const wm = new THREE.Mesh(w, this.mats.water);
      wm.receiveShadow = true;
      g.add(wm);
      // two sets of rings that grow and fade out of step, from two spots on the pond
      for (let i = 0; i < 2; i++) {
        const dir = this.nearDir(pd.dir, rnd() * pd.r * 0.45, rnd() * TAU);
        const rip = ripples(2, 0.25, Math.min(2.0, pd.r * 0.75), 3.5, R - 0.5, i * 0.25 + rnd() * 0.1);
        rip.matrixAutoUpdate = false;
        placeMatrix(dir, -0.5 + 0.012, 0, 1, rip.matrix);
        g.add(rip);
      }
      if (THEMES[n].lily) {
        for (let i = 0; i < 3; i++) {
          const dir = this.nearDir(pd.dir, (0.35 + 0.5 * rnd()) * (pd.r - 0.4), rnd() * TAU);
          deco.push(Props.lilyPad(rnd).applyMatrix4(placeMatrix(dir, -0.5 + 0.02, rnd() * TAU, 1, _m)));
        }
      }
    }

    if (deco.length) {
      const m = new THREE.Mesh(this.finalize(deco), this.mats.deco);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
    const grass = Props.grassField(extra.grass, rnd);
    if (grass) {
      grass.computeVertexNormals();
      const m = new THREE.Mesh(grass, this.mats.deco);
      m.receiveShadow = true;
      g.add(m);
    }
    return g;
  }

  // A unit vector d metres from `dir` on the planet, in the compass direction `ang`.
  nearDir(dir, d, ang) {
    _ref.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.9) _ref.set(1, 0, 0);
    const t = new THREE.Vector3().crossVectors(_ref, dir).normalize();
    const b = new THREE.Vector3().crossVectors(dir, t);
    const a = d / R;
    return dir.clone().multiplyScalar(Math.cos(a)).addScaledVector(t, Math.sin(a) * Math.cos(ang)).addScaledVector(b, Math.sin(a) * Math.sin(ang)).normalize();
  }

  // The landmarks that stand in this wedge: their stone and wood go into `deco`, their moving
  // parts are meshes of their own. Moving parts that reach beyond the still ones add probe points.
  landmarks(n, phiA, phiB, rnd, g, deco) {
    const extraProbes = [];
    const local = (M, x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(M);
    for (const sp of this.spots[n]) {
      if (sp.phi < phiA || sp.phi >= phiB) continue;
      const M = this.spotMatrix(sp);
      const moving = (mesh, offset) => {
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(M);
        if (offset) mesh.matrix.multiply(new THREE.Matrix4().makeTranslation(...offset));
        g.add(mesh);
        return mesh;
      };
      if (sp.type === 'fountain') {
        const P = Props.FOUNTAIN;
        const rs = R + sp.h0;
        const pathLen = sp.u - HALF_W - P.plazaR + 0.1;
        deco.push(Props.plaza(rnd, P.outerR + 0.02, P.plazaR, rs, 0.85 / P.plazaR).applyMatrix4(M));
        deco.push(Props.path(rnd, P.plazaR - 0.05, pathLen, 1.6, rs).applyMatrix4(M));
        deco.push(Props.fountainBase(rnd).applyMatrix4(M));
        // two benches on the plaza's edge, facing the water
        for (const a of [Math.PI / 2 + 1.25, Math.PI / 2 - 1.25]) {
          const r = (P.outerR + P.plazaR) / 2 + 0.05;
          const bm = new THREE.Matrix4().makeRotationY(Math.atan2(-Math.cos(a), -Math.sin(a)));
          bm.setPosition(Math.cos(a) * r, 0.045 - (r * r) / (2 * rs), Math.sin(a) * r);
          deco.push(Props.bench().applyMatrix4(bm).applyMatrix4(M));
        }
        moving(fountainWater(this.mats.water));
        extraProbes.push(local(M, 0, P.jetTop, 0));
      } else if (sp.type === 'windmill') {
        deco.push(Props.windmill(rnd).applyMatrix4(M));
        const hub = Props.WINDMILL.hub;
        moving(new THREE.Mesh(Props.windmillSails(rnd), this.mats.sails), hub);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU, r = Props.WINDMILL.sail + 0.15;
          extraProbes.push(local(M, hub[0] + Math.cos(a) * r, hub[1] + Math.sin(a) * r, hub[2]));
        }
      } else if (sp.type === 'turbine') {
        deco.push(Props.turbine(rnd).applyMatrix4(M));
        const hub = Props.TURBINE.hub;
        moving(new THREE.Mesh(Props.turbineBlades(), this.mats.blades), hub);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU, r = Props.TURBINE.blade + 0.1;
          extraProbes.push(local(M, hub[0] + Math.cos(a) * r, hub[1] + Math.sin(a) * r, hub[2]));
        }
      } else if (sp.type === 'sock') {
        deco.push(Props.flagPole(3.3).applyMatrix4(M));
        moving(windsock(3.3));
        extraProbes.push(local(M, 1.3, 3.1, 0), local(M, -1.3, 3.1, 0), local(M, 0, 3.1, 1.3), local(M, 0, 3.1, -1.3));
      }
    }
    if (extraProbes.length) g.userData.extraProbes = extraProbes;
  }

  roadGeometry(sA, sB) {
    const pieces = [];
    if (sB <= tube.s0 || sA >= tube.s1) pieces.push([sA, sB]);
    else {
      if (sA < tube.s0) pieces.push([sA, tube.s0]);
      if (sB > tube.s1) pieces.push([tube.s1, sB]);
    }
    if (!pieces.length) return null;
    // enough columns across that the flat strips follow the planet's curve
    const us = [-HALF_W, -HALF_W, -HALF_W + 0.22, -1.6, -0.8, 0, 0.8, 1.6, HALF_W - 0.22, HALF_W, HALF_W];
    const NC = us.length;
    const wall = C('#9d968b'), curb = C('#bab3a7'), top = C('#ffffff'), ramp = C('#8f6ad8'), paint = C('#f07a3c'), lip = C('#ffffff');
    const geos = [];
    const f = this.frame;
    for (const [a, b] of pieces) {
      const ss = samplesFor(a, b, 0.25);
      const pos = [], uv = [], col = [];
      for (const s of ss) {
        frameAt(s, f);
        const gr = groundAt(s, this.ground);
        const feat = gr.feature;
        const topH = gr.h + 0.03;
        // small ramps in violet, a colour nothing else on the planet uses, so they read as ramps from afar
        let surf = feat ? (feat.big ? paint : (feat.type === 'rollers' ? top : ramp)) : top;
        if (feat && feat.type === 'kicker' && s - feat.s0 > feat.len - LIP - 1e-3) surf = lip;
        for (let c = 0; c < NC; c++) {
          const isWall = c === 0 || c === NC - 1;
          const h = isWall ? -0.6 : topH;
          surfacePoint(f, us[c], h, _q);
          pos.push(_q.x, _q.y, _q.z);
          if (isWall) uv.push(s / 3, h * 0.5);
          else uv.push(s / 3, (us[c] + HALF_W) / (2 * HALF_W));
          const cc = isWall ? wall : (c === 1 || c === NC - 2) ? curb : surf;
          col.push(cc.r, cc.g, cc.b);
        }
      }
      const idx = [];
      for (let i = 0; i < ss.length - 1; i++) {
        for (let c = 0; c < NC - 1; c++) {
          const A = i * NC + c, B = A + 1, Cc = A + NC, D = Cc + 1;
          idx.push(A, B, Cc, B, D, Cc);
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      geos.push(geo);
    }
    const geo = geos.length === 1 ? geos[0] : mergeGeometries(geos, false);
    geo.computeVertexNormals();
    return geo;
  }

  railGeometry(sA, sB) {
    const geos = [];
    const f = this.frame;
    const RING = 6, RR = 0.04;
    for (const r of rails) {
      const a = Math.max(sA, r.s0), b = Math.min(sB, r.s1);
      if (b <= a) continue;
      const ss = samplesFor(a, b, 0.3);
      const pos = [];
      for (const s of ss) {
        frameAt(s, f);
        const gh = groundAt(s, this.ground).h;
        surfacePoint(f, r.u, gh + r.h, _q);
        const up = _p.copy(_q).normalize();
        for (let j = 0; j <= RING; j++) {
          const be = (j / RING) * TAU;
          pos.push(
            _q.x + (Math.cos(be) * up.x + Math.sin(be) * f.Rt.x) * RR,
            _q.y + (Math.cos(be) * up.y + Math.sin(be) * f.Rt.y) * RR,
            _q.z + (Math.cos(be) * up.z + Math.sin(be) * f.Rt.z) * RR,
          );
        }
      }
      const bar = new THREE.BufferGeometry();
      bar.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      bar.setIndex(gridIndices(ss.length - 1, RING, false));
      bar.computeVertexNormals();
      geos.push(bar);
      for (let ps = r.s0; ps <= r.s1 + 1e-6; ps += Math.min(1.6, (r.s1 - r.s0) / 2)) {
        if (ps < a || ps >= b + 1e-6) continue;
        frameAt(ps, f);
        const gh = groundAt(ps, this.ground).h;
        const post = new THREE.BoxGeometry(0.06, r.h, 0.06);
        post.deleteAttribute('uv');
        post.translate(0, r.h / 2, 0);
        post.applyMatrix4(roadMatrix(f, r.u, gh, false, _m));
        geos.push(post);
      }
    }
    if (!geos.length) return null;
    return mergeGeometries(geos, false);
  }

  tubeParts(sA, sB, g, deco) {
    const a = Math.max(sA, tube.s0), b = Math.min(sB, tube.s1);
    if (b - a < 1e-3) return;
    const ss = samplesFor(a, b, 0.5);
    const RS = 32;
    const f = this.frame;
    const ctr = new THREE.Vector3(), nrm = new THREE.Vector3();
    const inPos = [], inUv = [], inCol = [], outPos = [], outUv = [];
    const base = C('#ffffff'), wet = C('#6f7d70'), soot = C('#8c8780');
    for (const s of ss) {
      frameAt(s, f);
      ctr.copy(f.P).multiplyScalar(R + 0.03 + TUBE_R);
      for (let j = 0; j <= RS; j++) {
        const al = (j / RS) * TAU;
        nrm.copy(f.P).multiplyScalar(-Math.cos(al)).addScaledVector(f.Rt, Math.sin(al));
        inPos.push(ctr.x + nrm.x * TUBE_R, ctr.y + nrm.y * TUBE_R, ctr.z + nrm.z * TUBE_R);
        outPos.push(ctr.x + nrm.x * (TUBE_R + 0.28), ctr.y + nrm.y * (TUBE_R + 0.28), ctr.z + nrm.z * (TUBE_R + 0.28));
        inUv.push(s / 2.4, (j / RS) * 7);
        outUv.push(s / 2.4, (j / RS) * 7);
        const ang = Math.abs(((al + Math.PI) % TAU) - Math.PI); // 0 at the floor, PI at the top
        _c.copy(base).lerp(wet, smoothstep(0.55, 0.12, ang)).lerp(soot, smoothstep(2.3, 3.0, ang) * 0.6);
        inCol.push(_c.r, _c.g, _c.b);
      }
    }
    const inner = new THREE.BufferGeometry();
    inner.setAttribute('position', new THREE.Float32BufferAttribute(inPos, 3));
    inner.setAttribute('uv', new THREE.Float32BufferAttribute(inUv, 2));
    inner.setAttribute('color', new THREE.Float32BufferAttribute(inCol, 3));
    inner.setIndex(gridIndices(ss.length - 1, RS, false));
    inner.computeVertexNormals();
    const im = new THREE.Mesh(inner, this.mats.tubeIn);
    im.receiveShadow = true;
    g.add(im);

    const outer = new THREE.BufferGeometry();
    outer.setAttribute('position', new THREE.Float32BufferAttribute(outPos, 3));
    outer.setAttribute('uv', new THREE.Float32BufferAttribute(outUv, 2));
    outer.setIndex(gridIndices(ss.length - 1, RS, true));
    outer.computeVertexNormals();
    const om = new THREE.Mesh(outer, this.mats.tubeOut);
    om.castShadow = true;
    om.receiveShadow = true;
    g.add(om);

    // ceiling lamps
    const lamps = [];
    for (const ls of this.lampS) {
      if (ls < a || ls >= b) continue;
      frameAt(ls, f);
      const box = new THREE.BoxGeometry(0.7, 0.09, 0.26);
      box.deleteAttribute('uv');
      box.applyMatrix4(roadMatrix(f, 0, 0.03 + 2 * TUBE_R - 0.05, false, _m));
      lamps.push(box);
    }
    if (lamps.length) g.add(new THREE.Mesh(mergeGeometries(lamps, false), this.mats.lamp));

    // graffiti on the walls
    let gi = 0;
    for (let gs = tube.s0 + 9; gs < tube.s1 - 8; gs += 11, gi++) {
      if (gs < a || gs >= b) continue;
      const side = gi % 2 === 0 ? 1 : -1;
      g.add(this.graffitiPatch(gs, side, this.graffiti[gi % this.graffiti.length]));
    }

    if (a === tube.s0) {
      this.headwall(tube.s0, 1, deco);
      this.tubeRim(tube.s0, 1, deco);
    }
    if (b === tube.s1) {
      this.headwall(tube.s1, -1, deco);
      this.tubeRim(tube.s1, -1, deco);
    }
  }

  // Closes the gap between the pipe's inner and outer skins at an open end.
  tubeRim(s, dir, deco) {
    const f = frameAt(s, this.frame);
    const ring = new THREE.RingGeometry(TUBE_R - 0.005, TUBE_R + 0.36, 40, 1);
    const z = f.T.clone().multiplyScalar(-dir);
    const x = f.Rt.clone().multiplyScalar(dir);
    _m.makeBasis(x, f.P, z);
    const c = f.P.clone().multiplyScalar(R + 0.03 + TUBE_R);
    _m.setPosition(c);
    ring.applyMatrix4(_m);
    deco.push(Props.paint(ring, '#a9a297'));
  }

  graffitiPatch(sc, side, mat) {
    const nI = 10, nJ = 8, len = 4.6, span = 0.8, mid = 1.28;
    const f = this.frame;
    const pos = [], uv = [];
    const ctr = new THREE.Vector3(), nrm = new THREE.Vector3();
    for (let i = 0; i <= nI; i++) {
      const s = sc - len / 2 + (len * i) / nI;
      frameAt(s, f);
      ctr.copy(f.P).multiplyScalar(R + 0.03 + TUBE_R);
      for (let j = 0; j <= nJ; j++) {
        const al = side * (mid - span / 2 + (span * j) / nJ);
        nrm.copy(f.P).multiplyScalar(-Math.cos(al)).addScaledVector(f.Rt, Math.sin(al));
        const r = TUBE_R - 0.02;
        pos.push(ctr.x + nrm.x * r, ctr.y + nrm.y * r, ctr.z + nrm.z * r);
        uv.push(side > 0 ? 1 - i / nI : i / nI, j / nJ);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(gridIndices(nI, nJ, side < 0));
    geo.computeVertexNormals();
    return new THREE.Mesh(geo, mat);
  }

  // Concrete wall with a round hole where the pipe meets the open air.
  headwall(s, dir, deco) {
    const shape = new THREE.Shape();
    shape.moveTo(-5.2, -1.6);
    shape.lineTo(5.2, -1.6);
    shape.lineTo(5.2, 7.3);
    shape.lineTo(-5.2, 7.3);
    shape.lineTo(-5.2, -1.6);
    const hole = new THREE.Path();
    hole.absarc(0, TUBE_R + 0.03, TUBE_R + 0.29, 0, TAU, false);
    shape.holes.push(hole);
    const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.8, bevelEnabled: false, curveSegments: 40 });
    const f = frameAt(s, this.frame);
    const y = f.P.clone();
    const z = f.T.clone().multiplyScalar(dir);
    const x = new THREE.Vector3().crossVectors(y, z);
    _m.makeBasis(x, y, z);
    _m.setPosition(f.P.x * R, f.P.y * R, f.P.z * R);
    geo.applyMatrix4(_m);
    deco.push(Props.paint(geo, '#bdb6a9', mulberry32(9), 0.04));
    // a darker cap stone along the top
    const capStone = new THREE.BoxGeometry(10.8, 0.35, 1.1);
    capStone.translate(0, 7.45, 0.4);
    capStone.applyMatrix4(_m);
    deco.push(Props.paint(capStone, '#9f988c'));
  }

  decorate(n, phiA, phiB, sA, sB, rnd, out, extra) {
    const th = THEMES[n];
    const maxPsi = PSI_BAND - 0.06;
    const area = R * R * (phiB - phiA) * 2 * Math.sin(maxPsi);
    const info = {};
    // nothing on the water or its sandy rim (the sand reaches 1.6 m past the water's edge);
    // `spread` is how far the prop reaches out, crown and all
    const okAt = (dir, clear, spread = 0) => !this.ponds[n].some((pd) => dir.angleTo(pd.dir) * R < pd.r + POND_RIM + spread) && !this.nearSpot(n, dir, clear);
    for (const [type, density] of th.props) {
      // flowers grow in beds of 5 to 9 of one colour (same number of flowers in all)
      const per = type === 'flower' ? 7 : 1;
      const count = Math.round((area * density * (0.7 + rnd() * 0.6)) / per);
      for (let i = 0; i < count; i++) {
        for (let attempt = 0; attempt < 6; attempt++) {
          const phi = phiA + rnd() * (phiB - phiA);
          const psi = Math.asin((rnd() * 2 - 1) * Math.sin(maxPsi));
          const dist = Math.abs(psi - psiOf(phi)) * R;
          const clear = CLEAR[type] ?? 1.5;
          if (dist < HALF_W + clear) continue;
          if (n === 2) {
            const s = sAtPhi(phi);
            if (s > tube.s0 - 9 && s < tube.s1 + 7 && dist < TUBE_R + 1.2 + clear) continue;
            if ((Math.abs(s - tube.s0) < 3 || Math.abs(s - tube.s1) < 3) && dist < 6.5) continue;
          }
          pointAt(phi, psi, _q);
          const dir = _q.clone();
          if (!okAt(dir, clear)) continue;
          if (type === 'flower') {
            const petal = Props.FLOWER_COLORS[Math.floor(rnd() * Props.FLOWER_COLORS.length)];
            const nf = 5 + Math.floor(rnd() * 5);
            for (let j = 0; j < nf; j++) {
              const fd = this.nearDir(dir, Math.sqrt(rnd()) * 0.75, rnd() * TAU);
              const fpsi = Math.asin(clamp(fd.x, -1, 1));
              if (Math.abs(fpsi - psiOf(phi)) * R < HALF_W + clear || !okAt(fd, clear, 0.1)) continue;
              const fh = this.stand(n, fd, phi, 0.06).h;
              out.push(Props.flower(rnd, petal).applyMatrix4(placeMatrix(fd, fh - 0.03, rnd() * TAU, 0.85 + rnd() * 0.35, _m)));
            }
            break;
          }
          const geo = this.prop(type, rnd, th);
          const yaw = rnd() * TAU, sc = 0.8 + rnd() * 0.45;
          const spread = spreadOf(geo) * sc;
          if (!okAt(dir, clear, spread)) { geo.dispose(); continue; }
          const st = this.stand(n, dir, phi, footOf(geo) * sc, TILT[type] ?? 0);
          st.rec.type = type;
          st.rec.spread = spread;
          geo.applyMatrix4(placeMatrix(dir, st.h - 0.03, yaw, sc, _m, st.up));
          out.push(geo);
          if (type === 'roundTree' || type === 'birch' || type === 'pine') extra.trees.push(dir);
          break;
        }
      }
    }
    // reeds round the ponds
    for (const pd of this.ponds[n]) {
      if (pd.phi < phiA || pd.phi >= phiB) continue;
      for (let i = 0; i < 10; i++) {
        const ang = rnd() * TAU;
        const d = (pd.r + 0.1 + rnd() * 0.6) / R;
        _ref.set(0, 1, 0);
        const t = new THREE.Vector3().crossVectors(_ref, pd.dir).normalize();
        const b = new THREE.Vector3().crossVectors(pd.dir, t);
        const dir = pd.dir.clone().multiplyScalar(Math.cos(d))
          .addScaledVector(t, Math.sin(d) * Math.cos(ang)).addScaledVector(b, Math.sin(d) * Math.sin(ang)).normalize();
        const geo = Props.reed(rnd);
        geo.applyMatrix4(placeMatrix(dir, -0.5, rnd() * TAU, 1, _m));
        out.push(geo);
      }
    }
    // grass tufts in the strip the close camera sees (3 to 9 m from the road's centre), and a
    // few pebbles on the dirt shoulders
    const f = this.frame;
    const tc = new THREE.Color();
    for (let s = sA; s < sB; s += 1 / 18) {
      const side = rnd() < 0.5 ? -1 : 1;
      const u = side * (3 + 6 * rnd());
      const sj = s + rnd() / 18;
      if (n === 2 && sj > tube.s0 - 3 && sj < tube.s1 + 3 && Math.abs(u) < TUBE_R + 2.5) continue;
      frameAt(sj, f);
      const dir = surfacePoint(f, u, 0, new THREE.Vector3()).normalize();
      const psi = Math.asin(clamp(dir.x, -1, 1));
      if (Math.abs(psi) > PSI_BAND - 0.08 || !okAt(dir, 0.3)) continue;
      const h = this.height(n, f.phi, psi, info);
      if (info.pond > 0 || info.paved > 0 || info.rocky > 0.4 || !okAt(dir, 0, 0.12)) continue;
      this.terrainColor(n, f.phi, psi, h, info, tc);
      const base = tc.clone().multiplyScalar(0.85);
      const gh = this.stand(n, dir, f.phi, 0.12).h;
      extra.grass.push({ m: placeMatrix(dir, gh - 0.02, rnd() * TAU, 1, new THREE.Matrix4()), base, tip: th.tip, h: 0.24, n: 3 + Math.floor(rnd() * 3) });
    }
    for (let s = sA; s < sB; s += 1.4) {
      if (n === 2 && s > tube.s0 - 1 && s < tube.s1 + 1) continue;
      frameAt(s + rnd(), f);
      const side = rnd() < 0.5 ? -1 : 1;
      const dir = surfacePoint(f, side * (HALF_W + 0.35 + rnd() * 0.9), 0, new THREE.Vector3()).normalize();
      if (!okAt(dir, 0.2)) continue;
      const geo = Props.pebbles(rnd);
      const st = this.stand(n, dir, f.phi, footOf(geo), 1);
      out.push(geo.applyMatrix4(placeMatrix(dir, st.h - 0.02, rnd() * TAU, 1, _m, st.up)));
    }
    // roadside bits
    for (const ft of features) {
      if (ft.s0 - 1.2 < sA || ft.s0 - 1.2 >= sB || ft.type === 'rollers') continue;
      frameAt(ft.s0 - 1.2, f);
      for (const side of [-1, 1]) {
        const geo = Props.trafficCone();
        const dir = surfacePoint(f, side * (HALF_W + 0.45), 0, new THREE.Vector3()).normalize();
        const st = this.stand(n, dir, f.phi, 0.17, 1);
        st.rec.type = 'cone';
        geo.applyMatrix4(placeMatrix(dir, st.h - 0.02, 0, 1, _m, st.up));
        out.push(geo);
      }
    }
    if (n === 0) {
      for (let s = laps[0].start + 22; s < laps[0].start + laps[0].len; s += 31) {
        if (s < sA || s >= sB) continue;
        frameAt(s, f);
        const side = Math.round(s) % 2 ? 1 : -1;
        if (this.nearSpot(n, surfacePoint(f, side * (HALF_W + 1.5), 0, _q).normalize(), 1.2)) continue;
        const geo = Props.bench();
        const dir = surfacePoint(f, side * (HALF_W + 1.5), 0, new THREE.Vector3()).normalize();
        geo.applyMatrix4(roadMatrix(f, side * (HALF_W + 1.5), this.stand(n, dir, f.phi, footOf(geo)).h - 0.02, side > 0, _m));
        out.push(geo);
      }
    }
    if (n === 2) {
      const ss = tube.s0 - 11;
      if (ss >= sA && ss < sB) {
        frameAt(ss, f);
        const geo = Props.sign('#ffcf33');
        const dir = surfacePoint(f, HALF_W + 0.9, 0, new THREE.Vector3()).normalize();
        geo.applyMatrix4(roadMatrix(f, HALF_W + 0.9, this.stand(n, dir, f.phi, 0.05).h - 0.04, false, _m));
        out.push(geo);
      }
      for (const [ds, u] of [[5, -HALF_W - 1.0], [5.6, -HALF_W - 1.7], [9, HALF_W + 1.2]]) {
        const bs = tube.s1 + ds;
        if (bs < sA || bs >= sB) continue;
        frameAt(bs, f);
        const geo = Props.barrel(rnd);
        const dir = surfacePoint(f, u, 0, new THREE.Vector3()).normalize();
        geo.applyMatrix4(roadMatrix(f, u, this.stand(n, dir, f.phi, 0.3).h - 0.03, false, _m));
        out.push(geo);
      }
    }
  }

  prop(type, rnd, th) {
    switch (type) {
      case 'roundTree': return Props.roundTree(rnd, th.leaves);
      case 'birch': return Props.birch(rnd, th.leaves);
      case 'pine': return Props.pine(rnd, th.leaves);
      case 'bush': return Props.bush(rnd, th.leaves);
      case 'flower': return Props.flower(rnd);
      case 'rock': return Props.rock(rnd, undefined, th.moss);
      case 'boulder': return Props.boulder(rnd);
      case 'pumpkin': return Props.pumpkin(rnd);
      case 'hayBale': return Props.hayBale(rnd);
      case 'leafPile': return Props.leafPile(rnd, th.leaves);
      case 'barrel': return Props.barrel(rnd);
      default: return Props.rock(rnd);
    }
  }
}
