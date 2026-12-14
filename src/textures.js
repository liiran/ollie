// Textures drawn on a canvas at start-up, so the game needs no image files.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';

function finish(canvas, repeat = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Light concrete with speckles, a few stains and an expansion joint on the left edge.
export function concreteTexture(seed = 7, seam = true) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  g.fillStyle = '#dcd7cd';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 40; i++) {
    const x = rnd() * 256, y = rnd() * 256, r = 10 + rnd() * 50;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    const dark = rnd() < 0.6;
    grd.addColorStop(0, dark ? 'rgba(120,112,100,0.10)' : 'rgba(255,255,255,0.12)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 6000; i++) {
    const x = rnd() * 256, y = rnd() * 256;
    g.fillStyle = rnd() < 0.55 ? `rgba(80,74,66,${0.05 + rnd() * 0.12})` : `rgba(255,255,255,${0.05 + rnd() * 0.12})`;
    g.fillRect(x, y, 1 + rnd() * 1.5, 1 + rnd() * 1.5);
  }
  g.strokeStyle = 'rgba(70,64,58,0.35)';
  g.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    let x = rnd() * 256, y = rnd() * 256;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 8; k++) {
      x += (rnd() - 0.5) * 30;
      y += rnd() * 16;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  if (seam) {
    g.fillStyle = 'rgba(55,50,45,0.6)';
    g.fillRect(0, 0, 3, 256);
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.fillRect(3, 0, 1, 256);
  }
  return finish(c);
}

// Soft round dot for dust and sparks.
export function dotTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.6)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  return finish(c, false);
}

// Bubble-letter tags for the pipe walls.
export function graffitiTexture(word, colors, seed) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  const rnd = mulberry32(seed);
  g.clearRect(0, 0, 512, 256);
  // overspray cloud
  for (let i = 0; i < 18; i++) {
    const x = 60 + rnd() * 390, y = 70 + rnd() * 110, r = 30 + rnd() * 50;
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, colors[2] + '55');
    grd.addColorStop(1, colors[2] + '00');
    g.fillStyle = grd;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  g.font = '900 150px "Arial Black", Impact, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.save();
  g.translate(256, 132);
  g.rotate(-0.08 + rnd() * 0.16);
  g.lineWidth = 34;
  g.strokeStyle = '#151515';
  g.strokeText(word, 0, 0);
  g.lineWidth = 16;
  g.strokeStyle = colors[1];
  g.strokeText(word, 0, 0);
  const grd = g.createLinearGradient(0, -70, 0, 70);
  grd.addColorStop(0, colors[0]);
  grd.addColorStop(1, colors[2]);
  g.fillStyle = grd;
  g.fillText(word, 0, 0);
  g.fillStyle = 'rgba(255,255,255,0.7)';
  g.font = '900 150px "Arial Black", Impact, sans-serif';
  g.globalCompositeOperation = 'source-atop';
  g.fillRect(-250, -70, 500, 18);
  g.restore();
  return finish(c, false);
}
