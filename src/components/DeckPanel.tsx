import React from 'react';
import {
  Lock,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { SAMPLER_SLOTS } from '../audio/synthLibrary';
import {
  AudioFxType,
  DeckId,
  DeckState,
  PadMode,
  TrackItem,
  VideoFxType,
} from '../types/dj';
import { JogWheel } from './JogWheel';
import { OverviewWaveformBar } from './WaveformDisplay';

interface DeckPanelProps {
  deck: DeckState;
  track: TrackItem | null;
  currentTime: number;
  previewCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  onPlayPause: () => void;
  onCue: () => void;
  onSync: () => void;
  onSeek: (time: number) => void;
  onUpdateDeck: (patch: Partial<DeckState>) => void;
  onScratchStart: () => void;
  onScratchDelta: (deltaSec: number) => void;
  onScratchEnd: () => void;
  onHotCueTrigger: (index: number, clear?: boolean) => void;
  onLoopTrigger: (beats: number) => void;
  onLoopExit: () => void;
  onAudioFxTrigger: (fx: AudioFxType | null) => void;
  onSamplerTrigger: (sampleId: string) => void;
  onPitchBend: (deltaPercent: number) => void;
  onOpenFilePicker: (deckId: DeckId) => void;
}

const CUE_COLORS = [
  '#EF4444',
  '#F59E0B',
  '#10B981',
  '#06B6D4',
  '#3B82F6',
  '#8B5CF6',
  '#EC4899',
  '#F97316',
];

const LOOP_BEATS = [0.25, 0.5, 1, 2, 4, 8, 16];

const DECK_VIDEO_FX: { id: VideoFxType; label: string }[] = [
  { id: 'kaleidoscope', label: 'Kaleid' },
  { id: 'rgb_split', label: 'RGB' },
  { id: 'zoom_pulse', label: 'Pulse' },
  { id: 'strobe', label: 'Strobe' },
];

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) sec = 0;
  const mins = Math.floor(sec / 60);
  const secs = Math.floor(sec % 60);
  const tenths = Math.floor((sec % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export const DeckPanel: React.FC<DeckPanelProps> = ({
  deck,
  track,
  currentTime,
  previewCanvasRef,
  onPlayPause,
  onCue,
  onSync,
  onSeek,
  onUpdateDeck,
  onScratchStart,
  onScratchDelta,
  onScratchEnd,
  onHotCueTrigger,
  onLoopTrigger,
  onLoopExit,
  onAudioFxTrigger,
  onSamplerTrigger,
  onPitchBend,
  onOpenFilePicker,
}) => {
  const isA = deck.id === 'A';
  const accent = isA ? '#06B6D4' : '#F59E0B';
  const duration = deck.duration || track?.duration || 0;
  const remaining = Math.max(0, duration - currentTime);
  const effectiveBpm = deck.baseBpm * (1 + deck.pitchPercent / 100);

  const padModes: { id: PadMode; label: string }[] = [
    { id: 'cue', label: 'Hot Cue' },
    { id: 'loop', label: 'Auto Loop' },
    { id: 'fx', label: 'Beat FX' },
    { id: 'sampler', label: 'Sampler' },
  ];

  const cyclePitchRange = () => {
    const next: 8 | 16 | 50 =
      deck.pitchRange === 8 ? 16 : deck.pitchRange === 16 ? 50 : 8;
    const clampedPitch = Math.max(-next, Math.min(next, deck.pitchPercent));
    onUpdateDeck({ pitchRange: next, pitchPercent: clampedPitch });
  };

  return (
    <section
      aria-label={`Deck ${deck.id}`}
      className="bg-[#12151B] border border-[#262B35] rounded-lg p-3 flex flex-col gap-3 min-w-0"
    >
      {/* Top Track Readout Header */}
      <div className="flex items-start justify-between gap-2 bg-[#0C0E13] border border-[#222731] rounded-md p-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span
              className="text-xs font-mono font-bold shrink-0"
              style={{ color: accent }}
            >
              DECK {deck.id}
            </span>
            <span className="text-zinc-600">·</span>
            <span className="text-xs font-medium text-zinc-100 truncate">
              {track ? track.title : 'Empty Deck'}
            </span>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-zinc-400 mt-0.5 truncate">
            <span className="truncate">{track ? track.artist : 'Drop audio/video or load from Crate'}</span>
            {track && (
              <>
                <span className="text-zinc-600">·</span>
                <span className="font-mono text-zinc-300">{track.musicalKey}</span>
                <span className="text-zinc-600">·</span>
                <span className="uppercase text-[10px] font-mono text-zinc-400">
                  {track.mediaType}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-right">
            <div className="text-sm font-mono font-semibold text-zinc-100 leading-tight">
              {track ? effectiveBpm.toFixed(1) : '--.-'}{' '}
              <span className="text-[10px] text-zinc-500 font-normal">BPM</span>
            </div>
            <div className="text-[11px] font-mono text-zinc-400 leading-tight">
              {formatTime(currentTime)} <span className="text-zinc-600">/</span> -{formatTime(remaining)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onOpenFilePicker(deck.id)}
            title={`Load local audio or video file onto Deck ${deck.id}`}
            className="p-2 rounded bg-[#181C24] border border-[#2B313D] text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Deck Video Monitor + Quick Deck VFX */}
      <div className="grid grid-cols-[1fr_auto] gap-2 items-center bg-[#0B0D11] border border-[#222731] rounded-md p-2">
        <div className="relative aspect-video w-full max-h-[120px] bg-black rounded overflow-hidden border border-[#1E232D]">
          <canvas
            ref={previewCanvasRef}
            width={480}
            height={270}
            className="w-full h-full object-contain block"
          />
          {deck.isLoading && (
            <div className="absolute inset-0 bg-black/75 flex items-center justify-center text-xs font-mono text-zinc-200">
              Decoding Media…
            </div>
          )}
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[9px] font-medium text-zinc-500 uppercase tracking-wider text-center">
            Deck VFX
          </span>
          {DECK_VIDEO_FX.map((fx) => {
            const active = deck.videoFx[fx.id];
            return (
              <button
                key={fx.id}
                type="button"
                onClick={() =>
                  onUpdateDeck({
                    videoFx: { ...deck.videoFx, [fx.id]: !active },
                  })
                }
                className={`px-2 py-1 text-[10px] font-medium rounded border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-rose-500/20 border-rose-500 text-rose-200'
                    : 'bg-[#151820] border-[#262B35] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {fx.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Overview Waveform Bar */}
      <OverviewWaveformBar
        deck={deck}
        track={track}
        currentTime={currentTime}
        accentColor={accent}
        onSeek={onSeek}
      />

      {/* Main Platter, Transport & Tempo Bay */}
      <div
        className={`flex items-center justify-between gap-3 ${
          isA ? 'flex-row' : 'flex-row-reverse'
        }`}
      >
        {/* Transport + Sync Controls */}
        <div className="flex flex-col gap-2 min-w-[96px]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onSync}
              disabled={!track}
              className="flex-1 py-1.5 px-2 rounded border text-[10px] font-mono font-semibold bg-[#181C24] border-[#2C3340] text-zinc-200 hover:border-zinc-400 disabled:opacity-40 transition-colors"
              title="Match BPM to opposite deck"
            >
              SYNC
            </button>
            <button
              type="button"
              onClick={() => onUpdateDeck({ keyLock: !deck.keyLock })}
              className={`p-1.5 rounded border transition-colors ${
                deck.keyLock
                  ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300'
                  : 'bg-[#181C24] border-[#2C3340] text-zinc-400 hover:text-zinc-200'
              }`}
              title="Key Lock (Preserve pitch on tempo change for video/audio)"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onMouseDown={() => onPitchBend(-2.5)}
              onMouseUp={() => onPitchBend(0)}
              onMouseLeave={() => onPitchBend(0)}
              disabled={!track}
              className="flex-1 py-1 rounded bg-[#151820] border border-[#262B35] text-[10px] font-mono text-zinc-400 hover:text-white active:bg-zinc-700 disabled:opacity-40"
              title="Hold to nudge tempo slower"
            >
              - BEND
            </button>
            <button
              type="button"
              onMouseDown={() => onPitchBend(2.5)}
              onMouseUp={() => onPitchBend(0)}
              onMouseLeave={() => onPitchBend(0)}
              disabled={!track}
              className="flex-1 py-1 rounded bg-[#151820] border border-[#262B35] text-[10px] font-mono text-zinc-400 hover:text-white active:bg-zinc-700 disabled:opacity-40"
              title="Hold to nudge tempo faster"
            >
              + BEND
            </button>
          </div>

          {/* CUE Button */}
          <button
            type="button"
            onClick={onCue}
            disabled={!track}
            className="w-full py-2.5 rounded-md border-2 border-amber-500/60 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-mono text-xs font-bold tracking-wider disabled:opacity-40 transition-colors"
            title="Pause & jump to Cue point (or set Cue when paused)"
          >
            CUE
          </button>

          {/* PLAY / PAUSE Button */}
          <button
            type="button"
            onClick={onPlayPause}
            disabled={!track}
            className={`w-full py-3 rounded-md border-2 font-mono text-xs font-bold tracking-wider flex items-center justify-center gap-1.5 disabled:opacity-40 transition-colors ${
              deck.isPlaying
                ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
                : 'bg-[#181C24] border-[#343C4B] text-zinc-100 hover:border-emerald-500/60'
            }`}
          >
            {deck.isPlaying ? (
              <>
                <Pause className="w-4 h-4" /> PAUSE
              </>
            ) : (
              <>
                <Play className="w-4 h-4" /> PLAY
              </>
            )}
          </button>
        </div>

        {/* Center Vinyl Jog Wheel */}
        <JogWheel
          deckId={deck.id}
          track={track}
          isPlaying={deck.isPlaying}
          currentTime={currentTime}
          duration={duration}
          bpm={effectiveBpm}
          accentColor={accent}
          onScratchStart={onScratchStart}
          onScratchDelta={onScratchDelta}
          onScratchEnd={onScratchEnd}
        />

        {/* Vertical Tempo / Pitch Fader */}
        <div className="flex flex-col items-center gap-1.5 bg-[#0C0E13] border border-[#222731] rounded-md p-2 min-w-[64px]">
          <button
            type="button"
            onClick={cyclePitchRange}
            className="px-1.5 py-0.5 rounded bg-[#181C24] border border-[#2C3340] text-[9px] font-mono text-zinc-300 hover:text-white"
            title="Click to cycle Tempo Range (±8%, ±16%, ±50%)"
          >
            ±{deck.pitchRange}%
          </button>

          <div className="relative h-[126px] w-8 flex items-center justify-center">
            <div className="w-full h-px bg-zinc-600 absolute top-1/2 pointer-events-none" />
            <input
              type="range"
              min={-deck.pitchRange}
              max={deck.pitchRange}
              step={0.1}
              value={deck.pitchPercent}
              onChange={(e) =>
                onUpdateDeck({ pitchPercent: parseFloat(e.target.value) })
              }
              onDoubleClick={() => onUpdateDeck({ pitchPercent: 0 })}
              aria-label={`Deck ${deck.id} Tempo Pitch`}
              title="Drag to adjust tempo (Double-click to reset to 0%)"
              className="w-[116px] rotate-90 dj-fader dj-fader-horizontal z-10"
            />
          </div>

          <button
            type="button"
            onClick={() => onUpdateDeck({ pitchPercent: 0 })}
            className="text-[10px] font-mono text-zinc-300 hover:text-white flex items-center gap-0.5"
            title="Reset pitch to 0.0%"
          >
            {deck.pitchPercent > 0 ? '+' : ''}
            {deck.pitchPercent.toFixed(1)}%
          </button>
        </div>
      </div>

      {/* Performance Pads Section */}
      <div className="bg-[#0C0E13] border border-[#222731] rounded-md p-2.5 flex flex-col gap-2">
        {/* Pad Mode Selector */}
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 flex-wrap">
            {padModes.map((pm) => {
              const active = deck.padMode === pm.id;
              return (
                <button
                  key={pm.id}
                  type="button"
                  onClick={() => onUpdateDeck({ padMode: pm.id })}
                  className={`px-2.5 py-1 text-[10px] font-semibold rounded border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-zinc-100 text-zinc-950 border-white'
                      : 'bg-[#161922] border-[#262B35] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {pm.label}
                </button>
              );
            })}
          </div>

          {deck.loopActive && (
            <button
              type="button"
              onClick={onLoopExit}
              className="px-2 py-1 text-[10px] font-mono font-semibold rounded bg-emerald-500/20 border border-emerald-500 text-emerald-200 flex items-center gap-1"
            >
              <Repeat className="w-3 h-3" /> {deck.loopBeats}B EXIT
            </button>
          )}
        </div>

        {/* 8 Performance Pads Grid */}
        <div className="grid grid-cols-4 gap-1.5">
          {deck.padMode === 'cue' &&
            Array.from({ length: 8 }).map((_, idx) => {
              const cue = deck.hotCues[idx];
              const color = CUE_COLORS[idx];
              return (
                <div key={idx} className="relative group">
                  <button
                    type="button"
                    disabled={!track}
                    onClick={(e) => onHotCueTrigger(idx, e.shiftKey)}
                    className={`w-full h-11 rounded border text-left px-2 py-1 flex flex-col justify-between transition-all disabled:opacity-40 ${
                      cue
                        ? 'bg-[#171B24] text-zinc-100'
                        : 'bg-[#12151C] border-[#232833] text-zinc-500 hover:border-zinc-500'
                    }`}
                    style={
                      cue
                        ? {
                            borderColor: color,
                            boxShadow: `inset 0 2px 0 ${color}`,
                          }
                        : undefined
                    }
                    title={
                      cue
                        ? `Jump to Hot Cue ${idx + 1} (${formatTime(cue.time)}) — Shift+Click to clear`
                        : `Set Hot Cue ${idx + 1} at current playhead`
                    }
                  >
                    <span className="text-[10px] font-mono font-bold">
                      CUE {idx + 1}
                    </span>
                    <span className="text-[9px] font-mono text-zinc-400 truncate">
                      {cue ? formatTime(cue.time) : 'EMPTY'}
                    </span>
                  </button>
                  {cue && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onHotCueTrigger(idx, true);
                      }}
                      className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 p-0.5 rounded bg-black/70 text-zinc-400 hover:text-white transition-opacity"
                      title="Clear Hot Cue"
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              );
            })}

          {deck.padMode === 'loop' && (
            <>
              {LOOP_BEATS.map((beats) => {
                const isThisLoop = deck.loopActive && deck.loopBeats === beats;
                return (
                  <button
                    key={beats}
                    type="button"
                    disabled={!track}
                    onClick={() => onLoopTrigger(beats)}
                    className={`h-11 rounded border px-2 py-1 flex flex-col items-center justify-center transition-colors disabled:opacity-40 ${
                      isThisLoop
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-[#151820] border-[#262B35] text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    <span className="text-xs font-mono font-bold">
                      {beats < 1 ? `1/${1 / beats}` : beats}
                    </span>
                    <span className="text-[9px] text-zinc-400">
                      {beats === 1 ? 'BEAT' : 'BEATS'}
                    </span>
                  </button>
                );
              })}
              <button
                type="button"
                disabled={!track || !deck.loopActive}
                onClick={onLoopExit}
                className="h-11 rounded border border-[#262B35] bg-[#151820] text-zinc-300 hover:border-rose-400 hover:text-rose-200 disabled:opacity-40 flex flex-col items-center justify-center"
              >
                <RotateCcw className="w-3.5 h-3.5 mb-0.5" />
                <span className="text-[9px] font-mono">EXIT</span>
              </button>
            </>
          )}

          {deck.padMode === 'fx' && (
            <>
              {(
                [
                  { id: 'echo', label: 'Echo 3/4', desc: 'Beat-synced delay' },
                  { id: 'flanger', label: 'Flanger', desc: 'Swept comb phase' },
                  { id: 'wash', label: 'Wash Out', desc: 'High feedback tail' },
                ] as { id: AudioFxType; label: string; desc: string }[]
              ).map((fx) => {
                const active = deck.activeAudioFx === fx.id;
                return (
                  <button
                    key={fx.id}
                    type="button"
                    onClick={() => onAudioFxTrigger(active ? null : fx.id)}
                    className={`h-11 rounded border px-2 py-1 flex flex-col justify-between text-left transition-colors ${
                      active
                        ? 'bg-purple-500/25 border-purple-400 text-purple-100'
                        : 'bg-[#151820] border-[#262B35] text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    <span className="text-[10px] font-semibold">{fx.label}</span>
                    <span className="text-[9px] text-zinc-400 truncate">{fx.desc}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => onAudioFxTrigger(null)}
                className="h-11 rounded border border-[#262B35] bg-[#151820] text-zinc-400 hover:text-white flex flex-col items-center justify-center"
              >
                <span className="text-[10px] font-mono font-bold">BYPASS</span>
                <span className="text-[9px]">FX OFF</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateDeck({ filter: -0.65 })}
                className="h-11 rounded border border-[#262B35] bg-[#151820] text-zinc-300 hover:border-cyan-400 flex flex-col items-center justify-center"
              >
                <span className="text-[10px] font-semibold">LPF Dip</span>
                <span className="text-[9px] text-zinc-400">Warm cut</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateDeck({ filter: 0.55 })}
                className="h-11 rounded border border-[#262B35] bg-[#151820] text-zinc-300 hover:border-cyan-400 flex flex-col items-center justify-center"
              >
                <span className="text-[10px] font-semibold">HPF Sweep</span>
                <span className="text-[9px] text-zinc-400">Build up</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateDeck({
                    filter: 0,
                    eqHigh: 0,
                    eqMid: 0,
                    eqLow: 0,
                    killHigh: false,
                    killMid: false,
                    killLow: false,
                    fxSend: 0,
                    activeAudioFx: null,
                  })
                }
                className="col-span-2 h-11 rounded border border-[#262B35] bg-[#151820] text-zinc-300 hover:border-emerald-400 flex flex-col items-center justify-center"
              >
                <span className="text-[10px] font-semibold">Reset Strip EQ & Filter</span>
                <span className="text-[9px] text-zinc-400">Instant drop recover</span>
              </button>
            </>
          )}

          {deck.padMode === 'sampler' &&
            SAMPLER_SLOTS.map((slot) => (
              <button
                key={slot.id}
                type="button"
                onClick={() => onSamplerTrigger(slot.id)}
                className="h-11 rounded border border-[#2A303B] bg-[#151820] hover:bg-[#1D222D] active:scale-[0.97] px-2 py-1 flex flex-col justify-between text-left transition-all"
                style={{ boxShadow: `inset 0 2px 0 ${slot.color}` }}
              >
                <span className="text-[10px] font-semibold text-zinc-100 truncate">
                  {slot.label}
                </span>
                <span className="text-[9px] font-mono text-zinc-400">ONE-SHOT</span>
              </button>
            ))}
        </div>
      </div>
    </section>
  );
};
