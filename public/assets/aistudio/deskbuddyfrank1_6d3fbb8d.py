import os
import glob
import json
import math
import socket
import hashlib
import random
import string
import urllib.parse
import webbrowser
import threading
import subprocess
import requests
import psutil
from PyQt6.QtWidgets import (
    QApplication, QWidget, QVBoxLayout, QHBoxLayout, QGridLayout,
    QLabel, QProgressBar, QLineEdit, QTextEdit, QPushButton,
    QStackedLayout, QTabWidget, QListWidget, QListWidgetItem,
    QDialog, QFormLayout, QComboBox, QSlider, QMenu, QSystemTrayIcon,
    QColorDialog
)
from PyQt6.QtCore import Qt, QTimer, pyqtSignal, QObject, QPointF, QSize
from PyQt6.QtGui import QPainter, QColor, QPen, QBrush, QPolygonF, QPixmap, QMovie, QIcon

# ===================== CONFIGURAZIONE =====================
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "INSERISCI_LA_TUA_API_KEY_QUI")

NAVIDROME_URL = os.getenv("NAVIDROME_URL", "http://music.franknaserver.it")
NAVIDROME_USER = os.getenv("NAVIDROME_USER", "frank")
NAVIDROME_PASS = os.getenv("NAVIDROME_PASS", "Francesco16.")

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ASSETS_DIR = os.path.join(BASE_DIR, "assets")
DECK_CONFIG_PATH = os.path.join(BASE_DIR, "deck_config.json")
THEME_CONFIG_PATH = os.path.join(BASE_DIR, "theme_config.json")
STATE_CONFIG_PATH = os.path.join(BASE_DIR, "window_state.json")

DEFAULT_DECK_BUTTONS = [
    {"label": "🌐 Browser", "type": "cmd", "value": "xdg-open https://google.com"},
    {"label": "💻 Terminale", "type": "cmd", "value": "ptyxis"},
    {"label": "🎮 Steam", "type": "cmd", "value": "steam"},
    {"label": "🎨 OpenRGB", "type": "cmd", "value": "openrgb"},
    {"label": "🤖 OpenBot", "type": "cmd", "value": "openbot"},
    {"label": "🎵 Navidrome", "type": "url", "value": "http://music.franknaserver.it"},
]

PRESET_THEMES = {
    "Nord Matte": {
        "bg": "#1e222a",
        "surface": "#2e3440",
        "border": "#3b4252",
        "text": "#eceff4",
        "muted": "#d8dee9",
        "accent": "#88c0d0",
    },
    "Catppuccin Purple": {
        "bg": "#1e1e2e",
        "surface": "#313244",
        "border": "#45475a",
        "text": "#cdd6f4",
        "muted": "#a6adc8",
        "accent": "#cba6f7",
    },
    "Rosso & Nero": {
        "bg": "#18181b",
        "surface": "#27272a",
        "border": "#3f3f46",
        "text": "#f4f4f5",
        "muted": "#a1a1aa",
        "accent": "#e05a47",
    },
    "Smeraldo & Oro": {
        "bg": "#111c18",
        "surface": "#1c2d27",
        "border": "#2a4339",
        "text": "#e6f0ec",
        "muted": "#9fb8ad",
        "accent": "#d4af37",
    },
}

try:
    from google import genai
    HAS_GENAI = True
except ImportError:
    HAS_GENAI = False


class WorkerSignals(QObject):
    reply = pyqtSignal(str)
    tracks_loaded = pyqtSignal(list)
    playlists_loaded = pyqtSignal(list)
    music_status = pyqtSignal(str)


# ===================== OPENSUBSONIC CLIENT (MPV IPC) =====================
class NavidromeClient:
    IPC_SOCKET = "/tmp/desk_buddy_mpv.sock"

    def __init__(self, base_url, user, password):
        self.base_url = base_url.rstrip("/")
        self.user = user
        self.password = password
        self.mpv_proc = None
        self.manual_stop = False

    def _auth_params(self):
        salt = "".join(random.choices(string.ascii_lowercase + string.digits, k=8))
        token = hashlib.md5((self.password + salt).encode("utf-8")).hexdigest()
        return {
            "u": self.user,
            "t": token,
            "s": salt,
            "v": "1.16.1",
            "c": "DeskBuddy",
            "f": "json",
        }

    def _get(self, endpoint, extra_params=None):
        params = self._auth_params()
        if extra_params:
            params.update(extra_params)
        r = requests.get(f"{self.base_url}/rest/{endpoint}", params=params, timeout=8)
        r.raise_for_status()
        data = r.json().get("subsonic-response", {})
        if data.get("status") != "ok":
            err = data.get("error", {}).get("message", "Errore sconosciuto")
            raise RuntimeError(err)
        return data

    def search_songs(self, query="", count=25):
        data = self._get("search3", {"query": query, "songCount": count, "artistCount": 0, "albumCount": 0})
        return data.get("searchResult3", {}).get("song", [])

    def get_random_songs(self, size=25):
        data = self._get("getRandomSongs", {"size": size})
        return data.get("randomSongs", {}).get("song", [])

    def get_playlists(self):
        data = self._get("getPlaylists")
        return data.get("playlists", {}).get("playlist", [])

    def get_playlist_songs(self, playlist_id):
        data = self._get("getPlaylist", {"id": playlist_id})
        return data.get("playlist", {}).get("entry", [])

    def get_stream_url(self, song_id):
        params = self._auth_params()
        params["id"] = song_id
        return f"{self.base_url}/rest/stream?{urllib.parse.urlencode(params)}"

    def is_playing(self) -> bool:
        return self.mpv_proc is not None and self.mpv_proc.poll() is None

    def _ipc_command(self, cmd_list):
        if not self.is_playing():
            return None
        try:
            with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as s:
                s.settimeout(0.25)
                s.connect(self.IPC_SOCKET)
                payload = json.dumps({"command": cmd_list}) + "\n"
                s.sendall(payload.encode("utf-8"))
                data = s.recv(4096).decode("utf-8").strip().splitlines()
                if data:
                    return json.loads(data[0])
        except Exception:
            pass
        return None

    def set_volume(self, volume: int):
        self._ipc_command(["set_property", "volume", int(volume)])

    def toggle_pause(self) -> bool:
        self._ipc_command(["cycle", "pause"])
        resp = self._ipc_command(["get_property", "pause"])
        return bool(resp.get("data")) if resp and "data" in resp else False

    def seek(self, seconds: float):
        self._ipc_command(["set_property", "time-pos", float(seconds)])

    def get_progress(self):
        pos_resp = self._ipc_command(["get_property", "time-pos"])
        dur_resp = self._ipc_command(["get_property", "duration"])
        pos = pos_resp.get("data", 0.0) if pos_resp and pos_resp.get("error") == "success" else 0.0
        dur = dur_resp.get("data", 0.0) if dur_resp and dur_resp.get("error") == "success" else 0.0
        return float(pos or 0.0), float(dur or 0.0)

    def stop(self):
        self.manual_stop = True
        if self.mpv_proc and self.mpv_proc.poll() is None:
            self.mpv_proc.terminate()
            try:
                self.mpv_proc.wait(timeout=2)
            except subprocess.TimeoutExpired:
                self.mpv_proc.kill()
        self.mpv_proc = None
        if os.path.exists(self.IPC_SOCKET):
            try:
                os.remove(self.IPC_SOCKET)
            except OSError:
                pass

    def play(self, song_id, volume=70):
        self.stop()
        self.manual_stop = False
        stream_url = self.get_stream_url(song_id)
        self.mpv_proc = subprocess.Popen(
            [
                "mpv",
                "--no-video",
                f"--volume={volume}",
                f"--input-ipc-server={self.IPC_SOCKET}",
                "--really-quiet",
                stream_url,
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )


# ===================== AVATAR (PNG/GIF + FALLBACK) =====================
class VectorChibiFallback(QWidget):
    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(68, 68)
        self.state = "cool"
        self.phase = 0.0
        self.anim_timer = QTimer(self)
        self.anim_timer.timeout.connect(self.tick)
        self.anim_timer.start(50)

    def set_state(self, state: str):
        self.state = state

    def tick(self):
        self.phase += 0.14 if self.state != "hot" else 0.35
        self.update()

    def paintEvent(self, event):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        bob_y = math.sin(self.phase) * (2.0 if self.state != "hot" else 1.1)
        shake_x = math.sin(self.phase * 2.5) * 1.2 if self.state == "hot" else 0.0
        cx, cy = 34 + shake_x, 36 + bob_y

        accent = {"cool": QColor("#a3be8c"), "warm": QColor("#ebcb8b"), "hot": QColor("#bf616a")}[self.state]
        fur, inner_ear, face = QColor("#2e3440"), QColor("#434c5e"), QColor("#e5e9f0")

        p.setPen(QPen(accent, 1.8))
        p.setBrush(QBrush(fur))
        p.drawPolygon(QPolygonF([QPointF(cx - 20, cy - 7), QPointF(cx - 25, cy - 27), QPointF(cx - 6, cy - 18)]))
        p.drawPolygon(QPolygonF([QPointF(cx + 20, cy - 7), QPointF(cx + 25, cy - 27), QPointF(cx + 6, cy - 18)]))

        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QBrush(inner_ear))
        p.drawPolygon(QPolygonF([QPointF(cx - 18, cy - 11), QPointF(cx - 22, cy - 22), QPointF(cx - 10, cy - 16)]))
        p.drawPolygon(QPolygonF([QPointF(cx + 18, cy - 11), QPointF(cx + 22, cy - 22), QPointF(cx + 10, cy - 16)]))

        p.setPen(QPen(accent, 2))
        p.setBrush(QBrush(fur))
        p.drawEllipse(QPointF(cx, cy), 22, 19)
        p.setPen(Qt.PenStyle.NoPen)
        p.setBrush(QBrush(face))
        p.drawEllipse(QPointF(cx, cy + 3), 16, 13)

        p.setPen(QPen(QColor("#2e3440"), 2, Qt.PenStyle.SolidLine, Qt.PenCapStyle.RoundCap))
        if self.state == "cool":
            p.setBrush(QBrush(QColor("#2e3440")))
            p.drawEllipse(QPointF(cx - 6, cy + 1), 2.3, 2.9)
            p.drawEllipse(QPointF(cx + 6, cy + 1), 2.3, 2.9)
            p.setBrush(Qt.BrushStyle.NoBrush)
            p.drawArc(int(cx - 4), int(cy + 4), 8, 6, 0, -180 * 16)
        elif self.state == "warm":
            p.setBrush(QBrush(QColor("#2e3440")))
            p.drawEllipse(QPointF(cx - 6, cy + 1), 2.5, 2.5)
            p.drawEllipse(QPointF(cx + 6, cy + 1), 2.5, 2.5)
            p.drawLine(int(cx - 4), int(cy + 8), int(cx + 4), int(cy + 8))
        else:
            p.drawLine(int(cx - 9), int(cy - 1), int(cx - 4), int(cy + 2))
            p.drawLine(int(cx - 9), int(cy + 5), int(cx - 4), int(cy + 2))
            p.drawLine(int(cx + 9), int(cy - 1), int(cx + 4), int(cy + 2))
            p.drawLine(int(cx + 9), int(cy + 5), int(cx + 4), int(cy + 2))
            p.setBrush(QBrush(accent))
            p.drawEllipse(QPointF(cx, cy + 9), 3, 2.5)


class SmartAvatar(QWidget):
    SIZE = 68

    def __init__(self, assets_dir=ASSETS_DIR, parent=None):
        super().__init__(parent)
        self.setFixedSize(self.SIZE, self.SIZE)
        self.assets_dir = assets_dir
        self.current_state = None
        self.movies, self.pixmaps = {}, {}

        self.stack = QStackedLayout(self)
        self.stack.setContentsMargins(0, 0, 0, 0)
        self.media_label = QLabel()
        self.media_label.setFixedSize(self.SIZE, self.SIZE)
        self.media_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.fallback = VectorChibiFallback()
        self.stack.addWidget(self.media_label)
        self.stack.addWidget(self.fallback)
        self._load_assets()
        self.set_temp_state(40.0)

    def _load_assets(self):
        for state in ("cool", "warm", "hot"):
            gif_path = os.path.join(self.assets_dir, f"{state}.gif")
            png_path = os.path.join(self.assets_dir, f"{state}.png")
            if os.path.isfile(gif_path):
                movie = QMovie(gif_path)
                movie.setScaledSize(QSize(self.SIZE, self.SIZE))
                self.movies[state] = movie
            elif os.path.isfile(png_path):
                self.pixmaps[state] = QPixmap(png_path).scaled(
                    self.SIZE, self.SIZE,
                    Qt.AspectRatioMode.KeepAspectRatio,
                    Qt.TransformationMode.SmoothTransformation,
                )

    def set_temp_state(self, max_temp: float):
        new_state = "hot" if max_temp >= 75 else ("warm" if max_temp >= 55 else "cool")
        if new_state == self.current_state:
            return
        if self.current_state in self.movies:
            self.movies[self.current_state].stop()
        self.current_state = new_state
        if new_state in self.movies:
            self.media_label.setMovie(self.movies[new_state])
            self.movies[new_state].start()
            self.stack.setCurrentIndex(0)
        elif new_state in self.pixmaps:
            self.media_label.setPixmap(self.pixmaps[new_state])
            self.stack.setCurrentIndex(0)
        else:
            self.fallback.set_state(new_state)
            self.stack.setCurrentIndex(1)


# ===================== DIALOGHI =====================
class DeckButtonDialog(QDialog):
    def __init__(self, parent=None, existing=None):
        super().__init__(parent)
        self.setWindowTitle("Modifica tasto" if existing else "Nuovo tasto Stream Deck")
        self.setStyleSheet("background-color: #1e222a; color: #eceff4;")
        form = QFormLayout(self)

        self.label_in = QLineEdit(existing["label"] if existing else "")
        self.label_in.setPlaceholderText("es. 🎮 Cyberpunk")
        self.type_in = QComboBox()
        self.type_in.addItems(["cmd", "url"])
        if existing:
            self.type_in.setCurrentText(existing.get("type", "cmd"))
        self.val_in = QLineEdit(existing["value"] if existing else "")
        self.val_in.setPlaceholderText("es. firefox oppure https://github.com")

        form.addRow("Etichetta:", self.label_in)
        form.addRow("Tipo:", self.type_in)
        form.addRow("Comando/URL:", self.val_in)

        save_btn = QPushButton("Salva" if existing else "Aggiungi")
        save_btn.clicked.connect(self.accept)
        form.addRow(save_btn)

    def get_data(self):
        return {
            "label": self.label_in.text().strip() or "App",
            "type": self.type_in.currentText(),
            "value": self.val_in.text().strip(),
        }


class ThemeEditorDialog(QDialog):
    def __init__(self, current_theme: dict, parent=None):
        super().__init__(parent)
        self.setWindowTitle("Editor Tema Personalizzato")
        self.theme = dict(current_theme)
        self.setStyleSheet(
            f"background-color: {self.theme['bg']}; color: {self.theme['text']};"
        )
        form = QFormLayout(self)

        fields = [
            ("bg", "Sfondo finestra"),
            ("surface", "Pulsanti / Input"),
            ("border", "Bordi"),
            ("text", "Testo principale"),
            ("muted", "Testo secondario"),
            ("accent", "Colore accento"),
        ]
        self.buttons = {}
        for key, label in fields:
            btn = QPushButton(self.theme[key])
            btn.setStyleSheet(
                f"background-color: {self.theme[key]}; color: #000000; "
                f"border: 1px solid {self.theme['border']}; padding: 4px 10px;"
            )
            btn.clicked.connect(lambda _, k=key, b=btn: self.pick_color(k, b))
            self.buttons[key] = btn
            form.addRow(label + ":", btn)

        save_btn = QPushButton("Applica e Salva")
        save_btn.setStyleSheet(
            f"background-color: {self.theme['accent']}; color: #111111; font-weight: bold; padding: 6px;"
        )
        save_btn.clicked.connect(self.accept)
        form.addRow(save_btn)

    def pick_color(self, key: str, btn: QPushButton):
        color = QColorDialog.getColor(QColor(self.theme[key]), self, f"Scegli {key}")
        if color.isValid():
            hex_c = color.name()
            self.theme[key] = hex_c
            btn.setText(hex_c)
            btn.setStyleSheet(
                f"background-color: {hex_c}; color: #000000; border: 1px solid #888888; padding: 4px 10px;"
            )

    def get_theme(self) -> dict:
        return self.theme


# ===================== MAIN WIDGET =====================
class DeskBuddy(QWidget):
    def __init__(self):
        super().__init__()
        self.drag_pos = None
        self.current_hw_summary = "N/A"
        self.tracks = []
        self.playlists = []
        self.current_track_idx = -1
        self._seeking = False

        self.signals = WorkerSignals()
        self.signals.reply.connect(self.append_chat)
        self.signals.tracks_loaded.connect(self.populate_tracks)
        self.signals.playlists_loaded.connect(self.populate_playlists)
        self.signals.music_status.connect(lambda s: self.now_playing_label.setText(s))

        self.navidrome = NavidromeClient(NAVIDROME_URL, NAVIDROME_USER, NAVIDROME_PASS)
        self.deck_buttons = self.load_deck_config()
        self.theme_name, self.theme = self.load_theme_config()

        self.init_ui()
        self.init_tray()
        self.init_gemini()
        self.load_window_state()
        self.tabs.currentChanged.connect(lambda _: self.save_window_state())

        # Timer HW
        self.timer = QTimer()
        self.timer.timeout.connect(self.update_stats)
        self.timer.start(2000)
        self.update_stats()

        # Timer avanzamento / auto-play musica
        self.music_timer = QTimer()
        self.music_timer.timeout.connect(self.check_music_finished)
        self.music_timer.start(1000)

    # ---------- CONFIG LOAD / SAVE ----------
    def load_deck_config(self):
        if os.path.isfile(DECK_CONFIG_PATH):
            try:
                with open(DECK_CONFIG_PATH, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass
        return list(DEFAULT_DECK_BUTTONS)

    def save_deck_config(self):
        try:
            with open(DECK_CONFIG_PATH, "w", encoding="utf-8") as f:
                json.dump(self.deck_buttons, f, indent=2, ensure_ascii=False)
        except Exception:
            pass

    def load_theme_config(self):
        if os.path.isfile(THEME_CONFIG_PATH):
            try:
                with open(THEME_CONFIG_PATH, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    return data.get("name", "Nord Matte"), data.get("colors", dict(PRESET_THEMES["Nord Matte"]))
            except Exception:
                pass
        return "Nord Matte", dict(PRESET_THEMES["Nord Matte"])

    def save_theme_config(self):
        try:
            with open(THEME_CONFIG_PATH, "w", encoding="utf-8") as f:
                json.dump({"name": self.theme_name, "colors": self.theme}, f, indent=2)
        except Exception:
            pass

    def load_window_state(self):
        if os.path.isfile(STATE_CONFIG_PATH):
            try:
                with open(STATE_CONFIG_PATH, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    x, y = data.get("x"), data.get("y")
                    tab = int(data.get("tab", 0))
                    if x is not None and y is not None:
                        self.move(int(x), int(y))
                    if 0 <= tab < self.tabs.count():
                        self.tabs.setCurrentIndex(tab)
            except Exception:
                pass

    def save_window_state(self):
        try:
            pos = self.pos()
            with open(STATE_CONFIG_PATH, "w", encoding="utf-8") as f:
                json.dump({"x": pos.x(), "y": pos.y(), "tab": self.tabs.currentIndex()}, f, indent=2)
        except Exception:
            pass

    # ---------- INIT GEMINI / UI / THEME / TRAY ----------
    def init_gemini(self):
        self.client = None
        if HAS_GENAI and GEMINI_API_KEY and "INSERISCI" not in GEMINI_API_KEY:
            try:
                self.client = genai.Client(api_key=GEMINI_API_KEY)
            except Exception as e:
                self.append_chat(f"[Sistema] Errore init Gemini: {e}")

    def apply_theme(self, t: dict):
        self.setStyleSheet(f"""
            QWidget#card {{
                background-color: {t['bg']};
                border: 1px solid {t['border']};
                border-radius: 14px;
            }}
            QLabel {{
                color: {t['muted']};
                font-family: 'Inter', 'Segoe UI', sans-serif;
                font-size: 12px;
            }}
            QLabel#title {{
                color: {t['accent']};
                font-weight: bold;
                font-size: 13px;
            }}
            QTabWidget::pane {{ border: none; background: transparent; }}
            QTabBar::tab {{
                background: {t['surface']}; color: {t['muted']}; padding: 5px 10px;
                border-radius: 6px; margin-right: 4px; font-size: 11px;
            }}
            QTabBar::tab:selected {{
                background: {t['accent']}; color: {t['bg']}; font-weight: bold;
            }}
            QProgressBar {{
                background-color: {t['surface']}; border-radius: 4px; height: 8px; color: transparent;
            }}
            QProgressBar::chunk {{
                background-color: {t['accent']}; border-radius: 4px;
            }}
            QTextEdit, QListWidget {{
                background-color: {t['surface']}; color: {t['text']};
                border: 1px solid {t['border']}; border-radius: 8px; padding: 4px; font-size: 11px;
            }}
            QLineEdit, QComboBox {{
                background-color: {t['surface']}; color: {t['text']};
                border: 1px solid {t['border']}; border-radius: 6px; padding: 5px 8px; font-size: 11px;
            }}
            QPushButton {{
                background-color: {t['surface']}; color: {t['text']};
                border: 1px solid {t['border']}; border-radius: 6px; padding: 6px 8px; font-size: 11px;
            }}
            QPushButton:hover {{
                border: 1px solid {t['accent']};
            }}
            QMenu {{
                background-color: {t['surface']}; color: {t['text']}; border: 1px solid {t['border']};
            }}
            QMenu::item:selected {{
                background-color: {t['accent']}; color: {t['bg']};
            }}
        """)

    def show_theme_menu(self, anchor_btn: QPushButton):
        menu = QMenu(self)
        for name in PRESET_THEMES:
            label = f"● {name}" if name == self.theme_name else f"  {name}"
            act = menu.addAction(label)
            act.triggered.connect(lambda _, n=name: self.set_preset_theme(n))
        menu.addSeparator()
        custom_act = menu.addAction("✨ Crea / Modifica tema personalizzato...")
        custom_act.triggered.connect(self.open_theme_editor)
        menu.exec(anchor_btn.mapToGlobal(anchor_btn.rect().bottomLeft()))

    def set_preset_theme(self, name: str):
        self.theme_name = name
        self.theme = dict(PRESET_THEMES[name])
        self.apply_theme(self.theme)
        self.save_theme_config()

    def open_theme_editor(self):
        dlg = ThemeEditorDialog(self.theme, self)
        if dlg.exec():
            self.theme_name = "Custom"
            self.theme = dlg.get_theme()
            self.apply_theme(self.theme)
            self.save_theme_config()

    def init_ui(self):
        self.setWindowTitle("Desk Buddy // Hub")
        self.setWindowFlags(Qt.WindowType.FramelessWindowHint | Qt.WindowType.WindowStaysOnTopHint)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.setFixedWidth(340)
        self.apply_theme(self.theme)

        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        self.card = QWidget()
        self.card.setObjectName("card")
        root = QVBoxLayout(self.card)
        root.setContentsMargins(12, 10, 12, 12)
        root.setSpacing(8)

        # Header
        header = QHBoxLayout()
        self.avatar = SmartAvatar(ASSETS_DIR)
        header.addWidget(self.avatar)
        tcol = QVBoxLayout()
        title = QLabel("⚡ DESK BUDDY HUB")
        title.setObjectName("title")
        self.mood_label = QLabel("Stato: Cool")
        self.mood_label.setStyleSheet("color: #a3be8c; font-size: 11px;")
        tcol.addWidget(title)
        tcol.addWidget(self.mood_label)
        tcol.addStretch()
        header.addLayout(tcol)

        theme_btn = QPushButton("🎨")
        theme_btn.setFixedSize(22, 22)
        theme_btn.setToolTip("Cambia o crea tema")
        theme_btn.clicked.connect(lambda: self.show_theme_menu(theme_btn))
        header.addWidget(theme_btn, alignment=Qt.AlignmentFlag.AlignTop)

        close_btn = QPushButton("×")
        close_btn.setFixedSize(22, 22)
        close_btn.setToolTip("Nascondi nella system tray")
        close_btn.clicked.connect(self.hide_to_tray)
        header.addWidget(close_btn, alignment=Qt.AlignmentFlag.AlignTop)
        root.addLayout(header)

        # Tabs
        self.tabs = QTabWidget()
        self.tabs.addTab(self._build_monitor_tab(), "Monitor")
        self.tabs.addTab(self._build_deck_tab(), "Stream Deck")
        self.tabs.addTab(self._build_music_tab(), "Navidrome")
        root.addWidget(self.tabs)
        outer.addWidget(self.card)

    def _create_tray_icon(self) -> QIcon:
        custom_icon = os.path.join(ASSETS_DIR, "cool.png")
        if os.path.isfile(custom_icon):
            return QIcon(custom_icon)
        pix = QPixmap(64, 64)
        pix.fill(Qt.GlobalColor.transparent)
        p = QPainter(pix)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setBrush(QBrush(QColor("#2e3440")))
        p.setPen(QPen(QColor("#88c0d0"), 4))
        p.drawEllipse(6, 6, 52, 52)
        p.setBrush(QBrush(QColor("#a3be8c")))
        p.setPen(Qt.PenStyle.NoPen)
        p.drawEllipse(22, 22, 20, 20)
        p.end()
        return QIcon(pix)

    def init_tray(self):
        self.tray = QSystemTrayIcon(self._create_tray_icon(), self)
        self.tray.setToolTip("Desk Buddy Hub")
        menu = QMenu()
        self.toggle_action = menu.addAction("Nascondi Desk Buddy")
        self.toggle_action.triggered.connect(self.toggle_visibility)
        menu.addSeparator()
        play_pause_action = menu.addAction("⏯ Pausa / Riprendi musica")
        play_pause_action.triggered.connect(self.toggle_pause_music)
        next_action = menu.addAction("⏭ Brano successivo")
        next_action.triggered.connect(self.play_next)
        menu.addSeparator()
        quit_action = menu.addAction("Esci")
        quit_action.triggered.connect(self.quit_app)
        self.tray.setContextMenu(menu)
        self.tray.activated.connect(self.on_tray_activated)
        self.tray.show()

    def on_tray_activated(self, reason):
        if reason in (QSystemTrayIcon.ActivationReason.Trigger, QSystemTrayIcon.ActivationReason.DoubleClick):
            self.toggle_visibility()

    def hide_to_tray(self):
        self.save_window_state()
        self.hide()
        self.toggle_action.setText("Mostra Desk Buddy")

    def toggle_visibility(self):
        if self.isVisible():
            self.hide_to_tray()
        else:
            self.show()
            self.raise_()
            self.activateWindow()
            self.toggle_action.setText("Nascondi Desk Buddy")

    def quit_app(self):
        self.save_window_state()
        self.navidrome.stop()
        self.tray.hide()
        QApplication.quit()

    # ---------- TAB 1: MONITOR ----------
    def _build_monitor_tab(self):
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(2, 8, 2, 2)
        lay.setSpacing(6)

        self.cpu_label = QLabel("CPU: --% | --°C")
        self.cpu_bar = QProgressBar()
        self.ram_label = QLabel("RAM: --% (--/-- GB)")
        self.ram_bar = QProgressBar()
        self.gpu_label = QLabel("GPU: --% | --°C")
        self.gpu_bar = QProgressBar()
        for lbl, bar in [(self.cpu_label, self.cpu_bar), (self.ram_label, self.ram_bar), (self.gpu_label, self.gpu_bar)]:
            lay.addWidget(lbl)
            lay.addWidget(bar)

        self.chat_log = QTextEdit()
        self.chat_log.setReadOnly(True)
        self.chat_log.setFixedHeight(95)
        self.chat_log.setPlaceholderText("Chiedi a Gemini...")
        lay.addWidget(self.chat_log)

        row = QHBoxLayout()
        self.input_box = QLineEdit()
        self.input_box.setPlaceholderText("Scrivi a Gemini...")
        self.input_box.returnPressed.connect(self.send_message)
        send_btn = QPushButton("Invia")
        send_btn.clicked.connect(self.send_message)
        row.addWidget(self.input_box)
        row.addWidget(send_btn)
        lay.addLayout(row)
        return w

    # ---------- TAB 2: STREAM DECK ----------
    def _build_deck_tab(self):
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(2, 8, 2, 2)
        lay.setSpacing(8)

        s_row = QHBoxLayout()
        self.deck_search_input = QLineEdit()
        self.deck_search_input.setPlaceholderText("Cerca su web / YT / GitHub...")
        self.deck_search_engine = QComboBox()
        self.deck_search_engine.addItems(["Google", "YouTube", "GitHub"])
        go_btn = QPushButton("🔍")
        go_btn.clicked.connect(self.run_quick_search)
        self.deck_search_input.returnPressed.connect(self.run_quick_search)
        s_row.addWidget(self.deck_search_input)
        s_row.addWidget(self.deck_search_engine)
        s_row.addWidget(go_btn)
        lay.addLayout(s_row)

        self.deck_grid = QGridLayout()
        self.deck_grid.setSpacing(6)
        lay.addLayout(self.deck_grid)
        self.render_deck_buttons()

        hint = QLabel("Tasto destro su un pulsante per modificare o eliminare")
        hint.setStyleSheet("color: #6c7a89; font-size: 10px;")
        hint.setAlignment(Qt.AlignmentFlag.AlignCenter)
        lay.addWidget(hint)

        add_btn = QPushButton("＋ Aggiungi tasto personalizzato")
        add_btn.clicked.connect(self.add_deck_button)
        lay.addWidget(add_btn)
        lay.addStretch()
        return w

    def render_deck_buttons(self):
        while self.deck_grid.count():
            item = self.deck_grid.takeAt(0)
            if item.widget():
                item.widget().deleteLater()
        for idx, cfg in enumerate(self.deck_buttons):
            btn = QPushButton(cfg["label"])
            btn.setMinimumHeight(40)
            btn.clicked.connect(lambda _, c=cfg: self.launch_deck_item(c))
            btn.setContextMenuPolicy(Qt.ContextMenuPolicy.CustomContextMenu)
            btn.customContextMenuRequested.connect(
                lambda pos, b=btn, i=idx: self.show_deck_context_menu(b.mapToGlobal(pos), i)
            )
            self.deck_grid.addWidget(btn, idx // 2, idx % 2)

    def show_deck_context_menu(self, global_pos, idx):
        menu = QMenu(self)
        edit_action = menu.addAction("✏️ Modifica")
        delete_action = menu.addAction("🗑️ Elimina")
        chosen = menu.exec(global_pos)
        if chosen == edit_action:
            self.edit_deck_button(idx)
        elif chosen == delete_action:
            self.delete_deck_button(idx)

    def edit_deck_button(self, idx):
        dlg = DeckButtonDialog(self, existing=self.deck_buttons[idx])
        if dlg.exec():
            data = dlg.get_data()
            if data["value"]:
                self.deck_buttons[idx] = data
                self.save_deck_config()
                self.render_deck_buttons()

    def delete_deck_button(self, idx):
        del self.deck_buttons[idx]
        self.save_deck_config()
        self.render_deck_buttons()

    def launch_deck_item(self, cfg):
        val = cfg.get("value", "")
        if not val:
            return
        if cfg.get("type") == "url":
            webbrowser.open(val)
        else:
            try:
                subprocess.Popen(val, shell=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            except Exception as e:
                self.append_chat(f"<i>[Deck] Errore: {e}</i>")

    def add_deck_button(self):
        dlg = DeckButtonDialog(self)
        if dlg.exec():
            data = dlg.get_data()
            if data["value"]:
                self.deck_buttons.append(data)
                self.save_deck_config()
                self.render_deck_buttons()

    def run_quick_search(self):
        q = self.deck_search_input.text().strip()
        if not q:
            return
        enc = urllib.parse.quote(q)
        eng = self.deck_search_engine.currentText()
        urls = {
            "Google": f"https://www.google.com/search?q={enc}",
            "YouTube": f"https://www.youtube.com/results?search_query={enc}",
            "GitHub": f"https://github.com/search?q={enc}",
        }
        webbrowser.open(urls[eng])
        self.deck_search_input.clear()

    # ---------- TAB 3: NAVIDROME ----------
    def _build_music_tab(self):
        w = QWidget()
        lay = QVBoxLayout(w)
        lay.setContentsMargins(2, 8, 2, 2)
        lay.setSpacing(6)

        pl_row = QHBoxLayout()
        self.playlist_combo = QComboBox()
        self.playlist_combo.addItem("Seleziona playlist...")
        self.playlist_combo.currentIndexChanged.connect(self.on_playlist_selected)
        load_pl_btn = QPushButton("↻")
        load_pl_btn.setFixedWidth(30)
        load_pl_btn.setToolTip("Carica playlist dal server")
        load_pl_btn.clicked.connect(self.load_playlists)
        pl_row.addWidget(self.playlist_combo)
        pl_row.addWidget(load_pl_btn)
        lay.addLayout(pl_row)

        s_row = QHBoxLayout()
        self.music_search = QLineEdit()
        self.music_search.setPlaceholderText("Cerca brano o artista...")
        self.music_search.returnPressed.connect(self.search_navidrome)
        search_btn = QPushButton("Cerca")
        search_btn.clicked.connect(self.search_navidrome)
        rand_btn = QPushButton("🎲")
        rand_btn.setToolTip("Brani casuali")
        rand_btn.clicked.connect(self.load_random_navidrome)
        s_row.addWidget(self.music_search)
        s_row.addWidget(search_btn)
        s_row.addWidget(rand_btn)
        lay.addLayout(s_row)

        self.track_list = QListWidget()
        self.track_list.setFixedHeight(105)
        self.track_list.itemDoubleClicked.connect(self.play_selected_track)
        lay.addWidget(self.track_list)

        self.now_playing_label = QLabel("In pausa — doppioclic per riprodurre")
        self.now_playing_label.setStyleSheet("font-size: 11px;")
        lay.addWidget(self.now_playing_label)

        # Barra di avanzamento brano (seekable)
        prog_row = QHBoxLayout()
        self.progress_slider = QSlider(Qt.Orientation.Horizontal)
        self.progress_slider.setRange(0, 100)
        self.progress_slider.setValue(0)
        self.progress_slider.sliderPressed.connect(lambda: setattr(self, "_seeking", True))
        self.progress_slider.sliderReleased.connect(self.on_seek_released)
        self.time_label = QLabel("00:00 / 00:00")
        self.time_label.setStyleSheet("color: #6c7a89; font-size: 10px;")
        prog_row.addWidget(self.progress_slider)
        prog_row.addWidget(self.time_label)
        lay.addLayout(prog_row)

        ctrl = QHBoxLayout()
        prev_btn = QPushButton("⏮")
        prev_btn.clicked.connect(self.play_prev)
        play_btn = QPushButton("▶")
        play_btn.clicked.connect(self.play_selected_track)
        self.pause_btn = QPushButton("⏸")
        self.pause_btn.clicked.connect(self.toggle_pause_music)
        stop_btn = QPushButton("⏹")
        stop_btn.clicked.connect(self.stop_music)
        next_btn = QPushButton("⏭")
        next_btn.clicked.connect(self.play_next)
        for b in (prev_btn, play_btn, self.pause_btn, stop_btn, next_btn):
            ctrl.addWidget(b)
        lay.addLayout(ctrl)

        vol_row = QHBoxLayout()
        vol_row.addWidget(QLabel("Vol:"))
        self.vol_slider = QSlider(Qt.Orientation.Horizontal)
        self.vol_slider.setRange(0, 100)
        self.vol_slider.setValue(70)
        self.vol_slider.valueChanged.connect(self.on_volume_changed)
        vol_row.addWidget(self.vol_slider)
        lay.addLayout(vol_row)
        return w

    @staticmethod
    def _fmt_time(sec: float) -> str:
        s = max(0, int(sec))
        return f"{s // 60:02d}:{s % 60:02d}"

    def load_playlists(self):
        self.signals.music_status.emit("Caricamento playlist...")
        def worker():
            try:
                self.signals.playlists_loaded.emit(self.navidrome.get_playlists())
            except Exception as e:
                self.signals.music_status.emit(f"Errore playlist: {e}")
        threading.Thread(target=worker, daemon=True).start()

    def populate_playlists(self, pls):
        self.playlists = pls
        self.playlist_combo.blockSignals(True)
        self.playlist_combo.clear()
        self.playlist_combo.addItem("Seleziona playlist...")
        for pl in pls:
            self.playlist_combo.addItem(f"{pl.get('name', 'Playlist')} ({pl.get('songCount', 0)})")
        self.playlist_combo.blockSignals(False)
        self.signals.music_status.emit(f"{len(pls)} playlist caricate.")

    def on_playlist_selected(self, index):
        if index <= 0 or index - 1 >= len(self.playlists):
            return
        pl = self.playlists[index - 1]
        self.signals.music_status.emit(f"Carico '{pl.get('name')}'...")
        def worker():
            try:
                self.signals.tracks_loaded.emit(self.navidrome.get_playlist_songs(pl["id"]))
            except Exception as e:
                self.signals.music_status.emit(f"Errore: {e}")
        threading.Thread(target=worker, daemon=True).start()

    def search_navidrome(self):
        q = self.music_search.text().strip()
        self.signals.music_status.emit("Ricerca su Navidrome...")
        def worker():
            try:
                songs = self.navidrome.search_songs(q) if q else self.navidrome.get_random_songs()
                self.signals.tracks_loaded.emit(songs)
            except Exception as e:
                self.signals.music_status.emit(f"Errore: {e}")
        threading.Thread(target=worker, daemon=True).start()

    def load_random_navidrome(self):
        self.signals.music_status.emit("Caricamento brani casuali...")
        def worker():
            try:
                self.signals.tracks_loaded.emit(self.navidrome.get_random_songs(25))
            except Exception as e:
                self.signals.music_status.emit(f"Errore: {e}")
        threading.Thread(target=worker, daemon=True).start()

    def populate_tracks(self, songs):
        self.tracks = songs
        self.track_list.clear()
        for s in songs:
            title = s.get("title", "Sconosciuto")
            artist = s.get("artist", "")
            self.track_list.addItem(QListWidgetItem(f"{title} — {artist}" if artist else title))
        self.signals.music_status.emit(f"{len(songs)} brani pronti.")

    def play_selected_track(self):
        row = self.track_list.currentRow()
        if row < 0 or row >= len(self.tracks):
            if self.tracks:
                row = 0
                self.track_list.setCurrentRow(0)
            else:
                return
        self.current_track_idx = row
        song = self.tracks[row]
        try:
            self.navidrome.play(song["id"], volume=self.vol_slider.value())
            self.pause_btn.setText("⏸")
            self.now_playing_label.setText(f"▶ {song.get('title')} — {song.get('artist', '')}")
        except Exception as e:
            self.now_playing_label.setText(f"Errore mpv: {e}")

    def toggle_pause_music(self):
        if not self.navidrome.is_playing():
            return
        is_paused = self.navidrome.toggle_pause()
        self.pause_btn.setText("▶" if is_paused else "⏸")

    def on_seek_released(self):
        self._seeking = False
        self.navidrome.seek(self.progress_slider.value())

    def on_volume_changed(self, value):
        self.navidrome.set_volume(value)

    def stop_music(self):
        self.navidrome.stop()
        self.pause_btn.setText("⏸")
        self.progress_slider.setValue(0)
        self.time_label.setText("00:00 / 00:00")
        self.now_playing_label.setText("⏹ Fermo")

    def play_next(self):
        if self.tracks:
            nxt = (self.current_track_idx + 1) % len(self.tracks)
            self.track_list.setCurrentRow(nxt)
            self.play_selected_track()

    def play_prev(self):
        if self.tracks:
            prv = (self.current_track_idx - 1) % len(self.tracks)
            self.track_list.setCurrentRow(prv)
            self.play_selected_track()

    def check_music_finished(self):
        if (
            self.navidrome.mpv_proc is not None
            and self.navidrome.mpv_proc.poll() is not None
            and not self.navidrome.manual_stop
        ):
            self.navidrome.mpv_proc = None
            self.progress_slider.setValue(0)
            self.time_label.setText("00:00 / 00:00")
            self.play_next()
            return

        if self.navidrome.is_playing() and not self._seeking:
            pos, dur = self.navidrome.get_progress()
            if dur > 0:
                self.progress_slider.setRange(0, int(dur))
                self.progress_slider.setValue(int(pos))
                self.time_label.setText(f"{self._fmt_time(pos)} / {self._fmt_time(dur)}")

    # ---------- HW STATS & GEMINI ----------
    def get_cpu_temp(self):
        try:
            temps = psutil.sensors_temperatures()
            for name in ("k10temp", "zenpower", "coretemp", "acpitz"):
                if name in temps and temps[name]:
                    return float(temps[name][0].current)
        except Exception:
            pass
        return 0.0

    def get_amd_gpu_stats(self):
        load, temp = 0, 0.0
        try:
            busy_files = glob.glob("/sys/class/drm/card*/device/gpu_busy_percent")
            if busy_files:
                with open(busy_files[0], "r") as f:
                    load = int(f.read().strip())
            hwmon_files = glob.glob("/sys/class/drm/card*/device/hwmon/hwmon*/temp1_input")
            if hwmon_files:
                with open(hwmon_files[0], "r") as f:
                    temp = int(f.read().strip()) / 1000.0
        except Exception:
            pass
        return load, temp

    def update_stats(self):
        cpu_pct = psutil.cpu_percent()
        cpu_temp = self.get_cpu_temp()
        self.cpu_label.setText(f"CPU: {cpu_pct:.0f}%  |  {cpu_temp:.0f}°C")
        self.cpu_bar.setValue(int(cpu_pct))

        ram = psutil.virtual_memory()
        used_gb = ram.used / (1024 ** 3)
        total_gb = ram.total / (1024 ** 3)
        self.ram_label.setText(f"RAM: {ram.percent:.0f}%  ({used_gb:.1f}/{total_gb:.1f} GB)")
        self.ram_bar.setValue(int(ram.percent))

        gpu_load, gpu_temp = self.get_amd_gpu_stats()
        self.gpu_label.setText(f"GPU: {gpu_load}%  |  {gpu_temp:.0f}°C")
        self.gpu_bar.setValue(int(gpu_load))

        max_temp = max(cpu_temp, gpu_temp)
        self.avatar.set_temp_state(max_temp)
        if max_temp >= 75:
            self.mood_label.setText("Stato: Hot!")
            self.mood_label.setStyleSheet("color: #bf616a; font-size: 11px;")
        elif max_temp >= 55:
            self.mood_label.setText("Stato: Warm")
            self.mood_label.setStyleSheet("color: #ebcb8b; font-size: 11px;")
        else:
            self.mood_label.setText("Stato: Cool")
            self.mood_label.setStyleSheet("color: #a3be8c; font-size: 11px;")

        self.current_hw_summary = (
            f"CPU {cpu_pct:.0f}% ({cpu_temp:.0f}°C), "
            f"RAM {ram.percent:.0f}% ({used_gb:.1f}/{total_gb:.1f}GB), "
            f"GPU {gpu_load}% ({gpu_temp:.0f}°C)"
        )

    def append_chat(self, text):
        self.chat_log.append(text)

    def send_message(self):
        msg = self.input_box.text().strip()
        if not msg:
            return
        self.input_box.clear()
        self.append_chat(f"<b>Tu:</b> {msg}")
        if not self.client:
            self.append_chat("<i>[!] Imposta GEMINI_API_KEY.</i>")
            return

        def call_api():
            try:
                prompt = (
                    f"Sei un desk buddy conciso per Linux (Nobara). "
                    f"Stato HW: {self.current_hw_summary}. "
                    f"Rispondi in 2-3 frasi a: {msg}"
                )
                resp = self.client.models.generate_content(model="gemini-2.5-flash", contents=prompt)
                self.signals.reply.emit(f"<b>Gemini:</b> {resp.text.strip()}")
            except Exception as e:
                self.signals.reply.emit(f"<i>[Errore API]: {e}</i>")

        threading.Thread(target=call_api, daemon=True).start()

    # ---------- DRAG & DROP ----------
    def mousePressEvent(self, event):
        if event.button() == Qt.MouseButton.LeftButton:
            self.drag_pos = event.globalPosition().toPoint() - self.frameGeometry().topLeft()

    def mouseMoveEvent(self, event):
        if self.drag_pos and event.buttons() == Qt.MouseButton.LeftButton:
            self.move(event.globalPosition().toPoint() - self.drag_pos)

    def mouseReleaseEvent(self, event):
        if self.drag_pos is not None:
            self.drag_pos = None
            self.save_window_state()


if __name__ == "__main__":
    app = QApplication([])
    app.setQuitOnLastWindowClosed(False)
    buddy = DeskBuddy()
    buddy.show()
    app.exec()
