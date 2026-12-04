/**
 * @file The procedural arcs' line strips, all in one LineSegments with vertex
 * colours (one draw call), refilled every frame up to MAX_LINE_STRIPS. Colours
 * are pre-multiplied by intensity, which is how additive lines fade.
 */
import * as THREE from 'three';
import { MAX_LINE_STRIPS, ARC_SEGMENTS } from '../config/constants.js';

const LINE_VERTS = MAX_LINE_STRIPS * ARC_SEGMENTS * 2;

export class ArcLines {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.positions = new Float32Array(LINE_VERTS * 3);
    this.colors = new Float32Array(LINE_VERTS * 3);
    this.geometry = new THREE.BufferGeometry();
    this.posAttr = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    this.colAttr = new THREE.BufferAttribute(this.colors, 3).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', this.posAttr);
    this.geometry.setAttribute('color', this.colAttr);
    this.geometry.setDrawRange(0, 0);
    this.mesh = new THREE.LineSegments(this.geometry, new THREE.LineBasicMaterial({
      vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    scene.add(this.mesh);
    this.vertCount = 0;
    this.stripsUsed = 0;
  }

  /**
   * Queue one strip for this frame.
   * @param {Float32Array} pts       ARC_SEGMENTS + 1 points (xyz), world meters.
   * @param {THREE.Color} color      Linear colour.
   * @param {number} intensity       Brightness multiplier.
   * @returns {boolean} False once MAX_LINE_STRIPS is reached.
   */
  strip(pts, color, intensity) {
    if (this.stripsUsed >= MAX_LINE_STRIPS) return false;
    this.stripsUsed++;
    const r = color.r * intensity, g = color.g * intensity, b = color.b * intensity;
    for (let k = 0; k < ARC_SEGMENTS; k++) {
      for (let e = 0; e < 2; e++) {
        const src = (k + e) * 3;
        const dst = this.vertCount * 3;
        this.positions[dst] = pts[src]; this.positions[dst + 1] = pts[src + 1]; this.positions[dst + 2] = pts[src + 2];
        this.colors[dst] = r; this.colors[dst + 1] = g; this.colors[dst + 2] = b;
        this.vertCount++;
      }
    }
    return true;
  }

  /** Start a new frame with no strips. */
  beginFrame() {
    this.vertCount = 0;
    this.stripsUsed = 0;
  }

  /** Upload this frame's strips. */
  endFrame() {
    this.geometry.setDrawRange(0, this.vertCount);
    this.mesh.visible = this.vertCount > 0;
    if (this.vertCount) {
      for (const a of [this.posAttr, this.colAttr]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.vertCount * 3);
        a.needsUpdate = true;
      }
    }
  }

  /** Free the GPU resources. */
  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
