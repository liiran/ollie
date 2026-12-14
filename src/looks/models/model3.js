// 3 · Cel: a cartoon drawn in flat bands of light and shade with an ink outline round every part.
// Baggy cargo pants with a pocket on each outer thigh that stack up over high-top shoes, a roomy
// hoodie, a knit beanie, big painted eyes and cartoon gloves with three fingers and a thumb.
import { C, BOARD, P, THREE, roll } from './common.js';

const F = P.fab;
const knit = (c) => F(c, 1);

// a smooth flattened blob, safe for the outline shell (no hard edges)
const blob = (r, s, pos, color, rot) => P.at(P.paint(new THREE.SphereGeometry(r, 14, 10).scale(...s), color), pos, rot);

function cargoThigh(len, side) {
  const g = [P.boneLoft(len, [
    [0, 0.112, 0.118, -0.004, 0, C.pants], [0.45, 0.104, 0.112, 0, 0, C.pants], [1, 0.09, 0.094, 0.01, 0, C.pants],
  ], { segs: 18 })];
  // the cargo pocket on the outer side, with a flap
  g.push(blob(0.05, [1.0, 1.25, 0.24], [0.0, len * 0.02, side * 0.1], C.pantsL));
  g.push(blob(0.05, [1.05, 0.34, 0.3], [0.0, len * 0.02 + 0.055, side * 0.104], C.pantsD));
  return g;
}

export default {
  id: 3,
  name: 'Cel',
  blurb: 'Cel-shaded cartoon with ink outlines: baggy cargos stacking over high-tops, knit beanie, big painted eyes, glove hands.',
  dims: {},
  style: { kind: 'toon', outline: 0.0065, outlineColor: '#1b1a22' },
  board: BOARD,
  build({ d }) {
    const L = d.chest, R = d.headR, s = L / 0.48;
    const ring = (y, rx, rz, c, ox = 0) => ({ y: y * s, rx, rz, c, ox });
    const torso = [
      blob(0.16, [0.95, 0.78, 1.22], [0, -0.01, 0], C.pants),
      // a roomy hoodie that hangs past the waist and blouses over the hem
      P.loft([
        ring(0.0, 0.17, 0.2, C.hoodD), ring(0.045, 0.178, 0.208, C.hoodD), ring(0.046, 0.185, 0.215, C.hood),
        ring(0.14, 0.18, 0.21, C.hood), ring(0.3, 0.17, 0.2, C.hood), ring(0.4, 0.172, 0.205, C.hood),
        ring(0.47, 0.145, 0.18, C.hood), ring(0.52, 0.08, 0.1, C.hood),
      ], { segs: 22, capBot: 3, capTop: 3, capH: 0.4 }),
      ...[1, -1].map((z) => blob(0.075, [1, 1, 1], [0, L - d.shDrop, z * d.shW], C.hood)),
      P.neck({ d, color: C.skin }),
      // a big hood lying on the back, and its rim round the neck
      blob(0.12, [0.7, 0.75, 1.3], [-0.12, L + 0.0, 0], C.hoodD),
      P.at(P.paint(new THREE.TorusGeometry(0.08, 0.035, 10, 22), C.hoodD), [0, L + 0.035, 0], [Math.PI / 2, 0, 0]),
      // pocket and strings
      blob(0.1, [0.26, 0.55, 1.25], [0.162, 0.14, 0], C.hoodL),
      P.at(P.paint(new THREE.CapsuleGeometry(0.008, 0.1, 3, 8), C.white), [0.165, L - 0.07, 0.035]),
      P.at(P.paint(new THREE.CapsuleGeometry(0.008, 0.1, 3, 8), C.white), [0.165, L - 0.07, -0.035]),
    ];

    // head: big painted eyes with a shine, thick brows, a wide grin
    const head = [P.paint(new THREE.SphereGeometry(R, 22, 16), C.skin)];
    for (const x of [1, -1]) {
      head.push(blob(R * 0.2, [0.95, 1.25, 0.4], [x * R * 0.36, -R * 0.02, -R * 0.9], C.white, [0, -x * 0.36, 0]));
      head.push(blob(R * 0.11, [0.9, 1.2, 0.5], [x * R * 0.33, -R * 0.04, -R * 0.99], C.dark, [0, -x * 0.33, 0]));
      head.push(blob(R * 0.035, [1, 1, 0.6], [x * R * 0.3 + R * 0.03, R * 0.02, -R * 1.03], C.white));
      head.push(P.at(P.paint(new THREE.CapsuleGeometry(R * 0.05, R * 0.2, 3, 8).rotateZ(Math.PI / 2 + x * 0.25), C.hair), [x * R * 0.36, R * 0.3, -R * 0.89], [-0.25, -x * 0.36, 0]));
      head.push(blob(R * 0.2, [0.45, 1, 0.75], [x * R * 0.97, -R * 0.1, R * 0.04], C.skin));
    }
    head.push(blob(R * 0.12, [1, 0.85, 0.9], [0, -R * 0.24, -R * 1.0], C.skin));
    head.push(P.at(P.paint(new THREE.TorusGeometry(R * 0.22, R * 0.04, 6, 14, Math.PI).rotateZ(Math.PI), C.mouth), [0, -R * 0.44, -R * 0.88], [-0.5, 0, 0]));
    // knit beanie: a dome, a fold-up ribbed cuff, a pom
    const ly = R * 0.3, tilt = -0.14;
    head.push(P.at(P.paint(new THREE.SphereGeometry(R * 1.08, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), knit(C.hat)), [0, ly, 0], [tilt, 0, 0]));
    head.push(P.at(P.paint(new THREE.CylinderGeometry(R * 1.12, R * 1.13, R * 0.4, 24, 1, true), F(C.hatD, 2)), [0, ly + R * 0.02, 0], [tilt, 0, 0]));
    head.push(P.at(P.paint(new THREE.TorusGeometry(R * 1.125, R * 0.05, 6, 24).rotateX(Math.PI / 2), C.hatD), [0, ly + R * 0.22, 0], [tilt, 0, 0]));
    head.push(P.at(P.paint(new THREE.SphereGeometry(R * 0.3, 14, 10), C.pom), [0, ly + R * 1.16, R * 0.15]));

    // arms: roomy sleeves, a ribbed cuff, cartoon gloves (palm, three fingers, a thumb)
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [P.boneLoft(A1, [[0, 0.07, 0.07, 0, 0, C.hood], [1, 0.064, 0.064, 0, 0, C.hood]], { segs: 16 })];
    const foreArm = [
      P.boneLoft(A2, [[0, 0.064, 0.064, 0, 0, C.hood], [0.72, 0.066, 0.066, 0, 0, C.hood], [0.721, 0.054, 0.054, 0, 0, C.hoodD], [0.9, 0.05, 0.05, 0, 0, C.hoodD]], { segs: 16 }),
      blob(0.046, [0.9, 1.0, 0.7], [0, -A2 / 2 - 0.035, 0], C.white),
    ];
    for (const z of [-0.022, 0, 0.022]) foreArm.push(P.at(P.paint(new THREE.CapsuleGeometry(0.013, 0.03, 3, 8), C.white), [0.012, -A2 / 2 - 0.083, z], [0, 0, 0.3]));
    foreArm.push(P.at(P.paint(new THREE.CapsuleGeometry(0.015, 0.03, 3, 8), C.white), [0.044, -A2 / 2 - 0.03, 0], [0, 0, 0.7]));

    // baggy cargos: wide legs, a pocket on each outer thigh, cuffs that stack over the shoe
    const L1 = d.L1, L2 = d.L2;
    const thigh = { L: cargoThigh(L1, -1), R: cargoThigh(L1, 1) };
    const shin = [
      P.boneLoft(L2, [[0, 0.09, 0.094, 0.01, 0, C.pants], [0.5, 0.094, 0.096, 0, 0, C.pants], [0.88, 0.1, 0.1, 0, 0, C.pants], [1.02, 0.096, 0.096, 0, 0, C.pants]], { segs: 18, capBot: 2 }),
      roll(0.097, 0.018, L2 / 2 - 0.7 * L2, C.pants, { phase: 0.3 }),
      roll(0.1, 0.02, L2 / 2 - 0.84 * L2, C.pants, { phase: 1.1 }),
    ];

    // high-tops: thick cupsole, a rounded toe, a tall padded collar
    const shoe = [
      P.paint(new THREE.CapsuleGeometry(0.062, 0.17, 4, 16).rotateZ(-Math.PI / 2).scale(1, 0.32, 1.0).translate(0.03, 0.02, 0), C.sole),
      P.paint(new THREE.CapsuleGeometry(0.055, 0.15, 4, 16).rotateZ(-Math.PI / 2).scale(1, 0.85, 0.98).translate(0.035, 0.058, 0), C.shoe),
      blob(0.055, [1.0, 0.62, 1.0], [0.13, 0.045, 0], C.shoe),
      P.at(P.paint(new THREE.CapsuleGeometry(0.058, 0.08, 4, 16), C.shoe), [-0.012, 0.13, 0]),
      blob(0.06, [0.5, 0.25, 0.9], [0.07, 0.1, 0], C.sole, [0, 0, -0.4]),
    ];
    return { torso, head, lamp: [R * 0.64, -R * 1.05], upperArm, foreArm, thigh, shin, shoe };
  },
};
