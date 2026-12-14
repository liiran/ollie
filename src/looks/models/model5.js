// 5 · Detailed: a more true-to-life figure. Brushed-fleece hoodie with raglan seams, a kangaroo
// pocket with dark openings, drawstrings with metal tips, ribbed cuffs and hem. Slim denim jeans
// with knee creases, a stacked hem and orange seam thread. Hands with four fingers and a thumb.
// Vulcanised skate shoes with a sole stripe, toe cap and laces. A face with eyes (whites, iris,
// shine), lids, nose, lips and ears; hair showing under a ribbed watch cap.
import { C, BOARD, P, THREE, roll, stitches } from './common.js';

const F = P.fab;
const FLEECE = 3, RIB = 2, DENIM = 4, CANVAS = 5, KNIT = 1;
const JEAN = '#2f4577', JEAND = '#24365e', JEANL = '#4f6aa3', THREAD = '#d98a3a', METAL = '#c9ccd2';
const blob = (r, s, pos, color, rot, w = 14) => P.at(P.paint(new THREE.SphereGeometry(r, w, Math.round(w * 0.75)).scale(...s), color), pos, rot);
const cap = (r, len, pos, rot, color, rs = 8) => P.at(P.paint(new THREE.CapsuleGeometry(r, len, 3, rs), color), pos, rot);

// a hand with a palm, four fingers in a loose curl and a thumb (forearm bone frame)
function hand(y0, color) {
  const g = [blob(0.04, [0.62, 1.0, 1.0], [0, y0 - 0.035, 0], color)];
  [-0.027, -0.009, 0.009, 0.027].forEach((z, i) => {
    const l = [0.028, 0.034, 0.032, 0.026][i];
    g.push(cap(0.0095, l, [0.012, y0 - 0.085, z], [0, 0, 0.35], color));
  });
  g.push(cap(0.011, 0.03, [0.03, y0 - 0.03, 0.03], [0.5, 0, 0.75], color));
  return g;
}

export default {
  id: 5,
  name: 'Detailed',
  blurb: 'True-to-life detail: fleece hoodie with raglan seams, slim jeans with knee creases, real fingers, vulcanised shoes, a full face.',
  dims: {},
  style: { kind: 'standard', rough: 0.88 },
  board: BOARD,
  build({ d }) {
    const L = d.chest, R = d.headR, s = L / 0.48;
    const fl = F(C.hood, FLEECE), flD = F(C.hoodD, FLEECE), rib = F(C.hoodD, RIB);
    const ring = (y, rx, rz, c) => ({ y: y * s, rx, rz, c });
    const torso = [
      blob(0.15, [0.95, 0.78, 1.22], [0, -0.01, 0], F(JEAN, DENIM), undefined, 18),
      // belt line under the hem
      P.at(P.paint(new THREE.CylinderGeometry(0.152, 0.152, 0.03, 22).scale(0.95, 1, 1.2), '#3b2a20'), [0, 0.02, 0]),
      P.loft([
        ring(0.035, 0.0, 0.0, rib), ring(0.036, 0.15, 0.178, rib), ring(0.09, 0.158, 0.188, rib), ring(0.0901, 0.164, 0.194, fl),
        ring(0.2, 0.158, 0.19, fl), ring(0.34, 0.165, 0.205, fl), ring(0.42, 0.15, 0.215, fl), ring(0.47, 0.12, 0.18, fl), ring(0.525, 0.07, 0.08, fl),
      ], { segs: 26, capTop: 2, capH: 0.4 }),
      // sloped shoulders: a deltoid that runs into the sleeve, not a ball
      ...[1, -1].map((z) => blob(0.075, [0.9, 0.72, 1.25], [0, L - d.shDrop + 0.012, z * (d.shW - 0.03)], fl, [z * 0.35, 0, 0])),
      P.neck({ d, r: 0.05, color: C.skin }),
      // hood: lies on the back, darker lining showing at the opening
      blob(0.1, [0.72, 0.85, 1.32], [-0.115, L + 0.0, 0], flD, [0, 0, 0.15], 18),
      blob(0.07, [0.5, 0.7, 1.1], [-0.085, L + 0.03, 0], '#a86f12', [0, 0, 0.3]),
      P.at(P.paint(new THREE.TorusGeometry(0.075, 0.026, 8, 24), flD), [0, L + 0.03, 0], [Math.PI / 2, 0, 0]),
      // kangaroo pocket: a flat panel with two dark slanted openings
      blob(0.1, [0.16, 0.5, 1.25], [0.152, 0.17, 0], fl, undefined, 18),
      ...[1, -1].map((z) => cap(0.007, 0.06, [0.168, 0.17, z * 0.085], [0.35 * z, 0, 0], '#7a4c08')),
      // raglan seams from the neck to the underarm
      ...[1, -1].flatMap((z) => stitches([[0.06, L + 0.015, z * 0.055], [0.12, L - 0.05, z * 0.12], [0.15, L - 0.12, z * 0.175]], '#b67812', 0.003, 0.02)),
      // drawstrings with metal tips
      ...[1, -1].flatMap((z) => [cap(0.006, 0.12, [0.158, L - 0.075, z * 0.03], [0, 0, 0.06], '#f6efe2'), cap(0.0065, 0.016, [0.162, L - 0.15, z * 0.03], undefined, METAL)]),
    ];

    // head: a slightly long oval, full eyes, lids, brows, nose, lips, ears; hair under the cap
    const head = [P.paint(new THREE.SphereGeometry(R, 28, 22).scale(0.9, 1.06, 0.98), C.skin)];
    head.push(blob(R * 0.6, [1.1, 0.7, 0.9], [0, -R * 0.45, -R * 0.42], C.skin));            // jaw and chin
    for (const x of [1, -1]) {
      const ex = x * R * 0.34, ey = -R * 0.04, ez = -R * 0.9;
      head.push(blob(R * 0.13, [1, 0.78, 0.5], [ex, ey, ez], C.white, [0, -x * 0.35, 0]));
      head.push(blob(R * 0.075, [1, 1, 0.5], [ex - x * R * 0.01, ey - R * 0.005, ez - R * 0.05], '#5a3a22', [0, -x * 0.35, 0]));
      head.push(blob(R * 0.04, [1, 1, 0.5], [ex - x * R * 0.015, ey - R * 0.005, ez - R * 0.075], C.dark, [0, -x * 0.35, 0]));
      head.push(blob(R * 0.018, [1, 1, 0.6], [ex + x * R * 0.02, ey + R * 0.03, ez - R * 0.09], C.white));
      head.push(blob(R * 0.14, [1.05, 0.4, 0.55], [ex, ey + R * 0.08, ez - R * 0.02], C.skinD, [0.2, -x * 0.35, 0]));   // upper lid
      head.push(cap(R * 0.03, R * 0.2, [ex, R * 0.2, -R * 0.92], [-0.25, -x * 0.35, Math.PI / 2 + x * 0.08], C.hair));
      head.push(blob(R * 0.2, [0.38, 1, 0.7], [x * R * 0.95, -R * 0.08, R * 0.08], C.skin));
      head.push(blob(R * 0.12, [0.3, 0.75, 0.5], [x * R * 0.99, -R * 0.08, R * 0.08], C.skinD));
      head.push(blob(R * 0.22, [0.3, 1, 0.5], [x * R * 0.9, R * 0.08, R * 0.25], C.hair));      // hair over the ears
    }
    head.push(blob(R * 0.12, [0.85, 0.9, 1.4], [0, -R * 0.22, -R * 0.99], C.skin));               // nose
    head.push(blob(R * 0.05, [1, 0.5, 0.8], [R * 0.07, -R * 0.3, -R * 1.02], C.skinD));
    head.push(blob(R * 0.05, [1, 0.5, 0.8], [-R * 0.07, -R * 0.3, -R * 1.02], C.skinD));
    head.push(blob(R * 0.16, [1.25, 0.24, 0.5], [0, -R * 0.5, -R * 0.88], '#b9675a'));             // lips
    head.push(blob(R * 0.8, [1.0, 0.5, 0.85], [0, -R * 0.12, R * 0.3], C.hair, undefined, 18));    // hair at the nape
    // ribbed watch cap: tall body and a fold-up cuff
    const ly = R * 0.28, tilt = -0.1;
    head.push(P.at(P.paint(new THREE.SphereGeometry(R * 1.08, 26, 12, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.15, 1), F(C.hat, RIB)), [0, ly, 0], [tilt, 0, 0]));
    head.push(P.at(P.paint(new THREE.CylinderGeometry(R * 1.12, R * 1.13, R * 0.4, 28), F(C.hatD, RIB)), [0, ly + R * 0.02, 0], [tilt, 0, 0]));

    // arms: fleece sleeves that gather at a ribbed cuff; hands with fingers
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [P.boneLoft(A1, [[0, 0.064, 0.064, 0, 0, fl], [0.5, 0.06, 0.062, 0, 0, fl], [1, 0.056, 0.056, 0, 0, fl]], { segs: 16 })];
    const foreArm = [
      P.boneLoft(A2, [[0, 0.056, 0.056, 0, 0, fl], [0.62, 0.06, 0.06, 0, 0, fl], [0.75, 0.056, 0.056, 0, 0, fl], [0.751, 0.046, 0.046, 0, 0, rib], [0.93, 0.044, 0.044, 0, 0, rib]], { segs: 16, capBot: 1 }),
      roll(0.058, 0.009, A2 / 2 - 0.66 * A2, flD, { phase: 0.6 }),
      ...hand(-A2 / 2 - 0.01, C.skin),
    ];

    // slim jeans: a real thigh and calf shape, creases at the knee, a stacked hem, orange seams
    const L1 = d.L1, L2 = d.L2;
    const jean = F(JEAN, DENIM), jeanL = F(JEANL, DENIM);
    const thighGeo = (side) => [
      P.boneLoft(L1, [[0, 0.092, 0.094, -0.006, 0, jean], [0.3, 0.088, 0.09, 0.006, 0, jean], [0.75, 0.074, 0.077, 0.008, 0, jeanL], [1, 0.07, 0.072, 0.012, 0, jean]], { segs: 20 }),
      ...stitches([[0, L1 / 2 - 0.05, side * 0.094], [0.004, -L1 / 2 + 0.02, side * 0.073]], THREAD, 0.0028, 0.022),
      // whiskers: creases fanning out from the top of the thigh
      ...[0.2, 0.28, 0.36].map((t, i) => P.at(P.paint(new THREE.TorusGeometry(0.087 - i * 0.003, 0.0032, 4, 12, 1.4).rotateX(Math.PI / 2).rotateY(-0.7), JEAND), [0, L1 / 2 - t * L1, 0])),
    ];
    const thigh = { L: thighGeo(-1), R: thighGeo(1) };
    const shin = [
      P.boneLoft(L2, [[0, 0.07, 0.072, 0.012, 0, jean], [0.1, 0.069, 0.07, 0.004, 0, jean], [0.32, 0.07, 0.074, -0.01, 0, jean], [0.7, 0.064, 0.066, -0.002, 0, jean], [0.86, 0.068, 0.068, 0, 0, jean], [1.0, 0.074, 0.074, 0, 0, jeanL]], { segs: 20, capBot: 1 }),
      // creases behind the knee and the stacked hem
      ...[0.05, 0.12].map((t) => P.at(P.paint(new THREE.TorusGeometry(0.07, 0.0035, 4, 12, 1.6).rotateX(Math.PI / 2).rotateY(Math.PI - 0.8), JEAND), [0, L2 / 2 - t * L2, 0])),
      roll(0.07, 0.011, L2 / 2 - 0.84 * L2, jean, { arc: 4.4, phase: 0.4 }),
      roll(0.073, 0.012, L2 / 2 - 0.94 * L2, jean, { arc: 4.4, phase: 2.6 }),
    ];

    // vulcanised skate shoes: sole with a red stripe, a toe cap, laces, a padded collar
    const canvasW = F(C.shoe, CANVAS);
    const shoe = [
      P.paint(new THREE.CapsuleGeometry(0.057, 0.17, 4, 18).rotateZ(-Math.PI / 2).scale(1, 0.3, 1.0).translate(0.03, 0.016, 0), '#f4f1ea'),
      P.paint(new THREE.CapsuleGeometry(0.058, 0.17, 4, 18).rotateZ(-Math.PI / 2).scale(1, 0.07, 1.01).translate(0.03, 0.022, 0), C.sole),
      P.paint(new THREE.CapsuleGeometry(0.051, 0.155, 4, 18).rotateZ(-Math.PI / 2).scale(1, 0.82, 0.97).translate(0.035, 0.053, 0), canvasW),
      blob(0.05, [1.06, 0.6, 1.0], [0.135, 0.036, 0], '#ece6da', undefined, 16),
      P.at(P.cyl(0.052, 0.054, 0.06, canvasW, 18), [-0.018, 0.088, 0]),
      P.at(P.paint(new THREE.TorusGeometry(0.052, 0.012, 6, 18).rotateX(Math.PI / 2), '#f6f3ec'), [-0.018, 0.118, 0]),
      blob(0.034, [1.5, 0.35, 0.75], [0.065, 0.098, 0], canvasW, [0, 0, -0.32]),
      ...[0.04, 0.065, 0.09].map((x) => P.at(P.box(0.007, 0.006, 0.05, '#f8f6f0'), [x, 0.103 - (x - 0.04) * 0.33, 0], [0, (x * 60) % 2 > 1 ? 0.35 : -0.35, -0.32])),
    ];
    return { torso, head, lamp: [R * 0.6, -R * 1.04], upperArm, foreArm, thigh, shin, shoe };
  },
};
