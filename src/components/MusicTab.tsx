import React, { useState } from 'react';
import {
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  Shuffle,
  SkipBack,
  SkipForward,
  Square,
  Volume2,
} from 'lucide-react';
import type { ServerStatus, SubsonicPlaylist, SubsonicSong } from '../types';

interface MusicTabProps {
  status: ServerStatus | null;
  playlists: SubsonicPlaylist[];
  tracks: SubsonicSong[];
  currentIndex: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  musicStatus: string;
  loading: boolean;
  onLoadPlaylists: () => void;
  onSelectPlaylist: (id: string) => void;
  onSearch: (q: string) => void;
  onLoadRandom: () => void;
  onPlayIndex: (index: number) => void;
  onTogglePlay: () => void;
  onStop: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (val: number) => void;
  onOpenSetupTab: () => void;
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec || 0));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export const MusicTab: React.FC<MusicTabProps> = ({
  status,
  playlists,
  tracks,
  currentIndex,
  isPlaying,
  currentTime,
  duration,
  volume,
  musicStatus,
  loading,
  onLoadPlaylists,
  onSelectPlaylist,
  onSearch,
  onLoadRandom,
  onPlayIndex,
  onTogglePlay,
  onStop,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onOpenSetupTab,
}) => {
  const [query, setQuery] = useState('');
  const [selectedPlaylist, setSelectedPlaylist] = useState('');

  const currentTrack = currentIndex >= 0 ? tracks[currentIndex] : null;
  const effectiveDuration = duration > 0 ? duration : currentTrack?.duration || 0;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(query.trim());
  };

  const handlePlaylistChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = e.target.value;
    setSelectedPlaylist(id);
    if (id) onSelectPlaylist(id);
  };

  if (status && !status.navidromeConfigured) {
    return (
      <section
        className="flex flex-col items-center justify-center rounded-2xl border px-6 py-16 text-center"
        style={{
          backgroundColor: 'var(--db-surface)',
          borderColor: 'var(--db-border)',
        }}
      >
        <Music className="h-10 w-10" style={{ color: 'var(--db-accent)' }} aria-hidden="true" />
        <h2 className="mt-4 text-lg font-semibold" style={{ color: 'var(--db-text)' }}>
          Navidrome non ancora configurato
        </h2>
        <p className="mt-2 max-w-md text-sm leading-relaxed" style={{ color: 'var(--db-muted)' }}>
          Per sicurezza le credenziali OpenSubsonic restano nel file .env lato server. Imposta
          NAVIDROME_URL, NAVIDROME_USER e NAVIDROME_PASS nel file .env di Termux oppure nelle
          variabili d&apos;ambiente del server.
        </p>
        <button
          type="button"
          onClick={onOpenSetupTab}
          className="mt-6 min-h-[44px] rounded-lg px-5 text-sm font-semibold cursor-pointer"
          style={{
            backgroundColor: 'var(--db-accent)',
            color: 'var(--db-accent-fg)',
          }}
        >
          Apri configurazione .env
        </button>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
      {/* Left: Controls & Player */}
      <section
        className="flex flex-col justify-between rounded-2xl border p-6 lg:col-span-5"
        style={{
          backgroundColor: 'var(--db-surface)',
          borderColor: 'var(--db-border)',
        }}
      >
        <div>
          <div className="text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
            Server Navidrome {status?.navidromeHost ? `· ${status.navidromeHost}` : ''}
          </div>
          <h2 className="mt-2 text-xl font-semibold leading-snug" style={{ color: 'var(--db-text)' }}>
            {currentTrack ? currentTrack.title : 'Pronto per la riproduzione'}
          </h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--db-muted)' }}>
            {currentTrack
              ? `${currentTrack.artist || 'Artista sconosciuto'}${currentTrack.album ? ` · ${currentTrack.album}` : ''}`
              : musicStatus}
          </p>
        </div>

        <div className="mt-8 space-y-5">
          {/* Seek bar */}
          <div>
            <input
              type="range"
              className="db-slider w-full"
              min={0}
              max={Math.max(1, Math.floor(effectiveDuration))}
              value={Math.min(Math.floor(currentTime), Math.floor(effectiveDuration || 1))}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Posizione brano"
            />
            <div
              className="mt-2 flex items-center justify-between font-mono text-xs tabular-nums"
              style={{ color: 'var(--db-muted)' }}
            >
              <span>{fmtTime(currentTime)}</span>
              <span>{fmtTime(effectiveDuration)}</span>
            </div>
          </div>

          {/* Transport buttons */}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={onPrev}
              disabled={tracks.length === 0}
              aria-label="Brano precedente"
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            >
              <SkipBack className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={onTogglePlay}
              disabled={tracks.length === 0}
              aria-label={isPlaying ? 'Pausa' : 'Riproduci'}
              className="inline-flex min-h-[56px] min-w-[56px] items-center justify-center rounded-full disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: 'var(--db-accent)',
                color: 'var(--db-accent-fg)',
              }}
            >
              {isPlaying ? <Pause className="h-6 w-6" /> : <Play className="h-6 w-6 ml-0.5" />}
            </button>
            <button
              type="button"
              onClick={onStop}
              disabled={!currentTrack}
              aria-label="Ferma riproduzione"
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            >
              <Square className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onNext}
              disabled={tracks.length === 0}
              aria-label="Brano successivo"
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            >
              <SkipForward className="h-5 w-5" />
            </button>
          </div>

          {/* Volume */}
          <div className="flex items-center gap-3 pt-2">
            <Volume2 className="h-4 w-4 shrink-0" style={{ color: 'var(--db-muted)' }} aria-hidden="true" />
            <input
              type="range"
              className="db-slider flex-1"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              aria-label="Volume"
            />
            <span
              className="w-9 text-right font-mono text-xs tabular-nums"
              style={{ color: 'var(--db-muted)' }}
            >
              {volume}%
            </span>
          </div>
        </div>
      </section>

      {/* Right: Library, Playlists & Tracklist */}
      <section
        className="flex flex-col rounded-2xl border p-6 lg:col-span-7"
        style={{
          backgroundColor: 'var(--db-surface)',
          borderColor: 'var(--db-border)',
        }}
      >
        {/* Playlist selector */}
        <div className="flex gap-2.5">
          <select
            value={selectedPlaylist}
            onChange={handlePlaylistChange}
            aria-label="Seleziona playlist"
            className="min-h-[46px] flex-1 rounded-lg border px-3.5 text-sm"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-text)',
            }}
          >
            <option value="">Seleziona playlist...</option>
            {playlists.map((pl) => (
              <option key={pl.id} value={pl.id}>
                {pl.name} ({pl.songCount})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onLoadPlaylists}
            disabled={loading}
            aria-label="Carica playlist"
            className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center rounded-lg border cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-text)',
            }}
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Search + Random */}
        <form onSubmit={handleSearch} className="mt-3 flex gap-2.5">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
              style={{ color: 'var(--db-muted)' }}
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cerca brano o artista..."
              className="min-h-[46px] w-full rounded-lg border pl-10 pr-4 text-sm"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="min-h-[46px] rounded-lg border px-4 text-sm font-medium whitespace-nowrap cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-text)',
            }}
          >
            Cerca
          </button>
          <button
            type="button"
            onClick={onLoadRandom}
            disabled={loading}
            aria-label="Brani casuali"
            className="inline-flex min-h-[46px] min-w-[46px] items-center justify-center rounded-lg border cursor-pointer disabled:opacity-50"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-accent)',
            }}
          >
            <Shuffle className="h-4 w-4" />
          </button>
        </form>

        {/* Track list */}
        <div
          className="db-scroll mt-4 flex-1 overflow-y-auto rounded-xl border min-h-[260px] max-h-[380px]"
          style={{
            backgroundColor: 'var(--db-bg)',
            borderColor: 'var(--db-border)',
          }}
        >
          {tracks.length === 0 ? (
            <div
              className="flex h-full flex-col items-center justify-center p-8 text-center text-sm"
              style={{ color: 'var(--db-muted)' }}
            >
              <p>{musicStatus}</p>
              <button
                type="button"
                onClick={onLoadRandom}
                disabled={loading}
                className="mt-4 min-h-[42px] rounded-lg px-4 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-accent)',
                  color: 'var(--db-accent-fg)',
                }}
              >
                Carica brani casuali
              </button>
            </div>
          ) : (
            <ul className="divide-y" style={{ borderColor: 'var(--db-border)' }}>
              {tracks.map((song, idx) => {
                const active = idx === currentIndex;
                return (
                  <li key={song.id}>
                    <button
                      type="button"
                      onClick={() => onPlayIndex(idx)}
                      className="flex min-h-[52px] w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition-colors cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--db-surface)' : 'transparent',
                        color: 'var(--db-text)',
                      }}
                    >
                      <div className="min-w-0 flex-1">
                        <div
                          className="truncate text-sm font-medium"
                          style={{ color: active ? 'var(--db-accent)' : 'var(--db-text)' }}
                        >
                          {song.title}
                        </div>
                        <div className="truncate text-xs" style={{ color: 'var(--db-muted)' }}>
                          {song.artist || 'Artista sconosciuto'}
                        </div>
                      </div>
                      <span
                        className="shrink-0 font-mono text-xs tabular-nums"
                        style={{ color: 'var(--db-muted)' }}
                      >
                        {fmtTime(song.duration)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
};
