/**
 * @file The lightning blast at a socket, the moment a stone is seated: thick
 * jagged bolts that shoot out of the socket in every direction away from the
 * glove, fork, crackle (new directions and new jags every few frames) and
 * fade, like a small explosion of electricity. Drawn with the arc ribbons.
 * (The longer arc crawl over the glove follows it; see ArcCrawl.)
 */
import * as THREE from 'three';
import {
  BURST_START, BLAST_BOLTS_MIN, BLAST_BOLTS_MAX, BLAST_DURATION, BLAST_GROW_TIME, BLAST_LENGTH_MIN, BLAST_LENGTH_MAX,
  BLAST_OUTWARD, BLAST_JITTER, BLAST_REDIRECT_MIN, BLAST_REDIRECT_MAX, BLAST_FORK_CHANCE, BLAST_FORK_LENGTH,
  BLAST_FORK_SPREAD, BLAST_WIDTH, BLAST_FORK_WIDTH, BLAST_INTENSITY, BLAST_WHITE_MIX, BLAST_FLICKER, ARC_SEGMENTS,
} from '../config/constants.js';
import { clamp01, easeOut, randInt } from '../utils/math.js';

const WHITE = new THREE.Color(1, 1, 1);
const mainPoints = new Float32Array((ARC_SEGMENTS + 1) * 3);
const forkPoints = new Float32Array((ARC_SEGMENTS + 1) * 3);
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _d = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _j = new THREE.Vector3();

/**
 * Fill out with a jagged strip from a to b: straight line plus a random
 * offset at every inner point, fresh on every call.
 */
function jaggedStrip(out, a, b, jitter) {
  for (let k = 0; k <= ARC_SEGMENTS; k++) {
    _j.lerpVectors(a, b, k / ARC_SEGMENTS);
    if (k > 0 && k < ARC_SEGMENTS) _j.add(_d.randomDirection().multiplyScalar(jitter * Math.random()));
    _j.toArray(out, k * 3);
  }
}

export class LightningBlast {
  /**
   * @param {import('../gauntlet/Stone.js').Stone} stone  The stone that was just seated.
   * @param {import('./FitBurst.js').VfxDeps} deps
   */
  constructor(stone, deps) {
    this.s = stone;
    this.deps = deps;
    this.start = deps.clock.now + BURST_START;
    this.color = new THREE.Color().copy(stone.tint).lerp(WHITE, BLAST_WHITE_MIX);
    this.bolts = Array.from({ length: randInt(BLAST_BOLTS_MIN, BLAST_BOLTS_MAX) }, () => ({
      dir: new THREE.Vector3(),      // socket frame, so the bolts move with the socket's bone
      forkDir: new THREE.Vector3(),
      len: 0,
      fork: false,
      forkAt: 0,
      redirectAt: -1,
    }));
  }

  /** @private New direction, length and fork for a bolt: away from the glove, around the seat normal. */
  redirect(b, now) {
    b.dir.randomDirection().addScaledVector(this.s.seatNormalLocal, BLAST_OUTWARD).normalize();
    b.len = THREE.MathUtils.randFloat(BLAST_LENGTH_MIN, BLAST_LENGTH_MAX);
    b.fork = Math.random() < BLAST_FORK_CHANCE;
    b.forkAt = randInt(2, ARC_SEGMENTS - 3);
    b.forkDir.randomDirection().multiplyScalar(BLAST_FORK_SPREAD).add(b.dir).normalize();
    b.redirectAt = now + THREE.MathUtils.randFloat(BLAST_REDIRECT_MIN, BLAST_REDIRECT_MAX);
  }

  /**
   * Draw this frame of the blast.
   * @returns {boolean} False once it has finished.
   */
  update() {
    const { clock, gauntlet, lines } = this.deps;
    const t = clock.now - this.start;
    if (t > BLAST_DURATION) return false;
    if (t < 0 || !gauntlet.visible) return true; // nothing to anchor it to while the glove is lost
    const toWorld = this.s.socket.matrixWorld;
    this.s.socketPose(_p, _q);
    const grow = easeOut(clamp01(t / BLAST_GROW_TIME));
    const fade = (1 - t / BLAST_DURATION) ** 1.5; // brightest at once, then dies away

    for (const b of this.bolts) {
      if (clock.now >= b.redirectAt) this.redirect(b, clock.now);
      const len = b.len * grow;
      const intensity = BLAST_INTENSITY * fade * (1 - BLAST_FLICKER * Math.random());
      _a.copy(_p);
      _b.copy(b.dir).transformDirection(toWorld).multiplyScalar(len).add(_p);
      jaggedStrip(mainPoints, _a, _b, BLAST_JITTER * len);
      if (!lines.strip(mainPoints, this.color, intensity, BLAST_WIDTH)) break;
      if (!b.fork) continue;
      _a.fromArray(mainPoints, b.forkAt * 3);
      _b.copy(b.forkDir).transformDirection(toWorld).multiplyScalar(len * BLAST_FORK_LENGTH).add(_a);
      jaggedStrip(forkPoints, _a, _b, BLAST_JITTER * len * BLAST_FORK_LENGTH);
      if (!lines.strip(forkPoints, this.color, intensity * 0.8, BLAST_FORK_WIDTH)) break;
    }
    return true;
  }
}
