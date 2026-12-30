import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DeckTab } from './components/DeckTab';
import { MusicTab } from './components/MusicTab';
import { OverviewTab } from './components/OverviewTab';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SetupTab } from './components/SetupTab';
import { ThemePopover } from './components/ThemePopover';
import { applyThemeToRoot, DEFAULT_DECK_BUTTONS, PRESET_THEMES } from './themes';
import type {
  ChatMessage,
  CustomAvatarAssets,
  DeckButton,
  HwStats,
  MoodState,
  ServerStatus,
  SubsonicPlaylist,
  SubsonicSong,
  TabId,
  ThemePalette,
} from './types';

const STORAGE_KEYS = {
  theme: 'desk_buddy_theme_v1',
  deck: 'desk_buddy_deck_v1',
  avatars: 'desk_buddy_avatars_v1',
  tab: 'desk_buddy_tab_v1',
};

const NAV_ITEMS: Array<{ id: TabId; label: string }> = [
  { id: 'overview', label: 'Panoramica' },
  { id: 'deck', label: 'Stream Deck' },
  { id: 'music', label: 'Musica' },
  { id: 'setup', label: 'Tablet Setup' },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.tab) as TabId | null;
      if (saved && ['overview', 'deck', 'music', 'setup'].includes(saved)) return saved;
    } catch {
      // ignore
    }
    return 'overview';
  });

  const [themeState, setThemeState] = useState<{ name: string; colors: ThemePalette }>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.theme);
      if (raw) {
        const parsed = JSON.parse(raw) as { name?: string; colors?: ThemePalette };
        if (parsed.colors?.bg && parsed.colors?.accent) {
          return { name: parsed.name || 'Custom', colors: parsed.colors };
        }
      }
    } catch {
      // ignore
    }
    return { name: 'Nord Matte', colors: PRESET_THEMES['Nord Matte'] };
  });

  const [deckButtons, setDeckButtons] = useState<DeckButton[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.deck);
      if (raw) {
        const parsed = JSON.parse(raw) as DeckButton[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_DECK_BUTTONS;
  });

  const [customAssets, setCustomAssets] = useState<CustomAvatarAssets>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.avatars);
      if (raw) return JSON.parse(raw) as CustomAvatarAssets;
    } catch {
      // ignore
    }
    return {};
  });

  const [status, setStatus] = useState<ServerStatus | null>(null);
  const [stats, setStats] = useState<HwStats | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);

  const audioRef = useRef<HTMLAudioElement>(null);
  const [playlists, setPlaylists] = useState<SubsonicPlaylist[]>([]);
  const [tracks, setTracks] = useState<SubsonicSong[]>([]);
  const [currentIndex, setCurrentIndex] = useState(-1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(70);
  const [musicStatus, setMusicStatus] = useState('Seleziona una playlist o cerca un brano.');
  const [musicLoading, setMusicLoading] = useState(false);

  const [toast, setToast] = useState<string | null>(null);
  const notify = useCallback((msg: string) => setToast(msg), []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.tab, activeTab);
    } catch {
      // ignore
    }
  }, [activeTab]);

  useEffect(() => {
    applyThemeToRoot(themeState.colors);
    try {
      localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(themeState));
    } catch {
      // ignore
    }
  }, [themeState]);

  const handleSaveDeck = (next: DeckButton[]) => {
    setDeckButtons(next);
    try {
      localStorage.setItem(STORAGE_KEYS.deck, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleUpdateAvatarAsset = (mood: MoodState, dataUrl: string | null) => {
    setCustomAssets((prev) => {
      const next = { ...prev };
      if (dataUrl) next[mood] = dataUrl;
      else delete next[mood];
      try {
        localStorage.setItem(STORAGE_KEYS.avatars, JSON.stringify(next));
      } catch {
        notify("Spazio locale insufficiente per salvare l'immagine.");
      }
      return next;
    });
  };

  useEffect(() => {
    fetch('/api/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: ServerStatus | null) => {
        if (data) setStatus(data);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let active = true;
    const poll = async () => {
      try {
        const res = await fetch('/api/stats');
        if (!res.ok) return;
        const data = (await res.json()) as HwStats;
        if (active) setStats(data);
      } catch {
        // ignore transient errors
      }
    };
    poll();
    const id = setInterval(poll, 2500);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  const mood: MoodState = useMemo(() => {
    const maxTemp = Math.max(stats?.cpuTemp ?? 0, stats?.gpuTemp ?? 0, stats?.batteryTemp ?? 0);
    if (maxTemp >= 75) return 'hot';
    if (maxTemp >= 55) return 'warm';
    return 'cool';
  }, [stats]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.volume = Math.max(0, Math.min(1, volume / 100));
    }
  }, [volume]);

  const handleSendMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
      timestamp: Date.now(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setChatLoading(true);

    const hwSummary = stats
      ? `CPU ${stats.cpuPercent}% (${stats.cpuTemp ?? 'N/D'}°C), RAM ${stats.ramPercent}% (${stats.ramUsedGb}/${stats.ramTotalGb} GB), GPU ${stats.gpuLoad ?? 'N/D'}% (${stats.gpuTemp ?? 'N/D'}°C)${
          stats.batteryLevel !== null
            ? `, Batteria ${stats.batteryLevel}% (${stats.batteryTemp ?? 'N/D'}°C)`
            : ''
        }`
      : 'non disponibile';

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, hwSummary }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok || !data.text) {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: 'error',
            text: data.error || 'Impossibile ottenere una risposta.',
            timestamp: Date.now(),
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: data.text!,
            timestamp: Date.now(),
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          text: 'Errore di rete verso il server locale.',
          timestamp: Date.now(),
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleLoadPlaylists = async () => {
    setMusicLoading(true);
    setMusicStatus('Caricamento playlist...');
    try {
      const res = await fetch('/api/navidrome/playlists');
      const data = (await res.json()) as { playlists?: SubsonicPlaylist[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Errore playlist');
      const list = data.playlists || [];
      setPlaylists(list);
      setMusicStatus(`${list.length} playlist caricate.`);
    } catch (err) {
      setMusicStatus(err instanceof Error ? err.message : 'Errore caricamento playlist');
    } finally {
      setMusicLoading(false);
    }
  };

  const handleSelectPlaylist = async (id: string) => {
    setMusicLoading(true);
    setMusicStatus('Caricamento brani playlist...');
    try {
      const res = await fetch(`/api/navidrome/playlist/${encodeURIComponent(id)}`);
      const data = (await res.json()) as { songs?: SubsonicSong[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Errore brani');
      const list = data.songs || [];
      setTracks(list);
      setCurrentIndex(-1);
      setMusicStatus(`${list.length} brani pronti.`);
    } catch (err) {
      setMusicStatus(err instanceof Error ? err.message : 'Errore brani playlist');
    } finally {
      setMusicLoading(false);
    }
  };

  const handleSearchSongs = async (q: string) => {
    setMusicLoading(true);
    setMusicStatus('Ricerca su Navidrome...');
    try {
      const res = await fetch(`/api/navidrome/search?q=${encodeURIComponent(q)}`);
      const data = (await res.json()) as { songs?: SubsonicSong[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Errore ricerca');
      const list = data.songs || [];
      setTracks(list);
      setCurrentIndex(-1);
      setMusicStatus(`${list.length} brani trovati.`);
    } catch (err) {
      setMusicStatus(err instanceof Error ? err.message : 'Errore ricerca');
    } finally {
      setMusicLoading(false);
    }
  };

  const handleLoadRandom = async () => {
    setMusicLoading(true);
    setMusicStatus('Caricamento brani casuali...');
    try {
      const res = await fetch('/api/navidrome/random?size=25');
      const data = (await res.json()) as { songs?: SubsonicSong[]; error?: string };
      if (!res.ok) throw new Error(data.error || 'Errore brani casuali');
      const list = data.songs || [];
      setTracks(list);
      setCurrentIndex(-1);
      setMusicStatus(`${list.length} brani casuali pronti.`);
    } catch (err) {
      setMusicStatus(err instanceof Error ? err.message : 'Errore brani casuali');
    } finally {
      setMusicLoading(false);
    }
  };

  const playIndex = useCallback(
    (index: number) => {
      const song = tracks[index];
      if (!song || !audioRef.current) return;
      setCurrentIndex(index);
      setCurrentTime(0);
      setDuration(song.duration || 0);
      audioRef.current.src = `/api/navidrome/stream/${encodeURIComponent(song.id)}`;
      audioRef.current
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          setIsPlaying(false);
          setMusicStatus('Impossibile riprodurre il brano dal server Navidrome.');
        });
    },
    [tracks]
  );

  const handleTogglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (currentIndex < 0 && tracks.length > 0) {
      playIndex(0);
      return;
    }
    if (audio.paused) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => undefined);
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleStop = () => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.pause();
    audio.currentTime = 0;
    setCurrentTime(0);
    setIsPlaying(false);
  };

  const handleNext = useCallback(() => {
    if (tracks.length === 0) return;
    playIndex((currentIndex + 1) % tracks.length);
  }, [tracks.length, currentIndex, playIndex]);

  const handlePrev = () => {
    if (tracks.length === 0) return;
    playIndex((currentIndex - 1 + tracks.length) % tracks.length);
  };

  const handleSeek = (sec: number) => {
    if (!audioRef.current) return;
    audioRef.current.currentTime = sec;
    setCurrentTime(sec);
  };

  const currentTrack = currentIndex >= 0 ? tracks[currentIndex] : null;

  return (
    <div
      className="flex min-h-screen flex-col transition-colors duration-200"
      style={{
        backgroundColor: 'var(--db-bg)',
        backgroundImage:
          'radial-gradient(ellipse 80% 50% at 50% -15%, color-mix(in srgb, var(--db-accent) 9%, transparent), transparent)',
        color: 'var(--db-text)',
      }}
    >
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          if (Number.isFinite(e.currentTarget.duration)) {
            setDuration(e.currentTarget.duration);
          }
        }}
        onEnded={handleNext}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
      />

      {/* Sleek 3-zone top bar */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--db-bg) 88%, transparent)',
          borderColor: 'var(--db-border)',
        }}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-4 px-4 py-3 sm:gap-8 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="text-lg font-bold tracking-tight whitespace-nowrap shrink-0 cursor-pointer"
            style={{ color: 'var(--db-text)' }}
          >
            Desk Buddy
          </button>

          <nav
            className="hidden md:flex items-center gap-7"
            aria-label="Navigazione principale"
          >
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className="min-h-[40px] border-b-2 px-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--db-accent)' : 'transparent',
                    color: active ? 'var(--db-text)' : 'var(--db-muted)',
                  }}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton compact />
            <ThemePopover
              themeName={themeState.name}
              theme={themeState.colors}
              onSelectPreset={(name) =>
                setThemeState({ name, colors: PRESET_THEMES[name] })
              }
              onSaveCustom={(colors) => setThemeState({ name: 'Custom', colors })}
            />
          </div>
        </div>
      </header>

      {/* Main viewport */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-5 pb-24 sm:px-6 md:pb-6">
        {activeTab === 'overview' && (
          <OverviewTab
            stats={stats}
            status={status}
            mood={mood}
            bgColor={themeState.colors.bg}
            customAssets={customAssets}
            messages={messages}
            chatLoading={chatLoading}
            onSendMessage={handleSendMessage}
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            onNextTrack={handleNext}
            onOpenMusicTab={() => setActiveTab('music')}
            onOpenSetupTab={() => setActiveTab('setup')}
          />
        )}

        {activeTab === 'deck' && (
          <DeckTab
            buttons={deckButtons}
            onSaveButtons={handleSaveDeck}
            onNotify={notify}
          />
        )}

        {activeTab === 'music' && (
          <MusicTab
            status={status}
            playlists={playlists}
            tracks={tracks}
            currentIndex={currentIndex}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            musicStatus={musicStatus}
            loading={musicLoading}
            onLoadPlaylists={handleLoadPlaylists}
            onSelectPlaylist={handleSelectPlaylist}
            onSearch={handleSearchSongs}
            onLoadRandom={handleLoadRandom}
            onPlayIndex={playIndex}
            onTogglePlay={handleTogglePlay}
            onStop={handleStop}
            onPrev={handlePrev}
            onNext={handleNext}
            onSeek={handleSeek}
            onVolumeChange={setVolume}
            onOpenSetupTab={() => setActiveTab('setup')}
          />
        )}

        {activeTab === 'setup' && (
          <SetupTab
            status={status}
            customAssets={customAssets}
            onUpdateAvatarAsset={handleUpdateAvatarAsset}
            onNotify={notify}
          />
        )}
      </main>

      {/* Quiet author credits footer */}
      <footer
        className="hidden border-t md:block"
        style={{ borderColor: 'var(--db-border)' }}
      >
        <div
          className="mx-auto flex max-w-[1440px] items-center justify-between px-6 py-3.5 text-xs"
          style={{ color: 'var(--db-muted)' }}
        >
          <span>© {new Date().getFullYear()} Francesco Fontana · Desk Buddy Hub</span>
          <span>Samsung Galaxy Tab S6 Lite (SM-P613) · DerpFest</span>
        </div>
      </footer>

      {/* Mobile bottom tab bar */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 grid grid-cols-4 border-t backdrop-blur-md md:hidden"
        style={{
          backgroundColor: 'color-mix(in srgb, var(--db-bg) 94%, transparent)',
          borderColor: 'var(--db-border)',
        }}
        aria-label="Navigazione mobile"
      >
        {NAV_ITEMS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className="flex min-h-[52px] items-center justify-center px-1 text-xs font-medium whitespace-nowrap cursor-pointer"
              style={{
                color: active ? 'var(--db-accent)' : 'var(--db-muted)',
              }}
            >
              {item.label === 'Tablet Setup'
                ? 'Setup'
                : item.label === 'Stream Deck'
                ? 'Deck'
                : item.label}
            </button>
          );
        })}
      </nav>

      {toast && (
        <div
          className="fixed bottom-16 right-4 z-50 max-w-sm rounded-xl border px-4 py-3 text-xs font-medium md:bottom-14"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-accent)',
            color: 'var(--db-text)',
          }}
          role="status"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
