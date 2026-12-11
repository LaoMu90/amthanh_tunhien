import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CloudLightning,
  Download,
  FileAudio,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  DURATION_OPTIONS,
  estimateWavBytes,
  ExportSettings,
  formatDuration,
  formatFileSize,
  RAIN_PRESETS,
  RainMixParams,
  RenderedAudioFile,
  sanitizeWavFileName,
} from './types/rain';
import { LiveRainEngine, renderRainToWav, toneToFrequency } from './audio/rainEngine';
import { RainCanvasStage } from './components/RainCanvasStage';
import { LayerSlider } from './components/LayerSlider';
import { WaveformFileRow } from './components/WaveformFileRow';
import { GitHubSkillSection } from './components/GitHubSkillSection';

const STORAGE_KEY = 'mua-studio-mix-v1';

function loadSavedParams(): RainMixParams {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return RAIN_PRESETS[0].params;
    const parsed = JSON.parse(raw) as Partial<RainMixParams>;
    return {
      ...RAIN_PRESETS[0].params,
      ...parsed,
      stream: typeof parsed.stream === 'number' ? parsed.stream : 0,
      ocean: typeof parsed.ocean === 'number' ? parsed.ocean : 0,
      fireplace: typeof parsed.fireplace === 'number' ? parsed.fireplace : 0,
    };
  } catch {
    return RAIN_PRESETS[0].params;
  }
}

function triggerFileDownload(blobUrl: string, fileName: string) {
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export default function App() {
  const [params, setParams] = useState<RainMixParams>(() => loadSavedParams());
  const [activePresetId, setActivePresetId] = useState<string>('night-window');
  const [isLivePlaying, setIsLivePlaying] = useState(false);
  const [liveSeconds, setLiveSeconds] = useState(0);
  const [viewMode, setViewMode] = useState<'spectrum' | 'waveform'>('spectrum');
  const [thunderFlashCount, setThunderFlashCount] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const previousVolumeRef = useRef(params.masterVolume || 82);

  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    durationSec: 60,
    sampleRate: 44100,
    seamlessLoop: true,
    fileName: 'mua-dem-diu-em-60s',
  });
  const [customFileNameEdited, setCustomFileNameEdited] = useState(false);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);
  const [renderedFiles, setRenderedFiles] = useState<RenderedAudioFile[]>([]);
  const [activeFileId, setActiveFileId] = useState<string | null>(null);
  const [isInitializingSample, setIsInitializingSample] = useState(true);

  const engineRef = useRef<LiveRainEngine | null>(null);
  const [analyser, setAnalyser] = useState<AnalyserNode | null>(null);
  const renderedFilesRef = useRef<RenderedAudioFile[]>([]);

  useEffect(() => {
    renderedFilesRef.current = renderedFiles;
  }, [renderedFiles]);

  // Initialize real-time engine
  useEffect(() => {
    const engine = new LiveRainEngine(params, () => {
      setThunderFlashCount((c) => c + 1);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
      // Release generated WAV blob URLs on unmount
      renderedFilesRef.current.forEach((f) => URL.revokeObjectURL(f.blobUrl));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync mixer params into engine and localStorage
  useEffect(() => {
    engineRef.current?.updateParams(params);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
    } catch {
      // Ignore storage quota errors
    }
  }, [params]);

  // Live playback timer
  useEffect(() => {
    if (!isLivePlaying) return;
    const id = window.setInterval(() => {
      setLiveSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isLivePlaying]);

  // Automatically render a fast 15-second starter rain WAV on load so the user
  // immediately has a real playable & downloadable rain audio file ready.
  useEffect(() => {
    let cancelled = false;

    const createStarterSample = async () => {
      try {
        const starterPreset = RAIN_PRESETS[0];
        const result = await renderRainToWav(starterPreset.params, 15, 44100, true);
        if (cancelled) return;
        const blobUrl = URL.createObjectURL(result.blob);
        const starterFile: RenderedAudioFile = {
          id: `starter-${Date.now()}`,
          fileName: 'mua-dem-diu-em-15s.wav',
          presetName: starterPreset.name,
          durationSec: 15,
          sampleRate: 44100,
          seamlessLoop: true,
          sizeBytes: result.sizeBytes,
          peakDb: result.peakDb,
          createdAt: Date.now(),
          blobUrl,
          waveformPeaks: result.waveformPeaks,
        };
        setRenderedFiles((prev) => [starterFile, ...prev]);
      } catch {
        // Non-blocking: user can still generate manually
      } finally {
        if (!cancelled) setIsInitializingSample(false);
      }
    };

    const timer = window.setTimeout(() => {
      void createStarterSample();
    }, 120);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  const activePreset = useMemo(
    () => RAIN_PRESETS.find((p) => p.id === activePresetId) ?? null,
    [activePresetId]
  );

  const handleToggleLivePlay = async () => {
    const engine = engineRef.current;
    if (!engine) return;

    if (isLivePlaying) {
      await engine.pause();
      setIsLivePlaying(false);
    } else {
      // Pause any rendered WAV file currently playing
      setActiveFileId(null);
      await engine.start();
      setAnalyser(engine.getAnalyser());
      setIsLivePlaying(true);
    }
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = RAIN_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setParams({ ...preset.params });
    setIsMuted(false);
    if (!customFileNameEdited) {
      setExportSettings((prev) => ({
        ...prev,
        fileName: `${preset.slug}-${prev.durationSec}s`,
      }));
    }
  };

  const updateParam = <K extends keyof RainMixParams>(key: K, value: number) => {
    setParams((prev) => ({ ...prev, [key]: value }));
    if (key === 'masterVolume' && value > 0) {
      setIsMuted(false);
      previousVolumeRef.current = value;
    }
    if (activePresetId !== 'custom') {
      setActivePresetId('custom');
    }
  };

  const handleToggleMute = () => {
    if (isMuted || params.masterVolume === 0) {
      const restore = previousVolumeRef.current > 5 ? previousVolumeRef.current : 80;
      setParams((prev) => ({ ...prev, masterVolume: restore }));
      setIsMuted(false);
    } else {
      previousVolumeRef.current = params.masterVolume;
      setParams((prev) => ({ ...prev, masterVolume: 0 }));
      setIsMuted(true);
    }
  };

  const handleResetMix = () => {
    handleSelectPreset('night-window');
    setLiveSeconds(0);
  };

  const handleZeroLayers = () => {
    setActivePresetId('custom');
    setParams((prev) => ({
      ...prev,
      steadyRain: 0,
      droplets: 0,
      thunder: 0,
      stream: 0,
      wind: 0,
      ocean: 0,
      fireplace: 0,
    }));
  };

  const handleTriggerThunder = async () => {
    const engine = engineRef.current;
    if (!engine) return;
    if (!isLivePlaying) {
      setActiveFileId(null);
      await engine.start();
      setAnalyser(engine.getAnalyser());
      setIsLivePlaying(true);
    }
    engine.triggerThunder(Math.max(0.55, params.thunder / 100));
  };

  const handleDurationChange = (seconds: number) => {
    setExportSettings((prev) => {
      const slug = activePreset ? activePreset.slug : 'tieng-mua-tuy-chinh';
      return {
        ...prev,
        durationSec: seconds,
        fileName: customFileNameEdited ? prev.fileName : `${slug}-${seconds}s`,
      };
    });
  };

  const handleExportWav = async (autoDownload: boolean) => {
    if (isExporting) return;
    setExportError(null);
    setIsExporting(true);
    setExportProgress(5);

    try {
      const exportParams: RainMixParams = {
        ...params,
        masterVolume: params.masterVolume === 0 ? Math.max(70, previousVolumeRef.current) : params.masterVolume,
      };

      const encoded = await renderRainToWav(
        exportParams,
        exportSettings.durationSec,
        exportSettings.sampleRate,
        exportSettings.seamlessLoop,
        (pct) => setExportProgress(pct)
      );

      const finalFileName = sanitizeWavFileName(exportSettings.fileName);
      const blobUrl = URL.createObjectURL(encoded.blob);

      const newFile: RenderedAudioFile = {
        id: `wav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        fileName: finalFileName,
        presetName: activePreset ? activePreset.name : 'Bản phối tùy chỉnh',
        durationSec: exportSettings.durationSec,
        sampleRate: exportSettings.sampleRate,
        seamlessLoop: exportSettings.seamlessLoop,
        sizeBytes: encoded.sizeBytes,
        peakDb: encoded.peakDb,
        createdAt: Date.now(),
        blobUrl,
        waveformPeaks: encoded.waveformPeaks,
      };

      setRenderedFiles((prev) => [newFile, ...prev]);

      if (autoDownload) {
        triggerFileDownload(blobUrl, finalFileName);
      }
    } catch {
      setExportError('Không thể xuất file âm thanh lúc này. Hãy thử thời lượng ngắn hơn hoặc thử lại.');
    } finally {
      window.setTimeout(() => {
        setIsExporting(false);
        setExportProgress(0);
      }, 220);
    }
  };

  const handleRequestFilePlay = useCallback(
    (fileId: string) => {
      if (isLivePlaying && engineRef.current) {
        void engineRef.current.pause();
        setIsLivePlaying(false);
      }
      setActiveFileId(fileId);
    },
    [isLivePlaying]
  );

  const handleFileStopped = useCallback((fileId: string) => {
    setActiveFileId((curr) => (curr === fileId ? null : curr));
  }, []);

  const handleDeleteFile = useCallback((fileId: string) => {
    setActiveFileId((curr) => (curr === fileId ? null : curr));
    setRenderedFiles((prev) => {
      const target = prev.find((item) => item.id === fileId);
      if (target) URL.revokeObjectURL(target.blobUrl);
      return prev.filter((item) => item.id !== fileId);
    });
  }, []);

  const estimatedBytes = estimateWavBytes(exportSettings.durationSec, exportSettings.sampleRate);
  const toneHz = Math.round(toneToFrequency(params.tone));
  const toneLabel = toneHz >= 1000 ? `${(toneHz / 1000).toFixed(1)} kHz` : `${toneHz} Hz`;

  return (
    <div className="min-h-screen bg-[#0A0E14] text-[#E6EDF5] flex flex-col">
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#0A0E14]/92 backdrop-blur-md border-b border-[#1F2A38]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#phong-thu"
            className="text-lg font-bold tracking-tight text-[#F8FAFC] whitespace-nowrap shrink-0"
          >
            Mưa Studio
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9FB0C3]">
            <a
              href="#phong-thu"
              className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              Phòng thu
            </a>
            <a
              href="#xuat-file"
              className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              Xuất file WAV
            </a>
            <a
              href="#thu-vien"
              className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              Thư viện file
            </a>
            <a
              href="#github-skill"
              className="hover:text-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
            >
              GitHub Skill
            </a>
          </nav>

          <button
            type="button"
            disabled={isExporting}
            onClick={() => void handleExportWav(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Download className="w-3.5 h-3.5" />
            )}
            Tạo &amp; Tải WAV
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-[1360px] w-full mx-auto px-5 sm:px-8 py-8 sm:py-10 space-y-12">
        {/* Compact Studio Title Lead-in */}
        <section id="phong-thu" className="scroll-mt-24 space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-2 max-w-2xl">
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F8FAFC] [text-wrap:balance]">
                Tạo file âm thanh mưa &amp; thiên nhiên
              </h1>
              <p className="text-[15px] leading-relaxed text-[#9FB0C3]">
                Phối trực tiếp tiếng mưa, nước suối chảy, gió thổi, sóng biển và bếp lửa cháy rồi xuất ra file WAV stereo không nén, hỗ trợ lặp liền mạch.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs text-[#8496AB] font-mono tabular-nums whitespace-nowrap shrink-0">
              <span>Stereo PCM 16-bit</span>
              <span aria-hidden="true">·</span>
              <span>44.1 / 48 kHz</span>
              <span aria-hidden="true">·</span>
              <span>Xử lý trực tiếp trên trình duyệt</span>
            </div>
          </div>

          {/* Asymmetric Split Studio Console */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left / Center Stage: Visualizer + Live Transport + Presets */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-5">
              <RainCanvasStage
                params={params}
                isPlaying={isLivePlaying}
                analyser={analyser}
                thunderFlashTrigger={thunderFlashCount}
                viewMode={viewMode}
              />

              {/* Live Transport Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-[#1F2A38]">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleToggleLivePlay()}
                    className={`inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                      isLivePlaying
                        ? 'bg-[#172230] text-[#38BDF8] border border-[#38BDF8]/40 hover:bg-[#1D2B3D]'
                        : 'bg-[#F1F5F9] text-[#090E14] hover:bg-white'
                    }`}
                  >
                    {isLivePlaying ? (
                      <>
                        <Pause className="w-4 h-4 fill-current" />
                        Tạm dừng nghe thử
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        Nghe thử trực tiếp
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleTriggerThunder()}
                    className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-[#111720] text-[#D2DEE9] border border-[#1F2A38] hover:border-[#33465D] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                  >
                    <CloudLightning className="w-3.5 h-3.5 text-[#F59E0B]" />
                    Kích tiếng sấm
                  </button>

                  <span className="hidden sm:inline-block text-xs font-mono tabular-nums text-[#8496AB] pl-1">
                    {formatDuration(liveSeconds)}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <div className="inline-flex items-center p-1 rounded-lg bg-[#111720] border border-[#1F2A38]">
                    <button
                      type="button"
                      onClick={() => setViewMode('spectrum')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        viewMode === 'spectrum'
                          ? 'bg-[#1D2735] text-[#F8FAFC]'
                          : 'text-[#8496AB] hover:text-[#D2DEE9]'
                      }`}
                    >
                      Phổ tần
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('waveform')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        viewMode === 'waveform'
                          ? 'bg-[#1D2735] text-[#F8FAFC]'
                          : 'text-[#8496AB] hover:text-[#D2DEE9]'
                      }`}
                    >
                      Dạng sóng
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={handleToggleMute}
                    aria-label={isMuted ? 'Bật lại âm thanh' : 'Tắt tiếng'}
                    className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#111720] border border-[#1F2A38] text-[#9FB0C3] hover:text-white hover:border-[#33465D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                  >
                    {isMuted || params.masterVolume === 0 ? (
                      <VolumeX className="w-4 h-4 text-[#F87171]" />
                    ) : (
                      <Volume2 className="w-4 h-4" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={handleResetMix}
                    aria-label="Đặt lại thông số mặc định"
                    className="w-9 h-9 rounded-lg inline-flex items-center justify-center bg-[#111720] border border-[#1F2A38] text-[#9FB0C3] hover:text-white hover:border-[#33465D] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Preset Selector */}
              <div className="space-y-3">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="text-sm font-semibold text-[#F1F5F9]">
                    Mẫu không gian âm thanh
                  </h2>
                  <span className="text-xs text-[#8496AB]">
                    {activePreset ? activePreset.name : 'Bản phối tùy chỉnh'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {RAIN_PRESETS.map((preset) => {
                    const selected = activePresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                          selected
                            ? 'bg-[#38BDF8]/15 text-[#38BDF8] border border-[#38BDF8]/45'
                            : 'bg-[#111720] text-[#B8C7D9] border border-[#1F2A38] hover:border-[#33465D] hover:text-white'
                        }`}
                      >
                        {preset.name}
                      </button>
                    );
                  })}
                </div>

                <p className="text-xs leading-relaxed text-[#8496AB]">
                  {activePreset
                    ? activePreset.summary
                    : 'Bạn đang tinh chỉnh thủ công các lớp mưa, gió và âm sắc theo ý muốn.'}
                </p>
              </div>
            </div>

            {/* Right Precision Mixer Panel (Single-level elevation surface) */}
            <aside className="lg:col-span-5 xl:col-span-4 rounded-xl bg-[#111720] border border-[#1F2A38] p-6 space-y-6">
              <div className="space-y-4">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="text-sm font-semibold text-[#F1F5F9]">
                    Mưa &amp; Sấm
                  </h2>
                  <button
                    type="button"
                    onClick={handleZeroLayers}
                    className="text-xs text-[#8496AB] hover:text-[#38BDF8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Tắt hết các lớp
                  </button>
                </div>

                <div className="space-y-4">
                  <LayerSlider
                    id="slider-steady"
                    label="Mưa nền đều"
                    value={params.steadyRain}
                    valueText={params.steadyRain === 0 ? 'Tắt' : `${params.steadyRain}%`}
                    onChange={(v) => updateParam('steadyRain', v)}
                  />
                  <LayerSlider
                    id="slider-droplets"
                    label="Hạt mưa rơi gần"
                    value={params.droplets}
                    valueText={params.droplets === 0 ? 'Tắt' : `${params.droplets}%`}
                    onChange={(v) => updateParam('droplets', v)}
                  />
                  <LayerSlider
                    id="slider-thunder"
                    label="Sấm rền xa"
                    value={params.thunder}
                    valueText={params.thunder === 0 ? 'Tắt' : `${params.thunder}%`}
                    onChange={(v) => updateParam('thunder', v)}
                    accent="amber"
                  />
                </div>
              </div>

              <div className="pt-5 border-t border-[#1F2A38] space-y-4">
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className="text-sm font-semibold text-[#F1F5F9]">
                    Thiên nhiên &amp; Lửa trại
                  </h2>
                  <span className="text-xs font-mono tabular-nums text-[#8496AB]">
                    4 kênh
                  </span>
                </div>

                <div className="space-y-4">
                  <LayerSlider
                    id="slider-stream"
                    label="Nước suối chảy"
                    value={params.stream}
                    valueText={params.stream === 0 ? 'Tắt' : `${params.stream}%`}
                    onChange={(v) => updateParam('stream', v)}
                  />
                  <LayerSlider
                    id="slider-wind"
                    label="Tiếng gió thổi"
                    value={params.wind}
                    valueText={params.wind === 0 ? 'Tắt' : `${params.wind}%`}
                    onChange={(v) => updateParam('wind', v)}
                  />
                  <LayerSlider
                    id="slider-ocean"
                    label="Sóng biển vỗ bờ"
                    value={params.ocean}
                    valueText={params.ocean === 0 ? 'Tắt' : `${params.ocean}%`}
                    onChange={(v) => updateParam('ocean', v)}
                  />
                  <LayerSlider
                    id="slider-fireplace"
                    label="Bếp lửa cháy"
                    value={params.fireplace}
                    valueText={params.fireplace === 0 ? 'Tắt' : `${params.fireplace}%`}
                    onChange={(v) => updateParam('fireplace', v)}
                    accent="amber"
                  />
                </div>
              </div>

              <div className="pt-5 border-t border-[#1F2A38] space-y-4">
                <h2 className="text-sm font-semibold text-[#F1F5F9]">
                  Âm sắc &amp; Không gian
                </h2>

                <LayerSlider
                  id="slider-tone"
                  label="Độ ấm / Sáng âm sắc"
                  value={params.tone}
                  valueText={toneLabel}
                  onChange={(v) => updateParam('tone', v)}
                />
                <LayerSlider
                  id="slider-width"
                  label="Độ rộng Stereo"
                  value={params.stereoWidth}
                  valueText={`${params.stereoWidth}%`}
                  onChange={(v) => updateParam('stereoWidth', v)}
                />
                <LayerSlider
                  id="slider-master"
                  label="Âm lượng tổng"
                  value={params.masterVolume}
                  valueText={`${params.masterVolume}%`}
                  onChange={(v) => updateParam('masterVolume', v)}
                />
              </div>
            </aside>
          </div>
        </section>

        {/* Export Configuration Section */}
        <section
          id="xuat-file"
          className="scroll-mt-24 pt-10 border-t border-[#1F2A38] grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          <div className="lg:col-span-4 space-y-2.5">
            <h2 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
              Xuất file âm thanh WAV
            </h2>
            <p className="text-sm leading-relaxed text-[#9FB0C3]">
              Kết xuất bản phối hiện tại thành file WAV Stereo 16-bit PCM chuẩn phòng thu. Bật chế độ lặp liền mạch để dùng làm nhạc nền video, giấc ngủ hoặc ứng dụng mà không có tiếng ngắt nối.
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono tabular-nums text-[#8496AB]">
              <span>Định dạng: WAV PCM 16-bit</span>
              <span aria-hidden="true">·</span>
              <span>2 kênh Stereo</span>
              <span aria-hidden="true">·</span>
              <span>Ước tính {formatFileSize(estimatedBytes)}</span>
            </div>
          </div>

          <div className="lg:col-span-8 rounded-xl bg-[#111720] border border-[#1F2A38] p-6 space-y-6">
            {/* Duration Picker */}
            <div className="space-y-2.5">
              <span className="block text-[13px] font-medium text-[#D2DEE9]">
                Thời lượng file
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {DURATION_OPTIONS.map((opt) => {
                  const selected = exportSettings.durationSec === opt.seconds;
                  return (
                    <button
                      key={opt.seconds}
                      type="button"
                      onClick={() => handleDurationChange(opt.seconds)}
                      className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] ${
                        selected
                          ? 'bg-[#38BDF8] text-[#071018] font-semibold'
                          : 'bg-[#0C1118] text-[#B8C7D9] border border-[#1F2A38] hover:border-[#33465D] hover:text-white'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* File Name & Sample Rate Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
              <div className="sm:col-span-7 space-y-2">
                <label
                  htmlFor="wav-filename"
                  className="block text-[13px] font-medium text-[#D2DEE9]"
                >
                  Tên file đầu ra
                </label>
                <div className="flex items-center rounded-lg bg-[#0C1118] border border-[#1F2A38] focus-within:border-[#38BDF8]">
                  <input
                    id="wav-filename"
                    type="text"
                    value={exportSettings.fileName}
                    onChange={(e) => {
                      setCustomFileNameEdited(true);
                      setExportSettings((prev) => ({ ...prev, fileName: e.target.value }));
                    }}
                    placeholder="tieng-mua-thu-gian"
                    className="flex-1 min-w-0 bg-transparent px-3.5 py-2.5 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:outline-none"
                  />
                  <span className="px-3 text-xs font-mono text-[#6B7E94] border-l border-[#1F2A38] select-none">
                    .wav
                  </span>
                </div>
              </div>

              <div className="sm:col-span-5 space-y-2">
                <span className="block text-[13px] font-medium text-[#D2DEE9]">
                  Tần số lấy mẫu
                </span>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-[#0C1118] border border-[#1F2A38]">
                  <button
                    type="button"
                    onClick={() => setExportSettings((prev) => ({ ...prev, sampleRate: 44100 }))}
                    className={`py-1.5 px-2.5 rounded-md text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      exportSettings.sampleRate === 44100
                        ? 'bg-[#1D2735] text-[#F8FAFC] font-medium'
                        : 'text-[#8496AB] hover:text-[#D2DEE9]'
                    }`}
                  >
                    44.1 kHz
                  </button>
                  <button
                    type="button"
                    onClick={() => setExportSettings((prev) => ({ ...prev, sampleRate: 48000 }))}
                    className={`py-1.5 px-2.5 rounded-md text-xs font-mono tabular-nums transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      exportSettings.sampleRate === 48000
                        ? 'bg-[#1D2735] text-[#F8FAFC] font-medium'
                        : 'text-[#8496AB] hover:text-[#D2DEE9]'
                    }`}
                  >
                    48.0 kHz
                  </button>
                </div>
              </div>
            </div>

            {/* Seamless Loop Option */}
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={exportSettings.seamlessLoop}
                onChange={(e) =>
                  setExportSettings((prev) => ({ ...prev, seamlessLoop: e.target.checked }))
                }
                className="mt-0.5 w-4 h-4 rounded border-[#33465D] bg-[#0C1118] accent-[#38BDF8] cursor-pointer"
              />
              <span className="text-sm text-[#D2DEE9] leading-snug">
                Lặp liền mạch không ngắt quãng
                <span className="block text-xs text-[#8496AB] mt-0.5">
                  Tự động hòa mượt đoạn cuối vào đầu file bằng đường cong đồng năng lượng để phát lặp vô hạn không tiếng tách.
                </span>
              </span>
            </label>

            {exportError && (
              <p role="alert" className="text-xs text-[#F87171]">
                {exportError}
              </p>
            )}

            {/* Render Progress Bar */}
            {isExporting && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#9FB0C3]">
                  <span>Đang tổng hợp &amp; mã hóa PCM Stereo...</span>
                  <span>{exportProgress}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-[#1F2A38] overflow-hidden">
                  <div
                    className="h-full bg-[#38BDF8] transition-[width] duration-150"
                    style={{ width: `${exportProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Export Action Row */}
            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExportWav(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                >
                  {isExporting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  Tạo &amp; Tải xuống WAV
                </button>

                <button
                  type="button"
                  disabled={isExporting}
                  onClick={() => void handleExportWav(false)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium bg-[#17202D] text-[#E6EDF5] hover:bg-[#1E2A3A] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
                >
                  <FileAudio className="w-4 h-4 text-[#9FB0C3]" />
                  Tạo vào thư viện
                </button>
              </div>

              <span className="text-xs font-mono tabular-nums text-[#8496AB]">
                {sanitizeWavFileName(exportSettings.fileName)} · {formatFileSize(estimatedBytes)}
              </span>
            </div>
          </div>
        </section>

        {/* Exported WAV Files Library */}
        <section
          id="thu-vien"
          className="scroll-mt-24 pt-10 border-t border-[#1F2A38] space-y-5"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-4">
            <div>
              <h2 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
                Thư viện file đã tạo
              </h2>
              <p className="text-sm text-[#9FB0C3] mt-1">
                Nhấn trực tiếp lên biểu đồ sóng để tua kiểm tra chất lượng âm thanh trước khi tải về máy.
              </p>
            </div>
            <span className="text-xs font-mono tabular-nums text-[#8496AB]">
              {renderedFiles.length} file sẵn sàng
            </span>
          </div>

          <div className="rounded-xl bg-[#111720] border border-[#1F2A38] px-5 sm:px-6 py-2">
            {isInitializingSample && renderedFiles.length === 0 ? (
              <div className="py-10 flex items-center justify-center gap-3 text-sm text-[#9FB0C3]">
                <Loader2 className="w-4 h-4 animate-spin text-[#38BDF8]" />
                Đang tạo sẵn file mẫu tiếng mưa đêm 15 giây...
              </div>
            ) : renderedFiles.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-[#9FB0C3]">
                  Chưa có file âm thanh nào trong phiên làm việc này.
                </p>
                <button
                  type="button"
                  onClick={() => void handleExportWav(false)}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC] transition-colors cursor-pointer"
                >
                  <FileAudio className="w-3.5 h-3.5" />
                  Tạo file tiếng mưa đầu tiên
                </button>
              </div>
            ) : (
              renderedFiles.map((file) => (
                <WaveformFileRow
                  key={file.id}
                  file={file}
                  isActive={activeFileId === file.id}
                  onRequestPlay={handleRequestFilePlay}
                  onStopped={handleFileStopped}
                  onDelete={handleDeleteFile}
                />
              ))
            )}
          </div>
        </section>

        <GitHubSkillSection params={params} exportSettings={exportSettings} />
      </main>

      <footer className="mt-12 border-t border-[#1F2A38]">
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#6B7E94]">
          <span>Mưa Studio — Tổng hợp âm thanh tiếng mưa không nén WAV</span>
          <span>Hoạt động hoàn toàn ngoại tuyến bằng Web Audio API</span>
        </div>
      </footer>
    </div>
  );
}
