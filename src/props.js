// Low-poly scenery pieces. Each builder returns one geometry (position + colour + sway) with
// its base on y = 0, ready to be placed on the planet and merged into a chunk.
// `sway` is how far, in metres, that vertex moves in the wind (0 for anything solid); the
// planet's scenery material reads it (see ambient.js).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const col = new THREE.Color();
const col2 = new THREE.Color();

// Strip a geometry down to position + colour, with a small per-face brightness jitter.
export function paint(geo, hex, rnd = null, jitter = 0.08) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  col.set(hex);
  for (let i = 0; i < n; i += 3) {
    const k = rnd ? 1 + (rnd() - 0.5) * 2 * jitter : 1;
    for (let j = 0; j < 3 && i + j < n; j++) {
      arr[(i + j) * 3] = col.r * k;
      arr[(i + j) * 3 + 1] = col.g * k;
      arr[(i + j) * 3 + 2] = col.b * k;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  g.setAttribute('sway', new THREE.BufferAttribute(new Float32Array(n), 1));
  return g;
}

export function merge(list) {
  return mergeGeometries(list, false);
}

// Let a piece bend in the wind: nothing below y0, up to `amp` metres at y1 and above.
export function bend(geo, amp, y0, y1, pow = 1.5) {
  const p = geo.attributes.position, s = geo.attributes.sway;
  for (let i = 0; i < p.count; i++) {
    const k = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    s.setX(i, amp * Math.pow(k, pow));
  }
  return geo;
}

// A non-indexed geometry from plain arrays (position, colour, sway).
function fromArrays(pos, cols, sway) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  return g;
}

// A field of grass tufts in one geometry. `tufts` is a list of { m: Matrix4 (placement on the
// planet), base: Color, tip: Color, h: blade height, n: blade count, rnd }. Each blade is a thin
// three-sided spike, dark at the root and light at the tip, that bends in the wind.
const _bv = new THREE.Vector3();
export function grassField(tufts, rnd) {
  const pos = [], cols = [], sway = [];
  const v = _bv;
  const pts = [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const t of tufts) {
    for (let b = 0; b < t.n; b++) {
      const a = rnd() * Math.PI * 2;
      const r = Math.sqrt(rnd()) * 0.13;
      const bx = Math.cos(a) * r, bz = Math.sin(a) * r;
      const h = t.h * (0.65 + rnd() * 0.5);
      const lean = 0.15 + rnd() * 0.3;
      const la = a + (rnd() - 0.5) * 1.2;
      const w = 0.018 + rnd() * 0.012;
      const ra = rnd() * Math.PI * 2;
      for (let c = 0; c < 3; c++) {
        const ca = ra + (c * Math.PI * 2) / 3;
        pts[c][0] = bx + Math.cos(ca) * w; pts[c][1] = -0.03; pts[c][2] = bz + Math.sin(ca) * w;
      }
      pts[3][0] = bx + Math.cos(la) * h * lean; pts[3][1] = h; pts[3][2] = bz + Math.sin(la) * h * lean;
      const shade = 0.88 + rnd() * 0.24;
      for (const [i0, i1] of [[0, 1], [1, 2], [2, 0]]) {
        for (const i of [i0, 3, i1]) {
          v.set(pts[i][0], pts[i][1], pts[i][2]).applyMatrix4(t.m);
          pos.push(v.x, v.y, v.z);
          const c = i === 3 ? t.tip : t.base;
          cols.push(c.r * shade, c.g * shade, c.b * shade);
          sway.push(i === 3 ? 0.05 + h * 0.12 : 0);
        }
      }
    }
  }
  return pos.length ? fromArrays(pos, cols, sway) : null;
}

const pick = (rnd, arr) => arr[Math.floor(rnd() * arr.length) % arr.length];

// Deterministic per-position wobble, so shared corners of a rock move together.
function wobble(geo, amount, seed) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const h = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453;
    const k = 1 + ((h - Math.floor(h)) - 0.5) * 2 * amount;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return geo;
}

export function roundTree(rnd, leaves) {
  const parts = [];
  const h = 1.2 + rnd() * 0.9;
  const trunk = new THREE.CylinderGeometry(0.1, 0.17, h + 0.4, 6);
  trunk.translate(0, (h + 0.4) / 2 - 0.2, 0);
  parts.push(paint(trunk, '#7a5233', rnd));
  const n = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const r = 0.7 + rnd() * 0.6;
    const b = new THREE.IcosahedronGeometry(r, 0);
    b.translate((rnd() - 0.5) * 0.9, h + r * 0.55 + rnd() * 0.5, (rnd() - 0.5) * 0.9);
    parts.push(paint(b, pick(rnd, leaves), rnd, 0.1));
  }
  return bend(merge(parts), 0.09, 0.2, h + 1.6);
}

export function birch(rnd, leaves) {
  const parts = [];
  const h = 2.2 + rnd() * 1.0;
  const trunk = new THREE.CylinderGeometry(0.07, 0.11, h + 0.3, 5);
  trunk.translate(0, (h + 0.3) / 2 - 0.2, 0);
  parts.push(paint(trunk, '#ece6da', rnd, 0.15));
  for (let i = 0; i < 3; i++) {
    const r = 0.45 + rnd() * 0.35;
    const b = new THREE.IcosahedronGeometry(r, 0);
    b.scale(1, 1.3, 1);
    b.translate((rnd() - 0.5) * 0.6, h - 0.2 + i * 0.45, (rnd() - 0.5) * 0.6);
    parts.push(paint(b, pick(rnd, leaves), rnd, 0.1));
  }
  return bend(merge(parts), 0.12, 0.2, h + 1.2);
}

export function pine(rnd, leaves) {
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.08, 0.14, 1.0, 5);
  trunk.translate(0, 0.3, 0);
  parts.push(paint(trunk, '#6b4a2f', rnd));
  const color = pick(rnd, leaves);
  const tiers = 3 + Math.floor(rnd() * 2);
  let y = 0.6;
  let r = 1.0 + rnd() * 0.3;
  for (let i = 0; i < tiers; i++) {
    const c = new THREE.ConeGeometry(r, 1.3, 7);
    c.translate(0, y + 0.65, 0);
    parts.push(paint(c, color, rnd, 0.1));
    y += 0.7;
    r *= 0.74;
  }
  return bend(merge(parts), 0.05, 0.3, 3.2);
}

export function bush(rnd, leaves) {
  const parts = [];
  const n = 2 + Math.floor(rnd() * 2);
  for (let i = 0; i < n; i++) {
    const r = 0.32 + rnd() * 0.28;
    const b = new THREE.IcosahedronGeometry(r, 0);
    b.translate((rnd() - 0.5) * 0.7, r * 0.6, (rnd() - 0.5) * 0.7);
    parts.push(paint(b, pick(rnd, leaves), rnd, 0.12));
  }
  return bend(merge(parts), 0.035, 0.05, 0.9);
}

// Faces that look at the sky turn the colour of moss.
function mossy(g, hex) {
  const p = g.attributes.position, c = g.attributes.color;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3();
  col2.set(hex);
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); d.fromBufferAttribute(p, i + 2);
    const n = b.sub(a).cross(d.sub(a)).normalize();
    if (n.y > 0.72) for (let j = 0; j < 3; j++) c.setXYZ(i + j, col2.r, col2.g, col2.b);
  }
  return g;
}

// A rock sunk a quarter of its height into the ground; with `moss`, its top faces are green.
export function rock(rnd, colors = ['#8d9095', '#7d8086', '#9a9b9c'], moss = null) {
  const g = new THREE.IcosahedronGeometry(0.5 + rnd() * 0.5, 0);
  wobble(g, 0.25, rnd() * 100);
  g.scale(1 + rnd() * 0.6, 0.55 + rnd() * 0.4, 1 + rnd() * 0.5);
  g.computeBoundingBox();
  const bb = g.boundingBox;
  g.translate(0, -bb.min.y - 0.25 * (bb.max.y - bb.min.y), 0);
  const out = paint(g, pick(rnd, colors), rnd, 0.12);
  return moss ? mossy(out, moss) : out;
}

export function boulder(rnd) {
  const g = new THREE.IcosahedronGeometry(1.3 + rnd() * 0.9, 1);
  wobble(g, 0.18, rnd() * 100);
  g.scale(1.2, 0.8 + rnd() * 0.3, 1);
  g.translate(0, 0.4, 0);
  return paint(g, pick(rnd, ['#878a8f', '#7a7e84', '#92918d']), rnd, 0.1);
}

export const FLOWER_COLORS = ['#ffffff', '#ffd23f', '#ff6f91', '#c77dff', '#ff9f1c'];

// A little daisy: a stem, a ring of petals that faces the sky, and a centre.
export function flower(rnd, petal = pick(rnd, FLOWER_COLORS)) {
  const parts = [];
  const h = 0.18 + rnd() * 0.12;
  const stem = new THREE.CylinderGeometry(0.012, 0.014, h, 3);
  stem.translate(0, h / 2, 0);
  parts.push(paint(stem, '#4d8a35'));
  const leaf = new THREE.ConeGeometry(0.035, 0.12, 3);
  leaf.rotateZ(0.9);
  leaf.translate(0.04, h * 0.35, 0);
  parts.push(paint(leaf, '#5c9a3c'));
  const petals = new THREE.CylinderGeometry(0.075, 0.05, 0.018, 6);
  petals.rotateX((rnd() - 0.5) * 0.5);
  petals.translate(0, h, 0);
  parts.push(paint(petals, petal, rnd, 0.06));
  const mid = new THREE.CylinderGeometry(0.028, 0.028, 0.03, 5);
  mid.translate(0, h + 0.012, 0);
  parts.push(paint(mid, petal === '#ffd23f' ? '#c8641e' : '#ffcf3a'));
  return bend(merge(parts), 0.05, 0.02, h);
}

// A few small stones, for the road's shoulders.
export function pebbles(rnd) {
  const parts = [];
  const n = 2 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const g = new THREE.IcosahedronGeometry(0.05 + rnd() * 0.07, 0);
    g.scale(1 + rnd() * 0.5, 0.6, 1 + rnd() * 0.4);
    g.translate((rnd() - 0.5) * 0.5, 0.01, (rnd() - 0.5) * 0.5);
    parts.push(paint(g, pick(rnd, ['#a4a19a', '#8f8d88', '#b5ada0', '#9a948a']), rnd, 0.1));
  }
  return merge(parts);
}

export function pumpkin(rnd) {
  const parts = [];
  const r = 0.22 + rnd() * 0.12;
  const b = new THREE.SphereGeometry(r, 8, 6);
  b.scale(1, 0.72, 1);
  b.translate(0, r * 0.65, 0);
  parts.push(paint(b, pick(rnd, ['#f08a24', '#e9771c', '#f59b31']), rnd, 0.08));
  const stem = new THREE.CylinderGeometry(0.03, 0.04, 0.1, 5);
  stem.translate(0, r * 1.35, 0);
  parts.push(paint(stem, '#5b6b2a'));
  return merge(parts);
}

export function hayBale(rnd) {
  const g = new THREE.CylinderGeometry(0.55, 0.55, 1.0, 10);
  g.rotateZ(Math.PI / 2);
  g.translate(0, 0.5, 0);
  return paint(g, '#e0be62', rnd, 0.1);
}

export function leafPile(rnd, leaves) {
  const g = new THREE.IcosahedronGeometry(0.4 + rnd() * 0.3, 0);
  g.scale(1.3, 0.25, 1.1);
  g.translate(0, 0.02, 0);
  return paint(g, pick(rnd, leaves), rnd, 0.15);
}

export function barrel(rnd) {
  const g = new THREE.CylinderGeometry(0.3, 0.3, 0.9, 10);
  g.translate(0, 0.45, 0);
  return paint(g, pick(rnd, ['#b4432f', '#3f6db4', '#d29b2a']), rnd, 0.06);
}

export function trafficCone() {
  const parts = [];
  const base = new THREE.BoxGeometry(0.34, 0.04, 0.34);
  base.translate(0, 0.02, 0);
  parts.push(paint(base, '#ff6a1a'));
  const c1 = new THREE.CylinderGeometry(0.1, 0.15, 0.18, 10);
  c1.translate(0, 0.13, 0);
  parts.push(paint(c1, '#ff6a1a'));
  const c2 = new THREE.CylinderGeometry(0.07, 0.1, 0.1, 10);
  c2.translate(0, 0.27, 0);
  parts.push(paint(c2, '#f4f4f4'));
  const c3 = new THREE.CylinderGeometry(0.015, 0.07, 0.16, 10);
  c3.translate(0, 0.4, 0);
  parts.push(paint(c3, '#ff6a1a'));
  return merge(parts);
}

export function bench() {
  const parts = [];
  const seat = new THREE.BoxGeometry(1.4, 0.06, 0.38);
  seat.translate(0, 0.45, 0);
  parts.push(paint(seat, '#a8744a'));
  const back = new THREE.BoxGeometry(1.4, 0.3, 0.05);
  back.translate(0, 0.72, -0.18);
  parts.push(paint(back, '#a8744a'));
  for (const x of [-0.6, 0.6]) {
    const leg = new THREE.BoxGeometry(0.06, 0.45, 0.36);
    leg.translate(x, 0.22, 0);
    parts.push(paint(leg, '#3b3f45'));
  }
  return merge(parts);
}

export function sign(color = '#ffcf33') {
  const parts = [];
  const post = new THREE.CylinderGeometry(0.03, 0.03, 1.4, 6);
  post.translate(0, 0.7, 0);
  parts.push(paint(post, '#9aa0a6'));
  const plate = new THREE.CylinderGeometry(0.32, 0.32, 0.04, 3);
  plate.rotateX(Math.PI / 2);
  plate.rotateZ(Math.PI);
  plate.translate(0, 1.5, 0);
  parts.push(paint(plate, color));
  return merge(parts);
}

export function reed(rnd) {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const h = 0.6 + rnd() * 0.5;
    const c = new THREE.ConeGeometry(0.03, h, 3);
    c.translate((rnd() - 0.5) * 0.3, h / 2, (rnd() - 0.5) * 0.3);
    parts.push(paint(c, pick(rnd, ['#6a8f3a', '#7fa14a', '#56782f'])));
  }
  return bend(merge(parts), 0.1, 0.05, 1.1);
}

// ---- the fountain, the windmill and a flag pole (the parts that do not move)

// Open-ended cylinder that faces inwards (a basin's inside wall).
function innerWall(r0, r1, h, seg) {
  const g = new THREE.CylinderGeometry(r0, r1, h, seg, 1, true);
  g.scale(-1, 1, 1);
  return g;
}

// A flat ring facing the sky, at height y.
function ringTop(r0, r1, seg, y) {
  const g = new THREE.RingGeometry(r0, r1, seg, 1);
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return g;
}

// Round paved square: two rings of flagstones and a kerb, bent to follow the planet (radius `rs`).
// The gaps between stones show the ground under them, which reads as grout.
export function plaza(rnd, rIn, rOut, rs, gap = 0) {
  const pos = [], cols = [], sway = [];
  const sag = (x, z) => -(x * x + z * z) / (2 * rs);
  const put = (x, y, z, c) => { pos.push(x, y + sag(x, z), z); cols.push(c.r, c.g, c.b); sway.push(0); };
  const rings = [[rIn, rIn + (rOut - rIn) * 0.5, 18], [rIn + (rOut - rIn) * 0.5, rOut, 24]];
  const stones = ['#d9d2c3', '#d0c8b7', '#e0d9cb', '#cbc2ae'];
  for (const [a, b, n] of rings) {
    const off = rnd() * 0.5;
    for (let i = 0; i < n; i++) {
      col2.set(pick(rnd, stones)).multiplyScalar(0.94 + rnd() * 0.1);
      const t0 = ((i + off + 0.04) / n) * Math.PI * 2, t1 = ((i + off + 0.96) / n) * Math.PI * 2;
      const ra = a + 0.04, rb = b - 0.04;
      const q = [[ra, t0], [rb, t0], [rb, t1], [ra, t1]].map(([r, t]) => [Math.cos(t) * r, Math.sin(t) * r]);
      for (const k of [0, 2, 1, 0, 3, 2]) put(q[k][0], 0.045, q[k][1], col2);
    }
  }
  // kerb round the outside
  const n = 36;
  col.set('#b3a892');
  for (let i = 0; i < n; i++) {
    const t0 = (i / n) * Math.PI * 2, t1 = ((i + 1) / n) * Math.PI * 2;
    if (gap > 0 && Math.abs((t0 + t1) / 2 - Math.PI / 2) < gap) continue; // the path comes in at +z
    const c0 = Math.cos(t0), s0 = Math.sin(t0), c1 = Math.cos(t1), s1 = Math.sin(t1);
    const r0 = rOut, r1 = rOut + 0.16;
    const p = [[c0 * r0, s0 * r0], [c0 * r1, s0 * r1], [c1 * r1, s1 * r1], [c1 * r0, s1 * r0]];
    for (const k of [0, 2, 1, 0, 3, 2]) put(p[k][0], 0.09, p[k][1], col);
    // outer face of the kerb
    const o = [[c0 * r1, 0.09], [c0 * r1, -0.1], [c1 * r1, -0.1], [c1 * r1, 0.09]];
    const oz = [s0 * r1, s0 * r1, s1 * r1, s1 * r1];
    for (const k of [0, 1, 2, 0, 2, 3]) put(o[k][0], o[k][1], oz[k], col);
  }
  return fromArrays(pos, cols, sway);
}

// Stone basin with a column and a bowl in the middle, 2.95 m to the top of the jet.
export const FOUNTAIN = {
  outerR: 2.2, basinR: 1.9, basinY: 0.32, rimY: 1.3, rimR: 0.8, bowlR: 0.7, bowlY: 1.24, nozzleY: 1.42, jetTop: 2.95, plazaR: 3.2,
};
export function fountainBase(rnd) {
  const F = FOUNTAIN;
  const parts = [];
  const rim = '#cfc8bb', stone = '#b9b2a6', dark = '#9f978a';
  const outer = new THREE.CylinderGeometry(F.outerR, F.outerR + 0.05, 0.7, 14, 1, true);
  outer.translate(0, 0.1, 0);
  parts.push(paint(outer, stone, rnd, 0.05));
  parts.push(paint(ringTop(F.basinR, F.outerR + 0.06, 14, 0.45), rim, rnd, 0.03));
  const inner = innerWall(F.basinR, F.basinR, 0.36, 14);
  inner.translate(0, 0.27, 0);
  parts.push(paint(inner, dark));
  const floor = new THREE.CircleGeometry(F.basinR + 0.02, 14);
  floor.rotateX(-Math.PI / 2);
  floor.translate(0, 0.1, 0);
  parts.push(paint(floor, '#4f8ea3'));
  const plinth = new THREE.CylinderGeometry(0.36, 0.46, 0.35, 8);
  plinth.translate(0, 0.27, 0);
  parts.push(paint(plinth, stone, rnd, 0.04));
  const column = new THREE.CylinderGeometry(0.17, 0.23, 0.7, 8);
  column.translate(0, 0.75, 0);
  parts.push(paint(column, rim, rnd, 0.04));
  const bowl = new THREE.CylinderGeometry(F.rimR, 0.22, 0.32, 12, 1, true);
  bowl.translate(0, F.rimY - 0.16, 0);
  parts.push(paint(bowl, stone, rnd, 0.05));
  parts.push(paint(ringTop(F.bowlR, F.rimR + 0.02, 12, F.rimY), rim));
  const bowlIn = innerWall(F.bowlR, F.bowlR, 0.12, 12);
  bowlIn.translate(0, F.rimY - 0.06, 0);
  parts.push(paint(bowlIn, dark));
  const bowlFloor = new THREE.CircleGeometry(F.bowlR + 0.01, 12);
  bowlFloor.rotateX(-Math.PI / 2);
  bowlFloor.translate(0, F.rimY - 0.12, 0);
  parts.push(paint(bowlFloor, '#4f8ea3'));
  const top = new THREE.CylinderGeometry(0.07, 0.11, 0.26, 8);
  top.translate(0, F.nozzleY - 0.11, 0);
  parts.push(paint(top, rim));
  return merge(parts);
}

// The paved path from the road to the plaza: `len` long, `w` wide, along +z, bent to the planet.
export function path(rnd, z0, len, w, rs) {
  const pos = [], cols = [], sway = [];
  const n = Math.max(1, Math.round(len / 0.55));
  for (let i = 0; i < n; i++) {
    for (const [x0, x1] of [[-w / 2, 0], [0, w / 2]]) {
      col2.set(pick(rnd, ['#d9d2c3', '#cfc6b4', '#e0d8c8'])).multiplyScalar(0.94 + rnd() * 0.1);
      const za = z0 + (len * i) / n + 0.035, zb = z0 + (len * (i + 1)) / n - 0.035;
      const q = [[x0 + 0.035, za], [x1 - 0.035, za], [x1 - 0.035, zb], [x0 + 0.035, zb]];
      for (const k of [0, 2, 1, 0, 3, 2]) {
        const [x, z] = q[k];
        pos.push(x, 0.045 - (x * x + z * z) / (2 * rs), z);
        cols.push(col2.r, col2.g, col2.b);
        sway.push(0);
      }
    }
  }
  return fromArrays(pos, cols, sway);
}

// Windmill tower with a door and windows; it faces +z, where the sails go (hub at WINDMILL.hub).
export const WINDMILL = { hub: [0, 4.55, 1.32], sail: 2.55 };
export function windmill(rnd) {
  const parts = [];
  const base = new THREE.CylinderGeometry(1.45, 1.55, 0.7, 8);
  base.translate(0, 0, 0);
  parts.push(paint(base, '#9c917f', rnd, 0.08));
  const tower = new THREE.CylinderGeometry(0.85, 1.3, 4.0, 8);
  tower.translate(0, 2.3, 0);
  parts.push(paint(tower, '#efe4cc', rnd, 0.04));
  const band = new THREE.CylinderGeometry(0.95, 0.95, 0.16, 8);
  band.translate(0, 4.32, 0);
  parts.push(paint(band, '#b9a37c'));
  const roof = new THREE.ConeGeometry(1.12, 1.45, 8);
  roof.translate(0, 5.1, 0);
  parts.push(paint(roof, '#b5483a', rnd, 0.06));
  const tilt = -Math.atan2(0.45, 4.0);
  const door = new THREE.BoxGeometry(0.62, 1.15, 0.12);
  door.rotateX(tilt);
  door.translate(0, 0.95, 1.2);
  parts.push(paint(door, '#7a4b2a'));
  for (const [y, w] of [[2.45, 0.42], [3.55, 0.34]]) {
    const r = 1.3 - ((y - 0.3) * 0.45) / 4.0;
    const frame = new THREE.BoxGeometry(w + 0.12, w + 0.16, 0.08);
    frame.rotateX(tilt);
    frame.translate(0, y, r - 0.01);
    parts.push(paint(frame, '#f7f1e4'));
    const pane = new THREE.BoxGeometry(w, w + 0.04, 0.1);
    pane.rotateX(tilt);
    pane.translate(0, y, r + 0.005);
    parts.push(paint(pane, '#3b4c63'));
  }
  const axle = new THREE.BoxGeometry(0.32, 0.32, 0.7);
  axle.translate(0, WINDMILL.hub[1], 0.95);
  parts.push(paint(axle, '#6b4a2f'));
  return merge(parts);
}

// The windmill's sails, centred on the hub, turning about z.
export function windmillSails(rnd) {
  const parts = [];
  const hub = new THREE.CylinderGeometry(0.22, 0.22, 0.24, 8);
  hub.rotateX(Math.PI / 2);
  parts.push(paint(hub, '#5b3e27'));
  for (let i = 0; i < 4; i++) {
    const arm = [];
    const spar = new THREE.BoxGeometry(0.11, WINDMILL.sail, 0.08);
    spar.translate(0, WINDMILL.sail / 2 + 0.1, 0);
    arm.push(paint(spar, '#6b4a2f'));
    const sail = new THREE.BoxGeometry(0.6, WINDMILL.sail - 0.6, 0.03);
    sail.translate(0.37, WINDMILL.sail / 2 + 0.38, -0.02);
    arm.push(paint(sail, '#f4ecdb', rnd, 0.04));
    for (let k = 0; k < 4; k++) {
      const bar = new THREE.BoxGeometry(0.66, 0.05, 0.05);
      bar.translate(0.37, 0.68 + k * 0.6, 0.01);
      arm.push(paint(bar, '#8a6440'));
    }
    const side = new THREE.BoxGeometry(0.05, WINDMILL.sail - 0.6, 0.05);
    side.translate(0.69, WINDMILL.sail / 2 + 0.38, 0.01);
    arm.push(paint(side, '#8a6440'));
    const g = merge(arm);
    g.rotateZ((i * Math.PI) / 2);
    parts.push(g);
  }
  return merge(parts);
}

export function flagPole(height = 3.3) {
  const parts = [];
  const pole = new THREE.CylinderGeometry(0.035, 0.05, height, 6);
  pole.translate(0, height / 2, 0);
  parts.push(paint(pole, '#c7ccd2'));
  const ball = new THREE.IcosahedronGeometry(0.07, 0);
  ball.translate(0, height + 0.04, 0);
  parts.push(paint(ball, '#ffcf33'));
  const foot = new THREE.CylinderGeometry(0.16, 0.2, 0.18, 6);
  foot.translate(0, 0.05, 0);
  parts.push(paint(foot, '#8f8a82'));
  return merge(parts);
}

// A slender white wind turbine; the rotor sits at TURBINE.hub and faces +z.
export const TURBINE = { hub: [0, 6.0, 0.42], blade: 2.4 };
export function turbine(rnd) {
  const parts = [];
  const foot = new THREE.CylinderGeometry(0.42, 0.5, 0.4, 8);
  parts.push(paint(foot, '#a9aaa6'));
  const tower = new THREE.CylinderGeometry(0.1, 0.2, 6.0, 8);
  tower.translate(0, 3.0, 0);
  parts.push(paint(tower, '#eef0f2', rnd, 0.03));
  const nacelle = new THREE.BoxGeometry(0.34, 0.34, 0.9);
  nacelle.translate(0, 6.0, 0.05);
  parts.push(paint(nacelle, '#e4e7ea'));
  return merge(parts);
}

export function turbineBlades() {
  const parts = [];
  const nose = new THREE.ConeGeometry(0.16, 0.34, 8);
  nose.rotateX(Math.PI / 2);
  nose.translate(0, 0, 0.12);
  parts.push(paint(nose, '#f4f6f8'));
  for (let i = 0; i < 3; i++) {
    const b = new THREE.BufferGeometry();
    const L = TURBINE.blade;
    const v = [[-0.06, 0.1, 0], [0.13, 0.25, 0], [0.03, L, 0], [-0.06, 0.1, 0], [0.03, L, 0], [-0.04, L, 0]];
    const back = v.map(([x, y, z]) => [x, y, z - 0.03]);
    b.setAttribute('position', new THREE.Float32BufferAttribute([...v.flat(), ...[back[0], back[2], back[1], back[3], back[5], back[4]].flat()], 3));
    const g = paint(b, '#f4f6f8');
    g.rotateZ((i * Math.PI * 2) / 3);
    parts.push(g);
  }
  return merge(parts);
}

// A lily pad: a flat disc with a notch, floating on a pond.
export function lilyPad(rnd) {
  const g = new THREE.CircleGeometry(0.2 + rnd() * 0.1, 9, 0.5, Math.PI * 2 - 0.6);
  g.rotateX(-Math.PI / 2);
  return paint(g, pick(rnd, ['#5d9a43', '#6aa64c', '#548c3c']), rnd, 0.06);
}
