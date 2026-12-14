// 6 · Vinyl: a glossy collectible toy. A smooth pill-shaped head with painted eyes and mouth and
// no nose or ears; clothes sculpted as hard shells with crisp grooves; visible toy joints
// (cut lines at the shoulders, wrists and waist, grey ball joints at the elbows and knees);
// C-shaped grip hands; a beanie with sculpted ribs; one-piece moulded shoes.
import { C, BOARD, P, THREE, TAU } from './common.js';

const JOINT = '#8c929c', GROOVE = '#7a5410';
const blob = (r, s, pos, color, rot, w = 18) => P.at(P.paint(new THREE.SphereGeometry(r, w, Math.round(w * 0.75)).scale(...s), color), pos, rot);
const groove = (r, y, color, sx = 1, sz = 1) => P.at(P.paint(new THREE.TorusGeometry(r, 0.004, 5, 28).rotateX(Math.PI / 2).scale(sx, 1, sz), color), [0, y, 0]);

// beanie with sculpted ribs: a lathe whose radius ripples round the dome
function ribbedDome(R, color) {
  const g = new THREE.SphereGeometry(R, 40, 12, 0, TAU, 0, Math.PI * 0.52);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), a = Math.atan2(z, x);
    const k = 1 + 0.025 * Math.cos(a * 20);
    p.setXYZ(i, x * k, p.getY(i), z * k);
  }
  g.computeVertexNormals();
  return P.paint(g, color);
}

export default {
  id: 6,
  name: 'Vinyl',
  blurb: 'Glossy vinyl toy: pill head with painted eyes, hard sculpted clothes with grooves, toy ball joints, grip hands, ribbed beanie.',
  dims: {},
  style: { kind: 'physical', rough: 0.35, clearcoat: 0.8 },
  board: BOARD,
  build({ d }) {
    const L = d.chest, R = d.headR, s = L / 0.48;
    const ring = (y, rx, rz, c) => ({ y: y * s, rx, rz, c });
    const torso = [
      blob(0.15, [0.95, 0.76, 1.2], [0, -0.01, 0], C.pants),
      groove(0.148, 0.045, C.pantsD, 0.95, 1.2),          // the waist cut where the toy twists
      P.loft([
        ring(0.05, 0, 0, C.hood), ring(0.051, 0.155, 0.185, C.hood), ring(0.09, 0.162, 0.192, C.hood), ring(0.25, 0.158, 0.19, C.hood),
        ring(0.38, 0.17, 0.2, C.hood), ring(0.46, 0.15, 0.178, C.hood), ring(0.51, 0.09, 0.105, C.hood), ring(0.535, 0, 0, C.hood),
      ], { segs: 28, sq: 2.4 }),
      groove(0.164, 0.095 * s, GROOVE, 0.99, 1.17),        // hem line
      ...[1, -1].map((z) => blob(0.07, [1, 1, 1], [0, L - d.shDrop, z * d.shW], C.hood)),
      P.neck({ d, r: 0.05, color: C.skin }),
      // hood as a hard sculpted cowl, with a groove where it meets the back
      blob(0.11, [0.62, 0.8, 1.3], [-0.12, L - 0.01, 0], C.hood, [0, 0, 0.2]),
      P.at(P.paint(new THREE.TorusGeometry(0.078, 0.03, 10, 28), C.hood), [0, L + 0.035, 0], [Math.PI / 2, 0, 0]),
      P.at(P.paint(new THREE.TorusGeometry(0.11, 0.004, 5, 28, Math.PI), GROOVE), [-0.1, L - 0.02, 0], [0, Math.PI / 2, -Math.PI / 2 + 0.25]),
      // pocket: a raised panel with a groove round it
      blob(0.1, [0.18, 0.5, 1.2], [0.155, 0.17, 0], C.hood),
      P.at(P.paint(new THREE.TorusGeometry(0.1, 0.0035, 5, 30).scale(1.2, 0.5, 1), GROOVE), [0.172, 0.17, 0], [0, Math.PI / 2, 0]),
    ];

    // head: a glossy pill, painted eyes with a shine, a painted mouth, no nose or ears
    const head = [P.paint(new THREE.CapsuleGeometry(R * 0.86, R * 0.36, 10, 28), C.skin)];
    for (const x of [1, -1]) {
      head.push(blob(R * 0.13, [0.9, 1.2, 0.18], [x * R * 0.34, -R * 0.06, -R * 0.85], C.dark, [0, -x * 0.42, 0]));
      head.push(blob(R * 0.04, [1, 1, 0.3], [x * R * 0.3 + R * 0.03, R * 0.0, -R * 0.885], C.white, [0, -x * 0.42, 0]));
      head.push(blob(R * 0.12, [1, 0.6, 0.15], [x * R * 0.55, -R * 0.32, -R * 0.68], C.blush, [0, -x * 0.7, 0]));
    }
    head.push(P.at(P.paint(new THREE.TorusGeometry(R * 0.12, R * 0.022, 5, 12, Math.PI).rotateZ(Math.PI), C.mouth), [0, -R * 0.38, -R * 0.86], [-0.35, 0, 0]));
    const ly = R * 0.3, tilt = -0.12;
    head.push(P.at(ribbedDome(R * 1.0, C.hat), [0, ly, 0], [tilt, 0, 0]));
    head.push(P.at(P.paint(new THREE.CylinderGeometry(R * 1.04, R * 1.05, R * 0.34, 32), C.hatD), [0, ly + R * 0.03, 0], [tilt, 0, 0]));
    head.push(P.at(P.sphere(R * 0.26, C.pom, 18, 14), [0, ly + R * 1.04, R * 0.12]));

    // arms: hard sleeves with a groove at the cuff; a ball joint at the elbow; grip hands
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [
      P.boneLoft(A1, [[0, 0.064, 0.064, 0, 0, C.hood], [1, 0.058, 0.058, 0, 0, C.hood]], { segs: 18 }),
      groove(0.066, A1 / 2 - 0.08, GROOVE),
    ];
    const foreArm = [
      P.at(P.sphere(0.05, JOINT, 16, 12), [0, A2 / 2, 0]),
      P.boneLoft(A2, [[0.1, 0.054, 0.054, 0, 0, C.hood], [0.8, 0.054, 0.054, 0, 0, C.hood], [0.801, 0.05, 0.05, 0, 0, C.hoodD], [0.92, 0.05, 0.05, 0, 0, C.hoodD]], { segs: 18, capTop: 2 }),
      // grip hand: a C round an empty fist, and a thumb
      P.at(P.paint(new THREE.TorusGeometry(0.03, 0.02, 10, 18, Math.PI * 1.55).rotateY(Math.PI / 2), C.skin), [0.01, -A2 / 2 - 0.045, 0], [0, 0, 0]),
      blob(0.032, [0.9, 1.1, 0.95], [-0.01, -A2 / 2 - 0.03, 0], C.skin),
    ];

    // legs: hard trouser shells, a grey ball joint at the knee, a flared moulded hem
    const L1 = d.L1, L2 = d.L2;
    const thigh = [P.boneLoft(L1, [[0, 0.092, 0.094, 0, 0, C.pants], [1, 0.076, 0.078, 0.006, 0, C.pants]], { segs: 20 })];
    const shin = [
      P.at(P.sphere(0.07, JOINT, 18, 14), [0, L2 / 2, 0]),
      P.boneLoft(L2, [[0.1, 0.074, 0.076, 0, 0, C.pants], [0.8, 0.076, 0.076, 0, 0, C.pants], [1.0, 0.088, 0.088, 0, 0, C.pants]], { segs: 20, capTop: 2, capBot: 1 }),
      groove(0.08, L2 / 2 - 0.85 * L2, C.pantsD),
    ];

    // one-piece moulded shoe: sole and upper as one smooth form, a groove for the sole line
    const shoe = [
      P.paint(new THREE.CapsuleGeometry(0.06, 0.17, 8, 20).rotateZ(-Math.PI / 2).scale(1, 0.34, 1).translate(0.03, 0.02, 0), C.sole),
      P.paint(new THREE.CapsuleGeometry(0.056, 0.15, 8, 20).rotateZ(-Math.PI / 2).scale(1, 0.9, 0.98).translate(0.035, 0.06, 0), C.shoe),
      blob(0.056, [1.05, 0.68, 1.0], [0.13, 0.045, 0], C.shoe),
      P.at(P.paint(new THREE.CapsuleGeometry(0.056, 0.03, 8, 20), C.shoe), [-0.015, 0.105, 0]),
      P.at(P.paint(new THREE.TorusGeometry(0.03, 0.004, 5, 16).scale(1.3, 1, 1), '#c9c3b8'), [0.07, 0.112, 0], [Math.PI / 2, 0, 0]),
    ];
    return { torso, head, headGloss: [], lamp: [R * 0.58, -R * 0.98], upperArm, foreArm, thigh, shin, shoe };
  },
};
