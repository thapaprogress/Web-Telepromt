export type PrompterFontFamily = 'sans' | 'mono' | 'dyslexic';

export type EyelineStyle = 'band' | 'arrows' | 'line' | 'off';

export type TextColorPreset = '#FFFFFF' | '#FACC15' | '#38BDF8' | '#F87171';

export type CountdownSeconds = 0 | 3 | 5 | 10;

export type CameraDockPosition = 'top-center' | 'top-right' | 'top-left';

export type AppMode = 'editor' | 'stage' | 'interview-overlay';

export type StarTag = 'Key Point' | 'Situation' | 'Task' | 'Action' | 'Result';

export type OverlayViewMode = 'bullets' | 'roll';

export type WebcamAnchorPreset =
  | 'top-center'
  | 'top-left'
  | 'top-right'
  | 'custom';

export type VoiceEngineProvider =
  | 'auto'
  | 'offline-vosk'
  | 'web-speech'
  | 'manual-only';

export type DesktopGlobalShortcutAction =
  | 'togglePlay'
  | 'speedUp'
  | 'speedDown'
  | 'prevCard'
  | 'nextCard'
  | 'toggleGhost'
  | 'panicHide'
  | 'openQuickJump';

export interface CueBullet {
  id: string;
  tag: StarTag;
  text: string;
}

export interface InterviewCueCard {
  id: string;
  question: string;
  category: string;
  keywords: string[];
  bullets: CueBullet[];
  fullScript: string;
  updatedAt: number;
}

export interface DesktopStealthState {
  isDesktop: boolean;
  platform: string;
  windowMode: 'studio' | 'interview-overlay';
  captureProtection: boolean;
  hideFromTaskbar: boolean;
  clickThroughGhost: boolean;
  overlayOpacity: number; // 35 - 100
  webcamPreset: WebcamAnchorPreset;
  isHidden: boolean;
  detectedMeetingApp: string | null;
  globalShortcutsRegistered: boolean;
}

export interface CueGlassDesktopBridge {
  isDesktop: true;
  platform: string;
  getStealthState: () => Promise<DesktopStealthState>;
  setWindowMode: (
    mode: 'studio' | 'interview-overlay',
    preset?: WebcamAnchorPreset
  ) => Promise<DesktopStealthState>;
  setCaptureProtection: (enabled: boolean) => Promise<DesktopStealthState>;
  setHideFromTaskbar: (hidden: boolean) => Promise<DesktopStealthState>;
  setClickThroughGhost: (enabled: boolean) => Promise<DesktopStealthState>;
  setTemporaryMouseCapture: (capture: boolean) => void;
  setOverlayOpacity: (opacityPercent: number) => Promise<DesktopStealthState>;
  snapOverlayToWebcam: (
    preset: WebcamAnchorPreset
  ) => Promise<DesktopStealthState>;
  togglePanicHide: () => Promise<DesktopStealthState>;
  minimizeWindow?: () => Promise<void>;
  toggleMaximizeWindow?: () => Promise<void>;
  closeWindow?: () => Promise<void>;
  openMonitorWindow?: (queryAndHash: string) => Promise<boolean>;
  loadStudioDiskBackup: () => Promise<string | null>;
  saveStudioDiskBackup: (json: string) => Promise<boolean>;
  getBundledVoskModelUrl: () => Promise<string | null>;
  onGlobalShortcut: (
    listener: (action: DesktopGlobalShortcutAction) => void
  ) => () => void;
  onStealthStateChanged: (
    listener: (state: DesktopStealthState) => void
  ) => () => void;
  onMeetingAppDetected: (
    listener: (appName: string | null) => void
  ) => () => void;
}

declare global {
  interface Window {
    cueglassDesktop?: CueGlassDesktopBridge;
  }
}

export type KeyAction =
  | 'togglePlay'
  | 'speedUp'
  | 'speedDown'
  | 'nudgeBack'
  | 'nudgeForward'
  | 'resetTop'
  | 'toggleMirrorH'
  | 'toggleVoiceSync'
  | 'toggleFullscreen';

export type KeyBindings = Record<KeyAction, string>;

export interface ScriptSnapshot {
  id: string;
  timestamp: number;
  label: string;
  content: string;
}

export interface ScriptItem {
  id: string;
  title: string;
  folder: string;
  content: string;
  createdAt: number;
  updatedAt: number;
  snapshots?: ScriptSnapshot[];
}

export interface PrompterSettings {
  wpm: number;
  fontSize: number; // 24 - 140
  lineHeight: number; // 1.2 - 2.2
  horizontalMargin: number; // 10 - 45 (%)
  fontFamily: PrompterFontFamily;
  textColor: TextColorPreset;
  eyelineStyle: EyelineStyle;
  eyelinePosition: number; // 15 - 50 (%)
  edgeFade: boolean;
  mirrorH: boolean;
  mirrorV: boolean;
  countdownSeconds: CountdownSeconds;
  countdownBeep: boolean;
  voiceLanguage: string;
  voiceEngineProvider: VoiceEngineProvider;
  showCameraMonitor: boolean;
  honorPauseCues: boolean;
  voiceHybridCruise: boolean;
  autoRecordOnRoll: boolean;
  cameraDockPosition: CameraDockPosition;
  cameraOpacity: number; // 40 - 100
  overlayOpacity: number; // 35 - 100
  overlayViewMode: OverlayViewMode;
  overlayWebcamPreset: WebcamAnchorPreset;
  stealthCaptureProtection: boolean;
  stealthHideTaskbar: boolean;
  autoDisableCameraInZoom: boolean;
}

export interface WordToken {
  id: string;
  rawWord: string;
  normalizedWord: string;
  isDirective: boolean;
  isHighlighted: boolean;
  spokenIndex: number; // -1 for directives
  blockIndex: number;
  pauseSeconds?: number; // populated for [PAUSE Xs] cues
}

export interface SpeakerTag {
  name: string;
  color: string;
}

export interface ScriptBlock {
  id: string;
  lineIndex: number; // exact 0-based line index in raw script content
  type: 'paragraph' | 'chapter' | 'empty';
  chapterId?: string;
  chapterTitle?: string;
  speaker?: SpeakerTag;
  rawLine?: string;
  tokens: WordToken[];
  spokenWordCount: number;
}

export interface ChapterMarker {
  id: string;
  index: number; // 1-based chapter order
  title: string;
  blockIndex: number;
  firstTokenId: string | null;
  firstSpokenIndex: number;
}

export interface ParsedScript {
  blocks: ScriptBlock[];
  allTokens: WordToken[];
  spokenTokens: WordToken[];
  pauseTokens: WordToken[];
  spokenWordCount: number;
  directiveCount: number;
  chapters: ChapterMarker[];
  speakers: SpeakerTag[];
}

export type VoiceSyncStatus =
  | 'idle'
  | 'loading-model'
  | 'listening'
  | 'unsupported'
  | 'denied'
  | 'manual-fallback'
  | 'error';

export type ActiveVoiceEngine = 'offline-vosk' | 'web-speech' | 'manual';

export interface VoiceSyncState {
  enabled: boolean;
  status: VoiceSyncStatus;
  activeEngine: ActiveVoiceEngine;
  modelReady: boolean;
  modelLabel: string | null;
  modelProgress: number; // 0 - 100
  errorMessage: string | null;
  lastHeard: string;
  matchedSpokenIndex: number;
  matchedTokenId: string | null;
  audioLevel: number; // 0 to 1 live mic input VU meter
  lastMatchAt: number;
}

export interface PauseDwellState {
  tokenId: string;
  label: string;
  totalSeconds: number;
  remainingSeconds: number;
}

export interface PrompterTelemetry {
  progress: number; // 0 to 1
  elapsedSeconds: number;
  remainingSeconds: number;
  offsetY: number;
  maxOffsetY: number;
  activePauseDwell: PauseDwellState | null;
}

export interface StorageSchema {
  version: number;
  scripts: ScriptItem[];
  activeScriptId: string;
  folders: string[];
  rundownScriptIds: string[];
  interviewCards: InterviewCueCard[];
  activeCardId: string;
  settings: PrompterSettings;
  keyBindings: KeyBindings;
}

export interface BroadcastSyncMessage {
  senderId: string;
  type:
    | 'PING'
    | 'PONG'
    | 'REQUEST_SYNC'
    | 'STATE_SYNC'
    | 'SCROLL_SYNC'
    | 'CHAPTER_JUMP'
    | 'RESET_TOP';
  payload?: {
    script?: ScriptItem;
    settings?: PrompterSettings;
    isPlaying?: boolean;
    progress?: number;
    countdownRemaining?: number | null;
    chapterIndex?: number;
    sourceLabel?: string;
    sentAt?: number;
  };
}

export const VOICE_LANGUAGES: ReadonlyArray<{ code: string; label: string }> = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'en-AU', label: 'English (Australia)' },
  { code: 'hi-IN', label: 'Hindi (India)' },
  { code: 'es-ES', label: 'Spanish (Spain)' },
  { code: 'es-MX', label: 'Spanish (Mexico)' },
  { code: 'fr-FR', label: 'French (France)' },
  { code: 'de-DE', label: 'German (Germany)' },
  { code: 'pt-BR', label: 'Portuguese (Brazil)' },
  { code: 'ja-JP', label: 'Japanese (Japan)' },
];

export const KEY_ACTION_LABELS: Record<KeyAction, string> = {
  togglePlay: 'Play / Pause',
  speedUp: 'Increase Speed (+5 WPM)',
  speedDown: 'Decrease Speed (-5 WPM)',
  nudgeBack: 'Nudge Backward (150px)',
  nudgeForward: 'Nudge Forward (150px)',
  resetTop: 'Reset to Top',
  toggleMirrorH: 'Toggle Horizontal Mirror',
  toggleVoiceSync: 'Toggle Voice-Sync',
  toggleFullscreen: 'Toggle Fullscreen',
};

export const GLOBAL_HOTKEY_REFERENCE: ReadonlyArray<{
  combo: string;
  label: string;
}> = [
  { combo: 'Ctrl + Shift + H', label: 'Instant Panic-Hide / Focus-Safe Show' },
  { combo: 'Ctrl + Shift + Space', label: 'Play / Pause Scroll' },
  { combo: 'Ctrl + Shift + G', label: 'Toggle Click-Through Ghost Mode' },
  { combo: 'Ctrl + Shift + Up / Down', label: 'Speed +5 / -5 WPM (or Step)' },
  { combo: 'Ctrl + Shift + Left / Right', label: 'Previous / Next Q&A Card' },
  { combo: 'Ctrl + Shift + K', label: 'Focus Instant Q&A Keyword Jump' },
];
