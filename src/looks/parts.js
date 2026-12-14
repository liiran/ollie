// Building blocks for the skater looks: every part is a small geometry with its colour baked into
// the vertices, so a whole torso or head (hat, face, hood and all) merges into one mesh.
//
// Frames used below:
//   bone frame:  a limb runs from its start joint at y = +len/2 down to its end joint at y = -len/2.
//   torso frame: origin at the pelvis, +Y up the spine, +X out of the chest, +Z the right side.
//   head frame:  origin at the head centre, the face looks down -Z, +Y up, X across.
//   shoe frame:  origin under the ankle on the sole, toe towards +X.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TAU = Math.PI * 2;
const _c = new THREE.Color();
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _m = new THREE.Matrix4();

// non-indexed, no uvs, so anything merges with anything
function prep(geo) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color' && k !== 'fab') g.deleteAttribute(k);
  return g;
}

// A colour is a hex string, or { c: hex, f: fabric } to draw a fabric pattern on it (style.js FAB).
export const fab = (c, f) => ({ c, f });
const hexOf = (color) => (typeof color === 'object' && color ? color.c : color);
const fabOf = (color) => (typeof color === 'object' && color ? color.f || 0 : 0);

export function paint(geo, color) {
  const g = prep(geo);
  const n = g.attributes.position.count;
  _c.set(hexOf(color));
  const a = new Float32Array(n * 3), f = new Float32Array(n).fill(fabOf(color));
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  g.setAttribute('fab', new THREE.BufferAttribute(f, 1));
  return g;
}

// low-poly look: each triangle a little lighter or darker
export function jitter(geo, amt = 0.08, seed = 1) {
  const c = geo.attributes.color;
  let s = seed;
  for (let i = 0; i < c.count; i += 3) {
    s = (s * 16807) % 2147483647;
    const k = 1 + amt * ((s / 2147483647) * 2 - 1);
    for (let j = 0; j < 3; j++) c.setXYZ(i + j, c.getX(i + j) * k, c.getY(i + j) * k, c.getZ(i + j) * k);
  }
  return geo;
}

export const ico = (r, color, detail = 1) => paint(new THREE.IcosahedronGeometry(r, detail), color);

// push the surface in and out with a smooth noise (fluffy poms, lumpy clay); keeps it watertight
export function lumpy(geo, amp, freq, seed = 0) {
  const p = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = Math.sin(v.x * freq + seed) * Math.sin(v.y * freq * 1.3 + seed * 2) * Math.sin(v.z * freq * 0.9 + seed * 3);
    v.multiplyScalar(1 + amp * n);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// move / turn a geometry: rot is Euler XYZ (radians), applied before the move
export function at(geo, pos = [0, 0, 0], rot = [0, 0, 0]) {
  if (rot[0] || rot[1] || rot[2]) geo.applyMatrix4(_m.makeRotationFromEuler(new THREE.Euler(rot[0], rot[1], rot[2])));
  geo.translate(pos[0], pos[1], pos[2]);
  return geo;
}

// turn a geometry so its +Y axis points along dir
export function aim(geo, dir) {
  _v.set(dir[0], dir[1], dir[2]).normalize();
  _q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), _v);
  geo.applyQuaternion(_q);
  return geo;
}

// the same surface seen from the inside (for the inner side of hoods and hat brims)
export function inside(geo, color) {
  const g = paint(geo.clone(), color);
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i += 3) {
    for (const attr of [p, n]) {
      const x = attr.getX(i + 1), y = attr.getY(i + 1), z = attr.getZ(i + 1);
      attr.setXYZ(i + 1, attr.getX(i + 2), attr.getY(i + 2), attr.getZ(i + 2));
      attr.setXYZ(i + 2, x, y, z);
    }
  }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

export function merge(list) {
  return mergeGeometries(list.filter(Boolean), false);
}

export const sphere = (r, color, w = 12, h = 9) => paint(new THREE.SphereGeometry(r, w, h), color);
export const ball = (r, s, pos, color, rot) => at(paint(new THREE.SphereGeometry(r, 12, 9).scale(s[0], s[1], s[2]), color), pos, rot);
export const box = (x, y, z, color) => paint(new THREE.BoxGeometry(x, y, z), color);
export const cyl = (r0, r1, h, color, seg = 14, open = false) => paint(new THREE.CylinderGeometry(r0, r1, h, seg, 1, open), color);
export const torus = (r, t, color, arc = TAU, rs = 6, ts = 18) => paint(new THREE.TorusGeometry(r, t, rs, ts, arc), color);
export { THREE };

// A solid of revolution round +Y from rings [radius, y, colour] (bottom to top). sx scales the
// X side and sz the Z side, so a torso can be wider than it is deep. Rings of radius 0 close it.
export function solid(rings, { segs = 12, sx = 1, sz = 1 } = {}) {
  const pos = [], col = [], fb = [], idx = [];
  for (const [r, y, color] of rings) {
    _c.set(hexOf(color));
    const f = fabOf(color);
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * TAU;
      pos.push(Math.cos(a) * r * sx, y, Math.sin(a) * r * sz);
      col.push(_c.r, _c.g, _c.b);
      fb.push(f);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) {
    for (let k = 0; k < segs; k++) {
      const a = i * segs + k, b = i * segs + ((k + 1) % segs);
      const c = a + segs, d = b + segs;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('fab', new THREE.Float32BufferAttribute(fb, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.attributes.normal;
  rings.forEach(([r], i) => {
    if (r > 1e-6) return;
    const s = i === 0 ? -1 : 1;
    for (let k = 0; k < segs; k++) n.setXYZ(i * segs + k, 0, s, 0);
  });
  return prep(g);
}

// A loft: a tube through cross-sections that need not be round or centred, for real leg and
// body shapes (a knee that juts forward, a calf that swells at the back, a boxy hoodie).
// rings: [{ y, rx, rz, ox = 0, oz = 0, c }] bottom to top; rx is the half-width along X (the
// front), rz along Z (the side); ox, oz shift the section. sq > 2 squares the corners (4 is
// boxy). caps: round the bottom/top over this many extra rings (0 leaves it open; a ring with
// rx = 0 closes it). wobble: push the surface in and out a little, like hand-pressed clay.
export function loft(rings, { segs = 16, sq = 2, capBot = 0, capTop = 0, capH = 1, wobble = 0, seed = 0 } = {}) {
  const R = rings.map((r) => ({ ox: 0, oz: 0, ...r }));
  const domeR = (r, up, n) => {
    const out = [];
    for (let i = 1; i <= n; i++) {
      const a = (Math.PI / 2) * (i / n);
      const k = i === n ? 0 : Math.cos(a);
      out.push({ ...r, rx: r.rx * k, rz: r.rz * k, y: r.y + up * Math.min(r.rx, r.rz) * capH * Math.sin(a) });
    }
    return out;
  };
  let list = R;
  if (capBot) list = [...domeR(R[0], -1, capBot).reverse(), ...list];
  if (capTop) list = [...list, ...domeR(R[R.length - 1], 1, capTop)];
  const e = 2 / sq;
  const pos = [], col = [], fb = [], idx = [];
  for (const r of list) {
    _c.set(hexOf(r.c));
    const f = fabOf(r.c);
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const w = wobble ? 1 + wobble * (Math.sin(a * 3 + r.y * 41 + seed) * 0.6 + Math.sin(a * 5 - r.y * 67 + seed * 2) * 0.4) : 1;
      pos.push(r.ox + w * r.rx * Math.sign(ca) * Math.abs(ca) ** e, r.y, r.oz + w * r.rz * Math.sign(sa) * Math.abs(sa) ** e);
      col.push(_c.r, _c.g, _c.b);
      fb.push(f);
    }
  }
  for (let i = 0; i < list.length - 1; i++) {
    for (let k = 0; k < segs; k++) {
      const a = i * segs + k, b = i * segs + ((k + 1) % segs);
      idx.push(a, a + segs, b, b, a + segs, b + segs);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('fab', new THREE.Float32BufferAttribute(fb, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return prep(g);
}

// A loft along a bone (bone frame: start joint at +len/2, end at -len/2). prof: [t, rx, rz, ox,
// oz, colour] with t = 0 at the start joint and 1 at the end. Rounded over the start and end.
export function boneLoft(len, prof, opts = {}) {
  const rings = prof.slice().reverse().map(([t, rx, rz, ox = 0, oz = 0, c]) => ({ y: len / 2 - t * len, rx, rz, ox, oz, c }));
  return loft(rings, { capBot: 4, capTop: 4, ...opts });
}

// insert two rings at each cut so colour changes there with a sharp edge
function banded(rings, colorAt, cuts) {
  cuts = [...new Set(cuts)].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < rings.length; i++) {
    const [r, y] = rings[i];
    if (i > 0) {
      const [r0, y0] = rings[i - 1];
      for (const yc of cuts) {
        if (yc > y0 + 1e-5 && yc < y - 1e-5) {
          const rr = r0 + ((r - r0) * (yc - y0)) / (y - y0);
          out.push([rr, yc - 1e-4, colorAt(yc - 1e-3)], [rr, yc + 1e-4, colorAt(yc + 1e-3)]);
        }
      }
    }
    if (cuts.some((yc) => Math.abs(yc - y) <= 1e-5)) out.push([r, y - 1e-4, colorAt(y - 1e-3)], [r, y + 1e-4, colorAt(y + 1e-3)]);
    else out.push([r, y, colorAt(y)]);
  }
  return out;
}

function dome(out, r, y, up, n = 4) {
  // quarter circle from the equator (r, y) to the pole, going up (+1) or down (-1)
  for (let i = 1; i <= n; i++) {
    const a = (Math.PI / 2) * (i / n);
    out.push([r * Math.cos(a), y + up * r * Math.sin(a)]);
  }
}

function bandFns(len, color, bands) {
  const tOf = (y) => (len / 2 - y) / len;
  const colorAt = (y) => {
    const t = tOf(y);
    for (const b of bands) if (t >= b.t0 && t <= b.t1) return b.color;
    return color;
  };
  const cuts = [];
  for (const b of bands) cuts.push(len / 2 - b.t0 * len, len / 2 - b.t1 * len);
  return { colorAt, cuts };
}

// A limb in the bone frame: rounded at both joints, r0 at the start and r1 at the end.
// bands: [{ t0, t1, color }] along the bone (0 = start joint, 1 = end joint; go past 0 or 1 to
// paint a rounded end too).
export function limb({ len, r0, r1, color, bands = [], segs = 10, mid }) {
  const rings = [];
  rings.push([0, -len / 2 - r1]);
  for (let i = 3; i >= 1; i--) {
    const a = (Math.PI / 2) * (i / 4);
    rings.push([r1 * Math.cos(a), -len / 2 - r1 * Math.sin(a)]);
  }
  rings.push([r1, -len / 2]);
  if (mid) rings.push([mid, 0]);
  rings.push([r0, len / 2]);
  dome(rings, r0, len / 2, 1);
  const { colorAt, cuts } = bandFns(len, color, bands);
  return solid(banded(rings, colorAt, cuts), { segs });
}

// A sleeve, shorts leg or trouser leg over part of a bone, from t0 to t1. It is rounded at the
// start (where it meets the shoulder or hip) and cut flat at the end, like an opening.
export function shell({ len, t0 = 0, t1 = 1, r0, r1, color, bands = [], segs = 12, flatStart = false, mid }) {
  const y0 = len / 2 - t0 * len, y1 = len / 2 - t1 * len;
  const rings = [[0, y1], [r1, y1], [r1, y1 + 1e-4]];
  if (mid) rings.push([mid, (y0 + y1) / 2]);
  if (flatStart) rings.push([r0, y0 - 1e-4], [r0, y0], [0, y0]);
  else { rings.push([r0, y0]); dome(rings, r0, y0, 1); }
  const { colorAt, cuts } = bandFns(len, color, bands);
  return solid(banded(rings, colorAt, cuts), { segs });
}

// A hand (or a glove) at the end of the forearm, a little longer than it is wide.
export function hand({ len, r = 0.05, color, stretch = 1.2, segs = 10 }) {
  return at(paint(new THREE.SphereGeometry(r, segs, Math.max(5, Math.round(segs * 0.8))).scale(1, stretch, 0.88), color), [0, -len / 2 - r * 0.25, 0]);
}

// ---------------------------------------------------------------- body

// The upper body, in the torso frame. L is the pelvis-to-chest length (shoulders sit at L - drop).
// bands: [{ y0, y1, color }] in torso-frame metres, for hems, stripes and two-tone tops.
// hips: radius at the hem (defaults to the waist); square: 0 round shoulders, 1 square ones
export function torso({ d, waist = 0.165, chest = 0.175, sx = 0.88, sz = 1.08, color, bands = [], segs = 14, top = 1, hips, square = 0 }) {
  const s = d.chest / 0.48;
  const w = waist, c = chest, hp = hips === undefined ? waist : hips;
  const prof = [
    [0, -0.005], [0.8 * hp, 0.03], [hp, 0.08], [w, 0.18], [0.5 * (w + c), 0.27], [c, 0.35],
    [0.98 * c, 0.41], [(0.88 + 0.1 * square) * c, 0.46], [(0.66 + 0.2 * square) * c * top, 0.505], [0.34 * c * top, 0.53], [0, 0.54],
  ].map(([r, y]) => [r, y * s]);
  const colorAt = (y) => {
    for (const b of bands) if (y >= b.y0 && y <= b.y1) return b.color;
    return color;
  };
  const cuts = [];
  for (const b of bands) cuts.push(b.y0, b.y1);
  return solid(banded(prof, colorAt, cuts), { segs, sx, sz });
}

export function pelvis({ r = 0.15, s = [0.95, 0.78, 1.22], color, y = -0.01, segs = 14 }) {
  return at(paint(new THREE.SphereGeometry(r, segs, Math.round(segs * 0.7)).scale(s[0], s[1], s[2]), color), [0, y, 0]);
}

// round shoulder caps where the arms meet the body (both sides)
export function shoulders({ d, r = 0.07, color }) {
  const y = d.chest - d.shDrop;
  return [ball(r, [1, 1, 1], [0, y, d.shW], color), ball(r, [1, 1, 1], [0, y, -d.shW], color)];
}

export function neck({ d, r = 0.055, color }) {
  const y0 = d.chest - 0.01, y1 = d.chest + d.headOff - 0.08;
  return at(limb({ len: y1 - y0, r0: r, r1: r, color, segs: 10 }), [0, (y0 + y1) / 2, 0]);
}

// ---------------------------------------------------------------- arms and legs

// sleeve: 'long' (top colour to the wrist), 'short' (a sleeve over a bare arm), 'none' (bare)
export function arms({ d, sleeve = 'long', top, skin, cuff, upper = [0.062, 0.056], fore = [0.056, 0.05],
  handR = 0.052, glove, wrist, sleeveLen = 0.55, sleeveR = [0.074, 0.07], sleeveBands = [], foreBands = [], elbowPad, segs = 10, upperMid, foreMid, handStretch = 1.2 }) {
  const A1 = d.A1, A2 = d.A2;
  const upperArm = [], foreArm = [];
  if (sleeve === 'long') {
    upperArm.push(limb({ len: A1, r0: upper[0], r1: upper[1], color: top, bands: sleeveBands, segs, mid: upperMid }));
    const fb = cuff ? [{ t0: 0.8, t1: 2, color: cuff }, ...foreBands] : foreBands;
    foreArm.push(limb({ len: A2, r0: fore[0], r1: fore[1], color: top, bands: fb, segs, mid: foreMid }));
  } else {
    upperArm.push(limb({ len: A1, r0: upper[0] * 0.84, r1: upper[1] * 0.84, color: skin }));
    if (sleeve === 'short') upperArm.push(shell({ len: A1, t0: 0, t1: sleeveLen, r0: sleeveR[0], r1: sleeveR[1], color: top, bands: sleeveBands }));
    const fb = wrist ? [{ t0: 0.72, t1: 0.95, color: wrist }] : [];
    foreArm.push(limb({ len: A2, r0: fore[0] * 0.86, r1: fore[1] * 0.86, color: skin, bands: fb }));
  }
  if (elbowPad) upperArm.push(shell({ len: A1, t0: 0.82, t1: 1.12, r0: upper[1] * 1.22, r1: upper[1] * 1.22, color: elbowPad, flatStart: true }));
  foreArm.push(hand({ len: A2, r: handR, color: glove || skin, stretch: handStretch, segs }));
  return { upperArm, foreArm };
}

// pants: 'long' (to the ankle, cut flat over the shoe), 'shorts' (above the knee), 'capri'
export function legs({ d, pants = 'long', cloth, skin, thigh = [0.088, 0.076], shin = [0.074, 0.068], cuff,
  sock, sockBands = [], shortsLen = 0.72, shortsR = [0.1, 0.098], kneePad, kneePadR = 1.06, sockFrom = 0.5, bands = [], segs, thighMid, shinMid }) {
  const L1 = d.L1, L2 = d.L2;
  const thighG = [], shinG = [];
  if (pants === 'long') {
    thighG.push(limb({ len: L1, r0: thigh[0], r1: thigh[1], color: cloth, bands, segs: segs || 10, mid: thighMid }));
    const sb = cuff ? [{ t0: 0.86, t1: 1.01, color: cuff }] : [];
    shinG.push(shell({ len: L2, t0: 0, t1: 1.0, r0: shin[0], r1: shin[1], color: cloth, bands: sb, mid: shinMid || (shin[0] + shin[1]) / 2, segs: segs || 12 }));
  } else {
    const sk = 0.8;
    thighG.push(limb({ len: L1, r0: thigh[0] * sk, r1: thigh[1] * sk, color: skin }));
    thighG.push(shell({ len: L1, t0: -0.05, t1: shortsLen, r0: shortsR[0], r1: shortsR[1], color: cloth, bands }));
    const sb = sock ? [{ t0: sockFrom, t1: 2, color: sock }, ...sockBands] : [];
    shinG.push(limb({ len: L2, r0: shin[0] * 0.82, r1: shin[1] * 0.66, color: skin, bands: sb, mid: shin[0] * 0.8 }));
  }
  if (kneePad) shinG.push(shell({ len: L2, t0: -0.12, t1: 0.17, r0: thigh[1] * kneePadR, r1: shin[0] * kneePadR, color: kneePad, flatStart: true }));
  return { thigh: thighG, shin: shinG };
}

// ---------------------------------------------------------------- shoes

export function shoe({ upper, sole = '#f3efe6', toe, lace = '#f3efe6', stripe, collar, high = false, s = 1 }) {
  const parts = [];
  parts.push(paint(new THREE.CapsuleGeometry(0.056, 0.168, 3, 12).rotateZ(-Math.PI / 2).scale(1, 0.26, 1.0).translate(0.03, 0.015, 0), sole));
  parts.push(paint(new THREE.CapsuleGeometry(0.051, 0.16, 3, 12).rotateZ(-Math.PI / 2).scale(1, 0.82, 0.98).translate(0.035, 0.05, 0), upper));
  if (toe) parts.push(ball(0.05, [1.05, 0.62, 1.04], [0.135, 0.035, 0], toe));
  parts.push(at(box(0.085, 0.018, 0.05, lace), [0.075, 0.09, 0], [0, 0, -0.32]));
  const ch = high ? 0.12 : 0.055;
  parts.push(at(cyl(0.053, 0.055, ch, collar || upper, 12), [-0.015, 0.06 + ch / 2, 0]));
  if (stripe) {
    for (const z of [0.05, -0.05]) parts.push(ball(0.04, [1.5, 0.42, 0.12], [0.03, 0.052, z], stripe, [0, 0, -0.25]));
  }
  const g = merge(parts);
  if (s !== 1) g.scale(s, s, s);
  return g;
}

// ---------------------------------------------------------------- heads (head frame, face down -Z)

export function face(out, R, { skin, eyes = 'dots', eye = '#1d1f24', brows, browTilt = 0.12, smile, blush, ears = true, nose = true, segs = 18, shape = [1, 1, 1] }) {
  out.push(paint(new THREE.SphereGeometry(R, segs, Math.round(segs * 0.78)).scale(shape[0], shape[1], shape[2]), skin));
  if (ears) for (const s of [1, -1]) out.push(ball(R * 0.2, [0.5, 1, 0.8], [s * R * 0.97, -R * 0.1, R * 0.04], skin));
  if (nose) out.push(ball(R * 0.15, [1, 0.9, 1], [0, -R * 0.28, -R * 0.98], skin));
  if (eyes === 'dots') {
    for (const s of [1, -1]) out.push(ball(R * 0.1, [0.8, 1.2, 0.6], [s * R * 0.34, -R * 0.06, -R * 0.93], eye));
  } else if (eyes === 'big') {
    for (const s of [1, -1]) {
      out.push(ball(R * 0.17, [1, 1.15, 0.45], [s * R * 0.33, -R * 0.03, -R * 0.92], '#ffffff', [0, -s * 0.33, 0]));
      out.push(ball(R * 0.09, [1, 1.15, 0.6], [s * R * 0.31, -R * 0.05, -R * 0.99], eye));
    }
  }
  if (brows) {
    for (const s of [1, -1]) {
      out.push(at(paint(new THREE.CapsuleGeometry(R * 0.035, R * 0.16, 2, 6).rotateZ(Math.PI / 2 + s * browTilt), brows), [s * R * 0.34, R * 0.2, -R * 0.93], [-0.2, -s * 0.35, 0]));
    }
  }
  if (smile) out.push(at(paint(new THREE.TorusGeometry(R * 0.15, R * 0.028, 4, 10, Math.PI).rotateZ(Math.PI), smile), [0, -R * 0.46, -R * 0.89], [-0.5, 0, 0]));
  if (blush) for (const s of [1, -1]) out.push(ball(R * 0.12, [1, 0.6, 0.3], [s * R * 0.56, -R * 0.3, -R * 0.78], blush, [0, -s * 0.62, 0]));
}

export function beanie(out, R, { color, cuff, pom = '#f6f1e9', tilt = -0.12, hair, lift = 0 }) {
  const ly = R * (0.14 + lift);
  if (hair) out.push(ball(R * 1.0, [1.02, 0.7, 1.02], [0, R * 0.0, R * 0.12], hair));
  out.push(at(paint(new THREE.SphereGeometry(R * 1.06, 18, 10, 0, TAU, 0, Math.PI * 0.5), color), [0, ly, 0], [tilt, 0, 0]));
  out.push(at(cyl(R * 1.09, R * 1.09, R * 0.36, cuff || color, 18), [0, ly, 0], [tilt, 0, 0]));
  if (pom) out.push(ball(R * 0.3, [1, 0.92, 1], [0, ly + R * 1.1, R * 0.13], pom));
}

export function capBack(out, R, { color, brim, button, hair }) {
  if (hair) out.push(ball(R * 1.0, [1.03, 0.72, 1.03], [0, R * 0.02, R * 0.12], hair));
  out.push(at(paint(new THREE.SphereGeometry(R * 1.05, 18, 10, 0, TAU, 0, Math.PI * 0.52), color), [0, R * 0.1, 0], [0.12, 0, 0]));
  const b = paint(new THREE.CylinderGeometry(R * 0.74, R * 0.74, R * 0.06, 16, 1, false, -Math.PI / 2, Math.PI), brim || color);
  out.push(at(b.scale(0.8, 1, 1), [0, R * 0.2, R * 0.84], [0.18, 0, 0]));
  out.push(ball(R * 0.09, [1, 0.7, 1], [0, R * 1.13, R * 0.12], button || color));
}

export function helmet(out, gloss, R, { color, stripe, inner = '#2a2c31', strap = '#2a2c31', vents = '#2a2c31' }) {
  const tilt = 0.45;
  const shell = new THREE.SphereGeometry(R * 1.2, 20, 12, 0, TAU, 0, Math.PI * 0.6);
  gloss.push(at(paint(shell.clone(), color), [0, R * 0.05, 0], [tilt, 0, 0]));
  out.push(at(inside(shell.clone().scale(0.97, 0.97, 0.97), inner), [0, R * 0.05, 0], [tilt, 0, 0]));
  if (stripe) gloss.push(at(paint(new THREE.TorusGeometry(R * 1.205, R * 0.075, 6, 24, Math.PI).rotateY(Math.PI / 2), stripe), [0, R * 0.05, 0], [tilt, 0, 0]));
  for (const x of [-0.5, 0.5]) {
    for (const a of [-0.35, 0.15]) {
      const rho = Math.sqrt(1.2 * 1.2 - x * x) * R;
      const y0 = Math.cos(a) * rho, z0 = Math.sin(a) * rho;
      const y = y0 * Math.cos(tilt) - z0 * Math.sin(tilt), z = y0 * Math.sin(tilt) + z0 * Math.cos(tilt);
      out.push(at(paint(new THREE.CapsuleGeometry(R * 0.06, R * 0.22, 2, 6).rotateX(Math.PI / 2), vents), [x * R, y + R * 0.05, z], [tilt + a, 0, 0]));
    }
  }
  out.push(at(paint(new THREE.TorusGeometry(R * 1.01, R * 0.035, 4, 24), strap), [0, -R * 0.05, -R * 0.2]));
}

// hood up: a shell round the head with a round opening for the face
export function hoodUp(out, R, { color, rim, inner }) {
  const cx = 0, cy = R * 0.1, cz = R * 0.1, Rh = R * 1.27, hole = 0.3 * Math.PI;
  const g = new THREE.SphereGeometry(Rh, 20, 14, 0, TAU, hole, Math.PI - hole).rotateX(-Math.PI / 2);
  out.push(at(paint(g.clone(), color), [cx, cy, cz]));
  out.push(at(inside(g.clone().scale(0.95, 0.95, 0.95), inner || '#20242a'), [cx, cy, cz]));
  const rr = Rh * Math.sin(hole), rd = Rh * Math.cos(hole);
  out.push(at(paint(new THREE.TorusGeometry(rr, R * 0.09, 6, 22), rim || color), [cx, cy, cz - rd]));
}

export function curls(out, R, { color, size = 0.32, spread = 1.0 }) {
  out.push(ball(R * 1.0, [1.04, 0.85, 1.04], [0, R * 0.12, R * 0.08], color));
  let k = 0;
  for (let ring = 0; ring < 5; ring++) {
    const th = (ring / 4) * 1.95; // from the top down the back
    const n = ring === 0 ? 1 : 5 + ring * 2;
    for (let i = 0; i < n; i++) {
      const ph = (i / n) * TAU + ring * 0.6;
      const p = [Math.sin(th) * Math.sin(ph), Math.cos(th), Math.sin(th) * Math.cos(ph)];
      // leave the face clear
      if (p[2] < -0.2 && p[1] < 0.55) continue;
      const r = R * size * (0.85 + 0.3 * ((k++ * 0.618) % 1));
      out.push(ball(r, [1, 1, 1], [p[0] * R * 1.02 * spread, p[1] * R * 1.02 + R * 0.12, p[2] * R * 1.02 * spread + R * 0.06], color));
    }
  }
}

export function spikes(out, R, { color, n = 7, len = 0.5 }) {
  out.push(at(paint(new THREE.SphereGeometry(R * 1.04, 16, 8, 0, TAU, 0, Math.PI * 0.48), color), [0, R * 0.02, R * 0.02], [0.35, 0, 0]));
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = -0.95 + t * 2.1; // from the forehead over the top to the back
    const dir = [0, Math.cos(a), Math.sin(a)];
    const h = R * len * (1 - 0.35 * Math.abs(t - 0.35));
    const cone = aim(paint(new THREE.ConeGeometry(R * 0.2, h, 6).translate(0, h / 2, 0), color), [0, dir[1], dir[2] + 0.35]);
    out.push(at(cone, [0, dir[1] * R * 0.92, dir[2] * R * 0.92]));
  }
}

export function bucketHat(out, R, { color, band, inner = '#2a2c31', tilt = -0.08 }) {
  out.push(at(cyl(R * 0.9, R * 1.08, R * 0.82, color, 18), [0, R * 0.62, 0], [tilt, 0, 0]));
  out.push(at(ball(R * 0.9, [1, 0.22, 1], [0, R * 1.02, 0], color), [0, 0, 0], [tilt, 0, 0]));
  const brim = new THREE.CylinderGeometry(R * 1.07, R * 1.6, R * 0.2, 22, 1, true);
  out.push(at(paint(brim.clone(), color), [0, R * 0.2, 0], [tilt, 0, 0]));
  out.push(at(inside(brim.clone(), inner), [0, R * 0.2, 0], [tilt, 0, 0]));
  if (band) out.push(at(cyl(R * 1.095, R * 1.1, R * 0.13, band, 18), [0, R * 0.36, 0], [tilt, 0, 0]));
}

export function ponytail(out, R, { hair, tie }) {
  out.push(at(paint(new THREE.SphereGeometry(R * 1.045, 18, 10, 0, TAU, 0, Math.PI * 0.56), hair), [0, R * 0.0, R * 0.04], [0.3, 0, 0]));
  out.push(ball(R * 1.0, [1.02, 0.75, 1.0], [0, R * 0.02, R * 0.14], hair));
  // the tail hangs down the back from a tie behind the crown
  const dir = new THREE.Vector3(0, 0.78, -0.62).normalize();
  const len = R * 1.25, top = new THREE.Vector3(0, R * 0.42, R * 1.02);
  const tail = aim(limb({ len, r0: R * 0.25, r1: R * 0.09, color: hair, segs: 10, mid: R * 0.22 }), [dir.x, dir.y, dir.z]);
  const c = top.clone().addScaledVector(dir, -len / 2);
  out.push(at(tail, [c.x, c.y, c.z]));
  out.push(at(paint(new THREE.TorusGeometry(R * 0.2, R * 0.07, 6, 12), tie), [0, top.y, top.z], [0.9, 0, 0]));
}

export function headphones(out, gloss, R, { band, cup, pad = '#2a2c31', wide = 1.08 }) {
  gloss.push(at(paint(new THREE.TorusGeometry(R * 1.13 * wide, R * 0.07, 6, 18, Math.PI), band), [0, R * 0.06, R * 0.05]));
  for (const s of [1, -1]) {
    gloss.push(at(cyl(R * 0.3, R * 0.3, R * 0.2, cup, 14).rotateZ(Math.PI / 2), [s * R * 1.1 * wide, -R * 0.04, R * 0.05]));
    out.push(at(cyl(R * 0.27, R * 0.27, R * 0.12, pad, 14).rotateZ(Math.PI / 2), [s * R * 0.97 * wide, -R * 0.04, R * 0.05]));
  }
}

export function shades(gloss, R, { lens = '#1d2230', frame }) {
  for (const s of [1, -1]) gloss.push(ball(R * 0.19, [1.15, 0.8, 0.35], [s * R * 0.33, -R * 0.03, -R * 0.97], lens, [0, -s * 0.3, 0]));
  gloss.push(at(box(R * 0.24, R * 0.05, R * 0.05, frame || lens), [0, R * 0.03, -R * 1.02]));
}

// A band round the head (headband, headlamp strap) that hugs a sphere of radius R * size: the
// circle where a plane tilted by `tilt` (front up), `y` R above the centre, cuts that sphere.
// Returns where the front of the band is, for the lamp: [y, z].
export function band(out, R, { color = '#2a2c31', y = 0.32, tilt = 0.22, size = 1.04, tube = 0.06 }) {
  const Rs = R * size, dl = R * y;
  const rho = Math.sqrt(Math.max(0, Rs * Rs - dl * dl));
  const n = [0, Math.cos(tilt), Math.sin(tilt)];
  const ring = aim(paint(new THREE.TorusGeometry(rho, R * tube, 5, 28).rotateX(Math.PI / 2), color), n);
  out.push(at(ring, [0, n[1] * dl, n[2] * dl]));
  return [n[1] * dl + rho * Math.sin(tilt), n[2] * dl - rho * Math.cos(tilt) - R * tube];
}

// ---------------------------------------------------------------- board

const DEFAULT_GRAPHIC = (ctx, w, h) => {
  ctx.fillStyle = '#e84f7c';
  ctx.fillRect(0, 0, w, h);
};

// The deck: a rounded-end slab 2w wide and 2l long, 16 mm thick with a 4 mm rounded edge, the
// nose and tail kicked up past |z| = KICK_AT. The top and bottom are built as strips across the
// board, one row of vertices at each step along it and one exactly where the kick starts, so the
// middle stays truly flat at the grip height (deck top = y 0.02 in the deck's own frame) and no
// triangle spans from the flat part to a kicked end. Groups: 0 underside (graphic), 1 top (grip),
// 2 the wood edge. uv: u across, v from tail (0) to nose (1).
export const KICK_AT = 0.27, KICK_SLOPE = 0.42;
export const kickLift = (z) => Math.max(0, Math.abs(z) - KICK_AT) * KICK_SLOPE;
function deckGeometry(w, l) {
  const T = 0.016, B = 0.004, ARC = 12;
  // half outline (x >= 0) from tail to nose: [x, s, nx, ns], s along the board (nose at +s)
  const half = [];
  for (let k = ARC; k >= 1; k--) { const a = (k / ARC) * (Math.PI / 2); half.push([w * Math.cos(a), -(l - w) - w * Math.sin(a), Math.cos(a), -Math.sin(a)]); }
  for (const s of [-(l - w), -KICK_AT, -0.135, 0, 0.135, KICK_AT, l - w]) half.push([w, s, 1, 0]);
  for (let k = 1; k <= ARC; k++) { const a = (k / ARC) * (Math.PI / 2); half.push([w * Math.cos(a), (l - w) + w * Math.sin(a), Math.cos(a), Math.sin(a)]); }
  const pos = [], uv = [], idx = [[], [], []];
  // shape coords (x, s) at thickness h -> deck frame: x, y = h, z = -s (the nose is at -z)
  const vert = (x, s, h) => { pos.push(x, h, -s); uv.push((x + w) / (2 * w), (s + l) / (2 * l)); return pos.length / 3 - 1; };
  const tri = (gi, a, b, c, want) => {
    const P = (n) => [pos[n * 3], pos[n * 3 + 1], pos[n * 3 + 2]];
    const [A, Bv, C] = [P(a), P(b), P(c)];
    const u = [Bv[0] - A[0], Bv[1] - A[1], Bv[2] - A[2]], v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const len = Math.hypot(...n);
    if (len < 1e-9) return; // the strip closes to a point at each tip
    idx[gi].push(...(n[0] * want[0] + n[1] * want[1] + n[2] * want[2] >= 0 ? [a, b, c] : [a, c, b]));
  };
  // lids: strips between neighbouring rows
  for (const [gi, h, up] of [[1, T + B, 1], [0, -B, -1]]) {
    const rows = half.map(([x, s]) => [vert(-x, s, h), vert(x, s, h)]);
    for (let k = 0; k < rows.length - 1; k++) {
      const [l0, r0] = rows[k], [l1, r1] = rows[k + 1];
      tri(gi, l0, r0, r1, [0, up, 0]);
      tri(gi, l0, r1, l1, [0, up, 0]);
    }
  }
  // the edge: four rings round the outline (top lid size, bevelled out B at the top and bottom of
  // the core, bottom lid size), joined by quads facing outward
  const loop = [...half, ...half.slice().reverse().map(([x, s, nx, ns]) => [-x, s, -nx, ns])];
  const rings = [[T + B, 0], [T, B], [0, B], [-B, 0]].map(([h, o]) => loop.map(([x, s, nx, ns]) => vert(x + nx * o, s + ns * o, h)));
  for (let r = 0; r < rings.length - 1; r++) {
    for (let k = 0; k < loop.length; k++) {
      const k1 = (k + 1) % loop.length;
      const out = [loop[k][2] + loop[k1][2], 0, -(loop[k][3] + loop[k1][3])];
      const a = rings[r][k], b = rings[r][k1], c = rings[r + 1][k1], d = rings[r + 1][k];
      tri(2, a, b, c, out);
      tri(2, a, c, d, out);
    }
  }
  // kick the nose and tail up
  for (let i = 0; i < pos.length; i += 3) pos[i + 1] += kickLift(pos[i + 2]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  const all = [];
  for (let gi = 0; gi < 3; gi++) { g.addGroup(all.length, idx[gi].length, gi); all.push(...idx[gi]); }
  g.setIndex(all);
  g.deleteAttribute('normal');
  return g;
}

export function buildBoard({ graphic = DEFAULT_GRAPHIC, grip = '#26272b', wood = '#d9b47c', truck = '#c7ccd3', wheel = '#f3e6c6', core = '#8a8f97' } = {}) {
  const g = new THREE.Group();
  const w = 0.105, l = 0.4;
  const deck = deckGeometry(w, l);
  deck.computeVertexNormals();
  let map = null;
  if (typeof document !== 'undefined') {
    const cv = document.createElement('canvas');
    cv.width = 128; cv.height = 512;
    graphic(cv.getContext('2d'), cv.width, cv.height);
    map = new THREE.CanvasTexture(cv);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
  }
  const mats = [
    new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : '#e84f7c', roughness: 0.6 }),
    new THREE.MeshStandardMaterial({ color: grip, roughness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: wood, roughness: 0.75 }),
  ];
  const deckMesh = new THREE.Mesh(deck, mats);
  deckMesh.name = 'deck';
  deckMesh.position.y = 0.1;
  deckMesh.castShadow = true;
  g.add(deckMesh);

  const tparts = [];
  for (const z of [-0.235, 0.235]) {
    tparts.push(at(box(0.06, 0.014, 0.085, truck), [0, 0.093, z]));
    tparts.push(at(paint(new THREE.CylinderGeometry(0.022, 0.03, 0.03, 8), truck), [0, 0.072, z]));
    tparts.push(at(paint(new THREE.CapsuleGeometry(0.014, 0.13, 2, 8).rotateZ(Math.PI / 2), truck), [0, 0.052, z]));
    tparts.push(at(paint(new THREE.CylinderGeometry(0.006, 0.006, 0.21, 6).rotateZ(Math.PI / 2), truck), [0, 0.028, z]));
  }
  const trucks = new THREE.Mesh(merge(tparts), new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.7, roughness: 0.35 }));
  trucks.castShadow = true;
  g.add(trucks);

  const wheelGeo = merge([
    paint(new THREE.CylinderGeometry(0.028, 0.028, 0.032, 14).rotateZ(Math.PI / 2), wheel),
    paint(new THREE.CylinderGeometry(0.013, 0.013, 0.034, 10).rotateZ(Math.PI / 2), core),
  ]);
  const wheelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
  const wheels = [];
  for (const z of [-0.235, 0.235]) {
    for (const x of [-0.088, 0.088]) {
      const wg = new THREE.Group();
      wg.position.set(x, 0.028, z);
      const wm = new THREE.Mesh(wheelGeo, wheelMat);
      wm.castShadow = true;
      wg.add(wm);
      g.add(wg);
      wheels.push(wg);
    }
  }
  return { group: g, wheels };
}
