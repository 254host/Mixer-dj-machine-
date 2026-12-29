import React, { useMemo, useRef, useState } from 'react';
import { Film, FolderPlus, Music, Search, Sparkles } from 'lucide-react';
import { DeckId, MediaType, TrackItem, VisualizerPreset } from '../types/dj';

interface MediaCrateProps {
  tracks: TrackItem[];
  deckATrackId: string | null;
  deckBTrackId: string | null;
  onLoadTrack: (deckId: DeckId, trackId: string) => void;
  onAddFiles: (files: FileList, targetDeck?: DeckId) => void;
  onChangeVisualizer: (trackId: string, preset: VisualizerPreset) => void;
}

const VISUALIZER_OPTIONS: { id: VisualizerPreset; label: string }[] = [
  { id: 'neon_grid', label: 'Neon Grid' },
  { id: 'solaris_rings', label: 'Solaris Rings' },
  { id: 'cyber_pulse', label: 'Cyber Pulse' },
  { id: 'liquid_aurora', label: 'Liquid Aurora' },
  { id: 'monolith_strobe', label: 'Monolith' },
  { id: 'analog_scope', label: 'Analog Scope' },
];

function formatDur(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const MediaCrate: React.FC<MediaCrateProps> = ({
  tracks,
  deckATrackId,
  deckBTrackId,
  onLoadTrack,
  onAddFiles,
  onChangeVisualizer,
}) => {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<'all' | MediaType>('all');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tracks.filter((t) => {
      if (filterType !== 'all' && t.mediaType !== filterType) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        String(t.bpm).includes(q) ||
        t.musicalKey.toLowerCase().includes(q)
      );
    });
  }, [tracks, query, filterType]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  return (
    <section
      aria-label="Media Crate"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`bg-[#12151B] border rounded-lg p-3 flex flex-col gap-3 transition-colors ${
        isDragOver ? 'border-cyan-400 bg-cyan-950/15' : 'border-[#262B35]'
      }`}
    >
      {/* Crate Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 flex-wrap">
          <h2 className="text-sm font-semibold text-zinc-100 tracking-wide">
            Media Crate
          </h2>
          <span className="text-xs text-zinc-500">
            {tracks.length} tracks · Drop MP3, WAV, MP4, WebM anywhere here
          </span>

          {/* Segmented Type Filter */}
          <div className="flex items-center gap-1 p-0.5 bg-[#0B0D11] border border-[#222731] rounded-md">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'av', label: 'AV Stems' },
                { id: 'audio', label: 'Audio' },
                { id: 'video', label: 'Video' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                  filterType === tab.id
                    ? 'bg-zinc-200 text-zinc-950'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search title, BPM, key…"
              className="pl-8 pr-3 py-1.5 text-xs bg-[#0B0D11] border border-[#262B35] rounded-md text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-cyan-500 w-52"
            />
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="audio/*,video/*,.mp3,.wav,.ogg,.flac,.m4a,.mp4,.webm,.mov"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onAddFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 text-xs font-medium rounded-md bg-[#1C212B] border border-[#323A4A] text-zinc-100 hover:border-cyan-400 flex items-center gap-1.5 whitespace-nowrap transition-colors"
          >
            <FolderPlus className="w-3.5 h-3.5 text-cyan-400" />
            Import Songs / Videos
          </button>
        </div>
      </div>

      {/* Track Table */}
      <div className="overflow-x-auto max-h-[250px] overflow-y-auto border border-[#222731] rounded-md bg-[#0B0D11]">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 bg-[#141820] border-b border-[#232833] text-[11px] font-medium text-zinc-400 z-10">
            <tr>
              <th className="py-2 px-3">Format</th>
              <th className="py-2 px-3">Track / Artist</th>
              <th className="py-2 px-3">Visual Engine</th>
              <th className="py-2 px-3 text-right">BPM</th>
              <th className="py-2 px-3 text-right">Key</th>
              <th className="py-2 px-3 text-right">Length</th>
              <th className="py-2 px-3 text-right">Load Deck</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#1A1F28] text-xs">
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-8 text-center text-zinc-500">
                  No matching tracks in Crate. Import local audio or video files to start mixing.
                </td>
              </tr>
            ) : (
              filtered.map((track) => {
                const onA = deckATrackId === track.id;
                const onB = deckBTrackId === track.id;
                return (
                  <tr
                    key={track.id}
                    className={`hover:bg-[#141922] transition-colors ${
                      onA || onB ? 'bg-[#121821]' : ''
                    }`}
                  >
                    <td className="py-2 px-3 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-zinc-300">
                        {track.mediaType === 'video' ? (
                          <Film className="w-3.5 h-3.5 text-amber-400" />
                        ) : track.mediaType === 'av' ? (
                          <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
                        ) : (
                          <Music className="w-3.5 h-3.5 text-emerald-400" />
                        )}
                        {track.mediaType.toUpperCase()}
                      </span>
                    </td>
                    <td className="py-2 px-3 max-w-[260px]">
                      <div className="font-medium text-zinc-100 truncate">
                        {track.title}
                      </div>
                      <div className="text-[11px] text-zinc-500 truncate">
                        {track.artist}
                      </div>
                    </td>
                    <td className="py-2 px-3">
                      {track.mediaType === 'video' ? (
                        <span className="text-[11px] text-zinc-400">Native Video Stream</span>
                      ) : (
                        <select
                          value={track.visualizerPreset}
                          onChange={(e) =>
                            onChangeVisualizer(
                              track.id,
                              e.target.value as VisualizerPreset
                            )
                          }
                          className="bg-[#151922] border border-[#262C37] rounded px-2 py-1 text-[11px] text-zinc-300 focus:outline-none focus:border-cyan-500"
                        >
                          {VISUALIZER_OPTIONS.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-zinc-200">
                      {track.bpm.toFixed(1)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-zinc-400">
                      {track.musicalKey}
                    </td>
                    <td className="py-2 px-3 text-right font-mono text-zinc-400">
                      {formatDur(track.duration)}
                    </td>
                    <td className="py-2 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onLoadTrack('A', track.id)}
                          className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold border transition-colors ${
                            onA
                              ? 'bg-cyan-500 text-zinc-950 border-cyan-400'
                              : 'bg-[#171C24] border-[#2A313E] text-cyan-300 hover:border-cyan-400'
                          }`}
                        >
                          {onA ? 'ON A' : 'LOAD A'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onLoadTrack('B', track.id)}
                          className={`px-2.5 py-1 rounded text-[11px] font-mono font-semibold border transition-colors ${
                            onB
                              ? 'bg-amber-500 text-zinc-950 border-amber-400'
                              : 'bg-[#171C24] border-[#2A313E] text-amber-300 hover:border-amber-400'
                          }`}
                        >
                          {onB ? 'ON B' : 'LOAD B'}
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
