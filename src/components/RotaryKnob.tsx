import React, { useRef, useState } from 'react';

interface RotaryKnobProps {
  label: string;
  value: number;
  min?: number;
  max?: number;
  defaultValue?: number;
  bipolar?: boolean;
  size?: number;
  accentColor?: string;
  onChange: (val: number) => void;
  formatValue?: (val: number) => string;
}

export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min = -1,
  max = 1,
  defaultValue = 0,
  bipolar = true,
  size = 44,
  accentColor = '#06B6D4',
  onChange,
  formatValue,
}) => {
  const [dragging, setDragging] = useState(false);
  const startYRef = useRef(0);
  const startValRef = useRef(value);

  const norm = (value - min) / (max - min); // 0..1
  const minAngle = -135;
  const maxAngle = 135;
  const angle = minAngle + norm * (maxAngle - minAngle);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    startYRef.current = e.clientY;
    startValRef.current = value;
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    const dy = startYRef.current - e.clientY;
    const range = max - min;
    const sensitivity = e.shiftKey ? 280 : 130;
    let next = startValRef.current + (dy / sensitivity) * range;
    next = Math.max(min, Math.min(max, next));
    // Snap near center for bipolar controls
    if (bipolar && Math.abs(next - defaultValue) < range * 0.025) {
      next = defaultValue;
    }
    onChange(next);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragging) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDragging(false);
    }
  };

  const handleDoubleClick = () => {
    onChange(defaultValue);
  };

  // SVG arc math
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 4;
  const degToRad = (deg: number) => ((deg - 90) * Math.PI) / 180;

  const describeArc = (startDeg: number, endDeg: number) => {
    const start = {
      x: cx + r * Math.cos(degToRad(startDeg)),
      y: cy + r * Math.sin(degToRad(startDeg)),
    };
    const end = {
      x: cx + r * Math.cos(degToRad(endDeg)),
      y: cy + r * Math.sin(degToRad(endDeg)),
    };
    const largeArc = Math.abs(endDeg - startDeg) <= 180 ? '0' : '1';
    const sweep = endDeg >= startDeg ? '1' : '0';
    return `M ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} ${sweep} ${end.x} ${end.y}`;
  };

  const activeStart = bipolar ? 0 : minAngle;
  const activeEnd = angle;
  const displayValue = formatValue
    ? formatValue(value)
    : bipolar
    ? `${value > 0 ? '+' : ''}${Math.round(value * 100)}%`
    : `${Math.round(norm * 100)}%`;

  return (
    <div className="flex flex-col items-center select-none gap-1">
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={Number(value.toFixed(2))}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onDoubleClick={handleDoubleClick}
        onKeyDown={(e) => {
          const step = (max - min) / 20;
          if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
            e.preventDefault();
            onChange(Math.min(max, value + step));
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
            e.preventDefault();
            onChange(Math.max(min, value - step));
          }
        }}
        title={`${label}: ${displayValue} (Double-click to reset)`}
        className="relative cursor-ns-resize rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} className="overflow-visible">
          {/* Background track arc */}
          <path
            d={describeArc(minAngle, maxAngle)}
            fill="none"
            stroke="#222731"
            strokeWidth={3}
            strokeLinecap="round"
          />
          {/* Active arc */}
          {Math.abs(activeEnd - activeStart) > 1 && (
            <path
              d={describeArc(
                Math.min(activeStart, activeEnd),
                Math.max(activeStart, activeEnd)
              )}
              fill="none"
              stroke={accentColor}
              strokeWidth={3}
              strokeLinecap="round"
            />
          )}
        </svg>

        {/* Tactile Machined Cap */}
        <div
          className="absolute inset-[6px] rounded-full bg-gradient-to-b from-[#2B313C] to-[#14171D] border border-[#3B4251] shadow-[0_2px_6px_rgba(0,0,0,0.8),inset_0_1px_0_rgba(255,255,255,0.12)] flex items-center justify-center"
          style={{
            transform: `rotate(${angle}deg)`,
          }}
        >
          <div
            className="w-[2.5px] h-[38%] rounded-full -translate-y-[30%]"
            style={{ backgroundColor: dragging ? '#FFFFFF' : accentColor }}
          />
        </div>

        {dragging && (
          <div className="absolute -top-6 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded bg-zinc-950 border border-zinc-700 text-[10px] font-mono text-zinc-100 whitespace-nowrap z-30 pointer-events-none">
            {displayValue}
          </div>
        )}
      </div>
      <span className="text-[10px] font-medium tracking-wide text-zinc-400 whitespace-nowrap">
        {label}
      </span>
    </div>
  );
};
