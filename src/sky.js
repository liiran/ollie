// Sky dome with a gradient and sun glow, a ring of puffy clouds, and a few birds.
// The dome and clouds follow the camera, so they always look infinitely far away.
import * as THREE from 'three';
import { mulberry32 } from './rng.js';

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

  // birds flap around the planet (not attached to the sky)
  const birds = new THREE.Group();
  const birdMat = new THREE.MeshStandardMaterial({ color: '#2b2f36', roughness: 0.9, side: THREE.DoubleSide });
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.18, 0, 0, 0.18, 0.65, 0.0, 0.05], 3));
  wing.computeVertexNormals();
  const flock = [];
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Group();
    const l = new THREE.Mesh(wing, birdMat);
    const r = new THREE.Mesh(wing, birdMat);
    r.scale.x = -1;
    b.add(l, r);
    birds.add(b);
    flock.push({ b, l, r, a: rnd() * Math.PI * 2, rad: 30 + rnd() * 10, y: 24 + rnd() * 8, sp: 0.12 + rnd() * 0.05, ph: rnd() * 6 });
  }

  return {
    group,
    birds,
    uniforms,
    update(camera, t) {
      group.position.copy(camera.position);
      for (const f of flock) {
        f.a += f.sp * 0.016;
        f.b.position.set(Math.cos(f.a) * f.rad, f.y + Math.sin(t * 0.5 + f.ph) * 1.5, Math.sin(f.a) * f.rad - 8);
        f.b.rotation.y = -f.a;
        const flap = Math.sin(t * 9 + f.ph) * 0.6;
        f.l.rotation.z = flap;
        f.r.rotation.z = -flap;
      }
    },
  };
}
