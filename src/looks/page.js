// skaters.html (8 character models), skaters-builds.html (8 body builds) and skaters-outfits.html (8 outfits): every look riding in place, one WebGL renderer drawing each card through a
// scissor viewport. The ride is driven with the same pose numbers game.js sends the skater.
import * as THREE from 'three';
import { LookSkater } from './rig.js';
import { LOOKS as OUTFITS } from './index.js';
import { BUILDS } from './builds.js';
import { MODELS } from './models/index.js';

const SETS = { outfits: OUTFITS, builds: BUILDS, models: MODELS };
const LOOKS = SETS[document.body.dataset.set] || MODELS;

const TAU = Math.PI * 2;
const G = 20;            // game.js gravity
const KICK_DUR = 0.42;   // game.js TRICKS.kick.dur
const CYCLE = 6.2;       // one loop of the ride, seconds
const SPEED = 5.5;       // m/s the road scrolls by

// ---------------------------------------------------------------- the ride (shared by every card)
// push, push, roll, crouch, ollie, kickflip, land, roll. Same filters and numbers as game.js.
class Ride {
  constructor() { this.reset(); }
  reset() {
    Object.assign(this, {
      t: 0, time: 0, pushPhase: 0, turn: 0, charge: 0, popT: 1, pitch: 0, landT: 0, lean: 0,
      h: 0, vy: 0, air: false, airT: 0, trick: null, flipped: false,
    });
  }
  step(dt) {
    this.time += dt;
    this.t += dt;
    if (this.t >= CYCLE) { this.t -= CYCLE; this.flipped = false; }
    const t = this.t;
    if (!this.air) {
      if (t < 1.9 && this.pushPhase === 0) this.pushPhase = 1e-4;
      if (t >= 2.65 && t < 3.1) this.charge = Math.min(1, this.charge + dt / 0.45);
      if (t >= 3.1 && this.charge > 0) {
        this.vy = 5.0 + 2.6 * this.charge;
        this.charge = 0;
        this.popT = 0;
        this.air = true;
        this.airT = 0;
        this.pushPhase = 0;
      }
    }
    if (this.pushPhase > 0) {
      this.pushPhase += dt / 0.62;
      if (this.pushPhase >= 1 || this.air) this.pushPhase = 0;
    }
    this.turn += ((this.pushPhase > 0 ? 1 : 0) - this.turn) * (1 - Math.exp(-dt * 7));
    if (this.air) {
      this.airT += dt;
      if (!this.flipped && this.airT >= 0.08) { this.trick = { t: 0 }; this.flipped = true; }
      this.vy -= G * dt;
      this.h += this.vy * dt;
      if (this.h <= 0 && this.vy < 0) {
        this.h = 0; this.vy = 0; this.air = false; this.landT = 1; this.trick = null;
      }
    }
    if (this.trick) {
      this.trick.t += dt;
      if (this.trick.t >= KICK_DUR) this.trick = null;
    }
    this.landT = Math.max(0, this.landT - dt * 4);
    this.popT = Math.min(1, this.popT + dt / 0.32);
    this.pitch = this.popT < 1 ? 0.45 * Math.sin(Math.PI * this.popT) : 0;
    // a gentle carve while rolling between the pushes and the ollie
    const carve = t > 1.9 && t < 2.65 ? 0.14 * Math.sin(((t - 1.9) / 0.75) * TAU) : 0;
    this.lean += (carve - this.lean) * (1 - Math.exp(-dt * 8));
  }
  // what game.js placeSkater passes to pose()
  poseArgs() {
    let roll = 0, lift = 0;
    if (this.trick) {
      const p = Math.min(1, this.trick.t / KICK_DUR);
      roll = TAU * (1 - Math.pow(1 - p, 2.2));
      lift = Math.sin(Math.PI * p);
    }
    const airAmt = this.air ? 1 : 0;
    return {
      crouch: Math.min(1, Math.max(0.12, this.charge * 0.9, airAmt * 0.42, this.landT * 0.55)),
      turn: this.turn, pushPhase: this.pushPhase, pitch: this.pitch, roll, yaw: 0, lift,
      tuck: airAmt, arms: Math.min(1, airAmt ? 0.75 : 0.22 + Math.abs(this.lean) * 1.6),
      air: airAmt, land: this.landT, time: this.time, lamp: 0,
    };
  }
}

// ---------------------------------------------------------------- page
const grid = document.getElementById('grid');
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.setScissorTest(true);
renderer.setClearColor(0x000000, 0);

// one scene; each card's skater is put on the stage just before its card is drawn
const scene = new THREE.Scene();
const HAZE = new THREE.Color('#dde9f1');
scene.fog = new THREE.Fog(HAZE.clone(), 14, 70);
const hemi = new THREE.HemisphereLight('#d2e5ff', '#7b6a50', 1.15);
const sunDir = new THREE.Vector3(-0.42, 1, 0.5).normalize();
const sun = new THREE.DirectionalLight('#fff0d6', 2.9);
sun.position.copy(sunDir).multiplyScalar(20);
sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024);
Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5, near: 5, far: 40 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(hemi, sun, sun.target);

// sky dome: haze at the horizon, blue overhead (as the game's sky)
{
  const g = new THREE.SphereGeometry(120, 24, 12);
  const top = new THREE.Color('#8ec2ea'), col = [];
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const c = HAZE.clone().lerp(top, Math.pow(Math.max(0, p.getY(i) / 120), 0.6));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })));
}

// ground: meadow grass with the road running along the ride (game colours)
function roadTexture() {
  const cv = document.createElement('canvas');
  cv.width = 256; cv.height = 256;
  const x = cv.getContext('2d');
  x.fillStyle = '#d9d3c8'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 900; i++) {
    x.fillStyle = Math.random() < 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.05)';
    x.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }
  x.fillStyle = 'rgba(80,70,60,0.18)';
  x.fillRect(0, 0, 256, 3); // expansion joint every tile
  x.fillStyle = '#bab3a7';
  x.fillRect(0, 0, 10, 256); x.fillRect(246, 0, 10, 256); // curbs
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
const roadTex = roadTexture();
roadTex.repeat.set(1, 40);
const ROAD_W = 5.2, ROAD_LEN = 120;
const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, ROAD_LEN), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 }));
road.rotation.x = -Math.PI / 2;
road.position.y = 0.0;
road.receiveShadow = true;
const grassC = ['#79b94b', '#62a541', '#9acb5c'].map((h) => new THREE.Color(h));
const grassGeo = new THREE.PlaneGeometry(240, 240, 60, 60);
{
  const p = grassGeo.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const n = Math.sin(p.getX(i) * 0.9) * Math.cos(p.getY(i) * 0.7) * 0.5 + 0.5;
    const c = grassC[0].clone().lerp(n > 0.5 ? grassC[2] : grassC[1], Math.abs(n - 0.5) * 1.4);
    col.push(c.r, c.g, c.b);
  }
  grassGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
}
const grass = new THREE.Mesh(grassGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
grass.rotation.x = -Math.PI / 2;
grass.position.y = -0.03;
grass.receiveShadow = true;
scene.add(road, grass);

const stage = new THREE.Group(); // turned by dragging
scene.add(stage);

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
const fog = scene.fog;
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

// The game's far camera (cameraRig.js: D = R * 3.3, elevation about 1.0 rad, fov 36, planet radius
// 18) sits about 32 m behind the skater and 32 m above. The card uses that same spot, and a fov
// that makes the skater as many pixels tall as in the game in a window this size.
const FAR_OFF = new THREE.Vector3(0, 59.4 * Math.sin(1.0) - 18, 59.4 * Math.cos(1.0));
const GAME_FOV = 36;
// close: a three-quarter view from the front, where the face is
const CLOSE_DIR = new THREE.Vector3(0.62, 0.24, -0.75).normalize();
const _look = new THREE.Vector3();

// Far view: the game's sun. Close up: the same sun turned to come from the camera's side, so the
// face and the front of the outfit are lit (in the game the camera mostly sees the lit back).
const SUN_CLOSE = new THREE.Vector3(-0.15, 1, -0.75).normalize();
function placeCamera(card, w, h) {
  const cam = card.camera;
  cam.aspect = w / h;
  if (far) {
    const f = 2 * Math.atan((h * Math.tan((GAME_FOV * Math.PI) / 360)) / window.innerHeight) * (180 / Math.PI);
    cam.fov = f;
    _look.set(0, 0.8 + ride.h, 0);
    cam.position.copy(_look).add(FAR_OFF);
    sun.position.copy(sunDir).multiplyScalar(20);
  } else {
    cam.fov = 30;
    _look.set(0, 0.95 + ride.h * 0.8, 0);
    cam.position.copy(_look).addScaledVector(CLOSE_DIR, 4.5);
    sun.position.copy(SUN_CLOSE).multiplyScalar(20);
  }
  cam.near = far ? 20 : 0.05;
  cam.far = far ? 120 : 400;
  cam.updateProjectionMatrix();
  cam.lookAt(_look);
}

// what game.js placeSkater does to the root and spinner (no spin, flip or bail here)
const _qz = new THREE.Quaternion();
const AZ = new THREE.Vector3(0, 0, 1);
function placeSkater(sk) {
  sk.root.position.set(0, ride.h, 0);
  sk.spinner.quaternion.copy(_qz.setFromAxisAngle(AZ, -ride.lean));
  sk.spinner.position.set(0, 0, 0);
  sk.pose(ride.poseArgs());
}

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
