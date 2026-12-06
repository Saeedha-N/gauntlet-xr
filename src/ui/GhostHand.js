/**
 * @file The ghost hand: a translucent low-poly left hand (original geometry:
 * a box palm, capsule fingers and thumb, a short forearm) with a line outline,
 * that slides into the glove's cuff on a loop to show what to do.
 *
 * It rides on the glove's model root, so it follows the bob, sway and assist,
 * and it is built in the glove frame (fingers +Y, back of the hand −Z, thumb
 * −X), so it lines up with the glove as a hand wearing it would.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
  GHOST_LOOP_TIME, GHOST_FADE_IN_END, GHOST_SLIDE_END, GHOST_HOLD_END, GHOST_FADE_OUT_END, GHOST_START_OFFSET,
  GHOST_COLOR, GHOST_OPACITY, GHOST_EDGE_OPACITY, GHOST_EDGE_ANGLE, GHOST_HAND_SHAPE as S, HINT_FADE_TIME,
} from '../config/constants.js';
import { clamp01 } from '../utils/math.js';

/** @returns {THREE.BufferGeometry} The hand, in the glove frame, wrist at the origin. */
function buildHandGeometry() {
  const parts = [];
  const [pw, pl, pt] = S.palm;
  parts.push(new THREE.BoxGeometry(pw, pl, pt).translate(0, pl / 2, 0));
  const [fr, fl] = S.forearm;
  parts.push(new THREE.CylinderGeometry(fr, fr, fl, S.segments).translate(0, -fl / 2, 0));
  S.fingerX.forEach((x, i) => {
    const len = S.fingerLength[i];
    parts.push(new THREE.CapsuleGeometry(S.fingerRadius, len, 2, S.segments).translate(x, pl + len / 2, 0));
  });
  const a = THREE.MathUtils.degToRad(S.thumbAngleDeg);
  const [tx, ty] = S.thumbBase;
  parts.push(new THREE.CapsuleGeometry(S.thumbRadius, S.thumbLength, 2, S.segments)
    .rotateZ(a) // +Y toward −X
    .translate(tx - Math.sin(a) * S.thumbLength / 2, ty + Math.cos(a) * S.thumbLength / 2, 0));
  const merged = mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return merged;
}

export class GhostHand {
  /**
   * @param {THREE.Object3D} parent  The glove's model root (Gauntlet.anchor).
   */
  constructor(parent) {
    this.geometry = buildHandGeometry();
    this.edges = new THREE.EdgesGeometry(this.geometry, GHOST_EDGE_ANGLE);
    this.fillMaterial = new THREE.MeshBasicMaterial({ color: GHOST_COLOR, transparent: true, depthWrite: false, opacity: 0 });
    this.lineMaterial = new THREE.LineBasicMaterial({ color: GHOST_COLOR, transparent: true, depthWrite: false, opacity: 0 });
    this.group = new THREE.Group();
    const fill = new THREE.Mesh(this.geometry, this.fillMaterial);
    const lines = new THREE.LineSegments(this.edges, this.lineMaterial);
    fill.renderOrder = lines.renderOrder = 1; // after the glove, so the cuff hides the part inside it
    this.group.add(fill, lines);
    this.group.visible = false;
    parent.add(this.group);
    this.wanted = false;
    this.shown = 0; // 0..1 show/hide fade
    this.t = 0;     // s into the loop
  }

  /**
   * @param {boolean} on Show (looping) or fade out.
   */
  setVisible(on) {
    if (on && !this.wanted && this.shown === 0) this.t = 0; // start the loop from the top
    this.wanted = on;
  }

  /**
   * Advance the loop and the fade.
   * @param {number} dt Seconds.
   * @param {THREE.Vector3} wristOrigin The glove's wrist origin in its model frame.
   */
  update(dt, wristOrigin) {
    this.shown = clamp01(this.shown + (this.wanted ? 1 : -1) * (dt / HINT_FADE_TIME));
    this.group.visible = this.shown > 0;
    if (!this.group.visible) return;
    this.t = (this.t + dt) % GHOST_LOOP_TIME;
    const t = this.t;
    let alpha = 0;
    let offset = 0;
    if (t < GHOST_FADE_IN_END) {
      alpha = t / GHOST_FADE_IN_END;
      offset = GHOST_START_OFFSET;
    } else if (t < GHOST_SLIDE_END) {
      alpha = 1;
      offset = GHOST_START_OFFSET * (1 - THREE.MathUtils.smoothstep(t, GHOST_FADE_IN_END, GHOST_SLIDE_END));
    } else if (t < GHOST_HOLD_END) {
      alpha = 1;
    } else if (t < GHOST_FADE_OUT_END) {
      alpha = 1 - (t - GHOST_HOLD_END) / (GHOST_FADE_OUT_END - GHOST_HOLD_END);
    }
    this.fillMaterial.opacity = GHOST_OPACITY * alpha * this.shown;
    this.lineMaterial.opacity = GHOST_EDGE_OPACITY * alpha * this.shown;
    this.group.position.copy(wristOrigin).y -= offset; // back toward the user along the glove's −Y
  }

  /** Remove it and free its resources. */
  dispose() {
    this.group.removeFromParent();
    this.geometry.dispose();
    this.edges.dispose();
    this.fillMaterial.dispose();
    this.lineMaterial.dispose();
  }
}
