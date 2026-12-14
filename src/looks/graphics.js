// Board graphics, painted in code on a 128 x 512 canvas (top of the canvas = the nose).
const TAU = Math.PI * 2;

function star(ctx, x, y, r, n = 5) {
  ctx.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * TAU - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
}

export function stars(bg, fg, dot) {
  return (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = fg;
    star(ctx, w / 2, h * 0.5, w * 0.36);
    ctx.fillStyle = dot;
    for (const [x, y, r] of [[0.28, 0.2, 0.12], [0.72, 0.28, 0.09], [0.3, 0.75, 0.09], [0.7, 0.82, 0.12]]) star(ctx, x * w, y * h, r * w);
  };
}

export function checker(a, b, band) {
  return (ctx, w, h) => {
    const s = w / 4;
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) {
      ctx.fillStyle = ((x + y) / s) % 2 ? a : b;
      ctx.fillRect(x, y, s, s);
    }
    ctx.fillStyle = band;
    ctx.fillRect(0, h * 0.44, w, h * 0.12);
  };
}

export function sunset(top, bottom, sun, line) {
  return (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, top); g.addColorStop(1, bottom);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = sun;
    ctx.beginPath(); ctx.arc(w / 2, h * 0.5, w * 0.34, 0, TAU); ctx.fill();
    ctx.fillStyle = line;
    for (let i = 0; i < 4; i++) ctx.fillRect(0, h * (0.5 + i * 0.045), w, h * (0.012 + i * 0.006));
  };
}

export function bolt(bg, fg, edge) {
  return (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, w * 0.1, h); ctx.fillRect(w * 0.9, 0, w * 0.1, h);
    ctx.fillStyle = fg;
    ctx.beginPath();
    const P = [[0.62, 0.12], [0.28, 0.52], [0.5, 0.52], [0.36, 0.9], [0.74, 0.44], [0.52, 0.44], [0.66, 0.12]];
    for (const [x, y] of P) ctx.lineTo(x * w, y * h);
    ctx.closePath(); ctx.fill();
  };
}

export function rainbow(colors, bg) {
  return (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.5);
    const bw = w * 0.16;
    colors.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fillRect(-h, (i - colors.length / 2) * bw, h * 2, bw);
    });
    ctx.restore();
  };
}

export function flames(bg, outer, inner) {
  return (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    const tongue = (color, scale) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i <= 6; i++) {
        const x = (i / 6) * w;
        const peak = h * (1 - scale * (0.55 + 0.25 * Math.sin(i * 2.1)));
        ctx.lineTo(x - w / 12, peak + h * 0.08);
        ctx.lineTo(x, peak);
      }
      ctx.lineTo(w, h);
      ctx.closePath(); ctx.fill();
    };
    tongue(outer, 1);
    tongue(inner, 0.62);
  };
}

export function cherries(bg, dot, fruit, stem) {
  return (ctx, w, h) => {
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = dot;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 4; x++) {
      ctx.beginPath(); ctx.arc((x + 0.5 + (y % 2) * 0.5) * (w / 4), (y + 0.5) * (h / 16), w * 0.035, 0, TAU); ctx.fill();
    }
    ctx.strokeStyle = stem; ctx.lineWidth = w * 0.04;
    ctx.beginPath(); ctx.moveTo(w * 0.36, h * 0.53); ctx.quadraticCurveTo(w * 0.5, h * 0.4, w * 0.6, h * 0.38); ctx.lineTo(w * 0.64, h * 0.53); ctx.stroke();
    ctx.fillStyle = fruit;
    ctx.beginPath(); ctx.arc(w * 0.36, h * 0.56, w * 0.13, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(w * 0.66, h * 0.56, w * 0.13, 0, TAU); ctx.fill();
  };
}
