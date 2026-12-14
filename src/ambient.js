// Things in the world that move: wind in the plants, fountain water, ripples, sails, birds.
// Almost everything is animated in the vertex shader from one shared clock (uTime), so it costs
// next to nothing on the CPU and a scenery wedge that swaps in is already at the right frame.
// The clock is set from sky.update(), which main.js calls every frame.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as Props from './props.js';

export const uTime = { value: 0 };
export function setTime(t) { uTime.value = t; }

// Patch a built-in material: extra vertex code after <begin_vertex> (edit `transformed`),
// extra fragment code before <alphatest_fragment> (edit `diffuseColor`).
export function animate(mat, key, { head = '', vertex = '', fragHead = '', fragment = '', uniforms = {} }) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = uTime;
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = `uniform float uTime;\n${head}\n${sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertex}`)}`;
    if (fragHead || fragment) {
      sh.fragmentShader = `uniform float uTime;\n${fragHead}\n${sh.fragmentShader.replace('#include <alphatest_fragment>', `${fragment}\n#include <alphatest_fragment>`)}`;
    }
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// ---- wind: every scenery vertex with a `sway` value (metres) leans and swings with the gusts.
// Phase comes from the position, so a gust rolls across the planet like a wave.
export function windy(mat) {
  return animate(mat, 'ollie-wind', {
    head: 'attribute float sway;',
    vertex: /* glsl */ `
      if (sway > 0.0) {
        vec3 upv = normalize(position);
        vec3 wd = vec3(0.6, 0.0, 0.8);
        vec3 side = wd - upv * dot(wd, upv);
        side /= max(length(side), 1e-3);
        float ph = position.x * 0.35 + position.z * 0.25 + position.y * 0.3;
        float gust = 0.7 + 0.3 * sin(uTime * 0.37 + ph * 0.2);
        float w = gust * (0.45 + 0.55 * sin(uTime * 1.6 + ph)) + 0.12 * sin(uTime * 4.3 + ph * 3.0);
        transformed += side * (w * sway);
      }`,
  });
}

// ---- things that turn about their local z axis (windmill sails, turbine blades)
export function spinner(speed) {
  return animate(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.85 }), 'ollie-spin', {
    head: 'uniform float uSpin;',
    uniforms: { uSpin: { value: speed } },
    vertex: /* glsl */ `
      float sa = uTime * uSpin;
      float cs = cos(sa), sn = sin(sa);
      transformed.xy = vec2(cs * transformed.x - sn * transformed.y, sn * transformed.x + cs * transformed.y);`,
  });
}

// ---- running water: stripes that slide along local y (up for a jet, down for a falling sheet)
function waterFlow(dir) {
  return animate(new THREE.MeshStandardMaterial({
    color: '#d8f2fa', emissive: '#7cc8de', emissiveIntensity: 0.35, roughness: 0.15, flatShading: true,
    transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide,
  }), 'ollie-flow', {
    head: 'varying float vY; uniform float uDir;',
    uniforms: { uDir: { value: dir } },
    vertex: /* glsl */ `
      vY = position.y;
      transformed.xz *= 1.0 + 0.1 * sin(position.y * 9.0 - uTime * 11.0 * uDir);`,
    fragHead: 'varying float vY; uniform float uDir;',
    fragment: /* glsl */ `
      float band = 0.5 + 0.5 * sin(vY * 13.0 - uTime * 9.0 * uDir);
      diffuseColor.rgb *= 0.92 + 0.16 * band;
      diffuseColor.a *= 0.7 + 0.3 * band;`,
  });
}

// Drops that fly from the jet's top to the bowl on fixed arcs, each at (t + i/16) % 1 of its way.
function dropMat(y0, y1, r0, r1) {
  return animate(new THREE.MeshStandardMaterial({ color: '#e8f8fc', emissive: '#9ad6ea', emissiveIntensity: 0.4, roughness: 0.2, flatShading: true }), 'ollie-drop', {
    head: 'attribute vec2 aDrop; uniform vec4 uArc;',
    uniforms: { uArc: { value: new THREE.Vector4(y0, y1, r0, r1) } },
    vertex: /* glsl */ `
      float p = fract(uTime * 0.8 + aDrop.x);
      float rr = mix(uArc.z, uArc.w, p);
      float yy = uArc.x + 0.7 * p - (0.7 + uArc.x - uArc.y) * p * p;
      transformed = transformed * (1.0 - 0.4 * p) + vec3(cos(aDrop.y) * rr, yy, sin(aDrop.y) * rr);`,
  });
}

// Flat rings that grow from r0 to r1 and fade, `period` seconds each, bent down to sit on a
// water surface of radius `rs` (0 for a flat basin).
function rippleMat(r0, r1, period, rs) {
  return animate(new THREE.MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0.5, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  }), 'ollie-ripple', {
    head: 'attribute float aPh; uniform vec4 uRip; varying float vFade;',
    uniforms: { uRip: { value: new THREE.Vector4(r0, r1, period, rs > 0 ? 1 / (2 * rs) : 0) } },
    vertex: /* glsl */ `
      float f = fract(uTime / uRip.z + aPh);
      float rr = mix(uRip.x, uRip.y, f);
      transformed.xz *= rr;
      transformed.y -= dot(transformed.xz, transformed.xz) * uRip.w;
      vFade = (1.0 - f) * smoothstep(0.0, 0.12, f);`,
    fragHead: 'varying float vFade;',
    fragment: 'diffuseColor.a *= vFade;',
  });
}

export function ripples(count, r0, r1, period, rs, phase = 0) {
  const list = [];
  for (let i = 0; i < count; i++) {
    const g = new THREE.RingGeometry(0.93, 1.0, 32, 1);
    g.rotateX(-Math.PI / 2);
    g.deleteAttribute('normal');
    g.deleteAttribute('uv');
    g.setAttribute('aPh', new THREE.Float32BufferAttribute(new Array(g.attributes.position.count).fill(phase + i / count), 1));
    list.push(g);
  }
  const geo = mergeGeometries(list, false);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), r1 + 0.1);
  const m = new THREE.Mesh(geo, rippleMat(r0, r1, period, rs));
  m.renderOrder = 2;
  return m;
}

// ---- the fountain's water, in the fountain's own frame (y up, origin on the plaza)
const F = Props.FOUNTAIN;
const jetMat = waterFlow(1);
const sheetMat = waterFlow(-1);
const dropsMat = dropMat(F.jetTop, F.bowlY, 0.06, F.bowlR - 0.1);
export function fountainWater(waterMat) {
  const g = new THREE.Group();
  const disc = (r, y) => {
    const d = new THREE.CircleGeometry(r, 16);
    d.rotateX(-Math.PI / 2);
    d.translate(0, y, 0);
    const m = new THREE.Mesh(d, waterMat);
    m.receiveShadow = true;
    return m;
  };
  g.add(disc(F.basinR + 0.02, F.basinY), disc(F.bowlR + 0.02, F.bowlY));
  // the jet: a narrow cone from the nozzle to the top
  const jet = new THREE.CylinderGeometry(0.035, 0.09, F.jetTop - F.nozzleY, 8, 8, true);
  jet.translate(0, (F.jetTop + F.nozzleY) / 2, 0);
  g.add(new THREE.Mesh(jet, jetMat));
  // the sheet that pours off the bowl's lip into the basin, flaring out as it falls
  const h = F.rimY - F.basinY;
  const sheet = new THREE.CylinderGeometry(F.rimR, F.rimR + 0.3, h, 16, 6, true);
  const p = sheet.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (h / 2 - p.getY(i)) / h; // 0 at the lip, 1 at the water
    const k = (F.rimR + 0.3 * t * t) / Math.hypot(p.getX(i), p.getZ(i));
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  sheet.translate(0, (F.rimY + F.basinY) / 2, 0);
  g.add(new THREE.Mesh(sheet, sheetMat));
  // 16 drops
  const drops = [];
  for (let i = 0; i < 16; i++) {
    const d = new THREE.OctahedronGeometry(0.05, 0);
    d.deleteAttribute('normal');
    d.deleteAttribute('uv');
    const n = d.attributes.position.count;
    const a = new Float32Array(n * 2);
    for (let j = 0; j < n; j++) { a[j * 2] = i / 16; a[j * 2 + 1] = ((i * 7) % 16) / 16 * Math.PI * 2; }
    d.setAttribute('aDrop', new THREE.BufferAttribute(a, 2));
    drops.push(d);
  }
  const dm = new THREE.Mesh(mergeGeometries(drops, false), dropsMat);
  dm.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (F.jetTop + F.bowlY) / 2, 0), 1.2);
  g.add(dm);
  g.add(ripples(2, 0.4, F.basinR - 0.05, 2.5, 0));
  return g;
}

// ---- windsock: orange and white bands that swing about the pole and ripple along their length
const sockMat = animate(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.8, side: THREE.DoubleSide }), 'ollie-sock', {
  vertex: /* glsl */ `
    float k = transformed.x;
    transformed.y += sin(k * 4.0 - uTime * 6.0) * 0.035 * k - 0.08 * k * k;
    transformed.z += sin(k * 3.0 - uTime * 4.5) * 0.04 * k;
    float sa = 0.17 * sin(uTime * 0.8) + 0.06 * sin(uTime * 2.3);
    transformed.xz = vec2(cos(sa) * transformed.x - sin(sa) * transformed.z, sin(sa) * transformed.x + cos(sa) * transformed.z);`,
});
export function windsock(height) {
  const parts = [];
  const n = 5, len = 1.15;
  for (let i = 0; i < n; i++) {
    const r0 = 0.2 - i * 0.025, r1 = 0.2 - (i + 1) * 0.025;
    const c = new THREE.CylinderGeometry(r1, r0, len / n, 10, 1, true);
    c.rotateZ(Math.PI / 2);
    c.translate(0.1 + (len / n) * (i + 0.5), 0, 0);
    parts.push(Props.paint(c, i % 2 ? '#f6f3ec' : '#f07a3c'));
  }
  const geo = mergeGeometries(parts, false);
  geo.translate(0, height - 0.25, 0);
  const m = new THREE.Mesh(geo, sockMat);
  m.castShadow = false;
  return m;
}

// ---- birds: one shape for the flocks and the pigeons. x is the wingspan (0.9 m), z forward.
// Each wing is an inner panel and a dark tip; the shader flaps them (5 Hz, with a glide every
// 4 to 7 s) or folds them along the body while the bird sits (aFold = 1).
export function birdGeometry() {
  const parts = [];
  const body = new THREE.OctahedronGeometry(1, 0);
  body.scale(0.07, 0.06, 0.18);
  parts.push(Props.paint(body, '#f4f1ea'));
  const head = new THREE.IcosahedronGeometry(0.05, 0);
  head.translate(0, 0.04, 0.16);
  parts.push(Props.paint(head, '#f4f1ea'));
  const beak = new THREE.ConeGeometry(0.018, 0.06, 4);
  beak.rotateX(Math.PI / 2);
  beak.translate(0, 0.035, 0.22);
  parts.push(Props.paint(beak, '#f0a640'));
  const tri = (pts, hex, wing = 1) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    const out = Props.paint(g, hex);
    out.attributes.sway.array.fill(wing);
    return out;
  };
  for (const sx of [1, -1]) {
    const w = (x, z) => [sx * x, 0, z];
    parts.push(tri([w(0.04, 0.07), w(0.27, 0.06), w(0.27, -0.07), w(0.04, 0.07), w(0.27, -0.07), w(0.04, -0.1)], '#f4f1ea'));
    parts.push(tri([w(0.27, 0.06), w(0.45, -0.03), w(0.27, -0.07)], '#323944'));
  }
  parts.push(tri([[0, 0.01, -0.12], [0.07, 0.0, -0.26], [-0.07, 0.0, -0.26]], '#e6e2da', 0));
  const geo = mergeGeometries(parts, false);
  geo.setAttribute('wing', geo.attributes.sway);
  geo.deleteAttribute('sway');
  return geo;
}

export function birdMaterial() {
  return animate(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide, emissive: '#3a3d44', emissiveIntensity: 0.25 }), 'ollie-bird', {
    head: 'attribute float aPhase; attribute float aFold; attribute float wing;',
    vertex: /* glsl */ `
      float dd = abs(position.x);
      if (wing > 0.5) {
        float sg = sign(position.x);
        float cyc = uTime * 31.4 + aPhase * 6.283;
        float per = 4.0 + 3.0 * fract(aPhase * 3.7);
        float g = mod(uTime + aPhase * 11.0, per);
        float amt = smoothstep(0.0, 0.25, g - 1.0) * (1.0 - smoothstep(per - 0.25, per, g));
        float a1 = 0.12 + amt * 0.55 * sin(cyc);
        float a2 = 0.35 + amt * 0.3 * sin(cyc - 1.0);
        float d1 = min(dd, 0.27) - 0.035;
        float d2 = max(dd - 0.27, 0.0);
        vec3 fly = vec3(sg * (0.035 + d1 * cos(a1) + d2 * cos(a1 - a2)), position.y + d1 * sin(a1) + d2 * sin(a1 - a2), position.z);
        vec3 sit = vec3(sg * (0.06 + dd * 0.05), position.y + 0.03, position.z * 0.5 - dd * 0.45 + 0.02);
        transformed = mix(fly, sit, aFold);
      }`,
  });
}

// ---- pigeons: little groups that sit pecking beside the road and fly off when you come by.
// They live in planet space. A group shows only while its wedge shows its lap, and settles
// back down only while that wedge is out of sight, so nobody sees them pop back.
const PIGEON = 0.7; // size against a flock bird (0.25 m body)
export class Pigeons {
  // groups: [{ lap, k, s, pos: [Vector3], up: Vector3, away: Vector3 }], pos = where each sits
  constructor(parent, groups, rnd) {
    this.groups = groups;
    const total = groups.reduce((a, g) => a + g.pos.length, 0);
    const geo = birdGeometry();
    const phase = new Float32Array(total);
    this.fold = new THREE.InstancedBufferAttribute(new Float32Array(total).fill(1), 1);
    this.fold.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < total; i++) phase[i] = rnd();
    geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    geo.setAttribute('aFold', this.fold);
    this.mesh = new THREE.InstancedMesh(geo, birdMaterial(), total);
    this.mesh.frustumCulled = false;
    this.mesh.name = 'pigeons';
    const grey = new THREE.Color('#9aa0a8');
    for (let i = 0; i < total; i++) this.mesh.setColorAt(i, grey);
    parent.add(this.mesh);
    let i = 0;
    for (const g of groups) {
      g.state = 'sit';
      g.t0 = 0;
      g.birds = g.pos.map((p) => ({
        i: i++, p, yaw: rnd() * Math.PI * 2, delay: rnd() * 0.25, peck: 0.8 + rnd() * 1.2, off: rnd() * 5,
        fly: g.away.clone().addScaledVector(g.side, (rnd() - 0.5) * 0.5).normalize(), climb: 1.7 + rnd() * 0.5, speed: 4.5 + rnd() * 2,
      }));
    }
    this._m = new THREE.Matrix4();
    this._x = new THREE.Vector3();
    this._z = new THREE.Vector3();
    this._p = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3();
    this.update(0, -1e9, () => false, () => true);
  }

  // t: clock, s: the skater's distance along the road, showing(g): does g's wedge show its lap,
  // hidden(g): is g's wedge out of the camera's sight. L: loop length.
  update(t, s, showing, hidden, L = 1e9) {
    const m = this._m, x = this._x, z = this._z, p = this._p;
    for (const g of this.groups) {
      const on = showing(g);
      let ds = g.s - s;
      ds -= Math.round(ds / L) * L;
      if (g.state === 'sit' && on && Math.abs(ds) < 10) { g.state = 'fly'; g.t0 = t; }
      // settle back only once the flight is over (all are 40 m off) and nobody can see the spot
      else if (g.state === 'fly' && t - g.t0 > 8 && (!on || (Math.abs(ds) > 15 && hidden(g)))) g.state = 'sit';
      for (const b of g.birds) {
        if (!on && g.state === 'sit') { m.makeScale(0, 0, 0); this.mesh.setMatrixAt(b.i, m); continue; }
        const tau = g.state === 'fly' ? t - g.t0 - b.delay : -1;
        let fold = 1, scale = PIGEON;
        if (tau < 0) {
          // pecking: the body dips about 20 degrees now and then
          const ph = (t + b.off) % b.peck;
          const dip = ph < 0.3 ? Math.sin((ph / 0.3) * Math.PI) * 0.35 : 0;
          z.set(Math.cos(b.yaw), 0, Math.sin(b.yaw));
          x.copy(g.side).multiplyScalar(z.x).addScaledVector(g.away, z.z); // forward on the ground
          z.copy(x).multiplyScalar(Math.cos(dip)).addScaledVector(g.up, -Math.sin(dip));
          x.crossVectors(g.up, z).normalize();
          const y = this._s.crossVectors(z, x);
          m.makeBasis(x, y, z);
          p.copy(b.p).addScaledVector(g.up, 0.07);
        } else {
          const dist = b.speed * tau + 0.6 * tau * tau;
          // mostly sideways, away from the road: about 0.45 m up for every metre out at first
          const h = 5 * (1 - Math.exp(-tau / b.climb)) + 0.07;
          const vy = (5 / b.climb) * Math.exp(-tau / b.climb);
          fold = 1 - Math.min(1, tau / 0.3);
          z.copy(b.fly).multiplyScalar(b.speed + 1.2 * tau).addScaledVector(g.up, vy).normalize();
          x.crossVectors(g.up, z).normalize();
          const y = this._s.crossVectors(z, x);
          m.makeBasis(x, y, z);
          p.copy(b.p).addScaledVector(b.fly, dist).addScaledVector(g.up, h);
          if (dist > 40) scale = 0;
          else if (dist > 34) scale *= (40 - dist) / 6;
        }
        m.scale(this._s.set(scale, scale, scale));
        m.setPosition(p);
        this.mesh.setMatrixAt(b.i, m);
        this.fold.setX(b.i, fold);
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.fold.needsUpdate = true;
  }
}

// ---- leaves drifting down round the skater in Autumn. Each leaf has a fixed place in planet
// space that falls with time and wraps inside a 6 m box centred on the skater, so the leaves
// stay put in the world while the box follows you. Shader only; JS just moves the box.
export function fallingLeaves(rnd, count = 10) {
  const parts = [];
  const cols = ['#e0782f', '#d4472c', '#f0b335'];
  for (let i = 0; i < count; i++) {
    const g = new THREE.BufferGeometry();
    const w = 0.07 + rnd() * 0.03;
    g.setAttribute('position', new THREE.Float32BufferAttribute([-w, 0, 0, 0, 0, w * 1.4, w, 0, 0, -w, 0, 0, w, 0, 0, 0, 0, -w * 1.4], 3));
    const pg = Props.paint(g, cols[i % 3]);
    pg.deleteAttribute('sway');
    const n = pg.attributes.position.count;
    const seed = new Float32Array(n * 4);
    const sx = rnd() * 6, sy = rnd() * 6, sz = rnd() * 6, sp = rnd();
    for (let j = 0; j < n; j++) seed.set([sx, sy, sz, sp], j * 4);
    pg.setAttribute('aLeaf', new THREE.BufferAttribute(seed, 4));
    parts.push(pg);
  }
  const uniforms = { uBox: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uSize: { value: 1 } };
  const mat = animate(new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, side: THREE.DoubleSide }), 'ollie-leaves', {
    head: 'attribute vec4 aLeaf; uniform vec3 uBox; uniform vec3 uUp; uniform float uSize;',
    uniforms,
    vertex: /* glsl */ `
      float ph = aLeaf.w * 6.283;
      float ang = uTime * (1.5 + aLeaf.w * 2.0) + ph;
      vec3 v = transformed * uSize;
      v.xy = vec2(cos(ang) * v.x - sin(ang) * v.y, sin(ang) * v.x + cos(ang) * v.y);
      v.yz = vec2(cos(ang * 0.7) * v.y - sin(ang * 0.7) * v.z, sin(ang * 0.7) * v.y + cos(ang * 0.7) * v.z);
      // each leaf falls 3 m in 6 s, then starts again at the top (shrunk to nothing at the
      // wrap); the fall is wrapped per leaf so the drift never grows with the clock
      float fall = fract(uTime / 6.0 + aLeaf.w);
      v *= smoothstep(0.0, 0.08, fall) * (1.0 - smoothstep(0.92, 1.0, fall));
      vec3 sw = vec3(sin(uTime * 1.3 + ph), 0.0, cos(uTime * 1.1 + ph * 1.7)) * 0.35;
      vec3 w = aLeaf.xyz + sw;
      vec3 rel = mod(w - uBox, 6.0) - 3.0;
      rel += uUp * (1.5 - 3.0 * fall - dot(rel, uUp)); // across: wrapped in the box; up: a 3 m fall
      transformed = uBox + rel + v;`,
    fragment: 'totalEmissiveRadiance += diffuseColor.rgb * 0.45;',
  });
  const mesh = new THREE.Mesh(mergeGeometries(parts, false), mat);
  mesh.frustumCulled = false;
  mesh.name = 'leaves';
  mesh.userData.uniforms = uniforms;
  return mesh;
}
