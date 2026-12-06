/**
 * @file The small burst when the cuff closes on the wrist, WEAR_CLOSE_TIME
 * after equip start: a warm circle_02 ring growing at the cuff, a few warm
 * sparks and a short light pulse. No white-out. It follows the cuff, which
 * follows the hand.
 */
import * as THREE from 'three';
import {
  WEAR_CLOSE_TIME, EQUIP_COLOR, EQUIP_RING_SIZE_START, EQUIP_RING_SIZE_END, EQUIP_RING_TIME, EQUIP_RING_OPACITY,
  EQUIP_SPARK_COUNT, EQUIP_SPARK_LIFE, EQUIP_SPARK_LIFE_MIN, EQUIP_SPARK_SPEED_MIN, EQUIP_SPARK_SPEED_MAX, EQUIP_SPARK_SIZE_MIN,
  EQUIP_SPARK_SIZE_MAX, EQUIP_LIGHT_PEAK, EQUIP_LIGHT_DECAY,
} from '../config/constants.js';
import { clamp01, fadeOut, easeOut } from '../utils/math.js';

const COLOR = new THREE.Color(EQUIP_COLOR);
const END = Math.max(EQUIP_RING_TIME, EQUIP_LIGHT_DECAY);
const _p = new THREE.Vector3();
const _v = new THREE.Vector3();

export class EquipBurst {
  /**
   * @param {import('./FitBurst.js').VfxDeps} deps
   */
  constructor(deps) {
    this.deps = deps;
    this.start = deps.clock.now + WEAR_CLOSE_TIME;
    this.sparked = false;
  }

  /**
   * Draw this frame of the burst.
   * @returns {boolean} False once it has finished.
   */
  update() {
    const { clock, gauntlet, sprites, sparks, light } = this.deps;
    const t = clock.now - this.start;
    if (t > END) return false;
    if (t < 0 || !gauntlet.visible) return true;
    gauntlet.cuffPoint(_p);
    if (!this.sparked) {
      this.sparked = true;
      for (let i = 0; i < EQUIP_SPARK_COUNT; i++) {
        _v.randomDirection().multiplyScalar(THREE.MathUtils.randFloat(EQUIP_SPARK_SPEED_MIN, EQUIP_SPARK_SPEED_MAX));
        const size = THREE.MathUtils.randFloat(EQUIP_SPARK_SIZE_MIN, EQUIP_SPARK_SIZE_MAX);
        if (!sparks.spawn(_p, _v, EQUIP_SPARK_LIFE * THREE.MathUtils.randFloat(EQUIP_SPARK_LIFE_MIN, 1), size, COLOR)) break;
      }
    }
    const ring = THREE.MathUtils.lerp(EQUIP_RING_SIZE_START, EQUIP_RING_SIZE_END, easeOut(clamp01(t / EQUIP_RING_TIME)));
    sprites.add('circle_02', _p, ring, ring, 0, COLOR, EQUIP_RING_OPACITY * fadeOut(t, EQUIP_RING_TIME));
    light.offer(_p, COLOR, EQUIP_LIGHT_PEAK * fadeOut(t, EQUIP_LIGHT_DECAY) ** 2);
    return true;
  }
}
