# Desk Buddy Hub

Dashboard interattiva da scrivania pensata per **Samsung Galaxy Tab S6 Lite (SM-P613 · `lineage_gta4xlveu`)** con custom ROM **DerpFest**, permessi di **root (Magisk / Zygisk)** e **Termux** — installabile anche come **PWA standalone** o avviabile localmente.

Ideato e sviluppato da **Francesco Fontana**.

## Funzionalità principali

- **Mascotte 3D Kitsune Pinguino (Three.js)** — volpe a nove code vestita da pinguino interamente procedurale, con materiali PBR, campana dorata riflettente, 9 code animate in modo indipendente e 4 animazioni (`Riposo`, `Saluto`, `Danza`, `Piroetta`). Reagisce in tempo reale alla temperatura (`Cool`, `Warm`, `Hot`).
- **Monitoraggio hardware** — CPU, RAM, GPU/Adreno (`kgsl-3d0` / DRM) e batteria letti direttamente dal server locale (Linux o Termux).
- **Assistente AI** — chat integrata lato server con contesto hardware corrente.
- **Stream Deck touch** — ricerca rapida (Google, YouTube, GitHub) e griglia personalizzabile di collegamenti e comandi Termux.
- **Player Navidrome / OpenSubsonic** — playlist, ricerca, brani casuali, barra di avanzamento e volume con proxy audio lato server (le credenziali non arrivano mai al browser).
- **Temi personalizzabili** — `Nord Matte`, `Catppuccin Purple`, `Rosso & Nero`, `Smeraldo & Oro` + editor colori custom.
- **Setup SM-P613 & Avatar custom** — template `.env`, script `start-termux.sh`, guida `Termux:Boot` / APK (PWABuilder TWA) e upload di avatar PNG/GIF opzionali.

## Configurazione sicura (`.env`)

Tutte le password e le API key restano separate in un file `.env` locale (ignorato da git tramite `.gitignore`):

```bash
cp .env.example .env
nano .env
```

Compila `GEMINI_API_KEY`, `NAVIDROME_URL`, `NAVIDROME_USER`, `NAVIDROME_PASS` e (solo su tablet rootato con Termux) `ALLOW_ROOT_SENSORS=true`.

## Avvio locale (Termux o Linux)

```bash
npm install
npm run build
./start-termux.sh
```

Oppure in modalità sviluppo:

```bash
npm run dev
```

## Crediti

- **Autore:** Francesco Fontana
- **Target hardware:** Samsung Galaxy Tab S6 Lite (SM-P613 / `lineage_gta4xlveu`) con ROM DerpFest
