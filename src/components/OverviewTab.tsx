import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Lock,
  Pause,
  Play,
  Send,
  SkipForward,
  Unlock,
} from 'lucide-react';
import { KitsuneScene3D } from './KitsuneScene3D';
import type {
  ChatMessage,
  CustomAvatarAssets,
  HwStats,
  KitsuneAnimation,
  MoodState,
  ServerStatus,
  SubsonicSong,
} from '../types';

interface OverviewTabProps {
  stats: HwStats | null;
  status: ServerStatus | null;
  mood: MoodState;
  bgColor: string;
  customAssets: CustomAvatarAssets;
  messages: ChatMessage[];
  chatLoading: boolean;
  onSendMessage: (text: string) => void;
  currentTrack: SubsonicSong | null;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onNextTrack: () => void;
  onOpenMusicTab: () => void;
  onOpenSetupTab: () => void;
}

const QUICK_PROMPTS = [
  'Stato del tablet',
  'Consigli temperature SM-P613',
  'Script Termux al boot',
];

function formatUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h >= 24) {
    return `${Math.floor(h / 24)}g ${h % 24}h`;
  }
  return `${h}h ${m}m`;
}

export const OverviewTab: React.FC<OverviewTabProps> = ({
  stats,
  status,
  mood,
  bgColor,
  customAssets,
  messages,
  chatLoading,
  onSendMessage,
  currentTrack,
  isPlaying,
  onTogglePlay,
  onNextTrack,
  onOpenMusicTab,
  onOpenSetupTab,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [input, setInput] = useState('');
  const [activeAnim, setActiveAnim] = useState<KitsuneAnimation>('idle');
  const [showCustomImage, setShowCustomImage] = useState(false);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [wakeLockSupported] = useState(
    () => typeof navigator !== 'undefined' && 'wakeLock' in navigator
  );
  const wakeLockRef = useRef<{ release: () => Promise<void> } | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatLoading]);

  useEffect(() => {
    return () => {
      wakeLockRef.current?.release().catch(() => undefined);
    };
  }, []);

  const toggleWakeLock = async () => {
    if (!wakeLockSupported) return;
    if (wakeLockActive && wakeLockRef.current) {
      await wakeLockRef.current.release().catch(() => undefined);
      wakeLockRef.current = null;
      setWakeLockActive(false);
      return;
    }
    try {
      const sentinel = await (
        navigator as unknown as {
          wakeLock: {
            request: (
              type: string
            ) => Promise<{
              release: () => Promise<void>;
              addEventListener: (e: string, cb: () => void) => void;
            }>;
          };
        }
      ).wakeLock.request('screen');
      sentinel.addEventListener('release', () => setWakeLockActive(false));
      wakeLockRef.current = sentinel;
      setWakeLockActive(true);
    } catch {
      setWakeLockActive(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || chatLoading) return;
    onSendMessage(trimmed);
    setInput('');
  };

  const hhmm = now.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const secs = now.toLocaleTimeString('it-IT', { second: '2-digit' });
  const dateStr = now.toLocaleDateString('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  const cpuPct = stats?.cpuPercent ?? 0;
  const ramPct = stats?.ramPercent ?? 0;
  const gpuPct = stats?.gpuLoad ?? 0;
  const hasCustomMoodImg = Boolean(customAssets[mood]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-stretch">
      {/* Left 7 columns: Unobstructed 3D Kitsune-Penguin Studio Stage */}
      <div className="flex flex-col lg:col-span-7">
        {hasCustomImageVisible(showCustomImage, hasCustomMoodImg) ? (
          <div
            className="relative flex min-h-[460px] flex-1 items-center justify-center overflow-hidden rounded-2xl border p-8 lg:min-h-[580px]"
            style={{
              backgroundColor: 'var(--db-surface)',
              borderColor: 'var(--db-border)',
            }}
          >
            <img
              src={customAssets[mood]}
              alt={`Avatar personalizzato ${mood}`}
              className="max-h-[420px] max-w-full rounded-xl object-contain"
            />
            <button
              type="button"
              onClick={() => setShowCustomImage(false)}
              className="absolute bottom-4 right-4 min-h-[40px] rounded-xl border px-4 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-accent)',
              }}
            >
              Torna al 3D
            </button>
          </div>
        ) : (
          <div className="relative flex flex-1 flex-col">
            <KitsuneScene3D
              mood={mood}
              activeAnim={activeAnim}
              onChangeAnim={setActiveAnim}
              bgColor={bgColor}
            />
            {hasCustomMoodImg && (
              <button
                type="button"
                onClick={() => setShowCustomImage(true)}
                className="absolute right-16 top-4 z-10 min-h-[40px] rounded-xl border px-3 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--db-surface) 88%, transparent)',
                  borderColor: 'var(--db-border)',
                  color: 'var(--db-text)',
                }}
              >
                Avatar PNG/GIF
              </button>
            )}
          </div>
        )}
      </div>

      {/* Right 5 columns: Precision Desk Console Rail */}
      <div className="flex flex-col gap-5 lg:col-span-5">
        {/* Clock & Telemetry Panel (clean hairline divisions, zero nested cards) */}
        <section
          className="rounded-2xl border p-6"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
          }}
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-baseline gap-1.5 font-mono tabular-nums">
                <span
                  className="text-4xl font-semibold tracking-tight sm:text-5xl"
                  style={{ color: 'var(--db-text)' }}
                >
                  {hhmm}
                </span>
                <span className="text-lg font-medium" style={{ color: 'var(--db-accent)' }}>
                  {secs}
                </span>
              </div>
              <div
                className="mt-1 text-xs capitalize tracking-wide"
                style={{ color: 'var(--db-muted)' }}
              >
                {dateStr}
                <span className="mx-2" aria-hidden="true">·</span>
                {status?.isTermux ? 'Termux SM-P613' : `Host ${status?.platform ?? '...'}`}
              </div>
            </div>

            {wakeLockSupported && (
              <button
                type="button"
                onClick={toggleWakeLock}
                aria-label={wakeLockActive ? 'Disattiva blocco schermo attivo' : 'Tieni schermo acceso'}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                style={{
                  backgroundColor: wakeLockActive ? 'var(--db-accent)' : 'var(--db-bg)',
                  borderColor: wakeLockActive ? 'var(--db-accent)' : 'var(--db-border)',
                  color: wakeLockActive ? 'var(--db-accent-fg)' : 'var(--db-text)',
                }}
              >
                {wakeLockActive ? (
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>{wakeLockActive ? 'Attivo' : 'Sveglio'}</span>
              </button>
            )}
          </div>

          {/* Minimalist hairline 2x2 metric readout */}
          <div
            className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t pt-5"
            style={{ borderColor: 'var(--db-border)' }}
          >
            {/* CPU */}
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
                  CPU
                </span>
                <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--db-muted)' }}>
                  {stats?.cpuTemp !== null && stats?.cpuTemp !== undefined
                    ? `${stats.cpuTemp.toFixed(0)}°C`
                    : '—'}
                </span>
              </div>
              <div
                className="mt-0.5 font-mono text-2xl font-semibold tabular-nums"
                style={{ color: 'var(--db-text)' }}
              >
                {stats ? `${cpuPct}%` : '--'}
              </div>
              <div
                className="mt-2 h-1 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--db-bg)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${cpuPct}%`, backgroundColor: 'var(--db-accent)' }}
                />
              </div>
            </div>

            {/* RAM */}
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
                  RAM
                </span>
                <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--db-muted)' }}>
                  {stats ? `${stats.ramUsedGb.toFixed(1)}/${stats.ramTotalGb.toFixed(0)}G` : '—'}
                </span>
              </div>
              <div
                className="mt-0.5 font-mono text-2xl font-semibold tabular-nums"
                style={{ color: 'var(--db-text)' }}
              >
                {stats ? `${ramPct}%` : '--'}
              </div>
              <div
                className="mt-2 h-1 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--db-bg)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${ramPct}%`,
                    backgroundColor: ramPct > 85 ? 'var(--db-hot)' : 'var(--db-accent)',
                  }}
                />
              </div>
            </div>

            {/* GPU / SoC */}
            <div>
              <div className="flex items-baseline justify-between">
                <span className="text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
                  GPU
                </span>
                <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--db-muted)' }}>
                  {stats?.gpuTemp !== null && stats?.gpuTemp !== undefined
                    ? `${stats.gpuTemp.toFixed(0)}°C`
                    : '—'}
                </span>
              </div>
              <div
                className="mt-0.5 font-mono text-2xl font-semibold tabular-nums"
                style={{ color: 'var(--db-text)' }}
              >
                {stats?.gpuLoad !== null && stats?.gpuLoad !== undefined ? `${gpuPct}%` : 'N/D'}
              </div>
              <div
                className="mt-2 h-1 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: 'var(--db-bg)' }}
              >
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${gpuPct}%`, backgroundColor: 'var(--db-accent)' }}
                />
              </div>
            </div>

            {/* Battery or Uptime */}
            {stats?.batteryLevel !== null && stats?.batteryLevel !== undefined ? (
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
                    Batteria
                  </span>
                  <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--db-muted)' }}>
                    {stats.batteryTemp !== null ? `${stats.batteryTemp.toFixed(0)}°C` : stats.batteryStatus || '—'}
                  </span>
                </div>
                <div
                  className="mt-0.5 font-mono text-2xl font-semibold tabular-nums"
                  style={{ color: 'var(--db-text)' }}
                >
                  {stats.batteryLevel}%
                </div>
                <div
                  className="mt-2 h-1 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--db-bg)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${stats.batteryLevel}%`,
                      backgroundColor: stats.batteryLevel < 20 ? 'var(--db-hot)' : '#a3be8c',
                    }}
                  />
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
                    Uptime
                  </span>
                  <span className="font-mono text-xs tabular-nums" style={{ color: 'var(--db-muted)' }}>
                    {stats ? `${stats.cores}c` : '—'}
                  </span>
                </div>
                <div
                  className="mt-0.5 font-mono text-2xl font-semibold tabular-nums"
                  style={{ color: 'var(--db-text)' }}
                >
                  {stats ? formatUptime(stats.uptimeSeconds) : '--'}
                </div>
                <div
                  className="mt-2 h-1 w-full overflow-hidden rounded-full"
                  style={{ backgroundColor: 'var(--db-bg)' }}
                >
                  <div
                    className="h-full w-full rounded-full opacity-35"
                    style={{ backgroundColor: 'var(--db-accent)' }}
                  />
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Compact Assistente Desk Buddy */}
        <section
          className="flex flex-1 flex-col rounded-2xl border p-5"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--db-text)' }}>
              Assistente Desk Buddy
            </h2>
            {!status?.geminiConfigured && (
              <button
                type="button"
                onClick={onOpenSetupTab}
                className="text-xs font-medium underline underline-offset-2 whitespace-nowrap cursor-pointer"
                style={{ color: 'var(--db-accent)' }}
              >
                Configura .env
              </button>
            )}
          </div>

          <div
            className="db-scroll mt-3 flex-1 space-y-2.5 overflow-y-auto py-1 min-h-[140px] max-h-[210px]"
          >
            {messages.length === 0 ? (
              <div className="flex h-full flex-col justify-center gap-2.5">
                <p className="text-xs leading-relaxed" style={{ color: 'var(--db-muted)' }}>
                  Chiedi analisi hardware, comandi rapidi per Termux o appunti da scrivania.
                </p>
                <div className="flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => onSendMessage(q)}
                      disabled={chatLoading}
                      className="min-h-[36px] rounded-lg border px-3 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
                      style={{
                        backgroundColor: 'var(--db-bg)',
                        borderColor: 'var(--db-border)',
                        color: 'var(--db-text)',
                      }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className="max-w-[88%] rounded-xl px-3.5 py-2 text-xs leading-relaxed whitespace-pre-wrap"
                    style={
                      m.role === 'user'
                        ? {
                            backgroundColor: 'var(--db-accent)',
                            color: 'var(--db-accent-fg)',
                          }
                        : m.role === 'error'
                        ? {
                            backgroundColor: 'var(--db-bg)',
                            border: '1px solid var(--db-hot)',
                            color: 'var(--db-hot)',
                          }
                        : {
                            backgroundColor: 'var(--db-bg)',
                            color: 'var(--db-text)',
                          }
                    }
                  >
                    {m.text}
                  </div>
                </div>
              ))
            )}
            {chatLoading && (
              <div className="text-xs" style={{ color: 'var(--db-muted)' }}>
                Elaborazione risposta...
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          <form
            onSubmit={handleSubmit}
            className="mt-3 flex gap-2 border-t pt-3"
            style={{ borderColor: 'var(--db-border)' }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Scrivi un messaggio..."
              maxLength={2000}
              className="min-h-[42px] flex-1 rounded-xl border px-3.5 text-xs"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            />
            <button
              type="submit"
              disabled={chatLoading || !input.trim()}
              aria-label="Invia messaggio"
              className="inline-flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl transition-opacity hover:opacity-90 disabled:opacity-40 cursor-pointer"
              style={{
                backgroundColor: 'var(--db-accent)',
                color: 'var(--db-accent-fg)',
              }}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </section>

        {/* Sleek Mini Audio Bar with live equalizer bars */}
        <section
          className="flex items-center justify-between gap-3 rounded-2xl border px-5 py-3.5"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
          }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-5 items-end gap-[3px] shrink-0" aria-hidden="true">
              {[0, 0.25, 0.12].map((delay, i) => (
                <span
                  key={i}
                  className={isPlaying ? 'eq-bar w-[3px] rounded-full' : 'w-[3px] rounded-full'}
                  style={{
                    height: isPlaying ? '18px' : `${6 + i * 3}px`,
                    backgroundColor: 'var(--db-accent)',
                    animationDelay: `${delay}s`,
                    opacity: isPlaying ? 1 : 0.45,
                  }}
                />
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <div
                className="truncate text-sm font-medium"
                style={{ color: 'var(--db-text)' }}
              >
                {currentTrack ? currentTrack.title : 'Navidrome in attesa'}
              </div>
              <div className="truncate text-xs" style={{ color: 'var(--db-muted)' }}>
                {currentTrack?.artist || 'Apri il player per selezionare una playlist'}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {currentTrack && (
              <>
                <button
                  type="button"
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pausa' : 'Riproduci'}
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--db-bg)',
                    borderColor: 'var(--db-border)',
                    color: 'var(--db-text)',
                  }}
                >
                  {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  onClick={onNextTrack}
                  aria-label="Brano successivo"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border cursor-pointer"
                  style={{
                    backgroundColor: 'var(--db-bg)',
                    borderColor: 'var(--db-border)',
                    color: 'var(--db-text)',
                  }}
                >
                  <SkipForward className="h-4 w-4" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onOpenMusicTab}
              aria-label="Apri player Navidrome"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border cursor-pointer"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-accent)',
              }}
            >
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};

function hasCustomImageVisible(showCustom: boolean, hasAsset: boolean): boolean {
  return showCustom && hasAsset;
}
