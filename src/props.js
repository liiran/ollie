// Low-poly scenery pieces. Each builder returns one geometry (position + colour) with
// its base on y = 0, ready to be placed on the planet and merged into a chunk.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const col = new THREE.Color();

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
  return g;
}

export function merge(list) {
  return mergeGeometries(list, false);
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
  return merge(parts);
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
  return merge(parts);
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
  return merge(parts);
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
  return merge(parts);
}

export function rock(rnd, colors = ['#8d9095', '#7d8086', '#9a9b9c']) {
  const g = new THREE.IcosahedronGeometry(0.5 + rnd() * 0.5, 0);
  wobble(g, 0.25, rnd() * 100);
  g.scale(1 + rnd() * 0.6, 0.55 + rnd() * 0.4, 1 + rnd() * 0.5);
  g.translate(0, 0.1, 0);
  return paint(g, pick(rnd, colors), rnd, 0.12);
}

export function boulder(rnd) {
  const g = new THREE.IcosahedronGeometry(1.3 + rnd() * 0.9, 1);
  wobble(g, 0.18, rnd() * 100);
  g.scale(1.2, 0.8 + rnd() * 0.3, 1);
  g.translate(0, 0.4, 0);
  return paint(g, pick(rnd, ['#878a8f', '#7a7e84', '#92918d']), rnd, 0.1);
}

export function flower(rnd) {
  const parts = [];
  const stem = new THREE.CylinderGeometry(0.012, 0.012, 0.22, 3);
  stem.translate(0, 0.11, 0);
  parts.push(paint(stem, '#4d8a35'));
  const head = new THREE.OctahedronGeometry(0.07, 0);
  head.translate(0, 0.24, 0);
  parts.push(paint(head, pick(rnd, ['#ffffff', '#ffd23f', '#ff6f91', '#c77dff', '#ff9f1c'])));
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
  return merge(parts);
}
