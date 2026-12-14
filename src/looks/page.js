// skaters.html (8 character models), skaters-builds.html (8 body builds) and skaters-outfits.html (8 outfits): every look riding in place, one WebGL renderer drawing each card through a
// scissor viewport. The ride is driven with the same pose numbers game.js sends the skater.
import * as THREE from 'three';
import { LookSkater } from './rig.js';
import { LOOKS as OUTFITS } from './index.js';
import { BUILDS } from './builds.js';
import { MODELS } from './models/index.js';
import { SPEED, Ride, renderer, scene, roadTex, ROAD_LEN, stage, FOG, placeCamera as aim, placeSkater as place } from './stage.js';

const SETS = { outfits: OUTFITS, builds: BUILDS, models: MODELS };
const LOOKS = SETS[document.body.dataset.set] || MODELS;



// ---------------------------------------------------------------- page
const grid = document.getElementById('grid');

// ---------------------------------------------------------------- cards
const cards = LOOKS.map((look, i) => {
  const el = document.createElement('article');
  el.className = 'card';
  el.innerHTML = `<div class="view"><span class="num">${look.id}</span><span class="hint">drag to turn</span></div>
    <div class="meta"><b>${look.name}</b><p>${look.blurb}</p></div>`;
  grid.appendChild(el);
  const view = el.querySelector('.view');
  const sk = new LookSkater(look);
  const card = { look, el, view, sk, yaw: 0, camera: new THREE.PerspectiveCamera(30, 1, 0.05, 400), drag: null };
  view.addEventListener('pointerdown', (e) => {
    card.drag = e.clientX;
    view.setPointerCapture(e.pointerId);
    view.classList.add('dragging');
  });
  view.addEventListener('pointermove', (e) => {
    if (card.drag === null) return;
    card.yaw += (e.clientX - card.drag) * 0.012;
    card.drag = e.clientX;
  });
  const up = () => { card.drag = null; view.classList.remove('dragging'); };
  view.addEventListener('pointerup', up);
  view.addEventListener('pointercancel', up);
  view.addEventListener('dblclick', () => { card.yaw = 0; });
  return card;
});

// ---------------------------------------------------------------- views
let far = false;
let paused = false;
const ride = new Ride();
const farBtn = document.getElementById('far');
const closeBtn = document.getElementById('close');
const fog = FOG;
function setFar(b) {
  far = !!b;
  scene.fog = far ? null : fog; // the game's far fog starts beyond the skater
  farBtn.classList.toggle('on', far);
  closeBtn.classList.toggle('on', !far);
  document.body.classList.toggle('far', far);
}
farBtn.addEventListener('click', () => setFar(true));
closeBtn.addEventListener('click', () => setFar(false));
document.getElementById('pause').addEventListener('click', (e) => {
  paused = !paused;
  e.currentTarget.textContent = paused ? 'Play' : 'Pause';
});

const placeCamera = (card, w, h) => aim(card.camera, w, h, { far, rideH: ride.h });
const placeSkater = (sk) => place(sk, ride);

function render() {
  const W = window.innerWidth, H = window.innerHeight;
  renderer.setScissorTest(false);
  renderer.clear();
  renderer.setScissorTest(true);
  for (const card of cards) {
    const r = card.view.getBoundingClientRect();
    if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    const w = r.width, h = r.height, x = r.left, y = H - r.bottom;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    stage.clear();
    stage.add(card.sk.root);
    stage.rotation.y = card.yaw;
    placeSkater(card.sk);
    placeCamera(card, w, h);
    renderer.render(scene, card.camera);
  }
}

const STEP = 1 / 120;
let acc = 0, last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) {
    acc += dt;
    while (acc >= STEP) {
      ride.step(STEP);
      const g = !ride.air;
      if (g) for (const c of cards) c.sk.spinWheels(SPEED * STEP);
      acc -= STEP;
    }
    roadTex.offset.y = (roadTex.offset.y - (SPEED * dt) / (ROAD_LEN / 40)) % 1;
  }
  render();
  requestAnimationFrame(frame);
}
window.addEventListener('resize', () => renderer.setSize(window.innerWidth, window.innerHeight, false));
requestAnimationFrame(frame);

// for screenshots: __skaters.setTime(3.3) jumps the ride to 3.3 s into the loop
window.__skaters = {
  looks: LOOKS,
  cards,
  setTime(t) {
    ride.reset();
    for (let s = 0; s < t; s += STEP) ride.step(STEP);
    render();
  },
  setFar(b) { setFar(b); render(); },
  setYaw(a) { for (const c of cards) c.yaw = a; render(); },
  pause(b = true) { paused = b; },
  ride,
  // draw calls each skater adds to one pass (one per visible mesh, board included)
  calls() {
    return cards.map((c) => {
      let n = 0;
      c.sk.root.traverseVisible((o) => { if (o.isMesh) n++; });
      return n;
    });
  },
};
