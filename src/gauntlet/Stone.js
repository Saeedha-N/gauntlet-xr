/**
 * @file One stone: its mesh, matching socket, tint and state (free, held,
 * seating or fitted), plus the seat animation into its socket.
 *
 * Scale and glow are applied each frame by StoneManager.update().
 */
import * as THREE from 'three';
import { DISPLAY_SCALE_FREE, FIT_SEAT_DURATION } from '../config/constants.js';

const _scale = new THREE.Vector3();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export class Stone {
  /**
   * @param {object} options
   * @param {import('../config/stones.js').StoneDef} options.def
   * @param {THREE.Object3D} options.object          The stone mesh (taken off the glove).
   * @param {THREE.Object3D|null} options.socket     Its socket on the glove (it rides on a bone), or null if it has none.
   * @param {THREE.Vector3|null} options.socketLocal Socket position in the glove frame, bind pose.
   * @param {THREE.Vector3} options.seatNormalLocal  Direction the stone's table faces when seated, in the socket's frame.
   * @param {THREE.Quaternion} options.restQuat      Free orientation: table facing up.
   * @param {{ material: THREE.MeshStandardMaterial, base: number }[]} options.mats  Materials and their base emissive intensity.
   * @param {number} options.radius                  Bounding radius at model scale, meters.
   * @param {THREE.Mesh} options.pedestal
   */
  constructor({ def, object, socket, socketLocal, seatNormalLocal, restQuat, mats, radius, pedestal }) {
    this.name = def.name;
    this.tint = new THREE.Color(def.tint);
    this.playbackRate = def.playbackRate;
    this.object = object;
    this.socket = socket;
    this.socketLocal = socketLocal;
    this.seatNormalLocal = seatNormalLocal;
    this.restQuat = restQuat;
    this.mats = mats;
    this.radius = radius;
    this.pedestal = pedestal;
    /** Scatter position in the room (or the desktop row), world meters. */
    this.home = new THREE.Vector3();
    this.hovered = false;
    // Held near its socket: shrink goes 1 → 0 and charge 0 → 1 as it approaches.
    this.inRange = false;
    this.shrink = 1;
    this.charge = 0;
    this.seating = false;
    this.seatT = 0;
    this.seatFromPos = new THREE.Vector3();
    this.seatFromQuat = new THREE.Quaternion();
    this.seatFromScale = 1;
    this.fitted = false;
    /** Seconds (render loop clock) when it was seated. */
    this.fittedAt = 0;
    this.glowPhase = Math.random() * Math.PI * 2;
  }

  /**
   * The socket's current world pose.
   * @param {THREE.Vector3} pos      Receives the position.
   * @param {THREE.Quaternion} quat  Receives the orientation.
   */
  socketPose(pos, quat) {
    this.socket.matrixWorld.decompose(pos, quat, _scale);
  }

  /**
   * The seat normal where the socket is now (it turns with its bone).
   * @param {THREE.Vector3} out
   * @returns {THREE.Vector3} out: world direction the seated stone's table faces.
   */
  seatNormalWorld(out) {
    return out.copy(this.seatNormalLocal).transformDirection(this.socket.matrixWorld);
  }

  /**
   * @param {number} factor × base emissive intensity.
   */
  setEmissive(factor) {
    for (const m of this.mats) m.material.emissiveIntensity = m.base * factor;
  }

  /**
   * Back to its scatter position, free, at full display size.
   * @param {THREE.Object3D} root The stones' world-space parent.
   */
  resetToHome(root) {
    root.add(this.object);
    this.object.position.copy(this.home);
    this.object.quaternion.copy(this.restQuat);
    this.object.scale.setScalar(DISPLAY_SCALE_FREE);
    this.inRange = false;
    this.shrink = 1;
    this.charge = 0;
    this.seating = false;
    this.fitted = false;
    for (const m of this.mats) {
      m.material.emissiveIntensity = m.base;
      m.material.opacity = 1; // it may have faded with the glove while seated
    }
  }

  /** Start the ease-in move from where it is now into its socket. */
  startSeat() {
    this.inRange = false;
    this.charge = 0;
    this.seating = true;
    this.seatT = 0;
    this.seatFromPos.copy(this.object.position);
    this.seatFromQuat.copy(this.object.quaternion);
    this.seatFromScale = this.object.scale.x;
  }

  /**
   * Advance the seat move, chasing the socket's current pose (the glove keeps moving).
   * @param {number} dt Seconds.
   * @returns {boolean} True once it has arrived.
   */
  updateSeat(dt) {
    this.seatT += dt;
    const u = Math.min(1, this.seatT / FIT_SEAT_DURATION);
    const e = u * u; // ease-in
    this.socketPose(_pos, _quat);
    this.object.position.lerpVectors(this.seatFromPos, _pos, e);
    this.object.quaternion.slerpQuaternions(this.seatFromQuat, _quat, e);
    this.object.scale.setScalar(THREE.MathUtils.lerp(this.seatFromScale, 1, e));
    return u >= 1;
  }

  /**
   * Parent it to its socket at identity: exactly where it sat in the model.
   * @param {number} now Seconds, render loop clock.
   */
  seat(now) {
    this.seating = false;
    this.fitted = true;
    this.fittedAt = now;
    this.socket.add(this.object);
    this.object.position.set(0, 0, 0);
    this.object.quaternion.identity();
    this.object.scale.setScalar(1);
    this.object.updateMatrixWorld(true);
  }
}
