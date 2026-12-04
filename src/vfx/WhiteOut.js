/**
 * @file The white-out flash: a full-view warm-white quad drawn straight in
 * clip space, so it covers each eye exactly, like a quad on the camera but
 * with no near-plane or FOV fitting. Several flashes can overlap; the
 * brightest wins.
 */
import * as THREE from 'three';
import { WHITEOUT_ENABLED, WHITEOUT_COLOR, WHITEOUT_OPACITY, WHITEOUT_FADE } from '../config/constants.js';

export class WhiteOut {
  /**
   * @param {THREE.Scene} scene
   * @param {{ now: number }} clock Render loop clock, seconds.
   */
  constructor(scene, clock) {
    this.clock = clock;
    this.material = new THREE.ShaderMaterial({
      uniforms: { uColor: { value: new THREE.Color(WHITEOUT_COLOR) }, uOpacity: { value: 0 } },
      vertexShader: /* glsl */ `void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        uniform float uOpacity;
        void main() {
          gl_FragColor = vec4(uColor, uOpacity);
          #include <colorspace_fragment>
        }`,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1000;
    this.mesh.visible = false;
    scene.add(this.mesh);
    /** @type {{ start: number, hold: number }[]} */
    this.flashes = [];
  }

  /**
   * Schedule a flash (ignored when WHITEOUT_ENABLED is false).
   * @param {number} start  Render-clock seconds when it starts.
   * @param {number} hold   Seconds at full opacity before the WHITEOUT_FADE fade.
   */
  trigger(start, hold) {
    if (WHITEOUT_ENABLED) this.flashes.push({ start, hold });
  }

  /** Set this frame's opacity and drop finished flashes. */
  update() {
    const now = this.clock.now;
    let a = 0;
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const t = now - this.flashes[i].start;
      const hold = this.flashes[i].hold;
      if (t > hold + WHITEOUT_FADE) this.flashes.splice(i, 1);
      else if (t >= 0) a = Math.max(a, t <= hold ? 1 : 1 - (t - hold) / WHITEOUT_FADE);
    }
    this.material.uniforms.uOpacity.value = a * WHITEOUT_OPACITY;
    this.mesh.visible = a > 0;
  }

  /** Cancel every flash. */
  clear() {
    this.flashes.length = 0;
  }

  /** Free the GPU resources. */
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
