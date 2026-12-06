/**
 * @file The pedestal the glove hovers over before it is worn: a lathed
 * dark-bronze column with a bevelled top, a thin emissive warm ring round the
 * top edge, and a pulsing circle_05 glow decal on the top under the glove.
 * Ring and glow brighten with the left hand's proximity. Once equipping
 * starts it sinks and fades out, then hides; a reset brings it back.
 *
 * Everything is transparent from the start (opacity 1 until it fades), so
 * the fade never recompiles a shader. The geometry is rebuilt on placement,
 * because its height depends on the user's height.
 */
import * as THREE from 'three';
import {
  GLOVE_PEDESTAL_RADIUS, GLOVE_PEDESTAL_BEVEL, GLOVE_PEDESTAL_SEGMENTS, GLOVE_PEDESTAL_COLOR,
  GLOVE_PEDESTAL_METALNESS, GLOVE_PEDESTAL_ROUGHNESS, GLOVE_PEDESTAL_RING_COLOR, GLOVE_PEDESTAL_RING_TUBE, GLOVE_PEDESTAL_RING_TUBE_SEGMENTS,
  GLOVE_PEDESTAL_RING_EMISSIVE_MIN, GLOVE_PEDESTAL_RING_EMISSIVE_MAX, GLOVE_PEDESTAL_GLOW_SIZE,
  GLOVE_PEDESTAL_GLOW_COLOR, GLOVE_PEDESTAL_GLOW_OPACITY, GLOVE_PEDESTAL_GLOW_PULSE_DEPTH,
  GLOVE_PEDESTAL_GLOW_PULSE_FREQ, GLOVE_PEDESTAL_GLOW_PROXIMITY_BOOST, GLOVE_PEDESTAL_GLOW_LIFT,
  GLOVE_PEDESTAL_SINK_DEPTH, GLOVE_PEDESTAL_SINK_TIME,
} from '../config/constants.js';
import { clamp01, easeOut } from '../utils/math.js';

export class GlovePedestal {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    scene.add(this.group);
    this.columnMaterial = new THREE.MeshStandardMaterial({
      color: GLOVE_PEDESTAL_COLOR,
      metalness: GLOVE_PEDESTAL_METALNESS,
      roughness: GLOVE_PEDESTAL_ROUGHNESS, // no envMap: it uses scene.environment
      transparent: true,
    });
    this.column = new THREE.Mesh(new THREE.BufferGeometry(), this.columnMaterial);
    this.ringMaterial = new THREE.MeshStandardMaterial({
      color: 0x000000,
      emissive: GLOVE_PEDESTAL_RING_COLOR,
      emissiveIntensity: GLOVE_PEDESTAL_RING_EMISSIVE_MIN,
      transparent: true,
    });
    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(GLOVE_PEDESTAL_RADIUS, GLOVE_PEDESTAL_RING_TUBE, GLOVE_PEDESTAL_RING_TUBE_SEGMENTS, GLOVE_PEDESTAL_SEGMENTS),
      this.ringMaterial,
    );
    this.ring.rotation.x = Math.PI / 2;
    this.glowMaterial = new THREE.MeshBasicMaterial({
      color: GLOVE_PEDESTAL_GLOW_COLOR,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      opacity: GLOVE_PEDESTAL_GLOW_OPACITY,
    });
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(GLOVE_PEDESTAL_GLOW_SIZE, GLOVE_PEDESTAL_GLOW_SIZE), this.glowMaterial);
    this.glow.rotation.x = -Math.PI / 2;
    this.glow.renderOrder = 2;
    this.group.add(this.column, this.ring, this.glow);
    /** Floor point under the column's axis, world. */
    this.base = new THREE.Vector3();
    /** Column height, meters. */
    this.height = 0;
    this.opacity = 1;
    this.sinkStart = -1;   // clock time the sink started, or -1
    this.fadeInStart = -1; // clock time a reset fade-in started, or -1
    this.fadeInTime = 0;
  }

  /**
   * @param {THREE.Texture} glowTexture circle_05.
   */
  init(glowTexture) {
    this.glowMaterial.map = glowTexture;
    this.glowMaterial.needsUpdate = true;
  }

  /**
   * Stand it on the floor with its top at `height`.
   * @param {THREE.Vector3} base  Floor point under its axis.
   * @param {number} height       Meters.
   */
  place(base, height) {
    this.base.copy(base);
    this.height = height;
    const r = GLOVE_PEDESTAL_RADIUS;
    const b = Math.min(GLOVE_PEDESTAL_BEVEL, height / 2);
    // Profile from the bottom centre round to the top centre. Each corner is
    // doubled so the lathe gives the side, bevel and top their own normals.
    const profile = [
      [0, 0], [r, 0], [r, 0], [r, height - b], [r, height - b], [r - b, height], [r - b, height], [0, height],
    ].map(([x, y]) => new THREE.Vector2(x, y));
    this.column.geometry.dispose();
    this.column.geometry = new THREE.LatheGeometry(profile, GLOVE_PEDESTAL_SEGMENTS);
    this.ring.position.y = height - b;
    this.glow.position.y = height + GLOVE_PEDESTAL_GLOW_LIFT;
    this.group.position.copy(base);
    this.show(0, 0);
  }

  /** @returns {THREE.Vector3} New vector: the centre of the top, world (at full height). */
  topCenter() {
    return this.base.clone().setY(this.base.y + this.height);
  }

  /**
   * Back at full height, fading in.
   * @param {number} now       Clock seconds.
   * @param {number} fadeTime  Seconds (0: at once).
   */
  show(now, fadeTime) {
    this.sinkStart = -1;
    this.group.position.y = this.base.y;
    this.group.visible = true;
    this.fadeInStart = fadeTime > 0 ? now : -1;
    this.fadeInTime = fadeTime;
    this.setOpacity(fadeTime > 0 ? 0 : 1);
  }

  /** Hide at once (before placement). */
  hide() {
    this.group.visible = false;
    this.sinkStart = -1;
    this.fadeInStart = -1;
  }

  /**
   * Start sinking and fading out (equip start).
   * @param {number} now Clock seconds.
   */
  sink(now) {
    if (this.group.visible && this.sinkStart < 0) this.sinkStart = now;
    this.fadeInStart = -1;
  }

  /**
   * Per frame: the sink or fade-in, and the ring and glow levels.
   * @param {number} now        Clock seconds.
   * @param {number} proximity  0..1, the left hand's closeness to the glove.
   */
  update(now, proximity) {
    if (!this.group.visible) return;
    if (this.sinkStart >= 0) {
      const u = clamp01((now - this.sinkStart) / GLOVE_PEDESTAL_SINK_TIME);
      this.group.position.y = this.base.y - GLOVE_PEDESTAL_SINK_DEPTH * easeOut(u);
      this.setOpacity(1 - u);
      if (u >= 1) this.hide();
    } else if (this.fadeInStart >= 0) {
      const u = clamp01((now - this.fadeInStart) / this.fadeInTime);
      this.setOpacity(u);
      if (u >= 1) this.fadeInStart = -1;
    }
    this.ringMaterial.emissiveIntensity = THREE.MathUtils.lerp(GLOVE_PEDESTAL_RING_EMISSIVE_MIN, GLOVE_PEDESTAL_RING_EMISSIVE_MAX, proximity);
    const pulse = 1 + GLOVE_PEDESTAL_GLOW_PULSE_DEPTH * Math.sin(now * GLOVE_PEDESTAL_GLOW_PULSE_FREQ * Math.PI * 2);
    this.glowMaterial.opacity = (GLOVE_PEDESTAL_GLOW_OPACITY * pulse + GLOVE_PEDESTAL_GLOW_PROXIMITY_BOOST * proximity) * this.opacity;
  }

  /** @private */
  setOpacity(a) {
    this.opacity = a;
    this.columnMaterial.opacity = a;
    this.ringMaterial.opacity = a;
  }

  /** Remove it and free its resources. */
  dispose() {
    this.group.removeFromParent();
    this.column.geometry.dispose();
    this.ring.geometry.dispose();
    this.glow.geometry.dispose();
    this.columnMaterial.dispose();
    this.ringMaterial.dispose();
    this.glowMaterial.dispose();
  }
}
