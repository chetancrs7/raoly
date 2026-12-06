'use client';

import { z } from 'zod';

import { createStore } from './local-store';

/**
 * Ambient sound for /focus (docs/design Focus.html: "Generated in-browser"),
 * made with the Web Audio API: no audio files. Each sound is noise shaped by
 * filters, looped from a few seconds of buffer, which is statistically the
 * same throughout, so the loop has no audible seam.
 *  - rain: bright, high-passed noise with a slow random swell
 *  - brown: deep rumble (integrated noise)
 *  - fan: steady white noise with the top end rolled off
 * (Café and Forest from the design need recordings, so they aren't offered.)
 */
export const FOCUS_SOUNDS = ['off', 'rain', 'brown', 'fan'] as const;
export type FocusSound = (typeof FOCUS_SOUNDS)[number];
export const FOCUS_SOUND_LABEL: Record<FocusSound, string> = {
  off: 'Off',
  rain: 'Rain',
  brown: 'Brown noise',
  fan: 'Fan',
};

/** The choice and volume (0–1), per device, like other focus preferences. */
const zPref = z.object({ sound: z.enum(FOCUS_SOUNDS), volume: z.number().min(0).max(1) });
export type FocusSoundPref = z.infer<typeof zPref>;
const prefStore = createStore<FocusSoundPref>('raoly:focus-sound', zPref, {
  sound: 'off',
  volume: 0.4,
});
export const useFocusSoundPref = prefStore.use;
export const setFocusSoundPref = (p: FocusSoundPref) => {
  prefStore.write(p);
};

/** Loudness under the slider: noise is full-spectrum, so 100% is kept gentle. */
const MAX_GAIN = 0.5;

let ctx: AudioContext | null = null;
let source: AudioBufferSourceNode | null = null;
let output: GainNode | null = null;
let swell: { osc: OscillatorNode; depth: GainNode } | null = null;
let playing: FocusSound = 'off';

function context(): AudioContext | null {
  if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return null;
  ctx ??= new window.AudioContext();
  return ctx;
}

function noise(c: AudioContext, kind: 'white' | 'brown', seconds = 4): AudioBuffer {
  const length = Math.floor(c.sampleRate * seconds);
  const buffer = c.createBuffer(1, length, c.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (kind === 'white') {
      data[i] = white;
    } else {
      // A leaky integrator: white noise with its highs rolled off.
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
  }
  return buffer;
}

/** Plays a sound (replacing any other) at `volume` 0–1; 'off' stops. */
export function playFocusSound(sound: FocusSound, volume: number): void {
  if (sound === playing && output) {
    setFocusSoundVolume(volume);
    return;
  }
  stopFocusSound();
  if (sound === 'off') return;
  const c = context();
  if (!c) return;
  // Browsers start audio suspended until a user gesture; resume when allowed.
  if (c.state === 'suspended') void c.resume().catch(() => undefined);

  source = c.createBufferSource();
  source.buffer = noise(c, sound === 'brown' ? 'brown' : 'white');
  source.loop = true;
  output = c.createGain();
  output.gain.value = Math.max(0, Math.min(1, volume)) * MAX_GAIN;

  let chain: AudioNode = source;
  if (sound === 'rain') {
    const high = c.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 900;
    const low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 7000;
    // A slow swell, like rain coming and going.
    const level = c.createGain();
    level.gain.value = 0.75;
    const osc = c.createOscillator();
    osc.frequency.value = 0.13;
    const depth = c.createGain();
    depth.gain.value = 0.2;
    osc.connect(depth).connect(level.gain);
    osc.start();
    swell = { osc, depth };
    chain = chain.connect(high).connect(low).connect(level);
  } else if (sound === 'fan') {
    const low = c.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 1400;
    chain = chain.connect(low);
  }
  chain.connect(output).connect(c.destination);
  source.start();
  playing = sound;
}

export function setFocusSoundVolume(volume: number): void {
  if (output) output.gain.value = Math.max(0, Math.min(1, volume)) * MAX_GAIN;
}

export function stopFocusSound(): void {
  try {
    source?.stop();
    swell?.osc.stop();
  } catch {
    // Already stopped.
  }
  source?.disconnect();
  swell?.osc.disconnect();
  swell?.depth.disconnect();
  output?.disconnect();
  source = null;
  swell = null;
  output = null;
  playing = 'off';
}

/** True when the browser is holding audio back until the page gets a click or key. */
export function focusSoundBlocked(): boolean {
  return playing !== 'off' && ctx?.state === 'suspended';
}

/** Retry after a user gesture (autoplay policy). */
export function resumeFocusSound(): void {
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => undefined);
}
