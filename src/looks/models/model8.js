// 8 · Blocky: a figure built from soft-cornered blocks. A cube head with a painted face, a block
// beanie with a turned-up band and a cube pom; a block body with a block hood and pocket;
// square-section sleeves and trouser legs with round joints at the knees and elbows; cube hands;
// block shoes with a separate sole and toe cap.
import { C, BOARD, P, THREE } from './common.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const rbox = (x, y, z, r, color, pos = [0, 0, 0], rot) => P.at(P.paint(new RoundedBoxGeometry(x, y, z, 3, r), color), pos, rot);
const ball = (r, pos, color) => P.at(P.sphere(r, color, 16, 12), pos);

// a square-section limb along the bone (bone frame), with soft corners
const blockLimb = (len, w, dz, color, y0 = len / 2, y1 = -len / 2) => rbox(w, y0 - y1, dz, Math.min(w, dz) * 0.3, color, [0, (y0 + y1) / 2, 0]);

export default {
  id: 8,
  name: 'Blocky',
  blurb: 'Built from soft-cornered blocks: cube head with a painted face, block hoodie and hood, square limbs with round joints.',
  dims: {},
  style: { kind: 'standard', rough: 0.6 },
  board: BOARD,
  build({ d }) {
    const L = d.chest, R = d.headR;
    const shY = L - d.shDrop;
    const torso = [
      rbox(0.27, 0.16, 0.34, 0.05, C.pants, [0, 0.0, 0]),
      rbox(0.3, 0.07, 0.38, 0.03, C.hoodD, [0, 0.05, 0]),                       // hem band
      rbox(0.3, L - 0.09, 0.4, 0.07, C.hood, [0, 0.07 + (L - 0.09) / 2, 0]),     // body
      ...[1, -1].map((z) => ball(0.07, [0, shY, z * d.shW], C.hood)),
      rbox(0.09, d.headOff, 0.09, 0.03, C.skin, [0, L + d.headOff / 2 - 0.04, 0]), // neck
      rbox(0.12, 0.13, 0.26, 0.04, C.hoodD, [-0.14, L - 0.02, 0], [0, 0, 0.25]),  // hood on the back
      rbox(0.22, 0.05, 0.22, 0.02, C.hoodD, [0, L + 0.03, 0]),                    // collar
      rbox(0.03, 0.12, 0.24, 0.012, C.hoodD, [0.153, 0.16, 0]),                   // pocket
      rbox(0.012, 0.1, 0.014, 0.005, C.white, [0.156, L - 0.08, 0.04]),
      rbox(0.012, 0.1, 0.014, 0.005, C.white, [0.156, L - 0.08, -0.04]),
    ];

    // head: a soft cube with a painted face (eyes, brows, mouth) and block ears
    const H = R * 1.8;
    const head = [rbox(H, H, H, R * 0.28, C.skin, [0, -R * 0.05, 0])];
    const fz = -H / 2 - R * 0.05;
    for (const x of [1, -1]) {
      head.push(rbox(R * 0.18, R * 0.26, R * 0.04, R * 0.04, C.dark, [x * R * 0.34, -R * 0.04, fz]));
      head.push(rbox(R * 0.07, R * 0.07, R * 0.02, R * 0.02, C.white, [x * R * 0.34 + R * 0.03, R * 0.04, fz - R * 0.025]));
      head.push(rbox(R * 0.3, R * 0.07, R * 0.04, R * 0.02, C.hair, [x * R * 0.36, R * 0.24, fz], [0, 0, x * 0.12]));
      head.push(rbox(R * 0.16, R * 0.32, R * 0.3, R * 0.06, C.skinD, [x * H / 2, -R * 0.1, R * 0.05]));
      head.push(rbox(R * 0.22, R * 0.13, R * 0.03, R * 0.04, C.blush, [x * R * 0.56, -R * 0.36, fz + R * 0.01]));
    }
    head.push(rbox(R * 0.18, R * 0.2, R * 0.12, R * 0.05, C.skinD, [0, -R * 0.22, fz - R * 0.04]));
    head.push(rbox(R * 0.36, R * 0.07, R * 0.04, R * 0.03, C.mouth, [0, -R * 0.52, fz]));
    // block beanie: a crown, a turned-up band, a cube pom
    const top = -R * 0.05 + H / 2;
    head.push(rbox(H * 1.08, R * 0.6, H * 1.08, R * 0.2, C.hat, [0, top + R * 0.02, 0]));
    head.push(rbox(H * 1.12, R * 0.32, H * 1.12, R * 0.1, C.hatD, [0, top - R * 0.32, 0]));
    head.push(rbox(R * 0.42, R * 0.42, R * 0.42, R * 0.12, C.pom, [0, top + R * 0.5, R * 0.1], [0.3, 0.5, 0.2]));

    // arms: square sleeves, a round elbow, a band cuff, a cube hand with a thumb
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [blockLimb(A1, 0.11, 0.11, C.hood, A1 / 2, -A1 / 2 + 0.02)];
    const foreArm = [
      ball(0.055, [0, A2 / 2, 0], C.hood),
      blockLimb(A2, 0.1, 0.1, C.hood, A2 / 2 - 0.02, -A2 / 2 + 0.06),
      rbox(0.11, 0.05, 0.11, 0.02, C.hoodD, [0, -A2 / 2 + 0.035, 0]),
      rbox(0.075, 0.08, 0.085, 0.025, C.skin, [0, -A2 / 2 - 0.035, 0]),
      rbox(0.03, 0.045, 0.03, 0.012, C.skin, [0.048, -A2 / 2 - 0.02, 0], [0, 0, 0.4]),
    ];

    // legs: square trouser legs, a round knee, a band at the ankle
    const L1 = d.L1, L2 = d.L2;
    const thigh = [blockLimb(L1, 0.16, 0.16, C.pants, L1 / 2 + 0.02, -L1 / 2 + 0.02)];
    const shin = [
      ball(0.08, [0, L2 / 2, 0], C.pants),
      blockLimb(L2, 0.145, 0.145, C.pants, L2 / 2 - 0.02, -L2 / 2 + 0.03),
      rbox(0.16, 0.04, 0.16, 0.015, C.pantsD, [0, -L2 / 2 + 0.03, 0]),
    ];

    // block shoes: a sole, an upper, a toe cap and a lace panel
    const shoe = [
      rbox(0.3, 0.035, 0.12, 0.012, C.sole, [0.03, 0.0175, 0]),
      rbox(0.22, 0.08, 0.11, 0.025, C.shoe, [0.0, 0.074, 0]),
      rbox(0.1, 0.06, 0.11, 0.025, C.shoe, [0.12, 0.064, 0]),
      rbox(0.1, 0.015, 0.06, 0.006, C.sole, [0.07, 0.114, 0]),
    ];
    return { torso, head, lamp: [R * 0.55, -R * 1.07], upperArm, foreArm, thigh, shin, shoe };
  },
};
