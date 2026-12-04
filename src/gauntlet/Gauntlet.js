/**
 * @file The glove: its wrist attachment, the desktop preview pose, socket
 * lookup, the forearm line and the sampled glove surface.
 *
 * `anchor` receives the raw left-wrist joint matrix each XR frame. The glove
 * model is its child, rotated 180° about (0, 1, -1)/√2 so that (README "Axis
 * convention"):
 *   glove +Y (fingers) -> joint -Z,  glove -Z (back) -> joint +Y,  glove -X (thumb) -> joint +X
 * The glove origin is the wrist attachment point, so no offset is needed.
 */
import * as THREE from 'three';
import { FOREARM_SURFACE_OFFSET } from '../config/constants.js';
import { GloveSurface } from './GloveSurface.js';

const WRIST_CORRECTION = new THREE.Quaternion()
  .setFromAxisAngle(new THREE.Vector3(0, 1, -1).normalize(), Math.PI);

// Desktop / pre-AR preview: glove upright in front of the camera.
const PREVIEW_POS = new THREE.Vector3(0, -0.05, 0);
const ONE = new THREE.Vector3(1, 1, 1);

export class Gauntlet {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    /** Follows the left wrist joint (matrix set directly, no autoUpdate). */
    this.anchor = new THREE.Group();
    this.anchor.matrixAutoUpdate = false;
    scene.add(this.anchor);
    /** @type {THREE.Group|null} The loaded glove (gltf.scene); null until attachModel(). */
    this.model = null;
    /** Glove-surface points for the crawl effects; sampled after loading. */
    this.surface = new GloveSurface();
    this.previewMatrix = new THREE.Matrix4();
    this.previewEuler = new THREE.Euler();
    this.previewQuat = new THREE.Quaternion();
  }

  /**
   * Put the loaded glove on the wrist anchor.
   * @param {THREE.Group} model gltf.scene of gauntlet.glb.
   */
  attachModel(model) {
    this.model = model;
    model.quaternion.copy(WRIST_CORRECTION);
    this.anchor.add(model);
  }

  /** True while the glove is shown: the left hand is tracked, or we're in the desktop preview. */
  get visible() {
    return this.anchor.visible;
  }

  /**
   * Follow the left wrist joint for this XR frame.
   * @param {XRJointPose|null} pose  Null hides the glove (left hand not tracked).
   */
  setWristPose(pose) {
    if (pose) {
      this.anchor.matrix.fromArray(pose.transform.matrix);
      this.anchor.matrixWorldNeedsUpdate = true;
      this.anchor.visible = true;
    } else {
      this.anchor.visible = false; // left hand not tracked this frame
    }
  }

  /**
   * Desktop preview: undo the wrist correction so the glove shows fingers up,
   * back to the viewer, then spin it.
   * @param {number} timeMs Render loop time, milliseconds.
   */
  updatePreview(timeMs) {
    this.previewEuler.set(0, timeMs * 0.0005, 0);
    this.previewQuat.setFromEuler(this.previewEuler).multiply(WRIST_CORRECTION.clone().invert());
    this.anchor.matrix.copy(this.previewMatrix.compose(PREVIEW_POS, this.previewQuat, ONE));
    this.anchor.matrixWorldNeedsUpdate = true;
    this.anchor.visible = true;
  }

  /** Bring the glove's (and its sockets' and fitted stones') world matrices up to date. */
  updateMatrixWorld() {
    this.anchor.updateMatrixWorld(true);
  }

  /**
   * @param {string} name Object name in gauntlet.glb, e.g. 'Socket_Mind'.
   * @returns {THREE.Object3D|null}
   */
  findSocket(name) {
    return this.model.getObjectByName(name) || null;
  }

  /**
   * Point u meters along the forearm line (glove −Y from the wrist joint),
   * raised onto the back of the arm and offset sideways by `lateral`.
   * @param {number} u        Meters from the wrist.
   * @param {number} lateral  Meters sideways (glove X).
   * @param {THREE.Vector3} out
   * @returns {THREE.Vector3} out, in world space.
   */
  forearmPoint(u, lateral, out) {
    return out.set(lateral, -u, -FOREARM_SURFACE_OFFSET).applyMatrix4(this.model.matrixWorld);
  }

  /**
   * @param {THREE.Vector3} out
   * @returns {THREE.Vector3} out: world direction from the wrist toward the elbow.
   */
  forearmDirection(out) {
    return out.set(0, -1, 0).transformDirection(this.model.matrixWorld);
  }

  /** Detach the glove from the scene. */
  dispose() {
    this.anchor.removeFromParent();
  }
}
