/**
 * @file Drives the skinned glove from WebXR hand tracking. Every bone of
 * Glove_Rig is named after a WebXR hand joint ('wrist', 'thumb-metacarpal',
 * …, 'pinky-finger-tip'); each XR frame each bone takes the pose of the
 * left-hand joint with the same name, from three's hand group
 * (renderer.xr.getHand):
 *
 *   bone.matrix = inverse(bone.parent.matrixWorld) · joint.matrixWorld · jointToBone
 *
 * then decomposed into the bone's position, quaternion and scale. A joint with
 * no pose this frame keeps its bone's last pose. The four finger metacarpals
 * are the exception (WRIST_RIGID_BONES): they stay in their bind pose against
 * the wrist. The glove frame (the model
 * root, which the forearm effects, the hum and the FPS readout use) follows the
 * wrist joint, placed so the wrist bone lands exactly on it; without a wrist
 * pose the glove is hidden.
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
const _m = new THREE.Matrix4();
const _parentInverse = new THREE.Matrix4();
const _v = new THREE.Vector3();

/**
 * @typedef {object} RigBone
 * @property {THREE.Bone} bone
 * @property {string} name             The WebXR joint name it follows.
 * @property {THREE.Vector3} restPosition
 * @property {THREE.Quaternion} restQuaternion
 * @property {THREE.Vector3} restScale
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
    rig.traverse((o) => {
      if (!o.isBone) return;
      this.bones.push({
        bone: o,
        name: o.name,
        restPosition: o.position.clone(),
        restQuaternion: o.quaternion.clone(),
        restScale: o.scale.clone(),
      });
    });

    // Which bone axis points along the bone? Look from the wrist toward the
    // middle-finger metacarpal, in the wrist bone's own frame.
    const toward = rig.getObjectByName(DIRECTION_JOINT);
    model.updateWorldMatrix(true, true);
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
   * Pose the glove from this XR frame's left-hand joints (three has already
   * updated the joint groups for this frame).
   * @param {number} dt      Seconds since the last frame (unused).
   * @param {XRFrame} frame  The current XR frame (unused).
   */
  update(dt, frame) {
    const hand = this.leftHand;
    const wristJoint = hand && hand.joints[WRIST];
    if (!wristJoint || !wristJoint.visible || !this.bones.length) {
      this.gauntlet.setXRPose(null); // left hand not tracked: hide the glove
      return;
    }
    // Joint groups aren't in the scene, so bring their world matrices up to date here.
    hand.updateMatrixWorld(true);

    // Glove frame: where the model root must be for the wrist bone to sit on the wrist joint.
    _m.multiplyMatrices(wristJoint.matrixWorld, this.jointToBone).multiply(this.gauntlet.wristRestInverse);
    this.gauntlet.setXRPose(_m);
    this.gauntlet.updateMatrixWorld(); // the bones' parents, for this frame

    for (const b of this.bones) {
      if (WRIST_RIGID_BONES.has(b.name)) continue; // bind pose, rigid with the wrist (see above)
      const joint = hand.joints[b.name];
      if (!joint || !joint.visible) continue; // no pose this frame: keep the last one
      _parentInverse.copy(b.bone.parent.matrixWorld).invert();
      _m.multiplyMatrices(_parentInverse, joint.matrixWorld).multiply(this.jointToBone);
      _m.decompose(b.bone.position, b.bone.quaternion, b.bone.scale);
      b.bone.updateMatrixWorld(); // for any child bones later in the list
    }
  }

  /** Back to the bind pose (the desktop preview), e.g. when the XR session ends. */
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
  }
}
