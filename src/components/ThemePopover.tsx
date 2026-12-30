import React, { useEffect, useRef, useState } from 'react';
import { Check, Palette, X } from 'lucide-react';
import { PRESET_THEMES } from '../themes';
import type { ThemePalette } from '../types';

interface ThemePopoverProps {
  themeName: string;
  theme: ThemePalette;
  onSelectPreset: (name: string) => void;
  onSaveCustom: (palette: ThemePalette) => void;
}

const COLOR_FIELDS: Array<{ key: keyof ThemePalette; label: string }> = [
  { key: 'bg', label: 'Sfondo principale' },
  { key: 'surface', label: 'Superfici e pulsanti' },
  { key: 'border', label: 'Bordi' },
  { key: 'text', label: 'Testo principale' },
  { key: 'muted', label: 'Testo secondario' },
  { key: 'accent', label: 'Colore accento' },
];

export const ThemePopover: React.FC<ThemePopoverProps> = ({
  themeName,
  theme,
  onSelectPreset,
  onSaveCustom,
}) => {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ThemePalette>(theme);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraft(theme);
  }, [theme]);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', handleOutside);
    return () => window.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Cambia tema"
        aria-expanded={open}
        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border transition-colors cursor-pointer"
        style={{
          backgroundColor: 'var(--db-surface)',
          borderColor: 'var(--db-border)',
          color: 'var(--db-text)',
        }}
      >
        <Palette className="h-4 w-4" aria-hidden="true" />
      </button>

      {open && (
        <div
          className="absolute right-0 top-12 z-40 w-60 rounded-xl border p-2"
          style={{
            backgroundColor: 'var(--db-surface)',
            borderColor: 'var(--db-border)',
            color: 'var(--db-text)',
          }}
        >
          <div className="px-2.5 py-1.5 text-xs font-medium" style={{ color: 'var(--db-muted)' }}>
            Temi predefiniti
          </div>
          {Object.entries(PRESET_THEMES).map(([name, palette]) => {
            const active = themeName === name;
            return (
              <button
                key={name}
                type="button"
                onClick={() => {
                  onSelectPreset(name);
                  setOpen(false);
                }}
                className="flex min-h-[40px] w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-sm transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--db-bg)' : 'transparent',
                  color: 'var(--db-text)',
                }}
              >
                <span className="flex items-center gap-2.5">
                  <span
                    className="h-3.5 w-3.5 shrink-0 rounded-full border"
                    style={{ backgroundColor: palette.accent, borderColor: palette.border }}
                    aria-hidden="true"
                  />
                  <span>{name}</span>
                </span>
                {active && (
                  <Check className="h-4 w-4 shrink-0" style={{ color: 'var(--db-accent)' }} />
                )}
              </button>
            );
          })}
          <div className="my-1.5 border-t" style={{ borderColor: 'var(--db-border)' }} />
          <button
            type="button"
            onClick={() => {
              setDraft(theme);
              setOpen(false);
              setEditing(true);
            }}
            className="flex min-h-[40px] w-full items-center rounded-lg px-2.5 py-2 text-left text-sm font-medium cursor-pointer"
            style={{ color: 'var(--db-accent)' }}
          >
            Personalizza colori...
          </button>
        </div>
      )}

      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editor tema personalizzato"
        >
          <div
            className="w-full max-w-md rounded-xl border p-6"
            style={{
              backgroundColor: 'var(--db-bg)',
              borderColor: 'var(--db-border)',
              color: 'var(--db-text)',
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Tema personalizzato</h3>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Chiudi editor tema"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg cursor-pointer"
                style={{ color: 'var(--db-muted)' }}
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {COLOR_FIELDS.map(({ key, label }) => (
                <label
                  key={key}
                  className="flex items-center justify-between gap-4 rounded-lg border px-3 py-2"
                  style={{
                    backgroundColor: 'var(--db-surface)',
                    borderColor: 'var(--db-border)',
                  }}
                >
                  <span className="text-sm" style={{ color: 'var(--db-text)' }}>
                    {label}
                  </span>
                  <span className="flex items-center gap-2.5">
                    <span
                      className="font-mono text-xs tabular-nums"
                      style={{ color: 'var(--db-muted)' }}
                    >
                      {draft[key]}
                    </span>
                    <input
                      type="color"
                      value={draft[key]}
                      onChange={(e) => setDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                      className="h-8 w-10 cursor-pointer rounded border-0 bg-transparent p-0"
                    />
                  </span>
                </label>
              ))}
            </div>

            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setEditing(false)}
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
                type="button"
                onClick={() => {
                  onSaveCustom(draft);
                  setEditing(false);
                }}
                className="min-h-[44px] rounded-lg px-5 text-sm font-semibold cursor-pointer"
                style={{
                  backgroundColor: 'var(--db-accent)',
                  color: 'var(--db-accent-fg)',
                }}
              >
                Applica e salva
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
