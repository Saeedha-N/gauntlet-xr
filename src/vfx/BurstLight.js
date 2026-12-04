/**
 * @file One shared point light for the fit bursts. It is in the scene from
 * the start (intensity 0) so lighting it never recompiles the glove's shaders
 * mid-burst. Each frame the strongest burst wins.
 */
import * as THREE from 'three';
import { BURST_LIGHT_DISTANCE } from '../config/constants.js';

export class BurstLight {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.light = new THREE.PointLight(0xffffff, 0, BURST_LIGHT_DISTANCE, 2);
    scene.add(this.light);
    this.level = 0;
  }

  /** Start a new frame with the light off. */
  beginFrame() {
    this.level = 0;
  }

  /**
   * Ask for the light this frame; it goes to the brightest request.
   * @param {THREE.Vector3} pos      World position.
   * @param {THREE.Color} color
   * @param {number} intensity       Point-light intensity.
   */
  offer(pos, color, intensity) {
    if (intensity <= this.level) return;
    this.level = intensity;
    this.light.position.copy(pos);
    this.light.color.copy(color);
  }

  /** Apply this frame's level. */
  endFrame() {
    this.light.intensity = this.level;
  }

  /** Remove the light. */
  dispose() {
    this.light.removeFromParent();
  }
}
