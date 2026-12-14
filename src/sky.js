// Sky dome with a gradient and sun glow, a ring of puffy clouds, and two flocks of birds.
// update() also sets the clock that every moving thing in the world runs on (ambient.js).
// The dome and clouds follow the camera, so they always look infinitely far away.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';
import { setTime, birdGeometry, birdMaterial } from './ambient.js';

export function makeSky(sunDir) {
  const group = new THREE.Group();
  group.name = 'sky';
  const uniforms = {
    top: { value: new THREE.Color('#2e6fd1') },
    mid: { value: new THREE.Color('#79b0ee') },
    horizon: { value: new THREE.Color('#dde9f1') },
    bottom: { value: new THREE.Color('#e7eef2') },
    sunDir: { value: sunDir.clone() },
    sunCol: { value: new THREE.Color('#fff2d6') },
    dim: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top, mid, horizon, bottom, sunDir, sunCol;
      uniform float dim;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 c = y > 0.0 ? mix(horizon, mid, smoothstep(0.0, 0.28, y)) : mix(horizon, bottom, smoothstep(0.0, -0.35, y));
        c = mix(c, top, smoothstep(0.28, 0.95, y));
        float sd = max(dot(d, normalize(sunDir)), 0.0);
        c += sunCol * (pow(sd, 600.0) * 4.0 + pow(sd, 30.0) * 0.35 + pow(sd, 5.0) * 0.1);
        c = mix(c, vec3(0.03, 0.035, 0.045), dim);
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 16), mat);
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  group.add(dome);

  const rnd = mulberry32(42);
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, emissive: '#c2cfdd', emissiveIntensity: 0.55, fog: false });
  const clouds = new THREE.Group();
  for (let i = 0; i < 18; i++) {
    const c = new THREE.Group();
    const n = 5 + Math.floor(rnd() * 5);
    for (let k = 0; k < n; k++) {
      const r = 9 + rnd() * 9;
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 2), cloudMat);
      m.position.set((k - n / 2) * 10 + rnd() * 6, rnd() * 6 + (k % 2) * 4, rnd() * 8);
      m.scale.set(1.2, 0.8, 1);
      c.add(m);
    }
    const az = (i / 18) * Math.PI * 2 + rnd() * 0.3;
    const el = 0.04 + rnd() * 0.42;
    const dist = 330 + rnd() * 60;
    c.position.set(Math.sin(az) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(az) * Math.cos(el) * dist);
    c.lookAt(0, c.position.y * 0.6, 0);
    clouds.add(c);
  }
  group.add(clouds);

  // Two loose V flocks of white birds, each flying its own great circle round the planet,
  // 7 to 10 m above the ground. The circles are tilted to the side, so they never pass over
  // the top of the planet, where the skater rides. Positions come from the clock, not from
  // per-frame steps, so they fly at the same speed at any frame rate.
  const birds = new THREE.Group();
  birds.name = 'birds';
  const FLOCKS = [
    { n: 6, rad: 25.5, tilt: 0.5, dir: 1, th0: 0.4, yaw: 0.0 },
    { n: 6, rad: 27.5, tilt: -0.66, dir: -1, th0: 2.6, yaw: 0.9 },
  ];
  const total = FLOCKS.reduce((a, f) => a + f.n, 0);
  const geo = birdGeometry();
  const phase = new Float32Array(total), fold = new Float32Array(total);
  for (let i = 0; i < total; i++) phase[i] = rnd();
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
  geo.setAttribute('aFold', new THREE.InstancedBufferAttribute(fold, 1));
  const flock = new THREE.InstancedMesh(geo, birdMaterial(), total);
  flock.frustumCulled = false;
  flock.castShadow = false;
  birds.add(flock);
  const jit = Array.from({ length: total }, () => [rnd() - 0.5, rnd() - 0.5, rnd() * 6]);
  const SPEED = 5;
  const c = new THREE.Vector3(), fw = new THREE.Vector3(), up = new THREE.Vector3(), sd = new THREE.Vector3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), pos = new THREE.Vector3();
  const m = new THREE.Matrix4(), rot = new THREE.Matrix4();
  function placeBirds(t) {
    let i = 0;
    for (const f of FLOCKS) {
      // the circle: a = its highest point (off to one side), b = forward/back along the road
      const yaw = f.yaw + 0.35 * Math.sin(t * 0.013 + f.th0);
      a.set(-Math.sin(f.tilt), Math.cos(f.tilt), 0);
      b.set(0, 0, 1);
      rot.makeRotationY(yaw);
      a.applyMatrix4(rot);
      b.applyMatrix4(rot);
      const th = f.th0 + (f.dir * SPEED * t) / f.rad;
      const bob = 0.3 * Math.sin(t * 0.9 + f.th0);
      c.copy(a).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th)).multiplyScalar(f.rad + bob);
      fw.copy(a).multiplyScalar(-Math.sin(th)).addScaledVector(b, Math.cos(th)).multiplyScalar(f.dir);
      up.copy(c).normalize();
      sd.crossVectors(up, fw);
      for (let j = 0; j < f.n; j++, i++) {
        const rank = Math.ceil(j / 2), side = j % 2 ? 1 : -1;
        const [jx, jz, jp] = jit[i];
        pos.copy(c)
          .addScaledVector(fw, -0.95 * rank + 0.25 * jz + 0.15 * Math.sin(t * 0.6 + jp))
          .addScaledVector(sd, side * 0.8 * rank + 0.3 * jx)
          .addScaledVector(up, 0.12 * Math.sin(t * 1.1 + jp));
        m.makeBasis(sd, up, fw);
        m.setPosition(pos);
        flock.setMatrixAt(i, m);
      }
    }
    flock.instanceMatrix.needsUpdate = true;
  }
  placeBirds(0);

  return {
    group,
    birds,
    uniforms,
    update(camera, t) {
      group.position.copy(camera.position);
      setTime(t);
      placeBirds(t);
    },
  };
}
