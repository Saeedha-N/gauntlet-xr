/**
 * @file The procedural lightning arcs, drawn as thick glowing ribbons: each
 * segment of a strip is a quad that faces the eye, with a white-hot core, a
 * tinted glow that falls off to the edges, and round ends so a jagged strip
 * reads as one continuous bolt. Everything goes in one indexed
 * mesh (one draw call), refilled every frame up to MAX_LINE_STRIPS. Additive,
 * depthWrite off, pulled a little toward the eye like the sprites so the glove
 * surface doesn't cut the glow.
 *
 * (WebGL draws LINES one pixel wide whatever the line width, which is why the
 * arcs aren't LineSegments.)
 */
import * as THREE from 'three';
import {
  MAX_LINE_STRIPS, ARC_SEGMENTS, ARC_WIDTH, ARC_CORE, ARC_CORE_WHITE, ARC_JOINT_OVERLAP, SPRITE_CAMERA_PULL,
} from '../config/constants.js';

const MAX_SEGMENTS = MAX_LINE_STRIPS * ARC_SEGMENTS;
const MAX_VERTS = MAX_SEGMENTS * 4; // a quad per segment

const RIBBON_VERT = /* glsl */ `
  attribute vec3 aOther;     // the segment's other end, world meters
  attribute vec2 aSideEnd;   // x: -1/+1 across the ribbon; y: 0 at the segment start, 1 at its end
  attribute vec4 aColor;     // linear tint, intensity
  attribute float aWidth;    // ribbon width, meters
  uniform float uPull;
  uniform float uOverlap;
  varying vec3 vTint;
  varying float vIntensity;
  varying float vAcross;
  varying float vAlong;      // meters along the segment from its start (negative / past vLen in the caps)
  varying float vLen;
  varying float vHalfWidth;
  void main() {
    vec3 p = (viewMatrix * vec4(position, 1.0)).xyz;
    vec3 o = (viewMatrix * vec4(aOther, 1.0)).xyz;
    vec3 along = aSideEnd.y > 0.5 ? p - o : o - p;  // start → end
    float len = length(along);
    along = len > 1e-6 ? along / len : vec3(1.0, 0.0, 0.0);
    vec3 across = cross(along, p);                  // perpendicular to the segment and the eye ray
    float acrossLen = length(across);
    across = acrossLen > 1e-8 ? across / acrossLen : vec3(0.0, 1.0, 0.0);
    // Run each quad past its ends for the round caps, so the joints of a jagged strip don't open gaps.
    float ext = aWidth * uOverlap;
    p += along * (aSideEnd.y * 2.0 - 1.0) * ext;
    vAlong = aSideEnd.y > 0.5 ? len + ext : -ext;
    vLen = len;
    vHalfWidth = aWidth * 0.5;
    p += across * aSideEnd.x * aWidth * 0.5;
    float d = length(p);
    p -= p / max(d, 1e-4) * min(uPull, d * 0.5);
    vTint = aColor.rgb;
    vIntensity = aColor.a;
    vAcross = aSideEnd.x;
    gl_Position = projectionMatrix * vec4(p, 1.0);
  }`;
const RIBBON_FRAG = /* glsl */ `
  uniform float uCore;
  uniform float uCoreWhite;
  varying vec3 vTint;
  varying float vIntensity;
  varying float vAcross;
  varying float vAlong;
  varying float vLen;
  varying float vHalfWidth;
  void main() {
    float x = abs(vAcross);
    float cap = max(-vAlong, vAlong - vLen) / vHalfWidth; // > 0 only past the segment's ends
    if (cap > 0.0) x = length(vec2(x, cap));
    float glow = max(1.0 - x, 0.0);
    glow *= glow; // 0 outside the ribbon: additive, so it adds nothing there (cheaper than discard on mobile GPUs)
    float core = 1.0 - smoothstep(uCore * 0.5, uCore, x);
    gl_FragColor = vec4((vTint * glow + vec3(uCoreWhite * core)) * vIntensity, 1.0);
    #include <colorspace_fragment>
  }`;

export class ArcLines {
  /**
   * @param {THREE.Scene} scene
   */
  constructor(scene) {
    this.positions = new Float32Array(MAX_VERTS * 3);
    this.others = new Float32Array(MAX_VERTS * 3);
    this.colors = new Float32Array(MAX_VERTS * 4);
    this.widths = new Float32Array(MAX_VERTS);
    const sideEnd = new Float32Array(MAX_VERTS * 2);
    const index = new Uint16Array(MAX_SEGMENTS * 6);
    for (let s = 0; s < MAX_SEGMENTS; s++) {
      // Vertices: start −, start +, end −, end +.
      sideEnd.set([-1, 0, 1, 0, -1, 1, 1, 1], s * 8);
      const v = s * 4;
      index.set([v, v + 2, v + 1, v + 1, v + 2, v + 3], s * 6);
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setIndex(new THREE.BufferAttribute(index, 1));
    this.geometry.setAttribute('aSideEnd', new THREE.BufferAttribute(sideEnd, 2));
    this.dynamicAttrs = [
      ['position', this.positions, 3], ['aOther', this.others, 3], ['aColor', this.colors, 4], ['aWidth', this.widths, 1],
    ].map(([name, array, size]) => {
      const a = new THREE.BufferAttribute(array, size).setUsage(THREE.DynamicDrawUsage);
      this.geometry.setAttribute(name, a);
      return a;
    });
    this.geometry.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({
      vertexShader: RIBBON_VERT,
      fragmentShader: RIBBON_FRAG,
      uniforms: {
        uPull: { value: SPRITE_CAMERA_PULL },
        uOverlap: { value: ARC_JOINT_OVERLAP },
        uCore: { value: ARC_CORE },
        uCoreWhite: { value: ARC_CORE_WHITE },
      },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 11;
    scene.add(this.mesh);
    this.segmentCount = 0;
    this.stripsUsed = 0;
  }

  /**
   * Queue one strip for this frame.
   * @param {Float32Array} pts       ARC_SEGMENTS + 1 points (xyz), world meters.
   * @param {THREE.Color} color      Linear colour of the glow.
   * @param {number} intensity       Brightness multiplier (the core and the glow).
   * @param {number} [width]         Ribbon width in meters.
   * @returns {boolean} False once MAX_LINE_STRIPS is reached.
   */
  strip(pts, color, intensity, width = ARC_WIDTH) {
    if (this.stripsUsed >= MAX_LINE_STRIPS) return false;
    this.stripsUsed++;
    const { positions, others, colors, widths } = this;
    for (let k = 0; k < ARC_SEGMENTS; k++) {
      const a = k * 3;
      const b = a + 3;
      const v0 = this.segmentCount * 4;
      for (let j = 0; j < 4; j++) {
        const v = v0 + j;
        const self = j < 2 ? a : b;
        const other = j < 2 ? b : a;
        positions[v * 3] = pts[self]; positions[v * 3 + 1] = pts[self + 1]; positions[v * 3 + 2] = pts[self + 2];
        others[v * 3] = pts[other]; others[v * 3 + 1] = pts[other + 1]; others[v * 3 + 2] = pts[other + 2];
        colors[v * 4] = color.r; colors[v * 4 + 1] = color.g; colors[v * 4 + 2] = color.b; colors[v * 4 + 3] = intensity;
        widths[v] = width;
      }
      this.segmentCount++;
    }
    return true;
  }

  /** Start a new frame with no strips. */
  beginFrame() {
    this.segmentCount = 0;
    this.stripsUsed = 0;
  }

  /** Upload this frame's strips. */
  endFrame() {
    const verts = this.segmentCount * 4;
    this.geometry.setDrawRange(0, this.segmentCount * 6);
    this.mesh.visible = verts > 0;
    if (verts) {
      for (const a of this.dynamicAttrs) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, verts * a.itemSize);
        a.needsUpdate = true;
      }
    }
  }

  /** Free the GPU resources. */
  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
