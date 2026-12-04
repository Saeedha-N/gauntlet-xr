/**
 * @file Pooled additive sprites: one instanced quad (one draw call) per VFX
 * texture, refilled every frame from what the effects push (immediate mode).
 *
 * The instance buffers are sized once, so nothing is allocated per frame or
 * per effect. A sprite either billboards with a free rotation, or (with
 * `axis`) stretches its width along a world direction while still facing the
 * eye. Materials are additive with depthWrite off; sprites are pulled a little
 * toward the eye so the glove surface doesn't cut them.
 */
import * as THREE from 'three';
import { MAX_PARTICLES, MAX_CRAWL_SPRITES, SPRITE_BATCH_CAPACITY, SPRITE_CAMERA_PULL, SPARK_TEXTURE } from '../config/constants.js';
import { VFX_TEXTURE_NAMES } from '../config/assets.js';

const SPRITE_VERT = /* glsl */ `
  attribute vec3 iPos;
  attribute vec4 iSizeRot;   // width, height, rotation (rad), opacity
  attribute vec3 iColor;
  attribute vec3 iAxis;      // zero: free billboard; else width runs along this world direction
  uniform float uPull;
  varying vec2 vUv;
  varying vec4 vColor;
  void main() {
    vUv = uv;
    vColor = vec4(iColor, iSizeRot.w);
    vec4 mv = viewMatrix * vec4(iPos, 1.0);
    float d = length(mv.xyz);
    mv.xyz -= mv.xyz / max(d, 1e-4) * min(uPull, d * 0.5);
    float c = cos(iSizeRot.z), s = sin(iSizeRot.z);
    vec2 xd = vec2(c, s);
    if (dot(iAxis, iAxis) > 0.0) {
      vec2 a = (viewMatrix * vec4(iAxis, 0.0)).xy;
      if (dot(a, a) > 1e-10) {
        a = normalize(a);
        xd = vec2(a.x * c - a.y * s, a.x * s + a.y * c);
      }
    }
    vec2 yd = vec2(-xd.y, xd.x);
    mv.xy += xd * (position.x * iSizeRot.x) + yd * (position.y * iSizeRot.y);
    gl_Position = projectionMatrix * mv;
  }`;
const SPRITE_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  varying vec2 vUv;
  varying vec4 vColor;
  void main() {
    vec4 t = texture2D(uMap, vUv);
    gl_FragColor = vec4(vColor.rgb * t.rgb, t.a * vColor.a);
    #include <colorspace_fragment>
  }`;

const ZERO = new THREE.Vector3();

/** One texture's instanced quad and its per-frame instance buffers. */
export class SpriteBatch {
  /**
   * @param {THREE.Scene} scene
   * @param {THREE.PlaneGeometry} quad  Shared 1×1 quad.
   * @param {THREE.Texture} texture
   * @param {number} capacity           Most sprites per frame.
   */
  constructor(scene, quad, texture, capacity) {
    this.capacity = capacity;
    this.count = 0;
    this.pos = new Float32Array(capacity * 3);
    this.sizeRot = new Float32Array(capacity * 4);
    this.color = new Float32Array(capacity * 3);
    this.axis = new Float32Array(capacity * 3);
    const g = new THREE.InstancedBufferGeometry();
    g.index = quad.index;
    g.setAttribute('position', quad.getAttribute('position'));
    g.setAttribute('uv', quad.getAttribute('uv'));
    this.attrs = [['iPos', this.pos, 3], ['iSizeRot', this.sizeRot, 4], ['iColor', this.color, 3], ['iAxis', this.axis, 3]]
      .map(([name, array, size]) => {
        const a = new THREE.InstancedBufferAttribute(array, size);
        a.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute(name, a);
        return a;
      });
    g.instanceCount = 0;
    this.geometry = g;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: texture }, uPull: { value: SPRITE_CAMERA_PULL } },
      vertexShader: SPRITE_VERT,
      fragmentShader: SPRITE_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    this.mesh.frustumCulled = false; // instances are placed in the shader
    this.mesh.renderOrder = 10;
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  /**
   * Queue one sprite for this frame.
   * @param {THREE.Vector3} p        World position.
   * @param {number} w               Width, meters.
   * @param {number} h               Height, meters.
   * @param {number} rot             Rotation, radians.
   * @param {THREE.Color} color      Linear tint.
   * @param {number} opacity         0..1 (clamped).
   * @param {THREE.Vector3} [axis]   World direction to stretch the width along.
   * @returns {boolean} False if it was skipped (full, invisible or zero-sized).
   */
  add(p, w, h, rot, color, opacity, axis = ZERO) {
    if (this.count >= this.capacity || opacity <= 0.003 || w <= 0 || h <= 0) return false;
    const i = this.count++;
    this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
    this.sizeRot[i * 4] = w; this.sizeRot[i * 4 + 1] = h; this.sizeRot[i * 4 + 2] = rot; this.sizeRot[i * 4 + 3] = Math.min(opacity, 1);
    this.color[i * 3] = color.r; this.color[i * 3 + 1] = color.g; this.color[i * 3 + 2] = color.b;
    this.axis[i * 3] = axis.x; this.axis[i * 3 + 1] = axis.y; this.axis[i * 3 + 2] = axis.z;
    return true;
  }

  /** Send this frame's instances to the GPU. */
  upload() {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
  }

  /** Free the GPU resources. */
  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** All the sprite batches, one per VFX texture, plus the arc-crawl sprite budget. */
export class SpritePool {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.scene = scene;
    this.quad = new THREE.PlaneGeometry(1, 1);
    /** @type {Record<string, SpriteBatch>} */
    this.batches = {};
    this.crawlSpritesUsed = 0;
  }

  /**
   * Create a batch per texture, in VFX_TEXTURE_NAMES order.
   * @param {Record<string, THREE.Texture>} textures Loaded (or fallback) textures by name.
   */
  init(textures) {
    for (const name of VFX_TEXTURE_NAMES) {
      const capacity = name === SPARK_TEXTURE ? MAX_PARTICLES + 16 : SPRITE_BATCH_CAPACITY;
      this.batches[name] = new SpriteBatch(this.scene, this.quad, textures[name], capacity);
    }
  }

  /**
   * Queue a sprite with texture `name`; see SpriteBatch.add() for the rest.
   * @param {string} name
   * @param {THREE.Vector3} p
   * @param {number} w
   * @param {number} h
   * @param {number} rot
   * @param {THREE.Color} color
   * @param {number} opacity
   * @param {THREE.Vector3} [axis]
   * @returns {boolean}
   */
  add(name, p, w, h, rot, color, opacity, axis) {
    return this.batches[name].add(p, w, h, rot, color, opacity, axis);
  }

  /**
   * Like add(), but counts against the per-frame MAX_CRAWL_SPRITES budget
   * shared by every arc crawl.
   * @returns {boolean} False once the budget is used up.
   */
  addCrawl(name, p, w, h, rot, color, opacity, axis) {
    if (this.crawlSpritesUsed >= MAX_CRAWL_SPRITES) return false;
    if (this.add(name, p, w, h, rot, color, opacity, axis)) this.crawlSpritesUsed++;
    return true;
  }

  /** Start a new frame: empty every batch and the crawl budget. */
  beginFrame() {
    for (const name in this.batches) this.batches[name].count = 0;
    this.crawlSpritesUsed = 0;
  }

  /** Upload every batch. */
  endFrame() {
    for (const name in this.batches) this.batches[name].upload();
  }

  /** Free every batch. */
  dispose() {
    for (const name in this.batches) this.batches[name].dispose();
    this.batches = {};
    this.quad.dispose();
  }
}
