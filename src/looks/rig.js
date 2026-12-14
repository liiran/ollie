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
      const gl = geo(s.L), gr = s.R === s.L ? gl : geo(s.R);
      this[name + 'L'] = mesh(gl);
      this[name + 'R'] = mesh(gr);
    }
    this.body.add(this.thighL, this.thighR, this.shinL, this.shinR, this.upperArmL, this.upperArmR,
      this.foreArmL, this.foreArmR, this.footL, this.footR);

    // head, with the headlamp the pipe needs
    this.head = new THREE.Group();
    this.body.add(this.head);
    const R = d.headR;
    const [ly, lz] = parts.lamp || [R * 0.53, -R * 0.99];
    this.head.add(mesh(parts.head));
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

  spinWheels(dist) {
    for (const w of this.wheels) w.rotation.x -= dist / 0.028;
  }

  // p: { crouch, turn, pushPhase, pitch, roll, yaw, lift, tuck, arms, air, land, time, lamp }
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

    this.lamp.intensity = p.lamp;
    this.lens.material.emissiveIntensity = p.lamp > 0.1 ? 3 : 0;
    const show = Math.min(1, p.lamp / 6);
    this.lampBox.visible = this.lens.visible = show > 0.01;
    this.lampBox.scale.setScalar(Math.max(0.01, show));
    this.lens.scale.setScalar(Math.max(0.01, show));
  }
}
