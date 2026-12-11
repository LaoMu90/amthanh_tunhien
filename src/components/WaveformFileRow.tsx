import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, Trash2 } from 'lucide-react';
import {
  formatDuration,
  formatFileSize,
  RenderedAudioFile,
} from '../types/rain';

interface WaveformFileRowProps {
  file: RenderedAudioFile;
  isActive: boolean;
  onRequestPlay: (id: string) => void;
  onStopped: (id: string) => void;
  onDelete: (id: string) => void;
}

export const WaveformFileRow: React.FC<WaveformFileRowProps> = ({
  file,
  isActive,
  onRequestPlay,
  onStopped,
  onDelete,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(file.durationSec);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;

    if (isActive) {
      void el.play().catch(() => {
        onStopped(file.id);
      });
    } else if (!el.paused) {
      el.pause();
    }
  }, [isActive, file.id, onStopped]);

  const handleTogglePlay = () => {
    if (isActive) {
      onStopped(file.id);
    } else {
      onRequestPlay(file.id);
    }
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = audioRef.current;
    if (!el || duration <= 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    el.currentTime = ratio * duration;
    setCurrentTime(el.currentTime);
    if (!isActive) {
      onRequestPlay(file.id);
    }
  };

  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  return (
    <div className="py-5 first:pt-2 last:pb-2 flex flex-col gap-3.5 border-b border-[#1F2A38] last:border-b-0">
      <audio
        ref={audioRef}
        src={file.blobUrl}
        loop={file.seamlessLoop}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setDuration(d);
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          if (!file.seamlessLoop) {
            setCurrentTime(0);
            onStopped(file.id);
          }
        }}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <button
            type="button"
            onClick={handleTogglePlay}
            aria-label={isActive ? `Tạm dừng ${file.fileName}` : `Nghe thử ${file.fileName}`}
            className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
              isActive
                ? 'bg-[#38BDF8] text-[#071018]'
                : 'bg-[#17202D] text-[#E6EDF5] hover:bg-[#1E2A3A]'
            }`}
          >
            {isActive ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <p className="text-sm font-semibold text-[#F1F5F9] truncate">
                {file.fileName}
              </p>
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#8496AB] font-mono tabular-nums">
              <span className="font-sans text-[#9FB0C3]">{file.presetName}</span>
              <span aria-hidden="true">·</span>
              <span>{formatDuration(file.durationSec)}</span>
              <span aria-hidden="true">·</span>
              <span>{(file.sampleRate / 1000).toFixed(1)} kHz 16-bit</span>
              <span aria-hidden="true">·</span>
              <span>{formatFileSize(file.sizeBytes)}</span>
              <span aria-hidden="true">·</span>
              <span>Đỉnh {file.peakDb.toFixed(1)} dB</span>
              {file.seamlessLoop && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-sans text-[#38BDF8]">Lặp liền mạch</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <a
            href={file.blobUrl}
            download={file.fileName}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <Download className="w-3.5 h-3.5" />
            Tải xuống WAV
          </a>
          <button
            type="button"
            onClick={() => onDelete(file.id)}
            aria-label={`Xóa ${file.fileName}`}
            className="w-9 h-9 rounded-lg inline-flex items-center justify-center text-[#8496AB] hover:text-[#F87171] hover:bg-[#17202D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Interactive PCM Waveform Scrubber */}
      <div className="flex items-center gap-3">
        <span className="text-[11px] font-mono tabular-nums text-[#8496AB] w-10 shrink-0">
          {formatDuration(currentTime)}
        </span>

        <div
          role="slider"
          tabIndex={0}
          aria-label={`Thanh tua ${file.fileName}`}
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
          onClick={handleScrub}
          onKeyDown={(e) => {
            const el = audioRef.current;
            if (!el) return;
            if (e.key === 'ArrowRight') {
              el.currentTime = Math.min(duration, el.currentTime + 3);
              setCurrentTime(el.currentTime);
            } else if (e.key === 'ArrowLeft') {
              el.currentTime = Math.max(0, el.currentTime - 3);
              setCurrentTime(el.currentTime);
            }
          }}
          className="relative flex-1 h-11 flex items-center gap-[2px] cursor-pointer group focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#38BDF8] rounded"
        >
          {file.waveformPeaks.map((amp, idx) => {
            const barRatio = idx / file.waveformPeaks.length;
            const played = barRatio <= progress;
            const heightPct = Math.max(12, Math.min(100, Math.round(amp * 100)));
            return (
              <span
                key={idx}
                style={{ height: `${heightPct}%` }}
                className={`flex-1 rounded-full transition-colors duration-100 ${
                  played
                    ? 'bg-[#38BDF8]'
                    : 'bg-[#253344] group-hover:bg-[#33465D]'
                }`}
              />
            );
          })}
        </div>

        <span className="text-[11px] font-mono tabular-nums text-[#8496AB] w-10 text-right shrink-0">
          {formatDuration(duration)}
        </span>
      </div>
    </div>
  );
};
