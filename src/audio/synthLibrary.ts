import { TrackItem, VisualizerPreset, WaveformBin } from '../types/dj';

export interface BuiltinTrackSpec {
  id: string;
  title: string;
  artist: string;
  bpm: number;
  musicalKey: string;
  bars: number;
  visualizerPreset: VisualizerPreset;
  accentColor: string;
  style: 'techno' | 'house' | 'breakbeat' | 'synthwave' | 'minimal' | 'ukg';
  rootHz: number;
}

export const BUILTIN_TRACK_SPECS: BuiltinTrackSpec[] = [
  {
    id: 'builtin-1',
    title: 'Subterranean Pulse',
    artist: 'Klangwerk',
    bpm: 128,
    musicalKey: '6A',
    bars: 16,
    visualizerPreset: 'neon_grid',
    accentColor: '#06B6D4',
    style: 'techno',
    rootHz: 55.0, // A1
  },
  {
    id: 'builtin-2',
    title: 'Velvet Horizon (AV Edit)',
    artist: 'Solara Collective',
    bpm: 124,
    musicalKey: '8A',
    bars: 16,
    visualizerPreset: 'solaris_rings',
    accentColor: '#F59E0B',
    style: 'house',
    rootHz: 65.41, // C2
  },
  {
    id: 'builtin-3',
    title: 'Chrome Velocity',
    artist: 'Nocturne 909',
    bpm: 132,
    musicalKey: '4A',
    bars: 16,
    visualizerPreset: 'cyber_pulse',
    accentColor: '#EC4899',
    style: 'breakbeat',
    rootHz: 49.0, // G1
  },
  {
    id: 'builtin-4',
    title: 'Midnight Telemetry',
    artist: 'Vektor & Voss',
    bpm: 120,
    musicalKey: '11A',
    bars: 16,
    visualizerPreset: 'liquid_aurora',
    accentColor: '#10B981',
    style: 'synthwave',
    rootHz: 73.42, // D2
  },
  {
    id: 'builtin-5',
    title: 'Monolith Protocol',
    artist: 'District 4',
    bpm: 128,
    musicalKey: '7A',
    bars: 16,
    visualizerPreset: 'monolith_strobe',
    accentColor: '#6366F1',
    style: 'minimal',
    rootHz: 58.27, // Bb1
  },
  {
    id: 'builtin-6',
    title: 'Two-Step Ghost',
    artist: 'Southbank Dub',
    bpm: 130,
    musicalKey: '9A',
    bars: 16,
    visualizerPreset: 'analog_scope',
    accentColor: '#F97316',
    style: 'ukg',
    rootHz: 61.74, // B1
  },
];

export const INITIAL_CRATE_ITEMS: TrackItem[] = BUILTIN_TRACK_SPECS.map((spec) => {
  const duration = (spec.bars * 4 * 60) / spec.bpm;
  return {
    id: spec.id,
    title: spec.title,
    artist: spec.artist,
    bpm: spec.bpm,
    musicalKey: spec.musicalKey,
    duration,
    mediaType: 'av',
    sourceKind: 'builtin',
    visualizerPreset: spec.visualizerPreset,
    accentColor: spec.accentColor,
    peaks: generateSyntheticPreviewPeaks(spec),
    synthProfileId: spec.id,
  };
});

function generateSyntheticPreviewPeaks(spec: BuiltinTrackSpec): WaveformBin[] {
  const totalBins = 480;
  const bins: WaveformBin[] = [];
  const beats = spec.bars * 4;
  for (let i = 0; i < totalBins; i++) {
    const beatPos = (i / totalBins) * beats;
    const frac = beatPos % 1;
    const barIdx = Math.floor(beatPos / 4);
    const isDrop = barIdx >= 4 && barIdx < 12;
    const kick = Math.exp(-frac * 9) * (isDrop ? 0.95 : 0.72);
    const hat = Math.exp(-Math.abs(frac - 0.5) * 14) * 0.6;
    const energy = isDrop ? 0.85 : 0.55;
    const low = Math.min(1, kick * (0.85 + 0.15 * Math.sin(i * 0.3)));
    const mid = Math.min(1, energy * (0.4 + 0.4 * Math.abs(Math.sin(beatPos * Math.PI * 0.5))));
    const high = Math.min(1, hat + 0.15 * Math.abs(Math.cos(i * 0.7)));
    const peak = Math.min(1, Math.max(low, mid * 0.85, high * 0.75));
    bins.push({ peak, low, mid, high });
  }
  return bins;
}

export function extractWaveformPeaks(buffer: AudioBuffer, binCount = 520): WaveformBin[] {
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : ch0;
  const samplesPerBin = Math.max(1, Math.floor(ch0.length / binCount));
  const bins: WaveformBin[] = [];

  // Simple 1-pole lowpass and highpass estimates for RGB frequency coloring
  let lp = 0;
  let prevSample = 0;

  for (let b = 0; b < binCount; b++) {
    const start = b * samplesPerBin;
    const end = Math.min(ch0.length, start + samplesPerBin);
    let maxPeak = 0;
    let sumLow = 0;
    let sumMid = 0;
    let sumHigh = 0;
    const step = Math.max(1, Math.floor((end - start) / 64));
    let count = 0;

    for (let i = start; i < end; i += step) {
      const s = 0.5 * (ch0[i] + ch1[i]);
      const abs = Math.abs(s);
      if (abs > maxPeak) maxPeak = abs;

      lp = lp * 0.85 + s * 0.15;
      const hp = s - prevSample;
      prevSample = s;
      const mid = s - lp - hp * 0.3;

      sumLow += Math.abs(lp);
      sumMid += Math.abs(mid);
      sumHigh += Math.abs(hp);
      count++;
    }

    const inv = count > 0 ? 1 / count : 1;
    bins.push({
      peak: Math.min(1, maxPeak),
      low: Math.min(1, sumLow * inv * 2.4),
      mid: Math.min(1, sumMid * inv * 2.8),
      high: Math.min(1, sumHigh * inv * 2.5),
    });
  }

  return bins;
}

function createNoiseBuffer(ctx: BaseAudioContext, seconds = 1): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function triggerKick(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  time: number,
  punch = 1.0
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(145, time);
  osc.frequency.exponentialRampToValueAtTime(48, time + 0.055);
  osc.frequency.exponentialRampToValueAtTime(34, time + 0.28);

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.9 * punch, time + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.001, time + 0.32);

  osc.connect(gain);
  gain.connect(dest);
  osc.start(time);
  osc.stop(time + 0.34);
}

function triggerSnareClap(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  isClap: boolean
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(isClap ? 1500 : 2100, time);
  filter.Q.value = isClap ? 1.4 : 0.9;

  const gain = ctx.createGain();
  if (isClap) {
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.45, time + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.15, time + 0.018);
    gain.gain.linearRampToValueAtTime(0.42, time + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
  } else {
    gain.gain.setValueAtTime(0.5, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.17);
  }

  src.connect(filter);
  filter.connect(gain);
  gain.connect(dest);
  src.start(time);
  src.stop(time + 0.24);

  if (!isClap) {
    const body = ctx.createOscillator();
    const bg = ctx.createGain();
    body.type = 'triangle';
    body.frequency.setValueAtTime(190, time);
    body.frequency.exponentialRampToValueAtTime(110, time + 0.09);
    bg.gain.setValueAtTime(0.32, time);
    bg.gain.exponentialRampToValueAtTime(0.001, time + 0.1);
    body.connect(bg);
    bg.connect(dest);
    body.start(time);
    body.stop(time + 0.11);
  }
}

function triggerHat(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  noiseBuf: AudioBuffer,
  time: number,
  open = false
) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 7200;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(open ? 0.24 : 0.16, time);
  gain.gain.exponentialRampToValueAtTime(0.001, time + (open ? 0.22 : 0.055));

  src.connect(hp);
  hp.connect(gain);
  gain.connect(dest);
  src.start(time);
  src.stop(time + (open ? 0.24 : 0.065));
}

function triggerBass(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  time: number,
  freq: number,
  dur: number,
  cutoff = 420
) {
  const osc = ctx.createOscillator();
  const sub = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();

  osc.type = 'sawtooth';
  osc.frequency.setValueAtTime(freq, time);
  sub.type = 'sine';
  sub.frequency.setValueAtTime(freq, time);

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff * 2.2, time);
  filter.frequency.exponentialRampToValueAtTime(cutoff * 0.55, time + dur);
  filter.Q.value = 4.2;

  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.38, time + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  osc.connect(filter);
  sub.connect(filter);
  filter.connect(gain);
  gain.connect(dest);

  osc.start(time);
  sub.start(time);
  osc.stop(time + dur + 0.02);
  sub.stop(time + dur + 0.02);
}

function triggerStab(
  ctx: OfflineAudioContext,
  dest: AudioNode,
  time: number,
  freqs: number[],
  dur: number,
  wave: OscillatorType = 'sawtooth'
) {
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(3400, time);
  filter.frequency.exponentialRampToValueAtTime(520, time + dur);
  filter.Q.value = 2.0;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.001, time);
  gain.gain.linearRampToValueAtTime(0.14, time + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

  filter.connect(gain);
  gain.connect(dest);

  for (const f of freqs) {
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(f, time);
    osc.connect(filter);
    osc.start(time);
    osc.stop(time + dur + 0.02);
  }
}

export async function renderBuiltinTrackBuffer(
  spec: BuiltinTrackSpec
): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const beatDur = 60 / spec.bpm;
  const totalBeats = spec.bars * 4;
  const duration = totalBeats * beatDur;
  const offline = new OfflineAudioContext(2, Math.ceil(duration * sampleRate), sampleRate);

  const master = offline.createDynamicsCompressor();
  master.threshold.value = -10;
  master.ratio.value = 4;
  master.connect(offline.destination);

  const noiseBuf = createNoiseBuffer(offline, 0.5);
  const sixteenth = beatDur / 4;

  const minorTriad = [1, 1.1892, 1.4983, 1.7818];
  const bassNotes = [1, 1, 1.1892, 1.3348, 1, 1.4983, 1.3348, 1.1892];

  for (let bar = 0; bar < spec.bars; bar++) {
    const isBreak = bar === 3 || bar === 11;
    const isDrop = bar >= 4 && bar < 12;

    for (let step = 0; step < 16; step++) {
      const t = (bar * 16 + step) * sixteenth;

      // Drums by style
      if (spec.style === 'techno' || spec.style === 'minimal') {
        if (step % 4 === 0 && !isBreak) {
          triggerKick(offline, master, t, isDrop ? 1.05 : 0.9);
        }
        if (step % 4 === 2) {
          triggerHat(offline, master, noiseBuf, t, true);
        } else if (step % 2 === 1 && isDrop) {
          triggerHat(offline, master, noiseBuf, t, false);
        }
        if ((step === 4 || step === 12) && bar >= 2) {
          triggerSnareClap(offline, master, noiseBuf, t, true);
        }
      } else if (spec.style === 'house' || spec.style === 'synthwave') {
        if (step % 4 === 0 && !isBreak) {
          triggerKick(offline, master, t, 1.0);
        }
        if (step === 4 || step === 12) {
          triggerSnareClap(offline, master, noiseBuf, t, spec.style === 'house');
        }
        if (step % 4 === 2) {
          triggerHat(offline, master, noiseBuf, t, true);
        } else if (step % 2 === 0) {
          triggerHat(offline, master, noiseBuf, t, false);
        }
      } else if (spec.style === 'breakbeat') {
        if ((step === 0 || step === 6 || step === 10) && !isBreak) {
          triggerKick(offline, master, t, 1.0);
        }
        if (step === 4 || step === 12 || (step === 15 && bar % 2 === 1)) {
          triggerSnareClap(offline, master, noiseBuf, t, false);
        }
        if (step % 2 === 0) {
          triggerHat(offline, master, noiseBuf, t, step === 2 || step === 10);
        }
      } else if (spec.style === 'ukg') {
        if ((step === 0 || step === 7 || step === 10) && !isBreak) {
          triggerKick(offline, master, t, 0.95);
        }
        if (step === 4 || step === 12) {
          triggerSnareClap(offline, master, noiseBuf, t, true);
        }
        if (step % 2 === 1 || step === 2) {
          triggerHat(offline, master, noiseBuf, t, step === 2 || step === 14);
        }
      }

      // Bassline
      const noteIdx = (bar + Math.floor(step / 4)) % bassNotes.length;
      const bassFreq = spec.rootHz * bassNotes[noteIdx];
      if (spec.style === 'techno' || spec.style === 'minimal') {
        if (step % 4 === 2 || step % 4 === 3) {
          triggerBass(offline, master, t, bassFreq, sixteenth * 0.85, isDrop ? 620 : 380);
        }
      } else if (spec.style === 'house' || spec.style === 'synthwave') {
        if (step % 2 === 0) {
          triggerBass(
            offline,
            master,
            t,
            step % 4 === 2 ? bassFreq * 2 : bassFreq,
            sixteenth * 1.4,
            isDrop ? 760 : 480
          );
        }
      } else {
        if (step === 0 || step === 3 || step === 6 || step === 10 || step === 14) {
          triggerBass(offline, master, t, bassFreq, sixteenth * 1.8, 650);
        }
      }

      // Chords / Arp leads
      if (spec.style === 'house' || spec.style === 'ukg') {
        if (step === 0 || step === 3 || step === 6 || step === 11) {
          const freqs = minorTriad.map((r) => spec.rootHz * 4 * r);
          triggerStab(offline, master, t, freqs, sixteenth * 1.6, 'sawtooth');
        }
      } else if (spec.style === 'synthwave') {
        if (step % 2 === 0) {
          const arpRatio = minorTriad[(step / 2) % minorTriad.length];
          triggerStab(
            offline,
            master,
            t,
            [spec.rootHz * 4 * arpRatio, spec.rootHz * 8 * arpRatio],
            sixteenth * 1.3,
            'square'
          );
        }
      } else if (isDrop && (step === 2 || step === 8 || step === 14)) {
        const freqs = [spec.rootHz * 4, spec.rootHz * 4 * 1.4983];
        triggerStab(offline, master, t, freqs, sixteenth * 1.4, 'sawtooth');
      }
    }
  }

  return await offline.startRendering();
}

export interface SamplerSlotSpec {
  id: string;
  label: string;
  color: string;
}

export const SAMPLER_SLOTS: SamplerSlotSpec[] = [
  { id: 'airhorn', label: 'Airhorn', color: '#F59E0B' },
  { id: 'siren', label: 'Dub Siren', color: '#06B6D4' },
  { id: 'subdrop', label: 'Sub Drop', color: '#8B5CF6' },
  { id: 'clap', label: 'Club Clap', color: '#EC4899' },
  { id: 'laser', label: 'Laser FX', color: '#10B981' },
  { id: 'rim', label: 'Rimshot', color: '#F97316' },
  { id: 'riser', label: 'Noise Sweep', color: '#3B82F6' },
  { id: 'spinback', label: 'Vinyl Brake', color: '#EF4444' },
];

export function playSynthesizedSample(
  ctx: AudioContext,
  dest: AudioNode,
  sampleId: string
) {
  const now = ctx.currentTime;
  const g = ctx.createGain();
  g.connect(dest);

  switch (sampleId) {
    case 'airhorn': {
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.35, now + 0.02);
      g.gain.setValueAtTime(0.35, now + 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      [440, 444, 554.37, 659.25].forEach((f) => {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.setValueAtTime(f, now);
        o.connect(g);
        o.start(now);
        o.stop(now + 0.68);
      });
      break;
    }
    case 'siren': {
      const o = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(720, now);
      lfo.frequency.setValueAtTime(6.5, now);
      lfoGain.gain.setValueAtTime(220, now);
      lfo.connect(lfoGain);
      lfoGain.connect(o.frequency);
      g.gain.setValueAtTime(0.32, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      o.connect(g);
      o.start(now);
      lfo.start(now);
      o.stop(now + 0.88);
      lfo.stop(now + 0.88);
      break;
    }
    case 'subdrop': {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(110, now);
      o.frequency.exponentialRampToValueAtTime(28, now + 1.1);
      g.gain.setValueAtTime(0.6, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
      o.connect(g);
      o.start(now);
      o.stop(now + 1.18);
      break;
    }
    case 'clap': {
      const buf = createNoiseBuffer(ctx, 0.3);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 1600;
      g.gain.setValueAtTime(0.55, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      src.connect(bp);
      bp.connect(g);
      src.start(now);
      src.stop(now + 0.28);
      break;
    }
    case 'laser': {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(1800, now);
      o.frequency.exponentialRampToValueAtTime(140, now + 0.26);
      g.gain.setValueAtTime(0.3, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      o.connect(g);
      o.start(now);
      o.stop(now + 0.3);
      break;
    }
    case 'rim': {
      const o = ctx.createOscillator();
      o.type = 'square';
      o.frequency.setValueAtTime(840, now);
      o.frequency.exponentialRampToValueAtTime(410, now + 0.04);
      g.gain.setValueAtTime(0.4, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      o.connect(g);
      o.start(now);
      o.stop(now + 0.07);
      break;
    }
    case 'riser': {
      const buf = createNoiseBuffer(ctx, 1.0);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 4;
      bp.frequency.setValueAtTime(300, now);
      bp.frequency.exponentialRampToValueAtTime(5200, now + 0.9);
      g.gain.setValueAtTime(0.05, now);
      g.gain.linearRampToValueAtTime(0.35, now + 0.8);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.98);
      src.connect(bp);
      bp.connect(g);
      src.start(now);
      src.stop(now + 1.0);
      break;
    }
    case 'spinback':
    default: {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(320, now);
      o.frequency.exponentialRampToValueAtTime(28, now + 0.52);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(2400, now);
      lp.frequency.exponentialRampToValueAtTime(160, now + 0.52);
      g.gain.setValueAtTime(0.45, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      o.connect(lp);
      lp.connect(g);
      o.start(now);
      o.stop(now + 0.58);
      break;
    }
  }
}
