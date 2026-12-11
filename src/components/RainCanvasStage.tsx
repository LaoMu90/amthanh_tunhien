import React, { useEffect, useRef, useState } from 'react';
import { RainMixParams } from '../types/rain';
import { toneToFrequency } from '../audio/rainEngine';

interface RainCanvasStageProps {
  params: RainMixParams;
  isPlaying: boolean;
  analyser: AnalyserNode | null;
  thunderFlashTrigger: number;
  viewMode: 'spectrum' | 'waveform';
}

interface DropStreak {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
  layer: number; // 0 distant, 1 mid, 2 foreground
}

interface WaterRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

export const RainCanvasStage: React.FC<RainCanvasStageProps> = ({
  params,
  isPlaying,
  analyser,
  thunderFlashTrigger,
  viewMode,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const paramsRef = useRef(params);
  const isPlayingRef = useRef(isPlaying);
  const analyserRef = useRef(analyser);
  const viewModeRef = useRef(viewMode);
  const flashAlphaRef = useRef(0);
  const [hoverInfo, setHoverInfo] = useState<{ freqLabel: string; xPct: number } | null>(null);

  useEffect(() => {
    paramsRef.current = params;
  }, [params]);

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    analyserRef.current = analyser;
  }, [analyser]);

  useEffect(() => {
    viewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    if (thunderFlashTrigger > 0) {
      flashAlphaRef.current = 0.42;
    }
  }, [thunderFlashTrigger]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let width = container.clientWidth;
    let height = container.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = container.clientWidth;
      height = container.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    // Initialize pool of rain streaks
    const maxDrops = 260;
    const drops: DropStreak[] = Array.from({ length: maxDrops }, (_, idx) => {
      const layer = idx % 3;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        len: layer === 2 ? 18 + Math.random() * 18 : layer === 1 ? 11 + Math.random() * 12 : 6 + Math.random() * 8,
        speed: layer === 2 ? 12 + Math.random() * 6 : layer === 1 ? 7.5 + Math.random() * 4 : 4.2 + Math.random() * 2.5,
        alpha: layer === 2 ? 0.34 : layer === 1 ? 0.2 : 0.11,
        layer,
      };
    });

    const ripples: WaterRipple[] = [];
    const embers = Array.from({ length: 48 }, () => ({
      x: Math.random() * width,
      y: height * (0.55 + Math.random() * 0.45),
      size: 1.1 + Math.random() * 2.1,
      speedY: 0.45 + Math.random() * 1.1,
      driftPhase: Math.random() * Math.PI * 2,
      alpha: 0.25 + Math.random() * 0.6,
    }));
    const freqData = new Uint8Array(128);
    const waveData = new Uint8Array(128);
    let rafId = 0;
    let timeSec = 0;

    const draw = () => {
      const p = paramsRef.current;
      const playing = isPlayingRef.current;
      const currentAnalyser = analyserRef.current;
      if (!prefersReducedMotion) {
        timeSec += playing ? 0.016 : 0.005;
      }

      // Deep nocturnal slate sky backdrop
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      skyGrad.addColorStop(0, '#090D13');
      skyGrad.addColorStop(0.62, '#0D131C');
      skyGrad.addColorStop(1, '#101824');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle atmospheric horizon glow influenced by tone brightness
      const horizonGlow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.88,
        10,
        width * 0.5,
        height * 0.88,
        width * 0.65
      );
      const glowStrength = 0.035 + (p.tone / 100) * 0.045;
      horizonGlow.addColorStop(0, `rgba(56, 189, 248, ${glowStrength})`);
      horizonGlow.addColorStop(1, 'rgba(10, 14, 20, 0)');
      ctx.fillStyle = horizonGlow;
      ctx.fillRect(0, 0, width, height);

      // Warm hearth ambient glow when fireplace is active
      if (p.fireplace > 0) {
        const fireNorm = p.fireplace / 100;
        const flicker = 0.88 + Math.sin(timeSec * 5.2) * 0.07 + Math.cos(timeSec * 9.1) * 0.05;
        const fireGlow = ctx.createRadialGradient(
          width * 0.5,
          height * 1.02,
          12,
          width * 0.5,
          height * 0.92,
          width * 0.58
        );
        fireGlow.addColorStop(0, `rgba(245, 158, 11, ${0.22 * fireNorm * flicker})`);
        fireGlow.addColorStop(0.45, `rgba(217, 119, 6, ${0.09 * fireNorm * flicker})`);
        fireGlow.addColorStop(1, 'rgba(10, 14, 20, 0)');
        ctx.fillStyle = fireGlow;
        ctx.fillRect(0, 0, width, height);
      }

      // Subtle coordinate grid lines (acoustic monitor calibration)
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.06)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const y = Math.round((height / 4) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }
      for (let i = 1; i < 6; i++) {
        const x = Math.round((width / 6) * i) + 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }

      // Ocean wave swell contours when ocean layer is active
      if (p.ocean > 0) {
        const oceanNorm = p.ocean / 100;
        for (let wIdx = 0; wIdx < 3; wIdx++) {
          const baseY = height * (0.68 + wIdx * 0.075);
          const amp = (8 + wIdx * 4) * oceanNorm;
          const phase = timeSec * (0.65 + wIdx * 0.18) + wIdx * 1.9;
          ctx.beginPath();
          for (let x = 0; x <= width; x += 16) {
            const y =
              baseY +
              Math.sin((x / width) * Math.PI * 3.2 + phase) * amp +
              Math.cos((x / width) * Math.PI * 1.5 - phase * 0.7) * (amp * 0.45);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = `rgba(56, 189, 248, ${(0.18 - wIdx * 0.03) * oceanNorm})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
      }

      // Flowing stream current filaments when stream layer is active
      if (p.stream > 0) {
        const streamNorm = p.stream / 100;
        for (let sIdx = 0; sIdx < 5; sIdx++) {
          const yBase = height * (0.74 + sIdx * 0.042);
          const speed = (58 + sIdx * 18) * (playing ? 1 : 0.25);
          const offset = (timeSec * speed + sIdx * 140) % (width + 180);
          const segLen = 70 + sIdx * 22;
          const startX = offset - 120;
          const grad = ctx.createLinearGradient(startX, yBase, startX + segLen, yBase);
          grad.addColorStop(0, 'rgba(125, 211, 252, 0)');
          grad.addColorStop(0.5, `rgba(125, 211, 252, ${0.26 * streamNorm})`);
          grad.addColorStop(1, 'rgba(125, 211, 252, 0)');
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(startX, yBase);
          ctx.quadraticCurveTo(
            startX + segLen * 0.5,
            yBase + Math.sin(timeSec * 2.5 + sIdx) * 4,
            startX + segLen,
            yBase
          );
          ctx.stroke();
        }
      }

      // Thunder atmospheric flash overlay
      if (flashAlphaRef.current > 0.004) {
        ctx.fillStyle = `rgba(226, 238, 255, ${flashAlphaRef.current})`;
        ctx.fillRect(0, 0, width, height);
        flashAlphaRef.current *= 0.91;
      }

      // Rain particles (only rendered proportionally when rain layers > 0)
      const rainRaw = p.steadyRain * 0.72 + p.droplets * 0.48;
      const rainDensity = Math.min(1, rainRaw / 100);
      const activeDropCount = rainRaw > 0 ? Math.floor(14 + rainDensity * (maxDrops - 14)) : 0;
      const windAngle = (p.wind / 100) * 0.34; // radians slant
      const speedMult = (playing ? 1 : 0.22) * (0.7 + rainDensity * 0.75);

      ctx.lineCap = 'round';
      for (let i = 0; i < activeDropCount; i++) {
        const d = drops[i];
        const dx = Math.sin(windAngle) * d.len;
        const dy = Math.cos(windAngle) * d.len;

        ctx.strokeStyle =
          d.layer === 2
            ? `rgba(186, 230, 253, ${d.alpha * (playing ? 1 : 0.6)})`
            : `rgba(148, 184, 214, ${d.alpha * (playing ? 1 : 0.6)})`;
        ctx.lineWidth = d.layer === 2 ? 1.25 : 0.85;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + dx, d.y + dy);
        ctx.stroke();

        if (!prefersReducedMotion) {
          d.x += Math.sin(windAngle) * d.speed * speedMult;
          d.y += Math.cos(windAngle) * d.speed * speedMult;

          if (d.y > height + 20) {
            d.y = -20 - Math.random() * 40;
            d.x = Math.random() * (width + 120) - 60;

            // Spawn subtle puddle ripple at bottom zone proportional to droplets
            if (d.layer >= 1 && ripples.length < 28 && Math.random() < (p.droplets / 100) * 0.24) {
              ripples.push({
                x: Math.random() * width,
                y: height - 18 - Math.random() * 44,
                radius: 1,
                maxRadius: 12 + Math.random() * 18,
                alpha: 0.28,
              });
            }
          }
          if (d.x > width + 40) d.x = -20;
          if (d.x < -40) d.x = width + 20;
        }
      }

      // Rising warm fire ember sparks when fireplace is active
      if (p.fireplace > 0) {
        const fireNorm = p.fireplace / 100;
        const activeEmbers = Math.max(6, Math.floor(fireNorm * embers.length));
        const emberSpeed = playing ? 1 : 0.28;
        for (let i = 0; i < activeEmbers; i++) {
          const em = embers[i];
          const sway = Math.sin(timeSec * 2.2 + em.driftPhase) * 0.65 + (p.wind / 100) * 0.9;
          const heightFade = Math.max(0, Math.min(1, (em.y - height * 0.18) / (height * 0.72)));
          ctx.fillStyle = `rgba(251, 191, 36, ${em.alpha * fireNorm * heightFade})`;
          ctx.beginPath();
          ctx.arc(em.x, em.y, em.size, 0, Math.PI * 2);
          ctx.fill();

          if (!prefersReducedMotion) {
            em.y -= em.speedY * emberSpeed;
            em.x += sway * emberSpeed;
            if (em.y < height * 0.16 || em.x < -10 || em.x > width + 10) {
              em.y = height + Math.random() * 14;
              em.x = width * (0.15 + Math.random() * 0.7);
            }
          }
        }
      }

      // Draw water surface ripples near bottom
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        ctx.strokeStyle = `rgba(56, 189, 248, ${r.alpha})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(r.x, r.y, r.radius, r.radius * 0.28, 0, 0, Math.PI * 2);
        ctx.stroke();

        r.radius += playing ? 0.45 : 0.16;
        r.alpha *= 0.955;
        if (r.radius >= r.maxRadius || r.alpha < 0.015) {
          ripples.splice(i, 1);
        }
      }

      // Acoustic Visualizer Overlay (Spectrum or Time-Domain Waveform)
      const baselineY = height - 30;
      const chartHeight = height * 0.44;

      if (viewModeRef.current === 'spectrum') {
        if (currentAnalyser && playing) {
          currentAnalyser.getByteFrequencyData(freqData);
        } else {
          // Gentle quiet idle noise floor when paused so the spectrum guide remains informative
          for (let i = 0; i < freqData.length; i++) {
            freqData[i] = Math.max(0, freqData[i] * 0.88);
          }
        }

        const usableBins = 84;
        ctx.beginPath();
        ctx.moveTo(0, baselineY);
        for (let i = 0; i < usableBins; i++) {
          const x = (i / (usableBins - 1)) * width;
          const norm = freqData[i] / 255;
          const y = baselineY - norm * chartHeight;
          if (i === 0) {
            ctx.lineTo(x, y);
          } else {
            const prevX = ((i - 1) / (usableBins - 1)) * width;
            const prevY = baselineY - (freqData[i - 1] / 255) * chartHeight;
            const midX = (prevX + x) * 0.5;
            const midY = (prevY + y) * 0.5;
            ctx.quadraticCurveTo(prevX, prevY, midX, midY);
          }
        }
        ctx.lineTo(width, baselineY);
        ctx.closePath();

        const fillGrad = ctx.createLinearGradient(0, baselineY - chartHeight, 0, baselineY);
        fillGrad.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
        fillGrad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
        ctx.fillStyle = fillGrad;
        ctx.fill();

        // Crisp spectrum contour line
        ctx.beginPath();
        for (let i = 0; i < usableBins; i++) {
          const x = (i / (usableBins - 1)) * width;
          const y = baselineY - (freqData[i] / 255) * chartHeight;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = playing ? 'rgba(56, 189, 248, 0.9)' : 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Lowpass Tone cutoff vertical marker
        const cutoffHz = toneToFrequency(p.tone);
        const cutoffNorm = Math.min(0.98, Math.max(0.08, Math.log10(cutoffHz / 120) / Math.log10(16000 / 120)));
        const cutoffX = Math.round(cutoffNorm * width) + 0.5;
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cutoffX, 24);
        ctx.lineTo(cutoffX, baselineY);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        // Real-time oscilloscope waveform
        const midY = height * 0.55;
        if (currentAnalyser && playing) {
          currentAnalyser.getByteTimeDomainData(waveData);
        } else {
          waveData.fill(128);
        }

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, midY);
        ctx.lineTo(width, midY);
        ctx.stroke();

        ctx.beginPath();
        for (let i = 0; i < waveData.length; i++) {
          const x = (i / (waveData.length - 1)) * width;
          const v = (waveData[i] - 128) / 128;
          const y = midY + v * (height * 0.36);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = playing ? '#38BDF8' : 'rgba(100, 116, 139, 0.5)';
        ctx.lineWidth = 1.75;
        ctx.stroke();
      }

      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const hz = Math.round(120 * Math.pow(16000 / 120, xPct));
    const freqLabel = hz >= 1000 ? `${(hz / 1000).toFixed(1)} kHz` : `${hz} Hz`;
    setHoverInfo({ freqLabel, xPct: xPct * 100 });
  };

  const cutoffHz = Math.round(toneToFrequency(params.tone));
  const cutoffLabel = cutoffHz >= 1000 ? `${(cutoffHz / 1000).toFixed(1)} kHz` : `${cutoffHz} Hz`;

  return (
    <div
      ref={containerRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setHoverInfo(null)}
      className="relative w-full h-[300px] sm:h-[340px] lg:h-[380px] rounded-xl overflow-hidden border border-[#1F2A38] bg-[#090D13] cursor-crosshair select-none"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />

      {/* Top acoustic readout overlay — unboxed clean telemetry */}
      <div className="pointer-events-none absolute top-3.5 left-4 right-4 flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 text-[#9FB0C3]">
          <span className={isPlaying ? 'text-[#38BDF8] font-medium' : 'text-[#8496AB]'}>
            {isPlaying ? '● Đang phát trực tiếp' : '○ Đang tạm dừng'}
          </span>
          <span aria-hidden="true" className="text-[#3A4A5E]">·</span>
          <span className="font-mono tabular-nums text-[#C8D6E5]">
            Cắt dải cao {cutoffLabel}
          </span>
        </div>

        <div className="hidden sm:flex items-center gap-2 font-mono tabular-nums text-[#8496AB]">
          {hoverInfo ? (
            <span className="text-[#E6EDF5]">Tần số trỏ: {hoverInfo.freqLabel}</span>
          ) : (
            <span>Stereo {params.stereoWidth}%</span>
          )}
        </div>
      </div>

      {/* Bottom frequency axis ticks (spectrum mode) */}
      {viewMode === 'spectrum' && (
        <div className="pointer-events-none absolute bottom-2 left-4 right-4 flex items-center justify-between text-[11px] font-mono tabular-nums text-[#6B7E94]">
          <span>120 Hz</span>
          <span>400 Hz</span>
          <span>1.2 kHz</span>
          <span>4.0 kHz</span>
          <span>14 kHz</span>
        </div>
      )}
    </div>
  );
};
