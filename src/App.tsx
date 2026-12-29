import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Circle, Square, X } from 'lucide-react';
import { djEngine } from './audio/djEngine';
import { INITIAL_CRATE_ITEMS } from './audio/synthLibrary';
import { DeckPanel } from './components/DeckPanel';
import { MediaCrate } from './components/MediaCrate';
import { MixerSection } from './components/MixerSection';
import { VideoStage } from './components/VideoStage';
import { WaveformDisplay } from './components/WaveformDisplay';
import {
  AudioFxType,
  DeckId,
  DeckState,
  MeterTelemetry,
  MixerState,
  TrackItem,
  VideoFxType,
  VideoTransitionMode,
  VisualizerPreset,
} from './types/dj';
import { renderDeckToCanvas, renderMasterVideoMix } from './video/videoRenderer';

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

function createEmptyVideoFx(): Record<VideoFxType, boolean> {
  return {
    kaleidoscope: false,
    rgb_split: false,
    zoom_pulse: false,
    pixelate: false,
    strobe: false,
    invert: false,
  };
}

function createInitialDeck(id: DeckId): DeckState {
  return {
    id,
    trackId: null,
    isPlaying: false,
    isLoading: false,
    currentTime: 0,
    duration: 0,
    baseBpm: 128,
    pitchPercent: 0,
    pitchRange: 8,
    keyLock: true,
    cuePoint: 0,
    hotCues: Array.from({ length: 8 }, () => null),
    loopActive: false,
    loopStart: 0,
    loopEnd: 0,
    loopBeats: 4,
    padMode: 'cue',
    activeAudioFx: null,
    trim: 1,
    eqHigh: 0,
    eqMid: 0,
    eqLow: 0,
    killHigh: false,
    killMid: false,
    killLow: false,
    filter: 0,
    fxSend: 0,
    volume: 0.85,
    pflCue: false,
    videoFx: createEmptyVideoFx(),
    slipMode: false,
  };
}

export default function App() {
  const [tracks, setTracks] = useState<TrackItem[]>(INITIAL_CRATE_ITEMS);
  const [deckA, setDeckA] = useState<DeckState>(() => createInitialDeck('A'));
  const [deckB, setDeckB] = useState<DeckState>(() => createInitialDeck('B'));
  const [mixer, setMixer] = useState<MixerState>({
    crossfader: 0,
    videoCrossfader: 0,
    linkAudioVideoCrossfader: true,
    crossfaderCurve: 'smooth',
    videoTransitionMode: 'crossfade',
    masterVolume: 0.88,
    cueMix: 0.5,
    masterVideoFx: createEmptyVideoFx(),
  });

  const [timeA, setTimeA] = useState(0);
  const [timeB, setTimeB] = useState(0);
  const [telemetry, setTelemetry] = useState<MeterTelemetry>({
    deckALevel: 0,
    deckBLevel: 0,
    masterLeft: 0,
    masterRight: 0,
    deckABands: [0, 0, 0],
    deckBBands: [0, 0, 0],
    masterBands: [0, 0, 0],
  });

  const [activeView, setActiveView] = useState<'console' | 'stage' | 'crate'>('console');
  const [stageExpanded, setStageExpanded] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);

  const deckACanvasRef = useRef<HTMLCanvasElement | null>(null);
  const deckBCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const masterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const filePickerRef = useRef<HTMLInputElement | null>(null);
  const pendingPickerDeckRef = useRef<DeckId | undefined>(undefined);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const pitchBeforeBendRef = useRef<Record<DeckId, number | null>>({ A: null, B: null });
  const wasPlayingBeforeScratchRef = useRef<Record<DeckId, boolean>>({ A: false, B: false });

  // Latest state refs for 60fps animation loop
  const deckARef = useRef(deckA);
  const deckBRef = useRef(deckB);
  const mixerRef = useRef(mixer);
  const tracksRef = useRef(tracks);
  deckARef.current = deckA;
  deckBRef.current = deckB;
  mixerRef.current = mixer;
  tracksRef.current = tracks;

  const getTrack = useCallback(
    (id: string | null) => tracks.find((t) => t.id === id) ?? null,
    [tracks]
  );

  const trackA = getTrack(deckA.trackId);
  const trackB = getTrack(deckB.trackId);

  const updateDeck = useCallback((deckId: DeckId, patch: Partial<DeckState>) => {
    const setter = deckId === 'A' ? setDeckA : setDeckB;
    setter((prev) => {
      const next = { ...prev, ...patch };
      djEngine.syncDeckStateToDSP(next);
      return next;
    });
  }, []);

  const updateMixer = useCallback((patch: Partial<MixerState>) => {
    setMixer((prev) => {
      const next = { ...prev, ...patch };
      if (patch.crossfader !== undefined && next.linkAudioVideoCrossfader) {
        next.videoCrossfader = patch.crossfader;
      }
      if (patch.linkAudioVideoCrossfader === true) {
        next.videoCrossfader = next.crossfader;
      }
      djEngine.setCrossfader(next.crossfader, next.crossfaderCurve);
      if (patch.masterVolume !== undefined) {
        djEngine.setMasterVolume(next.masterVolume);
      }
      return next;
    });
  }, []);

  const loadTrack = useCallback(async (deckId: DeckId, trackId: string) => {
    const targetTrack = tracksRef.current.find((t) => t.id === trackId);
    if (!targetTrack) return;

    const setter = deckId === 'A' ? setDeckA : setDeckB;
    setter((prev) => ({
      ...prev,
      trackId,
      isPlaying: false,
      isLoading: true,
      currentTime: 0,
      duration: targetTrack.duration,
      baseBpm: targetTrack.bpm,
      cuePoint: 0,
      hotCues: Array.from({ length: 8 }, () => null),
      loopActive: false,
      loopStart: 0,
      loopEnd: 0,
    }));

    try {
      const actualDuration = await djEngine.loadTrackToDeck(
        deckId,
        targetTrack,
        (peaks, dur) => {
          setTracks((prev) =>
            prev.map((t) => (t.id === trackId ? { ...t, peaks, duration: dur } : t))
          );
        }
      );

      setter((prev) => {
        const next: DeckState = {
          ...prev,
          isLoading: false,
          duration: actualDuration || targetTrack.duration,
        };
        djEngine.syncDeckStateToDSP(next);
        return next;
      });
      if (deckId === 'A') setTimeA(0);
      else setTimeB(0);
    } catch {
      setter((prev) => ({ ...prev, isLoading: false }));
    }
  }, []);

  // Load initial two AV tracks on first mount
  const initializedRef = useRef(false);
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void loadTrack('A', 'builtin-1');
    void loadTrack('B', 'builtin-2');
  }, [loadTrack]);

  // 60fps engine loop: playback clock, loop boundaries, VU telemetry, dual + master video rendering
  useEffect(() => {
    let rafId = 0;
    const loop = (nowMs: number) => {
      const nowSec = nowMs / 1000;
      djEngine.tickLoopChecks();

      const curA = djEngine.getCurrentTime('A');
      const curB = djEngine.getCurrentTime('B');
      setTimeA(curA);
      setTimeB(curB);

      const tel = djEngine.getTelemetry();
      setTelemetry(tel);

      const dA = deckARef.current;
      const dB = deckBRef.current;
      const tA = tracksRef.current.find((t) => t.id === dA.trackId) ?? null;
      const tB = tracksRef.current.find((t) => t.id === dB.trackId) ?? null;

      if (deckACanvasRef.current) {
        renderDeckToCanvas(
          deckACanvasRef.current,
          {
            deck: dA,
            track: tA,
            videoEl: djEngine.getVideoElement('A'),
            bands: tel.deckABands,
            currentTime: curA,
          },
          nowSec
        );
      }
      if (deckBCanvasRef.current) {
        renderDeckToCanvas(
          deckBCanvasRef.current,
          {
            deck: dB,
            track: tB,
            videoEl: djEngine.getVideoElement('B'),
            bands: tel.deckBBands,
            currentTime: curB,
          },
          nowSec
        );
      }
      if (
        masterCanvasRef.current &&
        deckACanvasRef.current &&
        deckBCanvasRef.current
      ) {
        renderMasterVideoMix(
          masterCanvasRef.current,
          deckACanvasRef.current,
          deckBCanvasRef.current,
          mixerRef.current,
          tel.masterBands,
          nowSec
        );
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Recording timer
  useEffect(() => {
    if (!isRecording) {
      setRecordSeconds(0);
      return;
    }
    const id = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [isRecording]);

  const handlePlayPause = useCallback((deckId: DeckId) => {
    const deck = deckId === 'A' ? deckARef.current : deckBRef.current;
    if (!deck.trackId) return;
    djEngine.ensureContext();
    djEngine.syncDeckStateToDSP(deck);
    if (deck.isPlaying) {
      djEngine.pause(deckId);
      updateDeck(deckId, { isPlaying: false });
    } else {
      djEngine.play(deckId);
      updateDeck(deckId, { isPlaying: true });
    }
  }, [updateDeck]);

  const handleCue = useCallback((deckId: DeckId) => {
    const deck = deckId === 'A' ? deckARef.current : deckBRef.current;
    if (!deck.trackId) return;
    djEngine.ensureContext();
    if (deck.isPlaying) {
      djEngine.pause(deckId);
      djEngine.seek(deckId, deck.cuePoint);
      updateDeck(deckId, { isPlaying: false });
    } else {
      const cur = djEngine.getCurrentTime(deckId);
      if (Math.abs(cur - deck.cuePoint) < 0.08) {
        djEngine.seek(deckId, deck.cuePoint);
      } else {
        updateDeck(deckId, { cuePoint: cur });
      }
    }
  }, [updateDeck]);

  const handleSync = useCallback((deckId: DeckId) => {
    const self = deckId === 'A' ? deckARef.current : deckBRef.current;
    const other = deckId === 'A' ? deckBRef.current : deckARef.current;
    if (!self.trackId || !other.trackId) return;

    const targetBpm = other.baseBpm * (1 + other.pitchPercent / 100);
    const neededPitch = ((targetBpm / self.baseBpm) - 1) * 100;
    const newRange: 8 | 16 | 50 =
      Math.abs(neededPitch) > 16 ? 50 : Math.abs(neededPitch) > 8 ? 16 : self.pitchRange;

    updateDeck(deckId, {
      pitchRange: newRange,
      pitchPercent: Math.max(-50, Math.min(50, neededPitch)),
    });
  }, [updateDeck]);

  const handleSeek = useCallback((deckId: DeckId, time: number) => {
    djEngine.seek(deckId, time);
    if (deckId === 'A') setTimeA(time);
    else setTimeB(time);
  }, []);

  const handleScratchStart = useCallback((deckId: DeckId) => {
    const deck = deckId === 'A' ? deckARef.current : deckBRef.current;
    wasPlayingBeforeScratchRef.current[deckId] = deck.isPlaying;
    if (deck.isPlaying) {
      djEngine.pause(deckId);
    }
  }, []);

  const handleScratchDelta = useCallback((deckId: DeckId, deltaSec: number) => {
    const cur = djEngine.getCurrentTime(deckId);
    const deck = deckId === 'A' ? deckARef.current : deckBRef.current;
    const next = Math.max(0, Math.min(deck.duration || 100, cur + deltaSec));
    djEngine.seek(deckId, next);
    if (deckId === 'A') setTimeA(next);
    else setTimeB(next);
  }, []);

  const handleScratchEnd = useCallback((deckId: DeckId) => {
    if (wasPlayingBeforeScratchRef.current[deckId]) {
      djEngine.play(deckId);
      updateDeck(deckId, { isPlaying: true });
    }
  }, [updateDeck]);

  const handleHotCueTrigger = useCallback(
    (deckId: DeckId, index: number, clear = false) => {
      const deck = deckId === 'A' ? deckARef.current : deckBRef.current;
      if (!deck.trackId) return;
      const nextCues = [...deck.hotCues];
      if (clear) {
        nextCues[index] = null;
        updateDeck(deckId, { hotCues: nextCues });
        return;
      }
      const existing = nextCues[index];
      if (existing) {
        djEngine.seek(deckId, existing.time);
        if (!deck.isPlaying) {
          djEngine.ensureContext();
          djEngine.play(deckId);
          updateDeck(deckId, { isPlaying: true });
        }
      } else {
        const cur = djEngine.getCurrentTime(deckId);
        nextCues[index] = {
          index,
          time: cur,
          color: CUE_COLORS[index],
          label: `Cue ${index + 1}`,
        };
        updateDeck(deckId, { hotCues: nextCues });
      }
    },
    [updateDeck]
  );

  const handleLoopTrigger = useCallback(
    (deckId: DeckId, beats: number) => {
      const deck = deckId === 'A' ? deckARef.current : deckBRef.current;
      if (!deck.trackId) return;
      if (deck.loopActive && deck.loopBeats === beats) {
        djEngine.setLoop(deckId, false, 0, 0);
        updateDeck(deckId, { loopActive: false });
        return;
      }
      const cur = djEngine.getCurrentTime(deckId);
      const beatDur = 60 / Math.max(40, deck.baseBpm);
      const loopLen = beats * beatDur;
      const start = Math.max(0, cur);
      const end = Math.min(deck.duration || cur + loopLen, start + loopLen);
      djEngine.setLoop(deckId, true, start, end);
      updateDeck(deckId, {
        loopActive: true,
        loopStart: start,
        loopEnd: end,
        loopBeats: beats,
      });
    },
    [updateDeck]
  );

  const handleLoopExit = useCallback(
    (deckId: DeckId) => {
      djEngine.setLoop(deckId, false, 0, 0);
      updateDeck(deckId, { loopActive: false });
    },
    [updateDeck]
  );

  const handlePitchBend = useCallback(
    (deckId: DeckId, deltaPercent: number) => {
      const deck = deckId === 'A' ? deckARef.current : deckBRef.current;
      if (deltaPercent !== 0) {
        if (pitchBeforeBendRef.current[deckId] === null) {
          pitchBeforeBendRef.current[deckId] = deck.pitchPercent;
        }
        updateDeck(deckId, {
          pitchPercent: (pitchBeforeBendRef.current[deckId] ?? deck.pitchPercent) + deltaPercent,
        });
      } else if (pitchBeforeBendRef.current[deckId] !== null) {
        const restore = pitchBeforeBendRef.current[deckId]!;
        pitchBeforeBendRef.current[deckId] = null;
        updateDeck(deckId, { pitchPercent: restore });
      }
    },
    [updateDeck]
  );

  const handleAddFiles = useCallback(
    (fileList: FileList, targetDeck?: DeckId) => {
      const presets: VisualizerPreset[] = [
        'neon_grid',
        'solaris_rings',
        'cyber_pulse',
        'liquid_aurora',
        'monolith_strobe',
        'analog_scope',
      ];
      const added: TrackItem[] = [];

      Array.from(fileList).forEach((file, idx) => {
        const isVideo =
          file.type.startsWith('video/') ||
          /\.(mp4|webm|mov|mkv)$/i.test(file.name);
        const isAudio =
          file.type.startsWith('audio/') ||
          /\.(mp3|wav|ogg|flac|m4a|aac)$/i.test(file.name);
        if (!isVideo && !isAudio) return;

        const url = URL.createObjectURL(file);
        const cleanName = file.name.replace(/\.[^/.]+$/, '');
        const item: TrackItem = {
          id: `local-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
          title: cleanName,
          artist: isVideo ? 'Local Video File' : 'Local Audio File',
          bpm: 124,
          musicalKey: '8A',
          duration: 120,
          mediaType: isVideo ? 'video' : 'audio',
          sourceKind: 'file',
          visualizerPreset: presets[(tracksRef.current.length + idx) % presets.length],
          accentColor: isVideo ? '#F59E0B' : '#06B6D4',
          objectUrl: url,
          peaks: Array.from({ length: 320 }, () => ({
            peak: 0.25 + Math.random() * 0.55,
            low: 0.4,
            mid: 0.4,
            high: 0.3,
          })),
        };
        added.push(item);
      });

      if (added.length > 0) {
        setTracks((prev) => [...added, ...prev]);
        if (targetDeck) {
          // Wait one microtask so tracksRef updates before loadTrack
          setTimeout(() => {
            void loadTrack(targetDeck, added[0].id);
          }, 0);
        }
      }
    },
    [loadTrack]
  );

  const openFilePickerForDeck = (deckId: DeckId) => {
    pendingPickerDeckRef.current = deckId;
    filePickerRef.current?.click();
  };

  const toggleRecordMix = () => {
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    const canvas = masterCanvasRef.current;
    const audioStream = djEngine.getMasterAudioStream();
    if (!canvas || !audioStream) return;

    const videoStream = canvas.captureStream(30);
    const combined = new MediaStream([
      ...videoStream.getVideoTracks(),
      ...audioStream.getAudioTracks(),
    ]);

    recordedChunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : 'video/webm';
    const recorder = new MediaRecorder(combined, { mimeType });

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(recordedChunksRef.current, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `deckforge-av-mix-${new Date().toISOString().slice(0, 19).replace(/:/g, '-')}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 3000);
    };

    recorder.start(250);
    mediaRecorderRef.current = recorder;
    setIsRecording(true);
  };

  // Keyboard performance shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'q' || e.key === 'Q') {
        e.preventDefault();
        handlePlayPause('A');
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handlePlayPause('B');
      } else if (e.key === 'a' || e.key === 'A') {
        handleCue('A');
      } else if (e.key === 'l' || e.key === 'L') {
        handleCue('B');
      } else if (e.key === 'ArrowLeft') {
        updateMixer({ crossfader: Math.max(-1, mixerRef.current.crossfader - 0.1) });
      } else if (e.key === 'ArrowRight') {
        updateMixer({ crossfader: Math.min(1, mixerRef.current.crossfader + 0.1) });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePlayPause, handleCue, updateMixer]);

  const formatRec = (s: number) =>
    `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  return (
    <div className="min-h-screen bg-[#0B0D10] text-zinc-100 flex flex-col">
      {/* Hidden deck-specific file picker */}
      <input
        ref={filePickerRef}
        type="file"
        accept="audio/*,video/*,.mp3,.wav,.ogg,.flac,.m4a,.mp4,.webm,.mov"
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            handleAddFiles(e.target.files, pendingPickerDeckRef.current);
            e.target.value = '';
          }
        }}
      />

      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex items-center justify-between gap-8 px-6 py-3 border-b border-[#222731] bg-[#0F1217]">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveView('console');
          }}
          className="text-lg font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0"
        >
          DeckForge AV
        </a>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
          <button
            type="button"
            onClick={() => setActiveView('console')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'console' ? 'text-white underline underline-offset-8 decoration-cyan-400' : ''
            }`}
          >
            AV Console
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveView('stage');
              setStageExpanded(true);
            }}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'stage' ? 'text-white underline underline-offset-8 decoration-cyan-400' : ''
            }`}
          >
            Video Stage
          </button>
          <button
            type="button"
            onClick={() => setActiveView('crate')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'crate' ? 'text-white underline underline-offset-8 decoration-cyan-400' : ''
            }`}
          >
            Media Crate
          </button>
          <button
            type="button"
            onClick={() => setShowShortcuts((v) => !v)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Shortcuts
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={toggleRecordMix}
            className={`px-4 py-2 text-xs font-semibold rounded-md border flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              isRecording
                ? 'bg-rose-600 border-rose-400 text-white'
                : 'bg-zinc-100 border-white text-zinc-950 hover:bg-white'
            }`}
          >
            {isRecording ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                Stop & Save ({formatRec(recordSeconds)})
              </>
            ) : (
              <>
                <Circle className="w-3.5 h-3.5 text-rose-600 fill-rose-600" />
                Record AV Mix
              </>
            )}
          </button>
        </div>
      </header>

      {/* Keyboard Shortcuts Drawer */}
      {showShortcuts && (
        <div className="bg-[#131720] border-b border-[#262B35] px-6 py-2.5 flex items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-5 text-zinc-300 font-mono">
            <span><strong className="text-cyan-400">Q</strong> Play/Pause Deck A</span>
            <span><strong className="text-cyan-400">A</strong> Cue Deck A</span>
            <span><strong className="text-amber-400">P</strong> Play/Pause Deck B</span>
            <span><strong className="text-amber-400">L</strong> Cue Deck B</span>
            <span><strong className="text-white">← / →</strong> Crossfader Nudge</span>
            <span><strong className="text-zinc-400">Double-click</strong> Reset Knob/Fader</span>
          </div>
          <button
            type="button"
            onClick={() => setShowShortcuts(false)}
            className="text-zinc-400 hover:text-white p-1"
            aria-label="Close shortcuts"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Studio Workspace */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto p-4 flex flex-col gap-3">
        {/* Stacked Parallel Beat-Grid Waveforms */}
        <WaveformDisplay
          deckA={deckA}
          deckB={deckB}
          trackA={trackA}
          trackB={trackB}
          timeA={timeA}
          timeB={timeB}
          onSeek={handleSeek}
        />

        {/* Expanded Video Stage Focus View */}
        {activeView === 'stage' && (
          <VideoStage
            masterCanvasRef={masterCanvasRef}
            mixer={mixer}
            isExpanded={stageExpanded}
            onToggleExpand={() => setStageExpanded((v) => !v)}
            onChangeTransition={(mode: VideoTransitionMode) =>
              updateMixer({ videoTransitionMode: mode })
            }
            onToggleMasterFx={(fx: VideoFxType) =>
              updateMixer({
                masterVideoFx: {
                  ...mixer.masterVideoFx,
                  [fx]: !mixer.masterVideoFx[fx],
                },
              })
            }
            onVideoCrossfaderChange={(val) => updateMixer({ videoCrossfader: val })}
            onToggleLinkAV={() =>
              updateMixer({
                linkAudioVideoCrossfader: !mixer.linkAudioVideoCrossfader,
              })
            }
          />
        )}

        {/* Dual Deck + Center Mixer + Master Video Stage Grid */}
        {activeView !== 'crate' && (
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_350px_minmax(0,1fr)] gap-3 items-start">
            {/* Deck A */}
            <DeckPanel
              deck={deckA}
              track={trackA}
              currentTime={timeA}
              previewCanvasRef={deckACanvasRef}
              onPlayPause={() => handlePlayPause('A')}
              onCue={() => handleCue('A')}
              onSync={() => handleSync('A')}
              onSeek={(t) => handleSeek('A', t)}
              onUpdateDeck={(patch) => updateDeck('A', patch)}
              onScratchStart={() => handleScratchStart('A')}
              onScratchDelta={(d) => handleScratchDelta('A', d)}
              onScratchEnd={() => handleScratchEnd('A')}
              onHotCueTrigger={(idx, clr) => handleHotCueTrigger('A', idx, clr)}
              onLoopTrigger={(beats) => handleLoopTrigger('A', beats)}
              onLoopExit={() => handleLoopExit('A')}
              onAudioFxTrigger={(fx: AudioFxType | null) =>
                updateDeck('A', { activeAudioFx: fx })
              }
              onSamplerTrigger={(sampleId) => djEngine.triggerSampler(sampleId)}
              onPitchBend={(delta) => handlePitchBend('A', delta)}
              onOpenFilePicker={openFilePickerForDeck}
            />

            {/* Center Mixer & Compact Video Program Monitor */}
            <div className="flex flex-col gap-3">
              {activeView !== 'stage' && (
                <VideoStage
                  masterCanvasRef={masterCanvasRef}
                  mixer={mixer}
                  isExpanded={stageExpanded}
                  onToggleExpand={() => setStageExpanded((v) => !v)}
                  onChangeTransition={(mode: VideoTransitionMode) =>
                    updateMixer({ videoTransitionMode: mode })
                  }
                  onToggleMasterFx={(fx: VideoFxType) =>
                    updateMixer({
                      masterVideoFx: {
                        ...mixer.masterVideoFx,
                        [fx]: !mixer.masterVideoFx[fx],
                      },
                    })
                  }
                  onVideoCrossfaderChange={(val) => updateMixer({ videoCrossfader: val })}
                  onToggleLinkAV={() =>
                    updateMixer({
                      linkAudioVideoCrossfader: !mixer.linkAudioVideoCrossfader,
                    })
                  }
                />
              )}

              <MixerSection
                deckA={deckA}
                deckB={deckB}
                mixer={mixer}
                telemetry={telemetry}
                onUpdateDeck={updateDeck}
                onUpdateMixer={updateMixer}
              />
            </div>

            {/* Deck B */}
            <DeckPanel
              deck={deckB}
              track={trackB}
              currentTime={timeB}
              previewCanvasRef={deckBCanvasRef}
              onPlayPause={() => handlePlayPause('B')}
              onCue={() => handleCue('B')}
              onSync={() => handleSync('B')}
              onSeek={(t) => handleSeek('B', t)}
              onUpdateDeck={(patch) => updateDeck('B', patch)}
              onScratchStart={() => handleScratchStart('B')}
              onScratchDelta={(d) => handleScratchDelta('B', d)}
              onScratchEnd={() => handleScratchEnd('B')}
              onHotCueTrigger={(idx, clr) => handleHotCueTrigger('B', idx, clr)}
              onLoopTrigger={(beats) => handleLoopTrigger('B', beats)}
              onLoopExit={() => handleLoopExit('B')}
              onAudioFxTrigger={(fx: AudioFxType | null) =>
                updateDeck('B', { activeAudioFx: fx })
              }
              onSamplerTrigger={(sampleId) => djEngine.triggerSampler(sampleId)}
              onPitchBend={(delta) => handlePitchBend('B', delta)}
              onOpenFilePicker={openFilePickerForDeck}
            />
          </div>
        )}

        {/* Media Crate */}
        <MediaCrate
          tracks={tracks}
          deckATrackId={deckA.trackId}
          deckBTrackId={deckB.trackId}
          onLoadTrack={(deckId, trackId) => void loadTrack(deckId, trackId)}
          onAddFiles={handleAddFiles}
          onChangeVisualizer={(trackId, preset) =>
            setTracks((prev) =>
              prev.map((t) =>
                t.id === trackId ? { ...t, visualizerPreset: preset } : t
              )
            )
          }
        />
      </main>
    </div>
  );
}
