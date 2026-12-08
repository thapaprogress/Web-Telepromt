import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Download,
  Gamepad2,
  Keyboard,
  Mic,
  Monitor,
  RotateCcw,
  Shield,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  GLOBAL_HOTKEY_REFERENCE,
  KEY_ACTION_LABELS,
  VOICE_LANGUAGES,
  type CountdownSeconds,
  type DesktopStealthState,
  type KeyAction,
  type KeyBindings,
  type PrompterSettings,
  type VoiceEngineProvider,
} from '../types/teleprompter';
import { DEFAULT_KEY_BINDINGS, formatKeyCodeLabel } from '../utils/storage';
import { isSpeechRecognitionSupported } from '../hooks/useVoiceSync';
import {
  clearOfflineVoskModel,
  getOfflineVoskModelMeta,
  saveOfflineVoskModelFile,
  type StoredVoskModelMeta,
} from '../utils/offlineModelStore';
import { PWAInstallButton } from './PWAInstallButton';

export interface SettingsModalProps {
  isOpen: boolean;
  settings: PrompterSettings;
  keyBindings: KeyBindings;
  isDesktop?: boolean;
  stealthState?: DesktopStealthState;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onUpdateKeyBindings: (next: KeyBindings) => void;
  onSetCaptureProtection?: (enabled: boolean) => void;
  onSetHideFromTaskbar?: (hidden: boolean) => void;
  onClose: () => void;
}

type SettingsTab = 'shortcuts' | 'voice' | 'camera' | 'desktop';

const KEY_ACTION_ORDER: KeyAction[] = [
  'togglePlay',
  'speedUp',
  'speedDown',
  'nudgeBack',
  'nudgeForward',
  'resetTop',
  'toggleMirrorH',
  'toggleVoiceSync',
  'toggleFullscreen',
];

const VOICE_PROVIDER_OPTIONS: ReadonlyArray<{
  value: VoiceEngineProvider;
  label: string;
  desc: string;
}> = [
  {
    value: 'auto',
    label: 'Auto (Offline Vosk / Web Speech / Hotkey Fallback)',
    desc: 'Uses local offline Vosk WASM when loaded, Web Speech in browsers, and falls back cleanly to silent hotkeys in Electron.',
  },
  {
    value: 'offline-vosk',
    label: 'Offline Vosk WASM (100% Local)',
    desc: 'Streams speech completely offline with zero cloud audio upload. Requires a local Vosk .tar.gz acoustic model.',
  },
  {
    value: 'web-speech',
    label: 'Browser Web Speech API',
    desc: 'Built-in Chrome/Edge speech engine for online web sessions.',
  },
  {
    value: 'manual-only',
    label: 'Silent Hotkey Scroll Only (Zero Mic Usage)',
    desc: 'Recommended during Bluetooth headset Zoom calls to prevent audio profile switching or mic conflicts.',
  },
];

export function SettingsModal({
  isOpen,
  settings,
  keyBindings,
  isDesktop = false,
  stealthState,
  onUpdateSettings,
  onUpdateKeyBindings,
  onSetCaptureProtection,
  onSetHideFromTaskbar,
  onClose,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('shortcuts');
  const [capturingAction, setCapturingAction] = useState<KeyAction | null>(
    null
  );
  const [gamepads, setGamepads] = useState<string[]>([]);
  const [voskMeta, setVoskMeta] = useState<StoredVoskModelMeta | null>(null);
  const [voskBusy, setVoskBusy] = useState(false);
  const [voskNotice, setVoskNotice] = useState<string | null>(null);
  const voskInputRef = useRef<HTMLInputElement | null>(null);

  const speechSupported = isSpeechRecognitionSupported();

  useEffect(() => {
    if (!isOpen) return;
    void getOfflineVoskModelMeta().then((meta) => setVoskMeta(meta));
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const refreshGamepads = () => {
      if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
      const list = Array.from(navigator.getGamepads())
        .filter((g): g is Gamepad => Boolean(g && g.connected))
        .map((g) => g.id);
      setGamepads(list);
    };

    refreshGamepads();
    window.addEventListener('gamepadconnected', refreshGamepads);
    window.addEventListener('gamepaddisconnected', refreshGamepads);
    const interval = window.setInterval(refreshGamepads, 1200);

    return () => {
      window.removeEventListener('gamepadconnected', refreshGamepads);
      window.removeEventListener('gamepaddisconnected', refreshGamepads);
      window.clearInterval(interval);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !capturingAction) return;

    const handleCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.code === 'Escape') {
        setCapturingAction(null);
        return;
      }

      if (
        e.code.startsWith('Shift') ||
        e.code.startsWith('Control') ||
        e.code.startsWith('Alt') ||
        e.code.startsWith('Meta') ||
        /^Digit[1-9]$/.test(e.code)
      ) {
        return;
      }

      const next: KeyBindings = { ...keyBindings };
      const existingAction = (
        Object.entries(next) as Array<[KeyAction, string]>
      ).find(([act, code]) => code === e.code && act !== capturingAction)?.[0];

      if (existingAction) {
        next[existingAction] = next[capturingAction];
      }
      next[capturingAction] = e.code;

      onUpdateKeyBindings(next);
      setCapturingAction(null);
    };

    window.addEventListener('keydown', handleCapture, true);
    return () => {
      window.removeEventListener('keydown', handleCapture, true);
    };
  }, [capturingAction, isOpen, keyBindings, onUpdateKeyBindings]);

  useEffect(() => {
    if (!isOpen || capturingAction) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [capturingAction, isOpen, onClose]);

  const handleLoadVoskArchive = async (file: File) => {
    setVoskBusy(true);
    setVoskNotice(null);
    try {
      const saved = await saveOfflineVoskModelFile(file);
      setVoskMeta(saved);
      setVoskNotice(`Cached "${saved.name}" locally for 100% offline speech tracking.`);
    } catch {
      setVoskNotice('Unable to cache offline model archive in local storage.');
    } finally {
      setVoskBusy(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl bg-[#0F172A] border border-slate-700/80 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
          <h2 className="font-display text-base font-semibold text-white">
            Studio Settings & Stealth Desktop
          </h2>
          <div className="flex items-center gap-2">
            {!isDesktop && <PWAInstallButton />}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 pt-3 border-b border-slate-800 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('desktop')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'desktop'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            Zoom Stealth & .exe
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('voice')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'voice'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            Offline Voice & Pacing
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('shortcuts')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'shortcuts'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            Shortcuts & Pedals
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('camera')}
            className={`flex items-center gap-2 px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
              activeTab === 'camera'
                ? 'border-sky-400 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Camera Guard
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {activeTab === 'desktop' && (
            <div className="space-y-5">
              {/* Runtime Status Strip */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    {isDesktop
                      ? 'Windows Desktop Stealth Active'
                      : 'Web Preview Mode — Ready for Windows .exe Packaging'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    {isDesktop
                      ? 'Running natively inside Electron with OS capture exclusion, global hotkeys, system tray, and %APPDATA% persistence.'
                      : 'All Interview Overlay, Q&A Deck, Bullet Mode, and Offline Voice features run here. Compile the included Electron wrapper on Windows for OS-level Zoom invisibility.'}
                  </p>
                </div>
                <Monitor className="w-5 h-5 text-sky-400 shrink-0" />
              </div>

              {/* Stealth Toggles */}
              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-950/60 overflow-hidden">
                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      Screen-Share Invisibility (WDA_EXCLUDEFROMCAPTURE)
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Excludes the CueGlass window from Zoom, Teams, Meet, OBS,
                      and Windows screenshots on Windows 10 2004+ and 11.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !settings.stealthCaptureProtection;
                      onUpdateSettings({ stealthCaptureProtection: next });
                      onSetCaptureProtection?.(next);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      settings.stealthCaptureProtection
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-900 text-slate-400 border-slate-700'
                    }`}
                  >
                    {settings.stealthCaptureProtection ? 'Protected' : 'Off'}
                  </button>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      Hide Overlay from Windows Taskbar & Alt-Tab
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Keeps CueGlass tucked cleanly in the Windows System Tray
                      during full-screen interviews.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = !settings.stealthHideTaskbar;
                      onUpdateSettings({ stealthHideTaskbar: next });
                      onSetHideFromTaskbar?.(next);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      settings.stealthHideTaskbar
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-slate-900 text-slate-400 border-slate-700'
                    }`}
                  >
                    {settings.stealthHideTaskbar ? 'Hidden' : 'Visible'}
                  </button>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      Auto-Disable Camera Monitor When Zoom Is Active
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Detects Zoom, Teams, Webex, or OBS and releases the webcam
                      automatically so your live call never shows a black feed.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        autoDisableCameraInZoom:
                          !settings.autoDisableCameraInZoom,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      settings.autoDisableCameraInZoom
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                        : 'bg-slate-900 text-slate-400 border-slate-700'
                    }`}
                  >
                    {settings.autoDisableCameraInZoom ? 'Auto-Guard On' : 'Off'}
                  </button>
                </div>
              </div>

              {/* Global Hotkey Table */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-slate-200">
                    Global OS Hotkeys (Work While Zoom Has Focus)
                  </p>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {stealthState?.globalShortcutsRegistered
                      ? 'Registered'
                      : 'Active in Windows .exe'}
                  </span>
                </div>
                <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-slate-950/60 overflow-hidden">
                  {GLOBAL_HOTKEY_REFERENCE.map((item) => (
                    <div
                      key={item.combo}
                      className="px-4 py-2 flex items-center justify-between gap-4 text-xs"
                    >
                      <span className="text-slate-300">{item.label}</span>
                      <span className="font-mono-tabular text-sky-300 whitespace-nowrap">
                        {item.combo}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Build Windows .exe Instructions */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Download className="w-3.5 h-3.5 text-sky-400" />
                  Build Standalone Windows .exe Installer & Portable Binary
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Export or clone this project onto any Windows 10/11 machine
                  (or trigger the included GitHub Actions workflow on{' '}
                  <span className="font-mono-tabular text-slate-200">
                    windows-latest
                  </span>
                  ) and run:
                </p>
                <div className="rounded-lg bg-black border border-slate-800 px-3 py-2 font-mono-tabular text-xs text-sky-300">
                  npm install &amp;&amp; npm run dist:win
                </div>
                <p className="text-[11px] text-slate-500">
                  Outputs both the NSIS Setup installer and single-file
                  CueGlass-Studio-Portable.exe inside the release folder.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'shortcuts' && (
            <>
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-slate-400 leading-relaxed">
                  Click any binding and press a new key to remap. Keys{' '}
                  <span className="font-mono-tabular text-slate-200">1–9</span>{' '}
                  jump directly to chapters.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateKeyBindings({ ...DEFAULT_KEY_BINDINGS })
                  }
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white bg-slate-800 border border-slate-700 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              </div>

              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl overflow-hidden bg-slate-950/60">
                {KEY_ACTION_ORDER.map((action) => {
                  const isCapturing = capturingAction === action;
                  return (
                    <div
                      key={action}
                      className="flex items-center justify-between px-4 py-2.5 gap-4"
                    >
                      <span className="text-xs font-medium text-slate-200">
                        {KEY_ACTION_LABELS[action]}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCapturingAction(isCapturing ? null : action)
                        }
                        className={`min-w-[110px] px-3 py-1.5 rounded-lg text-xs font-mono-tabular font-semibold border transition-colors ${
                          isCapturing
                            ? 'bg-sky-500/20 text-sky-300 border-sky-400'
                            : 'bg-slate-900 text-slate-100 border-slate-700 hover:border-slate-500'
                        }`}
                      >
                        {isCapturing
                          ? 'Press key...'
                          : formatKeyCodeLabel(keyBindings[action])}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Gamepad, Bluetooth Pedal & Analog Shuttle Support */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Gamepad2 className="w-4 h-4 text-sky-400" />
                    Bluetooth Pedals, Clickers & Analog Shuttle
                  </div>
                  <span className="font-mono-tabular text-[11px] text-slate-400">
                    {gamepads.length > 0
                      ? `${gamepads.length} device connected`
                      : 'No gamepad active'}
                  </span>
                </div>
                {gamepads.length > 0 ? (
                  <p className="text-xs text-emerald-400 truncate">
                    Detected: {gamepads.join(', ')}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Press any button on a Bluetooth pedal, presentation clicker,
                    or USB controller to activate. Digital: A/Start =
                    Play/Pause, B = Reset, D-Pad Up/Down = ±5 WPM. Analog stick
                    Y-axis works as a variable-speed forward/reverse shuttle
                    wheel.
                  </p>
                )}
              </div>
            </>
          )}

          {activeTab === 'voice' && (
            <div className="space-y-5">
              {/* Speech Engine Provider */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-200">
                  Voice-Sync Engine Mode
                </label>
                <div className="space-y-2">
                  {VOICE_PROVIDER_OPTIONS.map((opt) => {
                    const selected = settings.voiceEngineProvider === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ voiceEngineProvider: opt.value })
                        }
                        className={`w-full text-left p-3 rounded-xl border transition-colors ${
                          selected
                            ? 'bg-sky-500/10 border-sky-500/50'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">
                            {opt.label}
                          </span>
                          {selected && (
                            <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                          {opt.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Offline Vosk Model Loader */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-white">
                      Offline Vosk WASM Acoustic Model
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Load a compact Vosk archive (e.g.{' '}
                      <span className="font-mono-tabular text-slate-300">
                        vosk-model-small-en-us-0.15.tar.gz
                      </span>
                      ) once for 100% local speech tracking inside Windows .exe.
                    </p>
                  </div>
                </div>

                <input
                  ref={voskInputRef}
                  type="file"
                  accept=".gz,.tar.gz,.zip"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void handleLoadVoskArchive(f);
                      e.target.value = '';
                    }
                  }}
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-xs text-slate-300 font-mono-tabular truncate">
                    {voskMeta ? (
                      <span className="text-emerald-400">
                        Ready: {voskMeta.name}{' '}
                        {voskMeta.source === 'bundled'
                          ? '(Bundled)'
                          : `(${Math.round(voskMeta.sizeBytes / 1024 / 1024)} MB cached)`}
                      </span>
                    ) : (
                      <span className="text-slate-500">
                        No offline model loaded (Hotkey fallback active in .exe)
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={voskBusy}
                      onClick={() => voskInputRef.current?.click()}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors"
                    >
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                      {voskBusy ? 'Caching...' : 'Load Model (.tar.gz)'}
                    </button>
                    {voskMeta && voskMeta.source === 'indexeddb' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await clearOfflineVoskModel();
                          setVoskMeta(null);
                          setVoskNotice('Cleared cached offline model.');
                        }}
                        title="Remove cached model"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 bg-slate-900 border border-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                {voskNotice && (
                  <p className="text-[11px] text-sky-300">{voskNotice}</p>
                )}
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="voice-lang-select"
                  className="block text-xs font-semibold text-slate-200"
                >
                  Browser Web Speech Language
                </label>
                <select
                  id="voice-lang-select"
                  value={settings.voiceLanguage}
                  onChange={(e) =>
                    onUpdateSettings({ voiceLanguage: e.target.value })
                  }
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400"
                >
                  {VOICE_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.label} — {lang.code}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-400 leading-relaxed">
                  {speechSupported
                    ? 'Web Speech API is available in this browser session. Matches spoken numbers (30 ↔ thirty), ordinals, and contractions while skipping [directives].'
                    : 'Web Speech API is unavailable here. Use Offline Vosk WASM or Global Hotkey Scroll.'}
                </p>
              </div>

              <div className="pt-4 border-t border-slate-800 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      Hybrid Voice Cruise Smoothing
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Gently glides between speech recognition anchors to smooth
                      interim latency while you speak.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        voiceHybridCruise: !settings.voiceHybridCruise,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      settings.voiceHybridCruise
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    {settings.voiceHybridCruise ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      Honor [PAUSE Xs] Cue Auto-Dwell
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Automatically holds scrolling for the specified duration
                      when a timed pause cue reaches the eyeline.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        honorPauseCues: !settings.honorPauseCues,
                      })
                    }
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                      settings.honorPauseCues
                        ? 'bg-[#FACC15]/20 text-[#FACC15] border-[#FACC15]/40'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    {settings.honorPauseCues ? 'Enabled' : 'Disabled'}
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      Pre-Roll Countdown Duration
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Visual countdown before scrolling begins in Stage Mode.
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {([0, 3, 5, 10] as CountdownSeconds[]).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          onUpdateSettings({ countdownSeconds: sec })
                        }
                        className={`px-3 py-1.5 rounded-lg font-mono-tabular text-xs font-medium transition-colors ${
                          settings.countdownSeconds === sec
                            ? 'bg-sky-500 text-slate-950 font-semibold'
                            : 'bg-slate-950 text-slate-300 border border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">
                      Studio Countdown Beep
                    </p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Subtle Web Audio synthesized pip on each countdown tick.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        countdownBeep: !settings.countdownBeep,
                      })
                    }
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      settings.countdownBeep
                        ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    {settings.countdownBeep ? (
                      <>
                        <Volume2 className="w-3.5 h-3.5" />
                        Enabled
                      </>
                    ) : (
                      <>
                        <VolumeX className="w-3.5 h-3.5" />
                        Muted
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'camera' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Zoom & Meeting Camera Auto-Guard
                  </p>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Automatically disables CueGlass’s built-in Camera Monitor
                    whenever Zoom, Teams, Webex, or OBS is running (or when
                    entering Interview Overlay Mode) so your meeting webcam
                    never conflicts.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      autoDisableCameraInZoom:
                        !settings.autoDisableCameraInZoom,
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap shrink-0 ${
                    settings.autoDisableCameraInZoom
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  {settings.autoDisableCameraInZoom ? 'Auto-Guard On' : 'Off'}
                </button>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    Solo Creator Camera Framing & Recorder
                  </p>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Display a repositionable webcam or HDMI capture preview
                    beside the eyeline with multi-take `.webm` recording in Full
                    Stage Mode.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      showCameraMonitor: !settings.showCameraMonitor,
                    })
                  }
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    settings.showCameraMonitor
                      ? 'bg-sky-500 text-slate-950 hover:bg-sky-400'
                      : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                  }`}
                >
                  {settings.showCameraMonitor ? 'Monitor On' : 'Enable Monitor'}
                </button>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-slate-200">
                    Auto-Record Synced to Stage Roll
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                    Automatically starts recording the moment pre-roll finishes
                    and saves the take when you pause or finish the script.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      autoRecordOnRoll: !settings.autoRecordOnRoll,
                    })
                  }
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                    settings.autoRecordOnRoll
                      ? 'bg-red-500/20 text-red-300 border-red-500/40'
                      : 'bg-slate-900 text-slate-400 border-slate-700'
                  }`}
                >
                  {settings.autoRecordOnRoll ? 'Auto-REC On' : 'Manual'}
                </button>
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                Video takes remain 100% local in browser memory until you click
                Download. Closing the monitor or exiting Stage Mode immediately
                releases all camera and microphone tracks.
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-800 bg-slate-950/60 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
