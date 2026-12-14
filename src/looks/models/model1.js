// 1 · Clay: a hand-pressed clay figure with uneven, thumbed surfaces and no seams; a soft pear of a
// body with sloping shoulders. Soft rolled edges everywhere: a rolled hem, cuffs
// and beanie brim; a pocket and hood pressed on; trousers with a knee and calf that bunch in two soft folds at the ankle;
// mitten hands with a thumb; a sculpted nose and ears. Matte clay with faint thumb marks.
import { C, BOARD, P, THREE, roll } from './common.js';

const F = P.fab;
const CL = 8; // clay
const hood = F(C.hood, CL), hoodD = F(C.hoodD, CL), pants = F(C.pants, CL), skin = F(C.skin, CL);
const shoeW = F(C.shoe, CL), sole = F(C.sole, CL), hat = F(C.hat, CL), hatD = F(C.hatD, CL), dark = F('#2a1d16', CL);

export default {
  id: 1,
  name: 'Clay',
  blurb: 'Hand-pressed clay: a soft pear-shaped body with uneven surfaces, a fat rolled brim, bunched ankles, mittens, a sculpted nose.',
  dims: {},
  style: { kind: 'standard', rough: 0.92 },
  board: BOARD,
  build({ d }) {
    const L = d.chest, R = d.headR;
    const torso = [
      P.pelvis({ r: 0.152, color: pants, segs: 18 }),
      // a soft pear of a body, pressed by hand: wide at the hem, round sloping shoulders, no seams
      P.loft([
        { y: 0.03, rx: 0.165, rz: 0.2, c: hood }, { y: 0.14, rx: 0.175, rz: 0.21, c: hood }, { y: 0.3, rx: 0.165, rz: 0.2, c: hood },
        { y: L - 0.09, rx: 0.15, rz: 0.235, c: hood }, { y: L - 0.035, rx: 0.12, rz: 0.2, c: hood }, { y: L + 0.01, rx: 0.07, rz: 0.1, c: hood },
      ], { segs: 26, capTop: 3, capH: 0.5, wobble: 0.035, seed: 1 }),
      P.neck({ d, color: skin }),
      // rolled hem, hood lying on the back, rolled collar
      P.at(P.paint(new THREE.TorusGeometry(0.165, 0.026, 8, 30).rotateX(Math.PI / 2).scale(0.9, 1, 1.08), hoodD), [0, 0.058, 0]),
      P.ball(0.1, [0.8, 0.7, 1.4], [-0.112, L + 0.01, 0], hoodD),
      P.at(P.torus(0.078, 0.036, hoodD, Math.PI * 2, 8, 22), [0, L + 0.035, 0], [Math.PI / 2, 0, 0]),
      // pressed-on pocket with a rolled top edge
      P.ball(0.1, [0.24, 0.52, 1.15], [0.142, 0.15, 0], hood),
      P.at(P.paint(new THREE.CapsuleGeometry(0.012, 0.17, 3, 8).rotateX(Math.PI / 2), hoodD), [0.162, 0.2, 0]),
      // strings with knotted ends
      P.at(P.cyl(0.009, 0.009, 0.1, hoodD, 8), [0.15, L - 0.06, 0.036]),
      P.at(P.cyl(0.009, 0.009, 0.1, hoodD, 8), [0.15, L - 0.06, -0.036]),
      P.ball(0.016, [1, 1, 1], [0.152, L - 0.115, 0.036], hoodD),
      P.ball(0.016, [1, 1, 1], [0.152, L - 0.115, -0.036], hoodD),
    ];

    // head: sculpted nose, C-shaped ears, bead eyes with a shine, rolled brows, a pressed smile
    const head = [];
    head.push(P.paint(P.lumpy(new THREE.SphereGeometry(R, 28, 22), 0.025, 22, 1), skin));
    for (const s of [1, -1]) {
      head.push(P.ball(R * 0.22, [0.42, 1, 0.78], [s * R * 0.97, -R * 0.08, R * 0.05], skin));
      head.push(P.ball(R * 0.12, [0.3, 0.8, 0.6], [s * R * 1.02, -R * 0.08, R * 0.05], F(C.skinD, CL)));
      head.push(P.ball(R * 0.1, [0.85, 1.1, 0.6], [s * R * 0.34, -R * 0.04, -R * 0.93], dark));
      head.push(P.ball(R * 0.03, [1, 1, 1], [s * R * 0.31 + R * 0.02, R * 0.0, -R * 0.99], '#ffffff'));
      head.push(P.at(P.paint(new THREE.CapsuleGeometry(R * 0.04, R * 0.15, 3, 8).rotateZ(Math.PI / 2 + s * 0.15), dark), [s * R * 0.34, R * 0.2, -R * 0.93], [-0.2, -s * 0.35, 0]));
      head.push(P.ball(R * 0.13, [1, 0.7, 0.35], [s * R * 0.55, -R * 0.3, -R * 0.79], F(C.blush, CL), [0, -s * 0.6, 0]));
    }
    head.push(P.ball(R * 0.14, [0.9, 0.85, 1.25], [0, -R * 0.24, -R * 0.99], skin));
    head.push(P.at(P.paint(new THREE.TorusGeometry(R * 0.15, R * 0.03, 6, 12, Math.PI).rotateZ(Math.PI), F(C.mouth, CL)), [0, -R * 0.46, -R * 0.89], [-0.5, 0, 0]));
    // beanie: dome, a fat rolled brim, a soft pom
    const ly = R * 0.3;
    head.push(P.at(P.paint(new THREE.SphereGeometry(R * 1.07, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), hat), [0, ly, 0], [-0.12, 0, 0]));
    head.push(P.at(P.paint(new THREE.TorusGeometry(R * 1.1, R * 0.22, 12, 30).rotateX(Math.PI / 2), hatD), [0, ly - R * 0.02, 0], [-0.12, 0, 0]));
    head.push(P.at(P.paint(P.lumpy(new THREE.IcosahedronGeometry(R * 0.3, 3), 0.12, 40), F(C.pom, CL)), [0, ly + R * 1.1, R * 0.13]));

    // arms: smooth sleeves with a rolled cuff, mitten hands with a thumb
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [P.boneLoft(A1, [[-0.1, 0.075, 0.075, 0, 0, hood], [0.5, 0.066, 0.066, 0, 0, hood], [1, 0.062, 0.062, 0, 0, hood]], { segs: 18, wobble: 0.05, seed: 2 })];
    const foreArm = [
      P.boneLoft(A2, [[0, 0.062, 0.062, 0, 0, hood], [0.6, 0.06, 0.06, 0, 0, hood], [1, 0.058, 0.058, 0, 0, hood]], { segs: 18, wobble: 0.05, seed: 3 }),
      roll(0.054, 0.02, A2 / 2 - 0.9 * A2, hoodD),
      P.at(P.paint(new THREE.SphereGeometry(0.052, 14, 10).scale(0.95, 1.25, 0.72), skin), [0, -A2 / 2 - 0.035, 0]),
      P.at(P.paint(new THREE.CapsuleGeometry(0.018, 0.035, 3, 8), skin), [0.042, -A2 / 2 - 0.02, 0], [0, 0, 0.55]),
    ];

    // legs: smooth trousers that bunch in two soft folds over the shoe
    const L1 = d.L1, L2 = d.L2;
    const thigh = [P.boneLoft(L1, [[0, 0.094, 0.096, -0.004, 0, pants], [0.45, 0.088, 0.09, 0.004, 0, pants], [1, 0.079, 0.08, 0.012, 0, pants]], { segs: 18, wobble: 0.04, seed: 4 })];
    const shin = [
      P.boneLoft(L2, [[0, 0.079, 0.08, 0.012, 0, pants], [0.3, 0.078, 0.079, -0.006, 0, pants], [0.7, 0.08, 0.08, 0, 0, pants], [1.0, 0.086, 0.086, 0, 0, pants]], { segs: 18, capBot: 2, wobble: 0.04, seed: 5 }),
      roll(0.081, 0.019, L2 / 2 - 0.76 * L2, pants, { sx: 1.02 }),
      roll(0.086, 0.021, L2 / 2 - 0.9 * L2, pants),
    ];

    // soft puffy shoes: a thick rounded sole, a round toe and a tongue
    const shoe = [
      P.paint(new THREE.CapsuleGeometry(0.06, 0.17, 4, 16).rotateZ(-Math.PI / 2).scale(1, 0.3, 1.0).translate(0.03, 0.018, 0), sole),
      P.paint(new THREE.CapsuleGeometry(0.054, 0.15, 4, 16).rotateZ(-Math.PI / 2).scale(1, 0.85, 0.98).translate(0.035, 0.055, 0), shoeW),
      P.ball(0.052, [1.05, 0.66, 1.02], [0.14, 0.04, 0], shoeW),
      P.ball(0.04, [1.2, 0.5, 0.8], [0.06, 0.095, 0], shoeW, [0, 0, -0.35]),
      P.at(P.cyl(0.055, 0.057, 0.06, shoeW, 16), [-0.015, 0.09, 0]),
      P.ball(0.012, [1, 1, 1], [0.07, 0.11, 0.022], sole), P.ball(0.012, [1, 1, 1], [0.1, 0.1, 0.022], sole),
      P.ball(0.012, [1, 1, 1], [0.07, 0.11, -0.022], sole), P.ball(0.012, [1, 1, 1], [0.1, 0.1, -0.022], sole),
    ];
    return { torso, head, lamp: [R * 0.62, -R * 1.04], upperArm, foreArm, thigh, shin, shoe };
  },
};
