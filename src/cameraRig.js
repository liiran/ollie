// Two camera set-ups and a blend between them:
//   orbit: far away and above, the whole little planet in view, rolling under the skater;
//   chase: low behind the skater (inside the pipe it rides the pipe's axis and rolls along).
// The blend is driven by where you are on the road (close up for the pipe, then a pull back
// out to the planet after the big jump). Scroll to choose your own zoom elsewhere.
import * as THREE from 'three';
import { R, TUBE_R, L, TAU, frameAt, makeFrame, surfacePoint, groundAt, makeGround, tube, tubeDepth, wrapS, bigKicker } from './track.js';
import { clamp, smoothstep, lerp } from './rng.js';

const CHASE_BACK = 5.6; // the close camera sits this far back along the road
const SWAY = TAU / L; // the far camera's slow sway: one cycle a loop
// How far the far view may turn (sway + drag, radians) before it can see a scenery swap,
// measured with tools/swapcheck.mjs at every drag: to the right 0.35, to the left 0.75, but only
// 0.3 once the view is dragged down past -0.1. Looking from higher up (dragEl > 0) allows more.
const AZ_RIGHT = 0.35;
const AZ_LEFT = 0.75;
const AZ_LEFT_LOW = 0.3;

export function autoOrbit(s) {
  const toIn = wrapS(tube.s0 - s);
  if (toIn < 26) return smoothstep(3, 26, toIn);
  const sinceIn = wrapS(s - tube.s0);
  const lip = bigKicker.s0 + bigKicker.len;
  const closeLen = lip - tube.s0 + 2;
  if (sinceIn < closeLen) return 0;
  const since = sinceIn - closeLen;
  if (since < 32) return smoothstep(0, 32, since);
  return 1;
}

export class CameraRig {
  constructor(camera, dom) {
    this.camera = camera;
    this.zoom = 1;
    this.dragAz = 0;
    this.dragEl = 0;
    this.sway = 0; // the far view's slow sway right now (az, radians)
    this.e = 1;
    this.f = makeFrame();
    this.f2 = makeFrame();
    this.g = makeGround();
    this.air = 0;
    this.gh = 0;
    this.oPos = new THREE.Vector3();
    this.oLook = new THREE.Vector3();
    this.cPos = new THREE.Vector3();
    this.cLook = new THREE.Vector3();
    this.cUp = new THREE.Vector3();
    this.tPos = new THREE.Vector3();
    this.tLook = new THREE.Vector3();
    this.tUp = new THREE.Vector3();
    this.n = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.upv = new THREE.Vector3();

    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.zoom = clamp(this.zoom + e.deltaY * 0.0011, 0, 1);
    }, { passive: false });
    let drag = null;
    dom.addEventListener('pointerdown', (e) => {
      drag = { x: e.clientX, y: e.clientY };
      dom.setPointerCapture(e.pointerId);
    });
    dom.addEventListener('pointermove', (e) => {
      if (!drag) return;
      this.dragEl = clamp(this.dragEl + (e.clientY - drag.y) * 0.003, -0.3, 0.4);
      // the drag itself stops where the view stops turning (see azRange), so dragging back
      // moves the view straight away
      const [lo, hi] = this.azRange(this.dragEl);
      this.dragAz = clamp(this.dragAz - (e.clientX - drag.x) * 0.004, Math.max(-0.6, lo - this.sway), Math.min(0.6, hi - this.sway));
      drag.x = e.clientX;
      drag.y = e.clientY;
    });
    dom.addEventListener('pointerup', () => { drag = null; });
    dom.addEventListener('dblclick', () => { this.dragAz = 0; this.dragEl = 0; });
  }

  // How far the far view may turn (sway + drag) at a given dragEl, as [left, right]: turned further
  // (most of all to the right, and looking up from low down) the far view sees round to the stretch
  // of road just ahead before its scenery has changed over to the coming lap, and you would see it swap.
  azRange(dragEl) {
    const lift = Math.max(0, dragEl);
    const low = Math.min(0, dragEl + 0.1); // below 0 when the view is dragged down past -0.1
    return [
      -lerp(AZ_LEFT_LOW, AZ_LEFT, smoothstep(-0.1, 0, dragEl)) - lift,
      AZ_RIGHT + 2 * lift + 0.5 * low,
    ];
  }

  // A restart: no leftover air or ground height from where you were.
  reset(s) {
    this.air = 0;
    this.gh = groundAt(s - CHASE_BACK, this.g).h;
  }

  update(dt, game, planetQ) {
    const s = game.s;
    // orbit, in world space. The slow sway repeats once a loop, so it has no jump where s wraps.
    // Sway plus drag may turn the view only so far (azRange).
    // The drag is held to that range too, also as the sway moves, so it never winds on past where
    // the view stops and dragging back always moves the view at once.
    this.sway = 0.2 * Math.sin(s * SWAY);
    const [azLo, azHi] = this.azRange(this.dragEl);
    this.dragAz = clamp(this.dragAz, Math.max(-0.6, azLo - this.sway), Math.min(0.6, azHi - this.sway));
    const az = clamp(this.sway + this.dragAz, azLo, azHi);
    const el = 1.0 + 0.06 * Math.sin(s * SWAY + 1.0) + this.dragEl;
    const D = R * 3.3;
    this.oPos.set(D * Math.cos(el) * Math.sin(az), D * Math.sin(el), D * Math.cos(el) * Math.cos(az));
    this.oLook.set(0, R * 0.3, 0);

    // chase outside the pipe, in planet space
    const f = this.f;
    frameAt(s - CHASE_BACK, f);
    // ground under the camera, smoothed: a kicker ends in a drop, which would jerk the view down
    const gh = groundAt(s - CHASE_BACK, this.g).h;
    this.gh += (gh - this.gh) * (1 - Math.exp(-dt * 6));
    this.air += (game.airHeight - this.air) * (1 - Math.exp(-dt * 3));
    const uEff = game.inTube ? TUBE_R * Math.sin(game.theta) : game.u;
    surfacePoint(f, uEff * 0.45, this.gh * 0.5 + 2.3 + this.air * 0.5, this.cPos);
    const ft = frameAt(s, this.f2);
    this.cLook.copy(game.pos).addScaledVector(game.up, 0.8).addScaledVector(ft.T, 2.4);
    this.cUp.copy(this.cPos).normalize();

    // chase inside the pipe: ride the pipe axis a little below centre, roll with the skater
    const tb = 4.6;
    const tau = tubeDepth(s - tb, 3);
    if (tau > 0) {
      frameAt(s - tb, f);
      const ctr = this.tPos.copy(f.P).multiplyScalar(R + 0.03 + TUBE_R);
      const th = game.theta * 0.5;
      this.n.copy(f.P).multiplyScalar(-Math.cos(th)).addScaledVector(f.Rt, Math.sin(th));
      ctr.addScaledVector(this.n, TUBE_R * 0.25);
      this.tLook.copy(game.pos).addScaledVector(game.up, 0.7).addScaledVector(ft.T, 3.2);
      const thu = game.theta * 0.7;
      this.tUp.copy(f.P).multiplyScalar(Math.cos(thu)).addScaledVector(f.Rt, -Math.sin(thu));
      this.cPos.lerp(this.tPos, tau);
      this.cLook.lerp(this.tLook, tau);
      this.cUp.lerp(this.tUp, tau).normalize();
    }
    this.cPos.applyQuaternion(planetQ);
    this.cLook.applyQuaternion(planetQ);
    this.cUp.applyQuaternion(planetQ);

    let e = Math.min(autoOrbit(s), this.zoom);
    e = e * e * (3 - 2 * e);
    this.e = e;
    const cam = this.camera;
    cam.position.copy(this.cPos).lerp(this.oPos, e);
    this.look.copy(this.cLook).lerp(this.oLook, e);
    this.upv.copy(this.cUp).lerp(new THREE.Vector3(0, 1, 0), e).normalize();
    cam.up.copy(this.upv);
    cam.lookAt(this.look);
    const fov = lerp(64, 36, e);
    if (Math.abs(cam.fov - fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }
}
