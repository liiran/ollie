// 2 · Bolt: a chunky toy figure. Big head in a shiny helmet, short thick limbs, tee and shorts,
// knee pads and tube socks, big high-tops.
import { stars } from './graphics.js';

export default {
  id: 2,
  name: 'Bolt',
  blurb: 'Chunky toy build: big head in a shiny blue helmet, tee, shorts and knee pads.',
  dims: { L1: 0.37, L2: 0.37, A1: 0.245, A2: 0.235, chest: 0.42, hipW: 0.112, shW: 0.225, headR: 0.215, neckGap: 0.085 },
  board: { graphic: stars('#ffd23f', '#e8453c', '#ffffff'), wheel: '#e8453c', core: '#ffffff', wood: '#e0b873' },
  build({ d, P }) {
    const C = {
      top: '#e8453c', topDark: '#c3342d', shorts: '#d8c39a', skin: '#c98e62', sock: '#f6f3ec',
      helmet: '#2f7de1', pad: '#4a4e57', shoe: '#f6f3ec', sole: '#2a2c31', accent: '#ffd23f',
    };
    const L = d.chest;
    const torso = [
      P.pelvis({ r: 0.165, s: [0.95, 0.76, 1.24], color: C.shorts }),
      P.torso({ d, waist: 0.19, chest: 0.2, sx: 0.92, sz: 1.1, color: C.top, bands: [{ y0: -1, y1: 0.06, color: C.topDark }] }),
      ...P.shoulders({ d, r: 0.082, color: C.top }),
      P.neck({ d, r: 0.068, color: C.skin }),
      P.at(P.torus(0.07, 0.022, C.topDark), [0, L + 0.035, 0], [Math.PI / 2, 0, 0]),
      // big yellow star badge on the chest and a stripe down each side
      P.ball(0.07, [0.25, 1, 1], [0.178, 0.25, 0], C.accent),
      P.ball(0.05, [0.3, 1.6, 0.3], [0, 0.22, 0.213], C.accent),
      P.ball(0.05, [0.3, 1.6, 0.3], [0, 0.22, -0.213], C.accent),
    ];
    const head = [], headGloss = [];
    P.face(head, d.headR, { skin: C.skin, eyes: 'big', brows: '#3a2a1e', smile: '#7a3b2a' });
    P.helmet(head, headGloss, d.headR, { color: C.helmet, stripe: C.accent });
    const R = d.headR;
    return {
      torso, head, headGloss, lamp: [R * 0.56, -R * 1.12],
      ...P.arms({ d, sleeve: 'short', top: C.top, skin: C.skin, upper: [0.074, 0.068], fore: [0.068, 0.062], handR: 0.066,
        sleeveLen: 0.5, sleeveR: [0.088, 0.084], sleeveBands: [{ t0: 0.42, t1: 0.5, color: C.topDark }], elbowPad: C.pad }),
      ...P.legs({ d, pants: 'shorts', cloth: C.shorts, skin: C.skin, thigh: [0.104, 0.094], shin: [0.094, 0.088],
        shortsLen: 0.62, shortsR: [0.118, 0.115], sock: C.sock,
        sockBands: [{ t0: 0.56, t1: 0.6, color: C.top }, { t0: 0.64, t1: 0.68, color: C.top }], kneePad: C.pad, kneePadR: 0.92 }),
      shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: '#ffffff', lace: C.top, stripe: C.helmet, collar: C.shoe, high: true, s: 1.14 }),
    };
  },
};
