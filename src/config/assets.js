/**
 * @file Asset manifest: every model, texture and sound the app loads.
 *
 * Paths are relative to index.html, so the site also works from a sub-path
 * such as GitHub Pages' /<repo-name>/.
 */

/**
 * The skinned glove (Gauntlet_Body on the Glove_Rig skeleton, one bone per
 * WebXR hand joint), its six stones and their sockets, which ride on bones.
 * Keep the <link rel="preload"> in index.html in step with this path.
 */
export const MODEL_URL = 'assets/models/gauntlet_rigged.glb';

/**
 * VFX textures (white shapes on transparent; tinted in the shader). The order
 * is the order their sprite batches are created and drawn in.
 */
export const VFX_TEXTURE_NAMES = Object.freeze([
  'star_09', 'magic_05', 'flare_01', 'scorch_01', 'scorch_03', 'circle_02', 'circle_05', 'light_01',
  'spark_01', 'spark_02', 'spark_03', 'spark_04', 'spark_05', 'spark_06', 'star_01', 'star_04',
]);

/** Sounds. Any that fails to load is synthesized instead (audio/SynthFallbacks.js). */
export const AUDIO_NAMES = Object.freeze(['charge', 'stone_click', 'impact_boom', 'crackle', 'hum_loop', 'complete_surge', 'wear_clank']);

/**
 * @param {string} name A name from VFX_TEXTURE_NAMES.
 * @returns {string} Its URL.
 */
export const textureUrl = (name) => `assets/vfx/${name}.png`;

/**
 * @param {string} name A name from AUDIO_NAMES.
 * @returns {string} Its URL.
 */
export const soundUrl = (name) => `assets/audio/${name}.mp3`;
