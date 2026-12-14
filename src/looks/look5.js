// 5 · Dot: athletic build, big curls, tank top and basketball shorts, striped tube socks.
import { bolt } from './graphics.js';

export default {
  id: 5,
  name: 'Dot',
  blurb: 'Athletic build with big curls: yellow tank, red shorts, striped socks, green deck.',
  dims: { shW: 0.225, headR: 0.158, A1: 0.29, A2: 0.28 },
  board: { graphic: bolt('#2f9e5b', '#ffffff', '#1d6b3c'), wheel: '#ffd23f', core: '#2a2c31', wood: '#d9b47c' },
  build({ d, P }) {
    const C = {
      top: '#ffcf33', trim: '#2f9e5b', shorts: '#e0473a', shortsTrim: '#ffffff', skin: '#6b4228', hair: '#1a1411',
      sock: '#f6f3ec', shoe: '#f6f3ec', sole: '#e0473a', dark: '#1d1f24',
    };
    const L = d.chest;
    const torso = [
      P.pelvis({ r: 0.155, s: [0.95, 0.78, 1.22], color: C.shorts }),
      P.torso({ d, waist: 0.15, chest: 0.2, sx: 0.82, sz: 1.08, color: C.top, top: 0.85,
        bands: [{ y0: -1, y1: 0.06, color: C.trim }] }),
      // bare shoulders, a tank-top strap over each
      ...P.shoulders({ d, r: 0.066, color: C.skin }),
      P.ball(0.05, [1.3, 0.5, 0.75], [0, L - 0.005, 0.15], C.top),
      P.ball(0.05, [1.3, 0.5, 0.75], [0, L - 0.005, -0.15], C.top),
      P.neck({ d, r: 0.058, color: C.skin }),
      P.at(P.torus(0.07, 0.014, C.trim), [0.0, L + 0.02, 0], [Math.PI / 2, 0, 0]),
      // number on the back and chest
      P.ball(0.055, [0.22, 1, 1], [-0.158, 0.3, 0], C.trim),
      P.ball(0.045, [0.22, 1, 1], [0.158, 0.3, 0], C.trim),
    ];
    const head = [];
    P.face(head, d.headR, { skin: C.skin, eyes: 'dots', brows: C.hair, smile: '#3a1f14' });
    P.curls(head, d.headR, { color: C.hair, size: 0.34 });
    const lamp = P.band(head, d.headR, { color: C.trim, y: 0.26, tilt: 0.25, size: 1.16, tube: 0.07 });
    return {
      torso, head, lamp,
      ...P.arms({ d, sleeve: 'none', top: C.top, skin: C.skin, upper: [0.072, 0.06], fore: [0.062, 0.054], handR: 0.05, wrist: C.trim }),
      ...P.legs({ d, pants: 'shorts', cloth: C.shorts, skin: C.skin, thigh: [0.098, 0.082], shin: [0.084, 0.07],
        shortsLen: 0.7, shortsR: [0.112, 0.112], bands: [{ t0: 0.62, t1: 0.7, color: C.shortsTrim }], sock: C.sock,
        sockBands: [{ t0: 0.54, t1: 0.58, color: C.trim }, { t0: 0.62, t1: 0.66, color: C.shorts }] }),
      shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: '#ffffff', lace: '#ffffff', stripe: C.sole, collar: C.shoe, high: true }),
    };
  },
};
