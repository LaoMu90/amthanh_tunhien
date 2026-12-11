import { RainMixParams } from '../types/rain';
import { encodeAudioBufferToWav, EncodedWavResult } from './wavEncoder';

/**
 * Deterministic PRNG (Mulberry32) so offline rendering produces consistent,
 * musical rain distributions without awkward clusters.
 */
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an uncorrelated stereo Pink Noise buffer using Paul Kellet's
 * refined 7-stage filter, with seamless wrap-around fade for loopable playback.
 */
function createStereoPinkNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  seed: number
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const rand = createRng(seed);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;

    // Pre-warm filter state so start matches steady state
    for (let i = 0; i < 512; i++) {
      const white = rand() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      b6 = white * 0.115926;
    }

    for (let i = 0; i < length; i++) {
      const white = rand() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
      b6 = white * 0.115926;
      data[i] = pink * 0.11;
    }

    // Wrap-around crossfade (0.5s) so looped buffers never click
    const fadeLen = Math.min(Math.floor(ctx.sampleRate * 0.5), Math.floor(length / 4));
    for (let i = 0; i < fadeLen; i++) {
      const t = i / fadeLen;
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      const tailVal = data[length - fadeLen + i];
      data[i] = data[i] * fadeIn + tailVal * fadeOut;
    }
  }

  return buffer;
}

/**
 * Generates an uncorrelated stereo Brown Noise buffer (smooth low-frequency rumble)
 * ideal for thunder sub-layers and deep indoor roof rain resonance.
 */
function createStereoBrownNoiseBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  seed: number
): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  const rand = createRng(seed);

  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = rand() * 2 - 1;
      lastOut = (lastOut + 0.025 * white) / 1.025;
      data[i] = lastOut * 3.1;
    }

    const fadeLen = Math.min(Math.floor(ctx.sampleRate * 0.5), Math.floor(length / 4));
    for (let i = 0; i < fadeLen; i++) {
      const t = i / fadeLen;
      const fadeIn = Math.sin(t * Math.PI * 0.5);
      const fadeOut = Math.cos(t * Math.PI * 0.5);
      data[i] = data[i] * fadeIn + data[length - fadeLen + i] * fadeOut;
    }
  }

  return buffer;
}

/**
 * Synthesizes realistic micro-droplet patter (water drops striking leaves, puddles,
 * and stone) using damped resonant cavitation chirps + filtered micro-impulses.
 */
function createDropletTextureBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  mode: 'crisp' | 'roof',
  seed: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const rand = createRng(seed);

  // Average droplets per second
  const dropsPerSecond = mode === 'crisp' ? 58 : 44;
  const totalDrops = Math.floor(durationSec * dropsPerSecond);

  for (let d = 0; d < totalDrops; d++) {
    const startSample = Math.floor(rand() * length);
    // Power-law amplitude distribution: many soft distant drops, few close prominent ones
    const intensity = Math.pow(rand(), 2.35) * (mode === 'crisp' ? 0.55 : 0.48) + 0.04;
    const pan = rand() * 2 - 1; // -1 (L) to +1 (R)
    const gainL = Math.cos((pan + 1) * Math.PI * 0.25) * intensity;
    const gainR = Math.sin((pan + 1) * Math.PI * 0.25) * intensity;

    // Resonant water droplet / surface impact frequency
    const baseFreq =
      mode === 'crisp'
        ? 950 + Math.pow(rand(), 1.6) * 5200
        : 320 + Math.pow(rand(), 1.4) * 1450;

    // Authentic droplet cavitation has a subtle upward or downward pitch glide
    const pitchGlide = mode === 'crisp' ? (rand() > 0.35 ? 1.24 : 0.86) : 0.92;
    const decaySec =
      mode === 'crisp'
        ? 0.0035 + rand() * 0.015
        : 0.008 + rand() * 0.022;
    const dropSamples = Math.min(Math.floor(decaySec * sampleRate * 3.8), Math.floor(sampleRate * 0.09));
    const attackSamples = Math.max(2, Math.floor(sampleRate * (mode === 'crisp' ? 0.00035 : 0.0012)));

    let phase = rand() * Math.PI * 2;
    const noiseMix = mode === 'crisp' ? 0.42 : 0.32;
    let prevNoise = 0;

    for (let i = 0; i < dropSamples; i++) {
      const idx = (startSample + i) % length; // Seamless wrap-around!
      const t = i / sampleRate;
      const progress = i / dropSamples;
      const env =
        (i < attackSamples ? i / attackSamples : 1) *
        Math.exp(-t / decaySec);

      const instFreq = baseFreq * (1 + (pitchGlide - 1) * progress);
      phase += (2 * Math.PI * instFreq) / sampleRate;
      const tone = Math.sin(phase);

      // Softly filtered micro-impact burst
      const white = rand() * 2 - 1;
      prevNoise = prevNoise * (mode === 'crisp' ? 0.45 : 0.72) + white * (mode === 'crisp' ? 0.55 : 0.28);

      const sample = (tone * (1 - noiseMix) + prevNoise * noiseMix) * env;
      left[idx] += sample * gainL;
      right[idx] += sample * gainR;
    }
  }

  return buffer;
}

/**
 * Synthesizes authentic babbling brook / flowing stream bubbles using Minnaert
 * upward-gliding liquid resonances + soft pebble trickle turbulence.
 */
function createStreamTextureBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  seed: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const rand = createRng(seed);

  // Layer 1: Gentle liquid burbling bubble chirps (smooth upward pitch glide)
  const bubblesPerSec = 42;
  const totalBubbles = Math.floor(durationSec * bubblesPerSec);

  for (let b = 0; b < totalBubbles; b++) {
    const startSample = Math.floor(rand() * length);
    const amp = Math.pow(rand(), 1.9) * 0.34 + 0.035;
    const pan = (rand() * 2 - 1) * 0.85;
    const gainL = Math.cos((pan + 1) * Math.PI * 0.25) * amp;
    const gainR = Math.sin((pan + 1) * Math.PI * 0.25) * amp;

    // Liquid bubbles rise gently in pitch (Minnaert acoustic physics)
    const startFreq = 320 + Math.pow(rand(), 1.4) * 1250;
    const riseRatio = 1.25 + rand() * 0.65;
    const bubbleDur = 0.014 + rand() * 0.042;
    const bubbleSamples = Math.min(Math.floor(bubbleDur * sampleRate), Math.floor(sampleRate * 0.07));

    let phase = rand() * Math.PI * 2;
    for (let i = 0; i < bubbleSamples; i++) {
      const idx = (startSample + i) % length;
      const p = i / bubbleSamples;
      // Smooth sine-squared bell envelope eliminates any harsh clicks
      const env = Math.sin(p * Math.PI);
      const shapedEnv = env * env * Math.exp(-p * 1.15);
      const instFreq = startFreq * (1 + (riseRatio - 1) * p * p);
      phase += (2 * Math.PI * instFreq) / sampleRate;
      const sample = Math.sin(phase) * shapedEnv;
      left[idx] += sample * gainL;
      right[idx] += sample * gainR;
    }
  }

  return buffer;
}

/**
 * Synthesizes crisp, cozy wood-fire crackles, resin snaps, and occasional
 * ember pop clusters for realistic fireplace / campfire ambiance.
 */
function createFireCrackleBuffer(
  ctx: BaseAudioContext,
  durationSec: number,
  seed: number
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const buffer = ctx.createBuffer(2, length, sampleRate);
  const left = buffer.getChannelData(0);
  const right = buffer.getChannelData(1);
  const rand = createRng(seed);

  // Sparse organic wood snaps + delicate sizzling sparks
  const cracklesPerSec = 16;
  const totalEvents = Math.floor(durationSec * cracklesPerSec);

  for (let e = 0; e < totalEvents; e++) {
    const baseStart = Math.floor(rand() * length);
    const isCluster = rand() < 0.28;
    const subCount = isCluster ? 2 + Math.floor(rand() * 3) : 1;
    const basePan = (rand() * 2 - 1) * 0.68;

    for (let s = 0; s < subCount; s++) {
      const jitterSamples = s === 0 ? 0 : Math.floor((0.006 + rand() * 0.045) * sampleRate);
      const startSample = (baseStart + jitterSamples) % length;
      const isSharpPop = rand() < 0.32;
      const intensity = (isSharpPop ? 0.42 + rand() * 0.55 : 0.08 + Math.pow(rand(), 1.8) * 0.34);
      const pan = Math.max(-0.9, Math.min(0.9, basePan + (rand() * 0.2 - 0.1)));
      const gainL = Math.cos((pan + 1) * Math.PI * 0.25) * intensity;
      const gainR = Math.sin((pan + 1) * Math.PI * 0.25) * intensity;

      const decaySec = isSharpPop ? 0.0012 + rand() * 0.0032 : 0.002 + rand() * 0.007;
      const snapSamples = Math.min(Math.floor(decaySec * sampleRate * 4.5), Math.floor(sampleRate * 0.035));
      const snapFreq = isSharpPop ? 1800 + rand() * 4800 : 1200 + rand() * 3200;

      let phase = rand() * Math.PI * 2;
      let prev = 0;
      for (let i = 0; i < snapSamples; i++) {
        const idx = (startSample + i) % length;
        const t = i / sampleRate;
        const env = Math.exp(-t / decaySec);
        const white = rand() * 2 - 1;
        // High-pass differentiated spark impulse + short woody resonance
        const hpNoise = white - prev * 0.68;
        prev = white;
        phase += (2 * Math.PI * snapFreq) / sampleRate;
        const body = Math.sin(phase) * Math.exp(-t / (decaySec * 0.65));
        const sample = (hpNoise * 0.62 + body * 0.38) * env;
        left[idx] += sample * gainL;
        right[idx] += sample * gainR;
      }
    }
  }

  return buffer;
}

/**
 * Maps Tone slider (0..100) logarithmically to master low-pass frequency (1.5kHz .. 15kHz).
 */
export function toneToFrequency(tone: number): number {
  const norm = Math.max(0, Math.min(100, tone)) / 100;
  return 1500 * Math.pow(10, norm);
}

/**
 * Schedules a realistic procedural distant rolling thunder event on any AudioContext
 * (works identically for live playback and OfflineAudioContext rendering).
 */
function scheduleThunderEvent(
  ctx: BaseAudioContext,
  destination: AudioNode,
  brownBuffer: AudioBuffer,
  pinkBuffer: AudioBuffer,
  startTime: number,
  strength: number,
  rand: () => number
): void {
  if (strength <= 0.001) return;

  const duration = 4.6 + rand() * 4.4;
  const panPos = (rand() * 2 - 1) * 0.65;

  // Sub-bass rumble body
  const subSrc = ctx.createBufferSource();
  subSrc.buffer = brownBuffer;
  subSrc.loop = true;

  const subFilter = ctx.createBiquadFilter();
  subFilter.type = 'lowpass';
  subFilter.frequency.setValueAtTime(160 + rand() * 90, startTime);
  subFilter.frequency.exponentialRampToValueAtTime(52 + rand() * 22, startTime + duration);
  subFilter.Q.value = 1.4;

  // Mid-low crackling roll texture
  const crackSrc = ctx.createBufferSource();
  crackSrc.buffer = pinkBuffer;
  crackSrc.loop = true;

  const crackFilter = ctx.createBiquadFilter();
  crackFilter.type = 'bandpass';
  crackFilter.frequency.setValueAtTime(280 + rand() * 160, startTime);
  crackFilter.frequency.exponentialRampToValueAtTime(88, startTime + duration * 0.75);
  crackFilter.Q.value = 0.9;

  const crackGain = ctx.createGain();
  crackGain.gain.value = 0.34;

  // Multi-peak natural thunder amplitude envelope (initial swell + 2-3 distant echoes)
  const envGain = ctx.createGain();
  const peakAmp = strength * (0.48 + rand() * 0.34);
  envGain.gain.setValueAtTime(0.0001, startTime);

  const attack = 0.14 + rand() * 0.25;
  envGain.gain.linearRampToValueAtTime(peakAmp, startTime + attack);
  envGain.gain.exponentialRampToValueAtTime(peakAmp * 0.42, startTime + attack + 0.65);

  const secondPeak = attack + 0.9 + rand() * 0.6;
  envGain.gain.linearRampToValueAtTime(peakAmp * (0.58 + rand() * 0.25), startTime + secondPeak);
  envGain.gain.exponentialRampToValueAtTime(peakAmp * 0.16, startTime + duration * 0.72);
  envGain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

  const panner = ctx.createStereoPanner();
  panner.pan.setValueAtTime(panPos, startTime);
  panner.pan.linearRampToValueAtTime(-panPos * 0.4, startTime + duration);

  subSrc.connect(subFilter);
  subFilter.connect(envGain);

  crackSrc.connect(crackFilter);
  crackFilter.connect(crackGain);
  crackGain.connect(envGain);

  envGain.connect(panner);
  panner.connect(destination);

  const offset = rand() * Math.max(0.5, brownBuffer.duration - 1);
  subSrc.start(startTime, offset);
  crackSrc.start(startTime, offset * 0.7);
  subSrc.stop(startTime + duration + 0.08);
  crackSrc.stop(startTime + duration + 0.08);
}

interface SynthGraphHandles {
  steadyGain: GainNode;
  dropletGain: GainNode;
  streamGain: GainNode;
  windGain: GainNode;
  oceanGain: GainNode;
  fireplaceGain: GainNode;
  thunderBus: GainNode;
  masterTone: BiquadFilterNode;
  midGain: GainNode;
  sideGain: GainNode;
  masterGain: GainNode;
  analyser?: AnalyserNode;
  brownBuffer: AudioBuffer;
  pinkBuffer: AudioBuffer;
}

/**
 * Builds the complete multi-layer procedural rain & nature synthesizer graph on either
 * a live AudioContext or an OfflineAudioContext for deterministic WAV rendering.
 */
function buildRainGraph(
  ctx: BaseAudioContext,
  params: RainMixParams,
  bufferSeconds: number,
  seed: number,
  withAnalyser: boolean
): SynthGraphHandles {
  const pinkA = createStereoPinkNoiseBuffer(ctx, bufferSeconds, seed + 11);
  const pinkB = createStereoPinkNoiseBuffer(ctx, bufferSeconds, seed + 29);
  const brownA = createStereoBrownNoiseBuffer(ctx, bufferSeconds, seed + 47);
  const crispDrops = createDropletTextureBuffer(ctx, bufferSeconds, 'crisp', seed + 73);
  const streamBubbles = createStreamTextureBuffer(ctx, bufferSeconds, seed + 137);
  const fireCrackles = createFireCrackleBuffer(ctx, bufferSeconds, seed + 179);

  const mixBus = ctx.createGain();
  mixBus.gain.value = 1.0;

  // --- LAYER 1: Steady Soft Rain Sheet ---
  const steadySrc = ctx.createBufferSource();
  steadySrc.buffer = pinkA;
  steadySrc.loop = true;

  const steadyHp = ctx.createBiquadFilter();
  steadyHp.type = 'highpass';
  steadyHp.frequency.value = 145;

  const steadyLp = ctx.createBiquadFilter();
  steadyLp.type = 'lowpass';
  steadyLp.frequency.value = 4100;
  steadyLp.Q.value = 0.55;

  const steadyWarm = ctx.createBiquadFilter();
  steadyWarm.type = 'peaking';
  steadyWarm.frequency.value = 620;
  steadyWarm.Q.value = 0.8;
  steadyWarm.gain.value = 2.2;

  // Subtle organic breathing modulation on steady rain filter
  const steadyLfo = ctx.createOscillator();
  steadyLfo.frequency.value = 0.085;
  const steadyLfoDepth = ctx.createGain();
  steadyLfoDepth.gain.value = 340;
  steadyLfo.connect(steadyLfoDepth);
  steadyLfoDepth.connect(steadyLp.frequency);

  const steadyGain = ctx.createGain();
  steadyGain.gain.value = (params.steadyRain / 100) * 0.72;

  steadySrc.connect(steadyHp);
  steadyHp.connect(steadyLp);
  steadyLp.connect(steadyWarm);
  steadyWarm.connect(steadyGain);
  steadyGain.connect(mixBus);

  steadySrc.start(0);
  steadyLfo.start(0);

  // --- LAYER 2: Crisp Close Raindrops & Patter ---
  const dropletSrc = ctx.createBufferSource();
  dropletSrc.buffer = crispDrops;
  dropletSrc.loop = true;

  const dropletHp = ctx.createBiquadFilter();
  dropletHp.type = 'highpass';
  dropletHp.frequency.value = 520;

  const dropletGain = ctx.createGain();
  dropletGain.gain.value = (params.droplets / 100) * 0.92;

  dropletSrc.connect(dropletHp);
  dropletHp.connect(dropletGain);
  dropletGain.connect(mixBus);
  dropletSrc.start(0);

  // --- LAYER 3: Wind & Foliage Gusts ---
  const windSrc = ctx.createBufferSource();
  windSrc.buffer = pinkB;
  windSrc.loop = true;

  const windBp1 = ctx.createBiquadFilter();
  windBp1.type = 'bandpass';
  windBp1.frequency.value = 340;
  windBp1.Q.value = 2.8;

  const windBp2 = ctx.createBiquadFilter();
  windBp2.type = 'bandpass';
  windBp2.frequency.value = 720;
  windBp2.Q.value = 3.4;

  const windLfoFreq = ctx.createOscillator();
  windLfoFreq.frequency.value = 0.068;
  const windLfoFreqGain = ctx.createGain();
  windLfoFreqGain.gain.value = 145;
  windLfoFreq.connect(windLfoFreqGain);
  windLfoFreqGain.connect(windBp1.frequency);

  const windLfoFreq2 = ctx.createOscillator();
  windLfoFreq2.frequency.value = 0.113;
  const windLfoFreq2Gain = ctx.createGain();
  windLfoFreq2Gain.gain.value = 220;
  windLfoFreq2.connect(windLfoFreq2Gain);
  windLfoFreq2Gain.connect(windBp2.frequency);

  // Gentle swell amplitude modulation
  const windSwellNode = ctx.createGain();
  windSwellNode.gain.value = 0.65;
  const windAmpLfo = ctx.createOscillator();
  windAmpLfo.frequency.value = 0.09;
  const windAmpDepth = ctx.createGain();
  windAmpDepth.gain.value = 0.32;
  windAmpLfo.connect(windAmpDepth);
  windAmpDepth.connect(windSwellNode.gain);

  const windGain = ctx.createGain();
  windGain.gain.value = (params.wind / 100) * 0.56;

  windSrc.connect(windBp1);
  windSrc.connect(windBp2);
  windBp1.connect(windSwellNode);
  windBp2.connect(windSwellNode);
  windSwellNode.connect(windGain);
  windGain.connect(mixBus);

  windSrc.start(0);
  windLfoFreq.start(0);
  windLfoFreq2.start(0);
  windAmpLfo.start(0);

  // --- LAYER 5: Flowing Stream / Mountain Brook ---
  const streamFlowSrc = ctx.createBufferSource();
  streamFlowSrc.buffer = pinkB;
  streamFlowSrc.loop = true;

  const streamHp = ctx.createBiquadFilter();
  streamHp.type = 'highpass';
  streamHp.frequency.value = 260;

  const streamBp = ctx.createBiquadFilter();
  streamBp.type = 'bandpass';
  streamBp.frequency.value = 920;
  streamBp.Q.value = 0.75;

  const streamRippleLfo = ctx.createOscillator();
  streamRippleLfo.frequency.value = 0.23;
  const streamRippleDepth = ctx.createGain();
  streamRippleDepth.gain.value = 280;
  streamRippleLfo.connect(streamRippleDepth);
  streamRippleDepth.connect(streamBp.frequency);

  const streamFlowMix = ctx.createGain();
  streamFlowMix.gain.value = 0.56;

  const streamBubbleSrc = ctx.createBufferSource();
  streamBubbleSrc.buffer = streamBubbles;
  streamBubbleSrc.loop = true;

  const streamBubbleHp = ctx.createBiquadFilter();
  streamBubbleHp.type = 'highpass';
  streamBubbleHp.frequency.value = 240;

  const streamBubbleLp = ctx.createBiquadFilter();
  streamBubbleLp.type = 'lowpass';
  streamBubbleLp.frequency.value = 4600;

  const streamBubbleMix = ctx.createGain();
  streamBubbleMix.gain.value = 1.05;

  const streamGain = ctx.createGain();
  streamGain.gain.value = (params.stream / 100) * 0.85;

  streamFlowSrc.connect(streamHp);
  streamHp.connect(streamBp);
  streamBp.connect(streamFlowMix);
  streamFlowMix.connect(streamGain);

  streamBubbleSrc.connect(streamBubbleHp);
  streamBubbleHp.connect(streamBubbleLp);
  streamBubbleLp.connect(streamBubbleMix);
  streamBubbleMix.connect(streamGain);
  streamGain.connect(mixBus);

  streamFlowSrc.start(0, 1.4);
  streamBubbleSrc.start(0);
  streamRippleLfo.start(0);

  // --- LAYER 6: Ocean Waves & Shoreline Surf ---
  const oceanBodySrc = ctx.createBufferSource();
  oceanBodySrc.buffer = brownA;
  oceanBodySrc.loop = true;

  const oceanFoamSrc = ctx.createBufferSource();
  oceanFoamSrc.buffer = pinkA;
  oceanFoamSrc.loop = true;

  // Low surf roar filter sweeping gently with wave crests
  const oceanBodyFilter = ctx.createBiquadFilter();
  oceanBodyFilter.type = 'lowpass';
  oceanBodyFilter.frequency.value = 480;
  oceanBodyFilter.Q.value = 0.7;

  // Foaming shoreline shimmer filter
  const oceanFoamHp = ctx.createBiquadFilter();
  oceanFoamHp.type = 'highpass';
  oceanFoamHp.frequency.value = 950;
  const oceanFoamLp = ctx.createBiquadFilter();
  oceanFoamLp.type = 'lowpass';
  oceanFoamLp.frequency.value = 3400;

  // Wave rhythm LFO (~8.3s period per surf wave)
  const waveCycleLfo = ctx.createOscillator();
  waveCycleLfo.type = 'sine';
  waveCycleLfo.frequency.value = 0.12;

  const waveSecondaryLfo = ctx.createOscillator();
  waveSecondaryLfo.type = 'sine';
  waveSecondaryLfo.frequency.value = 0.047; // slow natural tide variation

  const waveBodyFreqDepth = ctx.createGain();
  waveBodyFreqDepth.gain.value = 310;
  waveCycleLfo.connect(waveBodyFreqDepth);
  waveBodyFreqDepth.connect(oceanBodyFilter.frequency);

  const oceanSwellGain = ctx.createGain();
  oceanSwellGain.gain.value = 0.62;
  const waveAmpDepth = ctx.createGain();
  waveAmpDepth.gain.value = 0.34;
  waveCycleLfo.connect(waveAmpDepth);
  waveAmpDepth.connect(oceanSwellGain.gain);

  const waveTideDepth = ctx.createGain();
  waveTideDepth.gain.value = 0.14;
  waveSecondaryLfo.connect(waveTideDepth);
  waveTideDepth.connect(oceanSwellGain.gain);

  // Foam peaks softly along with wave swell
  const oceanFoamSwell = ctx.createGain();
  oceanFoamSwell.gain.value = 0.24;
  const foamAmpDepth = ctx.createGain();
  foamAmpDepth.gain.value = 0.2;
  waveCycleLfo.connect(foamAmpDepth);
  foamAmpDepth.connect(oceanFoamSwell.gain);

  // Gentle shoreline stereo pan motion
  const oceanPanner = ctx.createStereoPanner();
  const oceanPanDepth = ctx.createGain();
  oceanPanDepth.gain.value = 0.28;
  waveSecondaryLfo.connect(oceanPanDepth);
  oceanPanDepth.connect(oceanPanner.pan);

  const oceanGain = ctx.createGain();
  oceanGain.gain.value = (params.ocean / 100) * 0.92;

  oceanBodySrc.connect(oceanBodyFilter);
  oceanBodyFilter.connect(oceanSwellGain);
  oceanSwellGain.connect(oceanPanner);

  oceanFoamSrc.connect(oceanFoamHp);
  oceanFoamHp.connect(oceanFoamLp);
  oceanFoamLp.connect(oceanFoamSwell);
  oceanFoamSwell.connect(oceanPanner);

  oceanPanner.connect(oceanGain);
  oceanGain.connect(mixBus);

  oceanBodySrc.start(0, 2.7);
  oceanFoamSrc.start(0, 3.1);
  waveCycleLfo.start(0);
  waveSecondaryLfo.start(0);

  // --- LAYER 7: Crackling Fireplace / Campfire ---
  const fireRumbleSrc = ctx.createBufferSource();
  fireRumbleSrc.buffer = brownA;
  fireRumbleSrc.loop = true;

  const fireRumbleHp = ctx.createBiquadFilter();
  fireRumbleHp.type = 'highpass';
  fireRumbleHp.frequency.value = 55;

  const fireRumbleLp = ctx.createBiquadFilter();
  fireRumbleLp.type = 'lowpass';
  fireRumbleLp.frequency.value = 280;
  fireRumbleLp.Q.value = 0.9;

  // Dancing flame flutter modulation
  const fireFlutterGain = ctx.createGain();
  fireFlutterGain.gain.value = 0.62;

  const fireFlutterLfoA = ctx.createOscillator();
  fireFlutterLfoA.frequency.value = 1.35;
  const fireFlutterDepthA = ctx.createGain();
  fireFlutterDepthA.gain.value = 0.16;
  fireFlutterLfoA.connect(fireFlutterDepthA);
  fireFlutterDepthA.connect(fireFlutterGain.gain);

  const fireFlutterLfoB = ctx.createOscillator();
  fireFlutterLfoB.frequency.value = 2.9;
  const fireFlutterDepthB = ctx.createGain();
  fireFlutterDepthB.gain.value = 0.1;
  fireFlutterLfoB.connect(fireFlutterDepthB);
  fireFlutterDepthB.connect(fireFlutterGain.gain);

  // Subtle glowing embers bed
  const fireEmberSrc = ctx.createBufferSource();
  fireEmberSrc.buffer = pinkB;
  fireEmberSrc.loop = true;
  const fireEmberBp = ctx.createBiquadFilter();
  fireEmberBp.type = 'bandpass';
  fireEmberBp.frequency.value = 2100;
  fireEmberBp.Q.value = 1.1;
  const fireEmberGain = ctx.createGain();
  fireEmberGain.gain.value = 0.08;

  // Crisp wood snaps & pops
  const fireCrackleSrc = ctx.createBufferSource();
  fireCrackleSrc.buffer = fireCrackles;
  fireCrackleSrc.loop = true;
  const fireCrackleHp = ctx.createBiquadFilter();
  fireCrackleHp.type = 'highpass';
  fireCrackleHp.frequency.value = 720;
  const fireCrackleMix = ctx.createGain();
  fireCrackleMix.gain.value = 0.95;

  const fireplaceGain = ctx.createGain();
  fireplaceGain.gain.value = (params.fireplace / 100) * 0.92;

  fireRumbleSrc.connect(fireRumbleHp);
  fireRumbleHp.connect(fireRumbleLp);
  fireRumbleLp.connect(fireFlutterGain);
  fireFlutterGain.connect(fireplaceGain);

  fireEmberSrc.connect(fireEmberBp);
  fireEmberBp.connect(fireEmberGain);
  fireEmberGain.connect(fireplaceGain);

  fireCrackleSrc.connect(fireCrackleHp);
  fireCrackleHp.connect(fireCrackleMix);
  fireCrackleMix.connect(fireplaceGain);

  fireplaceGain.connect(mixBus);

  fireRumbleSrc.start(0, 0.9);
  fireEmberSrc.start(0, 2.2);
  fireCrackleSrc.start(0);
  fireFlutterLfoA.start(0);
  fireFlutterLfoB.start(0);

  // --- LAYER 8: Thunder Bus ---
  const thunderBus = ctx.createGain();
  thunderBus.gain.value = 1.0;
  thunderBus.connect(mixBus);

  // --- MASTER TONE FILTER ---
  const masterTone = ctx.createBiquadFilter();
  masterTone.type = 'lowpass';
  masterTone.frequency.value = toneToFrequency(params.tone);
  masterTone.Q.value = 0.55;

  mixBus.connect(masterTone);

  // --- MID / SIDE STEREO WIDTH MATRIX ---
  const splitter = ctx.createChannelSplitter(2);
  const merger = ctx.createChannelMerger(2);

  const midSum = ctx.createGain();
  midSum.gain.value = 0.5;
  const sidePos = ctx.createGain();
  sidePos.gain.value = 0.5;
  const sideNeg = ctx.createGain();
  sideNeg.gain.value = -0.5;

  const midGain = ctx.createGain();
  const sideGain = ctx.createGain();
  const widthNorm = params.stereoWidth / 100;
  midGain.gain.value = 1.0;
  sideGain.gain.value = widthNorm * 1.15;

  const sideInvert = ctx.createGain();
  sideInvert.gain.value = -1;

  masterTone.connect(splitter);
  // Mid = (L + R) / 2
  splitter.connect(midSum, 0);
  splitter.connect(midSum, 1);
  midSum.connect(midGain);

  // Side = (L - R) / 2
  splitter.connect(sidePos, 0);
  splitter.connect(sideNeg, 1);
  sidePos.connect(sideGain);
  sideNeg.connect(sideGain);

  // Recombine: L = Mid + Side, R = Mid - Side
  midGain.connect(merger, 0, 0);
  sideGain.connect(merger, 0, 0);

  midGain.connect(merger, 0, 1);
  sideGain.connect(sideInvert);
  sideInvert.connect(merger, 0, 1);

  // --- MASTER DYNAMICS & GAIN ---
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 14;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.18;

  const masterGain = ctx.createGain();
  masterGain.gain.value = (params.masterVolume / 100) * 0.9;

  merger.connect(compressor);
  compressor.connect(masterGain);

  let analyser: AnalyserNode | undefined;
  if (withAnalyser) {
    analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    analyser.smoothingTimeConstant = 0.82;
    masterGain.connect(analyser);
    analyser.connect(ctx.destination);
  } else {
    masterGain.connect(ctx.destination);
  }

  return {
    steadyGain,
    dropletGain,
    streamGain,
    windGain,
    oceanGain,
    fireplaceGain,
    thunderBus,
    masterTone,
    midGain,
    sideGain,
    masterGain,
    analyser,
    brownBuffer: brownA,
    pinkBuffer: pinkA,
  };
}

/**
 * Real-time Web Audio Rain Engine for interactive sound design & live preview.
 */
export class LiveRainEngine {
  private ctx: AudioContext | null = null;
  private handles: SynthGraphHandles | null = null;
  private currentParams: RainMixParams;
  private isPlaying = false;
  private thunderTimer: number | null = null;
  private onThunderFlash?: () => void;

  constructor(initialParams: RainMixParams, onThunderFlash?: () => void) {
    this.currentParams = { ...initialParams };
    this.onThunderFlash = onThunderFlash;
  }

  public async start(): Promise<void> {
    if (this.isPlaying) return;

    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.handles = buildRainGraph(this.ctx, this.currentParams, 12, 4219, true);
      // Smooth fade-in from silence
      this.handles.masterGain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
      this.handles.masterGain.gain.linearRampToValueAtTime(
        (this.currentParams.masterVolume / 100) * 0.9,
        this.ctx.currentTime + 0.35
      );
    } else if (this.ctx.state === 'suspended') {
      await this.ctx.resume();
      if (this.handles) {
        const now = this.ctx.currentTime;
        this.handles.masterGain.gain.cancelScheduledValues(now);
        this.handles.masterGain.gain.setValueAtTime(0.0001, now);
        this.handles.masterGain.gain.linearRampToValueAtTime(
          (this.currentParams.masterVolume / 100) * 0.9,
          now + 0.25
        );
      }
    }

    this.isPlaying = true;
    this.scheduleNextThunder();
  }

  public async pause(): Promise<void> {
    if (!this.isPlaying || !this.ctx) return;
    this.isPlaying = false;
    if (this.thunderTimer !== null) {
      window.clearTimeout(this.thunderTimer);
      this.thunderTimer = null;
    }

    if (this.handles) {
      const now = this.ctx.currentTime;
      this.handles.masterGain.gain.cancelScheduledValues(now);
      this.handles.masterGain.gain.setValueAtTime(this.handles.masterGain.gain.value, now);
      this.handles.masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.18);
    }

    window.setTimeout(() => {
      if (!this.isPlaying && this.ctx && this.ctx.state === 'running') {
        void this.ctx.suspend();
      }
    }, 200);
  }

  public updateParams(next: RainMixParams): void {
    const prevThunder = this.currentParams.thunder;
    this.currentParams = { ...next };

    if (!this.ctx || !this.handles) return;
    const now = this.ctx.currentTime;
    const tau = 0.08;

    this.handles.steadyGain.gain.setTargetAtTime((next.steadyRain / 100) * 0.72, now, tau);
    this.handles.dropletGain.gain.setTargetAtTime((next.droplets / 100) * 0.92, now, tau);
    this.handles.streamGain.gain.setTargetAtTime((next.stream / 100) * 0.85, now, tau);
    this.handles.windGain.gain.setTargetAtTime((next.wind / 100) * 0.56, now, tau);
    this.handles.oceanGain.gain.setTargetAtTime((next.ocean / 100) * 0.92, now, tau);
    this.handles.fireplaceGain.gain.setTargetAtTime((next.fireplace / 100) * 0.92, now, tau);
    this.handles.masterTone.frequency.setTargetAtTime(toneToFrequency(next.tone), now, tau);
    this.handles.sideGain.gain.setTargetAtTime((next.stereoWidth / 100) * 1.15, now, tau);

    if (this.isPlaying) {
      this.handles.masterGain.gain.setTargetAtTime((next.masterVolume / 100) * 0.9, now, tau);
    }

    if (this.isPlaying && prevThunder === 0 && next.thunder > 0) {
      this.scheduleNextThunder();
    }
  }

  public triggerThunder(overrideStrength?: number): void {
    if (!this.ctx || !this.handles || !this.isPlaying) return;
    const strength =
      overrideStrength !== undefined
        ? overrideStrength
        : Math.max(0.42, this.currentParams.thunder / 100);
    scheduleThunderEvent(
      this.ctx,
      this.handles.thunderBus,
      this.handles.brownBuffer,
      this.handles.pinkBuffer,
      this.ctx.currentTime + 0.02,
      strength,
      Math.random
    );
    this.onThunderFlash?.();
  }

  private scheduleNextThunder(): void {
    if (this.thunderTimer !== null) {
      window.clearTimeout(this.thunderTimer);
      this.thunderTimer = null;
    }
    if (!this.isPlaying) return;

    const level = this.currentParams.thunder;
    if (level <= 2) {
      // Check again periodically in case user raises thunder
      this.thunderTimer = window.setTimeout(() => this.scheduleNextThunder(), 2500);
      return;
    }

    // Higher thunder setting -> more frequent distant rumbles (6s to 20s)
    const norm = level / 100;
    const minDelay = 16000 - norm * 10500;
    const jitter = (1 - norm * 0.55) * 9000;
    const waitMs = Math.max(4200, minDelay + Math.random() * jitter);

    this.thunderTimer = window.setTimeout(() => {
      if (!this.isPlaying) return;
      if (this.currentParams.thunder > 2) {
        this.triggerThunder(this.currentParams.thunder / 100);
      }
      this.scheduleNextThunder();
    }, waitMs);
  }

  public getAnalyser(): AnalyserNode | null {
    return this.handles?.analyser ?? null;
  }

  public dispose(): void {
    this.isPlaying = false;
    if (this.thunderTimer !== null) {
      window.clearTimeout(this.thunderTimer);
      this.thunderTimer = null;
    }
    if (this.ctx) {
      void this.ctx.close();
      this.ctx = null;
      this.handles = null;
    }
  }
}

/**
 * Renders the current rain mix into a downloadable 16-bit Stereo WAV Blob
 * using OfflineAudioContext with optional seamless crossfade looping.
 */
export async function renderRainToWav(
  params: RainMixParams,
  durationSec: number,
  sampleRate: 44100 | 48000,
  seamlessLoop: boolean,
  onProgress?: (percent: number) => void
): Promise<EncodedWavResult> {
  onProgress?.(8);

  const overlapSec = seamlessLoop ? Math.min(2.5, durationSec * 0.22) : 0;
  const totalRenderSec = durationSec + overlapSec;
  const totalFrames = Math.ceil(totalRenderSec * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, totalFrames, sampleRate);

  // Use a clean loopable source buffer length capped at 18s for fast synthesis
  // even on 5-minute exports, while LFOs + thunder evolve continuously across the full length.
  const sourceTextureSec = Math.min(18, Math.max(8, durationSec));
  const seed = Math.floor(Date.now() % 100000) + 1337;

  onProgress?.(24);
  const handles = buildRainGraph(offlineCtx, params, sourceTextureSec, seed, false);

  // Deterministically schedule rolling thunder across the timeline if enabled
  if (params.thunder > 2) {
    const rand = createRng(seed + 909);
    const norm = params.thunder / 100;
    const avgInterval = 18 - norm * 10.5; // 7.5s to 18s
    let cursor = Math.min(durationSec * 0.25, 2.2 + rand() * 3.5);
    const safeEnd = Math.max(cursor, durationSec - 5.5);

    while (cursor < safeEnd) {
      scheduleThunderEvent(
        offlineCtx,
        handles.thunderBus,
        handles.brownBuffer,
        handles.pinkBuffer,
        cursor,
        norm * (0.75 + rand() * 0.25),
        rand
      );
      cursor += Math.max(5.5, avgInterval * (0.65 + rand() * 0.75));
    }
  }

  onProgress?.(48);

  // Yield briefly so the UI renders the progress indicator smoothly before heavy DSP work
  await new Promise((resolve) => window.setTimeout(resolve, 25));

  const renderedBuffer = await offlineCtx.startRendering();
  onProgress?.(82);

  await new Promise((resolve) => window.setTimeout(resolve, 15));
  const encoded = encodeAudioBufferToWav(renderedBuffer, durationSec, seamlessLoop, 96);
  onProgress?.(100);

  return encoded;
}
