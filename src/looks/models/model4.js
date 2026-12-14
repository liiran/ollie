// 4 · Plush: a sewn soft toy. Knitted hoodie with ribbed cuffs and hem, corduroy trousers with a
// turned-up cuff, red knitted mittens, stitched seams in a light thread, button eyes, an
// embroidered smile, a felt patch on the chest, felt shoes with a stitched sole, a yarn pom.
import { C, BOARD, P, THREE, roll, stitches, ringPts, TAU } from './common.js';

const F = P.fab;
const KNIT = 1, RIB = 2, PLUSH = 6, CORD = 7;
const THREAD = '#fff3d6';
const blob = (r, s, pos, color, rot) => P.at(P.paint(new THREE.SphereGeometry(r, 16, 12).scale(...s), color), pos, rot);

// the hoodie as rings, so the stitches can sit on its surface
const BODY = [[0.0, 0.16, 0.19], [0.06, 0.168, 0.2], [0.18, 0.172, 0.205], [0.32, 0.178, 0.21], [0.42, 0.165, 0.196], [0.48, 0.13, 0.155], [0.52, 0.07, 0.085]];
const radAt = (y, k) => {
  for (let i = 0; i < BODY.length - 1; i++) {
    const a = BODY[i], b = BODY[i + 1];
    if (y >= a[0] && y <= b[0]) return a[k] + ((b[k] - a[k]) * (y - a[0])) / (b[0] - a[0]);
  }
  return BODY[BODY.length - 1][k];
};

export default {
  id: 4,
  name: 'Plush',
  blurb: 'A sewn plush toy: knit hoodie, corduroy pants with turned-up cuffs, knitted mittens, button eyes, light stitched seams.',
  dims: {},
  style: { kind: 'physical', rough: 0.95, sheen: 0.3, sheenColor: '#e8d8c0' },
  board: BOARD,
  build({ d }) {
    const L = d.chest, R = d.headR, s = L / 0.48;
    const rings = [];
    BODY.forEach(([y, rx, rz], i) => {
      if (i === 1) rings.push({ y: y * s - 0.0005, rx, rz, c: F(C.hoodD, RIB) });
      rings.push({ y: y * s, rx, rz, c: F(i === 0 ? C.hoodD : C.hood, i === 0 ? RIB : KNIT) });
    });
    const torso = [
      blob(0.155, [0.95, 0.8, 1.22], [0, -0.01, 0], F(C.pants, CORD)),
      P.loft(rings, { segs: 24, capBot: 2, capTop: 3, capH: 0.5 }),
      ...[1, -1].map((z) => blob(0.072, [1, 1, 1], [0, L - d.shDrop, z * d.shW], F(C.hood, KNIT))),
      P.neck({ d, color: F(C.skin, PLUSH) }),
      blob(0.105, [0.75, 0.78, 1.35], [-0.12, L - 0.005, 0], F(C.hoodD, KNIT)),
      P.at(P.paint(new THREE.TorusGeometry(0.08, 0.034, 10, 24), F(C.hoodD, RIB)), [0, L + 0.034, 0], [Math.PI / 2, 0, 0]),
      // pocket: a knitted patch, stitched round its top
      blob(0.1, [0.2, 0.5, 1.2], [radAt(0.15 / s, 1) - 0.006, 0.14, 0], F(C.hoodD, KNIT)),
      ...stitches(ringPts(0.11, 0.0, 10, 1, 1, -Math.PI * 0.3, Math.PI * 0.3).map(([x, y, z]) => [radAt(0.19, 1) + 0.016, 0.192 + 0 * y, z * 1.05]), THREAD, 0.004, 0.024),
      // felt patch on the chest: a red circle with a white bolt, stitched round
      P.at(P.paint(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 18), F(C.hat, PLUSH)).rotateZ(Math.PI / 2), [radAt(0.33, 1) + 0.002, 0.32 * s, -0.07]),
      P.at(P.box(0.006, 0.04, 0.012, C.white), [radAt(0.33, 1) + 0.007, 0.32 * s, -0.07], [0.5, 0, 0]),
      // centre seam down the front
      ...stitches([[radAt(0.47, 1) + 0.004, 0.47 * s, 0], [radAt(0.4, 1) + 0.004, 0.4 * s, 0], [radAt(0.3, 1) + 0.004, 0.3 * s, 0], [radAt(0.24, 1) + 0.004, 0.24 * s, 0]], THREAD, 0.004, 0.026),
      // strings: chunky yarn with knots
      P.at(P.paint(new THREE.CapsuleGeometry(0.01, 0.09, 3, 8), F(C.pom, KNIT)), [radAt(0.4, 1) + 0.012, L - 0.07, 0.04]),
      P.at(P.paint(new THREE.CapsuleGeometry(0.01, 0.09, 3, 8), F(C.pom, KNIT)), [radAt(0.4, 1) + 0.012, L - 0.07, -0.04]),
    ];

    // head: a soft squashed ball, felt ears, button eyes (four holes), an embroidered smile
    const head = [P.paint(new THREE.SphereGeometry(R, 24, 18).scale(1.04, 0.97, 1.0), F(C.skin, PLUSH))];
    for (const x of [1, -1]) {
      head.push(blob(R * 0.24, [0.32, 0.9, 0.8], [x * R * 1.0, -R * 0.06, R * 0.05], F(C.skinD, PLUSH)));
      const ex = x * R * 0.36, ey = -R * 0.02, ez = -R * 0.93;
      head.push(P.at(P.paint(new THREE.CylinderGeometry(R * 0.13, R * 0.13, R * 0.08, 18).rotateX(Math.PI / 2), C.dark), [ex, ey, ez], [0, -x * 0.38, 0]));
      head.push(P.at(P.paint(new THREE.TorusGeometry(R * 0.11, R * 0.018, 5, 18), '#3a3d46'), [ex * 1.03, ey, ez - R * 0.045], [0, -x * 0.38, 0]));
      for (const [hx, hy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        head.push(P.at(P.paint(new THREE.CylinderGeometry(R * 0.022, R * 0.022, R * 0.02, 6).rotateX(Math.PI / 2), THREAD), [ex + hx * R * 0.035, ey + hy * R * 0.035, ez - R * 0.045], [0, -x * 0.38, 0]));
      }
      head.push(blob(R * 0.14, [1, 0.62, 0.3], [x * R * 0.6, -R * 0.32, -R * 0.78], F(C.blush, PLUSH), [0, -x * 0.65, 0]));
    }
    head.push(blob(R * 0.12, [1.1, 0.8, 0.8], [0, -R * 0.22, -R * 1.0], F(C.skinD, PLUSH)));
    const smile = [];
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * (0.2 + 0.6 * (i / 6));
      const x = Math.cos(a) * R * 0.24, y = -R * 0.36 - Math.sin(a) * R * 0.16;
      smile.push([x, y, -Math.sqrt(Math.max(0, R * R * 1.0 - x * x - y * y)) - R * 0.01]);
    }
    head.push(...stitches(smile, C.mouth, R * 0.03, R * 0.1));
    // knitted beanie: a dome, a ribbed fold-up cuff, a big yarn pom
    const ly = R * 0.3, tilt = -0.12;
    head.push(P.at(P.paint(new THREE.SphereGeometry(R * 1.09, 24, 12, 0, TAU, 0, Math.PI * 0.52), F(C.hat, KNIT)), [0, ly, 0], [tilt, 0, 0]));
    head.push(P.at(P.paint(new THREE.CylinderGeometry(R * 1.13, R * 1.15, R * 0.42, 26), F(C.hatD, RIB)), [0, ly + R * 0.02, 0], [tilt, 0, 0]));
    head.push(P.at(P.paint(P.lumpy(new THREE.IcosahedronGeometry(R * 0.36, 3), 0.16, 55, 2), F(C.pom, KNIT)), [0, ly + R * 1.15, R * 0.16]));

    // arms: knitted sleeves, a ribbed cuff, red knitted mittens with a thumb
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [P.boneLoft(A1, [[0, 0.066, 0.066, 0, 0, F(C.hood, KNIT)], [1, 0.06, 0.06, 0, 0, F(C.hood, KNIT)]], { segs: 16 })];
    const foreArm = [
      P.boneLoft(A2, [[0, 0.06, 0.06, 0, 0, F(C.hood, KNIT)], [0.76, 0.058, 0.058, 0, 0, F(C.hood, KNIT)], [0.761, 0.052, 0.052, 0, 0, F(C.hoodD, RIB)], [0.98, 0.05, 0.05, 0, 0, F(C.hoodD, RIB)]], { segs: 16 }),
      blob(0.054, [0.9, 1.3, 0.72], [0, -A2 / 2 - 0.045, 0], F(C.hat, KNIT)),
      P.at(P.paint(new THREE.CapsuleGeometry(0.02, 0.03, 3, 8), F(C.hat, KNIT)), [0.045, -A2 / 2 - 0.02, 0], [0, 0, 0.55]),
    ];

    // corduroy trousers: soft round legs, a lighter turned-up cuff with a seam line
    const L1 = d.L1, L2 = d.L2;
    const cord = F(C.pants, CORD);
    const thigh = [P.boneLoft(L1, [[0, 0.094, 0.096, 0, 0, cord], [0.5, 0.088, 0.09, 0.004, 0, cord], [1, 0.08, 0.08, 0.01, 0, cord]], { segs: 18 })];
    const shin = [
      P.boneLoft(L2, [[0, 0.08, 0.08, 0.01, 0, cord], [0.5, 0.078, 0.078, 0, 0, cord], [0.8, 0.08, 0.08, 0, 0, cord], [0.801, 0.088, 0.088, 0, 0, F(C.pantsL, CORD)], [1.0, 0.088, 0.088, 0, 0, F(C.pantsL, CORD)]], { segs: 18, capBot: 1 }),
      ...stitches(ringPts(0.09, L2 / 2 - 0.86 * L2, 14), THREAD, 0.0035, 0.024),
    ];

    // felt shoes: soft rounded, a stitched sole edge, a big round toe
    const shoe = [
      P.paint(new THREE.CapsuleGeometry(0.062, 0.17, 4, 16).rotateZ(-Math.PI / 2).scale(1, 0.3, 1.0).translate(0.03, 0.018, 0), F(C.sole, PLUSH)),
      P.paint(new THREE.CapsuleGeometry(0.056, 0.15, 4, 16).rotateZ(-Math.PI / 2).scale(1, 0.9, 1.0).translate(0.035, 0.06, 0), F(C.shoe, PLUSH)),
      blob(0.056, [1.05, 0.7, 1.02], [0.14, 0.045, 0], F(C.shoe, PLUSH)),
      P.at(P.paint(new THREE.CylinderGeometry(0.058, 0.06, 0.06, 18), F(C.shoe, PLUSH)), [-0.015, 0.1, 0]),
      ...stitches(ringPts(0.075, 0.036, 22, 1.55, 0.86).map(([x, y, z]) => [x + 0.03, y, z]), C.dark, 0.003, 0.024),
      P.at(P.paint(new THREE.CapsuleGeometry(0.008, 0.06, 3, 6).rotateX(Math.PI / 2), C.sole), [0.08, 0.108, 0], [0, 0, -0.35]),
    ];
    return { torso, head, lamp: [R * 0.62, -R * 1.06], upperArm, foreArm, thigh, shin, shoe };
  },
};
