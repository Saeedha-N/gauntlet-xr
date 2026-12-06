/**
 * @file Reads the right hand's thumb and index fingertips (for the pinch) and
 * its wrist (the "Use your left hand" hint) each XR frame, and whether any
 * input source is a hand at all (the controllers hint). The left hand, which
 * wears the glove, is read by HandRig.
 *
 * three.js only draws hand meshes if an XRHandModelFactory model is attached
 * to renderer.xr.getHand(i). We don't, and hide the hand groups just in case
 * (HandRig shows the left one's joint axes with ?debug&joints).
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
    /** True when both right fingertips were tracked this frame. */
    this.rightTracked = false;
    /** Right thumb tip, reference-space meters (valid when rightTracked). */
    this.thumbTip = new THREE.Vector3();
    /** Right index fingertip, reference-space meters (valid when rightTracked). */
    this.indexTip = new THREE.Vector3();
    /** True when the right wrist was tracked this frame. */
    this.rightWristTracked = false;
    /** Right wrist, reference-space meters (valid when rightWristTracked). */
    this.rightWrist = new THREE.Vector3();
    /** True while at least one input source is a tracked-hand source (false with controllers). */
    this.handInputPresent = false;
  }

  /**
   * Read this frame's joints.
   * @param {number} dt      Seconds since the last frame (unused).
   * @param {XRFrame} frame  The current XR frame.
   */
  update(dt, frame) {
    const refSpace = this.renderer.xr.getReferenceSpace();
    this.handInputPresent = false;
    for (const source of frame.session.inputSources) if (source.hand) this.handInputPresent = true;
    const right = findHand(frame.session, 'right');
    const wrist = right && right.get('wrist');
    const wristPose = wrist && frame.getJointPose(wrist, refSpace);
    this.rightWristTracked = Boolean(wristPose);
    if (wristPose) {
      const w = wristPose.transform.position;
      this.rightWrist.set(w.x, w.y, w.z);
    }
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
