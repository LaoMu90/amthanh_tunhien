export interface RainMixParams {
  steadyRain: number; // 0 - 100
  droplets: number; // 0 - 100
  thunder: number; // 0 - 100
  stream: number; // 0 - 100 (Nước suối chảy)
  wind: number; // 0 - 100 (Tiếng gió)
  ocean: number; // 0 - 100 (Sóng biển)
  fireplace: number; // 0 - 100 (Bếp lửa cháy)
  tone: number; // 0 - 100 (warm indoor -> bright outdoor)
  stereoWidth: number; // 0 - 100
  masterVolume: number; // 0 - 100
}

export interface RainPreset {
  id: string;
  name: string;
  slug: string;
  summary: string;
  params: RainMixParams;
}

export interface ExportSettings {
  durationSec: number;
  sampleRate: 44100 | 48000;
  seamlessLoop: boolean;
  fileName: string;
}

export interface RenderedAudioFile {
  id: string;
  fileName: string;
  presetName: string;
  durationSec: number;
  sampleRate: 44100 | 48000;
  seamlessLoop: boolean;
  sizeBytes: number;
  peakDb: number;
  createdAt: number;
  blobUrl: string;
  waveformPeaks: number[];
}

export const RAIN_PRESETS: RainPreset[] = [
  {
    id: 'night-window',
    name: 'Mưa đêm dịu êm',
    slug: 'mua-dem-diu-em',
    summary: 'Mưa đều ấm áp, tiếng hạt mưa rơi nhẹ nhàng, thích hợp thư giãn và tập trung.',
    params: {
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
  },
  {
    id: 'rain-fireplace',
    name: 'Mưa bên bếp lửa',
    slug: 'mua-ben-bep-lua',
    summary: 'Mưa rơi êm dịu ngoài trời hòa cùng tiếng củi nổ tí tách ấm áp bên bếp lửa.',
    params: {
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
  },
  {
    id: 'forest-stream',
    name: 'Suối rừng gió nhẹ',
    slug: 'suoi-rung-gio-nhe',
    summary: 'Tiếng nước suối chảy róc rách qua khe đá kết hợp làn gió mát thổi qua tán lá.',
    params: {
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
  },
  {
    id: 'sunset-ocean',
    name: 'Sóng biển hoàng hôn',
    slug: 'song-bien-hoang-hon',
    summary: 'Nhịp sóng biển vỗ bờ đều đặn, bọt nước rút êm dịu cùng gió biển thoảng qua.',
    params: {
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
  },
  {
    id: 'winter-hearth',
    name: 'Bếp lửa đêm đông',
    slug: 'bep-lua-dem-dong',
    summary: 'Tiếng lửa cháy rì rầm ấm cúng, củi khô nổ lách tách nhẹ nhàng trong đêm yên tĩnh.',
    params: {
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
  },
  {
    id: 'summer-downpour',
    name: 'Mưa rào mùa hạ',
    slug: 'mua-rao-mua-ha',
    summary: 'Cơn mưa rào dày hạt, giàu chi tiết dải cao kèm tiếng sấm rền phía chân trời.',
    params: {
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
  },
  {
    id: 'midnight-storm',
    name: 'Bão đêm sấm rền',
    slug: 'bao-dem-sam-ren',
    summary: 'Mưa lớn dữ dội kết hợp gió mạnh và từng đợt sấm rền vang vọng.',
    params: {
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
  },
];

export const DURATION_OPTIONS = [
  { seconds: 15, label: '15 giây' },
  { seconds: 30, label: '30 giây' },
  { seconds: 60, label: '1 phút' },
  { seconds: 120, label: '2 phút' },
  { seconds: 180, label: '3 phút' },
  { seconds: 300, label: '5 phút' },
] as const;

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function estimateWavBytes(durationSec: number, sampleRate: 44100 | 48000): number {
  const numChannels = 2;
  const bytesPerSample = 2; // 16-bit PCM
  return 44 + Math.round(durationSec * sampleRate) * numChannels * bytesPerSample;
}

export function sanitizeWavFileName(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = cleaned || 'tieng-mua';
  return base.endsWith('.wav') ? base : `${base}.wav`;
}
