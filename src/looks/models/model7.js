// 7 · Chunky: a modern stylized hero. An oversized boxy hoodie with dropped shoulders, a big hood
// and a printed wheel logo on the chest; wide skate pants that pile up in thick folds over big
// puffy shoes (fat tongue, chunky laces, tread on the sole); short sausage fingers and a thumb;
// a soft squared head with a strong nose and a slouchy beanie that flops back. A light rim
// round the edges.
import { C, BOARD, P, THREE, roll } from './common.js';

const F = P.fab;
const FLEECE = 3, CANVAS = 5, RIB = 2;
const blob = (r, s, pos, color, rot, w = 16) => P.at(P.paint(new THREE.SphereGeometry(r, w, Math.round(w * 0.75)).scale(...s), color), pos, rot);
const cap = (r, len, pos, rot, color) => P.at(P.paint(new THREE.CapsuleGeometry(r, len, 3, 10), color), pos, rot);

// Chunky's own head (a soft squared head, small far-set eyes, a strong nose), without a hat, in the
// head frame. Shared with the outfit model, which wears different clothes on the same body.
export function chunkyFace(R) {
  const head = [P.paint(P.loft([
    { y: -R * 0.95, rx: 0, rz: 0, c: C.skin }, { y: -R * 0.9, rx: R * 0.55, rz: R * 0.62, c: C.skin }, { y: -R * 0.6, rx: R * 0.95, rz: R * 0.98, c: C.skin },
    { y: R * 0.2, rx: R * 1.0, rz: R * 1.0, c: C.skin }, { y: R * 0.75, rx: R * 0.85, rz: R * 0.85, c: C.skin }, { y: R * 0.98, rx: 0, rz: 0, c: C.skin },
  ], { segs: 26, sq: 2.6 }).rotateY(Math.PI / 2), C.skin)];
  for (const x of [1, -1]) {
    head.push(cap(R * 0.07, R * 0.08, [x * R * 0.4, -R * 0.02, -R * 0.96], undefined, C.dark));
    head.push(cap(R * 0.045, R * 0.26, [x * R * 0.4, R * 0.24, -R * 0.95], [0, -x * 0.25, Math.PI / 2 + x * 0.18], C.hair));
    head.push(blob(R * 0.22, [0.42, 0.95, 0.75], [x * R * 1.0, -R * 0.12, R * 0.05], C.skinD));
  }
  head.push(blob(R * 0.17, [0.95, 0.85, 1.2], [0, -R * 0.26, -R * 1.0], C.skinD));
  head.push(cap(R * 0.04, R * 0.22, [0, -R * 0.56, -R * 0.93], [0, 0, Math.PI / 2], C.mouth));
  return head;
}

// Chunky's hand at the end of the forearm (forearm bone frame): a palm, four short fingers, a thumb.
export function chunkyHand(A2) {
  return [
    blob(0.044, [0.7, 0.95, 1.0], [0, -A2 / 2 - 0.035, 0], C.skin),
    ...[-0.028, -0.009, 0.01, 0.029].map((z) => cap(0.014, 0.024, [0.018, -A2 / 2 - 0.08, z], [0, 0, 0.5], C.skin)),
    cap(0.016, 0.026, [0.04, -A2 / 2 - 0.025, 0.03], [0.4, 0, 0.8], C.skin),
  ];
}

export default {
  id: 7,
  name: 'Chunky',
  blurb: 'Chunky modern stylized: boxy oversized hoodie with a printed logo, wide pants piling over big puffy shoes, slouch beanie.',
  dims: {},
  style: { kind: 'standard', rough: 0.8, rim: 0.35 },
  board: BOARD,
  build({ d }) {
    const L = d.chest, R = d.headR, s = L / 0.48;
    const fl = F(C.hood, FLEECE), flD = F(C.hoodD, FLEECE), rib = F(C.hoodD, RIB);
    const ring = (y, rx, rz, c, ox = 0) => ({ y: y * s, rx, rz, c, ox });
    const torso = [
      blob(0.16, [0.95, 0.78, 1.22], [0, -0.01, 0], C.pants),
      // boxy, square-cornered body that hangs low with a ribbed band
      P.loft([
        ring(-0.03, 0.172, 0.21, rib), ring(0.03, 0.172, 0.21, rib), ring(0.031, 0.184, 0.222, fl),
        ring(0.25, 0.184, 0.222, fl), ring(0.4, 0.184, 0.222, fl), ring(0.46, 0.16, 0.2, fl), ring(0.5, 0.11, 0.13, fl),
      ], { segs: 28, sq: 3.2, capBot: 2, capTop: 2, capH: 0.3 }),
      ...[1, -1].map((z) => blob(0.08, [1, 0.95, 1], [0, L - d.shDrop - 0.01, z * (d.shW + 0.005)], fl)),
      P.neck({ d, r: 0.058, color: C.skin }),
      // a big hood bunched behind the neck
      blob(0.13, [0.7, 0.85, 1.35], [-0.13, L + 0.015, 0], flD, [0, 0, 0.2]),
      P.at(P.paint(new THREE.TorusGeometry(0.085, 0.042, 10, 24), flD), [0, L + 0.03, 0], [Math.PI / 2, 0, 0]),
      // printed logo: a white wheel with a red hub, on the chest
      P.at(P.paint(new THREE.TorusGeometry(0.042, 0.011, 6, 24), C.white).rotateY(Math.PI / 2), [0.187, 0.25 * s, 0]),
      P.at(P.paint(new THREE.CylinderGeometry(0.018, 0.018, 0.004, 16).rotateZ(Math.PI / 2), C.hat), [0.187, 0.25 * s, 0]),
      ...[0, 1, 2].map((i) => P.at(P.box(0.003, 0.07, 0.006, C.white), [0.188, 0.25 * s, 0], [(i * Math.PI) / 3, 0, 0])),
      // pocket and fat flat strings
      blob(0.11, [0.16, 0.48, 1.25], [0.182, 0.12, 0], fl),
      ...[1, -1].map((z) => cap(0.011, 0.08, [0.19, L - 0.075, z * 0.045], [0, 0, 0.08], C.white)),
    ];

    // head: Chunky's face under a chunky slouch beanie
    const head = chunkyFace(R);
    // slouch beanie: a cuff, then a tall soft crown that falls back
    const ly = R * 0.3, tilt = -0.12;
    head.push(P.at(P.paint(new THREE.CylinderGeometry(R * 1.12, R * 1.12, R * 0.42, 28), F(C.hatD, RIB)), [0, ly + R * 0.02, 0], [tilt, 0, 0]));
    head.push(P.at(P.paint(P.loft([
      { y: 0, rx: R * 1.08, rz: R * 1.08, c: F(C.hat, RIB) }, { y: R * 0.5, rx: R * 1.08, rz: R * 1.06, oz: R * 0.06, c: F(C.hat, RIB) },
      { y: R * 0.9, rx: R * 0.95, rz: R * 0.95, oz: R * 0.25, c: F(C.hat, RIB) }, { y: R * 1.1, rx: R * 0.7, rz: R * 0.72, oz: R * 0.5, c: F(C.hat, RIB) },
      { y: R * 1.12, rx: 0, rz: 0, oz: R * 0.6, c: F(C.hat, RIB) },
    ], { segs: 26 }), F(C.hat, RIB)), [0, ly + R * 0.2, 0], [tilt - 0.15, 0, 0]));

    // arms: wide sleeves with a pushed-up gather; short sausage fingers and a thumb
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [P.boneLoft(A1, [[0, 0.075, 0.075, 0, 0, fl], [1, 0.07, 0.07, 0, 0, fl]], { segs: 18 })];
    const foreArm = [
      P.boneLoft(A2, [[0, 0.07, 0.07, 0, 0, fl], [0.6, 0.072, 0.072, 0, 0, fl], [0.78, 0.06, 0.06, 0, 0, fl], [0.781, 0.05, 0.05, 0, 0, rib], [0.9, 0.048, 0.048, 0, 0, rib]], { segs: 18, capBot: 1 }),
      roll(0.07, 0.016, A2 / 2 - 0.62 * A2, flD),
      ...chunkyHand(A2),
    ];

    // wide pants: straight and loose to the knee, then a big pile of folds over the shoe
    const L1 = d.L1, L2 = d.L2;
    const pt = F(C.pants, CANVAS);
    const thigh = [P.boneLoft(L1, [[0, 0.115, 0.12, -0.004, 0, pt], [0.5, 0.11, 0.115, 0, 0, pt], [1, 0.1, 0.104, 0.008, 0, pt]], { segs: 20 })];
    const shin = [
      P.boneLoft(L2, [[0, 0.1, 0.104, 0.008, 0, pt], [0.5, 0.1, 0.104, 0, 0, pt], [0.75, 0.105, 0.108, 0, 0, pt], [1.02, 0.11, 0.11, 0, 0, pt]], { segs: 20, capBot: 1 }),
      roll(0.104, 0.024, L2 / 2 - 0.62 * L2, pt, { phase: 0.2, sx: 1.05 }),
      roll(0.108, 0.026, L2 / 2 - 0.76 * L2, pt, { phase: 1.4, sz: 1.04 }),
      roll(0.11, 0.026, L2 / 2 - 0.9 * L2, pt, { phase: 2.3 }),
    ];

    // big puffy shoes: thick sole with tread, a fat tongue, chunky laces, a padded collar
    const shoe = [
      P.paint(new THREE.CapsuleGeometry(0.07, 0.17, 4, 18).rotateZ(-Math.PI / 2).scale(1, 0.4, 1.0).translate(0.03, 0.026, 0), C.sole),
      ...[-0.04, 0, 0.04, 0.08, 0.12].map((x) => P.at(P.box(0.01, 0.008, 0.13, '#a92c26'), [x, 0.003, 0])),
      P.paint(new THREE.CapsuleGeometry(0.064, 0.15, 4, 18).rotateZ(-Math.PI / 2).scale(1, 0.85, 1.0).translate(0.035, 0.075, 0), C.shoe),
      blob(0.064, [1.05, 0.66, 1.03], [0.135, 0.06, 0], C.shoe),
      blob(0.07, [0.48, 0.95, 0.66], [0.015, 0.13, 0], C.shoe, [0, 0, -0.3]),
      P.at(P.paint(new THREE.TorusGeometry(0.058, 0.022, 8, 20).rotateX(Math.PI / 2), C.shoe), [-0.03, 0.128, 0]),
      ...[0.05, 0.085].map((x) => cap(0.01, 0.07, [x, 0.13 - (x - 0.05) * 0.4, 0], [Math.PI / 2, 0, -0.3], C.sole)),
    ];
    return { torso, head, lamp: [R * 0.62, -R * 1.08], upperArm, foreArm, thigh, shin, shoe };
  },
};
