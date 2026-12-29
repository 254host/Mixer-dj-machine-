import React from 'react';
import { Maximize2, Minimize2, Sparkles } from 'lucide-react';
import { MixerState, VideoFxType, VideoTransitionMode } from '../types/dj';

interface VideoStageProps {
  masterCanvasRef: React.RefObject<HTMLCanvasElement | null>;
  mixer: MixerState;
  isExpanded: boolean;
  onToggleExpand: () => void;
  onChangeTransition: (mode: VideoTransitionMode) => void;
  onToggleMasterFx: (fx: VideoFxType) => void;
  onVideoCrossfaderChange: (val: number) => void;
  onToggleLinkAV: () => void;
}

const TRANSITION_MODES: { id: VideoTransitionMode; label: string }[] = [
  { id: 'crossfade', label: 'Fade' },
  { id: 'luma', label: 'Luma' },
  { id: 'additive', label: 'Add' },
  { id: 'wipe_h', label: 'Wipe' },
  { id: 'wipe_circle', label: 'Iris' },
  { id: 'difference', label: 'Diff' },
];

const MASTER_VIDEO_FX: { id: VideoFxType; label: string }[] = [
  { id: 'kaleidoscope', label: 'Kaleid' },
  { id: 'rgb_split', label: 'RGB' },
  { id: 'zoom_pulse', label: 'Pulse' },
  { id: 'pixelate', label: 'Pixel' },
  { id: 'strobe', label: 'Strobe' },
  { id: 'invert', label: 'Invert' },
];

export const VideoStage: React.FC<VideoStageProps> = ({
  masterCanvasRef,
  mixer,
  isExpanded,
  onToggleExpand,
  onChangeTransition,
  onToggleMasterFx,
  onVideoCrossfaderChange,
  onToggleLinkAV,
}) => {
  return (
    <div className="bg-[#12151B] border border-[#262B35] rounded-lg p-3 flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-xs font-semibold tracking-wide text-zinc-200 uppercase whitespace-nowrap">
            Master Video Program
          </span>
          <span className="text-[11px] font-mono text-zinc-500 whitespace-nowrap">
            1280×720
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleLinkAV}
            className={`px-2 py-1 text-[10px] font-semibold rounded border transition-colors whitespace-nowrap ${
              mixer.linkAudioVideoCrossfader
                ? 'bg-cyan-500/15 border-cyan-500/50 text-cyan-300'
                : 'bg-[#181C24] border-[#2B313D] text-zinc-400 hover:text-zinc-200'
            }`}
            title="Link Video Crossfader to Audio Crossfader"
          >
            {mixer.linkAudioVideoCrossfader ? 'A/V Linked' : 'Video Split'}
          </button>
          <button
            type="button"
            onClick={onToggleExpand}
            className="p-1.5 rounded bg-[#181C24] border border-[#2B313D] text-zinc-300 hover:text-white hover:border-zinc-500 transition-colors"
            title={isExpanded ? 'Compact stage monitor' : 'Expand stage monitor'}
          >
            {isExpanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Master Program Canvas */}
      <div
        className={`relative w-full bg-black rounded border border-[#232832] overflow-hidden ${
          isExpanded ? 'aspect-video max-h-[440px]' : 'aspect-video'
        }`}
      >
        <canvas
          ref={masterCanvasRef}
          width={1280}
          height={720}
          className="w-full h-full object-contain block"
        />

        {/* Subtle corner deck balance readout */}
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none">
          <span className="px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-cyan-300">
            A {Math.round(((1 - mixer.videoCrossfader) / 2) * 100)}%
          </span>
          <span className="px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-mono text-amber-300">
            B {Math.round(((1 + mixer.videoCrossfader) / 2) * 100)}%
          </span>
        </div>
      </div>

      {/* Independent Video Fader when unlinked */}
      {!mixer.linkAudioVideoCrossfader && (
        <div className="flex items-center gap-2 px-1">
          <span className="text-[10px] font-mono text-cyan-400">V-A</span>
          <input
            type="range"
            min={-1}
            max={1}
            step={0.01}
            value={mixer.videoCrossfader}
            onChange={(e) => onVideoCrossfaderChange(parseFloat(e.target.value))}
            className="flex-1 dj-fader dj-fader-horizontal"
            aria-label="Video Crossfader"
          />
          <span className="text-[10px] font-mono text-amber-400">V-B</span>
        </div>
      )}

      {/* Video Blend Mode & Master Video FX */}
      <div className="grid grid-cols-1 gap-2">
        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-[10px] font-medium text-zinc-500 mr-1">Blend</span>
          {TRANSITION_MODES.map((m) => {
            const active = mixer.videoTransitionMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeTransition(m.id)}
                className={`px-2 py-1 text-[10px] font-medium rounded border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-zinc-100 text-zinc-950 border-white'
                    : 'bg-[#181C24] border-[#2A303B] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          <span className="text-[10px] font-medium text-zinc-500 mr-1 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-zinc-400" />
            VFX
          </span>
          {MASTER_VIDEO_FX.map((fx) => {
            const active = mixer.masterVideoFx[fx.id];
            return (
              <button
                key={fx.id}
                type="button"
                onClick={() => onToggleMasterFx(fx.id)}
                className={`px-2 py-1 text-[10px] font-medium rounded border transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-rose-500/20 border-rose-500 text-rose-200'
                    : 'bg-[#181C24] border-[#2A303B] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {fx.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
