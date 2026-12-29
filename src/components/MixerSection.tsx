import React from 'react';
import { Headphones } from 'lucide-react';
import {
  CrossfaderCurve,
  DeckId,
  DeckState,
  MeterTelemetry,
  MixerState,
} from '../types/dj';
import { RotaryKnob } from './RotaryKnob';
import { VUMeter } from './VUMeter';

interface MixerSectionProps {
  deckA: DeckState;
  deckB: DeckState;
  mixer: MixerState;
  telemetry: MeterTelemetry;
  onUpdateDeck: (deckId: DeckId, patch: Partial<DeckState>) => void;
  onUpdateMixer: (patch: Partial<MixerState>) => void;
}

const ChannelStrip: React.FC<{
  deck: DeckState;
  accentColor: string;
  onChange: (patch: Partial<DeckState>) => void;
}> = ({ deck, accentColor, onChange }) => {
  return (
    <div className="flex flex-col items-center gap-2.5 bg-[#151820] border border-[#232833] rounded-md p-2.5">
      <span
        className="text-[11px] font-mono font-bold tracking-wider"
        style={{ color: accentColor }}
      >
        CH {deck.id}
      </span>

      <RotaryKnob
        label="TRIM"
        value={deck.trim}
        min={0}
        max={2}
        defaultValue={1}
        bipolar={false}
        size={38}
        accentColor={accentColor}
        onChange={(trim) => onChange({ trim })}
        formatValue={(v) => `${Math.round(v * 100)}%`}
      />

      {/* 3-Band EQ + Kill */}
      <div className="flex flex-col items-center gap-2 border-t border-[#222732] pt-2 w-full">
        <div className="flex items-center gap-1.5">
          <RotaryKnob
            label="HI"
            value={deck.eqHigh}
            size={38}
            accentColor={accentColor}
            onChange={(eqHigh) => onChange({ eqHigh })}
          />
          <button
            type="button"
            onClick={() => onChange({ killHigh: !deck.killHigh })}
            className={`px-1.5 py-1 text-[9px] font-mono rounded border transition-colors ${
              deck.killHigh
                ? 'bg-rose-500/25 border-rose-500 text-rose-200'
                : 'bg-[#101319] border-[#282E3A] text-zinc-500 hover:text-zinc-300'
            }`}
            title="Kill High Frequencies"
          >
            K
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <RotaryKnob
            label="MID"
            value={deck.eqMid}
            size={38}
            accentColor={accentColor}
            onChange={(eqMid) => onChange({ eqMid })}
          />
          <button
            type="button"
            onClick={() => onChange({ killMid: !deck.killMid })}
            className={`px-1.5 py-1 text-[9px] font-mono rounded border transition-colors ${
              deck.killMid
                ? 'bg-rose-500/25 border-rose-500 text-rose-200'
                : 'bg-[#101319] border-[#282E3A] text-zinc-500 hover:text-zinc-300'
            }`}
            title="Kill Mid Frequencies"
          >
            K
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <RotaryKnob
            label="LOW"
            value={deck.eqLow}
            size={38}
            accentColor={accentColor}
            onChange={(eqLow) => onChange({ eqLow })}
          />
          <button
            type="button"
            onClick={() => onChange({ killLow: !deck.killLow })}
            className={`px-1.5 py-1 text-[9px] font-mono rounded border transition-colors ${
              deck.killLow
                ? 'bg-rose-500/25 border-rose-500 text-rose-200'
                : 'bg-[#101319] border-[#282E3A] text-zinc-500 hover:text-zinc-300'
            }`}
            title="Kill Low Frequencies"
          >
            K
          </button>
        </div>
      </div>

      {/* Bipolar Color Filter + FX Send */}
      <div className="flex items-center justify-center gap-2 border-t border-[#222732] pt-2 w-full">
        <RotaryKnob
          label="FILTER"
          value={deck.filter}
          size={40}
          accentColor={Math.abs(deck.filter) > 0.04 ? '#10B981' : accentColor}
          onChange={(filter) => onChange({ filter })}
          formatValue={(v) =>
            Math.abs(v) < 0.04
              ? 'OFF'
              : v < 0
              ? `LPF ${Math.round((1 + v) * 100)}%`
              : `HPF ${Math.round(v * 100)}%`
          }
        />
        <RotaryKnob
          label="FX"
          value={deck.fxSend}
          min={0}
          max={1}
          defaultValue={0}
          bipolar={false}
          size={36}
          accentColor="#A855F7"
          onChange={(fxSend) => onChange({ fxSend })}
        />
      </div>

      {/* PFL Cue Button */}
      <button
        type="button"
        onClick={() => onChange({ pflCue: !deck.pflCue })}
        className={`w-full py-1.5 px-2 rounded border text-[10px] font-semibold flex items-center justify-center gap-1.5 transition-colors ${
          deck.pflCue
            ? 'bg-amber-500/20 border-amber-400 text-amber-200'
            : 'bg-[#101319] border-[#282E3A] text-zinc-400 hover:text-zinc-200'
        }`}
      >
        <Headphones className="w-3 h-3" />
        CUE
      </button>

      {/* Channel Volume Fader */}
      <div className="flex flex-col items-center gap-1 pt-1">
        <div className="relative h-[126px] w-9 flex items-center justify-center bg-[#0B0D11] border border-[#222731] rounded">
          {/* Fader rail marks */}
          <div className="absolute inset-y-2 left-1.5 right-1.5 flex flex-col justify-between pointer-events-none">
            {[0, 1, 2, 3, 4, 5].map((tick) => (
              <div key={tick} className="w-full h-px bg-[#262C37]" />
            ))}
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={deck.volume}
            onChange={(e) => onChange({ volume: parseFloat(e.target.value) })}
            aria-label={`Deck ${deck.id} Channel Fader`}
            className="w-[110px] -rotate-90 dj-fader dj-fader-horizontal z-10"
          />
        </div>
        <span className="text-[10px] font-mono text-zinc-400">
          {Math.round(deck.volume * 100)}
        </span>
      </div>
    </div>
  );
};

export const MixerSection: React.FC<MixerSectionProps> = ({
  deckA,
  deckB,
  mixer,
  telemetry,
  onUpdateDeck,
  onUpdateMixer,
}) => {
  const curves: { id: CrossfaderCurve; label: string }[] = [
    { id: 'smooth', label: 'Smooth' },
    { id: 'linear', label: 'Linear' },
    { id: 'cut', label: 'Cut' },
  ];

  return (
    <div className="bg-[#12151B] border border-[#262B35] rounded-lg p-3 flex flex-col gap-3">
      {/* Upper Mixer: Channel A | Center Meters & Master | Channel B */}
      <div className="grid grid-cols-[1fr_92px_1fr] gap-2 items-stretch">
        <ChannelStrip
          deck={deckA}
          accentColor="#06B6D4"
          onChange={(patch) => onUpdateDeck('A', patch)}
        />

        {/* Center Metering & Master Column */}
        <div className="flex flex-col items-center justify-between bg-[#0E1117] border border-[#222731] rounded-md py-2.5 px-1.5 gap-2">
          <RotaryKnob
            label="MASTER"
            value={mixer.masterVolume}
            min={0}
            max={1.15}
            defaultValue={0.88}
            bipolar={false}
            size={44}
            accentColor="#F4F4F5"
            onChange={(masterVolume) => onUpdateMixer({ masterVolume })}
            formatValue={(v) => `${Math.round(v * 100)}%`}
          />

          <RotaryKnob
            label="CUE MIX"
            value={mixer.cueMix}
            min={0}
            max={1}
            defaultValue={0.5}
            bipolar={false}
            size={34}
            accentColor="#F59E0B"
            onChange={(cueMix) => onUpdateMixer({ cueMix })}
          />

          {/* 4-Column VU Meter Bridge */}
          <div className="flex items-end justify-center gap-1.5 py-1">
            <VUMeter level={telemetry.deckALevel} height={138} label="A" />
            <VUMeter level={telemetry.masterLeft} height={138} label="L" />
            <VUMeter level={telemetry.masterRight} height={138} label="R" />
            <VUMeter level={telemetry.deckBLevel} height={138} label="B" />
          </div>

          <div className="flex flex-col items-center gap-1 w-full">
            <span className="text-[9px] font-medium text-zinc-500 uppercase">
              XF Curve
            </span>
            <div className="flex flex-col gap-1 w-full">
              {curves.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onUpdateMixer({ crossfaderCurve: c.id })}
                  className={`w-full py-1 text-[9px] font-medium rounded border transition-colors ${
                    mixer.crossfaderCurve === c.id
                      ? 'bg-zinc-200 text-zinc-950 border-white'
                      : 'bg-[#151820] border-[#262B35] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <ChannelStrip
          deck={deckB}
          accentColor="#F59E0B"
          onChange={(patch) => onUpdateDeck('B', patch)}
        />
      </div>

      {/* Bottom Crossfader Bay */}
      <div className="bg-[#0C0E13] border border-[#222731] rounded-md px-4 py-3 flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[10px] font-mono">
          <button
            type="button"
            onClick={() => onUpdateMixer({ crossfader: -1 })}
            className="text-cyan-400 hover:text-cyan-300 font-semibold"
          >
            DECK A
          </button>
          <button
            type="button"
            onClick={() => onUpdateMixer({ crossfader: 0 })}
            className="text-zinc-400 hover:text-white"
          >
            CENTER
          </button>
          <button
            type="button"
            onClick={() => onUpdateMixer({ crossfader: 1 })}
            className="text-amber-400 hover:text-amber-300 font-semibold"
          >
            DECK B
          </button>
        </div>

        <div className="relative py-2 flex items-center">
          <input
            type="range"
            min={-1}
            max={1}
            step={0.005}
            value={mixer.crossfader}
            onChange={(e) => onUpdateMixer({ crossfader: parseFloat(e.target.value) })}
            onDoubleClick={() => onUpdateMixer({ crossfader: 0 })}
            aria-label="Master Crossfader"
            title="Drag to mix between Deck A and Deck B (Double-click to center)"
            className="w-full dj-fader dj-fader-horizontal"
          />
        </div>
      </div>
    </div>
  );
};
