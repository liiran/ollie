// 3 · Reed: tall and slim. Backwards cap, blue ringer tee, slim black jeans with rolled cuffs.
import { checker } from './graphics.js';

export default {
  id: 3,
  name: 'Reed',
  blurb: 'Tall and slim: backwards green cap, blue ringer tee, black jeans, checker deck.',
  dims: { L1: 0.47, L2: 0.47, A1: 0.3, A2: 0.29, chest: 0.5, hipW: 0.09, shW: 0.19, headR: 0.15, neckGap: 0.115 },
  board: { graphic: checker('#1d1f24', '#f3efe6', '#2f9e5b'), wheel: '#f3efe6', wood: '#d9b47c' },
  build({ d, P }) {
    const C = {
      top: '#2f6fd1', trim: '#f3efe6', jeans: '#25272d', cuff: '#4f6f9a', skin: '#f1c7a6', hair: '#1f1a17',
      cap: '#2f9e5b', brim: '#f1e8d6', shoe: '#1d1f24', sole: '#f3efe6',
    };
    const L = d.chest;
    const torso = [
      P.pelvis({ r: 0.14, s: [0.95, 0.8, 1.2], color: C.jeans }),
      P.torso({ d, waist: 0.145, chest: 0.16, sx: 0.85, sz: 1.08, color: C.top, bands: [{ y0: -1, y1: 0.05, color: C.top }] }),
      ...P.shoulders({ d, r: 0.072, color: C.top }),
      P.neck({ d, r: 0.05, color: C.skin }),
      P.at(P.torus(0.06, 0.017, C.trim), [0, L + 0.04, 0], [Math.PI / 2, 0, 0]),
      // a small green pocket print on the chest
      P.ball(0.035, [0.25, 1, 1], [0.135, 0.34, -0.07], C.trim),
    ];
    const head = [];
    P.face(head, d.headR, { skin: C.skin, eyes: 'dots', brows: C.hair, smile: '#9a5a48' });
    P.capBack(head, d.headR, { color: C.cap, brim: C.brim, button: C.brim, hair: C.hair });
    const R = d.headR;
    return {
      torso, head, lamp: [R * 0.5, -R * 1.02],
      ...P.arms({ d, sleeve: 'short', top: C.top, skin: C.skin, upper: [0.064, 0.058], fore: [0.058, 0.052], handR: 0.052,
        sleeveLen: 0.5, sleeveR: [0.074, 0.07], sleeveBands: [{ t0: 0.4, t1: 0.5, color: C.trim }], wrist: '#1d1f24' }),
      ...P.legs({ d, pants: 'long', cloth: C.jeans, skin: C.skin, thigh: [0.088, 0.075], shin: [0.072, 0.066], cuff: C.cuff }),
      shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: C.sole, lace: C.sole, stripe: C.sole }),
    };
  },
};
