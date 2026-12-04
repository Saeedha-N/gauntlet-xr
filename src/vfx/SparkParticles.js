/**
 * @file The spark particle pool: up to MAX_PARTICLES sparks in flat arrays,
 * with light gravity and drag, drawn as SPARK_TEXTURE sprites. Dead sparks
 * are swap-removed, so nothing is allocated while they fly.
 */
import * as THREE from 'three';
import { MAX_PARTICLES, SPARK_TEXTURE, SPARK_GRAVITY, SPARK_DRAG } from '../config/constants.js';

const _p = new THREE.Vector3();
const _c = new THREE.Color();

export class SparkParticles {
  /**
   * @param {import('./SpritePool.js').SpritePool} sprites
   */
  constructor(sprites) {
    this.sprites = sprites;
    /** Live sparks. */
    this.count = 0;
    this.pos = new Float32Array(MAX_PARTICLES * 3);
    this.vel = new Float32Array(MAX_PARTICLES * 3);
    this.col = new Float32Array(MAX_PARTICLES * 3);
    this.age = new Float32Array(MAX_PARTICLES);
    this.life = new Float32Array(MAX_PARTICLES);
    this.size = new Float32Array(MAX_PARTICLES);
    this.rot = new Float32Array(MAX_PARTICLES);
  }

  /**
   * @param {THREE.Vector3} p       Start position, world meters.
   * @param {THREE.Vector3} v       Velocity, m/s.
   * @param {number} life           Seconds.
   * @param {number} size           Meters.
   * @param {THREE.Color} color     Linear colour.
   * @returns {boolean} False if the pool is full.
   */
  spawn(p, v, life, size, color) {
    if (this.count >= MAX_PARTICLES) return false;
    const i = this.count++;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.vel[i * 3] = v.x; this.vel[i * 3 + 1] = v.y; this.vel[i * 3 + 2] = v.z;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.age[i] = 0;
    this.life[i] = life;
    this.size[i] = size;
    this.rot[i] = Math.random() * Math.PI * 2;
    return true;
  }

  /** @private */
  kill(i) {
    const j = --this.count;
    if (i === j) return;
    for (let k = 0; k < 3; k++) {
      this.pos[i * 3 + k] = this.pos[j * 3 + k];
      this.vel[i * 3 + k] = this.vel[j * 3 + k];
      this.col[i * 3 + k] = this.col[j * 3 + k];
    }
    this.age[i] = this.age[j]; this.life[i] = this.life[j]; this.size[i] = this.size[j]; this.rot[i] = this.rot[j];
  }

  /**
   * Move, age and draw every spark.
   * @param {number} dt Seconds.
   */
  update(dt) {
    const damp = Math.max(0, 1 - SPARK_DRAG * dt);
    for (let i = this.count - 1; i >= 0; i--) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) { this.kill(i); continue; }
      this.vel[i * 3] *= damp;
      this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * damp - SPARK_GRAVITY * dt;
      this.vel[i * 3 + 2] *= damp;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      const u = this.age[i] / this.life[i];
      _p.fromArray(this.pos, i * 3);
      _c.fromArray(this.col, i * 3);
      const size = this.size[i] * (1 - 0.5 * u);
      this.sprites.add(SPARK_TEXTURE, _p, size, size, this.rot[i], _c, 1 - u);
    }
  }

  /** Remove every spark. */
  clear() {
    this.count = 0;
  }
}
