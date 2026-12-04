/**
 * @file Thumb–index pinch with hysteresis: a pinch starts when the tips come
 * closer than PINCH_START_DIST and only ends when they part beyond
 * PINCH_RELEASE_DIST, so it doesn't flicker at the threshold.
 */
import * as THREE from 'three';
import { PINCH_START_DIST, PINCH_RELEASE_DIST } from '../config/constants.js';

export class PinchDetector {
  constructor() {
    /** True between a pinch start and its end. */
    this.pinching = false;
    /** Midpoint between the two fingertips, meters (updated by update()). */
    this.point = new THREE.Vector3();
  }

  /**
   * @param {THREE.Vector3} thumbTip
   * @param {THREE.Vector3} indexTip
   * @returns {'start'|'end'|null} The transition this frame, if any.
   */
  update(thumbTip, indexTip) {
    this.point.addVectors(thumbTip, indexTip).multiplyScalar(0.5);
    const gap = thumbTip.distanceTo(indexTip);
    if (!this.pinching && gap < PINCH_START_DIST) {
      this.pinching = true;
      return 'start';
    }
    if (this.pinching && gap > PINCH_RELEASE_DIST) {
      this.pinching = false;
      return 'end';
    }
    return null;
  }

  /** Forget any pinch in progress (hand lost, session ended). */
  reset() {
    this.pinching = false;
  }
}
