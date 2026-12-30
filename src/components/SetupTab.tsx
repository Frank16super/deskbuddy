import React, { useState } from 'react';
import { Check, Copy, Download, Trash2, Upload } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import type { CustomAvatarAssets, MoodState, ServerStatus } from '../types';

interface SetupTabProps {
  status: ServerStatus | null;
  customAssets: CustomAvatarAssets;
  onUpdateAvatarAsset: (mood: MoodState, dataUrl: string | null) => void;
  onNotify: (msg: string) => void;
}

const ENV_TEMPLATE = `# Desk Buddy Hub — File .env privato (NON committare su git)
GEMINI_API_KEY=la_tua_gemini_api_key
NAVIDROME_URL=http://music.tuoserver.it
NAVIDROME_USER=il_tuo_utente
NAVIDROME_PASS=la_tua_password
# Abilita lettura sensori extra /sys/class/thermal e Adreno tramite su su SM-P613
ALLOW_ROOT_SENSORS=true
PORT=3000`;

const TERMUX_SCRIPT = `#!/data/data/com.termux/files/usr/bin/bash
# Avvio Desk Buddy Hub su Samsung Galaxy Tab S6 Lite (SM-P613 / gta4xlveu)
# Richiede: pkg install nodejs git termux-api
set -e

termux-wake-lock || true
cd "$HOME/desk-buddy-hub"

if [ ! -f .env ]; then
  echo "Crea prima il file .env a partire da .env.example"
  exit 1
fi

export NODE_ENV=production
if [ ! -d dist ]; then
  npm run build
fi

echo "Avvio Desk Buddy Hub su http://127.0.0.1:3000 ..."
node server.ts &
SERVER_PID=$!
sleep 2

# Apre l'interfaccia nel browser (poi usa Menu -> Installa app per modalita standalone)
am start -a android.intent.action.VIEW -d "http://127.0.0.1:3000" >/dev/null 2>&1 || true

wait $SERVER_PID`;

const BOOT_SCRIPT = `# ~/.termux/boot/start-desk-buddy.sh
# Installa l'app "Termux:Boot" (F-Droid) e disabilita ottimizzazione batteria per Termux
#!/data/data/com.termux/files/usr/bin/sh
termux-wake-lock
cd "$HOME/desk-buddy-hub" && ./start-termux.sh >> "$HOME/desk-buddy.log" 2>&1 &`;

const AVATAR_SLOTS: Array<{ mood: MoodState; label: string; hint: string }> = [
  { mood: 'cool', label: 'Stato Cool', hint: 'Sotto 55°C' },
  { mood: 'warm', label: 'Stato Warm', hint: 'Tra 55°C e 74°C' },
  { mood: 'hot', label: 'Stato Hot', hint: '75°C o oltre' },
];

export const SetupTab: React.FC<SetupTabProps> = ({
  status,
  customAssets,
  onUpdateAvatarAsset,
  onNotify,
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1800);
      onNotify('Copiato negli appunti.');
    } catch {
      onNotify('Impossibile copiare automaticamente.');
    }
  };

  const downloadFile = (filename: string, content: string) => {
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileUpload = (mood: MoodState, file: File | undefined) => {
    if (!file) return;
    if (!['image/png', 'image/gif', 'image/webp', 'image/jpeg'].includes(file.type)) {
      onNotify('Formato non supportato: usa PNG, GIF, JPG o WebP.');
      return;
    }
    if (file.size > 1_500_000) {
      onNotify('File troppo grande (max 1.5 MB per avatar).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onUpdateAvatarAsset(mood, reader.result);
        onNotify(`Avatar "${mood}" aggiornato.`);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      {/* Top status & PWA install */}
      <section
        className="flex flex-col justify-between gap-5 rounded-2xl border p-6 sm:flex-row sm:items-center"
        style={{
          backgroundColor: 'var(--db-surface)',
          borderColor: 'var(--db-border)',
        }}
      >
        <div>
          <h2 className="text-lg font-semibold" style={{ color: 'var(--db-text)' }}>
            Galaxy Tab S6 Lite (SM-P613 · DerpFest)
          </h2>
          <p className="mt-1 text-sm" style={{ color: 'var(--db-muted)' }}>
            Installabile come app standalone (PWA) o avviabile in locale su Termux con root e sensori
            kernel /sys/class/thermal + Adreno KGSL.
          </p>
          <div
            className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"
            style={{ color: 'var(--db-muted)' }}
          >
            <span>Ideato da Francesco Fontana</span>
            <span aria-hidden="true">·</span>
            <span>Gemini API: {status?.geminiConfigured ? 'Configurata' : 'Non impostata'}</span>
            <span aria-hidden="true">·</span>
            <span>Navidrome: {status?.navidromeConfigured ? 'Configurato' : 'Non impostato'}</span>
            <span aria-hidden="true">·</span>
            <span>
              Sensori hardware: {status?.sensorsAvailable ? 'Disponibili' : 'Solo CPU/RAM'}
            </span>
          </div>
        </div>
        <div className="shrink-0">
          <PWAInstallButton />
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* .env template */}
        <section
          className="flex flex-col rounded-2xl border p-6"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--db-text)' }}>
                1. File .env separato
              </h3>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--db-muted)' }}>
                Tutte le chiavi e password restano esclusivamente sul server in un file .env escluso
                da git (.gitignore). Ricorda di cambiare la password che era scritta nello script
                Python originale.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => copyText('env', ENV_TEMPLATE)}
                aria-label="Copia template .env"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-bg)',
                  borderColor: 'var(--db-border)',
                  color: 'var(--db-text)',
                }}
              >
                {copiedId === 'env' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => downloadFile('.env.example', ENV_TEMPLATE)}
                aria-label="Scarica .env.example"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-bg)',
                  borderColor: 'var(--db-border)',
                  color: 'var(--db-text)',
                }}
              >
                <Download className="h-4 w-4" />
              </button>
            </div>
          </div>
          <pre
            className="db-scroll mt-4 flex-1 overflow-x-auto rounded-xl border p-4 font-mono text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-text)',
            }}
          >
            {ENV_TEMPLATE}
          </pre>
        </section>

        {/* Termux start script */}
        <section
          className="flex flex-col rounded-2xl border p-6"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--db-text)' }}>
                2. Avvio locale via Termux
              </h3>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--db-muted)' }}>
                Concede i permessi root (su) solo in lettura sui nodi /sys/class/thermal,
                kgsl-3d0 e batteria quando ALLOW_ROOT_SENSORS=true.
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => copyText('termux', TERMUX_SCRIPT)}
                aria-label="Copia script start-termux.sh"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-bg)',
                  borderColor: 'var(--db-border)',
                  color: 'var(--db-text)',
                }}
              >
                {copiedId === 'termux' ? (
                  <Check className="h-4 w-4" />
                ) : (
                  <Copy className="h-4 w-4" />
                )}
              </button>
              <button
                type="button"
                onClick={() => downloadFile('start-termux.sh', TERMUX_SCRIPT)}
                aria-label="Scarica start-termux.sh"
                className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-bg)',
                  borderColor: 'var(--db-border)',
                  color: 'var(--db-text)',
                }}
              >
                <Download className="h-4 w-4" />
              </button>
            </div>
          </div>
          <pre
            className="db-scroll mt-4 flex-1 overflow-x-auto rounded-xl border p-4 font-mono text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-text)',
            }}
          >
            {TERMUX_SCRIPT}
          </pre>
        </section>

        {/* Auto-start & APK notes */}
        <section
          className="rounded-2xl border p-6"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-semibold" style={{ color: 'var(--db-text)' }}>
                3. Avvio automatico e APK
              </h3>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--db-muted)' }}>
                Puoi usare Termux:Boot per avviare il server all&apos;accensione del tablet, oppure
                trasformare l&apos;app in APK con PWABuilder o Bubblewrap (TWA).
              </p>
            </div>
            <button
              type="button"
              onClick={() => copyText('boot', BOOT_SCRIPT)}
              aria-label="Copia script Termux Boot"
              className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border cursor-pointer"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            >
              {copiedId === 'boot' ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            </button>
          </div>
          <pre
            className="db-scroll mt-4 overflow-x-auto rounded-xl border p-4 font-mono text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-text)',
            }}
          >
            {BOOT_SCRIPT}
          </pre>
          <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--db-muted)' }}>
            Per un vero .apk senza Play Store: carica l&apos;URL pubblico o HTTPS della PWA su
            pwabuilder.com e scarica il pacchetto Android TWA firmato, oppure usa Bromite/Chrome
            «Aggiungi a schermata Home» direttamente su DerpFest.
          </p>
        </section>

        {/* Custom avatar uploader (matching assets/cool.gif, warm.gif, hot.gif) */}
        <section
          className="rounded-2xl border p-6"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
          }}
        >
          <h3 className="text-base font-semibold" style={{ color: 'var(--db-text)' }}>
            4. Avatar personalizzati (PNG / GIF)
          </h3>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--db-muted)' }}>
            Sostituisci la mascotte vettoriale con le tue immagini o GIF per i tre stati termici
            (salvate in locale nel browser del tablet).
          </p>

          <div className="mt-4 space-y-3">
            {AVATAR_SLOTS.map(({ mood, label, hint }) => {
              const hasCustom = Boolean(customAssets[mood]);
              return (
                <div
                  key={mood}
                  className="flex items-center justify-between gap-3 rounded-xl border px-4 py-3"
                  style={{
                    backgroundColor: 'var(--db-bg)',
                    borderColor: 'var(--db-border)',
                  }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {hasCustom ? (
                      <img
                        src={customAssets[mood]}
                        alt={label}
                        className="h-10 w-10 shrink-0 rounded-lg object-contain"
                      />
                    ) : (
                      <div
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-xs font-mono"
                        style={{
                          borderColor: 'var(--db-border)',
                          color: 'var(--db-muted)',
                        }}
                      >
                        SVG
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-sm font-medium" style={{ color: 'var(--db-text)' }}>
                        {label}
                      </div>
                      <div className="text-xs" style={{ color: 'var(--db-muted)' }}>
                        {hint}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <label
                      className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 text-xs font-medium whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--db-surface)',
                        borderColor: 'var(--db-border)',
                        color: 'var(--db-text)',
                      }}
                    >
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Carica</span>
                      <input
                        type="file"
                        accept="image/png,image/gif,image/webp,image/jpeg"
                        className="hidden"
                        onChange={(e) => {
                          handleFileUpload(mood, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>
                    {hasCustom && (
                      <button
                        type="button"
                        onClick={() => onUpdateAvatarAsset(mood, null)}
                        aria-label={`Ripristina avatar ${label}`}
                        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border cursor-pointer"
                        style={{
                          backgroundColor: 'var(--db-surface)',
                          borderColor: 'var(--db-border)',
                          color: 'var(--db-hot)',
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};
