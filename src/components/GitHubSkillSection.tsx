import React, { useMemo, useState } from 'react';
import { Check, Copy, Download, FolderArchive } from 'lucide-react';
import skillMdRaw from '../../ambient-sound-skill/SKILL.md?raw';
import readmeMdRaw from '../../ambient-sound-skill/README.md?raw';
import scriptMjsRaw from '../../ambient-sound-skill/scripts/generate-ambient.mjs?raw';
import { ExportSettings, RainMixParams, sanitizeWavFileName } from '../types/rain';
import { buildZipBlob } from '../utils/zipBuilder';

interface GitHubSkillSectionProps {
  params: RainMixParams;
  exportSettings: ExportSettings;
}

type SkillFileKey = 'skill' | 'readme' | 'script';

const SKILL_FILES: Record<SkillFileKey, { label: string; repoPath: string; content: string }> = {
  skill: {
    label: 'SKILL.md',
    repoPath: 'ambient-sound-skill/SKILL.md',
    content: skillMdRaw,
  },
  readme: {
    label: 'README.md',
    repoPath: 'ambient-sound-skill/README.md',
    content: readmeMdRaw,
  },
  script: {
    label: 'scripts/generate-ambient.mjs',
    repoPath: 'ambient-sound-skill/scripts/generate-ambient.mjs',
    content: scriptMjsRaw,
  },
};

export const GitHubSkillSection: React.FC<GitHubSkillSectionProps> = ({
  params,
  exportSettings,
}) => {
  const [selectedTab, setSelectedTab] = useState<SkillFileKey>('skill');
  const [copiedKey, setCopiedKey] = useState<'cli' | 'file' | null>(null);

  const cliCommand = useMemo(() => {
    const flags: string[] = ['node scripts/generate-ambient.mjs'];
    if (params.steadyRain > 0) flags.push(`--rain ${params.steadyRain}`);
    if (params.droplets > 0) flags.push(`--droplets ${params.droplets}`);
    if (params.thunder > 0) flags.push(`--thunder ${params.thunder}`);
    if (params.stream > 0) flags.push(`--stream ${params.stream}`);
    if (params.wind > 0) flags.push(`--wind ${params.wind}`);
    if (params.ocean > 0) flags.push(`--ocean ${params.ocean}`);
    if (params.fireplace > 0) flags.push(`--fireplace ${params.fireplace}`);
    flags.push(`--tone ${params.tone}`);
    flags.push(`--width ${params.stereoWidth}`);
    flags.push(`--volume ${params.masterVolume}`);
    flags.push(`--duration ${exportSettings.durationSec}`);
    if (exportSettings.sampleRate !== 44100) {
      flags.push(`--rate ${exportSettings.sampleRate}`);
    }
    flags.push(exportSettings.seamlessLoop ? '--loop' : '--no-loop');
    flags.push(`--output ${sanitizeWavFileName(exportSettings.fileName)}`);
    return flags.join(' ');
  }, [params, exportSettings]);

  const handleDownloadZip = () => {
    const blob = buildZipBlob([
      { path: 'ambient-sound-skill/SKILL.md', content: skillMdRaw },
      { path: 'ambient-sound-skill/README.md', content: readmeMdRaw },
      { path: 'ambient-sound-skill/scripts/generate-ambient.mjs', content: scriptMjsRaw },
    ]);
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'ambient-sound-skill.zip';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopy = async (text: string, key: 'cli' | 'file') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((curr) => (curr === key ? null : curr)), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS iframe fallback ignored
    }
  };

  const activeFile = SKILL_FILES[selectedTab];

  return (
    <section
      id="github-skill"
      className="scroll-mt-24 pt-10 border-t border-[#1F2A38] grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
    >
      <div className="lg:col-span-4 space-y-3">
        <h2 className="text-xl font-semibold tracking-tight text-[#F8FAFC]">
          Gói Agent Skill cho GitHub
        </h2>
        <p className="text-sm leading-relaxed text-[#9FB0C3]">
          Toàn bộ bộ tổng hợp âm thanh đã được đóng gói thành một Skill chuẩn gồm <span className="font-mono text-[#D2DEE9]">SKILL.md</span> và script Node.js độc lập (không cần cài thư viện ngoài) để bạn đẩy thẳng lên GitHub.
        </p>
        <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-mono text-[#8496AB]">
          <span>3 tệp chuẩn</span>
          <span aria-hidden="true">·</span>
          <span>Node.js 18+</span>
          <span aria-hidden="true">·</span>
          <span>0 dependencies</span>
        </div>

        <div className="pt-3">
          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-[#38BDF8] text-[#071018] hover:bg-[#7DD3FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8]"
          >
            <FolderArchive className="w-4 h-4" />
            Tải gói GitHub Skill (.zip)
          </button>
        </div>
      </div>

      <div className="lg:col-span-8 rounded-xl bg-[#111720] border border-[#1F2A38] p-6 space-y-5">
        {/* Live CLI Command synchronized with current mixer */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-4">
            <span className="text-[13px] font-medium text-[#D2DEE9]">
              Lệnh CLI tương ứng với bản phối hiện tại
            </span>
            <button
              type="button"
              onClick={() => void handleCopy(cliCommand, 'cli')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9FB0C3] hover:text-[#38BDF8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {copiedKey === 'cli' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
                  Đã sao chép
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Sao chép lệnh
                </>
              )}
            </button>
          </div>
          <pre className="p-3.5 rounded-lg bg-[#090D13] border border-[#1F2A38] text-xs font-mono text-[#BAE6FD] overflow-x-auto leading-relaxed">
            <code>{cliCommand}</code>
          </pre>
        </div>

        {/* File Inspector Tabs */}
        <div className="pt-2 border-t border-[#1F2A38] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center p-1 rounded-lg bg-[#090D13] border border-[#1F2A38] overflow-x-auto max-w-full">
              {(Object.keys(SKILL_FILES) as SkillFileKey[]).map((key) => {
                const active = selectedTab === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedTab(key)}
                    className={`px-3 py-1.5 rounded-md text-xs font-mono transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#1D2735] text-[#F8FAFC]'
                        : 'text-[#8496AB] hover:text-[#D2DEE9]'
                    }`}
                  >
                    {SKILL_FILES[key].label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => void handleCopy(activeFile.content, 'file')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#9FB0C3] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedKey === 'file' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#38BDF8]" />
                    Đã chép tệp
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Sao chép nội dung
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadZip}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#38BDF8] hover:text-[#7DD3FC] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Tải .zip
              </button>
            </div>
          </div>

          <pre className="max-h-72 p-4 rounded-lg bg-[#090D13] border border-[#1F2A38] text-xs font-mono text-[#C8D6E5] overflow-auto leading-relaxed">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </section>
  );
};
