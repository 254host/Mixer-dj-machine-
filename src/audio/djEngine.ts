import {
  AudioFxType,
  CrossfaderCurve,
  DeckId,
  DeckState,
  MeterTelemetry,
  TrackItem,
} from '../types/dj';
import {
  BUILTIN_TRACK_SPECS,
  extractWaveformPeaks,
  playSynthesizedSample,
  renderBuiltinTrackBuffer,
} from './synthLibrary';

interface DeckAudioGraph {
  inputGain: GainNode;
  lowEQ: BiquadFilterNode;
  midEQ: BiquadFilterNode;
  highEQ: BiquadFilterNode;
  colorFilter: BiquadFilterNode;
  channelFader: GainNode;
  crossfadeGain: GainNode;
  analyser: AnalyserNode;
  // Delay / Echo FX
  fxWetGain: GainNode;
  delayNode: DelayNode;
  delayFeedback: GainNode;
  // Flanger / Wash
  flangerDelay: DelayNode;
  flangerFeedback: GainNode;
  flangerLfo: OscillatorNode;
  flangerLfoGain: GainNode;
  // Playback sources
  bufferSource: AudioBufferSourceNode | null;
  audioBuffer: AudioBuffer | null;
  videoEl: HTMLVideoElement | null;
  mediaElementSource: MediaElementAudioSourceNode | null;
  // Time tracking for AudioBufferSourceNode
  playbackOffset: number;
  startedAtCtxTime: number;
  playbackRate: number;
  isPlaying: boolean;
  loopActive: boolean;
  loopStart: number;
  loopEnd: number;
  duration: number;
  activeFx: AudioFxType | null;
}

class DJAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private masterLimiter: DynamicsCompressorNode | null = null;
  private masterAnalyser: AnalyserNode | null = null;
  private masterAnalyserL: AnalyserNode | null = null;
  private masterAnalyserR: AnalyserNode | null = null;
  private mediaStreamDest: MediaStreamAudioDestinationNode | null = null;
  private samplerGain: GainNode | null = null;

  private decks: Record<DeckId, DeckAudioGraph | null> = { A: null, B: null };
  private builtinBufferCache = new Map<string, AudioBuffer>();
  private freqBinsA: Uint8Array<ArrayBuffer> = new Uint8Array(64);
  private freqBinsB: Uint8Array<ArrayBuffer> = new Uint8Array(64);
  private freqBinsMaster: Uint8Array<ArrayBuffer> = new Uint8Array(64);
  private timeBinsL: Uint8Array<ArrayBuffer> = new Uint8Array(128);
  private timeBinsR: Uint8Array<ArrayBuffer> = new Uint8Array(128);

  private crossfader = 0; // -1..1
  private crossfaderCurve: CrossfaderCurve = 'smooth';
  private masterVolume = 0.88;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.buildMasterGraph(this.ctx);
      this.decks.A = this.buildDeckGraph(this.ctx);
      this.decks.B = this.buildDeckGraph(this.ctx);
      this.applyCrossfader();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private buildMasterGraph(ctx: AudioContext) {
    this.masterGain = ctx.createGain();
    this.masterGain.gain.value = this.masterVolume;

    this.masterLimiter = ctx.createDynamicsCompressor();
    this.masterLimiter.threshold.value = -2.0;
    this.masterLimiter.knee.value = 6;
    this.masterLimiter.ratio.value = 12;
    this.masterLimiter.attack.value = 0.003;
    this.masterLimiter.release.value = 0.15;

    this.masterAnalyser = ctx.createAnalyser();
    this.masterAnalyser.fftSize = 128;
    this.masterAnalyser.smoothingTimeConstant = 0.72;

    const splitter = ctx.createChannelSplitter(2);
    this.masterAnalyserL = ctx.createAnalyser();
    this.masterAnalyserL.fftSize = 256;
    this.masterAnalyserR = ctx.createAnalyser();
    this.masterAnalyserR.fftSize = 256;

    this.mediaStreamDest = ctx.createMediaStreamDestination();

    this.samplerGain = ctx.createGain();
    this.samplerGain.gain.value = 0.85;
    this.samplerGain.connect(this.masterGain);

    this.masterGain.connect(this.masterLimiter);
    this.masterLimiter.connect(this.masterAnalyser);
    this.masterLimiter.connect(splitter);
    splitter.connect(this.masterAnalyserL, 0);
    splitter.connect(this.masterAnalyserR, 1);

    this.masterLimiter.connect(ctx.destination);
    this.masterLimiter.connect(this.mediaStreamDest);
  }

  private buildDeckGraph(ctx: AudioContext): DeckAudioGraph {
    const inputGain = ctx.createGain();
    inputGain.gain.value = 1.0;

    const lowEQ = ctx.createBiquadFilter();
    lowEQ.type = 'lowshelf';
    lowEQ.frequency.value = 250;
    lowEQ.gain.value = 0;

    const midEQ = ctx.createBiquadFilter();
    midEQ.type = 'peaking';
    midEQ.frequency.value = 1000;
    midEQ.Q.value = 0.85;
    midEQ.gain.value = 0;

    const highEQ = ctx.createBiquadFilter();
    highEQ.type = 'highshelf';
    highEQ.frequency.value = 4000;
    highEQ.gain.value = 0;

    const colorFilter = ctx.createBiquadFilter();
    colorFilter.type = 'allpass';
    colorFilter.frequency.value = 1000;
    colorFilter.Q.value = 1.2;

    const channelFader = ctx.createGain();
    channelFader.gain.value = 0.85;

    const crossfadeGain = ctx.createGain();
    crossfadeGain.gain.value = 0.707;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    analyser.smoothingTimeConstant = 0.72;

    // Delay/Echo bus
    const fxWetGain = ctx.createGain();
    fxWetGain.gain.value = 0;
    const delayNode = ctx.createDelay(2.0);
    delayNode.delayTime.value = 0.35;
    const delayFeedback = ctx.createGain();
    delayFeedback.gain.value = 0.45;
    const delayFilter = ctx.createBiquadFilter();
    delayFilter.type = 'lowpass';
    delayFilter.frequency.value = 3200;

    delayNode.connect(delayFilter);
    delayFilter.connect(delayFeedback);
    delayFeedback.connect(delayNode);
    delayFilter.connect(fxWetGain);

    // Flanger bus
    const flangerDelay = ctx.createDelay(0.05);
    flangerDelay.delayTime.value = 0.005;
    const flangerFeedback = ctx.createGain();
    flangerFeedback.gain.value = 0;
    const flangerLfo = ctx.createOscillator();
    flangerLfo.frequency.value = 0.6;
    const flangerLfoGain = ctx.createGain();
    flangerLfoGain.gain.value = 0.003;
    flangerLfo.connect(flangerLfoGain);
    flangerLfoGain.connect(flangerDelay.delayTime);
    flangerLfo.start();
    flangerDelay.connect(flangerFeedback);
    flangerFeedback.connect(flangerDelay);

    inputGain.connect(lowEQ);
    lowEQ.connect(midEQ);
    midEQ.connect(highEQ);
    highEQ.connect(colorFilter);

    // Dry path
    colorFilter.connect(channelFader);
    // Wet FX paths
    colorFilter.connect(delayNode);
    fxWetGain.connect(channelFader);

    colorFilter.connect(flangerDelay);
    flangerDelay.connect(channelFader);

    channelFader.connect(analyser);
    channelFader.connect(crossfadeGain);
    if (this.masterGain) {
      crossfadeGain.connect(this.masterGain);
    }

    return {
      inputGain,
      lowEQ,
      midEQ,
      highEQ,
      colorFilter,
      channelFader,
      crossfadeGain,
      analyser,
      fxWetGain,
      delayNode,
      delayFeedback,
      flangerDelay,
      flangerFeedback,
      flangerLfo,
      flangerLfoGain,
      bufferSource: null,
      audioBuffer: null,
      videoEl: null,
      mediaElementSource: null,
      playbackOffset: 0,
      startedAtCtxTime: 0,
      playbackRate: 1,
      isPlaying: false,
      loopActive: false,
      loopStart: 0,
      loopEnd: 0,
      duration: 0,
      activeFx: null,
    };
  }

  public async loadTrackToDeck(
    deckId: DeckId,
    track: TrackItem,
    onPeaksReady?: (peaks: TrackItem['peaks'], duration: number) => void
  ): Promise<number> {
    const ctx = this.ensureContext();
    const deck = this.decks[deckId];
    if (!deck) return 0;

    this.stopSource(deck);
    deck.isPlaying = false;
    deck.playbackOffset = 0;
    deck.loopActive = false;

    // Clean up previous video element if switching
    if (deck.mediaElementSource) {
      try {
        deck.mediaElementSource.disconnect();
      } catch {
        // ignore
      }
      deck.mediaElementSource = null;
    }
    if (deck.videoEl) {
      deck.videoEl.pause();
      deck.videoEl.src = '';
      deck.videoEl.load();
      deck.videoEl = null;
    }

    if (track.sourceKind === 'builtin' && track.synthProfileId) {
      let buf = this.builtinBufferCache.get(track.synthProfileId);
      if (!buf) {
        const spec = BUILTIN_TRACK_SPECS.find((s) => s.id === track.synthProfileId);
        if (spec) {
          buf = await renderBuiltinTrackBuffer(spec);
          this.builtinBufferCache.set(track.synthProfileId, buf);
        }
      }
      if (buf) {
        deck.audioBuffer = buf;
        deck.duration = buf.duration;
        const peaks = extractWaveformPeaks(buf, 520);
        onPeaksReady?.(peaks, buf.duration);
        return buf.duration;
      }
    }

    if (track.objectUrl) {
      if (track.mediaType === 'video') {
        const video = document.createElement('video');
        video.src = track.objectUrl;
        video.crossOrigin = 'anonymous';
        video.playsInline = true;
        video.preload = 'auto';

        await new Promise<void>((resolve, reject) => {
          const onLoaded = () => {
            cleanup();
            resolve();
          };
          const onErr = () => {
            cleanup();
            reject(new Error('Failed to load video metadata'));
          };
          const cleanup = () => {
            video.removeEventListener('loadedmetadata', onLoaded);
            video.removeEventListener('error', onErr);
          };
          video.addEventListener('loadedmetadata', onLoaded);
          video.addEventListener('error', onErr);
        });

        deck.videoEl = video;
        deck.audioBuffer = null;
        deck.duration = video.duration || track.duration || 60;
        const mediaSrc = ctx.createMediaElementSource(video);
        mediaSrc.connect(deck.inputGain);
        deck.mediaElementSource = mediaSrc;

        // Decode audio waveform peaks in background if possible
        try {
          const res = await fetch(track.objectUrl);
          const arr = await res.arrayBuffer();
          const decoded = await ctx.decodeAudioData(arr);
          const peaks = extractWaveformPeaks(decoded, 520);
          onPeaksReady?.(peaks, deck.duration);
        } catch {
          // Video might not have decodable audio stream; keep existing peaks
        }
        return deck.duration;
      } else {
        // Local audio file
        const res = await fetch(track.objectUrl);
        const arr = await res.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arr);
        deck.audioBuffer = decoded;
        deck.duration = decoded.duration;
        const peaks = extractWaveformPeaks(decoded, 520);
        onPeaksReady?.(peaks, decoded.duration);
        return decoded.duration;
      }
    }

    return track.duration;
  }

  private stopSource(deck: DeckAudioGraph) {
    if (deck.bufferSource) {
      try {
        deck.bufferSource.onended = null;
        deck.bufferSource.stop();
        deck.bufferSource.disconnect();
      } catch {
        // ignore
      }
      deck.bufferSource = null;
    }
    if (deck.videoEl && !deck.videoEl.paused) {
      deck.videoEl.pause();
    }
  }

  public play(deckId: DeckId) {
    const ctx = this.ensureContext();
    const deck = this.decks[deckId];
    if (!deck) return;

    if (deck.isPlaying) return;

    if (deck.videoEl) {
      deck.videoEl.currentTime = Math.max(0, Math.min(deck.playbackOffset, deck.duration));
      deck.videoEl.playbackRate = Math.max(0.25, Math.min(4.0, deck.playbackRate));
      void deck.videoEl.play();
      deck.isPlaying = true;
      return;
    }

    if (deck.audioBuffer) {
      this.startBufferSource(ctx, deck);
      deck.isPlaying = true;
    }
  }

  private startBufferSource(ctx: AudioContext, deck: DeckAudioGraph) {
    if (!deck.audioBuffer) return;
    this.stopSource(deck);

    const src = ctx.createBufferSource();
    src.buffer = deck.audioBuffer;
    src.playbackRate.setValueAtTime(deck.playbackRate, ctx.currentTime);

    if (deck.loopActive && deck.loopEnd > deck.loopStart) {
      src.loop = true;
      src.loopStart = deck.loopStart;
      src.loopEnd = deck.loopEnd;
    } else {
      src.loop = true; // DJ loops/repeats cleanly or stops at end? Wait: let's loop if loopActive, else stop at end
      src.loop = false;
    }

    const offset = Math.max(0, Math.min(deck.playbackOffset, deck.audioBuffer.duration - 0.01));
    src.connect(deck.inputGain);
    src.start(0, offset);
    deck.startedAtCtxTime = ctx.currentTime;
    deck.bufferSource = src;

    src.onended = () => {
      if (deck.bufferSource === src && !deck.loopActive && deck.isPlaying) {
        deck.isPlaying = false;
        deck.playbackOffset = 0;
        deck.bufferSource = null;
      }
    };
  }

  public pause(deckId: DeckId) {
    const deck = this.decks[deckId];
    if (!deck || !deck.isPlaying) return;

    deck.playbackOffset = this.getCurrentTime(deckId);
    this.stopSource(deck);
    deck.isPlaying = false;
  }

  public seek(deckId: DeckId, time: number) {
    const ctx = this.ensureContext();
    const deck = this.decks[deckId];
    if (!deck) return;

    const clamped = Math.max(0, Math.min(time, Math.max(0.01, deck.duration - 0.02)));
    deck.playbackOffset = clamped;

    if (deck.videoEl) {
      deck.videoEl.currentTime = clamped;
      return;
    }

    if (deck.isPlaying && deck.audioBuffer) {
      this.startBufferSource(ctx, deck);
    }
  }

  public getCurrentTime(deckId: DeckId): number {
    const deck = this.decks[deckId];
    if (!deck) return 0;
    if (deck.videoEl) {
      return deck.videoEl.currentTime || 0;
    }
    if (!deck.isPlaying || !this.ctx) {
      return deck.playbackOffset;
    }
    const elapsed = (this.ctx.currentTime - deck.startedAtCtxTime) * deck.playbackRate;
    let pos = deck.playbackOffset + elapsed;
    if (deck.loopActive && deck.loopEnd > deck.loopStart) {
      const loopLen = deck.loopEnd - deck.loopStart;
      if (pos >= deck.loopStart) {
        pos = deck.loopStart + ((pos - deck.loopStart) % loopLen);
      }
    } else if (deck.duration > 0) {
      pos = Math.min(pos, deck.duration);
    }
    return pos;
  }

  public getVideoElement(deckId: DeckId): HTMLVideoElement | null {
    return this.decks[deckId]?.videoEl ?? null;
  }

  public setPlaybackRate(deckId: DeckId, rate: number, keyLock = false) {
    const deck = this.decks[deckId];
    if (!deck) return;
    const clampedRate = Math.max(0.25, Math.min(2.5, rate));

    if (deck.isPlaying && this.ctx && !deck.videoEl) {
      // Snapshot current position before changing rate so position calculation remains exact
      deck.playbackOffset = this.getCurrentTime(deckId);
      deck.startedAtCtxTime = this.ctx.currentTime;
    }
    deck.playbackRate = clampedRate;

    if (deck.bufferSource && this.ctx) {
      deck.bufferSource.playbackRate.setTargetAtTime(clampedRate, this.ctx.currentTime, 0.015);
    }
    if (deck.videoEl) {
      deck.videoEl.playbackRate = clampedRate;
      const vidWithPitch = deck.videoEl as HTMLVideoElement & { preservesPitch?: boolean };
      if ('preservesPitch' in vidWithPitch) {
        vidWithPitch.preservesPitch = keyLock;
      }
    }
  }

  public setLoop(deckId: DeckId, active: boolean, start: number, end: number) {
    const ctx = this.ensureContext();
    const deck = this.decks[deckId];
    if (!deck) return;

    deck.loopActive = active;
    deck.loopStart = Math.max(0, start);
    deck.loopEnd = Math.min(deck.duration, end);

    if (deck.bufferSource) {
      deck.bufferSource.loop = active && deck.loopEnd > deck.loopStart;
      if (deck.bufferSource.loop) {
        deck.bufferSource.loopStart = deck.loopStart;
        deck.bufferSource.loopEnd = deck.loopEnd;
        const cur = this.getCurrentTime(deckId);
        if (cur >= deck.loopEnd || cur < deck.loopStart) {
          this.seek(deckId, deck.loopStart);
        }
      } else if (deck.isPlaying) {
        deck.playbackOffset = this.getCurrentTime(deckId);
        this.startBufferSource(ctx, deck);
      }
    }
  }

  public tickLoopChecks() {
    (['A', 'B'] as DeckId[]).forEach((id) => {
      const deck = this.decks[id];
      if (!deck || !deck.isPlaying) return;
      if (deck.videoEl && deck.loopActive && deck.loopEnd > deck.loopStart) {
        if (deck.videoEl.currentTime >= deck.loopEnd) {
          deck.videoEl.currentTime = deck.loopStart;
        }
      }
      if (deck.videoEl && deck.videoEl.ended) {
        deck.isPlaying = false;
        deck.playbackOffset = 0;
      }
    });
  }

  public syncDeckStateToDSP(deckState: DeckState) {
    if (!this.ctx) return;
    const deck = this.decks[deckState.id];
    if (!deck) return;
    const now = this.ctx.currentTime;

    // Trim (0..2)
    deck.inputGain.gain.setTargetAtTime(deckState.trim, now, 0.015);

    // 3-Band EQ (-26dB to +12dB) or Kill (-60dB)
    const mapEqDb = (val: number, kill: boolean) => {
      if (kill) return -48;
      return val >= 0 ? val * 12 : val * 26;
    };
    deck.lowEQ.gain.setTargetAtTime(mapEqDb(deckState.eqLow, deckState.killLow), now, 0.015);
    deck.midEQ.gain.setTargetAtTime(mapEqDb(deckState.eqMid, deckState.killMid), now, 0.015);
    deck.highEQ.gain.setTargetAtTime(mapEqDb(deckState.eqHigh, deckState.killHigh), now, 0.015);

    // Bipolar Filter (-1 = LPF 120Hz, 0 = allpass, +1 = HPF 8kHz)
    if (Math.abs(deckState.filter) < 0.04) {
      deck.colorFilter.type = 'allpass';
      deck.colorFilter.Q.setTargetAtTime(0.7, now, 0.02);
    } else if (deckState.filter < 0) {
      deck.colorFilter.type = 'lowpass';
      const norm = 1 + deckState.filter; // 0 (full LPF) .. 1 (open)
      const freq = 120 * Math.pow(140, norm); // 120Hz .. 16800Hz
      deck.colorFilter.frequency.setTargetAtTime(freq, now, 0.02);
      deck.colorFilter.Q.setTargetAtTime(2.6, now, 0.02);
    } else {
      deck.colorFilter.type = 'highpass';
      const norm = deckState.filter; // 0 .. 1
      const freq = 40 * Math.pow(200, norm); // 40Hz .. 8000Hz
      deck.colorFilter.frequency.setTargetAtTime(freq, now, 0.02);
      deck.colorFilter.Q.setTargetAtTime(2.6, now, 0.02);
    }

    // Channel Fader
    deck.channelFader.gain.setTargetAtTime(deckState.volume, now, 0.015);

    // Beat FX & Send
    const beatDur = 60 / Math.max(60, deckState.baseBpm * (1 + deckState.pitchPercent / 100));
    deck.delayNode.delayTime.setTargetAtTime(Math.min(1.5, beatDur * 0.75), now, 0.04);

    if (deckState.activeAudioFx === 'echo') {
      deck.fxWetGain.gain.setTargetAtTime(0.55 + deckState.fxSend * 0.45, now, 0.02);
      deck.delayFeedback.gain.setTargetAtTime(0.58, now, 0.02);
      deck.flangerFeedback.gain.setTargetAtTime(0, now, 0.02);
    } else if (deckState.activeAudioFx === 'wash') {
      deck.fxWetGain.gain.setTargetAtTime(0.7, now, 0.02);
      deck.delayFeedback.gain.setTargetAtTime(0.76, now, 0.02);
      deck.flangerFeedback.gain.setTargetAtTime(0.25, now, 0.02);
    } else if (deckState.activeAudioFx === 'flanger') {
      deck.fxWetGain.gain.setTargetAtTime(deckState.fxSend * 0.35, now, 0.02);
      deck.flangerFeedback.gain.setTargetAtTime(0.72, now, 0.02);
    } else {
      deck.fxWetGain.gain.setTargetAtTime(deckState.fxSend * 0.6, now, 0.02);
      deck.delayFeedback.gain.setTargetAtTime(0.42, now, 0.02);
      deck.flangerFeedback.gain.setTargetAtTime(0, now, 0.02);
    }

    // Playback rate
    const rate = 1 + deckState.pitchPercent / 100;
    if (Math.abs(deck.playbackRate - rate) > 0.0005) {
      this.setPlaybackRate(deckState.id, rate, deckState.keyLock);
    }
  }

  public setCrossfader(value: number, curve: CrossfaderCurve) {
    this.crossfader = Math.max(-1, Math.min(1, value));
    this.crossfaderCurve = curve;
    this.applyCrossfader();
  }

  private applyCrossfader() {
    if (!this.ctx || !this.decks.A || !this.decks.B) return;
    const x = (this.crossfader + 1) * 0.5; // 0 (Full A) .. 1 (Full B)
    let gainA = 1;
    let gainB = 1;

    if (this.crossfaderCurve === 'linear') {
      gainA = 1 - x;
      gainB = x;
    } else if (this.crossfaderCurve === 'cut') {
      gainA = x < 0.94 ? 1 : (1 - x) / 0.06;
      gainB = x > 0.06 ? 1 : x / 0.06;
    } else {
      // Constant power smooth curve
      gainA = Math.cos(x * Math.PI * 0.5);
      gainB = Math.sin(x * Math.PI * 0.5);
    }

    const now = this.ctx.currentTime;
    this.decks.A.crossfadeGain.gain.setTargetAtTime(gainA, now, 0.01);
    this.decks.B.crossfadeGain.gain.setTargetAtTime(gainB, now, 0.01);
  }

  public setMasterVolume(vol: number) {
    this.masterVolume = Math.max(0, Math.min(1.2, vol));
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.setTargetAtTime(this.masterVolume, this.ctx.currentTime, 0.015);
    }
  }

  public triggerSampler(sampleId: string) {
    const ctx = this.ensureContext();
    if (!this.samplerGain) return;
    playSynthesizedSample(ctx, this.samplerGain, sampleId);
  }

  public getTelemetry(): MeterTelemetry {
    const empty: MeterTelemetry = {
      deckALevel: 0,
      deckBLevel: 0,
      masterLeft: 0,
      masterRight: 0,
      deckABands: [0, 0, 0],
      deckBBands: [0, 0, 0],
      masterBands: [0, 0, 0],
    };
    if (!this.ctx || !this.decks.A || !this.decks.B || !this.masterAnalyser) {
      return empty;
    }

    const computeBands = (
      analyser: AnalyserNode,
      bins: Uint8Array<ArrayBuffer>
    ): [number, number, number] => {
      analyser.getByteFrequencyData(bins);
      const n = bins.length;
      let low = 0;
      let mid = 0;
      let high = 0;
      const lowEnd = Math.floor(n * 0.15);
      const midEnd = Math.floor(n * 0.5);
      for (let i = 0; i < n; i++) {
        const v = bins[i] / 255;
        if (i < lowEnd) low += v;
        else if (i < midEnd) mid += v;
        else high += v;
      }
      return [
        Math.min(1, low / Math.max(1, lowEnd)),
        Math.min(1, mid / Math.max(1, midEnd - lowEnd)),
        Math.min(1, high / Math.max(1, n - midEnd)),
      ];
    };

    const computeRms = (analyser: AnalyserNode, bins: Uint8Array<ArrayBuffer>) => {
      analyser.getByteTimeDomainData(bins);
      let sum = 0;
      for (let i = 0; i < bins.length; i++) {
        const v = (bins[i] - 128) / 128;
        sum += v * v;
      }
      return Math.min(1, Math.sqrt(sum / bins.length) * 2.4);
    };

    const deckABands = computeBands(this.decks.A.analyser, this.freqBinsA);
    const deckBBands = computeBands(this.decks.B.analyser, this.freqBinsB);
    const masterBands = computeBands(this.masterAnalyser, this.freqBinsMaster);

    const deckALevel = Math.min(1, (deckABands[0] * 0.5 + deckABands[1] * 0.35 + deckABands[2] * 0.15) * 1.25);
    const deckBLevel = Math.min(1, (deckBBands[0] * 0.5 + deckBBands[1] * 0.35 + deckBBands[2] * 0.15) * 1.25);

    const masterLeft = this.masterAnalyserL ? computeRms(this.masterAnalyserL, this.timeBinsL) : 0;
    const masterRight = this.masterAnalyserR ? computeRms(this.masterAnalyserR, this.timeBinsR) : 0;

    return {
      deckALevel,
      deckBLevel,
      masterLeft,
      masterRight,
      deckABands,
      deckBBands,
      masterBands,
    };
  }

  public getMasterAudioStream(): MediaStream | null {
    this.ensureContext();
    return this.mediaStreamDest?.stream ?? null;
  }
}

export const djEngine = new DJAudioEngine();
