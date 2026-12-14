// 2 · Low-poly: a crisp faceted figure, every surface a few flat triangles, each triangle a
// shade lighter or darker. Angular hood and pocket, blocky mitten hands with a square thumb,
// straight trousers with a sharp knee, a wedge sole, an eight-sided beanie with a gem pom.
import { C, BOARD, P, THREE } from './common.js';

const J = (g, seed, amt = 0.07) => P.jitter(g, amt, seed);
const SEG = 7;

function legPart(len, prof, seed) {
  return J(P.boneLoft(len, prof, { segs: 6, capBot: 1, capTop: 1 }), seed);
}

export default {
  id: 2,
  name: 'Low-poly',
  blurb: 'Crisp low-poly facets: angular hood and pocket, block mittens, sharp-kneed trousers, wedge soles, gem pom.',
  dims: {},
  style: { kind: 'standard', flat: true, rough: 0.85 },
  board: BOARD,
  build({ d }) {
    const L = d.chest, R = d.headR, s = L / 0.48;
    const ring = (y, rx, rz, c, ox = 0) => ({ y: y * s, rx, rz, c, ox });
    const torso = [
      J(P.paint(new THREE.IcosahedronGeometry(0.15, 0).scale(0.95, 0.75, 1.2), C.pants).translate(0, -0.01, 0), 3),
      J(P.loft([
        ring(-0.01, 0.0, 0.0, C.hoodD), ring(0.0, 0.15, 0.18, C.hoodD), ring(0.07, 0.16, 0.19, C.hoodD), ring(0.071, 0.16, 0.19, C.hood),
        ring(0.2, 0.15, 0.18, C.hood), ring(0.36, 0.165, 0.2, C.hood), ring(0.45, 0.15, 0.185, C.hood), ring(0.52, 0.09, 0.11, C.hood), ring(0.545, 0, 0, C.hood),
      ], { segs: SEG }), 5),
      ...[1, -1].map((z) => J(P.at(P.ico(0.072, C.hood, 0), [0, L - d.shDrop, z * d.shW]), 7 + z)),
      J(P.at(P.paint(new THREE.CylinderGeometry(0.05, 0.055, d.headOff, 5), C.skin), [0, L + d.headOff / 2 - 0.04, 0]), 9),
      // hood: a folded wedge on the back; collar: a five-sided ring
      J(P.at(P.paint(new THREE.IcosahedronGeometry(0.11, 0).scale(0.7, 0.9, 1.3), C.hoodD), [-0.12, L + 0.0, 0], [0, 0, 0.3]), 11),
      J(P.at(P.paint(new THREE.TorusGeometry(0.08, 0.035, 3, 6), C.hoodD), [0, L + 0.03, 0], [Math.PI / 2, 0, 0]), 13),
      // pocket: a flat trapezoid plate with its two side openings cut darker
      J(P.at(P.paint(new THREE.CylinderGeometry(0.075, 0.105, 0.11, 4).scale(1, 1, 1).rotateY(Math.PI / 4).scale(0.16, 1, 1.0), C.hoodD), [0.152, 0.15, 0]), 15),
      // strings: two flat bars with block ends
      P.at(P.box(0.008, 0.1, 0.012, C.hoodL), [0.16, L - 0.06, 0.035]), P.at(P.box(0.008, 0.1, 0.012, C.hoodL), [0.16, L - 0.06, -0.035]),
      P.at(P.box(0.018, 0.022, 0.018, C.hoodD), [0.162, L - 0.115, 0.035]), P.at(P.box(0.018, 0.022, 0.018, C.hoodD), [0.162, L - 0.115, -0.035]),
    ];

    // head: a faceted ball (80 triangles), slit eyes, a wedge nose, octahedron ears
    const head = [J(P.paint(new THREE.IcosahedronGeometry(R, 1), C.skin), 21, 0.05)];
    for (const x of [1, -1]) {
      head.push(P.at(P.box(R * 0.13, R * 0.2, R * 0.08, C.dark), [x * R * 0.34, -R * 0.04, -R * 0.94], [0, -x * 0.35, 0]));
      head.push(P.at(P.box(R * 0.26, R * 0.06, R * 0.06, C.hair), [x * R * 0.34, R * 0.2, -R * 0.92], [0, -x * 0.35, x * 0.12]));
      head.push(J(P.at(P.paint(new THREE.OctahedronGeometry(R * 0.2).scale(0.5, 1, 0.8), C.skinD), [x * R * 0.96, -R * 0.1, R * 0.05]), 23 + x));
    }
    head.push(J(P.at(P.paint(new THREE.ConeGeometry(R * 0.13, R * 0.24, 4).rotateX(-Math.PI / 2), C.skinD), [0, -R * 0.24, -R * 1.02]), 25));
    head.push(P.at(P.box(R * 0.32, R * 0.05, R * 0.05, C.mouth), [0, -R * 0.5, -R * 0.86], [0.4, 0, 0]));
    // beanie: eight-sided dome, a cuff band, a gem pom
    const ly = R * 0.28, tilt = -0.12;
    const hat = J(P.loft([
      { y: 0, rx: R * 1.1, rz: R * 1.1, c: C.hatD }, { y: R * 0.34, rx: R * 1.1, rz: R * 1.1, c: C.hatD },
      { y: R * 0.341, rx: R * 1.07, rz: R * 1.07, c: C.hat }, { y: R * 0.75, rx: R * 0.95, rz: R * 0.95, c: C.hat },
      { y: R * 1.05, rx: R * 0.55, rz: R * 0.55, c: C.hat }, { y: R * 1.15, rx: 0, rz: 0, c: C.hat },
    ], { segs: 8 }), 27);
    head.push(P.at(hat, [0, ly - R * 0.1, 0], [tilt, 0, 0]));
    head.push(J(P.at(P.ico(R * 0.27, C.pom, 0), [0, ly + R * 1.2, R * 0.14]), 29));

    // arms: six-sided sleeves, a block mitten with a block thumb
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [legPart(A1, [[0, 0.066, 0.066, 0, 0, C.hood], [1, 0.058, 0.058, 0, 0, C.hood]], 31)];
    const foreArm = [
      legPart(A2, [[0, 0.058, 0.058, 0, 0, C.hood], [0.8, 0.055, 0.055, 0, 0, C.hood], [0.801, 0.058, 0.058, 0, 0, C.hoodD], [0.96, 0.056, 0.056, 0, 0, C.hoodD]], 33),
      J(P.at(P.box(0.06, 0.085, 0.085, C.skin), [0, -A2 / 2 - 0.05, 0], [0, Math.PI / 4, 0]), 35),
      J(P.at(P.box(0.028, 0.045, 0.028, C.skin), [0.045, -A2 / 2 - 0.03, 0], [0, 0, 0.5]), 37),
    ];

    // trousers: straight six-sided legs with a sharp knee pushed to the front
    const L1 = d.L1, L2 = d.L2;
    const thigh = [legPart(L1, [[0, 0.095, 0.095, 0, 0, C.pants], [0.5, 0.086, 0.088, 0.004, 0, C.pants], [1, 0.08, 0.08, 0.012, 0, C.pants]], 41)];
    const shin = [legPart(L2, [[0, 0.08, 0.08, 0.012, 0, C.pants], [0.1, 0.082, 0.078, 0.016, 0, C.pantsL], [0.4, 0.078, 0.078, 0, 0, C.pants], [1.0, 0.084, 0.084, 0, 0, C.pants]], 43)];

    // shoes: a wedge sole, a block upper, a lower toe block, a square collar
    const shoe = [
      J(P.at(P.paint(new THREE.BoxGeometry(0.29, 0.034, 0.11), C.sole), [0.03, 0.017, 0]), 51),
      J(P.at(P.paint(new THREE.BoxGeometry(0.2, 0.08, 0.1), C.shoe), [0.0, 0.07, 0]), 53),
      J(P.at(P.paint(new THREE.BoxGeometry(0.11, 0.06, 0.1), C.shoe), [0.12, 0.058, 0], [0, 0, -0.35]), 55),
      J(P.at(P.paint(new THREE.CylinderGeometry(0.058, 0.062, 0.07, 6), C.shoe), [-0.03, 0.12, 0]), 57),
      P.at(P.box(0.09, 0.012, 0.05, C.sole), [0.07, 0.112, 0], [0, 0, -0.35]),
    ];
    return { torso, head, lamp: [R * 0.6, -R * 1.06], upperArm, foreArm, thigh, shin, shoe };
  },
};
