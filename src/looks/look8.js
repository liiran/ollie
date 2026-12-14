// 8 · Pip: small with a big head. Ponytail and headband, denim overalls over a red long-sleeve.
import { cherries } from './graphics.js';

export default {
  id: 8,
  name: 'Pip',
  blurb: 'Small with a big head: ponytail and headband, denim overalls, red canvas shoes.',
  dims: { L1: 0.39, L2: 0.39, A1: 0.255, A2: 0.245, chest: 0.42, hipW: 0.095, shW: 0.19, headR: 0.195, neckGap: 0.09 },
  board: { graphic: cherries('#9fe3c8', '#ffffff', '#e8453c', '#2f6b3a'), wheel: '#ffffff', core: '#e8453c', wood: '#d9b47c' },
  build({ d, P }) {
    const C = {
      shirt: '#e8453c', denim: '#3f6fb5', denimDark: '#33598f', cuff: '#8fb0de', skin: '#f3c8a4', hair: '#7a4a26',
      band: '#ffd23f', button: '#ffd23f', shoe: '#e8453c', sole: '#f6f3ec', dark: '#1d1f24',
    };
    const L = d.chest;
    const torso = [
      P.pelvis({ r: 0.145, s: [0.95, 0.8, 1.2], color: C.denim }),
      // the overalls cover the body up to the bib; the shirt shows above and on the sides
      P.torso({ d, waist: 0.165, chest: 0.172, sx: 0.9, sz: 1.06, color: C.shirt, bands: [{ y0: -1, y1: 0.17, color: C.denim }] }),
      P.ball(0.1, [0.3, 1.0, 1.0], [0.135, 0.22, 0], C.denim),          // bib
      P.ball(0.06, [0.3, 0.55, 1.0], [0.152, 0.22, 0], C.denimDark),     // bib pocket
      ...P.shoulders({ d, r: 0.068, color: C.shirt }),
      P.neck({ d, r: 0.056, color: C.skin }),
      P.at(P.torus(0.064, 0.02, C.shirt), [0, L + 0.035, 0], [Math.PI / 2, 0, 0]),
    ];
    // straps from the bib over the shoulders to the back, with buttons
    for (const z of [0.07, -0.07]) {
      torso.push(P.ball(0.1, [0.12, 1.0, 0.17], [0.148, 0.31, z], C.denim, [0, 0, 0.14]));
      torso.push(P.ball(0.1, [0.12, 1.05, 0.17], [-0.146, 0.3, z], C.denim, [0, 0, -0.14]));
      torso.push(P.ball(0.05, [1.15, 0.3, 0.34], [0, L + 0.012, z * 1.12], C.denim));
      torso.push(P.ball(0.016, [0.6, 1, 1], [0.162, 0.25, z], C.button));
    }
    const head = [];
    const R = d.headR;
    P.face(head, R, { skin: C.skin, eyes: 'big', brows: C.hair, smile: '#9a4a3a', blush: '#f29a95' });
    P.ponytail(head, R, { hair: C.hair, tie: C.band });
    const lamp = P.band(head, R, { color: C.band, y: 0.34, tilt: 0.24, size: 1.06, tube: 0.075 });
    return {
      torso, head, lamp,
      ...P.arms({ d, sleeve: 'long', top: C.shirt, skin: C.skin, upper: [0.06, 0.055], fore: [0.055, 0.05], handR: 0.054 }),
      ...P.legs({ d, pants: 'long', cloth: C.denim, skin: C.skin, thigh: [0.09, 0.078], shin: [0.076, 0.072], cuff: C.cuff }),
      shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: C.sole, lace: C.sole, collar: C.shoe, s: 1.05 }),
    };
  },
};
