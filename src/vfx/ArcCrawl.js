/**
 * @file The arc crawl: electricity crawling over the glove and up the forearm
 * after a fit (and, denser and in every tint, for the complete surge).
 *
 * Layers: spark_01..04 crackle billboards that swap texture every 2–3 frames;
 * spark_05/06 bolts running from the wrist toward the elbow; star_01 glints;
 * scorch_03 energy dust; and jagged glowing arcs (ArcLines ribbons) from the
 * socket(s) whose midpoints are regenerated every frame. Everything thins out and fades over
 * the last CRAWL_FADE_OUT seconds. Sprites share the MAX_CRAWL_SPRITES budget.
 */
import * as THREE from 'three';
import {
  CRAWL_FADE_OUT, FOREARM_LENGTH, FOREARM_LATERAL_SPREAD, SURFACE_LIFT,
  CRACKLE_MIN, CRACKLE_MAX, CRACKLE_SWAP_FRAMES_MIN, CRACKLE_SWAP_FRAMES_MAX, CRACKLE_SIZE_MIN, CRACKLE_SIZE_MAX,
  CRACKLE_OPACITY, CRACKLE_HOP_CHANCE, BOLT_COUNT, BOLT_LENGTH_MIN, BOLT_LENGTH_MAX, BOLT_WIDTH, BOLT_SPEED_MIN,
  BOLT_SPEED_MAX, BOLT_ON_CHANCE, BOLT_OPACITY, GLINT_RATE, GLINT_SLOTS, GLINT_LIFE_MIN, GLINT_LIFE_MAX,
  GLINT_SIZE_MIN, GLINT_SIZE_MAX, GLINT_VIOLET, GLINT_VIOLET_CHANCE, DUST_COUNT, DUST_SIZE_MIN, DUST_SIZE_MAX,
  DUST_OPACITY, DUST_SPEED, DUST_SPIN, ARC_MIN, ARC_MAX, ARC_REACH_START, ARC_REACH_END, ARC_SPREAD_TIME,
  ARC_RETARGET_MIN, ARC_RETARGET_MAX, ARC_JITTER, ARC_BULGE, ARC_INTENSITY, ARC_FLICKER, ARC_SEGMENTS,
  MAX_LINE_STRIPS, ARC_FIT_BOOST_TIME,
} from '../config/constants.js';
import { clamp01, fadeOut, pick, randInt } from '../utils/math.js';

const WHITE = new THREE.Color(1, 1, 1);
const CRACKLE_TEXTURES = ['spark_01', 'spark_02', 'spark_03', 'spark_04'];
const BOLT_TEXTURES = ['spark_05', 'spark_06'];
const GLINT_VIOLET_COLOR = new THREE.Color(GLINT_VIOLET);
const arcPoints = new Float32Array((ARC_SEGMENTS + 1) * 3);
const _cp = new THREE.Vector3();
const _cn = new THREE.Vector3();
const _ca = new THREE.Vector3();
const _cb = new THREE.Vector3();
const _cm = new THREE.Vector3();
const _ar = new THREE.Vector3();
const _cq = new THREE.Quaternion();

export class ArcCrawl {
  /**
   * @param {object} options
   * @param {number} options.start     Render-clock seconds when it starts.
   * @param {number} options.duration  Seconds.
   * @param {import('../gauntlet/Stone.js').Stone[]} options.sources  Fitted stones the arcs start from.
   * @param {THREE.Color[]} options.tints  Colours to pick from.
   * @param {number} options.density   Multiplies every count (the caps still apply).
   * @param {number} [options.boost]   Extra × arc brightness at the start, fading over ARC_FIT_BOOST_TIME (the fit's punch).
   * @param {import('./FitBurst.js').VfxDeps} deps
   */
  constructor({ start, duration, sources, tints, density, boost = 0 }, deps) {
    this.deps = deps;
    const surface = deps.gauntlet.surface;
    this.start = start;
    this.duration = duration;
    this.sources = sources;
    this.tints = tints;
    this.boost = boost;
    this.crackles = Array.from({ length: Math.round(randInt(CRACKLE_MIN, CRACKLE_MAX) * density) }, () => ({
      pt: surface.randomIndex(), tex: 0, rot: 0, size: 0, frames: 0, tint: pick(tints),
    }));
    this.bolts = Array.from({ length: Math.round(BOLT_COUNT * density) }, () => this.newBolt({}, Math.random() * FOREARM_LENGTH));
    this.glints = Array.from({ length: Math.round(GLINT_SLOTS * density) }, () => ({
      life: 0, age: 0, onGlove: true, pt: 0, u: 0, lat: 0, size: 0, rot: 0, color: WHITE,
    }));
    this.glintRate = GLINT_RATE * density;
    this.glintAcc = 0;
    this.dust = Array.from({ length: Math.round(DUST_COUNT * density) }, () => ({
      u: Math.random() * FOREARM_LENGTH,
      lat: (Math.random() * 2 - 1) * FOREARM_LATERAL_SPREAD,
      size: THREE.MathUtils.randFloat(DUST_SIZE_MIN, DUST_SIZE_MAX),
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() < 0.5 ? -1 : 1) * DUST_SPIN,
      tint: pick(tints),
    }));
    this.arcs = Array.from({ length: Math.min(MAX_LINE_STRIPS, Math.round(randInt(ARC_MIN, ARC_MAX) * density)) }, () => ({
      src: pick(sources), end: 0, retargetAt: -1, tint: pick(tints),
    }));
  }

  /** @private (Re)start a bolt at u meters up the forearm. */
  newBolt(b, u = 0) {
    b.u = u;
    b.speed = THREE.MathUtils.randFloat(BOLT_SPEED_MIN, BOLT_SPEED_MAX);
    b.len = THREE.MathUtils.randFloat(BOLT_LENGTH_MIN, BOLT_LENGTH_MAX);
    b.lat = (Math.random() * 2 - 1) * FOREARM_LATERAL_SPREAD;
    b.tint = pick(this.tints);
    return b;
  }

  /**
   * Draw this frame of the crawl.
   * @param {number} dt Seconds since the last frame.
   * @returns {boolean} False once it has finished.
   */
  update(dt) {
    const { clock, gauntlet, sprites, lines } = this.deps;
    const surface = gauntlet.surface;
    const now = clock.now;
    const t = now - this.start;
    if (t > this.duration) return false;
    if (t < 0 || !gauntlet.visible || !surface.count) return true;
    const fade = clamp01((this.duration - t) / CRAWL_FADE_OUT); // thins out and fades at the end
    const live = (list) => Math.ceil(list.length * fade);
    gauntlet.forearmDirection(_ca);

    // Electric crackle over the glove.
    for (let i = 0, n = live(this.crackles); i < n; i++) {
      const c = this.crackles[i];
      if (--c.frames <= 0) {
        c.frames = randInt(CRACKLE_SWAP_FRAMES_MIN, CRACKLE_SWAP_FRAMES_MAX);
        c.tex = (c.tex + randInt(1, CRACKLE_TEXTURES.length - 1)) % CRACKLE_TEXTURES.length;
        c.rot = Math.random() * Math.PI * 2;
        c.size = THREE.MathUtils.randFloat(CRACKLE_SIZE_MIN, CRACKLE_SIZE_MAX);
        if (Math.random() < CRACKLE_HOP_CHANCE) c.pt = surface.randomIndex();
      }
      sprites.addCrawl(CRACKLE_TEXTURES[c.tex], surface.point(c.pt, _cp), c.size, c.size, c.rot, c.tint, CRACKLE_OPACITY * fade);
    }

    // Bolts running from the wrist toward the elbow, flickering. The bolt
    // textures run vertically, so rotate them a quarter turn onto the arm.
    for (let i = 0, n = live(this.bolts); i < n; i++) {
      const b = this.bolts[i];
      b.u += b.speed * dt;
      if (b.u - b.len / 2 > FOREARM_LENGTH) this.newBolt(b, 0);
      if (Math.random() > BOLT_ON_CHANCE) continue;
      gauntlet.forearmPoint(Math.min(b.u, FOREARM_LENGTH), b.lat, _cp);
      const rot = Math.random() < 0.5 ? -Math.PI / 2 : Math.PI / 2;
      sprites.addCrawl(pick(BOLT_TEXTURES), _cp, BOLT_WIDTH, b.len, rot, b.tint, BOLT_OPACITY * fade, _ca);
    }

    // Energy dust drifting along the forearm.
    for (let i = 0, n = live(this.dust); i < n; i++) {
      const d = this.dust[i];
      d.u = (d.u + DUST_SPEED * dt) % FOREARM_LENGTH;
      d.rot += d.spin * dt;
      sprites.addCrawl('scorch_03', gauntlet.forearmPoint(d.u, d.lat, _cp), d.size, d.size, d.rot, d.tint, DUST_OPACITY * fade);
    }

    // Glints: short-lived white (sometimes violet) stars on the glove and forearm.
    this.glintAcc += this.glintRate * fade * dt;
    for (const g of this.glints) {
      if (g.life > 0) {
        g.age += dt;
        if (g.age >= g.life) g.life = 0;
      }
      if (g.life === 0 && this.glintAcc >= 1) {
        this.glintAcc -= 1;
        g.life = THREE.MathUtils.randFloat(GLINT_LIFE_MIN, GLINT_LIFE_MAX);
        g.age = 0;
        g.onGlove = Math.random() < 0.5;
        g.pt = surface.randomIndex();
        g.u = Math.random() * FOREARM_LENGTH;
        g.lat = (Math.random() * 2 - 1) * FOREARM_LATERAL_SPREAD;
        g.size = THREE.MathUtils.randFloat(GLINT_SIZE_MIN, GLINT_SIZE_MAX);
        g.rot = Math.random() * Math.PI * 2;
        g.color = Math.random() < GLINT_VIOLET_CHANCE ? GLINT_VIOLET_COLOR : WHITE;
      }
      if (g.life === 0) continue;
      if (g.onGlove) surface.point(g.pt, _cp);
      else gauntlet.forearmPoint(g.u, g.lat, _cp);
      sprites.addCrawl('star_01', _cp, g.size, g.size, g.rot, g.color, Math.sin(Math.PI * g.age / g.life) * fade);
    }
    this.glintAcc = Math.min(this.glintAcc, 1);

    // Procedural arcs from the socket over the glove, new midpoints every frame.
    const reach = THREE.MathUtils.lerp(ARC_REACH_START, ARC_REACH_END, clamp01(t / ARC_SPREAD_TIME));
    const boost = 1 + this.boost * fadeOut(t, ARC_FIT_BOOST_TIME);
    for (let i = 0, n = live(this.arcs); i < n; i++) {
      const a = this.arcs[i];
      if (now >= a.retargetAt) {
        a.retargetAt = now + THREE.MathUtils.randFloat(ARC_RETARGET_MIN, ARC_RETARGET_MAX);
        a.end = surface.indexNear(a.src.socketLocal, reach);
      }
      this.buildArc(a.src, a.end);
      const intensity = ARC_INTENSITY * boost * fade * (1 - ARC_FLICKER * Math.random());
      if (!lines.strip(arcPoints, a.tint, intensity)) break;
    }
    return true;
  }

  /** @private Fill arcPoints with a jagged arc from src's socket to surface point endIndex. */
  buildArc(src, endIndex) {
    const { gauntlet } = this.deps;
    src.socketPose(_cb, _cq);
    _cn.copy(src.seatNormal).transformDirection(gauntlet.model.matrixWorld);
    _cb.addScaledVector(_cn, SURFACE_LIFT);
    gauntlet.surface.point(endIndex, _cm, _ar);
    _cn.add(_ar).normalize(); // bulge direction: between the two surface normals
    const len = _cb.distanceTo(_cm);
    for (let k = 0; k <= ARC_SEGMENTS; k++) {
      const u = k / ARC_SEGMENTS;
      const w = Math.sin(Math.PI * u);
      _cp.lerpVectors(_cb, _cm, u).addScaledVector(_cn, len * ARC_BULGE * w);
      if (k > 0 && k < ARC_SEGMENTS) _cp.add(_ar.randomDirection().multiplyScalar(ARC_JITTER * Math.random()));
      _cp.toArray(arcPoints, k * 3);
    }
  }
}
