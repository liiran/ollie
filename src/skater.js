// The skater: a board and a character built from simple shapes. Limbs are placed every
// frame from joint positions (two-bone IK for legs and arms), so poses are just numbers.
//
// Local frame: +Y up, -Z = direction of travel (the nose of the board), +X = right.
// Regular stance: left foot at the nose, body facing +X (the toe side).
import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const TAU = Math.PI * 2;
export const DECK_Y = 0.122;
const PIVOT_Y = 0.09;

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.7, ...extra });
}

function buildBoard() {
  const g = new THREE.Group();
  const w = 0.105, l = 0.4;
  const shape = new THREE.Shape();
  shape.moveTo(-w, -(l - w));
  shape.lineTo(-w, l - w);
  shape.absarc(0, l - w, w, Math.PI, 0, true);
  shape.lineTo(w, -(l - w));
  shape.absarc(0, -(l - w), w, 0, -Math.PI, true);
  const deck = new THREE.ExtrudeGeometry(shape, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: 10 });
  // colour: grip on top, graphic underneath, wood on the sides
  const pos = deck.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const grip = new THREE.Color('#26272b'), graphic = new THREE.Color('#e84f7c'), wood = new THREE.Color('#d9b47c');
  const sideGroup = deck.groups[1];
  for (let i = 0; i < pos.count; i++) {
    const isSide = sideGroup && i >= sideGroup.start && i < sideGroup.start + sideGroup.count;
    const c = isSide ? wood : pos.getZ(i) > 0.008 ? grip : graphic;
    colors.set([c.r, c.g, c.b], i * 3);
  }
  deck.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  deck.rotateX(-Math.PI / 2);
  // kick the tails up
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getZ(i);
    const az = Math.abs(z);
    if (az > 0.27) pos.setY(i, pos.getY(i) + (az - 0.27) * 0.42);
  }
  deck.computeVertexNormals();
  const deckMesh = new THREE.Mesh(deck, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  deckMesh.position.y = 0.1;
  deckMesh.castShadow = true;
  g.add(deckMesh);

  const metal = std('#c7ccd3', { metalness: 0.7, roughness: 0.35 });
  const wheelMat = std('#f3e6c6', { roughness: 0.5 });
  const wheels = [];
  for (const z of [-0.235, 0.235]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.014, 0.085), metal);
    base.position.set(0, 0.093, z);
    const hanger = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.026, 0.032), metal);
    hanger.position.set(0, 0.058, z);
    const king = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.04, 6), metal);
    king.position.set(0, 0.075, z);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.21, 6), metal);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.028, z);
    for (const m of [base, hanger, king, axle]) { m.castShadow = true; g.add(m); }
    for (const x of [-0.088, 0.088]) {
      const wg = new THREE.Group();
      wg.position.set(x, 0.028, z);
      const wm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.032, 14), wheelMat);
      wm.rotation.z = Math.PI / 2;
      wm.castShadow = true;
      wg.add(wm);
      g.add(wg);
      wheels.push(wg);
    }
  }
  return { group: g, wheels };
}

function makeShoe(M) {
  const g = new THREE.Group();
  const upper = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.075, 0.105), M.shoe);
  upper.position.set(0.03, 0.05, 0);
  const sole = new THREE.Mesh(new THREE.BoxGeometry(0.275, 0.025, 0.112), M.sole);
  sole.position.set(0.03, 0.012, 0);
  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), M.shoe);
  toe.scale.set(1, 0.75, 1);
  toe.position.set(0.15, 0.04, 0);
  for (const m of [upper, sole, toe]) { m.castShadow = true; g.add(m); }
  return g;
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

function placeBone(mesh, a, b) {
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  const d = v().subVectors(b, a);
  if (d.lengthSq() > 1e-8) mesh.quaternion.setFromUnitVectors(UP, d.normalize());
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
function pushFoot(phase, out) {
  for (let i = 0; i < PUSH_KEYS.length - 1; i++) {
    const a = PUSH_KEYS[i], b = PUSH_KEYS[i + 1];
    if (phase >= a[0] && phase <= b[0]) {
      let t = (phase - a[0]) / (b[0] - a[0]);
      t = t * t * (3 - 2 * t);
      return out.set(a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t);
    }
  }
  return out.set(0, DECK_Y, 0.2);
}

export class Skater {
  constructor() {
    this.root = new THREE.Group();
    this.root.name = 'skater';
    this.spinner = new THREE.Group();
    this.root.add(this.spinner);
    this.boardPivot = new THREE.Group();
    this.boardPivot.position.y = PIVOT_Y;
    this.spinner.add(this.boardPivot);
    const { group: board, wheels } = buildBoard();
    board.position.y = -PIVOT_Y;
    this.boardPivot.add(board);
    this.wheels = wheels;

    this.body = new THREE.Group();
    this.spinner.add(this.body);
    const M = {
      hoodie: std('#f2ad2f'), hoodieDark: std('#d99520'), pants: std('#2e416f'), skin: std('#e8b18b'),
      shoe: std('#f3efe6'), sole: std('#cf3b33'), beanie: std('#d43c33'), dark: std('#1d1f24'),
    };
    const add = (geo, mat) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      this.body.add(m);
      return m;
    };
    const capsule = (r, len, mat) => add(new THREE.CapsuleGeometry(r, Math.max(0.01, len - 2 * r), 4, 10), mat);
    this.L1 = 0.43; this.L2 = 0.43; this.A1 = 0.28; this.A2 = 0.27;
    this.thighL = capsule(0.08, this.L1, M.pants);
    this.thighR = capsule(0.08, this.L1, M.pants);
    this.shinL = capsule(0.068, this.L2, M.pants);
    this.shinR = capsule(0.068, this.L2, M.pants);
    this.pelvisMesh = add(new THREE.SphereGeometry(0.16, 14, 10), M.pants);
    this.pelvisMesh.scale.set(1, 0.8, 1.15);
    this.torso = capsule(0.175, 0.5, M.hoodie);
    this.hood = add(new THREE.SphereGeometry(0.12, 12, 8), M.hoodieDark);
    this.hood.scale.set(1, 0.55, 1.2);
    this.upperArmL = capsule(0.058, this.A1, M.hoodie);
    this.upperArmR = capsule(0.058, this.A1, M.hoodie);
    this.foreArmL = capsule(0.05, this.A2, M.hoodie);
    this.foreArmR = capsule(0.05, this.A2, M.hoodie);
    this.handL = add(new THREE.SphereGeometry(0.048, 10, 8), M.skin);
    this.handR = add(new THREE.SphereGeometry(0.048, 10, 8), M.skin);
    this.neck = capsule(0.055, 0.14, M.skin);
    this.footL = makeShoe(M);
    this.footR = makeShoe(M);
    this.body.add(this.footL, this.footR);

    this.head = new THREE.Group();
    this.body.add(this.head);
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.16, 18, 14), M.skin);
    headMesh.castShadow = true;
    const beanie = new THREE.Mesh(new THREE.SphereGeometry(0.168, 18, 10, 0, TAU, 0, Math.PI * 0.5), M.beanie);
    beanie.position.y = 0.02;
    beanie.rotation.x = -0.12;
    beanie.castShadow = true;
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.172, 0.172, 0.055, 18, 1, true), M.beanie);
    cuff.position.y = 0.02;
    cuff.rotation.x = -0.12;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), std('#f6f1e9'));
    pom.position.set(0, 0.2, 0.02);
    const eyeGeo = new THREE.SphereGeometry(0.018, 8, 6);
    const eyeL = new THREE.Mesh(eyeGeo, M.dark);
    eyeL.position.set(-0.055, -0.015, -0.148);
    const eyeR = eyeL.clone();
    eyeR.position.x = 0.055;
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), M.skin);
    nose.position.set(0, -0.045, -0.16);
    const lampBox = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.045, 0.04), M.dark);
    lampBox.position.set(0, 0.085, -0.158);
    this.lens = new THREE.Mesh(new THREE.CircleGeometry(0.017, 12), std('#fff6d8', { emissive: '#fff1c0', emissiveIntensity: 0 }));
    this.lens.position.set(0, 0.085, -0.179);
    this.lens.rotation.y = Math.PI;
    this.head.add(headMesh, beanie, cuff, pom, eyeL, eyeR, nose, lampBox, this.lens);
    this.lamp = new THREE.SpotLight('#fff3dc', 0, 32, 0.5, 0.6, 1.3);
    this.lamp.position.set(0, 0.09, -0.18);
    this.lamp.target.position.set(0, -1.4, -8);
    this.head.add(this.lamp, this.lamp.target);

    // scratch
    this.j = {};
    for (const k of ['pelvis', 'chest', 'hipL', 'hipR', 'kneeL', 'kneeR', 'ankL', 'ankR', 'footL', 'footR',
      'shL', 'shR', 'elL', 'elR', 'wrL', 'wrR', 'handTL', 'handTR', 'head', 'F', 'Lf', 'spine', 'tmp']) this.j[k] = v();
  }

  spinWheels(dist) {
    for (const w of this.wheels) w.rotation.x -= dist / 0.028;
  }

  // p: { crouch, turn, pushPhase, pitch, roll, yaw, lift, tuck, arms, air, land, time, lamp, look }
  pose(p) {
    const j = this.j;
    const beta = p.turn * 1.2;
    const F = j.F.set(Math.cos(beta), 0, -Math.sin(beta));
    const Lf = j.Lf.set(-Math.sin(beta), 0, -Math.cos(beta));
    const c = p.crouch;
    const bob = Math.sin(p.time * 2.3) * 0.008;
    const pushing = p.pushPhase > 0 ? Math.sin(Math.PI * Math.min(1, p.pushPhase / 0.6)) : 0;

    const pelvis = j.pelvis.set(-0.03 - 0.04 * c, 0.97 - 0.31 * c + bob - 0.06 * p.land - 0.08 * pushing * p.turn, -0.05 * p.turn);
    pelvis.addScaledVector(F, -0.05 * c);
    const spine = j.spine.copy(UP).addScaledVector(F, 0.1 + 0.38 * c + 0.1 * p.air).normalize();
    const chest = j.chest.copy(pelvis).addScaledVector(spine, 0.48);
    const hipL = j.hipL.copy(pelvis).addScaledVector(Lf, 0.1).addScaledVector(spine, -0.02);
    const hipR = j.hipR.copy(pelvis).addScaledVector(Lf, -0.1).addScaledVector(spine, -0.02);

    const lift = p.lift * 0.27 + p.tuck * 0.05;
    const sp = Math.sin(p.pitch), cp = Math.cos(p.pitch);
    const footL = j.footL.set(0, DECK_Y + sp * 0.17 + lift, -0.17 * cp);
    const footR = j.footR.set(0, DECK_Y - sp * 0.2 + lift, 0.2 * cp);
    if (p.pushPhase > 0) pushFoot(p.pushPhase, footR);
    const ankL = j.ankL.copy(footL); ankL.y += 0.07;
    const ankR = j.ankR.copy(footR); ankR.y += 0.07;
    const poleL = j.tmp.copy(F).addScaledVector(Lf, 0.3);
    ik(hipL, ankL, poleL, this.L1, this.L2, j.kneeL, ankL);
    const poleR = j.tmp.copy(F).addScaledVector(Lf, -0.3);
    ik(hipR, ankR, poleR, this.L1, this.L2, j.kneeR, ankR);
    placeBone(this.thighL, hipL, j.kneeL);
    placeBone(this.shinL, j.kneeL, ankL);
    placeBone(this.thighR, hipR, j.kneeR);
    placeBone(this.shinR, j.kneeR, ankR);
    this.footL.position.set(ankL.x, ankL.y - 0.07, ankL.z);
    this.footR.position.set(ankR.x, ankR.y - 0.07, ankR.z);
    this.footL.rotation.set(0, 0.45 + p.turn * 1.0, 0);
    this.footR.rotation.set(0, -0.1 + (p.pushPhase > 0 ? 1.3 : 0) * p.turn, 0);

    this.pelvisMesh.position.copy(pelvis);
    this.pelvisMesh.quaternion.setFromUnitVectors(UP, spine);
    placeBone(this.torso, j.tmp.copy(pelvis).addScaledVector(spine, 0.06), chest);
    this.hood.position.copy(chest).addScaledVector(F, -0.12).addScaledVector(spine, 0.02);
    this.hood.quaternion.setFromUnitVectors(UP, spine);

    // arms
    const shL = j.shL.copy(chest).addScaledVector(Lf, 0.21).addScaledVector(spine, -0.07);
    const shR = j.shR.copy(chest).addScaledVector(Lf, -0.21).addScaledVector(spine, -0.07);
    const wide = p.arms;
    const swing = Math.sin(p.pushPhase * TAU) * 0.2 * p.turn;
    const hl = j.handTL.copy(shL)
      .addScaledVector(spine, -0.5 + 0.26 * wide + 0.12 * p.air)
      .addScaledVector(Lf, 0.14 + 0.3 * wide)
      .addScaledVector(F, 0.08 + 0.06 * wide);
    hl.z += swing;
    const hr = j.handTR.copy(shR)
      .addScaledVector(spine, -0.5 + 0.26 * wide + 0.12 * p.air)
      .addScaledVector(Lf, -0.14 - 0.3 * wide)
      .addScaledVector(F, 0.06 + 0.04 * wide);
    hr.z -= swing;
    const elbowPole = j.tmp.copy(F).multiplyScalar(-1).addScaledVector(spine, -0.6);
    ik(shL, hl, elbowPole, this.A1, this.A2, j.elL, j.wrL);
    ik(shR, hr, elbowPole, this.A1, this.A2, j.elR, j.wrR);
    placeBone(this.upperArmL, shL, j.elL);
    placeBone(this.foreArmL, j.elL, j.wrL);
    placeBone(this.upperArmR, shR, j.elR);
    placeBone(this.foreArmR, j.elR, j.wrR);
    this.handL.position.copy(j.wrL);
    this.handR.position.copy(j.wrR);

    // head looks down the direction of travel
    const head = j.head.copy(chest).addScaledVector(spine, 0.27);
    placeBone(this.neck, j.tmp.copy(chest).addScaledVector(spine, 0.02), j.tmp.clone().copy(head).addScaledVector(spine, -0.1));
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
  }
}
