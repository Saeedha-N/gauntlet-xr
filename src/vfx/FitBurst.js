/**
 * @file The fit burst at a socket, from the moment the stone is seated:
 * white-hot core flare and tinted magic ring, lens streak, spinning light
 * rays, halo with a point-light spike, shockwave ring and a shower of sparks.
 * (The white-out and arc crawl that go with it are started by VfxSystem.)
 */
import * as THREE from 'three';
import {
  BURST_START, FLARE_SIZE, FLARE_GROW, FLARE_FADE, MAGIC_SIZE_RATIO, MAGIC_ROTATION_DEG, MAGIC_OPACITY, MAGIC_FADE,
  STREAK_WIDTH, STREAK_HEIGHT, STREAK_TINT, STREAK_FADE, RAYS_SIZE_START, RAYS_SIZE_END, RAYS_OPACITY, RAYS_FADE,
  RAYS_SPIN, HALO_SIZE, HALO_OPACITY, HALO_FADE, BURST_LIGHT_PEAK, BURST_LIGHT_DECAY, SHOCK_SIZE_START,
  SHOCK_SIZE_END, SHOCK_FADE, SPARK_COUNT, SPARK_LIFE, SPARK_SPEED_MIN, SPARK_SPEED_MAX, SPARK_OUTWARD,
  SPARK_DOWNWARD, SPARK_SIZE_MIN, SPARK_SIZE_MAX, SPARK_WHITE_MIX,
} from '../config/constants.js';
import { clamp01, fadeOut, easeOut } from '../utils/math.js';

const WHITE = new THREE.Color(1, 1, 1);
const BURST_END = Math.max(FLARE_FADE, MAGIC_FADE, STREAK_FADE, RAYS_FADE, HALO_FADE, SHOCK_FADE, BURST_LIGHT_DECAY);
const MAGIC_ROTATION = THREE.MathUtils.degToRad(MAGIC_ROTATION_DEG);
const _bp = new THREE.Vector3();
const _bq = new THREE.Quaternion();
const _bn = new THREE.Vector3();
const _bv = new THREE.Vector3();
const _bc = new THREE.Color();

/**
 * @typedef {object} VfxDeps  Shared by every effect.
 * @property {{ now: number, dt: number }} clock                 Render loop clock, seconds.
 * @property {import('../gauntlet/Gauntlet.js').Gauntlet} gauntlet
 * @property {import('./SpritePool.js').SpritePool} sprites
 * @property {import('./ArcLines.js').ArcLines} lines
 * @property {import('./SparkParticles.js').SparkParticles} sparks
 * @property {import('./BurstLight.js').BurstLight} light
 */

export class FitBurst {
  /**
   * @param {import('../gauntlet/Stone.js').Stone} stone  The stone that was just seated.
   * @param {VfxDeps} deps
   */
  constructor(stone, deps) {
    this.s = stone;
    this.deps = deps;
    this.start = deps.clock.now;
    this.sparked = false;
    this.raysRot = Math.random() * Math.PI * 2;
  }

  /**
   * Draw this frame of the burst.
   * @returns {boolean} False once it has finished.
   */
  update() {
    const { clock, gauntlet, sprites, light } = this.deps;
    const t = clock.now - this.start - BURST_START;
    if (t > BURST_END) return false;
    if (t < 0 || !gauntlet.visible) return true; // nothing to anchor it to while the glove is lost
    const s = this.s;
    const tint = s.tint;
    s.socketPose(_bp, _bq);

    if (!this.sparked) {
      this.sparked = true;
      this.spawnSparks();
    }

    const grow = Math.min(1, t / FLARE_GROW);
    // Core flare: white-hot star, then the tinted magic ring at 15°.
    const flare = FLARE_SIZE * grow;
    sprites.add('star_09', _bp, flare, flare, 0, WHITE, fadeOut(t, FLARE_FADE) ** 2);
    const magic = flare * MAGIC_SIZE_RATIO;
    sprites.add('magic_05', _bp, magic, magic, MAGIC_ROTATION, tint, MAGIC_OPACITY * fadeOut(t, MAGIC_FADE));
    // Lens streak: horizontal on screen, lightly tinted.
    _bc.copy(WHITE).lerp(tint, STREAK_TINT);
    sprites.add('flare_01', _bp, STREAK_WIDTH * (0.4 + 0.6 * grow), STREAK_HEIGHT, 0, _bc, fadeOut(t, STREAK_FADE));
    // Light rays: grow, spin slowly and fade.
    const rays = THREE.MathUtils.lerp(RAYS_SIZE_START, RAYS_SIZE_END, easeOut(clamp01(t / RAYS_FADE)));
    sprites.add('scorch_01', _bp, rays, rays, this.raysRot + RAYS_SPIN * t, tint, RAYS_OPACITY * fadeOut(t, RAYS_FADE));
    // Halo and the light spike.
    const halo = HALO_SIZE * (0.7 + 0.3 * grow);
    sprites.add('circle_05', _bp, halo, halo, 0, tint, HALO_OPACITY * fadeOut(t, HALO_FADE));
    light.offer(_bp, tint, BURST_LIGHT_PEAK * fadeOut(t, BURST_LIGHT_DECAY) ** 2);
    // Shockwave ring.
    const shock = THREE.MathUtils.lerp(SHOCK_SIZE_START, SHOCK_SIZE_END, easeOut(clamp01(t / SHOCK_FADE)));
    sprites.add('circle_02', _bp, shock, shock, 0, tint, fadeOut(t, SHOCK_FADE));
    return true;
  }

  /** @private Sparks: outward from the socket and downward, light gravity. */
  spawnSparks() {
    const { gauntlet, sparks } = this.deps;
    _bn.copy(this.s.seatNormal).transformDirection(gauntlet.model.matrixWorld);
    for (let i = 0; i < SPARK_COUNT; i++) {
      _bv.randomDirection().addScaledVector(_bn, SPARK_OUTWARD);
      _bv.y -= SPARK_DOWNWARD;
      _bv.normalize().multiplyScalar(THREE.MathUtils.randFloat(SPARK_SPEED_MIN, SPARK_SPEED_MAX));
      _bc.copy(this.s.tint).lerp(WHITE, Math.random() * SPARK_WHITE_MIX);
      const life = SPARK_LIFE * THREE.MathUtils.randFloat(0.6, 1);
      if (!sparks.spawn(_bp, _bv, life, THREE.MathUtils.randFloat(SPARK_SIZE_MIN, SPARK_SIZE_MAX), _bc)) break;
    }
  }
}
