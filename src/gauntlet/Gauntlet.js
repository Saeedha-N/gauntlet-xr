/**
 * @file The glove: the model root's pose (XR or the desktop preview), the
 * wrist bone and the wrist-rigid glove frame, socket lookup, the forearm line
 * and the sampled glove surface.
 *
 * The glove is a skinned mesh on Glove_Rig. In XR, HandRig poses every bone
 * from the left-hand joints and places `anchor` (the model root) with
 * setXRPose() so that the wrist bone sits on the wrist joint. On desktop the
 * model stays in its bind pose and spins (updatePreview).
 *
 * Glove frame (glTF, the model's own axes): +Y toward the fingers, −Z out of
 * the back of the hand (the stone side), −X toward the thumb; the origin is
 * the wrist. `wristFrame` is that frame carried along by the wrist bone.
 */
import * as THREE from 'three';
import { FOREARM_SURFACE_OFFSET } from '../config/constants.js';
import { GloveSurface } from './GloveSurface.js';

const WRIST_BONE = 'wrist';

// Desktop / pre-AR preview: glove upright in front of the camera.
const PREVIEW_POS = new THREE.Vector3(0, -0.05, 0);
const ONE = new THREE.Vector3(1, 1, 1);

export class Gauntlet {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    /** The model root's pose (matrix set directly, no autoUpdate). */
    this.anchor = new THREE.Group();
    this.anchor.matrixAutoUpdate = false;
    scene.add(this.anchor);
    /** @type {THREE.Group|null} The loaded glove (gltf.scene); null until attachModel(). */
    this.model = null;
    /** @type {THREE.Bone|null} The rig's wrist bone; null for a model without one. */
    this.wristBone = null;
    /** Inverse of the wrist bone's bind pose relative to the model root. */
    this.wristRestInverse = new THREE.Matrix4();
    /** World matrix of the glove frame carried by the wrist bone (updated by updateMatrixWorld). */
    this.wristFrame = new THREE.Matrix4();
    /** Glove-surface points for the crawl effects; sampled after loading. */
    this.surface = new GloveSurface();
    this.previewMatrix = new THREE.Matrix4();
    this.previewEuler = new THREE.Euler();
    this.previewQuat = new THREE.Quaternion();
  }

  /**
   * Put the loaded glove on the anchor and find its wrist bone.
   * @param {THREE.Group} model gltf.scene of the rigged glove.
   */
  attachModel(model) {
    this.model = model;
    this.anchor.add(model);
    // A skinned mesh's bounds don't follow its bones, so never frustum-cull it.
    model.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; });
    this.wristBone = model.getObjectByName(WRIST_BONE) || null;
    if (this.wristBone) {
      model.updateWorldMatrix(true, true);
      this.wristRestInverse.copy(model.matrixWorld).invert().multiply(this.wristBone.matrixWorld).invert();
    }
  }

  /** True while the glove is shown: the left hand is tracked, or we're in the desktop preview. */
  get visible() {
    return this.anchor.visible;
  }

  /**
   * Place the model root for this XR frame (HandRig, from the wrist joint).
   * @param {THREE.Matrix4|null} matrix  World matrix of the glove frame; null hides the glove (left hand not tracked).
   */
  setXRPose(matrix) {
    if (matrix) {
      this.anchor.matrix.copy(matrix);
      this.anchor.matrixWorldNeedsUpdate = true;
      this.anchor.visible = true;
    } else {
      this.anchor.visible = false;
    }
  }

  /**
   * Desktop preview: the glove in its bind pose, fingers up, spinning.
   * @param {number} timeMs Render loop time, milliseconds.
   */
  updatePreview(timeMs) {
    this.previewEuler.set(0, timeMs * 0.0005, 0);
    this.previewQuat.setFromEuler(this.previewEuler);
    this.anchor.matrix.copy(this.previewMatrix.compose(PREVIEW_POS, this.previewQuat, ONE));
    this.anchor.matrixWorldNeedsUpdate = true;
    this.anchor.visible = true;
  }

  /** Bring the glove's (bones', sockets', fitted stones') world matrices and the wrist frame up to date. */
  updateMatrixWorld() {
    this.anchor.updateMatrixWorld(true);
    if (this.wristBone) this.wristFrame.multiplyMatrices(this.wristBone.matrixWorld, this.wristRestInverse);
    else if (this.model) this.wristFrame.copy(this.model.matrixWorld);
  }

  /**
   * @param {string} name Object name in the glove model, e.g. 'Socket_Mind'.
   * @returns {THREE.Object3D|null}
   */
  findSocket(name) {
    return this.model.getObjectByName(name) || null;
  }

  /**
   * Point u meters along the forearm line, which starts at the wrist bone and
   * runs away from the fingers (glove −Y), raised onto the back of the arm and
   * offset sideways by `lateral`.
   * @param {number} u        Meters from the wrist.
   * @param {number} lateral  Meters sideways (glove X).
   * @param {THREE.Vector3} out
   * @returns {THREE.Vector3} out, in world space.
   */
  forearmPoint(u, lateral, out) {
    return out.set(lateral, -u, -FOREARM_SURFACE_OFFSET).applyMatrix4(this.wristFrame);
  }

  /**
   * @param {THREE.Vector3} out
   * @returns {THREE.Vector3} out: world direction from the wrist bone toward the elbow.
   */
  forearmDirection(out) {
    return out.set(0, -1, 0).transformDirection(this.wristFrame);
  }

  /** Detach the glove from the scene. */
  dispose() {
    this.anchor.removeFromParent();
  }
}
