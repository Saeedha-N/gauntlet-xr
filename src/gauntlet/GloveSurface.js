/**
 * @file Points on the glove's surface for the arc-crawl effects, sampled once
 * from Gauntlet_Body's vertices on the back-of-hand side (where the wearer
 * sees them), stored in the glove's own frame and moved with it each frame.
 */
import * as THREE from 'three';
import { SURFACE_SAMPLES, SURFACE_BACK_MIN, SURFACE_LIFT } from '../config/constants.js';

export class GloveSurface {
  constructor() {
    /** Number of sampled points. */
    this.count = 0;
    this.positions = new Float32Array(SURFACE_SAMPLES * 3); // glove frame, meters
    this.normals = new Float32Array(SURFACE_SAMPLES * 3);   // glove frame
    /** @type {THREE.Object3D|null} */
    this.model = null;
  }

  /**
   * Sample the surface. If the model has no Gauntlet_Body mesh, the given
   * fallback points (the sockets) are used instead.
   * @param {THREE.Object3D} model  The glove root (gltf.scene).
   * @param {{ position: THREE.Vector3, normal: THREE.Vector3 }[]} fallbackPoints  Glove-frame points.
   */
  sample(model, fallbackPoints) {
    this.model = model;
    let mesh = null;
    model.getObjectByName('Gauntlet_Body')?.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    if (mesh && mesh.geometry.attributes.normal) {
      model.updateMatrixWorld(true);
      const toGlove = model.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
      const normalToGlove = new THREE.Matrix3().getNormalMatrix(toGlove);
      const posA = mesh.geometry.attributes.position;
      const nrmA = mesh.geometry.attributes.normal;
      for (let tries = 0; this.count < SURFACE_SAMPLES && tries < SURFACE_SAMPLES * 100; tries++) {
        const i = Math.floor(Math.random() * posA.count);
        n.fromBufferAttribute(nrmA, i).applyMatrix3(normalToGlove).normalize();
        if (-n.z < SURFACE_BACK_MIN) continue; // glove −Z is the back of the hand
        p.fromBufferAttribute(posA, i).applyMatrix4(toGlove).addScaledVector(n, SURFACE_LIFT);
        p.toArray(this.positions, this.count * 3);
        n.toArray(this.normals, this.count * 3);
        this.count++;
      }
    }
    if (!this.count) {
      console.warn('Gauntlet_Body not found: the arc crawl uses the socket positions only.');
      for (const fp of fallbackPoints) {
        if (this.count >= SURFACE_SAMPLES) continue;
        fp.position.toArray(this.positions, this.count * 3);
        fp.normal.toArray(this.normals, this.count * 3);
        this.count++;
      }
    }
  }

  /** @returns {number} A random point index. */
  randomIndex() {
    return Math.floor(Math.random() * this.count);
  }

  /**
   * A random point no farther than `reach` from `local`, or the nearest of 24 tries.
   * @param {THREE.Vector3} local  Glove-frame position, meters.
   * @param {number} reach         Meters.
   * @returns {number} Point index.
   */
  indexNear(local, reach) {
    let best = 0;
    let bestD = Infinity;
    for (let k = 0; k < 24; k++) {
      const i = this.randomIndex();
      const dx = this.positions[i * 3] - local.x;
      const dy = this.positions[i * 3 + 1] - local.y;
      const dz = this.positions[i * 3 + 2] - local.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (d <= reach * reach) return i;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  /**
   * World position (and optionally normal) of point i, with the glove where it is now.
   * @param {number} i
   * @param {THREE.Vector3} out
   * @param {THREE.Vector3} [outNormal]
   * @returns {THREE.Vector3} out
   */
  point(i, out, outNormal) {
    out.fromArray(this.positions, i * 3).applyMatrix4(this.model.matrixWorld);
    if (outNormal) outNormal.fromArray(this.normals, i * 3).transformDirection(this.model.matrixWorld);
    return out;
  }
}
