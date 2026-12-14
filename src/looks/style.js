// Materials for the skater models. Every body material reads two things from the geometry: the
// vertex colour and a `fab` number that picks a fabric pattern drawn in the shader (knit, rib,
// fleece, denim, canvas, plush, corduroy, clay). The pattern is made from the part's own
// coordinates, so it moves with the cloth, and it fades to flat colour when it gets smaller than
// a pixel or two (no shimmer in the far view). One set of materials per model, shared by all its
// meshes.
import * as THREE from 'three';

export const FAB = { none: 0, knit: 1, rib: 2, fleece: 3, denim: 4, canvas: 5, plush: 6, cord: 7, clay: 8, jacquard: 9, washed: 10, leather: 11, suede: 12 };

const GLSL = /* glsl */ `
varying float vFab;
varying vec3 vObj;
float fhash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float fnoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(fhash(i), fhash(i + vec3(1, 0, 0)), f.x), mix(fhash(i + vec3(0, 1, 0)), fhash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(fhash(i + vec3(0, 0, 1)), fhash(i + vec3(1, 0, 1)), f.x), mix(fhash(i + vec3(0, 1, 1)), fhash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// fade a pattern out once one repeat is under ~2 pixels
float aa(float c) { return clamp(1.6 - fwidth(c) * 1.4, 0.0, 1.0); }
vec3 fabricTint(vec3 p, float id) {
  if (id < 0.5) return vec3(1.0);
  float s = atan(p.z, p.x) * max(length(p.xz), 0.02); // arc length round the part
  float k = 1.0, f = 1.0;
  if (id < 1.5) {            // knit: columns of V stitches
    float c = s * 22.0, r = p.y * 18.0;
    float v = abs(fract(c) - 0.5);
    float st = fract(r + v * 1.3);
    float m = smoothstep(0.0, 0.3, st) * smoothstep(1.0, 0.62, st) * smoothstep(0.5, 0.36, v);
    f = aa(c) * aa(r); k = 0.68 + 0.4 * m;
  } else if (id < 2.5) {     // rib: ribs running along the part
    float c = s * 34.0;
    float v = abs(fract(c) - 0.5) * 2.0;
    f = aa(c); k = 0.74 + 0.3 * smoothstep(0.95, 0.15, v);
  } else if (id < 3.5) {     // fleece: soft speckle and pilling
    float n = fnoise(p * 60.0) * 0.6 + fnoise(p * 22.0) * 0.4;
    f = aa(p.x * 60.0); k = 0.84 + 0.26 * n;
  } else if (id < 4.5) {     // denim: twill diagonals and fading
    float c = (s + p.y) * 48.0;
    float t = abs(fract(c) - 0.5) * 2.0;
    float n = fnoise(p * 18.0);
    f = aa(c); k = 0.82 + 0.18 * t + 0.3 * (n - 0.5);
  } else if (id < 5.5) {     // canvas: crosshatch weave
    float a = p.x * 110.0, b = (p.y + p.z) * 110.0;
    float w = abs(fract(a) - 0.5) + abs(fract(b) - 0.5);
    f = aa(a) * aa(b); k = 0.88 + 0.16 * w;
  } else if (id < 6.5) {     // plush: fuzzy blotches
    float n = fnoise(p * 50.0) * 0.55 + fnoise(p * 120.0) * 0.45;
    f = aa(p.y * 50.0); k = 0.78 + 0.32 * n;
  } else if (id < 7.5) {     // corduroy: wide wales down the leg
    float c = s * 22.0;
    float v = abs(fract(c) - 0.5) * 2.0;
    f = aa(c); k = 0.7 + 0.3 * smoothstep(1.0, 0.25, v);
  } else if (id < 8.5) {     // clay: thumb marks
    float n = fnoise(p * 20.0) * 0.6 + fnoise(p * 55.0) * 0.4;
    f = aa(p.y * 20.0); k = 0.86 + 0.22 * n;
  } else if (id < 9.5) {     // jacquard knit: soft knit rows and a fine fuzz under the line drawing (fabricLine)
    float r = p.y * 60.0;
    float fz = fnoise(p * 300.0) * 0.6 + fnoise(p * 90.0) * 0.4;
    f = aa(r); k = 0.82 + 0.2 * smoothstep(0.2, 0.8, abs(fract(r) - 0.5) * 2.0) + 0.22 * (fz - 0.5) * aa(p.x * 300.0);
  } else if (id < 10.5) {    // washed fleece: soft fading in big patches, fine pilling
    float n = fnoise(p * 7.0), m = fnoise(p * 60.0);
    f = 1.0; k = 0.9 + 0.38 * (n - 0.5) + 0.14 * m * aa(p.x * 60.0);
  } else if (id < 11.5) {    // leather: a faint grain
    float n = fnoise(p * 160.0);
    f = aa(p.x * 160.0); k = 0.94 + 0.1 * n;
  } else {                   // suede: a dull fuzz
    float n = fnoise(p * 120.0) * 0.6 + fnoise(p * 40.0) * 0.4;
    f = aa(p.x * 60.0); k = 0.82 + 0.3 * n;
  }
  return vec3(mix(1.0, k, f));
}
// jacquard: light strokes knitted into a dark hat, an original pattern of two families of
// flowing lines that wind round the hat and cross each other, fading out when too small
float jline(float c) {
  float d = abs(fract(c) - 0.5);
  float w = max(0.065, fwidth(c) * 0.9);
  return (1.0 - smoothstep(w * 0.55, w * 1.25, d)) * aa(c * 2.0);
}
float fabricLine(vec3 p, float id) {
  if (id < 8.5 || id > 9.5) return 0.0;
  float a = atan(p.z, p.x);
  float n = fnoise(p * 14.0 + vec3(3.1, 0.0, 1.7));
  float c1 = p.y * 9.0 + 0.9 * sin(a * 3.0) + 0.6 * n;
  float c2 = p.y * 7.0 - 1.1 * sin(a * 2.0 + 1.3) + 0.35 * sin(a * 7.0) - 0.5 * n;
  float top = smoothstep(0.98, 0.9, normalize(p).y);   // keep the crown plain
  return max(jline(c1), jline(c2) * 0.85) * top;
}
`;

function addFabric(mat, { rim = 0 } = {}) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uRim = { value: rim };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float fab;\nvarying float vFab;\nvarying vec3 vObj;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFab = fab;\nvObj = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uRim;\n${GLSL}`)
      // fuzzy knit (jacquard): a soft grey sheen where the surface turns away, like the nap of wool
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vFab > 8.5 && vFab < 9.5) totalEmissiveRadiance += vec3(0.075, 0.078, 0.085) * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 1.6);')
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= fabricTint(vObj, vFab);\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.42), fabricLine(vObj, vFab));');
    if (rim > 0) {
      // a soft light rim round the silhouette (the chunky stylized model)
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>',
        '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * uRim * pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.5);');
    }
  };
  mat.customProgramCacheKey = () => `fabric-${rim > 0 ? 'rim' : 'plain'}`;
  return mat;
}

let toonRamp = null;
function ramp() {
  if (toonRamp) return toonRamp;
  const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]);
  toonRamp = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat);
  toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
  toonRamp.needsUpdate = true;
  return toonRamp;
}

// style: { kind: 'standard' | 'toon' | 'physical', rough, flat, sheen, clearcoat, rim, outline }
export function makeMaterials(style = {}) {
  const kind = style.kind || 'standard';
  const make = (gloss) => {
    const base = { vertexColors: true, flatShading: !!style.flat };
    let m;
    if (kind === 'toon') m = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp() });
    else if (kind === 'physical') {
      m = new THREE.MeshPhysicalMaterial({
        ...base, roughness: gloss ? 0.25 : style.rough ?? 0.8,
        sheen: style.sheen || 0, sheenRoughness: 0.6, sheenColor: new THREE.Color(style.sheenColor || '#ffffff'),
        clearcoat: gloss ? 1 : style.clearcoat || 0, clearcoatRoughness: 0.25,
      });
    } else m = new THREE.MeshStandardMaterial({ ...base, roughness: gloss ? 0.3 : style.rough ?? 0.72 });
    return addFabric(m, { rim: style.rim || 0 });
  };
  const out = { matte: make(false), gloss: make(true) };
  if (style.outline) {
    const w = style.outline;
    const o = new THREE.MeshBasicMaterial({ color: style.outlineColor || '#1d1f24', side: THREE.BackSide });
    o.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normal * ${w.toFixed(4)};`);
    };
    o.customProgramCacheKey = () => `outline-${w}`;
    out.outline = o;
  }
  return out;
}
