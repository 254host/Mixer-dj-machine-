import React, { useRef, useState } from 'react';
import { DeckId, TrackItem } from '../types/dj';

interface JogWheelProps {
  deckId: DeckId;
  track: TrackItem | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  bpm: number;
  accentColor: string;
  onScratchDelta: (deltaSeconds: number) => void;
  onScratchEnd: () => void;
  onScratchStart: () => void;
}

export const JogWheel: React.FC<JogWheelProps> = ({
  deckId,
  track,
  isPlaying,
  currentTime,
  duration,
  bpm,
  accentColor,
  onScratchDelta,
  onScratchStart,
  onScratchEnd,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const lastAngleRef = useRef<number>(0);

  // 33.3 RPM = 1.8 seconds per revolution (200 deg/sec)
  const rotationDeg = (currentTime * 200) % 360;
  const progress = duration > 0 ? Math.min(1, currentTime / duration) : 0;

  const getPointerAngle = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return Math.atan2(clientY - cy, clientX - cx);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!track) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    lastAngleRef.current = getPointerAngle(e.clientX, e.clientY);
    onScratchStart();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    const nextAngle = getPointerAngle(e.clientX, e.clientY);
    let delta = nextAngle - lastAngleRef.current;
    if (delta > Math.PI) delta -= Math.PI * 2;
    if (delta < -Math.PI) delta += Math.PI * 2;
    lastAngleRef.current = nextAngle;
    // 1 full revolution (2*PI) = 1.8 seconds of vinyl audio
    const deltaSeconds = (delta / (Math.PI * 2)) * 1.8;
    onScratchDelta(deltaSeconds);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDragging(false);
    onScratchEnd();
  };

  // Ring progress arc
  const ringR = 86;
  const circumference = 2 * Math.PI * ringR;
  const dashOffset = circumference * (1 - progress);

  return (
    <div className="flex flex-col items-center gap-1.5 select-none">
      <div
        ref={wheelRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        title="Drag platter to scratch or nudge beat phase"
        className={`relative w-[184px] h-[184px] rounded-full flex items-center justify-center cursor-grab active:cursor-grabbing transition-shadow ${
          isDragging
            ? 'shadow-[0_0_24px_rgba(6,182,212,0.35)]'
            : 'shadow-[0_10px_26px_rgba(0,0,0,0.7)]'
        }`}
      >
        {/* Outer machined aluminum bezel with pitch-bend ring */}
        <div className="absolute inset-0 rounded-full bg-gradient-to-b from-[#2A303B] to-[#12151B] border border-[#3E4656]" />

        {/* Strobe ticks ring */}
        <svg
          viewBox="0 0 184 184"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <circle
            cx="92"
            cy="92"
            r={ringR}
            fill="none"
            stroke="#1A1E26"
            strokeWidth="4"
          />
          <circle
            cx="92"
            cy="92"
            r={ringR}
            fill="none"
            stroke={accentColor}
            strokeWidth="3"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
            transform="rotate(-90 92 92)"
            opacity={track ? 0.9 : 0.2}
          />
        </svg>

        {/* Spinning Vinyl Platter */}
        <div
          className="relative w-[154px] h-[154px] rounded-full bg-[#090B0E] border border-[#2C323E] flex items-center justify-center overflow-hidden"
          style={{
            transform: `rotate(${rotationDeg}deg)`,
          }}
        >
          {/* Vinyl grooves */}
          <div
            className="absolute inset-2 rounded-full border border-zinc-800/60"
            style={{
              backgroundImage:
                'repeating-radial-gradient(circle, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent 4px)',
            }}
          />

          {/* Playhead Position Needle */}
          <div
            className="absolute top-1.5 w-[3px] h-[22px] rounded-full z-10"
            style={{ backgroundColor: accentColor }}
          />

          {/* Center Display Hub */}
          <div className="relative w-[76px] h-[76px] rounded-full bg-[#14171D] border border-[#2F3643] flex flex-col items-center justify-center text-center p-2 shadow-inner">
            <span
              className="text-[11px] font-mono font-semibold"
              style={{ color: accentColor }}
            >
              DECK {deckId}
            </span>
            <span className="text-[10px] font-mono text-zinc-300 mt-0.5">
              {track ? `${bpm.toFixed(1)}` : '--.-'}
            </span>
            <span className="text-[9px] text-zinc-500 uppercase tracking-wider">
              {isDragging ? 'SCRATCH' : isPlaying ? 'PLAY' : 'CUE'}
            </span>
          </div>

          {/* Center spindle */}
          <div className="absolute w-2.5 h-2.5 rounded-full bg-zinc-300 border border-zinc-600 shadow" />
        </div>
      </div>
    </div>
  );
};
