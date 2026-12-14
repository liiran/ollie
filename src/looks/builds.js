// Eight body builds, all in today's outfit exactly (mustard hoodie with its darker hood, red
// beanie with a cream pom, navy pants, white shoes with red soles, the pink board). Only the body changes: proportions, limb shapes, the torso's
// shape and the stance. Each one is a look for rig.js, so any of them can replace the game's skater.
import sunnyLook from './look1.js';

const C = {
  top: '#f2ad2f', topDark: '#d99520', pants: '#2e416f', skin: '#e8b18b', shoe: '#f3efe6',
  sole: '#cf3b33', hat: '#d43c33', hatDark: '#b9302a', hair: '#5a3a22', mouth: '#9a5a48',
};

// shoulders sit just inside the edge of the chest, so the arm joins the body cleanly
const shoulderOf = (t) => t.chest * t.sz * 0.96 + 0.012;

// b: { id, name, blurb, dims, torso, pelvis, upper, fore, upperMid, foreMid, thigh, shin, thighMid,
//      shinMid, handR, handStretch, shoe, neckR, segs, torsoSegs, flat, face }
function sunny(b) {
  const T = { waist: 0.165, chest: 0.175, sx: 0.88, sz: 1.08, square: 0, ...b.torso };
  const dims = { ...b.dims };
  if (dims.shW === undefined && b.torso) dims.shW = shoulderOf(T);
  return {
    id: b.id, name: b.name, blurb: b.blurb, dims, flat: !!b.flat, board: sunnyLook.board,
    build({ d, P }) {
      const L = d.chest, k = T.chest / 0.175, segs = b.segs;
      const neckR = b.neckR || 0.055;
      const torso = [
        P.pelvis({ r: 0.15, s: [0.95, 0.78, 1.22], ...b.pelvis, color: C.pants, segs: segs ? segs + 2 : 14 }),
        P.torso({ d, ...T, color: C.top, segs: b.torsoSegs || 14 }),
        ...P.shoulders({ d, r: (b.upper || [0.062])[0] * 1.06, color: C.top }),
        P.neck({ d, r: neckR, color: C.skin }),
        // today's hood: lying on the back, rolled round the neck
        P.ball(0.1 * k, [0.75, 0.62, 1.35], [-0.105 * k, L + 0.02, 0], C.topDark),
        P.at(P.torus(neckR + 0.02, 0.034, C.topDark), [0, L + 0.04, 0], [Math.PI / 2, 0, 0]),
      ];
      const head = [];
      P.face(head, d.headR, { skin: C.skin, eyes: 'dots', brows: C.hair, smile: C.mouth, ...b.face });
      P.beanie(head, d.headR, { color: C.hat, lift: 0.16 });
      return {
        torso, head,
        ...P.arms({ d, sleeve: 'long', top: C.top, skin: C.skin, upper: b.upper, fore: b.fore,
          upperMid: b.upperMid, foreMid: b.foreMid, handR: b.handR || 0.052, handStretch: b.handStretch, segs: segs || 10 }),
        ...P.legs({ d, pants: 'long', cloth: C.pants, skin: C.skin, thigh: b.thigh, shin: b.shin,
          thighMid: b.thighMid, shinMid: b.shinMid, segs }),
        shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: '#ffffff', lace: '#ffffff', s: b.shoe || 1 }),
      };
    },
  };
}

export const BUILDS = [
  sunny({
    id: 1, name: 'Today, tidied',
    blurb: "Today's sizes exactly: same height, legs and arms, with neater joins and a cleaner face.",
    dims: {},
  }),
  sunny({
    id: 2, name: 'Toy',
    blurb: 'Chunky vinyl toy: big round head, short thick legs and arms, mitten hands, big shoes.',
    dims: { L1: 0.35, L2: 0.35, A1: 0.24, A2: 0.23, chest: 0.4, hipW: 0.115, headR: 0.22, neckGap: 0.08, stand: 0.98 },
    torso: { waist: 0.19, chest: 0.2, sx: 0.95, sz: 1.12, hips: 0.2 },
    pelvis: { r: 0.17 },
    upper: [0.078, 0.074], fore: [0.074, 0.07], thigh: [0.105, 0.1], shin: [0.095, 0.09],
    handR: 0.07, handStretch: 1.0, shoe: 1.22, neckR: 0.07, segs: 12, face: { eyes: 'big' },
  }),
  sunny({
    id: 3, name: 'Lanky',
    blurb: 'Tall and thin: long legs and arms, long neck, a small head and a forward slouch.',
    dims: { L1: 0.5, L2: 0.5, A1: 0.32, A2: 0.31, chest: 0.52, hipW: 0.085, headR: 0.145, neckGap: 0.13, lean: 0.16 },
    torso: { waist: 0.135, chest: 0.15, sx: 0.85, sz: 1.05 },
    pelvis: { r: 0.13 },
    upper: [0.05, 0.046], fore: [0.046, 0.042], thigh: [0.07, 0.06], shin: [0.06, 0.055],
    handR: 0.047, handStretch: 1.35, shoe: 1.08, neckR: 0.045, face: { shape: [0.95, 1.08, 1] },
  }),
  sunny({
    id: 4, name: 'Athletic',
    blurb: 'Closer to real proportions: smaller head, broad square shoulders, narrow waist, tapered legs with calves.',
    dims: { L1: 0.46, L2: 0.45, A1: 0.3, A2: 0.28, chest: 0.5, hipW: 0.095, headR: 0.14, neckGap: 0.105, lean: 0.08 },
    torso: { waist: 0.145, chest: 0.195, sx: 0.82, sz: 1.2, hips: 0.155, square: 0.6 },
    pelvis: { r: 0.145, s: [0.95, 0.8, 1.2] },
    upper: [0.066, 0.052], upperMid: 0.064, fore: [0.056, 0.044], foreMid: 0.058,
    thigh: [0.096, 0.068], thighMid: 0.088, shin: [0.074, 0.056], shinMid: 0.076,
    handR: 0.046, handStretch: 1.3, neckR: 0.058, face: { shape: [0.95, 1.06, 1] },
  }),
  sunny({
    id: 5, name: 'Big-head kid',
    blurb: 'Small and young: a huge head on a short body, short little limbs, big eyes.',
    dims: { L1: 0.33, L2: 0.33, A1: 0.22, A2: 0.21, chest: 0.36, hipW: 0.09, headR: 0.24, neckGap: 0.07 },
    torso: { waist: 0.15, chest: 0.155, sx: 0.92, sz: 1.06 },
    pelvis: { r: 0.135 },
    upper: [0.055, 0.052], fore: [0.052, 0.05], thigh: [0.08, 0.075], shin: [0.072, 0.068],
    handR: 0.058, handStretch: 1.05, shoe: 1.12, neckR: 0.05, face: { eyes: 'big', blush: '#f29a95' },
  }),
  sunny({
    id: 6, name: 'Stocky',
    blurb: 'Heavy and solid: round belly, wide hips, thick short legs, a low wide stance.',
    dims: { L1: 0.4, L2: 0.39, A1: 0.27, A2: 0.26, chest: 0.46, hipW: 0.115, headR: 0.168, neckGap: 0.09, stand: 0.96 },
    torso: { waist: 0.235, chest: 0.205, sx: 1.06, sz: 1.12, hips: 0.215 },
    pelvis: { r: 0.18, s: [0.95, 0.78, 1.2] },
    upper: [0.075, 0.068], fore: [0.068, 0.06], thigh: [0.11, 0.092], thighMid: 0.106, shin: [0.09, 0.078],
    handR: 0.062, shoe: 1.12, neckR: 0.07, face: { shape: [1.04, 0.98, 1] },
  }),
  sunny({
    id: 7, name: 'Blocky',
    blurb: "Today's size cut low-poly: six-sided limbs, a boxy chest with square shoulders, a faceted head.",
    dims: { L1: 0.44, L2: 0.44, A1: 0.28, A2: 0.27, chest: 0.48, hipW: 0.105, headR: 0.17 },
    torso: { waist: 0.17, chest: 0.185, sx: 0.9, sz: 1.1, hips: 0.17, square: 1 },
    pelvis: { r: 0.155 },
    upper: [0.064, 0.064], fore: [0.06, 0.06], thigh: [0.09, 0.088], shin: [0.08, 0.08],
    handR: 0.056, handStretch: 1.1, shoe: 1.05, segs: 6, torsoSegs: 8, flat: true, face: { segs: 8 },
  }),
  sunny({
    id: 8, name: 'Low stance',
    blurb: 'Sporty skater crouch: knees bent, leaning into the ride, long arms, tapered legs.',
    dims: { L1: 0.44, L2: 0.44, A1: 0.3, A2: 0.29, chest: 0.47, hipW: 0.105, headR: 0.165, stand: 0.85, lean: 0.26 },
    torso: { waist: 0.16, chest: 0.185, sx: 0.86, sz: 1.12, hips: 0.165, square: 0.3 },
    pelvis: { r: 0.152 },
    upper: [0.064, 0.054], upperMid: 0.062, fore: [0.056, 0.046],
    thigh: [0.094, 0.072], thighMid: 0.09, shin: [0.076, 0.06], shinMid: 0.074,
    handR: 0.052, shoe: 1.06,
  }),
];
