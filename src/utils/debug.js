/**
 * @file The DEBUG flag, a debug logger, and the DEBUG-only FPS readout and
 * HUD (glove state and the equip conditions).
 *
 * DEBUG is on when DEBUG_DEFAULT is true or the page URL has ?debug.
 * DEBUG_JOINTS is on with ?debug&joints (axes on every left-hand joint).
 */
import * as THREE from 'three';
import {
  DEBUG_DEFAULT, FPS_UPDATE_INTERVAL, FPS_TARGET, FPS_PANEL_WIDTH, FPS_PANEL_OFFSET,
  DEBUG_HUD_INTERVAL, DEBUG_HUD_OFFSET, DEBUG_HUD_FONT_SIZE,
} from '../config/constants.js';
import { TextPanel } from '../ui/TextPanel.js';

/** True when debug logging and the FPS readout are on. */
export const DEBUG = DEBUG_DEFAULT || new URLSearchParams(location.search).has('debug');

/** True with ?debug&joints: HandRig draws small axes on each tracked left-hand joint. */
export const DEBUG_JOINTS = DEBUG && new URLSearchParams(location.search).has('joints');

/**
 * console.log, but only when DEBUG is on. For per-frame logs, test DEBUG first
 * so the message isn't built at all when it is off.
 * @param {...unknown} args
 */
export function debugLog(...args) {
  if (DEBUG) console.log(...args);
}

const CANVAS_WIDTH = 128;
const CANVAS_HEIGHT = 48;

/**
 * Frames-per-second readout: a small sprite on the glove cuff (readable in the
 * headset) plus a corner label on the desktop page.
 */
export class FpsReadout {
  /**
   * @param {object} options
   * @param {THREE.Object3D} options.parent     Object the sprite rides on (the glove model).
   * @param {() => string}   options.getStats   Extra text for the desktop label.
   */
  constructor({ parent, getStats }) {
    const canvas = document.createElement('canvas');
    canvas.width = CANVAS_WIDTH;
    canvas.height = CANVAS_HEIGHT;
    this.ctx = canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(canvas);
    this.panel = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.texture, depthTest: false, transparent: true }));
    this.panel.scale.set(FPS_PANEL_WIDTH, (FPS_PANEL_WIDTH * canvas.height) / canvas.width, 1);
    this.panel.position.fromArray(FPS_PANEL_OFFSET);
    this.panel.renderOrder = 1001;
    parent.add(this.panel);
    this.el = document.createElement('div');
    this.el.style.cssText = 'position:fixed;top:8px;left:8px;font:12px monospace;color:#8f8;background:#0008;padding:2px 6px';
    document.body.appendChild(this.el);
    this.getStats = getStats;
    this.frames = 0;
    this.since = 0;
  }

  /**
   * Count a frame; redraw every FPS_UPDATE_INTERVAL seconds.
   * @param {number} now Seconds, from the render loop clock.
   */
  update(now) {
    this.frames++;
    if (!this.since) this.since = now;
    if (now - this.since < FPS_UPDATE_INTERVAL) return;
    const value = this.frames / (now - this.since);
    this.frames = 0;
    this.since = now;
    const label = `${value.toFixed(0)} fps`;
    const g = this.ctx;
    g.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    g.fillStyle = 'rgba(0,0,0,0.6)';
    g.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    g.fillStyle = value >= FPS_TARGET - 1 ? '#7f7' : '#f66';
    g.font = 'bold 30px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 64, 25);
    this.texture.needsUpdate = true;
    this.el.textContent = `${label}  ${this.getStats()}`;
  }

  /** Remove the sprite and label and free their GPU resources. */
  dispose() {
    this.panel.removeFromParent();
    this.panel.material.dispose();
    this.texture.dispose();
    this.el.remove();
  }
}

const _hudPos = new THREE.Vector3();

/**
 * A few lines of debug text, head-locked at the lower left of the view (in
 * the headset) and in a corner label on the desktop page. Redrawn every
 * DEBUG_HUD_INTERVAL seconds.
 */
export class DebugHud {
  /**
   * @param {THREE.Scene} scene
   * @param {() => string[]} getLines  The lines to show.
   */
  constructor(scene, getLines) {
    this.getLines = getLines;
    this.panel = new TextPanel(scene, { fontSize: DEBUG_HUD_FONT_SIZE, align: 'left', fontFamily: 'monospace', fadeTime: 0 });
    this.el = document.createElement('pre');
    this.el.style.cssText = 'position:fixed;top:28px;left:8px;margin:0;font:12px monospace;color:#fc8;background:#0008;padding:2px 6px';
    document.body.appendChild(this.el);
    this.since = -Infinity;
  }

  /**
   * @param {number} now  Seconds, render loop clock.
   * @param {number} dt   Seconds.
   * @param {{ position: THREE.Vector3, quaternion: THREE.Quaternion }} head
   */
  update(now, dt, head) {
    if (now - this.since >= DEBUG_HUD_INTERVAL) {
      this.since = now;
      const text = this.getLines().join('\n');
      this.panel.setText(text);
      this.el.textContent = text;
    }
    _hudPos.fromArray(DEBUG_HUD_OFFSET).applyQuaternion(head.quaternion).add(head.position);
    this.panel.mesh.position.copy(_hudPos);
    this.panel.mesh.quaternion.copy(head.quaternion);
    this.panel.update(dt);
  }

  /** Remove the panel and the label. */
  dispose() {
    this.panel.dispose();
    this.el.remove();
  }
}
