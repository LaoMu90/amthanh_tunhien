#!/usr/bin/env node
/**
 * Ambient Sound Generator CLI (Zero Dependencies)
 * Synthesizes studio-quality 16-bit Stereo PCM WAV files for rain, droplets,
 * thunder, flowing stream, wind, ocean waves, and crackling fireplace.
 *
 * Usage:
 *   node scripts/generate-ambient.mjs --preset rain-fireplace --duration 60 --loop --output rain-fire.wav
 *   node scripts/generate-ambient.mjs --rain 70 --droplets 50 --fireplace 80 --duration 30 --output cozy.wav
 */

import fs from 'node:fs';
import path from 'node:path';

const PRESETS = {
  'night-rain': {
    steadyRain: 74,
    droplets: 58,
    thunder: 14,
    stream: 0,
    wind: 22,
    ocean: 0,
    fireplace: 0,
    tone: 48,
    stereoWidth: 78,
    masterVolume: 82,
  },
  'rain-fireplace': {
    steadyRain: 62,
    droplets: 36,
    thunder: 0,
    stream: 0,
    wind: 14,
    ocean: 0,
    fireplace: 78,
    tone: 44,
    stereoWidth: 76,
    masterVolume: 84,
  },
  'forest-stream': {
    steadyRain: 0,
    droplets: 14,
    thunder: 0,
    stream: 84,
    wind: 46,
    ocean: 0,
    fireplace: 0,
    tone: 78,
    stereoWidth: 90,
    masterVolume: 82,
  },
  'sunset-ocean': {
    steadyRain: 0,
    droplets: 0,
    thunder: 0,
    stream: 0,
    wind: 36,
    ocean: 88,
    fireplace: 0,
    tone: 62,
    stereoWidth: 94,
    masterVolume: 84,
  },
  'winter-hearth': {
    steadyRain: 0,
    droplets: 0,
    thunder: 0,
    stream: 0,
    wind: 18,
    ocean: 0,
    fireplace: 92,
    tone: 56,
    stereoWidth: 72,
    masterVolume: 84,
  },
  'summer-downpour': {
    steadyRain: 90,
    droplets: 82,
    thunder: 52,
    stream: 0,
    wind: 42,
    ocean: 0,
    fireplace: 0,
    tone: 76,
    stereoWidth: 92,
    masterVolume: 85,
  },
  'midnight-storm': {
    steadyRain: 96,
    droplets: 76,
    thunder: 84,
    stream: 0,
    wind: 78,
    ocean: 0,
    fireplace: 0,
    tone: 64,
    stereoWidth: 100,
    masterVolume: 86,
  },
};

function printHelp() {
  console.log(`Ambient Sound Generator CLI (Zero-Dependency 16-bit Stereo WAV)

Usage:
  node scripts/generate-ambient.mjs [options]

Presets (--preset <name>):
  night-rain       Steady warm night rain with light droplets and subtle wind
  rain-fireplace   Gentle rain blended with crackling fireplace
  forest-stream    Babbling forest brook with gentle breeze
  sunset-ocean     Rhythmic ocean surf waves and coastal wind
  winter-hearth    Cozy wood fireplace rumble and crisp ember crackles
  summer-downpour  Heavy crisp rain with occasional distant thunder
  midnight-storm   Intense rain, strong wind gusts, and rolling thunder

Layer Levels (0 - 100):
  --rain <n>       Steady ambient rain sheet
  --droplets <n>   Close water droplets & patter
  --thunder <n>    Distant rolling thunder
  --stream <n>     Flowing brook / stream water
  --wind <n>       Wind gusts through foliage
  --ocean <n>      Rhythmic ocean waves & surf foam
  --fireplace <n>  Crackling fireplace & hearth rumble

Master & Output Options:
  --tone <n>       Brightness low-pass filter (0 warm .. 100 bright, default 55)
  --width <n>      Stereo width (0 mono .. 100 wide, default 80)
  --volume <n>     Master volume (0 .. 100, default 84)
  --duration <s>   Duration in seconds (1 .. 600, default 30)
  --rate <hz>      Sample rate: 44100 or 48000 (default 44100)
  --loop           Enable equal-power seamless loop crossfade (default true)
  --no-loop        Disable seamless loop crossfade
  --seed <n>       Deterministic integer PRNG seed
  --output <path>  Output WAV file path (default ambient-sound.wav)
  --help           Show this help message
`);
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function parseArgs(argv) {
  const args = argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    printHelp();
    process.exit(0);
  }

  let presetName = null;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--preset' && args[i + 1]) {
      presetName = args[i + 1];
    }
  }

  const hasExplicitLayer = args.some((a) =>
    ['--rain', '--droplets', '--thunder', '--stream', '--wind', '--ocean', '--fireplace'].includes(a)
  );

  let config;
  if (presetName) {
    if (!PRESETS[presetName]) {
      console.error(`Unknown preset "${presetName}". Available: ${Object.keys(PRESETS).join(', ')}`);
      process.exit(1);
    }
    config = { ...PRESETS[presetName] };
  } else if (hasExplicitLayer) {
    config = {
      steadyRain: 0,
      droplets: 0,
      thunder: 0,
      stream: 0,
      wind: 0,
      ocean: 0,
      fireplace: 0,
      tone: 55,
      stereoWidth: 80,
      masterVolume: 84,
    };
  } else {
    config = { ...PRESETS['night-rain'] };
  }

  const opts = {
    ...config,
    durationSec: 30,
    sampleRate: 44100,
    seamlessLoop: true,
    seed: 202604,
    outputPath: 'ambient-sound.wav',
  };

  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    const next = args[i + 1];
    const num = () => {
      const parsed = Number(next);
      if (!Number.isFinite(parsed)) {
        console.error(`Invalid numeric value for ${flag}: "${next}"`);
        process.exit(1);
      }
      i++;
      return parsed;
    };

    switch (flag) {
      case '--preset':
        i++;
        break;
      case '--rain':
        opts.steadyRain = clamp(num(), 0, 100);
        break;
      case '--droplets':
        opts.droplets = clamp(num(), 0, 100);
        break;
      case '--thunder':
        opts.thunder = clamp(num(), 0, 100);
        break;
      case '--stream':
        opts.stream = clamp(num(), 0, 100);
        break;
      case '--wind':
        opts.wind = clamp(num(), 0, 100);
        break;
      case '--ocean':
        opts.ocean = clamp(num(), 0, 100);
        break;
      case '--fireplace':
        opts.fireplace = clamp(num(), 0, 100);
        break;
      case '--tone':
        opts.tone = clamp(num(), 0, 100);
        break;
      case '--width':
        opts.stereoWidth = clamp(num(), 0, 100);
        break;
      case '--volume':
        opts.masterVolume = clamp(num(), 0, 100);
        break;
      case '--duration':
        opts.durationSec = clamp(num(), 1, 600);
        break;
      case '--rate': {
        const sr = num();
        if (sr !== 44100 && sr !== 48000) {
          console.error('--rate must be 44100 or 48000');
          process.exit(1);
        }
        opts.sampleRate = sr;
        break;
      }
      case '--loop':
        opts.seamlessLoop = true;
        break;
      case '--no-loop':
        opts.seamlessLoop = false;
        break;
      case '--seed':
        opts.seed = Math.floor(num());
        break;
      case '--output':
      case '-o':
        if (!next) {
          console.error('Missing path after --output');
          process.exit(1);
        }
        opts.outputPath = next;
        i++;
        break;
      default:
        console.error(`Unknown option: ${flag}. Run with --help for usage.`);
        process.exit(1);
    }
  }

  return opts;
}

function createRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class BiquadFilter {
  constructor() {
    this.b0 = 1;
    this.b1 = 0;
    this.b2 = 0;
    this.a1 = 0;
    this.a2 = 0;
    this.x1 = 0;
    this.x2 = 0;
    this.y1 = 0;
    this.y2 = 0;
  }

  setLowpass(freq, q, sampleRate) {
    const f = clamp(freq, 20, sampleRate * 0.45);
    const w0 = (2 * Math.PI * f) / sampleRate;
    const cosW0 = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.1, q));
    const a0 = 1 + alpha;
    this.b0 = ((1 - cosW0) / 2) / a0;
    this.b1 = (1 - cosW0) / a0;
    this.b2 = ((1 - cosW0) / 2) / a0;
    this.a1 = (-2 * cosW0) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  setHighpass(freq, q, sampleRate) {
    const f = clamp(freq, 20, sampleRate * 0.45);
    const w0 = (2 * Math.PI * f) / sampleRate;
    const cosW0 = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.1, q));
    const a0 = 1 + alpha;
    this.b0 = ((1 + cosW0) / 2) / a0;
    this.b1 = (-(1 + cosW0)) / a0;
    this.b2 = ((1 + cosW0) / 2) / a0;
    this.a1 = (-2 * cosW0) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  setBandpass(freq, q, sampleRate) {
    const f = clamp(freq, 20, sampleRate * 0.45);
    const w0 = (2 * Math.PI * f) / sampleRate;
    const cosW0 = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.1, q));
    const a0 = 1 + alpha;
    this.b0 = alpha / a0;
    this.b1 = 0;
    this.b2 = -alpha / a0;
    this.a1 = (-2 * cosW0) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  process(x) {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

function createStereoPink(length, seed) {
  const rand = createRng(seed);
  const channels = [new Float32Array(length), new Float32Array(length)];
  for (let ch = 0; ch < 2; ch++) {
    const out = channels[ch];
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < 256; i++) {
      const w = rand() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      b6 = w * 0.115926;
    }
    for (let i = 0; i < length; i++) {
      const w = rand() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.96900 * b2 + w * 0.1538520;
      b3 = 0.86650 * b3 + w * 0.3104856;
      b4 = 0.55000 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.0168980;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
  }
  return channels;
}

function createStereoBrown(length, seed) {
  const rand = createRng(seed);
  const channels = [new Float32Array(length), new Float32Array(length)];
  for (let ch = 0; ch < 2; ch++) {
    const out = channels[ch];
    let last = 0;
    for (let i = 0; i < length; i++) {
      const w = rand() * 2 - 1;
      last = (last + 0.025 * w) / 1.025;
      out[i] = last * 3.1;
    }
  }
  return channels;
}

function addDroplets(left, right, sampleRate, gain, seed) {
  if (gain <= 0) return;
  const length = left.length;
  const durationSec = length / sampleRate;
  const rand = createRng(seed);
  const totalDrops = Math.floor(durationSec * 58);

  for (let d = 0; d < totalDrops; d++) {
    const start = Math.floor(rand() * length);
    const intensity = (Math.pow(rand(), 2.35) * 0.55 + 0.04) * gain;
    const pan = rand() * 2 - 1;
    const gL = Math.cos((pan + 1) * Math.PI * 0.25) * intensity;
    const gR = Math.sin((pan + 1) * Math.PI * 0.25) * intensity;

    const baseFreq = 950 + Math.pow(rand(), 1.6) * 5200;
    const glide = rand() > 0.35 ? 1.24 : 0.86;
    const decay = 0.0035 + rand() * 0.015;
    const count = Math.min(Math.floor(decay * sampleRate * 3.8), Math.floor(sampleRate * 0.09));
    const attack = Math.max(2, Math.floor(sampleRate * 0.00035));

    let phase = rand() * Math.PI * 2;
    let prevNoise = 0;
    for (let i = 0; i < count; i++) {
      const idx = start + i;
      if (idx >= length) break;
      const t = i / sampleRate;
      const p = i / count;
      const env = (i < attack ? i / attack : 1) * Math.exp(-t / decay);
      phase += (2 * Math.PI * baseFreq * (1 + (glide - 1) * p)) / sampleRate;
      const w = rand() * 2 - 1;
      prevNoise = prevNoise * 0.45 + w * 0.55;
      const s = (Math.sin(phase) * 0.58 + prevNoise * 0.42) * env;
      left[idx] += s * gL;
      right[idx] += s * gR;
    }
  }
}

function addStreamBubbles(left, right, sampleRate, gain, seed) {
  if (gain <= 0) return;
  const length = left.length;
  const durationSec = length / sampleRate;
  const rand = createRng(seed);
  const totalBubbles = Math.floor(durationSec * 42);

  for (let b = 0; b < totalBubbles; b++) {
    const start = Math.floor(rand() * length);
    const amp = (Math.pow(rand(), 1.9) * 0.34 + 0.035) * gain;
    const pan = (rand() * 2 - 1) * 0.85;
    const gL = Math.cos((pan + 1) * Math.PI * 0.25) * amp;
    const gR = Math.sin((pan + 1) * Math.PI * 0.25) * amp;

    const startFreq = 320 + Math.pow(rand(), 1.4) * 1250;
    const rise = 1.25 + rand() * 0.65;
    const dur = 0.014 + rand() * 0.042;
    const count = Math.min(Math.floor(dur * sampleRate), Math.floor(sampleRate * 0.07));

    let phase = rand() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const idx = start + i;
      if (idx >= length) break;
      const p = i / count;
      const sEnv = Math.sin(p * Math.PI);
      const env = sEnv * sEnv * Math.exp(-p * 1.15);
      phase += (2 * Math.PI * startFreq * (1 + (rise - 1) * p * p)) / sampleRate;
      const sample = Math.sin(phase) * env;
      left[idx] += sample * gL;
      right[idx] += sample * gR;
    }
  }
}

function addFireCrackles(left, right, sampleRate, gain, seed) {
  if (gain <= 0) return;
  const length = left.length;
  const durationSec = length / sampleRate;
  const rand = createRng(seed);
  const totalEvents = Math.floor(durationSec * 16);

  for (let e = 0; e < totalEvents; e++) {
    const baseStart = Math.floor(rand() * length);
    const subCount = rand() < 0.28 ? 2 + Math.floor(rand() * 3) : 1;
    const basePan = (rand() * 2 - 1) * 0.68;

    for (let s = 0; s < subCount; s++) {
      const jitter = s === 0 ? 0 : Math.floor((0.006 + rand() * 0.045) * sampleRate);
      const start = baseStart + jitter;
      if (start >= length) break;
      const isSharp = rand() < 0.32;
      const intensity = (isSharp ? 0.42 + rand() * 0.55 : 0.08 + Math.pow(rand(), 1.8) * 0.34) * gain;
      const pan = clamp(basePan + (rand() * 0.2 - 0.1), -0.9, 0.9);
      const gL = Math.cos((pan + 1) * Math.PI * 0.25) * intensity;
      const gR = Math.sin((pan + 1) * Math.PI * 0.25) * intensity;

      const decay = isSharp ? 0.0012 + rand() * 0.0032 : 0.002 + rand() * 0.007;
      const count = Math.min(Math.floor(decay * sampleRate * 4.5), Math.floor(sampleRate * 0.035));
      const snapFreq = isSharp ? 1800 + rand() * 4800 : 1200 + rand() * 3200;

      let phase = rand() * Math.PI * 2;
      let prev = 0;
      for (let i = 0; i < count; i++) {
        const idx = start + i;
        if (idx >= length) break;
        const t = i / sampleRate;
        const env = Math.exp(-t / decay);
        const w = rand() * 2 - 1;
        const hp = w - prev * 0.68;
        prev = w;
        phase += (2 * Math.PI * snapFreq) / sampleRate;
        const body = Math.sin(phase) * Math.exp(-t / (decay * 0.65));
        const sample = (hp * 0.62 + body * 0.38) * env;
        left[idx] += sample * gL;
        right[idx] += sample * gR;
      }
    }
  }
}

function addThunder(left, right, brown, pink, sampleRate, thunderLevel, durationSec, seed) {
  if (thunderLevel <= 2) return;
  const rand = createRng(seed);
  const norm = thunderLevel / 100;
  const avgInterval = 18 - norm * 10.5;
  let cursorSec = Math.min(durationSec * 0.25, 2.2 + rand() * 3.5);
  const safeEnd = Math.max(cursorSec, durationSec - 5.5);

  while (cursorSec < safeEnd) {
    const dur = 4.6 + rand() * 4.4;
    const startSample = Math.floor(cursorSec * sampleRate);
    const totalSamples = Math.min(left.length - startSample, Math.floor(dur * sampleRate));
    if (totalSamples <= 0) break;

    const pan = (rand() * 2 - 1) * 0.65;
    const gL = Math.cos((pan + 1) * Math.PI * 0.25);
    const gR = Math.sin((pan + 1) * Math.PI * 0.25);
    const peakAmp = norm * (0.48 + rand() * 0.34);

    const lpL = new BiquadFilter();
    const lpR = new BiquadFilter();
    const startFreq = 185 + rand() * 95;
    const endFreq = 52 + rand() * 22;

    const attackSamples = Math.floor((0.16 + rand() * 0.24) * sampleRate);
    const secondPeakSample = Math.floor((1.1 + rand() * 0.7) * sampleRate);

    for (let i = 0; i < totalSamples; i++) {
      const idx = startSample + i;
      const p = i / totalSamples;
      if (i % 128 === 0) {
        const f = startFreq * Math.pow(endFreq / startFreq, p);
        lpL.setLowpass(f, 1.3, sampleRate);
        lpR.setLowpass(f, 1.3, sampleRate);
      }

      let env;
      if (i < attackSamples) {
        env = (i / attackSamples) * peakAmp;
      } else if (i < secondPeakSample) {
        const q = (i - attackSamples) / Math.max(1, secondPeakSample - attackSamples);
        env = peakAmp * (0.42 + 0.58 * Math.cos(q * Math.PI * 0.5) + 0.35 * Math.sin(q * Math.PI));
      } else {
        const q = (i - secondPeakSample) / Math.max(1, totalSamples - secondPeakSample);
        env = peakAmp * 0.78 * Math.exp(-q * 3.6);
      }

      const rawL = brown[0][idx] * 0.8 + pink[0][idx] * 0.2;
      const rawR = brown[1][idx] * 0.8 + pink[1][idx] * 0.2;
      left[idx] += lpL.process(rawL) * env * gL;
      right[idx] += lpR.process(rawR) * env * gR;
    }

    cursorSec += Math.max(5.5, avgInterval * (0.65 + rand() * 0.75));
  }
}

function synthesizeAmbient(opts) {
  const sr = opts.sampleRate;
  const overlapSec = opts.seamlessLoop ? Math.min(2.5, opts.durationSec * 0.22) : 0;
  const targetFrames = Math.round(opts.durationSec * sr);
  const totalFrames = targetFrames + Math.round(overlapSec * sr);

  const pinkA = createStereoPink(totalFrames, opts.seed + 11);
  const pinkB = createStereoPink(totalFrames, opts.seed + 29);
  const brownA = createStereoBrown(totalFrames, opts.seed + 47);

  const mixL = new Float32Array(totalFrames);
  const mixR = new Float32Array(totalFrames);

  // Filters per channel
  const rainHpL = new BiquadFilter(), rainHpR = new BiquadFilter();
  const rainLpL = new BiquadFilter(), rainLpR = new BiquadFilter();
  rainHpL.setHighpass(145, 0.707, sr);
  rainHpR.setHighpass(145, 0.707, sr);

  const windBp1L = new BiquadFilter(), windBp1R = new BiquadFilter();
  const windBp2L = new BiquadFilter(), windBp2R = new BiquadFilter();

  const streamHpL = new BiquadFilter(), streamHpR = new BiquadFilter();
  const streamBpL = new BiquadFilter(), streamBpR = new BiquadFilter();
  streamHpL.setHighpass(260, 0.707, sr);
  streamHpR.setHighpass(260, 0.707, sr);

  const oceanLpL = new BiquadFilter(), oceanLpR = new BiquadFilter();
  const oceanFoamHpL = new BiquadFilter(), oceanFoamHpR = new BiquadFilter();
  oceanFoamHpL.setHighpass(950, 0.707, sr);
  oceanFoamHpR.setHighpass(950, 0.707, sr);

  const fireHpL = new BiquadFilter(), fireHpR = new BiquadFilter();
  const fireLpL = new BiquadFilter(), fireLpR = new BiquadFilter();
  fireHpL.setHighpass(55, 0.707, sr);
  fireHpR.setHighpass(55, 0.707, sr);
  fireLpL.setLowpass(280, 0.9, sr);
  fireLpR.setLowpass(280, 0.9, sr);

  const gRain = (opts.steadyRain / 100) * 0.72;
  const gWind = (opts.wind / 100) * 0.56;
  const gStream = (opts.stream / 100) * 0.55;
  const gOcean = (opts.ocean / 100) * 0.92;
  const gFire = (opts.fireplace / 100) * 0.78;

  for (let i = 0; i < totalFrames; i++) {
    const t = i / sr;

    // Update slowly varying LFO filter cutoffs every 64 samples (~1.4ms)
    if ((i & 63) === 0) {
      if (gRain > 0) {
        const f = 4100 + Math.sin(2 * Math.PI * 0.085 * t) * 340;
        rainLpL.setLowpass(f, 0.55, sr);
        rainLpR.setLowpass(f, 0.55, sr);
      }
      if (gWind > 0) {
        const f1 = 340 + Math.sin(2 * Math.PI * 0.068 * t) * 145;
        const f2 = 720 + Math.sin(2 * Math.PI * 0.113 * t) * 220;
        windBp1L.setBandpass(f1, 2.8, sr);
        windBp1R.setBandpass(f1, 2.8, sr);
        windBp2L.setBandpass(f2, 3.4, sr);
        windBp2R.setBandpass(f2, 3.4, sr);
      }
      if (gStream > 0) {
        const sf = 920 + Math.sin(2 * Math.PI * 0.23 * t) * 280;
        streamBpL.setBandpass(sf, 0.75, sr);
        streamBpR.setBandpass(sf, 0.75, sr);
      }
      if (gOcean > 0) {
        const of = 480 + Math.sin(2 * Math.PI * 0.12 * t) * 310;
        oceanLpL.setLowpass(of, 0.7, sr);
        oceanLpR.setLowpass(of, 0.7, sr);
      }
    }

    let sL = 0;
    let sR = 0;

    if (gRain > 0) {
      sL += rainLpL.process(rainHpL.process(pinkA[0][i])) * gRain;
      sR += rainLpR.process(rainHpR.process(pinkA[1][i])) * gRain;
    }

    if (gWind > 0) {
      const swell = 0.65 + Math.sin(2 * Math.PI * 0.09 * t) * 0.32;
      sL += (windBp1L.process(pinkB[0][i]) + windBp2L.process(pinkB[0][i])) * swell * gWind;
      sR += (windBp1R.process(pinkB[1][i]) + windBp2R.process(pinkB[1][i])) * swell * gWind;
    }

    if (gStream > 0) {
      sL += streamBpL.process(streamHpL.process(pinkB[0][i])) * gStream;
      sR += streamBpR.process(streamHpR.process(pinkB[1][i])) * gStream;
    }

    if (gOcean > 0) {
      const wave = Math.sin(2 * Math.PI * 0.12 * t);
      const tide = Math.sin(2 * Math.PI * 0.047 * t);
      const bodyEnv = 0.62 + wave * 0.34 + tide * 0.14;
      const foamEnv = 0.24 + wave * 0.2;
      const pan = tide * 0.28;
      const pL = Math.cos((pan + 1) * Math.PI * 0.25);
      const pR = Math.sin((pan + 1) * Math.PI * 0.25);
      const oL = oceanLpL.process(brownA[0][i]) * bodyEnv + oceanFoamHpL.process(pinkA[0][i]) * foamEnv;
      const oR = oceanLpR.process(brownA[1][i]) * bodyEnv + oceanFoamHpR.process(pinkA[1][i]) * foamEnv;
      sL += oL * pL * gOcean;
      sR += oR * pR * gOcean;
    }

    if (gFire > 0) {
      const flutter = 0.62 + Math.sin(2 * Math.PI * 1.35 * t) * 0.16 + Math.sin(2 * Math.PI * 2.9 * t) * 0.1;
      sL += fireLpL.process(fireHpL.process(brownA[0][i])) * flutter * gFire;
      sR += fireLpR.process(fireHpR.process(brownA[1][i])) * flutter * gFire;
    }

    mixL[i] = sL;
    mixR[i] = sR;
  }

  // Add discrete micro-transient layers
  addDroplets(mixL, mixR, sr, (opts.droplets / 100) * 0.92, opts.seed + 73);
  addStreamBubbles(mixL, mixR, sr, (opts.stream / 100) * 0.88, opts.seed + 137);
  addFireCrackles(mixL, mixR, sr, (opts.fireplace / 100) * 0.88, opts.seed + 179);
  addThunder(mixL, mixR, brownA, pinkA, sr, opts.thunder, opts.durationSec, opts.seed + 909);

  // Master tone low-pass + Mid/Side stereo width
  const toneFreq = 1500 * Math.pow(10, opts.tone / 100);
  const masterLpL = new BiquadFilter();
  const masterLpR = new BiquadFilter();
  masterLpL.setLowpass(toneFreq, 0.55, sr);
  masterLpR.setLowpass(toneFreq, 0.55, sr);
  const sideScale = (opts.stereoWidth / 100) * 1.15;
  const masterGain = (opts.masterVolume / 100) * 0.92;

  for (let i = 0; i < totalFrames; i++) {
    const fL = masterLpL.process(mixL[i]);
    const fR = masterLpR.process(mixR[i]);
    const mid = 0.5 * (fL + fR);
    const side = 0.5 * (fL - fR) * sideScale;
    mixL[i] = (mid + side) * masterGain;
    mixR[i] = (mid - side) * masterGain;
  }

  // Seamless loop equal-power crossfade or clean edge fade
  const outL = new Float32Array(targetFrames);
  const outR = new Float32Array(targetFrames);
  const overlapFrames = opts.seamlessLoop ? totalFrames - targetFrames : 0;

  if (overlapFrames > 0) {
    for (let i = 0; i < targetFrames; i++) {
      if (i < overlapFrames) {
        const p = i / overlapFrames;
        const fadeIn = Math.sin(p * Math.PI * 0.5);
        const fadeOut = Math.cos(p * Math.PI * 0.5);
        outL[i] = mixL[i] * fadeIn + mixL[targetFrames + i] * fadeOut;
        outR[i] = mixR[i] * fadeIn + mixR[targetFrames + i] * fadeOut;
      } else {
        outL[i] = mixL[i];
        outR[i] = mixR[i];
      }
    }
  } else {
    const edge = Math.min(Math.floor(sr * 0.025), Math.floor(targetFrames / 4));
    for (let i = 0; i < targetFrames; i++) {
      let env = 1;
      if (i < edge) env = i / edge;
      else if (i >= targetFrames - edge) env = (targetFrames - 1 - i) / edge;
      outL[i] = mixL[i] * env;
      outR[i] = mixR[i] * env;
    }
  }

  return { outL, outR, sampleRate: sr };
}

function encodeWav(outL, outR, sampleRate) {
  const frames = outL.length;
  let maxAbs = 0;
  for (let i = 0; i < frames; i++) {
    const aL = Math.abs(outL[i]);
    const aR = Math.abs(outR[i]);
    if (aL > maxAbs) maxAbs = aL;
    if (aR > maxAbs) maxAbs = aR;
  }

  const ceiling = 0.912;
  let gain = 1;
  if (maxAbs > ceiling) gain = ceiling / maxAbs;
  else if (maxAbs > 0.001 && maxAbs < 0.35) gain = Math.min(2.2, 0.55 / maxAbs);

  const dataSize = frames * 4;
  const buf = Buffer.alloc(44 + dataSize);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + dataSize, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < frames; i++) {
    const sL = Math.tanh(outL[i] * gain);
    const sR = Math.tanh(outR[i] * gain);
    const intL = sL < 0 ? Math.max(-32768, Math.round(sL * 32768)) : Math.min(32767, Math.round(sL * 32767));
    const intR = sR < 0 ? Math.max(-32768, Math.round(sR * 32768)) : Math.min(32767, Math.round(sR * 32767));
    buf.writeInt16LE(intL, offset);
    buf.writeInt16LE(intR, offset + 2);
    offset += 4;
  }

  const peakDb = maxAbs * gain > 0.00001 ? 20 * Math.log10(Math.min(0.999, maxAbs * gain)) : -96;
  return { buffer: buf, peakDb };
}

function main() {
  const opts = parseArgs(process.argv);
  const startMs = Date.now();
  const { outL, outR, sampleRate } = synthesizeAmbient(opts);
  const { buffer, peakDb } = encodeWav(outL, outR, sampleRate);

  const absOut = path.resolve(opts.outputPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });
  fs.writeFileSync(absOut, buffer);

  const elapsedMs = Date.now() - startMs;
  const mb = (buffer.byteLength / (1024 * 1024)).toFixed(2);
  console.log(
    `Generated ${absOut} (${opts.durationSec}s, ${sampleRate} Hz Stereo 16-bit, ${mb} MB, peak ${peakDb.toFixed(1)} dB, loop=${opts.seamlessLoop}) in ${elapsedMs}ms`
  );
}

main();
