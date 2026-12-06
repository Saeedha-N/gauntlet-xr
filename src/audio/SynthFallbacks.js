/**
 * @file Synthesized stand-ins for each sound file, used per layer when its
 * file failed to load: a triangle riser (charge), a 3 ms high-passed noise
 * click, a sine-sweep boom with a noise attack, gated band-passed noise
 * (crackle), a detuned 55/110/330 Hz hum with tremolo, all three together,
 * louder, for the complete surge, and a metallic clank (band-passed noise
 * burst plus a decaying sine ping) for the cuff closing.
 */
import * as THREE from 'three';
import {
  SYNTH_CHARGE_FREQ_START, SYNTH_CHARGE_FREQ_END, SYNTH_CHARGE_TIME, SYNTH_CHARGE_GAIN_START,
  SYNTH_CLICK_LENGTH, SYNTH_CLICK_HIGHPASS, SYNTH_BOOM_FREQ_START, SYNTH_BOOM_FREQ_END, SYNTH_BOOM_TIME,
  SYNTH_BOOM_ATTACK, SYNTH_BOOM_NOISE_TIME, SYNTH_BOOM_NOISE_LOWPASS, SYNTH_BOOM_NOISE_GAIN,
  SYNTH_CRACKLE_LOW, SYNTH_CRACKLE_HIGH, SYNTH_CRACKLE_TIME, SYNTH_CRACKLE_GATE_MIN, SYNTH_CRACKLE_GATE_MAX,
  SYNTH_HUM_FREQS, SYNTH_HUM_DETUNE, SYNTH_HUM_HIGH_FREQ, SYNTH_HUM_HIGH_GAIN, SYNTH_HUM_TREMOLO,
  SYNTH_HUM_TREMOLO_DEPTH, SYNTH_HUM_GAIN, SYNTH_SURGE_TIME, SYNTH_SURGE_GAIN, HUM_HIT_FADE,
  SYNTH_CLANK_NOISE_TIME, SYNTH_CLANK_LOW, SYNTH_CLANK_HIGH, SYNTH_CLANK_NOISE_GAIN, SYNTH_CLANK_PING_FREQ,
  SYNTH_CLANK_PING_TIME, SYNTH_CLANK_PING_GAIN,
} from '../config/constants.js';

/**
 * @callback Synth
 * @param {number} t          AudioContext start time.
 * @param {number} rate       Playback rate (scales the pitch where it applies).
 * @param {AudioNode} out     Destination.
 * @param {boolean} [loop]    Keep going until stopped (hum only).
 * @returns {AudioScheduledSourceNode[]} The source nodes, so the caller can stop them.
 */

/**
 * Build the fallback synths. They read the AudioContext and noise buffer from
 * `engine` when they play, so this can be called before the context exists.
 * @param {import('./AudioEngine.js').AudioEngine} engine
 * @returns {Record<string, Synth>} One synth per sound name in AUDIO_NAMES.
 */
export function createSynthFallbacks(engine) {
  function noiseSource(t) {
    const src = engine.ctx.createBufferSource();
    src.buffer = engine.noiseBuffer;
    src.loop = true;
    src.start(t, Math.random() * engine.noiseBuffer.duration);
    return src;
  }

  function synthBoom(t, rate, out) {
    const ctx = engine.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(SYNTH_BOOM_FREQ_START * rate, t);
    osc.frequency.exponentialRampToValueAtTime(SYNTH_BOOM_FREQ_END * rate, t + SYNTH_BOOM_TIME);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(1, t + SYNTH_BOOM_ATTACK);
    env.gain.exponentialRampToValueAtTime(0.001, t + SYNTH_BOOM_TIME);
    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + SYNTH_BOOM_TIME + 0.05);
    const noise = noiseSource(t);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = SYNTH_BOOM_NOISE_LOWPASS;
    const nEnv = ctx.createGain();
    nEnv.gain.setValueAtTime(SYNTH_BOOM_NOISE_GAIN, t);
    nEnv.gain.linearRampToValueAtTime(0, t + SYNTH_BOOM_NOISE_TIME);
    noise.connect(lp).connect(nEnv).connect(out);
    noise.stop(t + SYNTH_BOOM_NOISE_TIME + 0.02);
    return [osc, noise];
  }

  function synthCrackle(t, rate, out, duration = SYNTH_CRACKLE_TIME) {
    const ctx = engine.ctx;
    const noise = noiseSource(t);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const center = Math.sqrt(SYNTH_CRACKLE_LOW * SYNTH_CRACKLE_HIGH);
    bp.frequency.value = center * rate;
    bp.Q.value = center / (SYNTH_CRACKLE_HIGH - SYNTH_CRACKLE_LOW);
    const gate = ctx.createGain();
    gate.gain.setValueAtTime(0, t);
    for (let at = t; at < t + duration; at += THREE.MathUtils.randFloat(SYNTH_CRACKLE_GATE_MIN, SYNTH_CRACKLE_GATE_MAX)) {
      gate.gain.setValueAtTime(Math.random() < 0.5 ? 1 : 0, at);
    }
    gate.gain.setValueAtTime(0, t + duration);
    noise.connect(bp).connect(gate).connect(out);
    noise.stop(t + duration + 0.02);
    return [noise];
  }

  function synthHum(t, rate, out, loop, duration = HUM_HIT_FADE) {
    const ctx = engine.ctx;
    const sum = ctx.createGain();
    sum.gain.value = 1 - SYNTH_HUM_TREMOLO_DEPTH / 2;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = SYNTH_HUM_TREMOLO;
    const depth = ctx.createGain();
    depth.gain.value = SYNTH_HUM_TREMOLO_DEPTH / 2;
    lfo.connect(depth).connect(sum.gain);
    const sources = [lfo];
    const tone = (freq, level) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = freq * rate;
      const g = ctx.createGain();
      g.gain.value = level;
      o.connect(g).connect(sum);
      sources.push(o);
    };
    for (const f of SYNTH_HUM_FREQS) {
      tone(f, SYNTH_HUM_GAIN);
      tone(f + SYNTH_HUM_DETUNE, SYNTH_HUM_GAIN);
    }
    tone(SYNTH_HUM_HIGH_FREQ, SYNTH_HUM_HIGH_GAIN);
    sum.connect(out);
    for (const s of sources) {
      s.start(t);
      if (!loop) s.stop(t + duration + 0.05);
    }
    return sources;
  }

  return {
    charge(t, rate, out) {
      const osc = engine.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(SYNTH_CHARGE_FREQ_START, t);
      osc.frequency.exponentialRampToValueAtTime(SYNTH_CHARGE_FREQ_END, t + SYNTH_CHARGE_TIME);
      const env = engine.ctx.createGain();
      env.gain.setValueAtTime(SYNTH_CHARGE_GAIN_START, t);
      env.gain.linearRampToValueAtTime(1, t + SYNTH_CHARGE_TIME);
      osc.connect(env).connect(out);
      osc.start(t); // held at the top pitch until stopped
      return [osc];
    },
    stone_click(t, rate, out) {
      const noise = noiseSource(t);
      const hp = engine.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = SYNTH_CLICK_HIGHPASS;
      const env = engine.ctx.createGain();
      env.gain.setValueAtTime(1, t);
      env.gain.linearRampToValueAtTime(0, t + SYNTH_CLICK_LENGTH);
      noise.connect(hp).connect(env).connect(out);
      noise.stop(t + SYNTH_CLICK_LENGTH + 0.01);
      return [noise];
    },
    impact_boom: synthBoom,
    crackle: (t, rate, out) => synthCrackle(t, rate, out),
    hum_loop: (t, rate, out, loop) => synthHum(t, rate, out, loop),
    wear_clank(t, rate, out) {
      const ctx = engine.ctx;
      const noise = noiseSource(t);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      const center = Math.sqrt(SYNTH_CLANK_LOW * SYNTH_CLANK_HIGH);
      bp.frequency.value = center * rate;
      bp.Q.value = center / (SYNTH_CLANK_HIGH - SYNTH_CLANK_LOW);
      const nEnv = ctx.createGain();
      nEnv.gain.setValueAtTime(SYNTH_CLANK_NOISE_GAIN, t);
      nEnv.gain.exponentialRampToValueAtTime(0.001, t + SYNTH_CLANK_NOISE_TIME);
      noise.connect(bp).connect(nEnv).connect(out);
      noise.stop(t + SYNTH_CLANK_NOISE_TIME + 0.02);
      const ping = ctx.createOscillator();
      ping.type = 'sine';
      ping.frequency.value = SYNTH_CLANK_PING_FREQ * rate;
      const pEnv = ctx.createGain();
      pEnv.gain.setValueAtTime(SYNTH_CLANK_PING_GAIN, t);
      pEnv.gain.exponentialRampToValueAtTime(0.001, t + SYNTH_CLANK_PING_TIME);
      ping.connect(pEnv).connect(out);
      ping.start(t);
      ping.stop(t + SYNTH_CLANK_PING_TIME + 0.02);
      return [noise, ping];
    },
    complete_surge(t, rate, out) {
      const loud = engine.ctx.createGain();
      loud.gain.value = SYNTH_SURGE_GAIN;
      loud.connect(out);
      const humOut = engine.ctx.createGain();
      humOut.gain.setValueAtTime(1, t);
      humOut.gain.linearRampToValueAtTime(0, t + SYNTH_SURGE_TIME);
      humOut.connect(loud);
      return [
        ...synthBoom(t, rate, loud),
        ...synthCrackle(t, rate, loud, SYNTH_SURGE_TIME),
        ...synthHum(t, rate, humOut, false, SYNTH_SURGE_TIME),
      ];
    },
  };
}
