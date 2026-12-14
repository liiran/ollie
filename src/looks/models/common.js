// Shared by the character models (model7.js and yours.js): outfit colours, the board, and two small
// placement helpers. Each model builds its own meshes in its own file.
import * as THREE from 'three';
import * as P from '../parts.js';
import sunny from '../look1.js';

export const C = {
  hood: '#f2ad2f', hoodD: '#d99520', hoodL: '#f8c867', pants: '#2e416f', pantsD: '#223259', pantsL: '#465f9c',
  skin: '#e8b18b', skinD: '#d39672', shoe: '#f3efe6', sole: '#cf3b33', hat: '#d43c33', hatD: '#b32f28',
  pom: '#f6f1e9', dark: '#1d1f24', white: '#ffffff', blush: '#ef9a86', mouth: '#8a4335', hair: '#4a2f1e',
};
export const BOARD = sunny.board;
export const TAU = Math.PI * 2;

// put a part on a sphere of radius R (a head): its +Y turned to face out along dir
export function onHead(geo, R, dir, lift = 0) {
  const n = new THREE.Vector3(...dir).normalize();
  P.aim(geo, [n.x, n.y, n.z]);
  return P.at(geo, [n.x * R * (1 + lift), n.y * R * (1 + lift), n.z * R * (1 + lift)]);
}

// a flat painted disc (eye, pupil, button) lying on a head of radius R
export function decal(R, dir, r, color, { sx = 1, sz = 1, lift = 0.01, h = 0.006, segs = 18 } = {}) {
  return onHead(P.paint(new THREE.CylinderGeometry(r, r, h, segs).scale(sx, 1, sz), color), R, dir, lift);
}

// stitches: short dashes along a path of points
export function stitches(points, color, r = 0.0045, every = 0.03) {
  const out = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector3(...points[i]), b = new THREE.Vector3(...points[i + 1]);
    const len = a.distanceTo(b);
    const n = Math.max(1, Math.floor(len / every));
    for (let k = 0; k < n; k++) {
      const p = a.clone().lerp(b, (k + 0.5) / n);
      const dir = b.clone().sub(a).normalize();
      const g = P.aim(P.paint(new THREE.CapsuleGeometry(r, every * 0.45, 2, 5), color), [dir.x, dir.y, dir.z]);
      out.push(P.at(g, [p.x, p.y, p.z]));
    }
  }
  return out;
}

// a ring of points round a part, at height y, radius r (sx, sz squash it)
export function ringPts(r, y, n = 24, sx = 1, sz = 1, a0 = 0, a1 = TAU) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push([Math.cos(a) * r * sx, y, Math.sin(a) * r * sz]);
  }
  return pts;
}

// a horizontal ring (fold, cuff roll, crease) round a limb in the bone frame
export function roll(r, tube, y, color, { arc = TAU, phase = 0, sx = 1, sz = 1, segs = 22 } = {}) {
  const g = P.paint(new THREE.TorusGeometry(r, tube, 6, segs, arc).rotateX(Math.PI / 2).rotateY(phase).scale(sx, 1, sz), color);
  return P.at(g, [0, y, 0]);
}

export { P, THREE };
