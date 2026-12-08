import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  Check,
  ChevronRight,
  ExternalLink,
  FastForward,
  FlipHorizontal2,
  FlipVertical2,
  ListTree,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Minus,
  Monitor,
  MonitorCheck,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Settings,
  Shield,
  SlidersHorizontal,
  Sun,
  Timer,
  X,
} from 'lucide-react';
import type {
  BroadcastSyncMessage,
  CountdownSeconds,
  DesktopGlobalShortcutAction,
  EyelineStyle,
  KeyAction,
  KeyBindings,
  PrompterFontFamily,
  PrompterSettings,
  ScriptBlock,
  ScriptItem,
  TextColorPreset,
} from '../types/teleprompter';
import {
  formatTimeMMSS,
  parseScript,
  updateScriptLine,
} from '../utils/scriptParser';
import {
  usePrompterEngine,
  type BlockPacingSegment,
  type PauseCueMeasurement,
} from '../hooks/usePrompterEngine';
import { useVoiceSync } from '../hooks/useVoiceSync';
import {
  useCountdownBeep,
  useFullscreen,
  usePeripheralControls,
  useWakeLock,
} from '../hooks/useHardwareApis';
import { useBroadcastSync } from '../hooks/useBroadcastSync';
import { CameraMonitor } from './CameraMonitor';

export interface PrompterStageProps {
  script: ScriptItem;
  settings: PrompterSettings;
  keyBindings: KeyBindings;
  isSettingsOpen: boolean;
  isMonitorWindow?: boolean;
  monitorSourceLabel?: string;
  monitorHref?: string;
  onOpenMonitorClick?: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  canInlineEdit?: boolean;
  detectedMeetingApp?: string | null;
  isStealthStage?: boolean;
  overlayOpacity?: number;
  lastGlobalShortcut?: { action: DesktopGlobalShortcutAction; seq: number } | null;
  onToggleStealthStage?: () => void;
  onSetOverlayOpacity?: (opacity: number) => void;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onInlineEditScript?: (nextContent: string) => void;
  onRemoteScriptReceive?: (script: ScriptItem, sourceLabel?: string) => void;
  onExitStage: () => void;
  onOpenSettings: () => void;
}

const TEXT_COLOR_PRESETS: ReadonlyArray<{
  value: TextColorPreset;
  label: string;
}> = [
  { value: '#FFFFFF', label: 'White' },
  { value: '#FACC15', label: 'Yellow' },
  { value: '#38BDF8', label: 'Cyan' },
  { value: '#F87171', label: 'Coral' },
];

const EYELINE_OPTIONS: ReadonlyArray<{ value: EyelineStyle; label: string }> = [
  { value: 'band', label: 'Band' },
  { value: 'arrows', label: 'Arrows' },
  { value: 'line', label: 'Line' },
  { value: 'off', label: 'Off' },
];

const FONT_OPTIONS: ReadonlyArray<{
  value: PrompterFontFamily;
  label: string;
}> = [
  { value: 'sans', label: 'Sans' },
  { value: 'mono', label: 'Mono' },
  { value: 'dyslexic', label: 'Dyslexic' },
];

export function PrompterStage({
  script,
  settings,
  keyBindings,
  isSettingsOpen,
  isMonitorWindow = false,
  monitorSourceLabel,
  monitorHref = '?stage=monitor',
  onOpenMonitorClick,
  canInlineEdit = true,
  detectedMeetingApp = null,
  isStealthStage = false,
  overlayOpacity = 88,
  lastGlobalShortcut = null,
  onToggleStealthStage,
  onSetOverlayOpacity,
  onUpdateSettings,
  onInlineEditScript,
  onRemoteScriptReceive,
  onExitStage,
  onOpenSettings,
}: PrompterStageProps) {
  const parsed = useMemo(() => parseScript(script.content), [script.content]);

  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceSyncEnabled, setVoiceSyncEnabled] = useState(false);
  const [countdownRemaining, setCountdownRemaining] = useState<number | null>(
    null
  );
  const [hudVisible, setHudVisible] = useState(true);
  const [chaptersOpen, setChaptersOpen] = useState(false);
  const [controlsPopoverOpen, setControlsPopoverOpen] = useState(false);
  const [gestureNotice, setGestureNotice] = useState<string | null>(null);
  const [editingBlock, setEditingBlock] = useState<{
    lineIndex: number;
    draft: string;
  } | null>(null);

  useEffect(() => {
    if (!lastGlobalShortcut) return;
    const { action } = lastGlobalShortcut;
    if (action === 'togglePlay') {
      setIsPlaying((v) => !v);
    } else if (action === 'speedUp') {
      onUpdateSettings({ wpm: Math.min(350, settings.wpm + 10) });
    } else if (action === 'speedDown') {
      onUpdateSettings({ wpm: Math.max(40, settings.wpm - 10) });
    }
  }, [lastGlobalShortcut, onUpdateSettings, settings.wpm]);

  const hudTimerRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const gestureNoticeTimerRef = useRef<number | null>(null);
  const tokenDomMapRef = useRef<Map<string, HTMLSpanElement>>(new Map());
  const blockDomMapRef = useRef<Map<string, HTMLElement>>(new Map());
  const chapterDomMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const lastTapTimeRef = useRef<number>(0);

  // Two-finger tablet gesture state (pinch font size + two-finger vertical swipe WPM)
  const touchGestureRef = useRef<{
    active: boolean;
    initialDist: number;
    initialFontSize: number;
    initialMidY: number;
    initialWpm: number;
  }>({
    active: false,
    initialDist: 0,
    initialFontSize: settings.fontSize,
    initialMidY: 0,
    initialWpm: settings.wpm,
  });

  const playBeep = useCountdownBeep();
  const { isFullscreen, toggleFullscreen, exitFullscreen } = useFullscreen();
  const { isWakeLocked } = useWakeLock(isPlaying || voiceSyncEnabled);

  const showGestureBadge = useCallback((label: string) => {
    setGestureNotice(label);
    if (gestureNoticeTimerRef.current !== null) {
      window.clearTimeout(gestureNoticeTimerRef.current);
    }
    gestureNoticeTimerRef.current = window.setTimeout(() => {
      setGestureNotice(null);
    }, 1100);
  }, []);

  const contentRefHolder = useRef<HTMLDivElement | null>(null);
  const eyelineInnerYRef = useRef<number>(256);

  const getElementOffsetWithinContent = useCallback(
    (el: HTMLElement | null): number | null => {
      const contentEl = contentRefHolder.current;
      if (!el || !contentEl) return null;
      let y = 0;
      let node: HTMLElement | null = el;
      while (node && node !== contentEl) {
        y += node.offsetTop;
        node = node.offsetParent as HTMLElement | null;
      }
      return y;
    },
    []
  );

  // Measure [PAUSE Xs] trigger offsets inside contentRef for true auto-dwell
  const measurePauseCues = useCallback((): PauseCueMeasurement[] => {
    const cues: PauseCueMeasurement[] = [];
    for (const tok of parsed.pauseTokens) {
      if (!tok.pauseSeconds) continue;
      const el = tokenDomMapRef.current.get(tok.id) || null;
      const top = getElementOffsetWithinContent(el);
      if (top !== null) {
        cues.push({
          tokenId: tok.id,
          label: tok.rawWord,
          seconds: tok.pauseSeconds,
          triggerOffsetY: Math.max(0, top - eyelineInnerYRef.current),
        });
      }
    }
    cues.sort((a, b) => a.triggerOffsetY - b.triggerOffsetY);
    return cues;
  }, [getElementOffsetWithinContent, parsed.pauseTokens]);

  // Measure per-paragraph heights and spoken word counts for piecewise WPM pacing
  const measureBlockSegments = useCallback((): BlockPacingSegment[] => {
    const segments: BlockPacingSegment[] = [];
    for (const block of parsed.blocks) {
      if (block.type !== 'paragraph' || block.spokenWordCount < 1) continue;
      const el = blockDomMapRef.current.get(block.id) || null;
      const top = getElementOffsetWithinContent(el);
      if (top !== null && el) {
        const startOffsetY = Math.max(0, top - eyelineInnerYRef.current);
        segments.push({
          startOffsetY,
          endOffsetY: startOffsetY + el.offsetHeight,
          spokenWords: block.spokenWordCount,
          height: el.offsetHeight,
        });
      }
    }
    return segments;
  }, [getElementOffsetWithinContent, parsed.blocks]);

  // Refs to coordinate voice-sync, engine, and BroadcastChannel without circular deps
  const setWordPointerRef = useRef<(idx: number) => void>(() => undefined);
  const broadcastScrollRef = useRef<(progress: number) => void>(() => undefined);
  const lastRemoteProgressRef = useRef<number>(-1);
  const lastVoiceMatchAtRef = useRef<number>(0);

  // Binary search over spoken token DOM offsets to re-sync Voice-Sync after manual scrub/wheel/nudge
  const syncVoicePointerToOffset = useCallback(
    (currentOffsetY: number) => {
      const tokens = parsed.spokenTokens;
      if (tokens.length === 0) return;

      const targetContentY = currentOffsetY + eyelineInnerYRef.current;
      let lo = 0;
      let hi = tokens.length - 1;
      let bestIdx = 0;

      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        const el = tokenDomMapRef.current.get(tokens[mid].id) || null;
        const top = getElementOffsetWithinContent(el);
        if (top === null) {
          lo = mid + 1;
          continue;
        }
        bestIdx = mid;
        if (top < targetContentY) {
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }

      setWordPointerRef.current(bestIdx);
    },
    [getElementOffsetWithinContent, parsed.spokenTokens]
  );

  const lastSyncedScriptIdRef = useRef<string>(script.id);
  const monitorPeerConnectedRef = useRef<boolean>(false);

  const engine = usePrompterEngine({
    wpm: settings.wpm,
    spokenWordCount: parsed.spokenWordCount,
    // When Monitor is live-linked to Producer, let 16Hz smoothSyncToProgress drive 120fps easing
    // without competing velocity loops across different aspect ratios.
    isPlaying: isMonitorWindow && monitorPeerConnectedRef.current ? false : isPlaying,
    isVoiceSyncActive: isMonitorWindow ? false : voiceSyncEnabled,
    voiceHybridCruise: settings.voiceHybridCruise,
    lastVoiceMatchAt: lastVoiceMatchAtRef.current,
    honorPauseCues: isMonitorWindow ? false : settings.honorPauseCues,
    mirrorV: settings.mirrorV,
    eyelinePosition: settings.eyelinePosition,
    measurePauseCues,
    measureBlockSegments,
    onReachEnd: () => {
      setIsPlaying(false);
    },
    onUserScrubEnd: (offsetY) => {
      syncVoicePointerToOffset(offsetY);
      if (!isMonitorWindow) {
        const maxY = engineRef.current?.telemetry.maxOffsetY ?? 0;
        if (maxY > 0) {
          broadcastScrollRef.current(Math.min(1, Math.max(0, offsetY / maxY)));
        }
      }
    },
    onProgressSync: (progress) => {
      if (
        !isMonitorWindow &&
        Math.abs(progress - lastRemoteProgressRef.current) > 0.0004
      ) {
        lastRemoteProgressRef.current = progress;
        broadcastScrollRef.current(progress);
      }
    },
  });

  const engineRef = useRef(engine);
  engineRef.current = engine;
  contentRefHolder.current = engine.contentRef.current;
  eyelineInnerYRef.current = engine.eyelineInnerY;

  const latestProducerPayloadRef = useRef({
    script,
    settings,
    isPlaying,
    countdownRemaining,
    sourceLabel: monitorSourceLabel,
  });
  latestProducerPayloadRef.current = {
    script,
    settings,
    isPlaying,
    countdownRemaining,
    sourceLabel: monitorSourceLabel,
  };

  // Reset scroll cleanly when the active script switches in Monitor mode
  useEffect(() => {
    if (lastSyncedScriptIdRef.current !== script.id) {
      lastSyncedScriptIdRef.current = script.id;
      lastRemoteProgressRef.current = -1;
      engineRef.current.resetToTop();
    }
  }, [script.id]);

  const handleVoiceWordMatched = useCallback(
    (tokenId: string) => {
      const el = tokenDomMapRef.current.get(tokenId) || null;
      const topWithinContent = getElementOffsetWithinContent(el);
      if (topWithinContent !== null) {
        engineRef.current.scrollToElementOffset(topWithinContent, false);
      }
    },
    [getElementOffsetWithinContent]
  );

  const { voiceState, setWordPointer, resetWordPointer } = useVoiceSync({
    enabled: !isMonitorWindow && voiceSyncEnabled,
    language: settings.voiceLanguage,
    provider: settings.voiceEngineProvider,
    spokenTokens: parsed.spokenTokens,
    onWordMatched: handleVoiceWordMatched,
    onDisableRequested: () => setVoiceSyncEnabled(false),
  });

  setWordPointerRef.current = setWordPointer;
  lastVoiceMatchAtRef.current = voiceState.lastMatchAt;

  // Dual-Window Producer / Beam-Splitter Monitor Sync via BroadcastChannel + storage bus
  const handleBroadcastMessage = useCallback(
    (msg: BroadcastSyncMessage) => {
      if (!isMonitorWindow) return;

      if (msg.type === 'STATE_SYNC' && msg.payload) {
        const incomingScript = msg.payload.script;
        const scriptChanged =
          Boolean(incomingScript) &&
          incomingScript?.id !== lastSyncedScriptIdRef.current;

        if (incomingScript && onRemoteScriptReceive) {
          onRemoteScriptReceive(incomingScript, msg.payload.sourceLabel);
        }
        if (msg.payload.settings) {
          // Preserve Monitor-local mirror flips if user toggled them on the glass
          const {
            showCameraMonitor: _omitCam,
            ...syncedSettings
          } = msg.payload.settings;
          void _omitCam;
          onUpdateSettings({
            ...syncedSettings,
            showCameraMonitor: false,
          });
        }
        if (typeof msg.payload.isPlaying === 'boolean') {
          setIsPlaying(msg.payload.isPlaying);
        }
        if (msg.payload.countdownRemaining !== undefined) {
          setCountdownRemaining(msg.payload.countdownRemaining);
        }
        if (typeof msg.payload.progress === 'number') {
          const targetProgress = msg.payload.progress;
          if (scriptChanged) {
            // Wait one frame for the new script DOM height to measure before positioning
            window.requestAnimationFrame(() => {
              engineRef.current.smoothSyncToProgress(targetProgress, true);
            });
          } else {
            engineRef.current.smoothSyncToProgress(targetProgress, false);
          }
        }
      } else if (
        msg.type === 'SCROLL_SYNC' &&
        typeof msg.payload?.progress === 'number'
      ) {
        engineRef.current.smoothSyncToProgress(msg.payload.progress, false);
      } else if (msg.type === 'RESET_TOP') {
        setIsPlaying(false);
        engineRef.current.resetToTop();
        resetWordPointer();
      }
    },
    [
      isMonitorWindow,
      onRemoteScriptReceive,
      onUpdateSettings,
      resetWordPointer,
    ]
  );

  const postSyncRef = useRef<
    (
      type: BroadcastSyncMessage['type'],
      payload?: BroadcastSyncMessage['payload']
    ) => void
  >(() => undefined);

  const handleSyncRequested = useCallback(() => {
    if (isMonitorWindow) return;
    const snap = latestProducerPayloadRef.current;
    postSyncRef.current('STATE_SYNC', {
      script: snap.script,
      settings: snap.settings,
      isPlaying: snap.isPlaying,
      countdownRemaining: snap.countdownRemaining,
      progress: engineRef.current.getCurrentProgress(),
      sourceLabel: snap.sourceLabel,
    });
  }, [isMonitorWindow]);

  const { peerConnected, postSync, requestSync } = useBroadcastSync({
    enabled: true,
    role: isMonitorWindow ? 'monitor' : 'producer',
    onMessage: handleBroadcastMessage,
    onSyncRequested: handleSyncRequested,
  });

  postSyncRef.current = postSync;
  monitorPeerConnectedRef.current = peerConnected;

  broadcastScrollRef.current = (progress: number) => {
    if (peerConnected) {
      postSync('SCROLL_SYNC', { progress });
    }
  };

  // Push live state changes to synced peer window
  useEffect(() => {
    if (!peerConnected || isMonitorWindow) return;
    postSync('STATE_SYNC', {
      script,
      settings,
      isPlaying,
      countdownRemaining,
      progress: engineRef.current.getCurrentProgress(),
      sourceLabel: monitorSourceLabel,
    });
  }, [
    countdownRemaining,
    isMonitorWindow,
    isPlaying,
    monitorSourceLabel,
    peerConnected,
    postSync,
    script,
    settings,
  ]);

  useEffect(() => {
    if ((isSettingsOpen || editingBlock) && isPlaying) {
      setIsPlaying(false);
    }
  }, [editingBlock, isPlaying, isSettingsOpen]);

  const cancelCountdown = useCallback(() => {
    if (countdownTimerRef.current !== null) {
      window.clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    setCountdownRemaining(null);
  }, []);

  useEffect(() => {
    return () => {
      cancelCountdown();
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
      if (gestureNoticeTimerRef.current !== null) {
        window.clearTimeout(gestureNoticeTimerRef.current);
      }
    };
  }, [cancelCountdown]);

  const startPlaybackWithCountdown = useCallback(() => {
    cancelCountdown();
    if (settings.countdownSeconds <= 0) {
      if (settings.countdownBeep) playBeep(true);
      setIsPlaying(true);
      return;
    }

    let remaining = settings.countdownSeconds;
    setCountdownRemaining(remaining);
    if (settings.countdownBeep) playBeep(false);

    countdownTimerRef.current = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        if (countdownTimerRef.current !== null) {
          window.clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        setCountdownRemaining(null);
        if (settings.countdownBeep) playBeep(true);
        setIsPlaying(true);
      } else {
        setCountdownRemaining(remaining);
        if (settings.countdownBeep) playBeep(false);
      }
    }, 1000);
  }, [
    cancelCountdown,
    playBeep,
    settings.countdownBeep,
    settings.countdownSeconds,
  ]);

  const handleTogglePlay = useCallback(() => {
    if (countdownRemaining !== null) {
      cancelCountdown();
      return;
    }
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (voiceSyncEnabled) {
        setVoiceSyncEnabled(false);
      }
      startPlaybackWithCountdown();
    }
  }, [
    cancelCountdown,
    countdownRemaining,
    isPlaying,
    startPlaybackWithCountdown,
    voiceSyncEnabled,
  ]);

  const handleResetTop = useCallback(() => {
    cancelCountdown();
    setIsPlaying(false);
    engine.resetToTop();
    resetWordPointer();
    if (peerConnected) postSync('RESET_TOP');
  }, [cancelCountdown, engine, peerConnected, postSync, resetWordPointer]);

  const handleJumpChapter = useCallback(
    (chapterOneBasedIndex: number) => {
      const target = parsed.chapters[chapterOneBasedIndex - 1];
      if (!target) return;
      const el =
        chapterDomMapRef.current.get(target.id) ||
        (target.firstTokenId
          ? tokenDomMapRef.current.get(target.firstTokenId)
          : null) ||
        null;
      const offsetTop = getElementOffsetWithinContent(el);
      if (offsetTop !== null) {
        engine.scrollToElementOffset(offsetTop, false);
        setWordPointer(target.firstSpokenIndex);
      }
      setChaptersOpen(false);
    },
    [engine, getElementOffsetWithinContent, parsed.chapters, setWordPointer]
  );

  const handleToggleVoiceSync = useCallback(() => {
    cancelCountdown();
    setVoiceSyncEnabled((prev) => {
      const next = !prev;
      if (next) {
        setIsPlaying(false);
      }
      return next;
    });
  }, [cancelCountdown]);

  const handlePeripheralAction = useCallback(
    (action: KeyAction) => {
      switch (action) {
        case 'togglePlay':
          handleTogglePlay();
          break;
        case 'speedUp':
          onUpdateSettings({ wpm: Math.min(300, settings.wpm + 5) });
          break;
        case 'speedDown':
          onUpdateSettings({ wpm: Math.max(40, settings.wpm - 5) });
          break;
        case 'nudgeBack':
          engine.nudgeByPixels(-150);
          break;
        case 'nudgeForward':
          engine.nudgeByPixels(150);
          break;
        case 'resetTop':
          handleResetTop();
          break;
        case 'toggleMirrorH':
          onUpdateSettings({ mirrorH: !settings.mirrorH });
          break;
        case 'toggleVoiceSync':
          handleToggleVoiceSync();
          break;
        case 'toggleFullscreen':
          void toggleFullscreen();
          break;
      }
    },
    [
      engine,
      handleResetTop,
      handleTogglePlay,
      handleToggleVoiceSync,
      onUpdateSettings,
      settings.mirrorH,
      settings.wpm,
      toggleFullscreen,
    ]
  );

  usePeripheralControls(!isSettingsOpen && !editingBlock, keyBindings, {
    onAction: handlePeripheralAction,
    onJumpChapter: handleJumpChapter,
    onShuttleAxis: engine.setShuttleInput,
  });

  // Tablet Multi-Touch Gestures: Pinch font size, 2-finger vertical swipe WPM, double-tap Play/Pause
  const handleTouchStartStage = (e: React.TouchEvent) => {
    pokeHud();
    if (e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midY = (t1.clientY + t2.clientY) / 2;
      touchGestureRef.current = {
        active: true,
        initialDist: Math.max(1, dist),
        initialFontSize: settings.fontSize,
        initialMidY: midY,
        initialWpm: settings.wpm,
      };
    } else if (e.touches.length === 1) {
      const now = Date.now();
      if (now - lastTapTimeRef.current < 280) {
        lastTapTimeRef.current = 0;
        handleTogglePlay();
        showGestureBadge(isPlaying ? 'Paused' : 'Rolling');
      } else {
        lastTapTimeRef.current = now;
      }
    }
  };

  const handleTouchMoveStage = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && touchGestureRef.current.active) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      const midY = (t1.clientY + t2.clientY) / 2;
      const scale = dist / touchGestureRef.current.initialDist;
      const dy = touchGestureRef.current.initialMidY - midY;

      if (Math.abs(scale - 1) > 0.06) {
        const nextSize = Math.min(
          140,
          Math.max(
            24,
            Math.round((touchGestureRef.current.initialFontSize * scale) / 2) * 2
          )
        );
        if (nextSize !== settings.fontSize) {
          onUpdateSettings({ fontSize: nextSize });
          showGestureBadge(`Font ${nextSize}px`);
        }
      } else if (Math.abs(dy) > 18) {
        const wpmDelta = Math.round(dy / 16) * 5;
        const nextWpm = Math.min(
          300,
          Math.max(40, touchGestureRef.current.initialWpm + wpmDelta)
        );
        if (nextWpm !== settings.wpm) {
          onUpdateSettings({ wpm: nextWpm });
          showGestureBadge(`${nextWpm} WPM`);
        }
      }
    }
  };

  const handleTouchEndStage = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      touchGestureRef.current.active = false;
    }
  };

  // Auto-hide HUD after 2.5 seconds of pointer inactivity during active playback
  const pokeHud = useCallback(() => {
    setHudVisible(true);
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = null;
    }
    const shouldAutoHide =
      (isPlaying || voiceSyncEnabled) &&
      !chaptersOpen &&
      !controlsPopoverOpen &&
      !isSettingsOpen &&
      !editingBlock &&
      countdownRemaining === null;

    if (shouldAutoHide) {
      hudTimerRef.current = window.setTimeout(() => {
        setHudVisible(false);
      }, 2500);
    }
  }, [
    chaptersOpen,
    controlsPopoverOpen,
    countdownRemaining,
    editingBlock,
    isPlaying,
    isSettingsOpen,
    voiceSyncEnabled,
  ]);

  useEffect(() => {
    pokeHud();
  }, [pokeHud]);

  const openInlineBlockEditor = (block: ScriptBlock) => {
    if (!canInlineEdit || !onInlineEditScript || isPlaying) return;
    setEditingBlock({
      lineIndex: block.lineIndex,
      draft: block.rawLine ?? '',
    });
  };

  const commitInlineEdit = () => {
    if (!editingBlock || !onInlineEditScript) return;
    const updated = updateScriptLine(
      script.content,
      editingBlock.lineIndex,
      editingBlock.draft
    );
    onInlineEditScript(updated);
    setEditingBlock(null);
  };

  const fontClass =
    settings.fontFamily === 'mono'
      ? 'font-prompter-mono'
      : settings.fontFamily === 'dyslexic'
      ? 'font-prompter-dyslexic'
      : 'font-prompter-sans';

  const mirrorTransform = `scaleX(${settings.mirrorH ? -1 : 1}) scaleY(${
    settings.mirrorV ? -1 : 1
  })`;

  const handleExit = async () => {
    cancelCountdown();
    setIsPlaying(false);
    setVoiceSyncEnabled(false);
    if (isFullscreen) {
      await exitFullscreen();
    }
    onExitStage();
  };

  const activePause = engine.telemetry.activePauseDwell;

  return (
    <div
      style={
        isStealthStage
          ? {
              backgroundColor: `rgba(9, 13, 22, ${(
                Math.max(0.35, Math.min(1, overlayOpacity / 100)) * 0.78
              ).toFixed(2)})`,
            }
          : undefined
      }
      className={`fixed inset-0 text-white select-none overflow-hidden ${
        isStealthStage ? 'backdrop-blur-[2px]' : 'bg-black'
      }`}
      onMouseMove={pokeHud}
      onTouchStart={handleTouchStartStage}
      onTouchMove={handleTouchMoveStage}
      onTouchEnd={handleTouchEndStage}
    >
      {/* Mirrored OLED Script Viewport (ONLY this inner container is ever mirrored) */}
      <div
        ref={engine.viewportRef}
        onWheel={engine.handleWheel}
        onPointerDown={engine.handlePointerDown}
        onPointerMove={engine.handlePointerMove}
        onPointerUp={engine.handlePointerUp}
        onPointerCancel={engine.handlePointerUp}
        className={`absolute inset-0 overflow-hidden touch-none cursor-grab active:cursor-grabbing ${
          settings.edgeFade ? 'prompter-edge-fade' : ''
        }`}
        style={{
          transform: mirrorTransform,
          transformOrigin: 'center center',
        }}
      >
        <div
          ref={engine.contentRef}
          className={fontClass}
          style={{
            willChange: 'transform',
            transform: 'translate3d(0, 0px, 0)',
            paddingTop: `${Math.round(engine.eyelineInnerY)}px`,
            paddingBottom: `${Math.round(engine.viewportHeight)}px`,
            paddingLeft: `${settings.horizontalMargin}%`,
            paddingRight: `${settings.horizontalMargin}%`,
          }}
        >
          <div
            ref={engine.textBodyRef}
            style={{
              fontSize: `${settings.fontSize}px`,
              lineHeight: settings.lineHeight,
              color: settings.textColor,
            }}
          >
            {parsed.blocks.length === 0 || script.content.trim() === '' ? (
              <p className="text-slate-500 text-center py-8 text-2xl">
                This script is empty. Return to Studio Editor to add copy.
              </p>
            ) : (
              parsed.blocks.map((block) => {
                if (block.type === 'empty') {
                  return (
                    <div
                      key={block.id}
                      style={{
                        height: `${Math.round(settings.fontSize * 0.55)}px`,
                      }}
                    />
                  );
                }

                if (block.type === 'chapter' && block.chapterId) {
                  const cid = block.chapterId;
                  return (
                    <div
                      key={block.id}
                      ref={(el) => {
                        if (el) chapterDomMapRef.current.set(cid, el);
                        else chapterDomMapRef.current.delete(cid);
                      }}
                      className="my-6 pb-2 border-b border-sky-500/35 text-sky-400 font-mono-tabular font-semibold tracking-wide"
                      style={{
                        fontSize: `${Math.max(20, Math.round(settings.fontSize * 0.48))}px`,
                        lineHeight: 1.3,
                      }}
                    >
                      # {block.chapterTitle}
                    </div>
                  );
                }

                return (
                  <p
                    key={block.id}
                    ref={(el) => {
                      if (el) blockDomMapRef.current.set(block.id, el);
                      else blockDomMapRef.current.delete(block.id);
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      openInlineBlockEditor(block);
                    }}
                    title={
                      !isPlaying && canInlineEdit
                        ? 'Double-click paragraph to quick-edit typo'
                        : undefined
                    }
                    className="mb-5 font-medium tracking-[0.005em]"
                  >
                    {block.speaker && (
                      <span
                        className="inline-block mr-3 font-mono-tabular font-bold tracking-wide align-baseline"
                        style={{
                          color: block.speaker.color,
                          fontSize: `${Math.max(20, Math.round(settings.fontSize * 0.55))}px`,
                        }}
                      >
                        {block.speaker.name}:
                      </span>
                    )}
                    {block.tokens.map((tok, idx) => {
                      const isActiveVoiceWord =
                        voiceSyncEnabled &&
                        voiceState.matchedTokenId === tok.id;

                      if (tok.isDirective) {
                        return (
                          <span
                            key={tok.id}
                            ref={(el) => {
                              if (el) tokenDomMapRef.current.set(tok.id, el);
                              else tokenDomMapRef.current.delete(tok.id);
                            }}
                            className={`inline-block mx-1 align-middle font-mono-tabular font-semibold rounded-md px-2 py-0.5 border ${
                              tok.pauseSeconds
                                ? 'text-[#FACC15] bg-[#FACC15]/12 border-[#FACC15]/40'
                                : 'text-[#F87171] bg-[#F87171]/12 border-[#F87171]/35'
                            }`}
                            style={{
                              fontSize: `${Math.max(18, Math.round(settings.fontSize * 0.48))}px`,
                              lineHeight: 1.25,
                            }}
                          >
                            {tok.rawWord}
                          </span>
                        );
                      }

                      return (
                        <span key={tok.id}>
                          {idx > 0 ? ' ' : ''}
                          <span
                            ref={(el) => {
                              if (el) tokenDomMapRef.current.set(tok.id, el);
                              else tokenDomMapRef.current.delete(tok.id);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (engine.consumeDragFlag()) return;
                              const offsetTop = getElementOffsetWithinContent(
                                e.currentTarget
                              );
                              if (offsetTop !== null) {
                                engine.scrollToElementOffset(offsetTop, false);
                                if (tok.spokenIndex >= 0) {
                                  setWordPointer(tok.spokenIndex);
                                }
                              }
                            }}
                            className={`rounded transition-colors duration-150 ${
                              tok.isHighlighted
                                ? 'text-[#FACC15] font-semibold'
                                : ''
                            } ${
                              isActiveVoiceWord
                                ? 'bg-sky-400/25 underline decoration-sky-400 decoration-2 underline-offset-4 px-1 -mx-1'
                                : ''
                            }`}
                          >
                            {tok.rawWord}
                          </span>
                        </span>
                      );
                    })}
                  </p>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* UNMIRRORED Eyeline Guide Overlay */}
      {settings.eyelineStyle !== 'off' && (
        <div
          className="pointer-events-none fixed inset-x-0 z-10"
          style={{
            top: `${settings.eyelinePosition}%`,
            transform: 'translateY(-15%)',
          }}
        >
          {settings.eyelineStyle === 'band' && (
            <div
              className="w-full bg-white/[0.055] border-y border-sky-400/35 relative"
              style={{
                height: `${Math.max(54, Math.round(settings.fontSize * settings.lineHeight * 1.15))}px`,
              }}
            >
              <div className="absolute left-3 top-1/2 -translate-y-1/2 text-sky-400">
                <ChevronRight className="w-6 h-6" />
              </div>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 text-sky-400 rotate-180">
                <ChevronRight className="w-6 h-6" />
              </div>
            </div>
          )}

          {settings.eyelineStyle === 'arrows' && (
            <div className="flex items-center justify-between px-3 sm:px-5">
              <div className="flex items-center gap-1 text-[#FACC15]">
                <div className="w-4 h-0.5 bg-[#FACC15]" />
                <ChevronRight className="w-7 h-7 -ml-2" />
              </div>
              <div className="flex items-center gap-1 text-[#FACC15] rotate-180">
                <div className="w-4 h-0.5 bg-[#FACC15]" />
                <ChevronRight className="w-7 h-7 -ml-2" />
              </div>
            </div>
          )}

          {settings.eyelineStyle === 'line' && (
            <div className="w-full flex items-center px-6">
              <div className="w-2 h-2 rounded-full bg-sky-400/80 shrink-0" />
              <div className="flex-1 h-px bg-sky-400/45" />
              <div className="w-2 h-2 rounded-full bg-sky-400/80 shrink-0" />
            </div>
          )}
        </div>
      )}

      {/* UNMIRRORED Active [PAUSE Xs] Auto-Dwell Indicator */}
      {activePause && (
        <div
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 flex items-center gap-3 px-4 py-2 rounded-xl bg-[#0F172A]/95 border border-[#FACC15]/50 shadow-2xl backdrop-blur-md"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <Timer className="w-4 h-4 text-[#FACC15] shrink-0" />
          <div className="flex items-center gap-2 font-mono-tabular text-xs">
            <span className="text-[#FACC15] font-semibold">
              {activePause.label}
            </span>
            <span className="text-white font-bold">
              {Math.max(0, activePause.remainingSeconds).toFixed(1)}s
            </span>
          </div>
          <button
            type="button"
            onClick={engine.skipActivePause}
            className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
          >
            <FastForward className="w-3 h-3" />
            Resume
          </button>
        </div>
      )}

      {/* UNMIRRORED Multi-Touch Gesture Feedback */}
      {gestureNotice && (
        <div className="pointer-events-none fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-40 px-4 py-2 rounded-xl bg-[#0F172A]/90 border border-slate-700 font-mono-tabular text-sm font-semibold text-white shadow-2xl">
          {gestureNotice}
        </div>
      )}

      {/* UNMIRRORED Inline Quick Typo Editor Modal */}
      {editingBlock && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setEditingBlock(null)}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-[#0F172A] border border-slate-700 p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-display font-semibold text-white">
                <Pencil className="w-4 h-4 text-sky-400" />
                Quick-Edit Line (Position Preserved)
              </div>
              <button
                type="button"
                onClick={() => setEditingBlock(null)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              autoFocus
              rows={3}
              value={editingBlock.draft}
              onChange={(e) =>
                setEditingBlock({ ...editingBlock, draft: e.target.value })
              }
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  commitInlineEdit();
                }
              }}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 p-3 text-sm text-white focus:outline-none focus:border-sky-400"
            />
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">
                Press Ctrl/Cmd + Enter to save
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingBlock(null)}
                  className="px-3 py-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={commitInlineEdit}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950"
                >
                  <Check className="w-3.5 h-3.5" />
                  Apply Fix
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* UNMIRRORED Pre-Roll Countdown Overlay */}
      {countdownRemaining !== null && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center"
          onClick={cancelCountdown}
        >
          <p className="text-xs font-medium tracking-widest uppercase text-slate-400 mb-3">
            Rolling In
          </p>
          <div className="font-mono-tabular text-[120px] sm:text-[160px] font-bold leading-none text-[#FACC15]">
            {countdownRemaining}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              cancelCountdown();
            }}
            className="mt-8 px-4 py-2 rounded-lg text-xs font-medium bg-slate-900 text-slate-300 hover:text-white border border-slate-700"
          >
            Cancel Countdown
          </button>
        </div>
      )}

      {/* UNMIRRORED Top Telemetry Bar (Auto-Hiding) */}
      <header
        className={`fixed top-0 inset-x-0 z-30 h-14 px-3 sm:px-5 bg-[#0F172A]/90 border-b border-slate-800/80 backdrop-blur-md flex items-center justify-between gap-3 transition-opacity duration-200 ${
          hudVisible
            ? 'opacity-100 pointer-events-auto'
            : 'opacity-0 pointer-events-none'
        }`}
        onPointerDown={(e) => e.stopPropagation()}
        onWheel={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {!isMonitorWindow && (
            <button
              type="button"
              onClick={() => void handleExit()}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Studio</span>
            </button>
          )}
          {isMonitorWindow && (
            <span
              className={`flex items-center gap-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                peerConnected ? 'text-emerald-400' : 'text-slate-400'
              }`}
              title={
                peerConnected
                  ? 'Connected live to Studio Producer window'
                  : 'Standalone Monitor mode (controls active locally)'
              }
            >
              {peerConnected ? (
                <MonitorCheck className="w-4 h-4 shrink-0" />
              ) : (
                <Monitor className="w-4 h-4 shrink-0" />
              )}
              <span>{peerConnected ? 'Live Sync' : 'Monitor'}</span>
            </span>
          )}
          {isMonitorWindow && (
            <span className="text-slate-700 shrink-0" aria-hidden="true">
              |
            </span>
          )}
          <span className="text-sm font-display font-semibold text-white truncate max-w-[160px] sm:max-w-[260px]">
            {script.title}
          </span>
          {!isMonitorWindow && peerConnected && (
            <span className="hidden xl:flex items-center gap-1 text-[11px] font-medium text-emerald-400 whitespace-nowrap shrink-0">
              <MonitorCheck className="w-3.5 h-3.5" />
              Monitor Linked
            </span>
          )}
        </div>

        {/* Center: Live Broadcast Telemetry */}
        <div className="hidden md:flex items-center gap-4 font-mono-tabular text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">WPM</span>
            <span className="text-white font-semibold">{settings.wpm}</span>
          </div>
          <span className="text-slate-700" aria-hidden="true">
            |
          </span>
          {isMonitorWindow ? (
            <div className="flex items-center gap-1.5">
              <span className="text-slate-400">Progress</span>
              <span className="text-sky-300 font-semibold">
                {Math.round(engine.telemetry.progress * 100)}%
              </span>
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Words</span>
                <span className="text-white font-semibold">
                  {parsed.spokenWordCount}
                </span>
              </div>
              <span className="text-slate-700" aria-hidden="true">
                |
              </span>
              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Elapsed</span>
                <span className="text-slate-100">
                  {formatTimeMMSS(engine.telemetry.elapsedSeconds)}
                </span>
              </div>
            </>
          )}
          <span className="text-slate-700" aria-hidden="true">
            |
          </span>
          <div className="flex items-center gap-1.5">
            <span className="text-slate-400">Remain</span>
            <span className="text-[#FACC15] font-semibold">
              {formatTimeMMSS(engine.telemetry.remainingSeconds, '-')}
            </span>
          </div>
          {isWakeLocked && !isMonitorWindow && (
            <>
              <span className="text-slate-700" aria-hidden="true">
                |
              </span>
              <span className="flex items-center gap-1 text-emerald-400 font-sans text-xs">
                <Sun className="w-3.5 h-3.5" />
                Screen Awake
              </span>
            </>
          )}
        </div>

        {/* Right: Monitor Tools vs Producer Tools */}
        {isMonitorWindow ? (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  fontSize: Math.max(24, settings.fontSize - 4),
                })
              }
              title="Decrease monitor font size"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-tabular text-xs text-slate-300 w-10 text-center">
              {settings.fontSize}px
            </span>
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  fontSize: Math.min(140, settings.fontSize + 4),
                })
              }
              title="Increase monitor font size"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <span className="text-slate-700 mx-0.5" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={() => onUpdateSettings({ mirrorH: !settings.mirrorH })}
              title="Horizontal Beam-Splitter Flip"
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                settings.mirrorH
                  ? 'bg-[#FACC15]/20 text-[#FACC15]'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span>H</span>
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ mirrorV: !settings.mirrorV })}
              title="Vertical Rig Flip"
              className={`flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                settings.mirrorV
                  ? 'bg-[#FACC15]/20 text-[#FACC15]'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
              <span>V</span>
            </button>
            <button
              type="button"
              onClick={() => {
                requestSync();
                showGestureBadge('Sync Requested');
              }}
              title="Request fresh sync from Studio Producer"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Resync</span>
            </button>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title="Toggle Fullscreen"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 shrink-0">
            {onToggleStealthStage && (
              <button
                type="button"
                onClick={onToggleStealthStage}
                title="Toggle compact transparent Zoom stealth overlay (Ctrl+Shift+H hide, Ctrl+Shift+G click-through, Ctrl+Shift+Space play/pause)"
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                  isStealthStage
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:text-white'
                }`}
              >
                <Shield className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isStealthStage ? 'Stealth On' : 'Stealth'}</span>
              </button>
            )}
            {isStealthStage && onSetOverlayOpacity && (
              <label
                title="Adjust transparent see-through opacity for Zoom"
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-900/80 border border-slate-700 text-[11px] text-slate-300 whitespace-nowrap"
              >
                <span>Opacity</span>
                <input
                  type="range"
                  min={35}
                  max={100}
                  value={overlayOpacity}
                  onChange={(e) => onSetOverlayOpacity(Number(e.target.value))}
                  className="w-16 accent-emerald-400 cursor-pointer"
                />
                <span className="font-mono-tabular w-7 text-right text-emerald-300">
                  {overlayOpacity}%
                </span>
              </label>
            )}
            <a
              href={monitorHref}
              target="_blank"
              rel="noopener"
              onClick={onOpenMonitorClick}
              title="Open synced Beam-Splitter Monitor in secondary window"
              className="hidden lg:flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Pop Out
            </a>
            {parsed.chapters.length > 0 && (
              <button
                type="button"
                onClick={() => setChaptersOpen((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  chaptersOpen
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <ListTree className="w-4 h-4" />
                <span className="hidden sm:inline">
                  Chapters ({parsed.chapters.length})
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({
                  showCameraMonitor: !settings.showCameraMonitor,
                })
              }
              title="Toggle Camera Monitor & Recorder"
              className={`p-2 rounded-lg transition-colors ${
                settings.showCameraMonitor
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Camera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => void toggleFullscreen()}
              title="Toggle Fullscreen"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              title="Keyboard, Voice & Camera Settings"
              className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* UNMIRRORED Voice-Sync Live VU Meter & Hearing / Fallback Banner */}
      {(voiceSyncEnabled || voiceState.errorMessage) && (
        <div
          className="fixed top-16 left-4 z-30 max-w-sm rounded-lg bg-[#0F172A]/92 border border-slate-700/80 px-3 py-2 backdrop-blur-md shadow-xl"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {voiceState.errorMessage ? (
            <div className="flex items-start gap-2 text-xs text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium text-amber-200">Voice-Sync Notice</p>
                <p className="text-slate-300 leading-relaxed">
                  {voiceState.errorMessage}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-3 text-xs">
              <Mic className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              {/* Live 6-segment Audio VU Meter */}
              <div
                className="flex items-end gap-0.5 h-4 shrink-0"
                aria-label="Microphone input level"
              >
                {[0.12, 0.25, 0.4, 0.58, 0.75, 0.9].map((threshold, idx) => {
                  const active = voiceState.audioLevel >= threshold;
                  return (
                    <span
                      key={threshold}
                      className={`w-1 rounded-sm transition-colors duration-75 ${
                        active
                          ? idx >= 4
                            ? 'bg-[#FACC15]'
                            : 'bg-sky-400'
                          : 'bg-slate-700'
                      }`}
                      style={{ height: `${6 + idx * 2}px` }}
                    />
                  );
                })}
              </div>
              <div className="min-w-0">
                <span className="text-sky-300 font-medium">
                  Voice-Sync ({settings.voiceLanguage})
                </span>
                {voiceState.lastHeard && (
                  <p className="text-[11px] text-slate-400 truncate mt-0.5">
                    Heard: “{voiceState.lastHeard}”
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* UNMIRRORED Chapter Quick-Jump Drawer */}
      {chaptersOpen && (
        <aside
          className="fixed top-16 left-4 z-40 w-72 max-h-[65vh] flex flex-col rounded-xl bg-[#0F172A]/95 border border-slate-700/80 shadow-2xl backdrop-blur-md overflow-hidden"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-slate-800">
            <span className="text-xs font-semibold text-slate-200">
              Jump to Chapter
            </span>
            <button
              type="button"
              onClick={() => setChaptersOpen(false)}
              className="p-1 rounded text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-y-auto p-1.5 space-y-0.5">
            {parsed.chapters.map((chapter) => (
              <button
                key={chapter.id}
                type="button"
                onClick={() => handleJumpChapter(chapter.index)}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-left text-xs text-slate-200 hover:bg-slate-800 transition-colors"
              >
                <span className="truncate font-medium">{chapter.title}</span>
                {chapter.index <= 9 && (
                  <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                    Key {chapter.index}
                  </span>
                )}
              </button>
            ))}
          </div>
        </aside>
      )}

      {/* UNMIRRORED Solo Creator Camera Monitor / Recorder (suppressed on Secondary Monitor) */}
      {!isMonitorWindow && settings.showCameraMonitor && (
        <CameraMonitor
          scriptTitle={script.title}
          isRolling={isPlaying || voiceSyncEnabled}
          autoRecordOnRoll={settings.autoRecordOnRoll}
          dockPosition={settings.cameraDockPosition}
          opacity={settings.cameraOpacity}
          detectedMeetingApp={detectedMeetingApp}
          autoDisableInZoom={settings.autoDisableCameraInZoom}
          onAutoYieldCamera={(reason) => showGestureBadge(reason)}
          onChangeDockPosition={(pos) =>
            onUpdateSettings({ cameraDockPosition: pos })
          }
          onChangeOpacity={(cameraOpacity) =>
            onUpdateSettings({ cameraOpacity })
          }
          onToggleAutoRecord={(autoRecordOnRoll) =>
            onUpdateSettings({ autoRecordOnRoll })
          }
          onClose={() => onUpdateSettings({ showCameraMonitor: false })}
        />
      )}

      {/* UNMIRRORED Typography & Eyeline Popover Panel */}
      {controlsPopoverOpen && (
        <div
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 w-[94vw] max-w-2xl max-h-[70vh] overflow-y-auto rounded-2xl bg-[#0F172A]/95 border border-slate-700/80 p-5 shadow-2xl backdrop-blur-md space-y-4"
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
            <h3 className="font-display text-sm font-semibold text-white">
              Typography, Eyeline & Pacing
            </h3>
            <button
              type="button"
              onClick={() => setControlsPopoverOpen(false)}
              className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-xs">
            {/* Font Size */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Font Size</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        fontSize: Math.max(24, settings.fontSize - 4),
                      })
                    }
                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                    aria-label="Decrease font size"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="font-mono-tabular text-white w-11 text-center">
                    {settings.fontSize}px
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateSettings({
                        fontSize: Math.min(140, settings.fontSize + 4),
                      })
                    }
                    className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                    aria-label="Increase font size"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={24}
                max={140}
                step={2}
                value={settings.fontSize}
                onChange={(e) =>
                  onUpdateSettings({ fontSize: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </div>

            {/* Line Height */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Line Height</span>
                <span className="font-mono-tabular text-white">
                  {settings.lineHeight.toFixed(1)}
                </span>
              </div>
              <input
                type="range"
                min={1.2}
                max={2.2}
                step={0.1}
                value={settings.lineHeight}
                onChange={(e) =>
                  onUpdateSettings({ lineHeight: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </div>

            {/* Horizontal Margins */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Horizontal Margins</span>
                <span className="font-mono-tabular text-white">
                  {settings.horizontalMargin}%
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={45}
                step={1}
                value={settings.horizontalMargin}
                onChange={(e) =>
                  onUpdateSettings({
                    horizontalMargin: Number(e.target.value),
                  })
                }
                className="studio-slider w-full"
              />
            </div>

            {/* Eyeline Vertical Position */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Eyeline Position</span>
                <span className="font-mono-tabular text-white">
                  {settings.eyelinePosition}% from top
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={50}
                step={1}
                value={settings.eyelinePosition}
                onChange={(e) =>
                  onUpdateSettings({ eyelinePosition: Number(e.target.value) })
                }
                className="studio-slider w-full"
              />
            </div>

            {/* Font Family */}
            <div className="space-y-1.5">
              <span className="text-slate-400 block">Font Family</span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
                {FONT_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ fontFamily: opt.value })}
                    className={`py-1.5 rounded-md font-medium transition-colors ${
                      settings.fontFamily === opt.value
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Eyeline Style */}
            <div className="space-y-1.5">
              <span className="text-slate-400 block">Eyeline Guide</span>
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800">
                {EYELINE_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdateSettings({ eyelineStyle: opt.value })}
                    className={`py-1.5 rounded-md font-medium transition-colors ${
                      settings.eyelineStyle === opt.value
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Text Color Presets */}
            <div className="space-y-1.5">
              <span className="text-slate-400 block">Text Color</span>
              <div className="flex items-center gap-2 flex-wrap">
                {TEXT_COLOR_PRESETS.map((preset) => (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() =>
                      onUpdateSettings({ textColor: preset.value })
                    }
                    className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs transition-colors ${
                      settings.textColor === preset.value
                        ? 'border-sky-400 bg-slate-800 text-white'
                        : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: preset.value }}
                    />
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Edge Fade, Pause Cues & Hybrid Cruise */}
            <div className="space-y-1.5">
              <span className="text-slate-400 block">Smart Pacing & Mask</span>
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ edgeFade: !settings.edgeFade })
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    settings.edgeFade
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                      : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  Edge Fade {settings.edgeFade ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      honorPauseCues: !settings.honorPauseCues,
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    settings.honorPauseCues
                      ? 'bg-[#FACC15]/20 text-[#FACC15] border-[#FACC15]/40'
                      : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  Auto [PAUSE] {settings.honorPauseCues ? 'On' : 'Off'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      voiceHybridCruise: !settings.voiceHybridCruise,
                    })
                  }
                  className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                    settings.voiceHybridCruise
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                      : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  Voice Cruise {settings.voiceHybridCruise ? 'On' : 'Off'}
                </button>
              </div>
            </div>

            {/* Countdown */}
            <div className="sm:col-span-2 flex items-center justify-between pt-2 border-t border-slate-800">
              <span className="text-slate-400">Pre-Roll Countdown</span>
              <div className="flex items-center gap-1.5">
                {([0, 3, 5, 10] as CountdownSeconds[]).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateSettings({ countdownSeconds: sec })}
                    className={`px-2.5 py-1 rounded-md font-mono-tabular text-xs transition-colors ${
                      settings.countdownSeconds === sec
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Razor-thin bottom progress hairline always visible in Monitor mode */}
      {isMonitorWindow && (
        <div className="pointer-events-none fixed bottom-0 inset-x-0 z-20 h-0.5 bg-slate-900">
          <div
            className="h-full bg-sky-400 transition-[width] duration-75"
            style={{
              width: `${Math.round(engine.telemetry.progress * 1000) / 10}%`,
            }}
          />
        </div>
      )}

      {/* UNMIRRORED Bottom Floating Control Dock (Auto-Hiding; Slim Broadcast Bar in Live Synced Monitor Mode) */}
      {isMonitorWindow && peerConnected ? (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-30 rounded-xl bg-[#0F172A]/88 border border-slate-800 px-4 py-2 backdrop-blur-md shadow-2xl flex items-center gap-4 text-xs transition-opacity duration-200 ${
            hudVisible
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          <span className="flex items-center gap-1.5 text-emerald-400 font-medium whitespace-nowrap">
            <MonitorCheck className="w-3.5 h-3.5" />
            Driven by Studio
          </span>
          <span className="text-slate-700" aria-hidden="true">
            |
          </span>
          <span className="font-mono-tabular text-slate-300 whitespace-nowrap">
            {isPlaying ? 'Rolling' : 'Standing By'} · {settings.wpm} WPM
          </span>
          <button
            type="button"
            onClick={() => setControlsPopoverOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 text-slate-200 transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Display
          </button>
        </div>
      ) : (
        <div
          className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[96vw] max-w-4xl rounded-2xl bg-[#0F172A]/92 border border-slate-700/80 shadow-2xl backdrop-blur-md overflow-hidden transition-opacity duration-200 ${
            hudVisible
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
          onPointerDown={(e) => e.stopPropagation()}
          onWheel={(e) => e.stopPropagation()}
        >
          {/* Interactive Progress Scrubber */}
          <div
            className="h-2 w-full bg-slate-900 cursor-pointer relative group"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = (e.clientX - rect.left) / rect.width;
              engine.seekToProgress(ratio);
            }}
            title="Click to scrub script position"
          >
            <div
              className="h-full bg-sky-400 transition-[width] duration-75"
              style={{
                width: `${Math.round(engine.telemetry.progress * 1000) / 10}%`,
              }}
            />
          </div>

          {/* Control Bar */}
          <div className="px-3 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTogglePlay}
              className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isPlaying
                  ? 'bg-[#FACC15] text-slate-950 hover:bg-yellow-300'
                  : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-current" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  Roll
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleResetTop}
              title="Reset to top"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>

          {/* WPM Speed Controls */}
          <div className="flex items-center gap-2 flex-1 min-w-[180px] max-w-xs justify-center">
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ wpm: Math.max(40, settings.wpm - 5) })
              }
              aria-label="Decrease WPM"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <input
              type="range"
              min={40}
              max={300}
              step={5}
              value={settings.wpm}
              onChange={(e) =>
                onUpdateSettings({ wpm: Number(e.target.value) })
              }
              aria-label="Scroll pace in words per minute"
              className="studio-slider flex-1"
            />
            <button
              type="button"
              onClick={() =>
                onUpdateSettings({ wpm: Math.min(300, settings.wpm + 5) })
              }
              aria-label="Increase WPM"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono-tabular text-xs font-semibold text-white w-16 text-right shrink-0">
              {settings.wpm} WPM
            </span>
          </div>

          {/* Voice-Sync, Mirror H/V, Display Popover */}
          <div className="flex items-center gap-1.5">
            {!isMonitorWindow && (
              <button
                type="button"
                onClick={handleToggleVoiceSync}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  voiceSyncEnabled
                    ? 'bg-sky-500/20 text-sky-300 border-sky-400/50'
                    : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:text-white'
                }`}
              >
                {voiceSyncEnabled ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">Voice-Sync</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onUpdateSettings({ mirrorH: !settings.mirrorH })}
              title="Horizontal Beam-Splitter Flip (scaleX)"
              className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                settings.mirrorH
                  ? 'bg-[#FACC15]/20 text-[#FACC15] border-[#FACC15]/40'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <FlipHorizontal2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">H</span>
            </button>

            <button
              type="button"
              onClick={() => onUpdateSettings({ mirrorV: !settings.mirrorV })}
              title="Vertical Rig Mount Flip (scaleY)"
              className={`flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap ${
                settings.mirrorV
                  ? 'bg-[#FACC15]/20 text-[#FACC15] border-[#FACC15]/40'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <FlipVertical2 className="w-3.5 h-3.5" />
              <span className="hidden md:inline">V</span>
            </button>

            <button
              type="button"
              onClick={() => setControlsPopoverOpen((v) => !v)}
              title="Typography, Eyeline & Smart Pacing"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                controlsPopoverOpen
                  ? 'bg-slate-700 text-white border-slate-500'
                  : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Display</span>
            </button>
          </div>
        </div>
      </div>
      )}
    </div>
  );
}
