/**
 * @file The skinned glove and WebXR hand tracking. Every bone of Glove_Rig is
 * named after a WebXR hand joint ('wrist', 'thumb-metacarpal', …,
 * 'pinky-finger-tip'), and follows the left-hand joint with the same name from
 * three's hand group (renderer.xr.getHand).
 *
 * Each XR frame App calls sample(), which reads the left hand: whether it is
 * tracked, where the glove would sit on it (`left.gloveMatrix`), its wrist
 * position, forward direction and palm normal. WearController reads that for
 * the approach and the equip condition, and decides who poses the bones:
 *   - on the pedestal: nobody; the glove shows its bind pose (reset());
 *   - equipping: blendTo(), from the pose captured at equip start to the hand;
 *   - worn: drive(), every bone from its joint:
 *
 *       bone.matrix = inverse(bone.parent.matrixWorld) · joint.matrixWorld · jointToBone
 *
 *     decomposed into the bone's position, quaternion and scale. A joint with
 *     no pose this frame keeps its bone's last pose. The four finger
 *     metacarpals are the exception (WRIST_RIGID_BONES): they stay in their
 *     bind pose against the wrist. The glove frame (the model root, which the
 *     forearm effects, the hum and the FPS readout use) follows the wrist
 *     joint, placed so the wrist bone lands exactly on it.
 *
 * jointToBone: WebXR joints point −Z along the bone with +Y out of the back of
 * the hand. Bones exported from Blender point +Y along the bone with +Z out of
 * the back, so they need a −90° turn about X. setUp() detects which convention
 * the rig uses, so a rig re-exported in WebXR's convention needs no change here.
 *
 * With ?debug&joints the left hand's joint groups go into the scene with small
 * axes on each joint (red X, green Y, blue Z, WebXR's axes).
 */
import * as THREE from 'three';
import { JOINT_HELPER_SIZE } from '../config/constants.js';
import { DEBUG_JOINTS, debugLog } from '../utils/debug.js';

const RIG_NAME = 'Glove_Rig';
const WRIST = 'wrist';
const DIRECTION_JOINT = 'middle-finger-metacarpal'; // straight up the hand from the wrist
/** Joints that must all have a pose for the hand to count as fully tracked (equip condition). */
const TIP_JOINTS = ['thumb-tip', 'index-finger-tip', 'middle-finger-tip', 'ring-finger-tip', 'pinky-finger-tip'];
/**
 * Bones that keep their bind pose against the wrist instead of following their
 * joints. The knuckle mounts (and the Power, Space, Reality and Soul stones
 * seated in them) ride these bones, while the back-of-hand shell and the gold
 * strands around the mounts are skinned to the wrist. Tracked, any difference
 * between the wearer's metacarpals and the rig's sank the mounts into that
 * shell and hid the stones. Real finger metacarpals hardly move against the
 * wrist, so holding them loses nothing. (The thumb metacarpal does move, so
 * it stays tracked.)
 */
const WRIST_RIGID_BONES = new Set([
  'index-finger-metacarpal', 'middle-finger-metacarpal', 'ring-finger-metacarpal', 'pinky-finger-metacarpal',
]);
const ONE = new THREE.Vector3(1, 1, 1);
const _m = new THREE.Matrix4();
const _t = new THREE.Matrix4();
const _parentInverse = new THREE.Matrix4();
const _v = new THREE.Vector3();
const _p = new THREE.Vector3();
const _p1 = new THREE.Vector3();
const _s = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q1 = new THREE.Quaternion();

/**
 * @typedef {object} RigBone
 * @property {THREE.Bone} bone
 * @property {string} name               The WebXR joint name it follows.
 * @property {boolean} rigid             In WRIST_RIGID_BONES: never follows its joint.
 * @property {THREE.Vector3} restPosition
 * @property {THREE.Quaternion} restQuaternion
 * @property {THREE.Vector3} restScale
 * @property {THREE.Matrix4} restInAnchor  Its bind pose relative to the model root.
 * @property {THREE.Vector3} startPosition    World pose captured by captureBlendStart().
 * @property {THREE.Quaternion} startQuaternion
 */

/**
 * @typedef {object} LeftHandState  This frame's left hand, as sample() read it.
 * @property {boolean} tracked          The wrist joint has a pose.
 * @property {boolean} fullyTracked     The wrist and all five fingertips have poses.
 * @property {THREE.Matrix4} gloveMatrix  Model-root world matrix that puts the glove on this hand (last known when not tracked).
 * @property {THREE.Quaternion} quaternion  Its rotation.
 * @property {THREE.Vector3} wristPosition  World.
 * @property {THREE.Vector3} forward      Unit, wrist → middle-finger metacarpal.
 * @property {THREE.Vector3} palmNormal   Unit, out of the palm (the glove frame's +Z on this hand).
 */

export class HandRig {
  /**
   * @param {object} options
   * @param {THREE.WebGLRenderer} options.renderer  XR-enabled renderer (its hand groups).
   * @param {THREE.Scene} options.scene             Receives the left hand group with ?debug&joints.
   * @param {import('./Gauntlet.js').Gauntlet} options.gauntlet
   */
  constructor({ renderer, scene, gauntlet }) {
    this.scene = scene;
    this.gauntlet = gauntlet;
    /** @type {THREE.Group|null} three's hand group (joint groups by name) for the left hand while it is connected. */
    this.leftHand = null;
    /** @type {RigBone[]} In rig order (parents before children). */
    this.bones = [];
    /** Joint frame → bone frame; set by setUp(). */
    this.jointToBone = new THREE.Matrix4();
    /** @type {LeftHandState} */
    this.left = {
      tracked: false,
      fullyTracked: false,
      gloveMatrix: new THREE.Matrix4(),
      quaternion: new THREE.Quaternion(),
      wristPosition: new THREE.Vector3(),
      forward: new THREE.Vector3(0, 0, -1),
      palmNormal: new THREE.Vector3(0, -1, 0),
    };
    this.blendStartPosition = new THREE.Vector3();
    this.blendStartQuaternion = new THREE.Quaternion();
    this.listeners = [];
    for (let i = 0; i < 2; i++) {
      const hand = renderer.xr.getHand(i);
      const onConnected = (event) => {
        if (event.data && event.data.hand && event.data.handedness === 'left') this.setLeftHand(hand);
      };
      const onDisconnected = () => {
        if (this.leftHand === hand) this.setLeftHand(null);
      };
      hand.addEventListener('connected', onConnected);
      hand.addEventListener('disconnected', onDisconnected);
      this.listeners.push({ hand, onConnected, onDisconnected });
    }
  }

  /**
   * Find the rig's bones and work out the joint-to-bone axis turn. Call once
   * the model is attached to the Gauntlet, while it is still in its bind pose.
   * @param {THREE.Group} model gltf.scene of the rigged glove.
   */
  setUp(model) {
    const rig = model.getObjectByName(RIG_NAME);
    const wrist = this.gauntlet.wristBone;
    if (!rig || !wrist) {
      console.error(`The glove model has no ${RIG_NAME} with a '${WRIST}' bone, so it can't follow the hand in XR.`);
      return;
    }
    model.updateWorldMatrix(true, true);
    const anchorInverse = this.gauntlet.anchor.matrixWorld.clone().invert();
    rig.traverse((o) => {
      if (!o.isBone) return;
      this.bones.push({
        bone: o,
        name: o.name,
        rigid: WRIST_RIGID_BONES.has(o.name),
        restPosition: o.position.clone(),
        restQuaternion: o.quaternion.clone(),
        restScale: o.scale.clone(),
        restInAnchor: anchorInverse.clone().multiply(o.matrixWorld),
        startPosition: new THREE.Vector3(),
        startQuaternion: new THREE.Quaternion(),
      });
    });

    // Which bone axis points along the bone? Look from the wrist toward the
    // middle-finger metacarpal, in the wrist bone's own frame.
    const toward = rig.getObjectByName(DIRECTION_JOINT);
    const along = toward ? wrist.worldToLocal(toward.getWorldPosition(_v)).normalize() : null;
    if (along && along.z < -0.7) {
      this.jointToBone.identity(); // bones already use WebXR's axes
      debugLog('[rig] bones use WebXR joint axes (−Z along the bone)');
    } else {
      if (!along || along.y < 0.7) console.warn('[rig] could not tell the bone axes; assuming +Y along the bone.');
      this.jointToBone.makeRotationX(-Math.PI / 2); // +Y along the bone (Blender export)
      debugLog('[rig] bones point +Y along the bone: turning joint poses −90° about X');
    }
    debugLog(`[rig] ${this.bones.length} bones: ${this.bones.map((b) => b.name).join(', ')}`);
  }

  /** @private */
  setLeftHand(hand) {
    if (this.leftHand && DEBUG_JOINTS) this.leftHand.removeFromParent();
    this.leftHand = hand;
    if (!hand || !DEBUG_JOINTS) return;
    this.scene.add(hand);
    for (const joint of Object.values(hand.joints)) {
      if (!joint.userData.axesHelper) {
        joint.userData.axesHelper = new THREE.AxesHelper(JOINT_HELPER_SIZE);
        joint.add(joint.userData.axesHelper);
      }
    }
  }

  /**
   * Read this XR frame's left hand into `left` (three has already updated the
   * joint groups for this frame). Poses nothing.
   */
  sample() {
    const L = this.left;
    const hand = this.leftHand;
    const wristJoint = hand && hand.joints[WRIST];
    L.tracked = Boolean(wristJoint && wristJoint.visible && this.bones.length);
    L.fullyTracked = false;
    if (!L.tracked) return;
    // Joint groups aren't in the scene, so bring their world matrices up to date here.
    hand.updateMatrixWorld(true);
    L.fullyTracked = TIP_JOINTS.every((name) => hand.joints[name] && hand.joints[name].visible);
    // Where the model root must be for the wrist bone to sit on the wrist joint.
    L.gloveMatrix.multiplyMatrices(wristJoint.matrixWorld, this.jointToBone).multiply(this.gauntlet.wristRestInverse);
    L.gloveMatrix.decompose(_p, L.quaternion, _s);
    L.wristPosition.setFromMatrixPosition(wristJoint.matrixWorld);
    L.palmNormal.set(0, 0, 1).transformDirection(L.gloveMatrix);
    const middle = hand.joints[DIRECTION_JOINT];
    if (middle && middle.visible) {
      L.forward.setFromMatrixPosition(middle.matrixWorld).sub(L.wristPosition).normalize();
    } else {
      L.forward.set(0, 1, 0).transformDirection(L.gloveMatrix);
    }
  }

  /**
   * Worn: pose the glove from this frame's left hand.
   * @returns {boolean} False if the wrist isn't tracked (nothing changed).
   */
  drive() {
    const L = this.left;
    if (!L.tracked) return false;
    this.gauntlet.setPose(L.gloveMatrix);
    this.gauntlet.updateMatrixWorld(); // the bones' parents, for this frame
    const hand = this.leftHand;
    for (const b of this.bones) {
      if (b.rigid) continue; // bind pose, rigid with the wrist (see above)
      const joint = hand.joints[b.name];
      if (!joint || !joint.visible) continue; // no pose this frame: keep the last one
      _parentInverse.copy(b.bone.parent.matrixWorld).invert();
      _m.multiplyMatrices(_parentInverse, joint.matrixWorld).multiply(this.jointToBone);
      _m.decompose(b.bone.position, b.bone.quaternion, b.bone.scale);
      b.bone.updateMatrixWorld(); // for any child bones later in the list
    }
    return true;
  }

  /** Equip start: remember the model root's and every bone's current world pose. */
  captureBlendStart() {
    this.gauntlet.updateMatrixWorld();
    this.gauntlet.anchor.matrixWorld.decompose(this.blendStartPosition, this.blendStartQuaternion, _s);
    for (const b of this.bones) b.bone.matrixWorld.decompose(b.startPosition, b.startQuaternion, _s);
  }

  /**
   * Equipping: blend the model root and every bone from the captured start
   * pose to the target (position lerp, quaternion slerp). The target is
   * recomputed by the caller every frame, so a moving hand is followed.
   * @param {number} e               Blend, 0 (start pose) .. 1 (target).
   * @param {THREE.Matrix4} anchorTarget  Model-root world matrix at the end (on the hand, or the desktop preview).
   * @param {boolean} useJoints      True: each bone ends on its joint (XR). False: bind pose under anchorTarget.
   */
  blendTo(e, anchorTarget, useJoints) {
    anchorTarget.decompose(_p1, _q1, _s);
    _p.lerpVectors(this.blendStartPosition, _p1, e);
    _q.slerpQuaternions(this.blendStartQuaternion, _q1, e);
    this.gauntlet.setPose(_m.compose(_p, _q, ONE));
    this.gauntlet.updateMatrixWorld();
    const hand = useJoints ? this.leftHand : null;
    for (const b of this.bones) {
      const joint = hand && !b.rigid ? hand.joints[b.name] : null;
      if (joint && joint.visible) _t.multiplyMatrices(joint.matrixWorld, this.jointToBone);
      else _t.multiplyMatrices(anchorTarget, b.restInAnchor);
      _t.decompose(_p1, _q1, _s);
      _p.lerpVectors(b.startPosition, _p1, e);
      _q.slerpQuaternions(b.startQuaternion, _q1, e);
      _parentInverse.copy(b.bone.parent.matrixWorld).invert();
      _m.compose(_p, _q, ONE).premultiply(_parentInverse);
      _m.decompose(b.bone.position, b.bone.quaternion, b.bone.scale);
      b.bone.updateMatrixWorld();
    }
  }

  /** Every bone back to its bind pose (the glove on its pedestal, the desktop preview). */
  reset() {
    for (const b of this.bones) {
      b.bone.position.copy(b.restPosition);
      b.bone.quaternion.copy(b.restQuaternion);
      b.bone.scale.copy(b.restScale);
    }
  }

  /** Stop listening for hands and take the debug hand out of the scene. */
  dispose() {
    for (const { hand, onConnected, onDisconnected } of this.listeners) {
      hand.removeEventListener('connected', onConnected);
      hand.removeEventListener('disconnected', onDisconnected);
    }
    this.listeners = [];
    if (this.leftHand && DEBUG_JOINTS) this.leftHand.removeFromParent();
    this.leftHand = null;
    this.left.tracked = false;
  }
}
