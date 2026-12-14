// The skater rig every look is built on. It has the same parts the game drives
// (root > spinner > boardPivot and body, wheels, head, lamp, lens), the same joints and the same
// pose(p) as src/skater.js. With the default body sizes it puts every joint exactly where
// src/skater.js does, so any look can drop into the game in its place.
//
// Local frame: +Y up, -Z = direction of travel (the nose of the board), +X = right.
// Regular stance: left foot at the nose, body facing +X (the toe side).
import * as THREE from 'three';
import * as P from './parts.js';
import { makeMaterials } from './style.js';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const TAU = Math.PI * 2;
export const DECK_Y = 0.122;
const PIVOT_Y = 0.09;
// the grip's height in the board pivot's frame: the board hangs PIVOT_Y down, its deck 0.1 up, the top 0.02 above that
const DECK_TOP = -PIVOT_Y + 0.12;
const _m4 = new THREE.Matrix4(), _m4b = new THREE.Matrix4();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3(), _v6 = new THREE.Vector3(), _v7 = new THREE.Vector3();
// Is q (torso frame: x front, y up the spine, z the side) inside the sweater? If so move it out to
// the surface, plus a margin, and say so. bounds: { rings: [[y, rx, rz]] bottom to top, sq, spheres: [[x, y, z, r]], margin }
const _v8 = new THREE.Vector3();
function cordInside(c, piv, toTorso, bounds) {
  for (const f of [0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 1]) if (pushOut(_v8.copy(c.tip).sub(piv).multiplyScalar(f).add(piv).applyMatrix4(toTorso), bounds)) return true;
  return false;
}
function pushOut(q, { rings, sq = 2, spheres = [], margin = 0.012 }) {
  let moved = false;
  for (const [x, y, z, r] of spheres) {
    const dx = q.x - x, dy = q.y - y, dz = q.z - z, d = Math.hypot(dx, dy, dz), rr = r + margin;
    if (d < rr && d > 1e-6) { const k = rr / d; q.set(x + dx * k, y + dy * k, z + dz * k); moved = true; }
  }
  if (q.y < rings[0][0] || q.y > rings[rings.length - 1][0]) return moved;
  let k = 0;
  while (k < rings.length - 2 && q.y > rings[k + 1][0]) k++;
  const [y0, a0, b0] = rings[k], [y1, a1, b1] = rings[k + 1];
  const t = (q.y - y0) / (y1 - y0 || 1), rx = a0 + (a1 - a0) * t + margin, rz = b0 + (b1 - b0) * t + margin;
  const v = Math.abs(q.x / rx) ** sq + Math.abs(q.z / rz) ** sq;
  if (v < 1) { const s = Math.pow(v, -1 / sq); q.x *= s; q.z *= s; moved = true; }
  return moved;
}

// Body sizes. The defaults are the game's current skater. Legs, arms and the head can change;
// the stance height, crouch depth, reach and push stroke follow from them, so the feet still
// land on the deck and the hands still swing in the same places.
export function dimsOf(o = {}) {
  const d = {
    L1: 0.43, L2: 0.43, A1: 0.28, A2: 0.27, hipW: 0.1, shW: 0.21, shDrop: 0.07, chest: 0.48,
    headR: 0.16, neckGap: 0.11, stand: 1, lean: 0.1, ...o,
  };
  d.k = (d.L1 + d.L2) / 0.86;
  d.ka = (d.A1 + d.A2) / 0.55;
  // stand < 1 lowers the hips for more knee bend
  if (d.pelvisY === undefined) d.pelvisY = 0.212 + 0.758 * d.k * d.stand;
  if (d.crouchDrop === undefined) d.crouchDrop = 0.31 * d.k;
  if (d.headOff === undefined) d.headOff = d.neckGap + d.headR;
  return d;
}

const v = () => new THREE.Vector3();

function ik(hip, target, pole, L1, L2, knee, end) {
  const d = v().subVectors(target, hip);
  let len = d.length();
  const dir = d.clone().divideScalar(len || 1);
  len = Math.min(Math.max(len, 0.05), L1 + L2 - 0.002);
  const a = (L1 * L1 - L2 * L2 + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (p.lengthSq() < 1e-6) p.set(1, 0, 0);
  p.normalize();
  knee.copy(hip).addScaledVector(dir, a).addScaledVector(p, h);
  end.copy(hip).addScaledVector(dir, len);
}

// Limb meshes are built hanging down (start joint at +Y), so turning DOWN onto the bone is a
// small turn for legs and arms and never flips. Then the limb is twisted round the bone so one of
// its sides follows the body: a side pocket stays on the side and a thumb stays in front while the
// body turns to push. Arms turn their +X toward the front (F); legs turn their +Z toward the
// body's side (S), which stays square to the thigh even in a tuck, when the thigh points forward.
const _bd = new THREE.Vector3(), _tw = new THREE.Vector3(), _xa = new THREE.Vector3(), _cr = new THREE.Vector3();
const _qt = new THREE.Quaternion();
function placeBone(mesh, a, b, ref, axis = 'x') {
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  _bd.subVectors(b, a);
  if (_bd.lengthSq() < 1e-8) return;
  _bd.normalize();
  mesh.quaternion.setFromUnitVectors(DOWN, _bd);
  _tw.copy(ref).addScaledVector(_bd, -ref.dot(_bd));
  if (_tw.lengthSq() < 1e-4) return;
  _tw.normalize();
  if (axis === 'x') _xa.set(1, 0, 0); else _xa.set(0, 0, 1);
  _xa.applyQuaternion(mesh.quaternion);
  const ang = Math.atan2(_cr.crossVectors(_xa, _tw).dot(_bd), _xa.dot(_tw));
  mesh.quaternion.premultiply(_qt.setFromAxisAngle(_bd, ang));
}

// keyframes for the pushing foot: [phase, x, y, z]
const PUSH_KEYS = [
  [0.0, 0.0, DECK_Y, 0.2],
  [0.18, 0.15, 0.17, 0.05],
  [0.28, 0.2, 0.012, -0.05],
  [0.58, 0.2, 0.012, 0.62],
  [0.76, 0.16, 0.24, 0.48],
  [1.0, 0.0, DECK_Y, 0.2],
];
// a shorter leg makes a shorter stroke (k = leg length / the default)
function pushFoot(phase, out, k) {
  for (let i = 0; i < PUSH_KEYS.length - 1; i++) {
    const a = PUSH_KEYS[i], b = PUSH_KEYS[i + 1];
    if (phase >= a[0] && phase <= b[0]) {
      let t = (phase - a[0]) / (b[0] - a[0]);
      t = t * t * (3 - 2 * t);
      const z = a[3] + (b[3] - a[3]) * t;
      return out.set(a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, 0.2 + (z - 0.2) * k);
    }
  }
  return out.set(0, DECK_Y, 0.2);
}

const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _mat = new THREE.Matrix4();

export class LookSkater {
  // look: { dims, board, build(kit) } — see src/looks/look*.js
  constructor(look) {
    this.look = look;
    const d = (this.d = dimsOf(look.dims));
    this.L1 = d.L1; this.L2 = d.L2; this.A1 = d.A1; this.A2 = d.A2;

    this.root = new THREE.Group();
    this.root.name = 'skater';
    this.spinner = new THREE.Group();
    this.root.add(this.spinner);
    this.boardPivot = new THREE.Group();
    this.boardPivot.position.y = PIVOT_Y;
    this.spinner.add(this.boardPivot);
    const { group: board, wheels } = P.buildBoard(look.board);
    board.position.y = -PIVOT_Y;
    this.boardPivot.add(board);
    this.wheels = wheels;

    this.body = new THREE.Group();
    this.spinner.add(this.body);
    // one set of materials per look (style.js); look.flat is the older way to ask for facets
    const mats = (this.materials = makeMaterials({ flat: !!look.flat, ...look.style }));
    const { matte, gloss, outline } = mats;
    const mesh = (geos, mat = matte) => {
      const g = Array.isArray(geos) ? P.merge(geos) : geos;
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      // cel-shaded looks: a dark shell just outside the surface, seen from inside, draws the outline
      if (outline) m.add(new THREE.Mesh(g, outline));
      return m;
    };
    // a limb or shoe can differ left and right: { L: [...], R: [...] }
    const sides = (x) => (Array.isArray(x) || x.isBufferGeometry ? { L: x, R: x } : x);
    const geo = (x) => (Array.isArray(x) ? P.merge(x) : x);

    const parts = look.build({ d, P });

    // torso: pelvis, body, shoulders, neck and anything worn on them, posed as one piece
    this.torso = new THREE.Group();
    this.torso.add(mesh(parts.torso));
    if (parts.torsoGloss && parts.torsoGloss.length) this.torso.add(mesh(parts.torsoGloss, gloss));
    this.body.add(this.torso);

    for (const [k, name] of [['thigh', 'thigh'], ['shin', 'shin'], ['upperArm', 'upperArm'], ['foreArm', 'foreArm'], ['shoe', 'foot']]) {
      const s = sides(parts[k]);
      const gl = geo(s.L);
      // each shoe bends on its own to follow the kicked nose or tail (fitShoe), so it needs its own copy
      const gr = s.R === s.L ? (name === 'foot' ? gl.clone() : gl) : geo(s.R);
      this[name + 'L'] = mesh(gl);
      this[name + 'R'] = mesh(gr);
    }
    this.body.add(this.thighL, this.thighR, this.shinL, this.shinR, this.upperArmL, this.upperArmR,
      this.foreArmL, this.foreArmR, this.footL, this.footR);
    for (const m of [this.footL, this.footR]) {
      const g = m.geometry, pa = g.attributes.position;
      let lo = Infinity;
      for (let i = 0; i < pa.count; i++) lo = Math.min(lo, pa.getY(i));
      g.userData.rest = pa.array.slice();
      g.userData.soleY = lo;
      g.userData.bent = false;
      g.computeBoundingBox();
      g.computeBoundingSphere();
      g.boundingSphere.radius += 0.06; // room for the toe bending up a kick
    }

    // head, with the headlamp the pipe needs
    this.head = new THREE.Group();
    this.body.add(this.head);
    const R = d.headR;
    const [ly, lz] = parts.lamp || [R * 0.53, -R * 0.99];
    this.head.add(mesh(parts.head));
    // things that hang from the head and swing (a hat's cords): one mesh, moved each pose (swingHangers)
    this.hangers = null;
    if (parts.hangers && parts.hangers.length) {
      const geo = P.merge(parts.hangers.map((h) => h.geo));
      const m = mesh(geo);
      this.head.add(m);
      let start = 0;
      const list = parts.hangers.map((h) => {
        const n = h.geo.attributes.position.count, at = new THREE.Vector3(...h.at), pa = h.geo.attributes.position;
        // the cord's real reach from its pivot (tassel included), so all of it is kept clear
        let len = h.len || 0;
        for (let i = 0; i < n; i++) len = Math.max(len, Math.hypot(pa.getX(i) - at.x, pa.getY(i) - at.y, pa.getZ(i) - at.z));
        const item = { at, len, from: start, to: start + n, tip: new THREE.Vector3(), prev: new THREE.Vector3(), live: false };
        start += n;
        return item;
      });
      geo.computeBoundingSphere();
      geo.boundingSphere.radius += Math.max(...list.map((h) => h.len));
      this.hangers = { mesh: m, list, rest: geo.attributes.position.array.slice(), restN: geo.attributes.normal.array.slice(), bounds: parts.torsoBounds, t: null, rootPrev: null };
    }
    // the headlamp only shows when it is on (near and in the pipe); it grows in with the light
    this.lampBox = mesh(P.box(0.058, 0.036, 0.034, '#33363d'));
    this.lampBox.position.set(0, ly, lz);
    this.head.add(this.lampBox);
    if (parts.headGloss && parts.headGloss.length) this.head.add(mesh(parts.headGloss, gloss));
    this.lens = new THREE.Mesh(new THREE.CircleGeometry(0.014, 12), new THREE.MeshStandardMaterial({ color: '#fff6d8', emissive: '#fff1c0', emissiveIntensity: 0, roughness: 0.7 }));
    this.lens.position.set(0, ly, lz - 0.018);
    this.lens.rotation.y = Math.PI;
    this.head.add(this.lens);
    this.lamp = new THREE.SpotLight('#fff3dc', 0, 32, 0.5, 0.6, 1.3);
    this.lamp.position.set(0, ly + 0.005, lz - 0.022);
    this.lamp.target.position.set(0, -1.4, -8);
    this.head.add(this.lamp, this.lamp.target);

    // scratch
    this.j = {};
    for (const k of ['pelvis', 'chest', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankL', 'ankR', 'footL', 'footR',
      'shL', 'shR', 'elL', 'elR', 'wrL', 'wrR', 'handTL', 'handTR', 'head', 'F', 'Lf', 'S', 'spine', 'tmp']) this.j[k] = v();
  }

  // A shoe resting on the deck where the nose or tail kicks up (the front foot turns toward the
  // nose while pushing, so its toe reaches over the kick): every point of the shoe past the start
  // of the kick is lifted by the kick's height there, so the sole lies along the kicked grip
  // instead of sinking into it, like a toe bending up. Fades out as the foot lifts off the deck.
  fitShoe(m) {
    const g = m.geometry, ud = g.userData, pa = g.attributes.position, rest = ud.rest;
    // shoe frame -> board frame (the body and the board both hang off the spinner)
    this.body.updateMatrix(); m.updateMatrix(); this.boardPivot.updateMatrix();
    const M = _m4.copy(this.boardPivot.matrix).invert().multiply(this.body.matrix).multiply(m.matrix);
    const e = M.elements;
    const soleUp = e[5] * ud.soleY + e[13] - DECK_TOP; // the sole's height above the flat grip
    const on = 1 - Math.min(1, Math.max(0, (soleUp - 0.006) / 0.024));
    // the farthest the shoe reaches along the board
    const bb = g.boundingBox;
    let far = 0;
    for (const x of [bb.min.x, bb.max.x]) for (const z of [bb.min.z, bb.max.z]) far = Math.max(far, Math.abs(e[2] * x + e[6] * 0 + e[10] * z + e[14]));
    if (on <= 0 || far <= P.KICK_AT) {
      if (ud.bent) { pa.array.set(rest); pa.needsUpdate = true; ud.bent = false; }
      return;
    }
    // the board's up in the shoe frame
    const inv = _m4b.copy(M).invert().elements;
    const ux = inv[4], uy = inv[5], uz = inv[6];
    const a = pa.array;
    for (let i = 0; i < a.length; i += 3) {
      const x = rest[i], y = rest[i + 1], z = rest[i + 2];
      const k = P.kickLift(e[2] * x + e[6] * y + e[10] * z + e[14]) * on;
      a[i] = x + ux * k; a[i + 1] = y + uy * k; a[i + 2] = z + uz * k;
    }
    pa.needsUpdate = true;
    ud.bent = true;
  }

  // Cords hanging from the head: each is a stiff cord on a pivot, its tip a small damped pendulum
  // in the body's frame (gravity is the skater's down; a jump or the body moving leaves the tip
  // behind for a moment). The cord is kept out of the sweater and shoulders (torsoBounds), so it
  // drapes over them. When the clock jumps (a page sets a pose) it starts again, hanging still.
  // The cords hang straight down and only sway a little: a soft breeze that grows with speed,
  // plus a small lag behind the head's own motion. No free pendulum, so nothing can build up
  // or jitter; the result is smoothed over about a tenth of a second and kept out of the sweater.
  swingHangers(p) {
    const H = this.hangers;
    const dt = H.t === null ? -1 : p.time - H.t;
    // the game's clock steps at 120 Hz, so a fast screen can draw twice in one step: nothing to do
    if (dt === 0) return;
    H.t = p.time;
    const restart = !(dt > 0 && dt < 0.1);
    this.spinner.updateMatrix(); this.body.updateMatrix(); this.head.updateMatrix(); this.torso.updateMatrix();
    // the skater's down in the body's frame
    const qb = _q1.copy(this.spinner.quaternion).multiply(this.body.quaternion).invert();
    const down = _v1.set(0, -1, 0).applyQuaternion(qb);
    const breeze = Math.min(1, Math.abs(p.speed ?? 4) / 10); // 0 standing still, 1 at a fast roll
    const ease = restart ? 1 : 1 - Math.exp(-dt * 10);
    const toTorso = _m4.copy(this.torso.matrix).invert(), fromTorso = this.torso.matrix;
    const headRotInv = _q2.copy(this.head.quaternion).invert();
    const pa = H.mesh.geometry.attributes.position, na = H.mesh.geometry.attributes.normal;
    H.list.forEach((c, n) => {
      const piv = _v5.copy(c.at).applyMatrix4(this.head.matrix);
      // the head's velocity, smoothed, so the cord trails a touch behind quick moves
      if (!c.vel) { c.vel = new THREE.Vector3(); c.prevPiv = new THREE.Vector3(); }
      if (restart || !c.live) c.vel.set(0, 0, 0);
      else c.vel.lerp(_v2.copy(piv).sub(c.prevPiv).divideScalar(dt), 1 - Math.exp(-dt * 6));
      c.prevPiv.copy(piv);
      // where it wants to point: down, nudged back against the head's motion and by the breeze
      const t = p.time, ph = n * 2.1;
      const want = _v3.copy(down).addScaledVector(c.vel, -0.12);
      want.x += breeze * 0.07 * Math.sin(t * 4.3 + ph);
      want.z += breeze * 0.07 * Math.sin(t * 3.1 + ph * 1.7);
      // never more than about 17 degrees from hanging straight down
      const off = _v4.copy(want).sub(down).projectOnPlane(down);
      if (off.length() > 0.3) off.setLength(0.3);
      // the goal is kept out of the sweater first, and only then smoothed toward: pushing the
      // smoothed cord out every frame while the smoothing pulls it back in is what jitters
      const goal = c.goal || (c.goal = new THREE.Vector3());
      goal.copy(down).add(off).setLength(c.len).add(piv);
      for (let k = 0; k < 4; k++) {
        goal.sub(piv).setLength(c.len).add(piv);
        if (H.bounds) {
          for (const f of [0.2, 0.4, 0.6, 0.8, 1]) {
            const q = _v6.copy(goal).sub(piv).multiplyScalar(f).add(piv).applyMatrix4(toTorso);
            if (pushOut(q, H.bounds)) goal.copy(q.applyMatrix4(fromTorso).sub(piv).setLength(c.len).add(piv));
          }
        }
      }
      // still through the sweater (pressed in from two sides at once, as when lying on the road):
      // swing it step by step toward pointing straight away from the body until it is clear
      if (H.bounds && cordInside({ tip: goal, len: c.len }, piv, toTorso, H.bounds)) {
        const away = _v6.copy(piv).applyMatrix4(toTorso).setY(0).normalize().transformDirection(fromTorso);
        const start = _v7.copy(goal).sub(piv).normalize();
        for (let s = 0.1; s <= 1.001; s += 0.1) {
          goal.copy(start).lerp(away, s).setLength(c.len).add(piv);
          if (!cordInside({ tip: goal, len: c.len }, piv, toTorso, H.bounds)) break;
        }
      }
      if (restart || !c.live) c.tip.copy(goal);
      else c.tip.lerp(goal, ease).sub(piv).setLength(c.len).add(piv);
      c.live = true;
      // turn the cord (it hangs down -Y from its pivot in the head's frame) toward its tip
      const dir = _v6.copy(c.tip).sub(piv).normalize().applyQuaternion(headRotInv);
      const q = _q3.setFromUnitVectors(_v7.set(0, -1, 0), dir);
      for (let i = c.from; i < c.to; i++) {
        _v7.set(H.rest[i * 3] - c.at.x, H.rest[i * 3 + 1] - c.at.y, H.rest[i * 3 + 2] - c.at.z).applyQuaternion(q).add(c.at);
        pa.setXYZ(i, _v7.x, _v7.y, _v7.z);
        _v7.set(H.restN[i * 3], H.restN[i * 3 + 1], H.restN[i * 3 + 2]).applyQuaternion(q);
        na.setXYZ(i, _v7.x, _v7.y, _v7.z);
      }
    });
    pa.needsUpdate = true;
    na.needsUpdate = true;
  }

  spinWheels(dist) {
    for (const w of this.wheels) w.rotation.x -= dist / 0.028;
  }

  // p: { crouch, turn, pushPhase, pitch, roll, yaw, lift, tuck, arms, air, land, time, speed, lamp }
  pose(p) {
    const j = this.j, d = this.d;
    const beta = p.turn * 1.2;
    const F = j.F.set(Math.cos(beta), 0, -Math.sin(beta));
    const Lf = j.Lf.set(-Math.sin(beta), 0, -Math.cos(beta));
    const S = j.S.copy(Lf).negate(); // legs: limb +Z here, so limb +X is the front of the leg
    const c = p.crouch;
    const bob = Math.sin(p.time * 2.3) * 0.008;
    const pushing = p.pushPhase > 0 ? Math.sin(Math.PI * Math.min(1, p.pushPhase / 0.6)) : 0;

    const pelvis = j.pelvis.set(-0.03 - 0.04 * c, d.pelvisY - d.crouchDrop * c + bob - 0.06 * p.land - 0.08 * pushing * p.turn, -0.05 * p.turn);
    pelvis.addScaledVector(F, -0.05 * c);
    const spine = j.spine.copy(UP).addScaledVector(F, d.lean + 0.38 * c + 0.1 * p.air).normalize();
    const chest = j.chest.copy(pelvis).addScaledVector(spine, d.chest);
    const hipL = j.hipL.copy(pelvis).addScaledVector(Lf, d.hipW).addScaledVector(spine, -0.02);
    const hipR = j.hipR.copy(pelvis).addScaledVector(Lf, -d.hipW).addScaledVector(spine, -0.02);

    const lift = p.lift * 0.27 + p.tuck * 0.05;
    const sp = Math.sin(p.pitch), cp = Math.cos(p.pitch);
    const footL = j.footL.set(0, DECK_Y + sp * 0.17 + lift, -0.17 * cp);
    const footR = j.footR.set(0, DECK_Y - sp * 0.2 + lift, 0.2 * cp);
    if (p.pushPhase > 0) pushFoot(p.pushPhase, footR, d.k);
    const ankL = j.ankL.copy(footL); ankL.y += 0.07;
    const ankR = j.ankR.copy(footR); ankR.y += 0.07;
    const poleL = j.tmp.copy(F).addScaledVector(Lf, 0.3);
    ik(hipL, ankL, poleL, this.L1, this.L2, j.kneeL, ankL);
    const poleR = j.tmp.copy(F).addScaledVector(Lf, -0.3);
    ik(hipR, ankR, poleR, this.L1, this.L2, j.kneeR, ankR);
    placeBone(this.thighL, hipL, j.kneeL, S, 'z');
    placeBone(this.shinL, j.kneeL, ankL, S, 'z');
    placeBone(this.thighR, hipR, j.kneeR, S, 'z');
    placeBone(this.shinR, j.kneeR, ankR, S, 'z');
    this.footL.position.set(ankL.x, ankL.y - 0.07, ankL.z);
    this.footR.position.set(ankR.x, ankR.y - 0.07, ankR.z);
    this.footL.rotation.set(0, 0.45 + p.turn * 1.0, 0);
    this.footR.rotation.set(0, -0.1 + (p.pushPhase > 0 ? 1.3 : 0) * p.turn, 0);

    // torso frame: at the pelvis, +Y up the spine, +X out of the chest
    _y.copy(spine);
    _x.copy(F).addScaledVector(spine, -F.dot(spine)).normalize();
    _z.crossVectors(_x, _y);
    this.torso.position.copy(pelvis);
    this.torso.quaternion.setFromRotationMatrix(_mat.makeBasis(_x, _y, _z));

    // arms (sizes scale with arm length, ka = 1 for the default arms)
    const ka = d.ka;
    const shL = j.shL.copy(chest).addScaledVector(Lf, d.shW).addScaledVector(spine, -d.shDrop);
    const shR = j.shR.copy(chest).addScaledVector(Lf, -d.shW).addScaledVector(spine, -d.shDrop);
    const wide = p.arms;
    const swing = Math.sin(p.pushPhase * TAU) * 0.2 * p.turn * ka;
    const hl = j.handTL.copy(shL)
      .addScaledVector(spine, (-0.5 + 0.26 * wide + 0.12 * p.air) * ka)
      .addScaledVector(Lf, (0.14 + 0.3 * wide) * ka)
      .addScaledVector(F, (0.08 + 0.06 * wide) * ka);
    hl.z += swing;
    const hr = j.handTR.copy(shR)
      .addScaledVector(spine, (-0.5 + 0.26 * wide + 0.12 * p.air) * ka)
      .addScaledVector(Lf, (-0.14 - 0.3 * wide) * ka)
      .addScaledVector(F, (0.06 + 0.04 * wide) * ka);
    hr.z -= swing;
    // a look can reach its arms further out in the air (look.airArms; none by default, so the
    // pose matches the game's skater exactly): up the spine, out to the side, forward, per hand
    const aa = this.look.airArms;
    if (aa && p.air > 0) {
      const k = p.air * ka;
      hl.addScaledVector(spine, aa.up[0] * k).addScaledVector(Lf, aa.out[0] * k).addScaledVector(F, aa.fwd[0] * k);
      hr.addScaledVector(spine, aa.up[1] * k).addScaledVector(Lf, -aa.out[1] * k).addScaledVector(F, aa.fwd[1] * k);
    }
    const elbowPole = j.tmp.copy(F).multiplyScalar(-1).addScaledVector(spine, -0.6);
    ik(shL, hl, elbowPole, this.A1, this.A2, j.elL, j.wrL);
    ik(shR, hr, elbowPole, this.A1, this.A2, j.elR, j.wrR);
    placeBone(this.upperArmL, shL, j.elL, F);
    placeBone(this.foreArmL, j.elL, j.wrL, F);
    placeBone(this.upperArmR, shR, j.elR, F);
    placeBone(this.foreArmR, j.elR, j.wrR, F);

    // head looks down the direction of travel
    const head = j.head.copy(chest).addScaledVector(spine, d.headOff);
    this.head.position.copy(head);
    const look = v().set(0, -0.12 - 0.1 * c, -1).addScaledVector(F, 0.3).normalize();
    const z = look.clone().negate();
    const x = v().crossVectors(spine, z).normalize();
    const y = v().crossVectors(z, x);
    this.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));

    // board
    this.boardPivot.rotation.set(p.pitch, p.yaw, p.roll, 'YZX');
    this.boardPivot.position.set(0, PIVOT_Y + p.lift * 0.08, 0);
    this.fitShoe(this.footL);
    this.fitShoe(this.footR);
    if (this.hangers) this.swingHangers(p);

    this.lamp.intensity = p.lamp;
    this.lens.material.emissiveIntensity = p.lamp > 0.1 ? 3 : 0;
    const show = Math.min(1, p.lamp / 6);
    this.lampBox.visible = this.lens.visible = show > 0.01;
    this.lampBox.scale.setScalar(Math.max(0.01, show));
    this.lens.scale.setScalar(Math.max(0.01, show));
  }
}
