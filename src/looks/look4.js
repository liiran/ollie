// 4 · Moss: hood up and big headphones. Roomy purple hoodie, charcoal joggers, lime shoes.
import { sunset } from './graphics.js';

export default {
  id: 4,
  name: 'Moss',
  blurb: 'Hood up with big orange headphones: roomy purple hoodie, charcoal joggers, lime shoes.',
  dims: { headR: 0.16, shW: 0.215 },
  board: { graphic: sunset('#6a3fb5', '#ff6f61', '#ffd23f', '#6a3fb5'), wheel: '#c6f04a', core: '#2a2c31', wood: '#d9b47c' },
  build({ d, P }) {
    const C = {
      top: '#7b4fd6', topDark: '#6340b4', pants: '#3b3f48', cuff: '#2c2f36', skin: '#a4673f', hair: '#1f1a17',
      phones: '#ff8a3d', shoe: '#c6f04a', sole: '#f3efe6', dark: '#1d1f24',
    };
    const L = d.chest;
    const torso = [
      P.pelvis({ r: 0.155, s: [0.95, 0.78, 1.22], color: C.pants }),
      P.torso({ d, waist: 0.18, chest: 0.186, sx: 0.92, sz: 1.12, color: C.top, bands: [{ y0: -1, y1: 0.085, color: C.topDark }] }),
      ...P.shoulders({ d, r: 0.07, color: C.top }),
      P.neck({ d, r: 0.06, color: C.skin }),
      P.ball(0.105, [0.32, 0.6, 1.15], [0.15, 0.17, 0], C.topDark),
      P.at(P.cyl(0.008, 0.008, 0.12, '#f3efe6', 6), [0.16, L - 0.05, 0.04]),
      P.at(P.cyl(0.008, 0.008, 0.12, '#f3efe6', 6), [0.16, L - 0.05, -0.04]),
    ];
    const head = [], headGloss = [];
    P.face(head, d.headR, { skin: C.skin, eyes: 'dots', brows: C.hair, ears: false });
    P.hoodUp(head, d.headR, { color: C.top, rim: C.topDark });
    P.headphones(head, headGloss, d.headR, { band: C.phones, cup: C.phones, wide: 1.2 });
    const R = d.headR;
    return {
      torso, head, headGloss, lamp: [R * 1.0, -R * 0.84],
      ...P.arms({ d, sleeve: 'long', top: C.top, skin: C.skin, cuff: C.topDark, upper: [0.07, 0.064], fore: [0.064, 0.058] }),
      ...P.legs({ d, pants: 'long', cloth: C.pants, skin: C.skin, thigh: [0.094, 0.082], shin: [0.08, 0.066], cuff: C.cuff }),
      shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: C.sole, lace: C.dark, stripe: C.dark, collar: C.dark }),
    };
  },
};
