// 1 · Sunny: today's skater, cleaned up. Same sizes, same colours; a shaped hoodie with a hood,
// pocket, cuffs and hem, rounded shoulders, pants that end over the shoes, a tidier beanie.
export default {
  id: 1,
  name: 'Sunny',
  blurb: "Today's skater, cleaned up: mustard hoodie, red beanie, same build.",
  dims: {},
  board: {
    graphic(ctx, w, h) {
      ctx.fillStyle = '#e84f7c';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffd23f';
      for (let i = 0; i < 3; i++) ctx.fillRect(0, h * (0.36 + i * 0.1), w, h * 0.045);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(w / 2, h * 0.18, w * 0.22, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(w / 2, h * 0.82, w * 0.22, 0, Math.PI * 2); ctx.fill();
    },
  },
  build({ d, P }) {
    const C = {
      top: '#f2ad2f', topDark: '#d99520', pants: '#2e416f', skin: '#e8b18b', shoe: '#f3efe6',
      sole: '#cf3b33', hat: '#d43c33', hatDark: '#b9302a', dark: '#1d1f24', hair: '#5a3a22',
    };
    const L = d.chest;
    const torso = [
      P.pelvis({ color: C.pants }),
      P.torso({ d, color: C.top, bands: [{ y0: -1, y1: 0.075, color: C.topDark }] }),
      ...P.shoulders({ d, r: 0.066, color: C.top }),
      P.neck({ d, color: C.skin }),
      // pocket, hood lying on the back, collar and strings
      P.ball(0.1, [0.18, 0.55, 1.1], [0.136, 0.16, 0], C.topDark),
      P.ball(0.1, [0.75, 0.62, 1.35], [-0.105, L + 0.02, 0], C.topDark),
      P.at(P.torus(0.075, 0.034, C.topDark), [0, L + 0.04, 0], [Math.PI / 2, 0, 0]),
      P.at(P.cyl(0.008, 0.008, 0.11, '#f6f1e9', 6), [0.135, L - 0.045, 0.035]),
      P.at(P.cyl(0.008, 0.008, 0.11, '#f6f1e9', 6), [0.135, L - 0.045, -0.035]),
    ];
    const head = [];
    P.face(head, d.headR, { skin: C.skin, eyes: 'dots', brows: C.hair });
    P.beanie(head, d.headR, { color: C.hat, cuff: C.hatDark, hair: C.hair, lift: 0.16 });
    return {
      torso,
      head,
      ...P.arms({ d, sleeve: 'long', top: C.top, skin: C.skin, cuff: C.topDark }),
      ...P.legs({ d, pants: 'long', cloth: C.pants, skin: C.skin }),
      shoe: P.shoe({ upper: C.shoe, sole: C.sole, toe: '#ffffff', lace: '#ffffff', stripe: C.sole }),
    };
  },
};
