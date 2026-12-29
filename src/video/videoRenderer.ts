import {
  DeckState,
  MixerState,
  TrackItem,
  VideoFxType,
  VideoTransitionMode,
} from '../types/dj';

export interface RenderDeckContext {
  deck: DeckState;
  track: TrackItem | null;
  videoEl: HTMLVideoElement | null;
  bands: [number, number, number]; // low, mid, high
  currentTime: number;
}

function drawProceduralVisual(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  preset: string,
  t: number,
  bpm: number,
  bands: [number, number, number],
  accent: string,
  isPlaying: boolean
) {
  const [low, mid, high] = bands;
  const beatPhase = ((t * bpm) / 60) % 1;
  const beatPulse = isPlaying ? Math.pow(1 - beatPhase, 3) : 0.15;
  const bassEnergy = Math.max(low, beatPulse * 0.65);

  ctx.fillStyle = '#07090D';
  ctx.fillRect(0, 0, w, h);

  ctx.save();

  switch (preset) {
    case 'neon_grid': {
      // Perspective synth grid + reactive horizon sun
      const horizonY = h * 0.48;
      const grad = ctx.createLinearGradient(0, 0, 0, horizonY);
      grad.addColorStop(0, '#040814');
      grad.addColorStop(1, '#0A2738');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, horizonY);

      // Sun disc
      const sunR = Math.min(w, h) * (0.19 + bassEnergy * 0.05);
      const sunGrad = ctx.createRadialGradient(w / 2, horizonY - sunR * 0.25, 4, w / 2, horizonY - sunR * 0.25, sunR);
      sunGrad.addColorStop(0, '#E0F7FA');
      sunGrad.addColorStop(0.5, accent);
      sunGrad.addColorStop(1, 'rgba(6, 182, 212, 0)');
      ctx.fillStyle = sunGrad;
      ctx.beginPath();
      ctx.arc(w / 2, horizonY - sunR * 0.25, sunR, 0, Math.PI * 2);
      ctx.fill();

      // Floor grid
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.5;
      ctx.globalAlpha = 0.5 + mid * 0.4;
      const cols = 14;
      for (let i = -cols; i <= cols; i++) {
        ctx.beginPath();
        ctx.moveTo(w / 2 + i * (w * 0.018), horizonY);
        ctx.lineTo(w / 2 + i * (w * 0.12), h);
        ctx.stroke();
      }
      const speed = (t * (bpm / 60)) % 1;
      for (let r = 0; r < 10; r++) {
        const p = Math.pow((r + speed) / 10, 2);
        const y = horizonY + p * (h - horizonY);
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      break;
    }

    case 'solaris_rings': {
      const cx = w / 2;
      const cy = h / 2;
      const bg = ctx.createRadialGradient(cx, cy, 10, cx, cy, w * 0.6);
      bg.addColorStop(0, `rgba(245, 158, 11, ${0.18 + bassEnergy * 0.25})`);
      bg.addColorStop(1, '#07090D');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const ringCount = 9;
      for (let i = 1; i <= ringCount; i++) {
        const r = (i / ringCount) * Math.min(w, h) * 0.44 * (1 + bassEnergy * 0.14);
        ctx.strokeStyle = i % 2 === 0 ? accent : '#FDE68A';
        ctx.lineWidth = 2 + high * 4;
        ctx.globalAlpha = 0.25 + (1 - i / ringCount) * 0.65;
        ctx.beginPath();
        const startA = t * (i % 2 === 0 ? 0.7 : -0.5) + i * 0.4;
        ctx.arc(cx, cy, r, startA, startA + Math.PI * (1.2 + mid * 0.6));
        ctx.stroke();
      }
      break;
    }

    case 'cyber_pulse': {
      const cx = w / 2;
      const cy = h / 2;
      ctx.fillStyle = '#09060E';
      ctx.fillRect(0, 0, w, h);

      const bars = 32;
      const maxR = Math.min(w, h) * 0.42;
      for (let i = 0; i < bars; i++) {
        const angle = (i / bars) * Math.PI * 2 + t * 0.45;
        const mag =
          0.35 +
          0.65 *
            Math.abs(Math.sin(t * 4 + i * 0.6)) *
            (0.45 + bassEnergy * 0.55 + mid * 0.4);
        const x1 = cx + Math.cos(angle) * (maxR * 0.35);
        const y1 = cy + Math.sin(angle) * (maxR * 0.35);
        const x2 = cx + Math.cos(angle) * (maxR * (0.35 + mag * 0.65));
        const y2 = cy + Math.sin(angle) * (maxR * (0.35 + mag * 0.65));
        ctx.strokeStyle = i % 3 === 0 ? '#22D3EE' : accent;
        ctx.lineWidth = Math.max(2, (w / 320) * 3);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      break;
    }

    case 'liquid_aurora': {
      ctx.fillStyle = '#050C0B';
      ctx.fillRect(0, 0, w, h);
      for (let layer = 0; layer < 4; layer++) {
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= w; x += 24) {
          const y =
            h * (0.35 + layer * 0.12) +
            Math.sin(x * 0.008 + t * (1.2 + layer * 0.3) + layer) *
              (35 + bassEnergy * 55) +
            Math.cos(x * 0.015 - t * 0.9) * (20 + mid * 30);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(w, h);
        ctx.closePath();
        ctx.fillStyle =
          layer % 2 === 0
            ? `rgba(16, 185, 129, ${0.16 + high * 0.14})`
            : `rgba(6, 182, 212, ${0.14 + bassEnergy * 0.14})`;
        ctx.fill();
      }
      break;
    }

    case 'monolith_strobe': {
      ctx.fillStyle = '#07080F';
      ctx.fillRect(0, 0, w, h);
      const cols = 6;
      const rows = 4;
      const cw = w / cols;
      const ch = h / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const hash = Math.sin((r * cols + c) * 12.9898 + Math.floor(t * (bpm / 30)));
          if (hash > 0.15 - bassEnergy * 0.35) {
            ctx.fillStyle = accent;
            ctx.globalAlpha = 0.2 + bassEnergy * 0.65;
            ctx.fillRect(c * cw + 4, r * ch + 4, cw - 8, ch - 8);
          } else {
            ctx.strokeStyle = 'rgba(99, 102, 241, 0.25)';
            ctx.lineWidth = 1;
            ctx.globalAlpha = 0.4;
            ctx.strokeRect(c * cw + 4, r * ch + 4, cw - 8, ch - 8);
          }
        }
      }
      break;
    }

    case 'analog_scope':
    default: {
      ctx.fillStyle = '#080706';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = 0.85;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 6) {
        const norm = x / w;
        const env = Math.sin(norm * Math.PI);
        const y =
          h / 2 +
          Math.sin(norm * 24 + t * 8) * (h * 0.26 * (0.3 + bassEnergy)) * env +
          Math.cos(norm * 58 - t * 14) * (h * 0.12 * (0.2 + high)) * env;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Secondary ghost trace
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = 0; x <= w; x += 8) {
        const norm = x / w;
        const env = Math.sin(norm * Math.PI);
        const y =
          h / 2 +
          Math.cos(norm * 18 - t * 5) * (h * 0.22 * (0.25 + mid)) * env;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function applyVideoFx(
  sourceCanvas: HTMLCanvasElement,
  targetCtx: CanvasRenderingContext2D,
  w: number,
  h: number,
  fx: Record<VideoFxType, boolean>,
  bands: [number, number, number],
  t: number
) {
  const [low] = bands;

  targetCtx.save();
  targetCtx.clearRect(0, 0, w, h);

  // Zoom Pulse
  if (fx.zoom_pulse) {
    const scale = 1 + low * 0.18;
    targetCtx.translate(w / 2, h / 2);
    targetCtx.scale(scale, scale);
    targetCtx.translate(-w / 2, -h / 2);
  }

  // Pixelate
  if (fx.pixelate) {
    const scale = 0.08;
    const sw = Math.max(16, Math.floor(w * scale));
    const sh = Math.max(9, Math.floor(h * scale));
    const tmp = getScratchCanvas('pix', sw, sh);
    const tctx = tmp.getContext('2d');
    if (tctx) {
      tctx.imageSmoothingEnabled = false;
      tctx.drawImage(sourceCanvas, 0, 0, sw, sh);
      targetCtx.imageSmoothingEnabled = false;
      targetCtx.drawImage(tmp, 0, 0, w, h);
      targetCtx.imageSmoothingEnabled = true;
    }
  } else if (fx.kaleidoscope) {
    const hw = w / 2;
    const hh = h / 2;
    // Top-left
    targetCtx.drawImage(sourceCanvas, 0, 0, hw, hh, 0, 0, hw, hh);
    // Top-right mirrored
    targetCtx.save();
    targetCtx.translate(w, 0);
    targetCtx.scale(-1, 1);
    targetCtx.drawImage(sourceCanvas, 0, 0, hw, hh, 0, 0, hw, hh);
    targetCtx.restore();
    // Bottom-left mirrored
    targetCtx.save();
    targetCtx.translate(0, h);
    targetCtx.scale(1, -1);
    targetCtx.drawImage(sourceCanvas, 0, 0, hw, hh, 0, 0, hw, hh);
    targetCtx.restore();
    // Bottom-right mirrored both
    targetCtx.save();
    targetCtx.translate(w, h);
    targetCtx.scale(-1, -1);
    targetCtx.drawImage(sourceCanvas, 0, 0, hw, hh, 0, 0, hw, hh);
    targetCtx.restore();
  } else {
    targetCtx.drawImage(sourceCanvas, 0, 0, w, h);
  }

  // RGB Split
  if (fx.rgb_split) {
    const shift = Math.round(6 + low * 16);
    targetCtx.globalCompositeOperation = 'screen';
    targetCtx.globalAlpha = 0.45;
    targetCtx.drawImage(sourceCanvas, -shift, 0, w, h);
    targetCtx.drawImage(sourceCanvas, shift, 0, w, h);
    targetCtx.globalCompositeOperation = 'source-over';
    targetCtx.globalAlpha = 1;
  }

  // Invert
  if (fx.invert) {
    targetCtx.globalCompositeOperation = 'difference';
    targetCtx.fillStyle = '#FFFFFF';
    targetCtx.fillRect(0, 0, w, h);
    targetCtx.globalCompositeOperation = 'source-over';
  }

  // Strobe
  if (fx.strobe && Math.sin(t * 36) > 0.45) {
    targetCtx.fillStyle = 'rgba(255, 255, 255, 0.42)';
    targetCtx.fillRect(0, 0, w, h);
  }

  targetCtx.restore();
}

const scratchCanvases = new Map<string, HTMLCanvasElement>();
function getScratchCanvas(key: string, w: number, h: number): HTMLCanvasElement {
  let c = scratchCanvases.get(key);
  if (!c) {
    c = document.createElement('canvas');
    scratchCanvases.set(key, c);
  }
  if (c.width !== w) c.width = w;
  if (c.height !== h) c.height = h;
  return c;
}

export function renderDeckToCanvas(
  canvas: HTMLCanvasElement,
  rc: RenderDeckContext,
  nowSec: number
) {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const w = canvas.width;
  const h = canvas.height;

  const rawCanvas = getScratchCanvas(`raw-${rc.deck.id}`, w, h);
  const rawCtx = rawCanvas.getContext('2d');
  if (!rawCtx) return;

  if (!rc.track) {
    rawCtx.fillStyle = '#0A0C10';
    rawCtx.fillRect(0, 0, w, h);
    rawCtx.strokeStyle = 'rgba(255,255,255,0.06)';
    rawCtx.lineWidth = 1;
    rawCtx.strokeRect(12, 12, w - 24, h - 24);
    rawCtx.fillStyle = '#52525B';
    rawCtx.font = '600 14px "Outfit", sans-serif';
    rawCtx.textAlign = 'center';
    rawCtx.fillText(`DECK ${rc.deck.id} — NO MEDIA LOADED`, w / 2, h / 2 + 5);
  } else if (rc.videoEl && rc.videoEl.readyState >= 2) {
    // Cover-fit video frame
    const vw = rc.videoEl.videoWidth || w;
    const vh = rc.videoEl.videoHeight || h;
    const scale = Math.max(w / vw, h / vh);
    const dw = vw * scale;
    const dh = vh * scale;
    rawCtx.fillStyle = '#000';
    rawCtx.fillRect(0, 0, w, h);
    rawCtx.drawImage(rc.videoEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
  } else {
    const t = rc.deck.isPlaying ? rc.currentTime : nowSec * 0.25;
    drawProceduralVisual(
      rawCtx,
      w,
      h,
      rc.track.visualizerPreset,
      t,
      rc.deck.baseBpm * (1 + rc.deck.pitchPercent / 100),
      rc.bands,
      rc.track.accentColor,
      rc.deck.isPlaying
    );
  }

  applyVideoFx(rawCanvas, ctx, w, h, rc.deck.videoFx, rc.bands, nowSec);
}

export function renderMasterVideoMix(
  masterCanvas: HTMLCanvasElement,
  deckACanvas: HTMLCanvasElement,
  deckBCanvas: HTMLCanvasElement,
  mixer: MixerState,
  masterBands: [number, number, number],
  nowSec: number
) {
  const ctx = masterCanvas.getContext('2d');
  if (!ctx) return;
  const w = masterCanvas.width;
  const h = masterCanvas.height;

  const mixRatio = (mixer.videoCrossfader + 1) * 0.5; // 0 = Full A, 1 = Full B
  const mode: VideoTransitionMode = mixer.videoTransitionMode;

  const compCanvas = getScratchCanvas('master-comp', w, h);
  const compCtx = compCanvas.getContext('2d');
  if (!compCtx) return;

  compCtx.clearRect(0, 0, w, h);
  compCtx.fillStyle = '#050608';
  compCtx.fillRect(0, 0, w, h);

  if (mode === 'crossfade') {
    compCtx.globalAlpha = 1 - mixRatio * 0.35;
    compCtx.drawImage(deckACanvas, 0, 0, w, h);
    compCtx.globalAlpha = mixRatio;
    compCtx.drawImage(deckBCanvas, 0, 0, w, h);
    compCtx.globalAlpha = 1;
  } else if (mode === 'additive') {
    compCtx.globalAlpha = Math.min(1, (1 - mixRatio) * 1.35);
    compCtx.drawImage(deckACanvas, 0, 0, w, h);
    compCtx.globalCompositeOperation = 'lighter';
    compCtx.globalAlpha = Math.min(1, mixRatio * 1.35);
    compCtx.drawImage(deckBCanvas, 0, 0, w, h);
    compCtx.globalCompositeOperation = 'source-over';
    compCtx.globalAlpha = 1;
  } else if (mode === 'luma') {
    compCtx.drawImage(deckACanvas, 0, 0, w, h);
    compCtx.globalCompositeOperation = 'screen';
    compCtx.globalAlpha = mixRatio;
    compCtx.drawImage(deckBCanvas, 0, 0, w, h);
    compCtx.globalCompositeOperation = 'source-over';
    compCtx.globalAlpha = 1;
  } else if (mode === 'wipe_h') {
    const splitX = Math.round(w * (1 - mixRatio));
    if (splitX > 0) {
      compCtx.drawImage(deckACanvas, 0, 0, splitX, h, 0, 0, splitX, h);
    }
    if (splitX < w) {
      compCtx.drawImage(deckBCanvas, splitX, 0, w - splitX, h, splitX, 0, w - splitX, h);
    }
  } else if (mode === 'wipe_circle') {
    compCtx.drawImage(deckACanvas, 0, 0, w, h);
    const maxR = Math.hypot(w / 2, h / 2);
    const r = maxR * mixRatio;
    if (r > 1) {
      compCtx.save();
      compCtx.beginPath();
      compCtx.arc(w / 2, h / 2, r, 0, Math.PI * 2);
      compCtx.clip();
      compCtx.drawImage(deckBCanvas, 0, 0, w, h);
      compCtx.restore();
    }
  } else if (mode === 'difference') {
    compCtx.globalAlpha = 1;
    compCtx.drawImage(deckACanvas, 0, 0, w, h);
    compCtx.globalCompositeOperation = 'difference';
    compCtx.globalAlpha = Math.sin(mixRatio * Math.PI);
    compCtx.drawImage(deckBCanvas, 0, 0, w, h);
    compCtx.globalCompositeOperation = 'source-over';
    compCtx.globalAlpha = mixRatio > 0.85 ? (mixRatio - 0.85) / 0.15 : 0;
    if (compCtx.globalAlpha > 0) {
      compCtx.drawImage(deckBCanvas, 0, 0, w, h);
    }
    compCtx.globalAlpha = 1;
  }

  applyVideoFx(compCanvas, ctx, w, h, mixer.masterVideoFx, masterBands, nowSec);
}
