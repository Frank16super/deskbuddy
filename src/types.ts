export type TabId = 'overview' | 'deck' | 'music' | 'setup';

export type MoodState = 'cool' | 'warm' | 'hot';

export type KitsuneAnimation = 'idle' | 'wave' | 'dance' | 'spin';

export interface ThemePalette {
  bg: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
}

export interface ServerStatus {
  geminiConfigured: boolean;
  navidromeConfigured: boolean;
  navidromeHost: string | null;
  platform: string;
  arch: string;
  hostname: string;
  isTermux: boolean;
  rootSensorsEnabled: boolean;
  sensorsAvailable: boolean;
}

export interface HwStats {
  cpuPercent: number;
  cpuTemp: number | null;
  ramPercent: number;
  ramUsedGb: number;
  ramTotalGb: number;
  gpuLoad: number | null;
  gpuTemp: number | null;
  batteryLevel: number | null;
  batteryTemp: number | null;
  batteryStatus: string | null;
  uptimeSeconds: number;
  cores: number;
  platform: string;
  isTermux: boolean;
  timestamp: number;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  text: string;
  timestamp: number;
}

export interface DeckButton {
  id: string;
  label: string;
  type: 'url' | 'cmd';
  value: string;
}

export interface SubsonicPlaylist {
  id: string;
  name: string;
  songCount: number;
  duration: number;
}

export interface SubsonicSong {
  id: string;
  title: string;
  artist: string;
  album: string;
  duration: number;
}

export type CustomAvatarAssets = Partial<Record<MoodState, string>>;
