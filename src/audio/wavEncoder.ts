export interface EncodedWavResult {
  blob: Blob;
  sizeBytes: number;
  peakDb: number;
  waveformPeaks: number[];
}

/**
 * Applies equal-power cosine crossfade from the tail overlap into the beginning
 * of the buffer so the resulting stereo PCM loops seamlessly without clicks.
 */
function buildLoopedChannels(
  rendered: AudioBuffer,
  targetFrames: number,
  seamlessLoop: boolean
): [Float32Array, Float32Array] {
  const rawL = rendered.getChannelData(0);
  const rawR = rendered.numberOfChannels > 1 ? rendered.getChannelData(1) : rawL;

  const outL = new Float32Array(targetFrames);
  const outR = new Float32Array(targetFrames);

  const overlapFrames = seamlessLoop ? Math.max(0, Math.min(rendered.length - targetFrames, targetFrames)) : 0;

  if (overlapFrames > 0) {
    for (let i = 0; i < targetFrames; i++) {
      if (i < overlapFrames) {
        const progress = i / overlapFrames; // 0 -> 1
        // Equal-power cosine crossfade prevents volume dip at the seam
        const fadeIn = Math.sin(progress * Math.PI * 0.5);
        const fadeOut = Math.cos(progress * Math.PI * 0.5);
        const tailIdx = targetFrames + i;
        outL[i] = rawL[i] * fadeIn + rawL[tailIdx] * fadeOut;
        outR[i] = rawR[i] * fadeIn + rawR[tailIdx] * fadeOut;
      } else {
        outL[i] = rawL[i];
        outR[i] = rawR[i];
      }
    }
  } else {
    // Smooth micro fade-in and fade-out (25ms) for non-looped clean edges
    const edgeSamples = Math.min(Math.floor(rendered.sampleRate * 0.025), Math.floor(targetFrames / 4));
    for (let i = 0; i < targetFrames; i++) {
      let env = 1;
      if (i < edgeSamples) {
        env = i / edgeSamples;
      } else if (i >= targetFrames - edgeSamples) {
        env = (targetFrames - 1 - i) / edgeSamples;
      }
      outL[i] = (rawL[i] ?? 0) * env;
      outR[i] = (rawR[i] ?? 0) * env;
    }
  }

  return [outL, outR];
}

/**
 * Encodes an AudioBuffer into a standard 16-bit PCM Stereo RIFF/WAVE Blob,
 * applying gentle peak protection and extracting waveform peak bars for preview.
 */
export function encodeAudioBufferToWav(
  audioBuffer: AudioBuffer,
  targetDurationSec: number,
  seamlessLoop: boolean,
  waveformBins = 96
): EncodedWavResult {
  const sampleRate = audioBuffer.sampleRate;
  const targetFrames = Math.min(
    audioBuffer.length,
    Math.max(1, Math.round(targetDurationSec * sampleRate))
  );

  const [left, right] = buildLoopedChannels(audioBuffer, targetFrames, seamlessLoop);

  // Measure peak for headroom protection (soft-normalize only if exceeding -0.8 dBFS or very quiet)
  let maxAbs = 0;
  for (let i = 0; i < targetFrames; i++) {
    const aL = Math.abs(left[i]);
    const aR = Math.abs(right[i]);
    if (aL > maxAbs) maxAbs = aL;
    if (aR > maxAbs) maxAbs = aR;
  }

  const ceiling = 0.912; // ~ -0.8 dBFS
  let gain = 1;
  if (maxAbs > ceiling) {
    gain = ceiling / maxAbs;
  } else if (maxAbs > 0.001 && maxAbs < 0.35) {
    gain = Math.min(2.2, 0.55 / maxAbs);
  }

  const finalPeak = Math.min(0.999, maxAbs * gain);
  const peakDb = finalPeak > 0.00001 ? 20 * Math.log10(finalPeak) : -96;

  // Compute waveform envelope bars for the UI scrubber
  const waveformPeaks: number[] = new Array(waveformBins).fill(0);
  const framesPerBin = Math.max(1, Math.floor(targetFrames / waveformBins));
  for (let b = 0; b < waveformBins; b++) {
    const start = b * framesPerBin;
    const end = Math.min(targetFrames, start + framesPerBin);
    let sumSq = 0;
    let binPeak = 0;
    const stride = Math.max(1, Math.floor((end - start) / 160));
    let count = 0;
    for (let i = start; i < end; i += stride) {
      const mono = 0.5 * (Math.abs(left[i]) + Math.abs(right[i])) * gain;
      sumSq += mono * mono;
      if (mono > binPeak) binPeak = mono;
      count++;
    }
    const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
    // Blend RMS + Peak so droplets and thunder rolls both read clearly on the waveform
    const visual = Math.min(1, rms * 1.45 + binPeak * 0.48);
    waveformPeaks[b] = Number(visual.toFixed(3));
  }

  // Write 44-byte RIFF/WAVE header + interleaved 16-bit PCM samples
  const numChannels = 2;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = targetFrames * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true); // Byte rate
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // Bits per sample
  writeString(36, 'data');
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < targetFrames; i++) {
    // Soft saturation via Math.tanh keeps transients musical without digital clipping
    const sL = Math.tanh(left[i] * gain);
    const sR = Math.tanh(right[i] * gain);
    const intL = sL < 0 ? Math.max(-32768, Math.round(sL * 32768)) : Math.min(32767, Math.round(sL * 32767));
    const intR = sR < 0 ? Math.max(-32768, Math.round(sR * 32768)) : Math.min(32767, Math.round(sR * 32767));
    view.setInt16(offset, intL, true);
    view.setInt16(offset + 2, intR, true);
    offset += 4;
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  return {
    blob,
    sizeBytes: buffer.byteLength,
    peakDb,
    waveformPeaks,
  };
}
