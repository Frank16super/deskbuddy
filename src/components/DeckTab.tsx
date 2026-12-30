import React, { useState } from 'react';
import {
  Copy,
  ExternalLink,
  Pencil,
  Plus,
  Search,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { isValidExternalUrl } from '../themes';
import type { DeckButton } from '../types';

interface DeckTabProps {
  buttons: DeckButton[];
  onSaveButtons: (next: DeckButton[]) => void;
  onNotify: (msg: string) => void;
}

const SEARCH_ENGINES: Record<string, (q: string) => string> = {
  Google: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`,
  YouTube: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  GitHub: (q) => `https://github.com/search?q=${encodeURIComponent(q)}`,
};

export const DeckTab: React.FC<DeckTabProps> = ({ buttons, onSaveButtons, onNotify }) => {
  const [query, setQuery] = useState('');
  const [engine, setEngine] = useState<'Google' | 'YouTube' | 'GitHub'>('Google');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [type, setType] = useState<'url' | 'cmd'>('url');
  const [value, setValue] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const runSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    const targetUrl = SEARCH_ENGINES[engine](trimmed);
    const a = document.createElement('a');
    a.href = targetUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    setQuery('');
  };

  const openAddModal = () => {
    setEditingId(null);
    setLabel('');
    setType('url');
    setValue('');
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (btn: DeckButton) => {
    setEditingId(btn.id);
    setLabel(btn.label);
    setType(btn.type);
    setValue(btn.value);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanLabel = label.trim() || 'Tasto';
    const cleanValue = value.trim();
    if (!cleanValue) {
      setFormError('Inserisci un URL o un comando.');
      return;
    }
    if (type === 'url' && !isValidExternalUrl(cleanValue)) {
      setFormError('L\'URL deve iniziare con https:// oppure http://');
      return;
    }

    if (editingId) {
      onSaveButtons(
        buttons.map((b) =>
          b.id === editingId ? { ...b, label: cleanLabel, type, value: cleanValue } : b
        )
      );
      onNotify(`Tasto "${cleanLabel}" aggiornato.`);
    } else {
      const next: DeckButton = {
        id: `deck-${Date.now()}`,
        label: cleanLabel,
        type,
        value: cleanValue,
      };
      onSaveButtons([...buttons, next]);
      onNotify(`Tasto "${cleanLabel}" aggiunto.`);
    }
    setModalOpen(false);
  };

  const handleDelete = (btn: DeckButton) => {
    onSaveButtons(buttons.filter((b) => b.id !== btn.id));
    onNotify(`Tasto "${btn.label}" rimosso.`);
  };

  const handleTrigger = async (btn: DeckButton) => {
    if (btn.type === 'url') {
      if (!isValidExternalUrl(btn.value)) {
        onNotify('URL non valido (consentiti solo http/https).');
        return;
      }
      const a = document.createElement('a');
      a.href = btn.value;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
      return;
    }

    try {
      await navigator.clipboard.writeText(btn.value);
      onNotify(`Comando copiato per Termux: ${btn.value}`);
    } catch {
      onNotify(`Comando: ${btn.value}`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Quick Search bar */}
      <section
        className="rounded-2xl border p-5"
        style={{
          backgroundColor: 'var(--db-surface)',
          borderColor: 'var(--db-border)',
        }}
      >
        <form onSubmit={runSearch} className="flex flex-col gap-3 sm:flex-row">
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
              placeholder="Ricerca rapida su web, YouTube o GitHub..."
              className="min-h-[48px] w-full rounded-lg border pl-10 pr-4 text-sm"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            />
          </div>
          <div className="flex gap-2.5">
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value as 'Google' | 'YouTube' | 'GitHub')}
              aria-label="Motore di ricerca"
              className="min-h-[48px] rounded-lg border px-4 text-sm"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
                color: 'var(--db-text)',
              }}
            >
              <option value="Google">Google</option>
              <option value="YouTube">YouTube</option>
              <option value="GitHub">GitHub</option>
            </select>
            <button
              type="submit"
              className="min-h-[48px] rounded-lg px-5 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor: 'var(--db-accent)',
                color: 'var(--db-accent-fg)',
              }}
            >
              Cerca
            </button>
          </div>
        </form>
      </section>

      {/* Deck Tile Grid */}
      <section
        className="rounded-2xl border p-6"
        style={{
          backgroundColor: 'var(--db-surface)',
          borderColor: 'var(--db-border)',
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold" style={{ color: 'var(--db-text)' }}>
              Stream Deck touch
            </h2>
            <p className="mt-0.5 text-xs" style={{ color: 'var(--db-muted)' }}>
              Gli URL aprono il browser. I comandi Termux vengono copiati negli appunti per esecuzione sicura.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-lg px-4 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--db-accent)',
              color: 'var(--db-accent-fg)',
            }}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Nuovo tasto</span>
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {buttons.map((btn) => (
            <div
              key={btn.id}
              className="flex flex-col justify-between rounded-xl border p-4 transition-colors"
              style={{
                backgroundColor: 'var(--db-bg)',
                borderColor: 'var(--db-border)',
              }}
            >
              <button
                type="button"
                onClick={() => handleTrigger(btn)}
                className="flex min-h-[56px] w-full flex-col items-start justify-center text-left cursor-pointer"
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span
                    className="truncate text-base font-semibold"
                    style={{ color: 'var(--db-text)' }}
                  >
                    {btn.label}
                  </span>
                  {btn.type === 'url' ? (
                    <ExternalLink
                      className="h-4 w-4 shrink-0"
                      style={{ color: 'var(--db-accent)' }}
                      aria-hidden="true"
                    />
                  ) : (
                    <Terminal
                      className="h-4 w-4 shrink-0"
                      style={{ color: 'var(--db-accent)' }}
                      aria-hidden="true"
                    />
                  )}
                </span>
                <span
                  className="mt-1.5 w-full truncate font-mono text-xs"
                  style={{ color: 'var(--db-muted)' }}
                >
                  {btn.type === 'url' ? btn.value : btn.value}
                </span>
              </button>

              <div
                className="mt-3 flex items-center justify-between border-t pt-2.5 text-xs"
                style={{ borderColor: 'var(--db-border)', color: 'var(--db-muted)' }}
              >
                <span className="flex items-center gap-1">
                  {btn.type === 'cmd' && <Copy className="h-3 w-3" aria-hidden="true" />}
                  <span>{btn.type === 'url' ? 'Link web' : 'Comando Termux'}</span>
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => openEditModal(btn)}
                    aria-label={`Modifica ${btn.label}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md cursor-pointer hover:opacity-80"
                    style={{ color: 'var(--db-muted)' }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(btn)}
                    aria-label={`Elimina ${btn.label}`}
                    className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-md cursor-pointer hover:opacity-80"
                    style={{ color: 'var(--db-hot)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {buttons.length === 0 && (
          <div className="py-12 text-center text-sm" style={{ color: 'var(--db-muted)' }}>
            Nessun tasto configurato. Premi «Nuovo tasto» per creare il primo collegamento.
          </div>
        )}
      </section>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? 'Modifica tasto' : 'Nuovo tasto Stream Deck'}
        >
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-xl border p-6"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-text)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">
                {editingId ? 'Modifica tasto' : 'Nuovo tasto Stream Deck'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Chiudi"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg cursor-pointer"
                style={{ color: 'var(--db-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
                  Etichetta
                </label>
                <input
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="es. Navidrome Web o Sensori Root"
                  className="min-h-[44px] w-full rounded-lg border px-3.5 text-sm"
                  style={{
                    backgroundColor: 'var(--db-surface)',
                    borderColor: 'var(--db-border)',
                    color: 'var(--db-text)',
                  }}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
                  Tipo azione
                </label>
                <select
                  value={type}
                  onChange={(e) => setType(e.target.value as 'url' | 'cmd')}
                  className="min-h-[44px] w-full rounded-lg border px-3.5 text-sm"
                  style={{
                    backgroundColor: 'var(--db-surface)',
                    borderColor: 'var(--db-border)',
                    color: 'var(--db-text)',
                  }}
                >
                  <option value="url">URL web (apre scheda)</option>
                  <option value="cmd">Comando Termux (copia negli appunti)</option>
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
                  {type === 'url' ? 'URL (https://...)' : 'Comando'}
                </label>
                <input
                  type="text"
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                  placeholder={
                    type === 'url' ? 'https://github.com' : 'termux-wake-lock'
                  }
                  className="min-h-[44px] w-full rounded-lg border px-3.5 font-mono text-sm"
                  style={{
                    backgroundColor: 'var(--db-surface)',
                    borderColor: 'var(--db-border)',
                    color: 'var(--db-text)',
                  }}
                />
              </div>

              {formError && (
                <p className="text-xs font-medium" style={{ color: 'var(--db-hot)' }}>
                  {formError}
                </p>
              )}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="min-h-[44px] rounded-lg border px-4 text-sm font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-surface)',
                  borderColor: 'var(--db-border)',
                  color: 'var(--db-text)',
                }}
              >
                Annulla
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-lg px-5 text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-accent)',
                  color: 'var(--db-accent-fg)',
                }}
              >
                Salva
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
