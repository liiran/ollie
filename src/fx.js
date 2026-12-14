// Little particles: dust puffs on landing, sparks on rails. They live in planet space.
import * as THREE from 'three';
import { dotTexture } from './textures.js';

export class Fx {
  constructor(parent) {
    const tex = dotTexture();
    this.pool = [];
    for (let i = 0; i < 90; i++) {
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: '#ffffff' });
      const sp = new THREE.Sprite(mat);
      sp.visible = false;
      parent.add(sp);
      this.pool.push({ sp, life: 0, max: 1, vel: new THREE.Vector3(), grow: 1, kind: 'dust' });
    }
    this.next = 0;
  }

  spawn(pos, vel, kind) {
    const p = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    p.sp.position.copy(pos);
    p.vel.copy(vel);
    p.kind = kind;
    p.life = 0;
    if (kind === 'spark') {
      p.max = 0.25 + Math.random() * 0.2;
      p.sp.material.color.set('#ffcb6b');
      p.sp.material.blending = THREE.AdditiveBlending;
      p.sp.scale.setScalar(0.09);
      p.grow = 0.3;
    } else {
      p.max = 0.6 + Math.random() * 0.4;
      p.sp.material.color.set(kind === 'dust' ? '#e9dfcf' : '#d9e6ef');
      p.sp.material.blending = THREE.NormalBlending;
      p.sp.scale.setScalar(0.25);
      p.grow = 1.6;
    }
    p.sp.visible = true;
  }

  puff(pos, up, n = 8) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, 0, Math.random() - 0.5).multiplyScalar(2.2);
      v.addScaledVector(up, 0.4 + Math.random() * 0.5);
      this.spawn(pos, v, 'dust');
    }
  }

  sparks(pos, up, back, n = 3) {
    for (let i = 0; i < n; i++) {
      const v = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(2);
      v.addScaledVector(up, 1.5 + Math.random() * 1.5).addScaledVector(back, 2 + Math.random() * 2);
      this.spawn(pos, v, 'spark');
    }
  }

  clear() {
    for (const p of this.pool) p.sp.visible = false;
  }

  update(dt) {
    for (const p of this.pool) {
      if (!p.sp.visible) continue;
      p.life += dt;
      if (p.life >= p.max) {
        p.sp.visible = false;
        continue;
      }
      const t = p.life / p.max;
      p.sp.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(Math.exp(-dt * (p.kind === 'spark' ? 1.5 : 3)));
      const s = p.sp.scale.x * (1 + p.grow * dt);
      p.sp.scale.setScalar(s);
      p.sp.material.opacity = (1 - t) * (p.kind === 'spark' ? 1 : 0.55);
    }
  }
}
