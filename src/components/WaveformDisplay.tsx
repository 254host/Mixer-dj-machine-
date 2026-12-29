import React, { useEffect, useRef } from 'react';
import { DeckId, DeckState, TrackItem } from '../types/dj';

interface WaveformDisplayProps {
  deckA: DeckState;
  deckB: DeckState;
  trackA: TrackItem | null;
  trackB: TrackItem | null;
  timeA: number;
  timeB: number;
  onSeek: (deckId: DeckId, time: number) => void;
}

function drawScrollingWaveform(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  yOffset: number,
  bandH: number,
  deck: DeckState,
  track: TrackItem | null,
  currentTime: number,
  baseAccent: string
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, yOffset, w, bandH);
  ctx.clip();

  // Subtle background strip
  ctx.fillStyle = deck.id === 'A' ? '#0C1016' : '#100E0A';
  ctx.fillRect(0, yOffset, w, bandH);

  const centerX = w * 0.5;
  const centerY = yOffset + bandH * 0.5;
  const visibleSeconds = 12; // +/- 6 seconds around playhead
  const pxPerSec = w / visibleSeconds;

  if (!track || track.duration <= 0) {
    ctx.fillStyle = '#3F4654';
    ctx.font = '500 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`DECK ${deck.id} — LOAD AUDIO OR VIDEO TRACK`, 16, centerY + 4);
    ctx.restore();
    return;
  }

  const duration = deck.duration || track.duration;
  const bpm = deck.baseBpm;
  const beatDur = 60 / Math.max(40, bpm);

  // Draw active loop region
  if (deck.loopActive && deck.loopEnd > deck.loopStart) {
    const lx1 = centerX + (deck.loopStart - currentTime) * pxPerSec;
    const lx2 = centerX + (deck.loopEnd - currentTime) * pxPerSec;
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.fillRect(lx1, yOffset, lx2 - lx1, bandH);
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.7)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(lx1, yOffset);
    ctx.lineTo(lx1, yOffset + bandH);
    ctx.moveTo(lx2, yOffset);
    ctx.lineTo(lx2, yOffset + bandH);
    ctx.stroke();
  }

  // Draw beat grid lines
  const startSec = Math.max(0, currentTime - visibleSeconds * 0.5);
  const endSec = Math.min(duration, currentTime + visibleSeconds * 0.5);
  const firstBeat = Math.floor(startSec / beatDur);
  const lastBeat = Math.ceil(endSec / beatDur);

  for (let b = firstBeat; b <= lastBeat; b++) {
    const bt = b * beatDur;
    const bx = centerX + (bt - currentTime) * pxPerSec;
    const isBar = b % 4 === 0;
    ctx.strokeStyle = isBar ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.06)';
    ctx.lineWidth = isBar ? 1.2 : 1;
    ctx.beginPath();
    ctx.moveTo(bx, yOffset);
    ctx.lineTo(bx, yOffset + bandH);
    ctx.stroke();
  }

  // Draw RGB frequency-colored waveform peaks
  const peaks = track.peaks;
  if (peaks.length > 0) {
    const binDur = duration / peaks.length;
    const stepPx = 3;
    for (let px = 0; px < w; px += stepPx) {
      const sampleTime = currentTime + (px - centerX) / pxPerSec;
      if (sampleTime < 0 || sampleTime > duration) continue;
      const idx = Math.min(peaks.length - 1, Math.floor(sampleTime / binDur));
      const bin = peaks[idx];
      const amp = Math.max(0.04, bin.peak) * (bandH * 0.42);

      // Blend Serato-style RGB frequency colors with deck accent
      const r = Math.min(255, Math.round(bin.low * 255 + bin.mid * 40));
      const g = Math.min(255, Math.round(bin.mid * 210 + bin.high * 120));
      const bl = Math.min(255, Math.round(bin.high * 255 + (deck.id === 'A' ? 140 : 40)));

      ctx.fillStyle =
        sampleTime < currentTime
          ? `rgba(${r}, ${g}, ${bl}, 0.48)`
          : `rgb(${r}, ${g}, ${bl})`;
      ctx.fillRect(px, centerY - amp, stepPx - 1, amp * 2);
    }
  }

  // Draw Hot Cue flags
  deck.hotCues.forEach((cue) => {
    if (!cue) return;
    const cx = centerX + (cue.time - currentTime) * pxPerSec;
    if (cx < -10 || cx > w + 10) return;
    ctx.strokeStyle = cue.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, yOffset);
    ctx.lineTo(cx, yOffset + bandH);
    ctx.stroke();

    ctx.fillStyle = cue.color;
    ctx.fillRect(cx, yOffset + 2, 16, 12);
    ctx.fillStyle = '#090B0E';
    ctx.font = '700 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${cue.index + 1}`, cx + 8, yOffset + 11);
  });

  // Track label overlay
  ctx.fillStyle = 'rgba(11, 13, 16, 0.78)';
  ctx.fillRect(8, yOffset + 6, 220, 20);
  ctx.fillStyle = baseAccent;
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'left';
  ctx.fillText(`DECK ${deck.id}`, 14, yOffset + 19);
  ctx.fillStyle = '#E4E4E7';
  ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
  const shortTitle = track.title.length > 22 ? `${track.title.slice(0, 21)}…` : track.title;
  ctx.fillText(shortTitle, 64, yOffset + 19);

  ctx.restore();
}

export const WaveformDisplay: React.FC<WaveformDisplayProps> = ({
  deckA,
  deckB,
  trackA,
  trackB,
  timeA,
  timeB,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rect = canvas.getBoundingClientRect();
    const targetW = Math.max(600, Math.floor(rect.width * dpr));
    const targetH = Math.max(128, Math.floor(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height;
    const halfH = Math.floor(h / 2);

    ctx.clearRect(0, 0, w, h);

    drawScrollingWaveform(ctx, w, h, 0, halfH - 1, deckA, trackA, timeA, '#06B6D4');
    drawScrollingWaveform(ctx, w, h, halfH + 1, halfH - 1, deckB, trackB, timeB, '#F59E0B');

    // Center divider
    ctx.fillStyle = '#262B35';
    ctx.fillRect(0, halfH - 1, w, 2);

    // Master Playhead Needle
    const centerX = w * 0.5;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(centerX - 1, 0, 2, h);

    ctx.restore();
  }, [deckA, deckB, trackA, trackB, timeA, timeB]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const clickY = e.clientY - rect.top;
    const isA = clickY < rect.height / 2;
    const deck = isA ? deckA : deckB;
    const track = isA ? trackA : trackB;
    const cur = isA ? timeA : timeB;
    if (!track) return;

    const visibleSeconds = 12;
    const deltaSec = ((clickX - rect.width * 0.5) / rect.width) * visibleSeconds;
    const targetTime = Math.max(0, Math.min(deck.duration || track.duration, cur + deltaSec));
    onSeek(deck.id, targetTime);
  };

  return (
    <div className="w-full bg-[#0A0C10] border border-[#232832] rounded-lg overflow-hidden">
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        title="Click anywhere on Deck A or Deck B waveform to scrub"
        className="w-full h-[128px] block cursor-pointer"
      />
    </div>
  );
};

interface OverviewBarProps {
  deck: DeckState;
  track: TrackItem | null;
  currentTime: number;
  accentColor: string;
  onSeek: (time: number) => void;
}

export const OverviewWaveformBar: React.FC<OverviewBarProps> = ({
  deck,
  track,
  currentTime,
  accentColor,
  onSeek,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090B0F';
    ctx.fillRect(0, 0, w, h);

    if (!track || track.peaks.length === 0) {
      ctx.strokeStyle = '#1E232D';
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
      return;
    }

    const duration = deck.duration || track.duration;
    const peaks = track.peaks;
    const barW = w / peaks.length;

    for (let i = 0; i < peaks.length; i++) {
      const p = peaks[i];
      const amp = Math.max(2, p.peak * (h * 0.84));
      const x = i * barW;
      const ratio = i / peaks.length;
      const played = duration > 0 && ratio < currentTime / duration;
      ctx.fillStyle = played ? 'rgba(255,255,255,0.28)' : accentColor;
      ctx.fillRect(x, h - amp, Math.max(1, barW - 0.3), amp);
    }

    // Loop highlight
    if (deck.loopActive && duration > 0) {
      const lx1 = (deck.loopStart / duration) * w;
      const lx2 = (deck.loopEnd / duration) * w;
      ctx.fillStyle = 'rgba(16, 185, 129, 0.25)';
      ctx.fillRect(lx1, 0, Math.max(2, lx2 - lx1), h);
    }

    // Hot cues
    deck.hotCues.forEach((cue) => {
      if (!cue || duration <= 0) return;
      const cx = (cue.time / duration) * w;
      ctx.fillStyle = cue.color;
      ctx.fillRect(cx - 1, 0, 2, h);
    });

    // Playhead
    if (duration > 0) {
      const px = (currentTime / duration) * w;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(px - 1, 0, 2, h);
    }
  }, [deck, track, currentTime, accentColor]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!track) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(norm * (deck.duration || track.duration));
  };

  return (
    <canvas
      ref={canvasRef}
      width={360}
      height={28}
      onClick={handleClick}
      title="Full-track overview — click to jump"
      className="w-full h-7 rounded border border-[#222731] cursor-pointer block"
    />
  );
};
