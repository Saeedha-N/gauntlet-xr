/**
 * @file Points on the glove's surface for the arc-crawl effects, sampled once
 * from Gauntlet_Body's vertices on the back-of-hand side (where the wearer
 * sees them). Each point rides on the bone that weighs most on its vertex
 * (rigidly, in that bone's frame), so the crackle follows the fingers. The
 * bind-pose glove-frame positions are kept for "near the socket" lookups.
 */
import * as THREE from 'three';
import { SURFACE_SAMPLES, SURFACE_BACK_MIN, SURFACE_LIFT } from '../config/constants.js';

const _skinIndex = new THREE.Vector4();
const _skinWeight = new THREE.Vector4();

/**
 * @typedef {object} SurfaceFallbackPoint  Used when the model has no Gauntlet_Body.
 * @property {THREE.Object3D} object    What the point rides on (a socket).
 * @property {THREE.Vector3} position   In object's frame, meters.
 * @property {THREE.Vector3} normal     In object's frame.
 */

/** @returns {number} Index of the bone that weighs most on vertex i. */
function dominantBone(skinIndex, skinWeight, i) {
  _skinIndex.fromBufferAttribute(skinIndex, i);
  _skinWeight.fromBufferAttribute(skinWeight, i);
  let best = 0;
  for (let c = 1; c < 4; c++) if (_skinWeight.getComponent(c) > _skinWeight.getComponent(best)) best = c;
  return _skinIndex.getComponent(best);
}

export class GloveSurface {
  constructor() {
    /** Number of sampled points. */
    this.count = 0;
    /** Bind-pose positions in the glove frame, meters (for indexNear). */
    this.positions = new Float32Array(SURFACE_SAMPLES * 3);
    /** Position and normal of each point in its anchor's frame. */
    this.localPositions = new Float32Array(SURFACE_SAMPLES * 3);
    this.localNormals = new Float32Array(SURFACE_SAMPLES * 3);
    /** @type {THREE.Object3D[]} What each point rides on: a bone (or the mesh, or a socket). */
    this.anchors = [];
  }

  /**
   * Sample the surface. Call with the glove in its bind pose. If the model has
   * no Gauntlet_Body mesh, the fallback points (the sockets) are used instead.
   * @param {THREE.Object3D} model  The glove root (gltf.scene).
   * @param {SurfaceFallbackPoint[]} fallbackPoints
   */
  sample(model, fallbackPoints) {
    let mesh = null;
    model.getObjectByName('Gauntlet_Body')?.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
    model.updateWorldMatrix(true, true);
    const modelInverse = model.matrixWorld.clone().invert();
    const p = new THREE.Vector3();
    const n = new THREE.Vector3();
    const gn = new THREE.Vector3();
    if (mesh && mesh.geometry.attributes.normal) {
      const { position: posA, normal: nrmA, skinIndex, skinWeight } = mesh.geometry.attributes;
      const skinned = Boolean(mesh.isSkinnedMesh && skinIndex && skinWeight);
      // Per anchor: vertex → anchor frame (the skinning transform at bind) and anchor → glove frame.
      const frames = new Map();
      const frameFor = (boneIndex) => {
        let f = frames.get(boneIndex);
        if (f) return f;
        const anchor = skinned ? mesh.skeleton.bones[boneIndex] : mesh;
        const toAnchor = skinned
          ? new THREE.Matrix4().multiplyMatrices(mesh.skeleton.boneInverses[boneIndex], mesh.bindMatrix)
          : new THREE.Matrix4();
        const anchorToGlove = modelInverse.clone().multiply(anchor.matrixWorld);
        f = {
          anchor, toAnchor, anchorToGlove,
          toAnchorN: new THREE.Matrix3().getNormalMatrix(toAnchor),
          anchorToGloveN: new THREE.Matrix3().getNormalMatrix(anchorToGlove),
        };
        frames.set(boneIndex, f);
        return f;
      };
      for (let tries = 0; this.count < SURFACE_SAMPLES && tries < SURFACE_SAMPLES * 100; tries++) {
        const i = Math.floor(Math.random() * posA.count);
        const f = frameFor(skinned ? dominantBone(skinIndex, skinWeight, i) : 0);
        n.fromBufferAttribute(nrmA, i).applyMatrix3(f.toAnchorN).normalize();
        gn.copy(n).applyMatrix3(f.anchorToGloveN).normalize();
        if (-gn.z < SURFACE_BACK_MIN) continue; // glove −Z is the back of the hand
        p.fromBufferAttribute(posA, i).applyMatrix4(f.toAnchor).addScaledVector(n, SURFACE_LIFT);
        this.store(f.anchor, p, n, f.anchorToGlove);
      }
    }
    if (!this.count) {
      console.warn('Gauntlet_Body not found: the arc crawl uses the socket positions only.');
      for (const fp of fallbackPoints) {
        if (this.count >= SURFACE_SAMPLES) continue;
        this.store(fp.object, fp.position, fp.normal, modelInverse.clone().multiply(fp.object.matrixWorld));
      }
    }
  }

  /** @private Add a point: position and normal in anchor's frame; anchorToGlove at bind. */
  store(anchor, position, normal, anchorToGlove) {
    const k = this.count * 3;
    position.toArray(this.localPositions, k);
    normal.toArray(this.localNormals, k);
    position.clone().applyMatrix4(anchorToGlove).toArray(this.positions, k);
    this.anchors[this.count] = anchor;
    this.count++;
  }

  /** @returns {number} A random point index. */
  randomIndex() {
    return Math.floor(Math.random() * this.count);
  }

  /**
   * A random point no farther than `reach` from `local` (both in the bind
   * pose), or the nearest of 24 tries.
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
   * World position (and optionally normal) of point i, with its bone where it is now.
   * @param {number} i
   * @param {THREE.Vector3} out
   * @param {THREE.Vector3} [outNormal]
   * @returns {THREE.Vector3} out
   */
  point(i, out, outNormal) {
    const m = this.anchors[i].matrixWorld;
    out.fromArray(this.localPositions, i * 3).applyMatrix4(m);
    if (outNormal) outNormal.fromArray(this.localNormals, i * 3).transformDirection(m);
    return out;
  }
}
