/**
 * @file Small numeric and random helpers shared by the effects and stones.
 * three.js' THREE.MathUtils covers lerp, smoothstep and randFloat.
 */

/**
 * @param {number} x
 * @returns {number} x clamped to 0..1.
 */
export const clamp01 = (x) => Math.min(1, Math.max(0, x));

/**
 * Linear fade from 1 at t = 0 to 0 at t = duration, clamped.
 * @param {number} t        Seconds since the fade started.
 * @param {number} duration Seconds the fade lasts.
 * @returns {number} 1..0
 */
export const fadeOut = (t, duration) => clamp01(1 - t / duration);

/**
 * Quadratic ease-out.
 * @param {number} u 0..1
 * @returns {number} 0..1
 */
export const easeOut = (u) => 1 - (1 - u) * (1 - u);

/**
 * @template T
 * @param {ReadonlyArray<T>} list
 * @returns {T} A random element.
 */
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

/**
 * @param {number} a Lowest value.
 * @param {number} b Highest value (inclusive).
 * @returns {number} A random integer in a..b.
 */
export const randInt = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/**
 * @template T
 * @param {ReadonlyArray<T>} list
 * @returns {T[]} A shuffled copy (Fisher–Yates).
 */
export function shuffled(list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
