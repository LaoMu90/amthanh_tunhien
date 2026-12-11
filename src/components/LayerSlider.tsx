import React from 'react';

interface LayerSliderProps {
  id: string;
  label: string;
  value: number;
  valueText: string;
  onChange: (value: number) => void;
  accent?: 'sky' | 'amber';
}

export const LayerSlider: React.FC<LayerSliderProps> = ({
  id,
  label,
  value,
  valueText,
  onChange,
  accent = 'sky',
}) => {
  const fillColor = accent === 'amber' ? '#F59E0B' : '#38BDF8';

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between gap-4">
        <label
          htmlFor={id}
          className="text-[13px] font-medium text-[#D2DEE9] cursor-pointer select-none"
        >
          {label}
        </label>
        <span className="text-xs font-mono tabular-nums text-[#9FB0C3]">
          {valueText}
        </span>
      </div>

      <div className="relative flex items-center h-5">
        <div className="pointer-events-none absolute left-0 right-0 h-1 rounded-full bg-[#1F2A38] overflow-hidden">
          <div
            className="h-full rounded-full transition-[width] duration-75"
            style={{ width: `${value}%`, backgroundColor: fillColor }}
          />
        </div>
        <input
          id={id}
          type="range"
          min={0}
          max={100}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="studio-slider relative z-10 w-full h-5"
        />
      </div>
    </div>
  );
};
