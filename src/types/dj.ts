export type DeckId = 'A' | 'B';

export type MediaType = 'av' | 'audio' | 'video';

export type VisualizerPreset =
  | 'neon_grid'
  | 'solaris_rings'
  | 'cyber_pulse'
  | 'liquid_aurora'
  | 'monolith_strobe'
  | 'analog_scope';

export type PadMode = 'cue' | 'loop' | 'fx' | 'sampler';

export type CrossfaderCurve = 'smooth' | 'linear' | 'cut';

export type VideoTransitionMode =
  | 'crossfade'
  | 'luma'
  | 'additive'
  | 'wipe_h'
  | 'wipe_circle'
  | 'difference';

export type VideoFxType =
  | 'kaleidoscope'
  | 'rgb_split'
  | 'zoom_pulse'
  | 'pixelate'
  | 'strobe'
  | 'invert';

export type AudioFxType = 'echo' | 'flanger' | 'crush' | 'wash';

export interface WaveformBin {
  peak: number;
  low: number;
  mid: number;
  high: number;
}

export interface CuePoint {
  index: number;
  time: number;
  color: string;
  label: string;
}

export interface TrackItem {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  musicalKey: string;
  duration: number;
  mediaType: MediaType;
  sourceKind: 'builtin' | 'file';
  visualizerPreset: VisualizerPreset;
  accentColor: string;
  objectUrl?: string;
  audioBuffer?: AudioBuffer;
  peaks: WaveformBin[];
  synthProfileId?: string;
}

export interface DeckState {
  id: DeckId;
  trackId: string | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  baseBpm: number;
  pitchPercent: number;
  pitchRange: 8 | 16 | 50;
  keyLock: boolean;
  cuePoint: number;
  hotCues: (CuePoint | null)[];
  loopActive: boolean;
  loopStart: number;
  loopEnd: number;
  loopBeats: number;
  padMode: PadMode;
  activeAudioFx: AudioFxType | null;
  trim: number; // 0..2 (1 = unity)
  eqHigh: number; // -1..1
  eqMid: number; // -1..1
  eqLow: number; // -1..1
  killHigh: boolean;
  killMid: boolean;
  killLow: boolean;
  filter: number; // -1 (LPF) .. 0 (OFF) .. +1 (HPF)
  fxSend: number; // 0..1
  volume: number; // 0..1
  pflCue: boolean;
  videoFx: Record<VideoFxType, boolean>;
  slipMode: boolean;
}

export interface MixerState {
  crossfader: number; // -1 (Deck A) .. 0 (Center) .. +1 (Deck B)
  videoCrossfader: number; // -1 .. +1
  linkAudioVideoCrossfader: boolean;
  crossfaderCurve: CrossfaderCurve;
  videoTransitionMode: VideoTransitionMode;
  masterVolume: number; // 0..1
  cueMix: number; // 0 (Cue) .. 1 (Master)
  masterVideoFx: Record<VideoFxType, boolean>;
}

export interface MeterTelemetry {
  deckALevel: number;
  deckBLevel: number;
  masterLeft: number;
  masterRight: number;
  deckABands: [number, number, number]; // low, mid, high 0..1
  deckBBands: [number, number, number];
  masterBands: [number, number, number];
}
