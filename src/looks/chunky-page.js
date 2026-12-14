// chunky.html: the game's skater (Chunky in your outfit) large, riding the same loop as the picker
// cards, with held poses, a bail, the game's far view and the pipe's headlamp. One renderer draws
// the big view and the four small fixed views (front, side, back, shoes) through scissor viewports;
// they all show the same skater in the same pose.
import * as THREE from 'three';
import { LookSkater } from './rig.js';
import { withHat } from './models/yours.js';
import { SPEED, Ride, renderer, scene, hemi, sun, sky, roadTex, ROAD_LEN, stage, FOG, CLOSE_DIR, placeCamera, placeSkater } from './stage.js';

// the hat can be switched (Hat: the earflap hat, as in the game, or a skullcap, a beanie or a
// backwards cap); a switch builds the skater again with that hat
let sk = new LookSkater(withHat('earflap'));
stage.add(sk.root);
const HAT_TEXT = {
  earflap: 'a black knit earflap hat with light grey lines knitted round it: snug over the head, its edge just above the brows, two rounded flaps over the ears with a black rib binding, braided black and grey cords with tassels hanging from the flaps (they swing), and a short one flopping over on top. This is the hat in the game.',
  skullcap: 'a snug black knit skullcap that hugs the head: its soft edge sits just above the brows and over the tops of the ears; no pom or cuff, light grey lines knitted round it.',
  beanie: 'a full black knit beanie sitting deep on the head: a ribbed cuff folded up just above the brows, covering the ears and down to the nape; above it the light grey line knit rises into a rounded crown with a little slouch to the back.',
  cap: 'a black six-panel cap worn backwards: the brim points back over the nape, angled a little down, with a rounded edge; at the forehead an arched opening over a snapback strap; light grey lines on the crown panels, a button on top.',
};
let hat = 'earflap';
function setHat(h) {
  if (!HAT_TEXT[h]) return;
  hat = h;
  stage.remove(sk.root);
  sk.root.traverse((o) => { if (o.geometry) o.geometry.dispose(); });
  for (const m of Object.values(sk.materials || {})) if (m && m.dispose) m.dispose();
  sk = new LookSkater(withHat(h));
  stage.add(sk.root);
  for (const b of document.querySelectorAll('#hats button')) b.classList.toggle('on', b.dataset.hat === h);
  const line = document.getElementById('hatline');
  if (line) line.innerHTML = `<b>Hat:</b> ${HAT_TEXT[h]}`;
}
for (const b of document.querySelectorAll('#hats button')) b.addEventListener('click', () => setHat(b.dataset.hat));

// ---------------------------------------------------------------- poses
// loop: the ride as on skaters.html. push, crouch, air: the ride held at that moment.
// bail: rolling, then the game's 1.4 s bail (roll over, sink, the board shoots off), then again.
const HOLD = { push: 0.45, crouch: 2.95, air: 3.35, bail: 2.0 };
const BAIL_LEN = 1.4, BAIL_GAP = 0.6;
const ride = new Ride();
let pose = 'loop', bailClock = 0, paused = false, view = 'close', yaw = 0;
function setPose(p) {
  pose = p;
  bailClock = 0;
  ride.reset();
  if (p !== 'loop') for (let t = 0; t < HOLD[p]; t += STEP) ride.step(STEP);
  for (const b of document.querySelectorAll('#poses button')) b.classList.toggle('on', b.dataset.pose === p);
}

// ---------------------------------------------------------------- views
// pipe: the light inside the pipe is low, so the headlamp comes on (the game's level is 45)
// hands, beanie, shoes: the big view goes close on that piece (drag to turn)
const LIGHT = { hemi: hemi.intensity, sun: sun.intensity };
const PIPE_DARK = new THREE.Color('#1a1f2a');
function setView(v) {
  view = v;
  const pipe = v === 'pipe';
  hemi.intensity = pipe ? 0.16 : LIGHT.hemi;
  sun.intensity = pipe ? 0.1 : LIGHT.sun;
  sky.visible = !pipe;
  scene.background = pipe ? PIPE_DARK : null; // inside the views only; the page stays light
  scene.fog = v === 'far' ? null : FOG;
  FOG.color.set(pipe ? PIPE_DARK : '#dde9f1');
  for (const b of document.querySelectorAll('#views button')) b.classList.toggle('on', b.dataset.view === v);
}
const lamp = () => (view === 'pipe' ? 45 : 0);

for (const b of document.querySelectorAll('#poses button')) b.addEventListener('click', () => setPose(b.dataset.pose));
for (const b of document.querySelectorAll('#views button')) b.addEventListener('click', () => setView(b.dataset.view));
document.getElementById('pause').addEventListener('click', (e) => {
  paused = !paused;
  e.currentTarget.textContent = paused ? 'Play' : 'Pause';
});

// drag the big view to turn the skater; double-click to face it front-on again
const big = document.getElementById('big');
let drag = null;
big.addEventListener('pointerdown', (e) => { drag = e.clientX; big.setPointerCapture(e.pointerId); big.classList.add('dragging'); });
big.addEventListener('pointermove', (e) => { if (drag === null) return; yaw += (e.clientX - drag) * 0.012; drag = e.clientX; });
const up = () => { drag = null; big.classList.remove('dragging'); };
big.addEventListener('pointerup', up);
big.addEventListener('pointercancel', up);
big.addEventListener('dblclick', () => { yaw = 0; });

// the small fixed views. The body faces +X and the head looks down -Z (the way it rides).
const SMALL = {
  front: { dir: new THREE.Vector3(1, 0.16, -0.12).normalize(), dist: 4.2 },
  side: { dir: new THREE.Vector3(0.12, 0.14, -1).normalize(), dist: 4.2 },
  back: { dir: new THREE.Vector3(-1, 0.18, 0.1).normalize(), dist: 4.2 },
  shoes: { dir: new THREE.Vector3(0.9, 0.5, -0.3).normalize(), dist: 1.9, lookY: 0.12, ground: true },
};
const views = [{ el: big, cam: new THREE.PerspectiveCamera(30, 1, 0.05, 400), big: true }];
for (const el of document.querySelectorAll('.small .view')) views.push({ el, cam: new THREE.PerspectiveCamera(30, 1, 0.05, 400), spec: SMALL[el.dataset.cam] });

// Hands view: the camera sits close to the left hand; drag to turn the skater and see the right
const HAND_DIR = new THREE.Vector3(0.75, 0.25, -0.62).normalize();
const _wr = new THREE.Vector3();
function handAt() {
  stage.updateMatrixWorld(true); // the stage was just turned
  return sk.foreArmL.localToWorld(_wr.set(0, -YOURS_HAND_DROP, 0));
}
const YOURS_HAND_DROP = 0.175; // from the middle of the forearm to the middle of the hand
// Beanie and Shoes views: the camera close on the head or on the left shoe
const CLOSE = {
  head: { dir: new THREE.Vector3(0.8, 0.22, -0.56).normalize(), dist: 1.15, at: () => sk.head.localToWorld(_wr.set(0, 0.03, 0)) },
  shoes: { dir: new THREE.Vector3(0.82, 0.38, -0.43).normalize(), dist: 1.05, at: () => sk.footL.localToWorld(_wr.set(0.03, 0.04, 0)) },
};

// ---------------------------------------------------------------- draw
const bailT = () => (pose === 'bail' ? Math.min(bailClock, BAIL_LEN) : -1);
// while bailing the skater lies on the road, so the cameras look lower
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const bailDown = () => (pose === 'bail' ? sm(0, 0.3, bailClock) * (1 - sm(1.0, 1.4, bailClock)) : 0);
function render() {
  const W = window.innerWidth, H = window.innerHeight;
  renderer.setScissorTest(false);
  renderer.setClearColor(0x000000, 0); // the pipe's dark background sets the clear colour; the page stays clear
  renderer.clear();
  renderer.setScissorTest(true);
  // the bail lies the body on the road; the page leaves out the game's sink so the pose can be seen
  placeSkater(sk, ride, { bailT: bailT(), lamp: lamp(), sink: 0 });
  const air = pose === 'bail' ? 0 : ride.h;
  const down = bailDown() * 0.6;
  for (const v of views) {
    const r = v.el.getBoundingClientRect();
    if (r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    const w = r.width, h = r.height, x = r.left, y = H - r.bottom;
    renderer.setViewport(x, y, w, h);
    renderer.setScissor(x, y, w, h);
    if (v.big && view === 'hands') {
      stage.rotation.y = yaw;
      scene.fog = FOG;
      const wr = handAt();
      placeCamera(v.cam, w, h, { dir: HAND_DIR, dist: 1.5, lookX: wr.x, lookY: wr.y, lookZ: wr.z, fov: 30 });
    } else if (v.big && CLOSE[view]) {
      stage.rotation.y = yaw;
      scene.fog = FOG;
      stage.updateMatrixWorld(true); // the stage was just turned
      const c = CLOSE[view], at = c.at();
      placeCamera(v.cam, w, h, { dir: c.dir, dist: c.dist, lookX: at.x, lookY: at.y, lookZ: at.z, fov: 30 });
    } else if (v.big) {
      stage.rotation.y = yaw;
      scene.fog = view === 'far' ? null : FOG;
      placeCamera(v.cam, w, h, { far: view === 'far', rideH: air, dist: 4.4, lookY: 0.88 + air * 0.8 - down, lookX: down * 1.2 });
    } else {
      stage.rotation.y = 0;
      scene.fog = FOG;
      const s = v.spec;
      placeCamera(v.cam, w, h, { rideH: air, dir: s.dir, dist: s.dist, lookY: s.ground ? s.lookY + sk.root.position.y : 0.92 + air * 0.8 - down, lookX: s.ground ? 0 : down * 1.2 });
    }
    renderer.render(scene, v.cam);
  }
  scene.fog = view === 'far' ? null : FOG;
}

const STEP = 1 / 120;
let acc = 0, last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!paused) {
    acc += dt;
    while (acc >= STEP) {
      if (pose === 'loop') ride.step(STEP);
      if (pose === 'bail') { bailClock += STEP; if (bailClock > BAIL_LEN + BAIL_GAP) bailClock = 0; }
      if (!ride.air) sk.spinWheels(SPEED * STEP);
      acc -= STEP;
    }
    const rolling = pose !== 'bail' || bailClock < 0.3;
    if (rolling) roadTex.offset.y = (roadTex.offset.y - (SPEED * dt) / (ROAD_LEN / 40)) % 1;
  }
  render();
  requestAnimationFrame(frame);
}
window.addEventListener('resize', () => renderer.setSize(window.innerWidth, window.innerHeight, false));
setPose('loop');
setView('close');
requestAnimationFrame(frame);

// for screenshots: __chunky.set({ pose: 'bail', bail: 0.5, view: 'pipe', time: 2.9 })
window.__chunky = {
  set({ pose: p, view: v, time, bail, yaw: a, hat: h } = {}) {
    paused = true;
    if (h && h !== hat) setHat(h);
    if (v) setView(v);
    if (p) setPose(p);
    if (p === 'loop' && time !== undefined) { ride.reset(); for (let t = 0; t < time; t += STEP) ride.step(STEP); }
    if (bail !== undefined) bailClock = bail;
    if (a !== undefined) yaw = a;
    render();
  },
  pause(b = true) { paused = b; },
  get sk() { return sk; },
  get hat() { return hat; },
  calls() { let n = 0; sk.root.traverseVisible((o) => { if (o.isMesh) n++; }); return n; },
};
