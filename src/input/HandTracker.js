/**
 * @file Reads WebXR hand-tracking joints each XR frame: the left wrist pose
 * (where the glove sits) and the right thumb and index fingertips (pinch).
 *
 * three.js only draws hand meshes if an XRHandModelFactory model is attached
 * to renderer.xr.getHand(i). We don't, and hide the hand groups just in case.
 */
import * as THREE from 'three';

/**
 * @param {XRSession} session
 * @param {'left'|'right'} handedness
 * @returns {XRHand|null}
 */
function findHand(session, handedness) {
  for (const source of session.inputSources) {
    if (source.hand && source.handedness === handedness) return source.hand;
  }
  return null;
}

export class HandTracker {
  /**
   * @param {THREE.WebGLRenderer} renderer XR-enabled renderer (supplies the reference space).
   */
  constructor(renderer) {
    this.renderer = renderer;
    for (let i = 0; i < 2; i++) renderer.xr.getHand(i).visible = false;
    /** @type {XRJointPose|null} Left wrist joint pose this frame, or null when untracked. */
    this.leftWristPose = null;
    /** True when both right fingertips were tracked this frame. */
    this.rightTracked = false;
    /** Right thumb tip, reference-space meters (valid when rightTracked). */
    this.thumbTip = new THREE.Vector3();
    /** Right index fingertip, reference-space meters (valid when rightTracked). */
    this.indexTip = new THREE.Vector3();
  }

  /**
   * Read this frame's joints.
   * @param {number} dt      Seconds since the last frame (unused).
   * @param {XRFrame} frame  The current XR frame.
   */
  update(dt, frame) {
    const refSpace = this.renderer.xr.getReferenceSpace();
    const left = findHand(frame.session, 'left');
    const wrist = left && left.get('wrist');
    this.leftWristPose = (wrist && frame.getJointPose(wrist, refSpace)) || null;

    const right = findHand(frame.session, 'right');
    const thumb = right && right.get('thumb-tip');
    const index = right && right.get('index-finger-tip');
    const thumbPose = thumb && frame.getJointPose(thumb, refSpace);
    const indexPose = index && frame.getJointPose(index, refSpace);
    this.rightTracked = Boolean(thumbPose && indexPose);
    if (!this.rightTracked) return;
    const t = thumbPose.transform.position;
    const ix = indexPose.transform.position;
    this.thumbTip.set(t.x, t.y, t.z);
    this.indexTip.set(ix.x, ix.y, ix.z);
  }

  /** Nothing to free; present for the system interface. */
  dispose() {}
}
