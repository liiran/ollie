// 6 · Marlo: stocky and laid back. Bucket hat and shades, striped long-sleeve, wide cuffed jeans.
import { rainbow } from './graphics.js';

const NAVY = '#24345c', CREAM = '#f3ead8';

export default {
  id: 6,
  name: 'Marlo',
  blurb: 'Stocky and laid back: red bucket hat, shades, striped long-sleeve, wide cuffed jeans.',
  dims: { chest: 0.46, shW: 0.215, headR: 0.17, A1: 0.27, A2: 0.26 },
  board: { graphic: rainbow(['#e8453c', '#f28c28', '#ffd23f', '#2f9e5b', '#2f7de1'], CREAM), wheel: '#f28c28', core: '#f3ead8', wood: '#d9b47c' },
  build({ d, P }) {
    const C = {
      hat: '#d8452f', band: '#f3ead8', jeans: '#4d74b3', cuff: '#8fb0de', skin: '#d39a6a', hair: '#3a261a',
      shoe: '#e9e2d3', sole: '#8a5a22',
    };
    const L = d.chest;
    // stripes round the body, and down the sleeves
    const stripes = [];
    for (let i = 0; i < 6; i++) stripes.push({ y0: 0.06 + i * 0.075, y1: 0.06 + i * 0.075 + 0.037, color: NAVY });
    const sleeveBands = [];
    for (let i = 0; i < 5; i++) sleeveBands.push({ t0: 0.08 + i * 0.2, t1: 0.18 + i * 0.2, color: NAVY });
    const torso = [
      P.pelvis({ r: 0.16, s: [0.95, 0.78, 1.22], color: C.jeans }),
      P.torso({ d, waist: 0.185, chest: 0.188, sx: 0.92, sz: 1.1, color: CREAM, bands: [{ y0: -1, y1: 0.03, color: NAVY }, ...stripes] }),
      ...P.shoulders({ d, r: 0.072, color: NAVY }),
      P.neck({ d, r: 0.06, color: C.skin }),
      P.at(P.torus(0.07, 0.02, NAVY), [0, L + 0.035, 0], [Math.PI / 2, 0, 0]),
    ];
    const head = [], headGloss = [];
    P.face(head, d.headR, { skin: C.skin, eyes: 'dots', smile: '#7a3b2a' });
    head.push(P.ball(d.headR, [1.03, 0.6, 1.03], [0, -d.headR * 0.05, d.headR * 0.16], C.hair));
    P.bucketHat(head, d.headR, { color: C.hat, band: C.band, tilt: 0.26 });
    P.shades(headGloss, d.headR, { lens: '#1d2230' });
    const R = d.headR;
    return {
      torso, head, headGloss, lamp: [R * 0.5, -R * 1.08],
      ...P.arms({ d, sleeve: 'long', top: CREAM, skin: C.skin, cuff: NAVY, upper: [0.07, 0.064], fore: [0.064, 0.058], sleeveBands, foreBands: sleeveBands.slice(0, 4) }),
      ...P.legs({ d, pants: 'long', cloth: C.jeans, skin: C.skin, thigh: [0.1, 0.09], shin: [0.088, 0.1], cuff: C.cuff }),
      shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: C.shoe, lace: C.band, collar: C.shoe, s: 1.05 }),
    };
  },
};
