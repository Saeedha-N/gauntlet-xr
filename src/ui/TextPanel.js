/**
 * @file A small world-space text panel: text drawn on a canvas, shown on a
 * quad that faces the user, fading in and out. Changing the text of a visible
 * panel fades the old text out before the new one fades in.
 *
 * The panel draws on top of everything (no depth test), like a HUD element
 * placed in the room.
 */
import * as THREE from 'three';
import {
  HINT_FADE_TIME, HINT_FONT_SIZE, HINT_CANVAS_FONT_PX, HINT_PADDING, HINT_TEXT_COLOR, HINT_BACKGROUND,
  HINT_LINE_SPACING as LINE_SPACING, HINT_CANVAS_STEP as CANVAS_STEP,
} from '../config/constants.js';

export class TextPanel {
  /**
   * @param {THREE.Object3D} parent  Usually the scene.
   * @param {object} [options]
   * @param {number} [options.fontSize]       Meters per em.
   * @param {'center'|'left'} [options.align]
   * @param {string} [options.fontFamily]
   * @param {number} [options.fadeTime]       Seconds; 0 switches at once.
   */
  constructor(parent, { fontSize = HINT_FONT_SIZE, align = 'center', fontFamily = 'system-ui, sans-serif', fadeTime = HINT_FADE_TIME } = {}) {
    this.fontSize = fontSize;
    this.align = align;
    this.font = `600 ${HINT_CANVAS_FONT_PX}px ${fontFamily}`;
    this.fadeTime = fadeTime;
    this.canvas = document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.texture = null;
    this.material = new THREE.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, opacity: 0 });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.material);
    this.mesh.renderOrder = 1000;
    this.mesh.visible = false;
    parent.add(this.mesh);
    /** Text on the canvas now. */
    this.text = '';
    /** Text it should show once faded in, or null to stay hidden. */
    this.wanted = null;
    this.opacity = 0;
    this.draw(''); // so the material has its map (and final shader) from the start
  }

  /**
   * Fade in with `text` (or keep showing it).
   * @param {string} text  Lines separated by '\n'.
   */
  show(text) {
    this.wanted = text;
    if (this.opacity === 0 && text !== this.text) this.draw(text);
  }

  /** Fade out. */
  hide() {
    this.wanted = null;
  }

  /**
   * Redraw now, without a fade (the debug HUD).
   * @param {string} text
   */
  setText(text) {
    this.wanted = text;
    if (text !== this.text) this.draw(text);
  }

  /**
   * Advance the fade.
   * @param {number} dt Seconds.
   */
  update(dt) {
    const swapping = this.wanted !== null && this.wanted !== this.text;
    const target = this.wanted === null || swapping ? 0 : 1;
    const step = this.fadeTime > 0 ? dt / this.fadeTime : 1;
    this.opacity = target > this.opacity ? Math.min(target, this.opacity + step) : Math.max(target, this.opacity - step);
    if (swapping && this.opacity === 0) this.draw(this.wanted);
    this.material.opacity = this.opacity;
    this.mesh.visible = this.opacity > 0;
  }

  /**
   * Put the panel at `position`, facing `eye`.
   * @param {THREE.Vector3} position World.
   * @param {THREE.Vector3} eye      World position it turns toward.
   */
  place(position, eye) {
    this.mesh.position.copy(position);
    this.mesh.lookAt(eye);
  }

  /** @private */
  draw(text) {
    this.text = text;
    const g = this.ctx;
    const px = HINT_CANVAS_FONT_PX;
    const lines = text.split('\n');
    g.font = this.font;
    const textWidth = Math.max(...lines.map((l) => g.measureText(l).width));
    const pad = px * HINT_PADDING;
    const w = Math.ceil((textWidth + pad * 2) / CANVAS_STEP) * CANVAS_STEP;
    const h = Math.ceil((lines.length * px * LINE_SPACING + pad * 2) / CANVAS_STEP) * CANVAS_STEP;
    if (w !== this.canvas.width || h !== this.canvas.height || !this.texture) {
      // A texture can't change size once uploaded: make a new one.
      this.canvas.width = w;
      this.canvas.height = h;
      this.texture?.dispose();
      this.texture = new THREE.CanvasTexture(this.canvas);
      this.texture.colorSpace = THREE.SRGBColorSpace;
      this.material.map = this.texture;
      this.material.needsUpdate = true;
    }
    g.clearRect(0, 0, w, h);
    g.fillStyle = HINT_BACKGROUND;
    g.beginPath();
    g.roundRect(0, 0, w, h, pad);
    g.fill();
    g.font = this.font; // resizing the canvas resets the context state
    g.fillStyle = HINT_TEXT_COLOR;
    g.textBaseline = 'middle';
    g.textAlign = this.align;
    const x = this.align === 'center' ? w / 2 : pad;
    const top = (h - lines.length * px * LINE_SPACING) / 2;
    lines.forEach((l, i) => g.fillText(l, x, top + (i + 0.5) * px * LINE_SPACING));
    this.texture.needsUpdate = true;
    const height = (h / px) * this.fontSize;
    this.mesh.scale.set((height * w) / h, height, 1);
  }

  /** Remove the panel and free its resources. */
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
    this.texture?.dispose();
  }
}
