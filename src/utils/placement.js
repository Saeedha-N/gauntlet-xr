/**
 * @file Where the room layout is built from: the viewer's head position, its
 * horizontal view direction and the floor height. Computed once per AR
 * session from the first viewer pose (or fixed, for the desktop preview), then
 * handed to WearController (the glove pedestal) and StoneManager (the scatter).
 */
import * as THREE from 'three';
import { ASSUMED_EYE_HEIGHT, DESKTOP_HEAD_POSITION } from '../config/constants.js';

/**
 * @typedef {object} Placement
 * @property {THREE.Vector3} head     Head position, world meters.
 * @property {THREE.Vector3} forward  Horizontal unit view direction (head pitch ignored).
 * @property {number} floorY          Floor height, world meters.
 */

/**
 * @param {THREE.Vector3} headPosition
 * @param {THREE.Quaternion} headQuaternion
 * @param {number} floorY
 * @returns {Placement}
 */
export function placementFromHead(headPosition, headQuaternion, floorY) {
  const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(headQuaternion);
  forward.y = 0;
  if (forward.lengthSq() < 1e-6) forward.set(0, 0, -1); // looking straight up or down
  forward.normalize();
  return { head: headPosition.clone(), forward, floorY };
}

/**
 * @param {THREE.Vector3} headPosition
 * @param {THREE.Quaternion} headQuaternion
 * @param {boolean} usingFloor  True with a 'local-floor' reference space (floor at y = 0).
 * @returns {Placement} With only 'local', the floor is assumed ASSUMED_EYE_HEIGHT below the head.
 */
export function xrPlacement(headPosition, headQuaternion, usingFloor) {
  return placementFromHead(headPosition, headQuaternion, usingFloor ? 0 : headPosition.y - ASSUMED_EYE_HEIGHT);
}

/** @returns {Placement} The desktop preview's virtual viewer (floor at y = 0, looking along −Z). */
export function desktopPlacement() {
  return placementFromHead(new THREE.Vector3().fromArray(DESKTOP_HEAD_POSITION), new THREE.Quaternion(), 0);
}
