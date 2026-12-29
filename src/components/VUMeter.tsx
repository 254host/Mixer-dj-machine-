import React from 'react';

interface VUMeterProps {
  level: number; // 0..1
  segments?: number;
  height?: number;
  label?: string;
}

export const VUMeter: React.FC<VUMeterProps> = ({
  level,
  segments = 14,
  height = 128,
  label,
}) => {
  const clamped = Math.max(0, Math.min(1, level));
  const activeCount = Math.round(clamped * segments);

  return (
    <div className="flex flex-col items-center gap-1 select-none">
      <div
        className="w-2.5 bg-[#090B0E] border border-[#222731] rounded-sm p-[2px] flex flex-col-reverse justify-between"
        style={{ height }}
      >
        {Array.from({ length: segments }).map((_, idx) => {
          const isLit = idx < activeCount;
          const ratio = (idx + 1) / segments;
          let activeColor = 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.45)]';
          if (ratio > 0.85) {
            activeColor = 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.6)]';
          } else if (ratio > 0.65) {
            activeColor = 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.5)]';
          }

          return (
            <div
              key={idx}
              className={`w-full rounded-[1px] transition-colors duration-75 ${
                isLit ? activeColor : 'bg-[#191D24]'
              }`}
              style={{ height: `${Math.max(3, Math.floor((height - 16) / segments))}px` }}
            />
          );
        })}
      </div>
      {label && (
        <span className="text-[9px] font-mono text-zinc-500">{label}</span>
      )}
    </div>
  );
};
