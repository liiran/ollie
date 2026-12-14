// 7 · Jett: a bright colour-block windbreaker, spiky hair and a sweatband, black cargo pants.
import { flames } from './graphics.js';

export default {
  id: 7,
  name: 'Jett',
  blurb: 'Colour-block windbreaker, spiky blond hair, red sweatband, black cargos, flame deck.',
  dims: { headR: 0.16, A1: 0.29, A2: 0.28, shW: 0.215 },
  board: { graphic: flames('#1d1f24', '#f2542d', '#ffd23f'), wheel: '#1d1f24', core: '#f2542d', wood: '#d9b47c' },
  build({ d, P }) {
    const C = {
      purple: '#6a3fb5', teal: '#27b3c2', pink: '#ff5d8f', white: '#f6f3ec', pants: '#2a2c31', pocket: '#3a3d44',
      skin: '#f0c09a', hair: '#f2c14e', sweat: '#e8453c', shoe: '#f6f3ec', sole: '#1d1f24',
    };
    const L = d.chest;
    const torso = [
      P.pelvis({ r: 0.155, s: [0.95, 0.78, 1.22], color: C.pants }),
      P.torso({ d, waist: 0.17, chest: 0.183, sx: 0.9, sz: 1.1, color: C.pink, bands: [
        { y0: -1, y1: 0.05, color: C.purple }, { y0: 0.05, y1: 0.2, color: C.purple },
        { y0: 0.2, y1: 0.235, color: C.white }, { y0: 0.235, y1: 0.33, color: C.teal },
      ] }),
      ...P.shoulders({ d, r: 0.074, color: C.pink }),
      P.neck({ d, r: 0.056, color: C.skin }),
      // stand-up collar and a zip
      P.at(P.cyl(0.078, 0.084, 0.05, C.purple, 14), [0, L + 0.035, 0]),
      P.at(P.box(0.012, 0.34, 0.016, C.white), [0.162, 0.25, 0], [0, 0, -0.08]),
    ];
    const head = [];
    P.face(head, d.headR, { skin: C.skin, eyes: 'dots', brows: '#b88a2a', browTilt: -0.15, smile: '#9a5a48' });
    P.spikes(head, d.headR, { color: C.hair, n: 7, len: 0.55 });
    const lamp = P.band(head, d.headR, { color: C.sweat, y: 0.3, tilt: 0.2, size: 1.05, tube: 0.085 });
    return {
      torso, head, lamp,
      ...P.arms({ d, sleeve: 'long', top: C.pink, skin: C.skin, cuff: C.purple, upper: [0.066, 0.06], fore: [0.06, 0.054],
        sleeveBands: [{ t0: 0.55, t1: 2, color: C.teal }] }),
      ...P.legs({ d, pants: 'long', cloth: C.pants, skin: C.skin, thigh: [0.092, 0.08], shin: [0.078, 0.072], cuff: C.pocket,
        bands: [{ t0: 0.45, t1: 0.7, color: C.pocket }] }),
      shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: C.sole, lace: C.sole, stripe: C.sweat, collar: C.sole }),
    };
  },
};
