import React, { useState } from 'react';
import { Download } from 'lucide-react';
import { usePWAInstall, useOnlineStatus } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-opacity hover:opacity-90 cursor-pointer"
        style={{
          backgroundColor: 'var(--db-accent)',
          color: 'var(--db-accent-fg)',
        }}
      >
        <Download className="h-4 w-4" aria-hidden="true" />
        <span>{compact ? 'Installa' : 'Installa come App'}</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
            color: 'var(--db-text)',
          }}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{compact ? 'Installa' : 'Installa su iOS'}</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Guida installazione iOS"
          >
            <div
              className="w-full max-w-sm rounded-xl border p-6"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            >
              <h3 className="text-base font-semibold">Installa su iPhone o iPad</h3>
              <p className="mt-3 text-sm leading-relaxed" style={{ color: 'var(--db-muted)' }}>
                1. Tocca il pulsante Condividi nella barra di Safari.
                <br />
                2. Scorri e seleziona Aggiungi alla schermata Home.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 min-h-[44px] w-full rounded-lg border text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-surface)',
                  borderColor: 'var(--db-border)',
                  color: 'var(--db-text)',
                }}
              >
                Chiudi
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-50 rounded-lg border px-4 py-2.5 text-xs font-medium"
      style={{
        backgroundColor: 'var(--db-surface)',
        borderColor: 'var(--db-warm)',
        color: 'var(--db-warm)',
      }}
      role="status"
    >
      Modalita offline · Connessione al server assente
    </div>
  );
};
