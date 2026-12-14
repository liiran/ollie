// Your outfit: Chunky (the game's skater) in the clothes the user picked. Same body, sizes, face,
// hands and skin as Chunky (model7.js); new clothes:
// - hat: a black knit earflap hat with thin light-grey lines knitted round it (an original pattern
//   of flowing lines; no logo, no text), a rib binding, braided black and grey cords with tassels
//   from the flaps and the crown. chunky.html can also show a skullcap, beanie or backwards cap.
// - crewneck: a washed navy sweatshirt, roomier than a regular fit, dropped shoulders, a small V
//   stitch under a ribbed collar, ribbed cuffs and hem that bunch at the wrists and waist
// - jeans: dark raw indigo denim, very wide and straight from the hip, long enough to stack and pool
//   over the shoes; a button fly, a little fading and whiskering
// - shoes: slim low-top trainers in smooth black leather, matte black suede on the toe cap, heel,
//   lace strip and a band across the middle, cream laces crossing in five rows, a cream lining at
//   the collar and a thin gum sole, thicker at the heel
import { C, BOARD, P, THREE, stitches } from './common.js';
import { chunkyFace } from './model7.js';

const F = P.fab;
const JACQ = 9, WASHED = 10, LEATHER = 11, SUEDE = 12, RIB = 2, DENIM = 4, PLUSH = 6;

// the outfit's colours. The sweater is kept clearly lighter and bluer than the jeans so the two
// read apart in the game's far view; cream laces and the gum sole light up the feet.
export const OUTFIT = {
  hat: '#1b1c20', hatEdge: '#33343b',
  sweat: '#3b5788', sweatD: '#304a77', sweatL: '#4a6698',
  jean: '#1c2442', jeanD: '#151b33', jeanL: '#2f3d68', thread: '#b9874d', button: '#a8784a',
  leather: '#17181c', suede: '#3a3b42', lace: '#efe7d2', lining: '#e6dcc4', gum: '#c58e55', gumD: '#a8743f',
};
const O = OUTFIT;

// Raise the front of the jean hem where it breaks over the shoe, so the laces and toe show: every
// point below y0 in the shin's bone frame moves up by k times how far it is in front (+X).
function hemBreak(geo, y0, k) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    if (y < y0 && x > 0) p.setY(i, y + Math.min(y0 - y, x * k));
  }
  return geo;
}

// Simple cartoon hands, after the user's skating photos: light and loose, with the wrist bent a
// little toward the palm. Each has a rounded palm, a separate thumb and four short soft fingers.
// The left hand is open and relaxed, with the fingers a little spread and gently curled and the
// thumb held apart. The right is a soft half-closed fist.
// Forearm bone frame: +X is the front (thumb side), the hand hangs down -Y from the wrist.
// side is +1 for the left hand and -1 for the right, so the palm faces the body when the arm
// hangs and faces down when the arm reaches out to the side.
function hand(A2, side) {
  const skin = C.skin, z = side; // z: toward the palm
  const g = [blob(0.041, [1.0, 1.08, 0.66], [0, -0.03, z * 0.003], skin, undefined, 18)]; // palm
  const xs = [0.026, 0.009, -0.008, -0.024];
  if (side > 0) {
    // open: fingers fanned a little and curled gently toward the palm
    xs.forEach((x, i) => {
      const len = [0.026, 0.03, 0.028, 0.022][i];
      const fan = (x / 0.024) * 0.16;
      g.push(cap(0.0122, len, [x * 1.1, -0.074 - (i === 1 || i === 2 ? 0.003 : 0), z * 0.008], [-z * 0.42, 0, -fan], skin, 8));
    });
    g.push(cap(0.013, 0.027, [0.042, -0.03, z * 0.012], [-z * 0.25, 0, 0.75], skin, 8)); // thumb, held apart
  } else {
    // soft fist: fingers folded under toward the palm, the thumb resting along them
    xs.forEach((x, i) => {
      g.push(cap(0.013, 0.012, [x, -0.066, z * 0.017], [-z * 1.35, 0, 0], skin, 8));
    });
    g.push(cap(0.013, 0.022, [0.034, -0.045, z * 0.024], [-z * 0.9, 0, 0.45], skin, 8)); // thumb
  }
  // the wrist droops a little toward the palm, then the hand goes to the end of the forearm
  const droop = new THREE.Matrix4().makeRotationX(-z * 0.3);
  // a touch bigger than Chunky's old hand so it reads at the end of the roomy sleeve
  const out = g.map((geo) => geo.applyMatrix4(droop).scale(1.2, 1.2, 1.2).translate(0, -A2 / 2, 0));
  out.unshift(P.at(P.cyl(0.03, 0.032, 0.034, skin, 14), [0, -A2 / 2 + 0.008, 0])); // wrist, inside the cuff
  return out;
}

// ---- the skullcap: a snug knit cap that follows Chunky's head a few millimetres off the scalp.
// Chunky's head (model7.js chunkyFace) is a loft of rounded-square rings; the cap uses the same
// rings, pushed out by `thick` from a point inside the head, from its edge up to the crown. The
// edge runs just above the brows at the front (the brows top out at 0.29 R), comes down over the
// tops of the ears at the sides (they top out at 0.09 R; the cap swells softly over them) and
// sits low at the back. At the edge the knit rolls under to the scalp, so there is no gap.
const HEAD_RINGS = [[-0.95, 0, 0], [-0.9, 0.55, 0.62], [-0.6, 0.95, 0.98], [0.2, 1.0, 1.0], [0.75, 0.85, 0.85], [0.98, 0, 0]];
function headPoint(R, y, a, out, round = false, sq = 2.6) {
  // the head surface at height y (in R) and angle a round the head (a = 0 faces +X, the side)
  let k = 0;
  while (k < HEAD_RINGS.length - 2 && y > HEAD_RINGS[k + 1][0]) k++;
  const [y0, rx0, rz0] = HEAD_RINGS[k], [y1, rx1, rz1] = HEAD_RINGS[k + 1];
  const t = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
  let rx = rx0 + (rx1 - rx0) * t, rz = rz0 + (rz1 - rz0) * t;
  // over the crown the knit rounds off the head's flat top instead of following its point
  if (round && k === HEAD_RINGS.length - 2) { rx = rx0 * (1 - t * t); rz = rz0 * (1 - t * t); }
  const e = 2 / sq, ca = Math.cos(a), sa = Math.sin(a);
  // the head loft is turned a quarter round Y: its x is the side, its z the front-back
  const lx = rx * Math.sign(ca) * Math.abs(ca) ** e, lz = rz * Math.sign(sa) * Math.abs(sa) ** e;
  return out.set(lz * R, y * R, -lx * R);
}
function skullcap(R, knit, edgeColor) {
  const SEG = 48, ROWS = 16, thick = 0.05 * R;
  const ctr = new THREE.Vector3(0, 0.15 * R, 0);
  const edgeY = (dir) => {
    // dir: unit vector in the head's x-z plane; front is -Z. The edge holds just above the brows
    // across the whole face (they reach 30 degrees round from the middle), comes down over the
    // tops of the ears at the sides and a little lower at the back.
    const f = Math.atan2(Math.abs(dir.x), -dir.z);
    const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    return 0.4 - 0.45 * sm(0.62, 1.45, f) - 0.05 * sm(1.6, Math.PI, f);
  };

  // the edge: rows tucked in to the scalp, rounding out to the knit (a soft roll, no shelf)
  const EDGE = [[-0.03, 0.002], [-0.024, 0.6], [-0.01, 0.97], [0.012, 1.08]];
  const NR = EDGE.length + ROWS;
  const pos = [], col = [], fb = [], idx = [];
  const p = new THREE.Vector3(), d = new THREE.Vector3(), out = new THREE.Vector3();
  const cK = new THREE.Color(knit.c), cE = new THREE.Color(edgeColor.c);
  for (let i = 0; i < NR; i++) {
    for (let k = 0; k < SEG; k++) {
      const a = (k / SEG) * Math.PI * 2;
      headPoint(R, 0, a, p);
      d.set(p.x, 0, p.z).normalize();
      const y0 = edgeY(d);
      const v = (i - EDGE.length + 1) / ROWS;
      const y = i < EDGE.length ? y0 + EDGE[i][0] : y0 + 0.012 + (0.985 - y0 - 0.012) * (1 - (1 - v) * (1 - v));
      headPoint(R, Math.min(y, 0.985), a, p, true);
      let off = thick * (i < EDGE.length ? EDGE[i][1] : 1);
      // a soft swell over the tops of the ears (they stand out from the head)
      const ear = Math.min(1, Math.max(0, Math.abs(d.x) - 0.86) / 0.12);
      const ey = Math.min(1, Math.abs(y - 0.02) / 0.4);
      off += 0.065 * R * ear * 0.5 * (1 + Math.cos(Math.PI * ey));
      p.addScaledVector(out.copy(p).sub(ctr).normalize(), off);
      pos.push(p.x, p.y, p.z);
      const c = i < EDGE.length ? cE : cK;
      col.push(c.r, c.g, c.b);
      fb.push(i < EDGE.length ? edgeColor.f : knit.f);
    }
  }
  const top = pos.length / 3;
  pos.push(0, 0.98 * R + thick, 0);
  col.push(cK.r, cK.g, cK.b);
  fb.push(knit.f);
  for (let i = 0; i < NR - 1; i++) {
    for (let k = 0; k < SEG; k++) {
      const a = i * SEG + k, b = i * SEG + ((k + 1) % SEG);
      idx.push(a, a + SEG, b, b, a + SEG, b + SEG);
    }
  }
  for (let k = 0; k < SEG; k++) idx.push((NR - 1) * SEG + k, top, (NR - 1) * SEG + ((k + 1) % SEG));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('fab', new THREE.Float32BufferAttribute(fb, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}

// ---- the hats to choose from on chunky.html (the game wears the skullcap above until one is picked).
// shell(): a knit or cloth shell over Chunky's head, like skullcap() but laid out by angle round the
// head (a = 0 at the face, PI at the back), so its edge can hold the brow line across the whole
// face and drop away only past the temples. Spec:
//   edge(a): the edge height (in R); rows: [dy above the edge, offset in R] for the edge, tucked
//   in to the scalp first; body(a, y): the offset (m) of the rows above, up to the crown;
//   swell(a, y): extra offset (m) everywhere (over the ears); col(a, y, edgeRow): the colour;
//   hole(a, y): leave an opening there; warp(p, s): move a point (s = 0 at the edge .. 1 at the top).
const smooth01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const sideOf = (a) => { const m = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); return m > Math.PI ? 2 * Math.PI - m : m; };
function shell(R, { edge, rows: EDGE, body, swell = () => 0, col, hole = () => false, warp, sq = () => 2.6, dome, ROWS = 20, SEG = 64 }) {
  const ctr = new THREE.Vector3(0, 0.15 * R, 0), out = new THREE.Vector3();
  const top = 0.985;
  const NR = EDGE.length + ROWS;
  const yOf = (i, a) => {
    const y0 = edge(a);
    if (i < EDGE.length) return y0 + EDGE[i][0];
    const yb = y0 + EDGE[EDGE.length - 1][0], v = (i - EDGE.length + 1) / ROWS;
    return yb + (top - yb) * (1 - (1 - v) * (1 - v));
  };
  const dC = dome && new THREE.Vector3(...dome.c).multiplyScalar(R), dR = dome && new THREE.Vector3(...dome.r).multiplyScalar(R);
  const point = (a, y, offM, target, edgeRow = false) => {
    // rounder than the head toward the crown (sq 2 is round), so a hat isn't a box
    headPoint(R, Math.min(y, top), a, target, true, sq(Math.min(1, Math.max(0, (y - edge(a)) / (top - edge(a))))));
    target.addScaledVector(out.copy(target).sub(ctr).normalize(), offM);
    if (dome && !edgeRow) {
      // dome: out to a soft ellipsoid over the head wherever that is further out than the knit
      // following the head (so never closer to the head than that)
      const dist = target.distanceTo(ctr), dir = out.copy(target).sub(ctr).normalize();
      const o = ctr.clone().sub(dC).divide(dR), v = dir.clone().divide(dR);
      const A = v.dot(v), B = 2 * o.dot(v), Cc = o.dot(o) - 1, disc = B * B - 4 * A * Cc;
      if (disc > 0) { const t = (-B + Math.sqrt(disc)) / (2 * A); if (t > dist) target.copy(ctr).addScaledVector(dir, t); }
    }
    if (warp) warp(target, Math.min(1, Math.max(0, (y - edge(a)) / (top - edge(a)))));
    return target;
  };
  const offAt = (i, a, y) => (i < EDGE.length ? EDGE[i][1] * R : body(a, y)) + swell(sideOf(a), y);
  const pos = [], colA = [], fb = [], prm = [], idx = [];
  const p = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < NR; i++) {
    for (let k = 0; k < SEG; k++) {
      const a = (k / SEG) * Math.PI * 2, y = yOf(i, a);
      point(a, y, offAt(i, a, y), p, i < EDGE.length);
      pos.push(p.x, p.y, p.z);
      const cc = col(sideOf(a), y, i < EDGE.length);
      c.set(cc.c);
      colA.push(c.r, c.g, c.b);
      fb.push(cc.f || 0);
      prm.push([a, y]);
    }
  }
  const apex = pos.length / 3;
  point(0, top, body(0, top), p);
  pos.push(p.x, p.y + 0.004 * R, p.z);
  const cc = col(0, top, false); c.set(cc.c); colA.push(c.r, c.g, c.b); fb.push(cc.f || 0); prm.push([0, top]);
  // a triangle is left out where its middle falls in the opening
  const open = (...vs) => {
    let a = 0, y = 0, sx = 0, sy = 0;
    for (const v of vs) { sx += Math.cos(prm[v][0]); sy += Math.sin(prm[v][0]); y += prm[v][1]; }
    a = Math.atan2(sy, sx);
    return hole(sideOf(a), y / vs.length);
  };
  const add = (a, b, cI) => { if (!open(a, b, cI)) idx.push(a, b, cI); };
  for (let i = 0; i < NR - 1; i++) {
    for (let k = 0; k < SEG; k++) {
      const a = i * SEG + k, b = i * SEG + ((k + 1) % SEG);
      add(a, a + SEG, b); add(b, a + SEG, b + SEG);
    }
  }
  for (let k = 0; k < SEG; k++) add((NR - 1) * SEG + k, apex, (NR - 1) * SEG + ((k + 1) % SEG));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colA, 3));
  g.setAttribute('fab', new THREE.Float32BufferAttribute(fb, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  // a point on the shell's surface (plus extra metres out), for seams, trims and the lamp
  const on = (a, y, extra = 0, i = EDGE.length) => point(a, y, offAt(i, a, y) + extra, new THREE.Vector3(), i < EDGE.length);
  return { geo: g.toNonIndexed(), on };
}
// a thin round trim through surface points (seams, bindings, the brim's rolled edge)
const trim = (pts, r, color, closed = false) =>
  P.paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), Math.max(8, pts.length * 3), r, 6, closed), color);
// the headlamp sits just in front of a point on the hat's front: [y, z] in the head frame
const lampAt = (pt) => [pt.y, pt.z - 0.019];

// A: a full knit beanie, deeper on the head. The edge holds just above the brows across the
// face, then drops past the temples to cover the ears fully and reaches the nape at the back. A
// ribbed cuff band is folded up round the bottom; above it the line-knit body hugs the sides and
// rises into a rounded crown with a little slouch toward the back.
function beanie(R) {
  const CUFF = 0.2;
  const knit = F(OUTFIT.hat, JACQ), ribK = F(OUTFIT.hat, RIB), ribE = F(OUTFIT.hatEdge, RIB);
  const edge = (a) => { const f = sideOf(a); return 0.34 - 0.74 * smooth01(0.72, 1.42, f) - 0.2 * smooth01(1.5, Math.PI, f); };
  const sh = shell(R, {
    edge,
    // tucked in at the scalp, the cuff band (thicker), its folded top, then the body
    rows: [[-0.03, 0.003], [-0.024, 0.06], [-0.01, 0.085], [0.02, 0.092], [0.1, 0.094], [CUFF - 0.012, 0.096], [CUFF, 0.088], [CUFF + 0.012, 0.068]],
    body: (a, y) => R * (0.065 + 0.05 * smooth01(0.6, 0.985, y)),
    // a rounded crown: a soft dome over the head, a little to the back
    dome: { c: [0, 0.12, 0.05], r: [1.1, 1.18, 1.14] },
    // the ears stand out from the head; the knit swells over them
    swell: (f, y) => 0.085 * R * Math.cos(Math.min(1, Math.abs(f - 1.62) / 0.5) * Math.PI / 2) ** 2 * Math.cos(Math.min(1, Math.abs(y + 0.12) / 0.38) * Math.PI / 2) ** 2,
    col: (f, y, edgeRow) => (edgeRow ? (y < edge(f) ? ribE : ribK) : knit),
    warp: (p, s) => { const k = s * s * s; p.z += 0.15 * R * k; p.y -= 0.03 * R * k; },
    ROWS: 22,
  });
  return { geo: [sh.geo], lamp: lampAt(sh.on(0, 0.34 + CUFF * 0.5, 0, 4)) };
}

// B: a black six-panel baseball cap worn backwards. The crown fits the head; the brim points back
// over the nape, angled a little down, with a rounded edge. At the forehead is the cap's back: an
// arched opening (the forehead and scalp show through) over a snapback strap with snap studs. The
// crown panels carry the light grey line pattern; the brim is plain; a button sits on top.
function backwardsCap(R) {
  const crown = F(OUTFIT.hat, JACQ), band = F(OUTFIT.hat, 0), strapC = '#101114', stud = '#55575e', brimC = F('#18191d', 0);
  const edge = (a) => { const f = sideOf(a); return 0.33 - 0.18 * smooth01(0.6, 1.4, f) - 0.03 * smooth01(1.4, Math.PI, f); };
  const STRAP = 0.085, ARCH_W = 0.55, ARCH_H = 0.3;
  const archTop = (f) => STRAP + ARCH_H * Math.sqrt(Math.max(0, 1 - (f / ARCH_W) ** 2));
  const sh = shell(R, {
    edge,
    rows: [[-0.025, 0.003], [-0.018, 0.035], [-0.006, 0.05], [0.01, 0.052], [STRAP, 0.052], [STRAP + 0.012, 0.05]],
    body: (a, y) => { const t = smooth01(0.3, 0.985, y); return R * (0.05 + 0.1 * t * t); },
    sq: (s) => 2.6 - 0.4 * smooth01(0.35, 1, s),
    col: (f, y, edgeRow) => (edgeRow && f < ARCH_W + 0.08 ? { c: strapC, f: 0 } : edgeRow ? band : crown),
    // the opening over the strap at the forehead
    hole: (f, y) => f < ARCH_W && y > edge(0) + STRAP + 0.006 && y < edge(0) + archTop(f) - 0.004,
    ROWS: 24,
    SEG: 96,
  });
  const g = [sh.geo];
  // the arch's bound edge, from the strap on one side over the top to the other
  const arch = [];
  for (let k = 0; k <= 24; k++) {
    const f = -ARCH_W + (2 * ARCH_W * k) / 24;
    arch.push(sh.on(f, edge(0) + Math.min(archTop(Math.abs(f)), STRAP + ARCH_H) + 0.004, 0.004 * R));
  }
  g.push(trim(arch, 0.022 * R, OUTFIT.hat));
  // snap studs along the strap
  for (const f of [-0.22, 0, 0.22]) {
    const pt = sh.on(f, edge(0) + STRAP * 0.5, 0.012 * R);
    g.push(P.at(P.paint(new THREE.CylinderGeometry(0.025 * R, 0.025 * R, 0.02 * R, 10).rotateX(Math.PI / 2), stud), [pt.x, pt.y, pt.z], [0, -f * 0.9, 0]));
  }
  // six panel seams from the band to the button (the one at the forehead starts above the arch)
  for (let n = 0; n < 6; n++) {
    const a = (n * Math.PI) / 3, y0 = n === 0 ? edge(0) + STRAP + ARCH_H + 0.03 : edge(a) + 0.03;
    const pts = [];
    for (let k = 0; k <= 12; k++) pts.push(sh.on(a, y0 + ((0.97 - y0) * k) / 12, 0.008 * R));
    g.push(trim(pts, 0.014 * R, '#2c2d33'));
  }
  // the button on top
  const topPt = sh.on(0, 0.985, 0);
  g.push(P.at(P.paint(new THREE.SphereGeometry(0.075 * R, 14, 8).scale(1, 0.55, 1), OUTFIT.hat), [0, topPt.y + 0.012 * R, topPt.z]));
  // the brim: a curved D over the nape, two sheets and a rolled edge
  const U = 20, V = 6, SPAN = 0.95, LEN = 0.85 * R, DROP = 0.3, TH = 0.022 * R;
  const pos = [], col = [], idx = [], fbs = [];
  const sheet = (lift) => {
    const base = pos.length / 3;
    for (let i = 0; i <= U; i++) {
      const u = -1 + (2 * i) / U, a = Math.PI + u * SPAN;
      const inner = sh.on(a, edge(a) + 0.02, 0.0);
      const dir = new THREE.Vector3(inner.x, 0, inner.z).normalize();
      const len = LEN * Math.pow(Math.max(0, 1 - u * u), 0.6);
      for (let j = 0; j <= V; j++) {
        const v = j / V, d = len * v;
        pos.push(inner.x + dir.x * d, inner.y - d * Math.tan(DROP) - 0.22 * R * u * u * v + lift, inner.z + dir.z * d);
        col.push(0, 0, 0); fbs.push(0);
      }
    }
    return base;
  };
  const tri = (a, b, c, up) => {
    const A = new THREE.Vector3().fromArray(pos, a * 3), B = new THREE.Vector3().fromArray(pos, b * 3), C = new THREE.Vector3().fromArray(pos, c * 3);
    const n = B.sub(A).cross(C.sub(A));
    if (n.lengthSq() < 1e-14) return;
    idx.push(...(n.y * up >= 0 ? [a, b, c] : [a, c, b]));
  };
  for (const [lift, up] of [[TH / 2, 1], [-TH / 2, -1]]) {
    const b0 = sheet(lift);
    for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) {
      const a = b0 + i * (V + 1) + j, b = a + V + 1;
      tri(a, b, b + 1, up); tri(a, b + 1, a + 1, up);
    }
  }
  const bg = new THREE.BufferGeometry();
  bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  bg.setIndex(idx);
  bg.computeVertexNormals();
  g.push(P.paint(bg, brimC));
  const rim = [];
  for (let i = 0; i <= U; i++) { const k = (i * (V + 1) + V) * 3; rim.push(new THREE.Vector3(pos[k], pos[k + 1] - TH / 2, pos[k + 2])); }
  g.push(trim(rim, TH * 0.62, brimC));
  return { geo: g, lamp: lampAt(sh.on(0, edge(0) + STRAP * 0.5, 0)) };
}

// ---- cords: three strands (black, light grey, black) twisted round a centre line, as one cord
const CORD_BLACK = '#141518', CORD_GREY = '#b3b5ba';
function braidAlong(pts, { r = 0.0042, turn = 0.026 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts);
  const N = Math.max(24, Math.round(curve.getLength() / 0.003));
  const fr = curve.computeFrenetFrames(N, false);
  const len = curve.getLength(), out = [];
  [CORD_BLACK, CORD_GREY, CORD_BLACK].forEach((color, sI) => {
    const sp = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, c = curve.getPointAt(t), th = (2 * Math.PI * len * t) / turn + (sI * 2 * Math.PI) / 3;
      sp.push(c.addScaledVector(fr.normals[i], r * Math.cos(th)).addScaledVector(fr.binormals[i], r * Math.sin(th)));
    }
    out.push(P.paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), N, r * 1.05, 5, false), color));
  });
  return { geo: out, end: curve.getPointAt(1), dir: curve.getTangentAt(1) };
}
// a small tassel hanging along dir from p: a black wrap, then strands fanning out
function tassel(p, dir, { len = 0.03 } = {}) {
  const g = [P.paint(new THREE.TorusGeometry(0.0062, 0.0027, 6, 14).rotateX(Math.PI / 2), CORD_BLACK)];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, fan = 0.22;
    const s = P.paint(new THREE.CapsuleGeometry(0.0016, len, 2, 5), i % 3 === 1 ? CORD_GREY : CORD_BLACK);
    s.translate(0, -len / 2 - 0.003, 0).rotateZ(Math.cos(a) * fan).rotateX(Math.sin(a) * fan).translate(0.0035 * Math.cos(a), 0, 0.0035 * Math.sin(a));
    g.push(s);
  }
  const m = P.merge(g);
  m.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), dir.clone().normalize()));
  return m.translate(p.x, p.y, p.z);
}

// D: the earflap hat (the game's hat): a snug knit dome like the beanie, its edge just above the
// brows at the front, dropping into two rounded earflaps that hang over the ears to about the jaw.
// A black rib binding runs round the whole edge. From the bottom of each flap hangs a braided cord
// (black and light grey) with a tassel; these swing (rig.js swingHangers). A short braided cord
// with a tassel sits on the crown and flops over to one side. The line-knit pattern stays.
function earflap(R) {
  const knit = F(OUTFIT.hat, JACQ), band = F(OUTFIT.hatEdge, RIB);
  const FC = 1.62, FW = 0.44, LOW = -0.72; // flap centre (just behind the ear's middle), half width, bottom
  const smin = (a, b, k) => { const h = Math.max(0, Math.min(1, 0.5 + (0.5 * (b - a)) / k)); return b + (a - b) * h - k * h * (1 - h); };
  const edge = (a) => {
    const f = sideOf(a);
    const base = 0.36 - 0.66 * smooth01(0.62, 1.12, f) - 0.15 * smooth01(2.1, Math.PI, f);
    const u = (f - FC) / FW, flap = Math.abs(u) < 1 ? -0.3 + (LOW + 0.3) * Math.pow(1 - u * u, 0.45) : 1;
    return smin(base, flap, 0.07);
  };
  const sh = shell(R, {
    edge,
    rows: [[-0.03, 0.003], [-0.02, 0.05], [-0.006, 0.07], [0.012, 0.072]],
    body: (a, y) => R * (0.068 + 0.04 * smooth01(0.6, 0.985, y)),
    dome: { c: [0, 0.12, 0.04], r: [1.08, 1.16, 1.12] },
    swell: (f, y) => 0.085 * R * Math.cos(Math.min(1, Math.abs(f - 1.62) / 0.5) * Math.PI / 2) ** 2 * Math.cos(Math.min(1, Math.abs(y + 0.12) / 0.4) * Math.PI / 2) ** 2,
    col: (f, y, edgeRow) => (edgeRow ? band : knit),
    ROWS: 30,
    SEG: 160,
  });
  const g = [sh.geo];
  // the rib binding round the whole edge, so it is the same width down the flaps' sides
  const rim = [];
  for (let k = 0; k < 480; k++) { const a = (k / 480) * Math.PI * 2; rim.push(sh.on(a, edge(a) + 0.004, 0.0, 2)); }
  g.push(P.paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), 1440, 0.042 * R, 6, true), band));
  // the cord on the crown: up from the top, flopping over to one side and down the dome
  const aF = 2.25, top = sh.on(0, 0.985, 0);
  const topCord = braidAlong([
    top.clone().add(new THREE.Vector3(0, -0.01, 0)),
    top.clone().add(new THREE.Vector3(0.01, 0.022, 0.004)),
    sh.on(aF - 0.3, 0.95, 0.12 * R), sh.on(aF, 0.88, 0.08 * R), sh.on(aF + 0.25, 0.82, 0.07 * R),
  ]);
  g.push(...topCord.geo, tassel(topCord.end, topCord.dir, { len: 0.034 }));
  // the cords from the bottom of each flap: built hanging straight down from their pivot
  const hangers = [];
  for (const a of [FC, -FC]) {
    const at = sh.on(a, edge(a) + 0.01, 0.0, 2);
    const LEN = 0.2;
    const cord = braidAlong([at.clone().add(new THREE.Vector3(0, 0.012, 0)), at.clone().add(new THREE.Vector3(0, -LEN / 2, 0)), at.clone().add(new THREE.Vector3(0, -LEN, 0))]);
    hangers.push({ geo: P.merge([...cord.geo, tassel(cord.end, new THREE.Vector3(0, -1, 0))]), at: at.toArray(), len: LEN + 0.03 });
  }
  return { geo: g, lamp: lampAt(sh.on(0, 0.36 + 0.16, 0)), hangers };
}

const HATS = {
  earflap,
  skullcap: (R) => ({ geo: [skullcap(R, F(OUTFIT.hat, JACQ), F(OUTFIT.hatEdge, PLUSH))], lamp: [R * 0.56, -R * 1.06] }),
  beanie,
  cap: backwardsCap,
};
export const HAT_NAMES = { earflap: 'Earflap', skullcap: 'Skullcap', beanie: 'Beanie', cap: 'Backwards cap' };

// ---- the trainers: a slim low-top after the user's photo. Built along the foot (+X is the toe):
// a smooth black leather upper with a rounded toe box; matte black suede on the toe cap, along
// the lace eyelets and round the heel; a cream tongue lining and collar lining; cream laces
// crossing over the tongue in five rows; a thin gum cupsole with a visible side wall, a little
// thicker at the heel.
// sections along the foot: [x, half width, top of the upper]
const LAST = [[-0.118, 0.026, 0.07], [-0.105, 0.04, 0.09], [-0.07, 0.046, 0.097], [-0.02, 0.048, 0.094], [0.03, 0.05, 0.086], [0.08, 0.05, 0.07], [0.12, 0.047, 0.056], [0.15, 0.04, 0.046], [0.168, 0.028, 0.038]];
const SOLE_TOP = (x) => 0.024 + 0.01 * Math.max(0, Math.min(1, (-x + 0.02) / 0.1)); // thicker at the heel
const lastAt = (x) => {
  let k = 0;
  while (k < LAST.length - 2 && x > LAST[k + 1][0]) k++;
  const a = LAST[k], b = LAST[k + 1], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
};
// a loft along the foot from x0 to x1, the upper's shape grown by `grow`
function upperPart(x0, x1, color, grow = 0, caps = {}) {
  const rings = [];
  const n = 8;
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const [w, top] = lastAt(x);
    const bot = SOLE_TOP(x) - 0.006;
    // loft axis y = foot x; loft rx is the height (it becomes -Y), ox its centre
    rings.push({ y: x, rx: (top - bot) / 2 + grow, rz: w * 0.93 + grow, ox: -(top + bot) / 2, c: color });
  }
  return P.loft(rings, { segs: 22, sq: 2.6, ...caps }).rotateZ(-Math.PI / 2);
}
function trainer() {
  const lea = F(OUTFIT.leather, LEATHER), sue = F(OUTFIT.suede, SUEDE);
  const g = [];
  // gum cupsole: a low wall all round, the tread a shade darker
  const sole = [];
  for (let i = 0; i <= 10; i++) {
    const x = -0.12 + (0.292 * i) / 10;
    const [w] = lastAt(Math.min(0.168, Math.max(-0.118, x)));
    const top = SOLE_TOP(x);
    sole.push({ y: x, rx: top / 2, rz: w + 0.008, ox: -top / 2, c: OUTFIT.gum });
  }
  g.push(P.loft(sole, { segs: 22, sq: 4.5, capBot: 2, capTop: 3, capH: 1.0 }).rotateZ(-Math.PI / 2));
  g.push(P.paint(new THREE.BoxGeometry(0.27, 0.004, 0.09), OUTFIT.gumD).translate(0.024, 0.002, 0));
  // smooth leather upper with a rounded toe box
  g.push(upperPart(-0.114, 0.164, lea, 0, { capBot: 3, capTop: 4, capH: 0.7 }));
  // suede: toe cap, heel counter, a band across the middle of the foot from the laces down to
  // the sole, and a strip along each side of the laces
  g.push(upperPart(0.022, 0.058, sue, 0.002));
  g.push(upperPart(0.105, 0.164, sue, 0.0025, { capTop: 4, capH: 0.7 }));
  g.push(upperPart(-0.116, -0.07, sue, 0.0025, { capBot: 3, capH: 0.3 }));
  for (const z of [1, -1]) {
    for (let x = -0.002; x <= 0.1; x += 0.034) {
      const [w, top] = lastAt(x + 0.015);
      g.push(P.at(P.paint(new THREE.BoxGeometry(0.032, 0.006, 0.014), sue), [x + 0.015, top - 0.006, z * (w * 0.55)], [z * 0.5, 0, -0.18]));
    }
  }
  // collar with the cream lining showing, and the top of the tongue standing up at its front
  g.push(P.at(P.paint(new THREE.SphereGeometry(0.03, 16, 10).scale(1.2, 0.2, 1.05), '#0c0c0e'), [-0.065, 0.094, 0]));
  g.push(P.at(P.paint(new THREE.TorusGeometry(0.031, 0.006, 6, 22).rotateX(Math.PI / 2).scale(1.2, 1, 1.1), OUTFIT.lining), [-0.065, 0.099, 0]));
  g.push(P.at(P.paint(new THREE.TorusGeometry(0.039, 0.007, 6, 22).rotateX(Math.PI / 2).scale(1.2, 1, 1.12), lea), [-0.065, 0.097, 0]));
  g.push(P.at(P.paint(new THREE.SphereGeometry(0.022, 12, 8).scale(0.45, 0.8, 0.95), lea), [-0.026, 0.104, 0], [0, 0, -0.35]));
  // cream laces: five rows crossing over the tongue, and a small bow
  for (let r = 0; r < 5; r++) {
    const x = 0.002 + r * 0.025;
    const [w, top] = lastAt(x);
    for (const s of [1, -1]) {
      // each row is two laces crossing in an X (the turn about Z sets the slant once laid flat)
      g.push(cap(0.0046, w * 1.08, [x + 0.0125, top + 0.005, 0], [Math.PI / 2, 0, s * 0.42], OUTFIT.lace, 6));
    }
  }
  g.push(P.at(P.paint(new THREE.TorusGeometry(0.009, 0.0035, 5, 10).scale(1.4, 1, 1), OUTFIT.lace), [0.0, 0.1, 0.012], [Math.PI / 2 - 0.3, 0, 0.3]));
  g.push(P.at(P.paint(new THREE.TorusGeometry(0.009, 0.0035, 5, 10).scale(1.4, 1, 1), OUTFIT.lace), [0.0, 0.1, -0.012], [Math.PI / 2 + 0.3, 0, -0.3]));
  // a touch over life size, so the toe and laces show past the wide jeans; the sole's bottom is
  // the shoe's floor (y 0), which the rig keeps 2 mm above the grip
  return P.merge(g).scale(1.12, 1.08, 1.1).translate(0.02, 0, 0);
}

const blob = (r, s, pos, color, rot, w = 16) => P.at(P.paint(new THREE.SphereGeometry(r, w, Math.round(w * 0.75)).scale(...s), color), pos, rot);
const cap = (r, len, pos, rot, color, rs = 10) => P.at(P.paint(new THREE.CapsuleGeometry(r, len, 3, rs), color), pos, rot);

const yours = {
  id: 'You',
  name: 'Your outfit',
  blurb: 'Chunky in your clothes: black line-knit beanie, a baggy washed navy crewneck, wide raw-denim jeans stacking over black leather and suede trainers with gum soles.',
  dims: {},
  style: { kind: 'standard', rough: 0.8, rim: 0.35 },
  board: BOARD,
  // in the air both arms reach out wide for balance, about shoulder high, the front (left) arm a
  // little higher and further forward; the elbows stay soft
  airArms: { up: [0.2, 0.1], out: [0.12, 0.12], fwd: [0.06, 0.03] },
  build({ d }) {
    const L = d.chest, R = d.headR, s = L / 0.48;
    const sw = F(O.sweat, WASHED), swD = F(O.sweatD, WASHED), rib = F(O.sweatD, RIB);
    const jean = F(O.jean, DENIM), jeanL = F(O.jeanL, DENIM);
    const ring = (y, rx, rz, c, ox = 0) => ({ y: y * s, rx, rz, c, ox });

    // ---- torso: jeans at the hips with a button fly, the crewneck over them
    const fly = [];
    for (const [i, dy] of [-0.03, -0.058, -0.086].entries()) {
      const x = 0.152 * Math.sqrt(Math.max(0, 1 - (dy / 0.125) ** 2));
      fly.push(P.at(P.paint(new THREE.CylinderGeometry(0.0085, 0.0085, 0.006, 12).rotateZ(Math.PI / 2), O.button), [x + 0.002, -0.01 + dy, 0.0]));
      if (i === 0) fly.push(P.at(P.paint(new THREE.CylinderGeometry(0.0035, 0.0035, 0.007, 6).rotateZ(Math.PI / 2), O.jeanD), [x + 0.004, -0.01 + dy, 0]));
    }
    const torso = [
      blob(0.16, [0.95, 0.78, 1.22], [0, -0.01, 0], jean),
      ...fly,
      ...stitches([[0.15, -0.012, 0.03], [0.142, -0.06, 0.032], [0.125, -0.095, 0.02], [0.118, -0.105, 0.0]], O.thread, 0.0028, 0.018),
      // the crewneck: roomy and square, ending in a flat ribbed band at the waist
      P.loft([
        ring(-0.015, 0.168, 0.205, rib), ring(0.05, 0.172, 0.21, rib), ring(0.0505, 0.188, 0.23, sw),
        ring(0.09, 0.192, 0.235, sw), ring(0.14, 0.192, 0.235, sw), ring(0.3, 0.19, 0.234, sw), ring(0.4, 0.188, 0.236, sw),
        ring(0.45, 0.165, 0.225, sw), ring(0.5, 0.11, 0.15, sw), ring(0.525, 0.06, 0.07, sw),
      ], { segs: 30, sq: 3.0, capBot: 2, capH: 0.3 }),
      // dropped shoulders: the body's shoulder runs out over the top of the arm
      ...[1, -1].map((z) => blob(0.085, [1.05, 0.85, 1.05], [0, L - d.shDrop - 0.015, z * (d.shW + 0.01)], sw)),
      P.neck({ d, r: 0.058, color: C.skin }),
      // ribbed crew collar and the small V stitch under it
      P.at(P.paint(new THREE.TorusGeometry(0.068, 0.019, 8, 26).scale(1, 1.2, 1), rib), [0, L + 0.008, 0], [Math.PI / 2, 0, 0]),
      ...[1, -1].map((z) => cap(0.0045, 0.03, [0.142, L - 0.014, z * 0.009], [z * 0.5, 0, 0.7], O.sweatL, 6)),
    ];

    // ---- head: Chunky's face under the hat (the earflap hat unless chunky.html picks another)
    const head = chunkyFace(R);
    const hat = HATS[this.hat || 'earflap'](R);
    head.push(...hat.geo);

    // ---- arms: roomy sleeves from a dropped shoulder seam, a flat ribbed cuff band at the wrist
    const A1 = d.A1, A2 = d.A2;
    const upperArm = [
      P.boneLoft(A1, [[0, 0.084, 0.084, 0, 0, sw], [0.5, 0.082, 0.082, 0, 0, sw], [1, 0.078, 0.078, 0, 0, sw]], { segs: 18 }),
      P.at(P.paint(new THREE.TorusGeometry(0.085, 0.004, 4, 20).rotateX(Math.PI / 2), swD), [0, A1 / 2 - 0.16 * A1, 0]),
    ];
    const foreArm = [
      P.boneLoft(A2, [[0, 0.078, 0.078, 0, 0, sw], [0.5, 0.077, 0.077, 0, 0, sw], [0.78, 0.072, 0.072, 0, 0, sw], [0.781, 0.058, 0.058, 0, 0, rib], [0.96, 0.056, 0.056, 0, 0, rib]], { segs: 18, capBot: 1 }),
    ];
    const foreArmSides = { L: [...foreArm, ...hand(A2, 1)], R: [...foreArm, ...hand(A2, -1)] };

    // ---- jeans: very wide and baggy, straight from the hip, breaking softly over the shoe
    const L1 = d.L1, L2 = d.L2;
    const thighGeo = (side) => [
      P.boneLoft(L1, [[0, 0.128, 0.132, -0.004, 0, jean], [0.5, 0.124, 0.128, 0, 0, jean], [1, 0.12, 0.124, 0.006, 0, jean]], { segs: 22 }),
      // whiskers: faded creases fanning from the top of the leg, and the outer seam
      ...[0.12, 0.2, 0.28].map((t, i) => P.at(P.paint(new THREE.TorusGeometry(0.128 - i * 0.002, 0.004, 4, 12, 1.3).rotateX(Math.PI / 2).rotateY(-0.65 + side * 0.1), jeanL), [0.004, L1 / 2 - t * L1, 0])),
      ...stitches([[0, L1 / 2 - 0.04, side * 0.131], [0.006, -L1 / 2 + 0.02, side * 0.124]], O.thread, 0.0026, 0.024),
    ];
    const thigh = { L: thighGeo(-1), R: thighGeo(1) };
    // falling straight and loose, a soft break where the hem meets the shoe: the leg swells a
    // little and drops back over the heel, uneven like real cloth, with no folds or rings
    const shin = [hemBreak(
      P.boneLoft(L2, [[0, 0.12, 0.124, 0.006, 0, jean], [0.5, 0.12, 0.124, 0, 0, jean], [0.8, 0.124, 0.127, -0.004, 0, jean], [0.92, 0.13, 0.13, -0.012, 0, jean], [1.04, 0.124, 0.127, -0.03, 0, jeanL]], { segs: 22, capBot: 1, wobble: 0.025, seed: 3 }),
      -L2 / 2 + 0.065, 1.8)];

    // ---- shoes: slim low-top trainers (see trainer() above)
    const shoeGeo = trainer();
    // the sweater's outside (torso frame), so the hat's cords drape over it instead of through it
    const torsoBounds = {
      rings: [[-0.015, 0.168, 0.205], [0.0505, 0.188, 0.23], [0.09, 0.192, 0.235], [0.3, 0.19, 0.234], [0.4, 0.188, 0.236], [0.45, 0.165, 0.225], [0.5, 0.11, 0.15], [0.525, 0.06, 0.07]].map(([y, a, b]) => [y * s, a, b])
        // and the neck, up to the head
        .concat([[0.525 * s + 0.01, 0.06, 0.06], [L + 0.16, 0.06, 0.06]]),
      sq: 3,
      spheres: [1, -1].map((z) => [0, L - d.shDrop - 0.015, z * (d.shW + 0.01), 0.09]),
      margin: 0.014,
    };
    return { torso, head, lamp: hat.lamp, hangers: hat.hangers || [], torsoBounds, upperArm, foreArm: foreArmSides, thigh, shin, shoe: shoeGeo };
  },
};
export default yours;
// the same outfit with another hat (chunky.html's Hat choice): 'earflap' (the game's), 'skullcap', 'beanie' or 'cap'
export const withHat = (hat) => ({ ...yours, hat });
