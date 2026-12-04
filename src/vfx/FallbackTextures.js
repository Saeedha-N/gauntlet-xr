/**
 * @file Procedural stand-in for a VFX texture that failed to load: a soft
 * white radial dot, created once and shared.
 */
import * as THREE from 'three';

let fallback = null;

/**
 * @returns {THREE.CanvasTexture} The shared 64×64 soft-dot texture.
 */
export function getFallbackTexture() {
  if (fallback) return fallback;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 64);
  fallback = new THREE.CanvasTexture(c);
  return fallback;
}
