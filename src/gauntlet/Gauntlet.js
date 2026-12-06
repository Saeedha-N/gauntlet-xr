/**
 * @file The glove: the model root's pose, the wrist bone and the wrist-rigid
 * glove frame, socket lookup, the cuff point, the forearm line, the sampled
 * glove surface and the glove's opacity (for fades).
 *
 * The glove is a skinned mesh on Glove_Rig. Who places `anchor` (the model
 * root) depends on the wear state (WearController): on the pedestal,
 * WearController itself (setPose); while equipping, HandRig.blendTo; while
 * worn, HandRig.drive in XR (so that the wrist bone sits on the wrist joint)
 * or updatePreview on desktop.
 *
 * Glove frame (glTF, the model's own axes): +Y toward the fingers, −Z out of
 * the back of the hand (the stone side), +Z out of the palm, −X toward the
 * thumb; the origin is the wrist. `wristFrame` is that frame carried along by
 * the wrist bone.
 */
import * as THREE from 'three';
import { FOREARM_SURFACE_OFFSET, CUFF_POINT, PREVIEW_POSITION, PREVIEW_SPIN_RATE } from '../config/constants.js';
import { GloveSurface } from './GloveSurface.js';

const WRIST_BONE = 'wrist';
const PREVIEW_POS = new THREE.Vector3().fromArray(PREVIEW_POSITION);
const ONE = new THREE.Vector3(1, 1, 1);
const _euler = new THREE.Euler();
const _quat = new THREE.Quaternion();

export class Gauntlet {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    /** The model root's pose (matrix set directly, no autoUpdate). Hidden until placed. */
    this.anchor = new THREE.Group();
    this.anchor.matrixAutoUpdate = false;
    this.anchor.visible = false;
    scene.add(this.anchor);
    /** @type {THREE.Group|null} The loaded glove (gltf.scene); null until attachModel(). */
    this.model = null;
    /** @type {THREE.Bone|null} The rig's wrist bone; null for a model without one. */
    this.wristBone = null;
    /** Inverse of the wrist bone's bind pose relative to the model root. */
    this.wristRestInverse = new THREE.Matrix4();
    /** The wrist bone's bind position in the model frame (the glove's wrist origin). */
    this.wristRestPosition = new THREE.Vector3();
    /** World matrix of the glove frame carried by the wrist bone (updated by updateMatrixWorld). */
    this.wristFrame = new THREE.Matrix4();
    /** Rides on the model at CUFF_POINT: the clank's emitter and the equip burst's anchor. */
    this.cuff = new THREE.Object3D();
    this.cuff.position.fromArray(CUFF_POINT);
    /** Glove-surface points for the crawl effects; sampled after loading. */
    this.surface = new GloveSurface();
    this.opacity = 1;
  }

  /**
   * Put the loaded glove on the anchor, find its wrist bone and make its
   * materials fadeable. Call while the model still holds its stones, so they
   * fade with the glove once seated.
   * @param {THREE.Group} model gltf.scene of the rigged glove.
   */
  attachModel(model) {
    this.model = model;
    this.anchor.add(model);
    model.add(this.cuff);
    model.traverse((o) => {
      // A skinned mesh's bounds don't follow its bones, so never frustum-cull it.
      if (o.isSkinnedMesh) o.frustumCulled = false;
      // Transparent from the start (opacity 1 looks the same as opaque), so a
      // fade never has to recompile a shader.
      if (o.isMesh) o.material.transparent = true;
    });
    this.wristBone = model.getObjectByName(WRIST_BONE) || null;
    if (this.wristBone) {
      model.updateWorldMatrix(true, true);
      const rest = model.matrixWorld.clone().invert().multiply(this.wristBone.matrixWorld);
      this.wristRestPosition.setFromMatrixPosition(rest);
      this.wristRestInverse.copy(rest).invert();
    }
  }

  /** True while the glove is shown. */
  get visible() {
    return this.anchor.visible;
  }

  set visible(v) {
    this.anchor.visible = v;
  }

  /**
   * Place the model root.
   * @param {THREE.Matrix4} matrix World matrix of the glove frame (model root).
   */
  setPose(matrix) {
    this.anchor.matrix.copy(matrix);
    this.anchor.matrixWorldNeedsUpdate = true;
  }

  /**
   * The desktop preview pose: upright at PREVIEW_POSITION, fingers up, spinning.
   * @param {number} timeMs Render loop time, milliseconds.
   * @param {THREE.Matrix4} out
   * @returns {THREE.Matrix4} out
   */
  previewPose(timeMs, out) {
    _quat.setFromEuler(_euler.set(0, (timeMs / 1000) * PREVIEW_SPIN_RATE, 0));
    return out.compose(PREVIEW_POS, _quat, ONE);
  }

  /**
   * Desktop, worn: the glove in its bind pose at the preview pose.
   * @param {number} timeMs Render loop time, milliseconds.
   */
  updatePreview(timeMs) {
    this.previewPose(timeMs, this.anchor.matrix);
    this.anchor.matrixWorldNeedsUpdate = true;
  }

  /**
   * Fade the glove, and any stone seated in it.
   * @param {number} a 0..1
   */
  setOpacity(a) {
    this.opacity = a;
    this.model?.traverse((o) => { if (o.isMesh) o.material.opacity = a; });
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
   * @param {THREE.Vector3} out
   * @returns {THREE.Vector3} out: the cuff point, world.
   */
  cuffPoint(out) {
    return out.setFromMatrixPosition(this.cuff.matrixWorld);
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
