import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Read secrets strictly from server-side environment (.env / platform secrets)
const GEMINI_API_KEY = (process.env.GEMINI_API_KEY || '').trim();
const NAVIDROME_URL_RAW = (process.env.NAVIDROME_URL || '').trim();
const NAVIDROME_USER = (process.env.NAVIDROME_USER || '').trim();
const NAVIDROME_PASS = (process.env.NAVIDROME_PASS || '').trim();
const ALLOW_ROOT_SENSORS = process.env.ALLOW_ROOT_SENSORS === 'true';

const isTermux = Boolean(
  process.env.TERMUX_VERSION ||
    (process.env.PREFIX && process.env.PREFIX.includes('com.termux'))
);

function parseNavidromeBaseUrl(): URL | null {
  if (!NAVIDROME_URL_RAW || !NAVIDROME_USER || !NAVIDROME_PASS) {
    return null;
  }
  try {
    const parsed = new URL(NAVIDROME_URL_RAW);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

const navidromeBaseUrl = parseNavidromeBaseUrl();

// Shared Gemini client using the modern @google/genai SDK
const ai = GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// ---------------- HARDWARE TELEMETRY HELPERS ----------------
interface CpuSnapshot {
  idle: number;
  total: number;
}

let prevCpuSnapshot: CpuSnapshot | null = null;

function readCpuSnapshot(): CpuSnapshot {
  const cpus = os.cpus();
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    idle += cpu.times.idle;
    total +=
      cpu.times.user +
      cpu.times.nice +
      cpu.times.sys +
      cpu.times.irq +
      cpu.times.idle;
  }
  return { idle, total };
}

function getCpuPercent(): number {
  const current = readCpuSnapshot();
  if (!prevCpuSnapshot) {
    prevCpuSnapshot = current;
    const load = os.loadavg()[0] || 0;
    const cores = Math.max(1, os.cpus().length);
    return Math.min(100, Math.max(0, Math.round((load / cores) * 100)));
  }
  const totalDelta = current.total - prevCpuSnapshot.total;
  const idleDelta = current.idle - prevCpuSnapshot.idle;
  prevCpuSnapshot = current;
  if (totalDelta <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((1 - idleDelta / totalDelta) * 100)));
}

function readTextSafe(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, 'utf8').trim();
  } catch {
    return null;
  }
}

function readRootTextSafe(filePath: string): Promise<string | null> {
  const direct = readTextSafe(filePath);
  if (direct !== null) {
    return Promise.resolve(direct);
  }
  if (!ALLOW_ROOT_SENSORS) {
    return Promise.resolve(null);
  }
  // Strict allowlist of read-only sysfs sensor paths — zero user input
  if (
    filePath.includes('..') ||
    !/^\/sys\/class\/(thermal|kgsl|power_supply|drm)\/[a-zA-Z0-9._/-]+$/.test(filePath)
  ) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    execFile('su', ['-c', `cat ${filePath}`], { timeout: 600 }, (err, stdout) => {
      if (err) {
        resolve(null);
        return;
      }
      const trimmed = stdout.trim();
      resolve(trimmed || null);
    });
  });
}

function getMemoryStats(): { percent: number; usedGb: number; totalGb: number } {
  const totalBytes = os.totalmem();
  let availBytes = os.freemem();
  const meminfo = readTextSafe('/proc/meminfo');
  if (meminfo) {
    const match = meminfo.match(/^MemAvailable:\s+(\d+)\s+kB$/m);
    if (match) {
      availBytes = Number(match[1]) * 1024;
    }
  }
  const usedBytes = Math.max(0, totalBytes - availBytes);
  const totalGb = totalBytes / 1024 ** 3;
  const usedGb = usedBytes / 1024 ** 3;
  const percent = totalBytes > 0 ? Math.round((usedBytes / totalBytes) * 100) : 0;
  return {
    percent: Math.min(100, Math.max(0, percent)),
    usedGb: Number(usedGb.toFixed(1)),
    totalGb: Number(totalGb.toFixed(1)),
  };
}

function parseTempCelsius(raw: string | null): number | null {
  if (!raw) return null;
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (num > 1000) return Number((num / 1000).toFixed(1));
  if (num > 200) return Number((num / 10).toFixed(1));
  return Number(num.toFixed(1));
}

async function getCpuTemp(): Promise<number | null> {
  try {
    const thermalRoot = '/sys/class/thermal';
    if (fs.existsSync(thermalRoot)) {
      const entries = fs.readdirSync(thermalRoot).filter((e) => e.startsWith('thermal_zone'));
      let fallbackTemp: number | null = null;
      for (const entry of entries.slice(0, 24)) {
        const typeStr = (readTextSafe(path.join(thermalRoot, entry, 'type')) || '').toLowerCase();
        const rawTemp = await readRootTextSafe(path.join(thermalRoot, entry, 'temp'));
        const temp = parseTempCelsius(rawTemp);
        if (temp === null || temp > 130) continue;
        if (
          typeStr.includes('cpu') ||
          typeStr.includes('soc') ||
          typeStr.includes('x86_pkg') ||
          typeStr.includes('k10temp') ||
          typeStr.includes('tsens') ||
          typeStr.includes('ap_')
        ) {
          return temp;
        }
        if (fallbackTemp === null) {
          fallbackTemp = temp;
        }
      }
      if (fallbackTemp !== null) return fallbackTemp;
    }
  } catch {
    // Thermal sysfs not accessible
  }
  return null;
}

async function getGpuStats(): Promise<{ load: number | null; temp: number | null }> {
  let load: number | null = null;
  let temp: number | null = null;

  // Qualcomm Adreno (SM-P613 / Snapdragon 720G / gta4xlveu)
  const kgslLoadRaw = await readRootTextSafe('/sys/class/kgsl/kgsl-3d0/gpu_busy_percentage');
  if (kgslLoadRaw) {
    const parsed = parseInt(kgslLoadRaw, 10);
    if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) load = parsed;
  }
  const kgslTempRaw = await readRootTextSafe('/sys/class/kgsl/kgsl-3d0/temp');
  if (kgslTempRaw) {
    const parsedTemp = parseTempCelsius(kgslTempRaw);
    if (parsedTemp !== null && parsedTemp <= 130) temp = parsedTemp;
  }

  // Desktop Linux AMD/DRM fallback (from user's Nobara script)
  if (load === null || temp === null) {
    try {
      const drmRoot = '/sys/class/drm';
      if (fs.existsSync(drmRoot)) {
        const cards = fs.readdirSync(drmRoot).filter((d) => /^card\d+$/.test(d));
        for (const card of cards) {
          if (load === null) {
            const busyRaw = readTextSafe(path.join(drmRoot, card, 'device', 'gpu_busy_percent'));
            if (busyRaw) {
              const parsed = parseInt(busyRaw, 10);
              if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 100) load = parsed;
            }
          }
          if (temp === null) {
            const hwmonDir = path.join(drmRoot, card, 'device', 'hwmon');
            if (fs.existsSync(hwmonDir)) {
              for (const hw of fs.readdirSync(hwmonDir)) {
                const tRaw = readTextSafe(path.join(hwmonDir, hw, 'temp1_input'));
                const parsedT = parseTempCelsius(tRaw);
                if (parsedT !== null && parsedT <= 130) {
                  temp = parsedT;
                  break;
                }
              }
            }
          }
        }
      }
    } catch {
      // DRM sysfs not accessible
    }
  }

  return { load, temp };
}

async function getBatteryStats(): Promise<{
  level: number | null;
  temp: number | null;
  status: string | null;
}> {
  const base = '/sys/class/power_supply/battery';
  const capRaw = await readRootTextSafe(`${base}/capacity`);
  const tempRaw = await readRootTextSafe(`${base}/temp`);
  const statusRaw = await readRootTextSafe(`${base}/status`);

  const level = capRaw !== null && Number.isFinite(Number(capRaw)) ? Number(capRaw) : null;
  const temp = parseTempCelsius(tempRaw);
  return {
    level: level !== null && level >= 0 && level <= 100 ? level : null,
    temp: temp !== null && temp <= 90 ? temp : null,
    status: statusRaw || null,
  };
}

// ---------------- NAVIDROME / OPENSUBSONIC CLIENT ----------------
function buildSubsonicParams(extra?: Record<string, string | number>): URLSearchParams {
  const salt = crypto.randomBytes(6).toString('hex');
  const token = crypto.createHash('md5').update(NAVIDROME_PASS + salt).digest('hex');
  const params = new URLSearchParams({
    u: NAVIDROME_USER,
    t: token,
    s: salt,
    v: '1.16.1',
    c: 'DeskBuddyHub',
    f: 'json',
  });
  if (extra) {
    for (const [k, v] of Object.entries(extra)) {
      params.set(k, String(v));
    }
  }
  return params;
}

interface SubsonicSong {
  id: string;
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
}

interface SubsonicPlaylist {
  id: string;
  name?: string;
  songCount?: number;
  duration?: number;
}

async function subsonicGet<T>(endpoint: string, extra?: Record<string, string | number>): Promise<T> {
  if (!navidromeBaseUrl) {
    throw new Error('Navidrome non configurato nel file .env del server.');
  }
  const url = new URL(`/rest/${endpoint}`, navidromeBaseUrl);
  url.search = buildSubsonicParams(extra).toString();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(url.toString(), { signal: controller.signal });
    if (!response.ok) {
      throw new Error(`Risposta HTTP ${response.status} dal server Navidrome.`);
    }
    const json = (await response.json()) as {
      'subsonic-response'?: { status?: string; error?: { message?: string } } & T;
    };
    const body = json['subsonic-response'];
    if (!body || body.status !== 'ok') {
      throw new Error(body?.error?.message || 'Errore risposta OpenSubsonic.');
    }
    return body;
  } finally {
    clearTimeout(timer);
  }
}

const VALID_ID_RE = /^[a-zA-Z0-9._-]{1,128}$/;

function sanitizeSong(s: SubsonicSong) {
  return {
    id: String(s.id),
    title: String(s.title || 'Sconosciuto'),
    artist: String(s.artist || ''),
    album: String(s.album || ''),
    duration: typeof s.duration === 'number' ? s.duration : 0,
  };
}

// ---------------- EXPRESS APP ----------------
const app = express();
app.use(express.json({ limit: '100kb' }));

// Status flags only (never expose keys, passwords, or full URLs)
app.get('/api/status', async (_req: Request, res: Response) => {
  const cpuTemp = await getCpuTemp();
  const gpu = await getGpuStats();
  const battery = await getBatteryStats();
  res.json({
    geminiConfigured: Boolean(ai),
    navidromeConfigured: Boolean(navidromeBaseUrl),
    navidromeHost: navidromeBaseUrl ? navidromeBaseUrl.hostname : null,
    platform: os.platform(),
    arch: os.arch(),
    hostname: os.hostname(),
    isTermux,
    rootSensorsEnabled: ALLOW_ROOT_SENSORS,
    sensorsAvailable:
      cpuTemp !== null || gpu.temp !== null || gpu.load !== null || battery.level !== null,
  });
});

// Live hardware metrics
app.get('/api/stats', async (_req: Request, res: Response) => {
  const cpuPercent = getCpuPercent();
  const memory = getMemoryStats();
  const [cpuTemp, gpu, battery] = await Promise.all([
    getCpuTemp(),
    getGpuStats(),
    getBatteryStats(),
  ]);

  res.json({
    cpuPercent,
    cpuTemp,
    ramPercent: memory.percent,
    ramUsedGb: memory.usedGb,
    ramTotalGb: memory.totalGb,
    gpuLoad: gpu.load,
    gpuTemp: gpu.temp,
    batteryLevel: battery.level,
    batteryTemp: battery.temp,
    batteryStatus: battery.status,
    uptimeSeconds: Math.floor(os.uptime()),
    cores: os.cpus().length,
    platform: os.platform(),
    isTermux,
    timestamp: Date.now(),
  });
});

// Gemini AI Desk Buddy chat via server-side Interactions API
app.post('/api/chat', async (req: Request, res: Response) => {
  if (!ai) {
    res.status(503).json({
      error:
        'GEMINI_API_KEY non configurata sul server. Impostala in Settings > Secrets o nel file .env locale su Termux.',
    });
    return;
  }

  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
  const hwSummary =
    typeof req.body?.hwSummary === 'string' ? req.body.hwSummary.slice(0, 400) : 'N/A';

  if (!message) {
    res.status(400).json({ error: 'Inserisci un messaggio valido.' });
    return;
  }
  if (message.length > 2000) {
    res.status(400).json({ error: 'Messaggio troppo lungo (max 2000 caratteri).' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: [
        'Sei Desk Buddy, un assistente da scrivania conciso, pratico e amichevole che gira su un tablet Samsung Galaxy Tab S6 Lite (SM-P613, lineage_gta4xlveu) con ROM DerpFest, permessi di root (Magisk/Zygisk) e Termux.',
        `Stato hardware attuale: ${hwSummary}.`,
        'Rispondi sempre in italiano in modo chiaro e sintetico (2-4 frasi), senza formattazione HTML.',
      ].join(' '),
      input: message,
      store: false,
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Nessuna risposta testuale ricevuta dal modello.' });
      return;
    }
    res.json({ text });
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'Errore interno Gemini API';
    res.status(502).json({ error: `Errore Gemini API: ${detail}` });
  }
});

// Navidrome proxy routes
app.get('/api/navidrome/playlists', async (_req: Request, res: Response) => {
  try {
    const data = await subsonicGet<{ playlists?: { playlist?: SubsonicPlaylist[] } }>('getPlaylists');
    const playlists = (data.playlists?.playlist || []).map((pl) => ({
      id: String(pl.id),
      name: String(pl.name || 'Playlist'),
      songCount: typeof pl.songCount === 'number' ? pl.songCount : 0,
      duration: typeof pl.duration === 'number' ? pl.duration : 0,
    }));
    res.json({ playlists });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore caricamento playlist';
    res.status(navidromeBaseUrl ? 502 : 503).json({ error: message });
  }
});

app.get('/api/navidrome/playlist/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id || '');
  if (!VALID_ID_RE.test(id)) {
    res.status(400).json({ error: 'ID playlist non valido.' });
    return;
  }
  try {
    const data = await subsonicGet<{ playlist?: { entry?: SubsonicSong[] } }>('getPlaylist', { id });
    const songs = (data.playlist?.entry || []).map(sanitizeSong);
    res.json({ songs });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore caricamento brani playlist';
    res.status(navidromeBaseUrl ? 502 : 503).json({ error: message });
  }
});

app.get('/api/navidrome/search', async (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 120) : '';
  try {
    if (!q) {
      const data = await subsonicGet<{ randomSongs?: { song?: SubsonicSong[] } }>('getRandomSongs', {
        size: 25,
      });
      res.json({ songs: (data.randomSongs?.song || []).map(sanitizeSong) });
      return;
    }
    const data = await subsonicGet<{ searchResult3?: { song?: SubsonicSong[] } }>('search3', {
      query: q,
      songCount: 25,
      artistCount: 0,
      albumCount: 0,
    });
    res.json({ songs: (data.searchResult3?.song || []).map(sanitizeSong) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore ricerca Navidrome';
    res.status(navidromeBaseUrl ? 502 : 503).json({ error: message });
  }
});

app.get('/api/navidrome/random', async (req: Request, res: Response) => {
  const rawSize = Number(req.query.size || 25);
  const size = Number.isFinite(rawSize) ? Math.min(50, Math.max(1, Math.floor(rawSize))) : 25;
  try {
    const data = await subsonicGet<{ randomSongs?: { song?: SubsonicSong[] } }>('getRandomSongs', {
      size,
    });
    res.json({ songs: (data.randomSongs?.song || []).map(sanitizeSong) });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Errore brani casuali';
    res.status(navidromeBaseUrl ? 502 : 503).json({ error: message });
  }
});

// Stream audio proxy so Subsonic tokens never reach the browser
app.get('/api/navidrome/stream/:id', async (req: Request, res: Response) => {
  if (!navidromeBaseUrl) {
    res.status(503).json({ error: 'Navidrome non configurato nel file .env.' });
    return;
  }
  const id = String(req.params.id || '');
  if (!VALID_ID_RE.test(id)) {
    res.status(400).json({ error: 'ID brano non valido.' });
    return;
  }
  try {
    const streamUrl = new URL('/rest/stream', navidromeBaseUrl);
    streamUrl.search = buildSubsonicParams({ id }).toString();

    const upstreamHeaders: Record<string, string> = {};
    if (typeof req.headers.range === 'string') {
      upstreamHeaders.Range = req.headers.range;
    }

    const upstream = await fetch(streamUrl.toString(), { headers: upstreamHeaders });
    if (!upstream.ok && upstream.status !== 206) {
      res.status(502).json({ error: `Errore streaming HTTP ${upstream.status}` });
      return;
    }

    const passHeaders = ['content-type', 'content-length', 'accept-ranges', 'content-range'];
    for (const h of passHeaders) {
      const val = upstream.headers.get(h);
      if (val) res.setHeader(h, val);
    }
    res.status(upstream.status);

    if (!upstream.body) {
      res.end();
      return;
    }

    const reader = upstream.body.getReader();
    req.on('close', () => {
      reader.cancel().catch(() => undefined);
    });
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) res.write(Buffer.from(value));
    }
    res.end();
  } catch (err) {
    if (!res.headersSent) {
      const message = err instanceof Error ? err.message : 'Errore streaming audio';
      res.status(502).json({ error: message });
    } else {
      res.end();
    }
  }
});

// Safe static/dev serving
async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Desk Buddy Hub server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
