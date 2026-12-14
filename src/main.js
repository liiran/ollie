import * as THREE from 'three';
import { Planet } from './planet.js';
import { Skater } from './skater.js';
import { Game, START_S } from './game.js';
import { CameraRig } from './cameraRig.js';
import { makeSky } from './sky.js';
import { Hud } from './hud.js';
import { Fx } from './fx.js';
import { R, TUBE_R, L, tube, frameAt, makeFrame, surfacePoint, tubeDepth, lapOf, LAP_NAMES } from './track.js';
import { lerp } from './rng.js';
import * as Track from './track.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(36, window.innerWidth / window.innerHeight, 0.08, 1500);

const HAZE = new THREE.Color('#dde9f1');
const DARK = new THREE.Color('#0b0d11');
scene.fog = new THREE.Fog(HAZE.clone(), 55, 150);
scene.background = HAZE.clone();

const sunDir = new THREE.Vector3(-0.42, 1, 0.5).normalize();
const hemi = new THREE.HemisphereLight('#d2e5ff', '#7b6a50', 1.15);
scene.add(hemi);
const sun = new THREE.DirectionalLight('#fff0d6', 2.9);
sun.position.copy(sunDir).multiplyScalar(80);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
const sc = sun.shadow.camera;
sc.left = -R * 1.35; sc.right = R * 1.35; sc.top = R * 1.35; sc.bottom = -R * 1.35;
sc.near = 30; sc.far = 140;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.035;
scene.add(sun, sun.target);

const sky = makeSky(sunDir);
scene.add(sky.group, sky.birds);

const planet = new Planet();
scene.add(planet.group);
const skater = new Skater();
planet.group.add(skater.root);
const fx = new Fx(planet.group);
const hud = new Hud();
const game = new Game(hud, fx);
const rig = new CameraRig(camera, canvas);
if (params.has('zoom')) rig.zoom = Number(params.get('zoom'));

// soft light that rides with the camera in the pipe, so the skater isn't just a silhouette
const fill = new THREE.PointLight('#ffd7a8', 0, 9, 1.4);
scene.add(fill);
const skyQ = new THREE.Quaternion();
const camFwd = new THREE.Vector3();
const camRight = new THREE.Vector3();

const tubeLights = [0, 1, 2].map(() => {
  const l = new THREE.PointLight('#ffbb6e', 0, 15, 1.6);
  planet.group.add(l);
  return l;
});

// ---- the planet turns so the skater is always on top, heading away from the camera
const F = makeFrame();
const heading = new THREE.Vector3();
const right = new THREE.Vector3();
const m4 = new THREE.Matrix4();
let snap = true;
function orientPlanet(dt) {
  frameAt(game.s, F);
  if (snap) {
    heading.copy(F.T);
    snap = false;
  } else {
    heading.lerp(F.T, 1 - Math.exp(-dt / 0.4));
  }
  heading.addScaledVector(F.P, -heading.dot(F.P)).normalize();
  right.crossVectors(heading, F.P);
  m4.set(
    right.x, right.y, right.z, 0,
    F.P.x, F.P.y, F.P.z, 0,
    -heading.x, -heading.y, -heading.z, 0,
    0, 0, 0, 1,
  );
  planet.group.quaternion.setFromRotationMatrix(m4);
  planet.group.updateMatrixWorld(true);
}

let forceVis = true;
// A restart (R, T, goto): a fresh run, and the screen shows it at once.
function resetTo(s) {
  game.reset(s);
  hud.reset();
  fx.clear();
  rig.reset(game.s);
  snap = true;
  forceVis = true;
}
if (params.has('s')) resetTo(Number(params.get('s')) * L);

// ---- input
const keys = {};
let events = [];
const HOLD = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right', Space: 'space', KeyQ: 'spinL', KeyE: 'spinR',
};
const TRICK = {
  KeyW: 'kick', ArrowUp: 'kick', KeyS: 'heel', ArrowDown: 'heel', KeyA: 'shove', ArrowLeft: 'shove',
  KeyD: 'tre', ArrowRight: 'tre', KeyF: 'flip',
};
window.addEventListener('keydown', (e) => {
  if (HOLD[e.code] || TRICK[e.code]) e.preventDefault();
  if (e.repeat) return;
  if (HOLD[e.code]) keys[HOLD[e.code]] = true;
  if (TRICK[e.code]) events.push(TRICK[e.code]);
  if (e.code === 'KeyR') resetTo(START_S);
  if (e.code === 'KeyT') resetTo(tube.s0 - 34);
  if (e.code === 'KeyH') hud.toggleHelp();
  if (e.code === 'KeyC') rig.zoom = rig.zoom > 0.5 ? 0 : 1;
});
window.addEventListener('keyup', (e) => {
  if (HOLD[e.code]) keys[HOLD[e.code]] = false;
  if (e.code === 'Space') events.push('spaceUp');
});
window.addEventListener('blur', () => {
  for (const k of Object.keys(keys)) keys[k] = false;
});
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---- per-frame visuals
const beams = document.getElementById('beams');
const lampF = makeFrame();
const tmp = new THREE.Vector3();
function updateVisuals(dt, t) {
  orientPlanet(dt);
  const dark = tubeDepth(game.s - 3, 10);
  const lampLevel = 45 * Math.max(dark, tubeDepth(game.s, 5) * 0.5);
  game.placeSkater(skater, dt, lampLevel);
  if (game.grounded && game.bailT <= 0) skater.spinWheels(game.v * dt);
  rig.update(dt, game, planet.group.quaternion);
  camera.updateMatrixWorld();
  planet.updateVisibility(game.s, camera, forceVis);
  forceVis = false;

  const e = rig.e;
  scene.fog.color.copy(HAZE).lerp(DARK, dark);
  scene.fog.near = lerp(lerp(22, 56, e), 5, dark);
  scene.fog.far = lerp(lerp(95, 170, e), 36, dark);
  hemi.intensity = 1.15 * (1 - 0.9 * dark);
  sun.intensity = 2.9 * (1 - dark);
  renderer.toneMappingExposure = 1.05 + 0.15 * dark;
  beams.style.opacity = String(0.85 * e * (1 - dark));
  fill.position.copy(camera.position);
  fill.intensity = 5 * dark;

  // The planet floats in the sky, so in the far view tip the sky towards the camera:
  // blue sky and clouds behind the planet instead of the pale haze below the horizon.
  camera.getWorldDirection(camFwd);
  camRight.crossVectors(camFwd, camera.up).normalize();
  const pitch = Math.asin(Math.max(-1, Math.min(1, camFwd.y)));
  skyQ.setFromAxisAngle(camRight, (pitch - 0.16) * e);
  sky.group.quaternion.copy(skyQ);

  // the three pipe lamps nearest ahead get real lights
  let i0 = planet.lampS.findIndex((ls) => ls > game.s - 5);
  if (i0 < 0) i0 = planet.lampS.length;
  tubeLights.forEach((l, k) => {
    const ls = planet.lampS[i0 + k];
    if (ls === undefined || dark <= 0) {
      l.intensity = 0;
      return;
    }
    frameAt(ls, lampF);
    surfacePoint(lampF, 0, 0.03 + 2 * TUBE_R - 0.45, tmp);
    l.position.copy(tmp);
    l.intensity = 34 * dark;
  });

  fx.update(dt);
  sky.update(camera, t);
  hud.setLap(LAP_NAMES[lapOf(game.s)]);
  const inAir = game.air ? game.air.tricks.reduce((a, x) => a + x.pts, 0) : 0;
  hud.update(game.score, inAir, Math.abs(game.v), game.best);
}

// ---- loop: fixed physics steps, one render per frame
const STEP = 1 / 120;
const frozen = params.has('freeze');
let acc = 0;
let last = performance.now();
let time = 0;
function stepGame(dt) {
  acc += dt;
  let first = true;
  while (acc >= STEP) {
    game.step(STEP, { ...keys, events: first ? events : [] });
    if (first) events = [];
    first = false;
    acc -= STEP;
  }
}
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  if (!frozen) stepGame(dt);
  updateVisuals(frozen ? 0.016 : dt, time);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Handle for poking at the game from the browser console (and for screenshots).
window.__ollie = {
  game, rig, planet, renderer, scene, camera, L, tube, track: Track,
  goto(frac) { resetTo(frac * L); },
  gotoS(s) { resetTo(s); },
  // run the physics for `seconds` with some keys held, then render once
  sim(seconds, held = {}, evs = []) {
    let first = true;
    for (let t = 0; t < seconds; t += STEP) {
      game.step(STEP, { ...held, events: first ? evs : [] });
      first = false;
      updateVisuals(STEP, time += STEP);
    }
    renderer.render(scene, camera);
  },
  info() {
    return { s: game.s, v: game.v, u: game.u, h: game.h, grounded: game.grounded, inTube: game.inTube, theta: game.theta, e: rig.e, score: game.score };
  },
};
