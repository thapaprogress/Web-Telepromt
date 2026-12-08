import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AppMode,
  DesktopGlobalShortcutAction,
  InterviewCueCard,
  KeyBindings,
  PrompterSettings,
  ScriptItem,
  ScriptSnapshot,
  StorageSchema,
} from './types/teleprompter';
import {
  buildInterviewCardMonitorScript,
  buildRundownCompositeScript,
  decodeMonitorSnapshot,
  encodeMonitorSnapshot,
  loadStudioState,
  loadStudioStateFromDesktopDisk,
  saveStudioState,
} from './utils/storage';
import { EditorView } from './components/EditorView';
import { PrompterStage } from './components/PrompterStage';
import { InterviewOverlay } from './components/InterviewOverlay';
import { SettingsModal } from './components/SettingsModal';
import { OfflineIndicator } from './components/PWAInstallButton';
import { useBroadcastSync } from './hooks/useBroadcastSync';
import { useDesktopStealth } from './hooks/useDesktopStealth';

function createId(prefix: string): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

interface MonitorLaunchParams {
  isMonitor: boolean;
  source: 'script' | 'rundown' | 'card' | null;
  id: string | null;
}

function parseMonitorLaunchParams(): MonitorLaunchParams {
  if (typeof window === 'undefined') {
    return { isMonitor: false, source: null, id: null };
  }
  const params = new URLSearchParams(window.location.search);
  const isMonitor = params.get('stage') === 'monitor';
  const rawSource = params.get('source');
  const source =
    rawSource === 'script' || rawSource === 'rundown' || rawSource === 'card'
      ? rawSource
      : null;
  const id = params.get('id');
  return { isMonitor, source, id };
}

export default function App() {
  const monitorParams = useMemo(() => parseMonitorLaunchParams(), []);
  const isMonitorWindow = monitorParams.isMonitor;

  const initialMonitorSnapshot = useMemo(() => {
    if (!isMonitorWindow || typeof window === 'undefined') return null;
    return decodeMonitorSnapshot(window.location.hash);
  }, [isMonitorWindow]);

  const [studio, setStudio] = useState<StorageSchema>(() => {
    const base = loadStudioState();
    if (isMonitorWindow && initialMonitorSnapshot?.settings) {
      return {
        ...base,
        settings: {
          ...base.settings,
          ...initialMonitorSnapshot.settings,
          showCameraMonitor: false,
        },
      };
    }
    return base;
  });
  const [mode, setMode] = useState<AppMode>(
    isMonitorWindow ? 'stage' : 'editor'
  );
  const [editorTab, setEditorTab] = useState<
    'scripts' | 'interview' | 'rundown'
  >('scripts');
  const [isRundownStage, setIsRundownStage] = useState<boolean>(false);
  const [isStealthStage, setIsStealthStage] = useState<boolean>(false);
  const [overlayInitialSource, setOverlayInitialSource] = useState<'speech' | 'qa'>('speech');
  const [remoteMonitorScript, setRemoteMonitorScript] =
    useState<ScriptItem | null>(() => initialMonitorSnapshot?.script ?? null);
  const [monitorSourceLabel, setMonitorSourceLabel] = useState<
    string | undefined
  >(() => initialMonitorSnapshot?.sourceLabel);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);
  const [lastGlobalShortcut, setLastGlobalShortcut] = useState<{
    action: DesktopGlobalShortcutAction;
    seq: number;
  } | null>(null);

  // Hydrate studio state from Windows %APPDATA%/CueGlass/studio-data.json on desktop boot
  // (also hydrate in Monitor window so Electron secondary monitor has exact local data immediately)
  useEffect(() => {
    let active = true;
    void loadStudioStateFromDesktopDisk().then((diskState) => {
      if (active && diskState) {
        setStudio(
          isMonitorWindow
            ? {
                ...diskState,
                settings: {
                  ...diskState.settings,
                  ...(initialMonitorSnapshot?.settings || {}),
                  showCameraMonitor: false,
                },
              }
            : diskState
        );
      }
    });
    return () => {
      active = false;
    };
  }, [initialMonitorSnapshot, isMonitorWindow]);

  // Persist studio state to localStorage + Electron %APPDATA% with quota error surfacing
  useEffect(() => {
    if (isMonitorWindow) return;
    const timer = window.setTimeout(() => {
      const res = saveStudioState(studio);
      if (!res.ok) {
        setStorageWarning(
          res.error === 'quota'
            ? 'Browser localStorage quota reached. Export a JSON backup or remove old snapshots to continue saving.'
            : 'Local storage is restricted in this browser session. Download a JSON backup to preserve your scripts.'
        );
      }
    }, 180);
    return () => window.clearTimeout(timer);
  }, [isMonitorWindow, studio]);

  const handleGlobalShortcut = useCallback(
    (action: DesktopGlobalShortcutAction) => {
      setLastGlobalShortcut((prev) => ({
        action,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    []
  );

  const handleMeetingAppDetected = useCallback((appName: string | null) => {
    if (!appName) return;
    setStudio((prev) => {
      if (
        !prev.settings.autoDisableCameraInZoom ||
        !prev.settings.showCameraMonitor
      ) {
        return prev;
      }
      return {
        ...prev,
        settings: {
          ...prev.settings,
          showCameraMonitor: false,
        },
      };
    });
  }, []);

  const desktopStealth = useDesktopStealth({
    settings: studio.settings,
    onGlobalShortcut: handleGlobalShortcut,
    onMeetingAppDetected: handleMeetingAppDetected,
  });

  // Sync mode smoothly if the user switches between Studio / Overlay from the Windows System Tray
  useEffect(() => {
    if (!desktopStealth.isDesktop || isMonitorWindow) return;
    if (
      desktopStealth.stealthState.windowMode === 'interview-overlay' &&
      mode !== 'interview-overlay'
    ) {
      setMode('interview-overlay');
    } else if (
      desktopStealth.stealthState.windowMode === 'studio' &&
      mode === 'interview-overlay'
    ) {
      setMode('editor');
    }
  }, [desktopStealth.isDesktop, desktopStealth.stealthState.windowMode, isMonitorWindow, mode]);

  const activeScript: ScriptItem = useMemo(() => {
    const found = studio.scripts.find((s) => s.id === studio.activeScriptId);
    return found || studio.scripts[0];
  }, [studio.scripts, studio.activeScriptId]);

  const activeCard: InterviewCueCard = useMemo(() => {
    const found = studio.interviewCards.find(
      (c) => c.id === studio.activeCardId
    );
    return found || studio.interviewCards[0];
  }, [studio.interviewCards, studio.activeCardId]);

  const rundownComposite = useMemo(
    () => buildRundownCompositeScript(studio.scripts, studio.rundownScriptIds),
    [studio.scripts, studio.rundownScriptIds]
  );

  // Resolve the EXACT live document the producer currently has open (Script, Q&A Card, or Rundown)
  const activeMonitorTarget = useMemo<{
    script: ScriptItem;
    source: 'script' | 'rundown' | 'card';
    id: string;
    sourceLabel: string;
  }>(() => {
    if (
      mode === 'interview-overlay' ||
      (mode === 'editor' && editorTab === 'interview')
    ) {
      return {
        script: buildInterviewCardMonitorScript(activeCard),
        source: 'card',
        id: activeCard.id,
        sourceLabel: 'Interview Q&A',
      };
    }
    if (
      (mode === 'stage' && isRundownStage) ||
      (mode === 'editor' && editorTab === 'rundown')
    ) {
      if (rundownComposite) {
        return {
          script: rundownComposite,
          source: 'rundown',
          id: 'rundown',
          sourceLabel: 'Show Rundown',
        };
      }
    }
    return {
      script: activeScript,
      source: 'script',
      id: activeScript.id,
      sourceLabel: 'Script',
    };
  }, [
    activeCard,
    activeScript,
    editorTab,
    isRundownStage,
    mode,
    rundownComposite,
  ]);

  // Build self-contained Pop-Up Monitor URL (?stage=monitor&source=...&id=...#cue=<snapshot>)
  // so the Monitor opens with the exact active file even across browser storage partitions.
  const monitorHref = useMemo(() => {
    const query = `?stage=monitor&source=${encodeURIComponent(
      activeMonitorTarget.source
    )}&id=${encodeURIComponent(activeMonitorTarget.id)}`;
    const hashPayload = encodeMonitorSnapshot({
      script: activeMonitorTarget.script,
      settings: {
        wpm: studio.settings.wpm,
        fontSize: studio.settings.fontSize,
        lineHeight: studio.settings.lineHeight,
        horizontalMargin: studio.settings.horizontalMargin,
        fontFamily: studio.settings.fontFamily,
        textColor: studio.settings.textColor,
        eyelineStyle: studio.settings.eyelineStyle,
        eyelinePosition: studio.settings.eyelinePosition,
        edgeFade: studio.settings.edgeFade,
        mirrorH: studio.settings.mirrorH,
        mirrorV: studio.settings.mirrorV,
      },
      sourceLabel: activeMonitorTarget.sourceLabel,
    });
    return hashPayload ? `${query}#${hashPayload}` : query;
  }, [activeMonitorTarget, studio.settings]);

  // Live Producer -> Secondary Monitor Window sync while in Editor or Interview Overlay
  const latestMonitorTargetRef = useRef(activeMonitorTarget);
  latestMonitorTargetRef.current = activeMonitorTarget;
  const latestSettingsRef = useRef(studio.settings);
  latestSettingsRef.current = studio.settings;

  const postEditorSyncRef = useRef<
    (
      type: 'STATE_SYNC',
      payload?: {
        script?: ScriptItem;
        settings?: PrompterSettings;
        sourceLabel?: string;
      }
    ) => void
  >(() => undefined);

  const handleEditorSyncRequested = useCallback(() => {
    const target = latestMonitorTargetRef.current;
    postEditorSyncRef.current('STATE_SYNC', {
      script: target.script,
      settings: latestSettingsRef.current,
      sourceLabel: target.sourceLabel,
    });
  }, []);

  const { peerConnected: editorPeerConnected, postSync: postEditorSync } =
    useBroadcastSync({
      enabled: !isMonitorWindow && mode !== 'stage',
      role: 'producer',
      onMessage: () => undefined,
      onSyncRequested: handleEditorSyncRequested,
    });

  postEditorSyncRef.current = postEditorSync;

  useEffect(() => {
    if (!isMonitorWindow && mode !== 'stage' && editorPeerConnected) {
      postEditorSync('STATE_SYNC', {
        script: activeMonitorTarget.script,
        settings: studio.settings,
        sourceLabel: activeMonitorTarget.sourceLabel,
      });
    }
  }, [
    activeMonitorTarget,
    editorPeerConnected,
    isMonitorWindow,
    mode,
    postEditorSync,
    studio.settings,
  ]);

  const handleOpenMonitorClick = useCallback(
    (e: React.MouseEvent<HTMLAnchorElement>) => {
      // Flush studio state synchronously so same-origin tabs never read a 180ms-stale file
      saveStudioState(studio);
      postEditorSync('STATE_SYNC', {
        script: activeMonitorTarget.script,
        settings: studio.settings,
        sourceLabel: activeMonitorTarget.sourceLabel,
      });
      if (window.cueglassDesktop?.openMonitorWindow) {
        e.preventDefault();
        void window.cueglassDesktop.openMonitorWindow(monitorHref);
      }
    },
    [activeMonitorTarget, monitorHref, postEditorSync, studio]
  );

  const handleSelectScript = useCallback((id: string) => {
    setStudio((prev) => ({
      ...prev,
      activeScriptId: id,
    }));
  }, []);

  const handleCreateScript = useCallback((folder = 'General') => {
    const now = Date.now();
    const newItem: ScriptItem = {
      id: createId('scr'),
      title: 'Untitled Script',
      folder,
      content: `# Intro\n[CAMERA A] [SMILE / BREATHE]\nHOST: Start writing your next take here.\n`,
      createdAt: now,
      updatedAt: now,
      snapshots: [],
    };

    setStudio((prev) => ({
      ...prev,
      scripts: [newItem, ...prev.scripts],
      activeScriptId: newItem.id,
      folders: prev.folders.includes(folder)
        ? prev.folders
        : [...prev.folders, folder],
    }));
  }, []);

  const handleUpdateScript = useCallback(
    (
      id: string,
      patch: Partial<Pick<ScriptItem, 'title' | 'content' | 'folder'>>
    ) => {
      setStudio((prev) => ({
        ...prev,
        scripts: prev.scripts.map((item) =>
          item.id === id
            ? {
                ...item,
                ...patch,
                updatedAt: Date.now(),
              }
            : item
        ),
      }));
    },
    []
  );

  const handleSaveSnapshot = useCallback((id: string, label: string) => {
    setStudio((prev) => ({
      ...prev,
      scripts: prev.scripts.map((item) => {
        if (item.id !== id) return item;
        const snap: ScriptSnapshot = {
          id: createId('snap'),
          timestamp: Date.now(),
          label,
          content: item.content,
        };
        const nextSnapshots = [snap, ...(item.snapshots || [])].slice(0, 10);
        return {
          ...item,
          snapshots: nextSnapshots,
        };
      }),
    }));
  }, []);

  const handleRestoreSnapshot = useCallback(
    (id: string, snapshotId: string) => {
      setStudio((prev) => ({
        ...prev,
        scripts: prev.scripts.map((item) => {
          if (item.id !== id) return item;
          const target = (item.snapshots || []).find(
            (s) => s.id === snapshotId
          );
          if (!target) return item;
          return {
            ...item,
            content: target.content,
            updatedAt: Date.now(),
          };
        }),
      }));
    },
    []
  );

  const handleDuplicateScript = useCallback((id: string) => {
    setStudio((prev) => {
      const source = prev.scripts.find((s) => s.id === id);
      if (!source) return prev;
      const now = Date.now();
      const copy: ScriptItem = {
        ...source,
        id: createId('scr'),
        title: `${source.title} (Copy)`,
        createdAt: now,
        updatedAt: now,
        snapshots: [],
      };
      const idx = prev.scripts.findIndex((s) => s.id === id);
      const nextScripts = [...prev.scripts];
      nextScripts.splice(idx + 1, 0, copy);
      return {
        ...prev,
        scripts: nextScripts,
        activeScriptId: copy.id,
      };
    });
  }, []);

  const handleDeleteScript = useCallback((id: string) => {
    setStudio((prev) => {
      if (prev.scripts.length <= 1) return prev;
      const remaining = prev.scripts.filter((s) => s.id !== id);
      const nextActive =
        prev.activeScriptId === id ? remaining[0].id : prev.activeScriptId;
      return {
        ...prev,
        scripts: remaining,
        activeScriptId: nextActive,
        rundownScriptIds: prev.rundownScriptIds.filter((rid) => rid !== id),
      };
    });
  }, []);

  const handleImportScripts = useCallback(
    (items: Array<{ title: string; content: string }>) => {
      if (items.length === 0) return;
      const now = Date.now();
      const created: ScriptItem[] = items.map((entry, idx) => ({
        id: createId('scr'),
        title: entry.title,
        folder: 'General',
        content: entry.content,
        createdAt: now + idx,
        updatedAt: now + idx,
        snapshots: [],
      }));
      setStudio((prev) => ({
        ...prev,
        scripts: [...created, ...prev.scripts],
        activeScriptId: created[0].id,
      }));
    },
    []
  );

  const handleRestoreWorkspaceBackup = useCallback((next: StorageSchema) => {
    setStudio(next);
    setStorageWarning(null);
  }, []);

  const handleAddFolder = useCallback((folderName: string) => {
    const cleaned = folderName.trim();
    if (!cleaned) return;
    setStudio((prev) =>
      prev.folders.includes(cleaned)
        ? prev
        : { ...prev, folders: [...prev.folders, cleaned] }
    );
  }, []);

  const handleUpdateRundown = useCallback((nextIds: string[]) => {
    setStudio((prev) => ({
      ...prev,
      rundownScriptIds: nextIds,
    }));
  }, []);

  // Interview Q&A Cue Card CRUD
  const handleSelectCard = useCallback((id: string) => {
    setStudio((prev) => ({
      ...prev,
      activeCardId: id,
    }));
  }, []);

  const handleCreateCard = useCallback(() => {
    const now = Date.now();
    const newCard: InterviewCueCard = {
      id: createId('card'),
      question: 'New Interview Question',
      category: 'Behavioral',
      keywords: ['topic', 'example'],
      bullets: [
        {
          id: createId('bul'),
          tag: 'Situation',
          text: 'Brief context and goal.',
        },
        {
          id: createId('bul'),
          tag: 'Action',
          text: 'Specific decision or architecture you led.',
        },
        {
          id: createId('bul'),
          tag: 'Result',
          text: 'Measurable outcome.',
        },
      ],
      fullScript: '',
      updatedAt: now,
    };
    setStudio((prev) => ({
      ...prev,
      interviewCards: [newCard, ...prev.interviewCards],
      activeCardId: newCard.id,
    }));
  }, []);

  const handleUpdateCard = useCallback(
    (
      id: string,
      patch: Partial<
        Pick<
          InterviewCueCard,
          'question' | 'category' | 'keywords' | 'bullets' | 'fullScript'
        >
      >
    ) => {
      setStudio((prev) => ({
        ...prev,
        interviewCards: prev.interviewCards.map((c) =>
          c.id === id ? { ...c, ...patch, updatedAt: Date.now() } : c
        ),
      }));
    },
    []
  );

  const handleDuplicateCard = useCallback((id: string) => {
    setStudio((prev) => {
      const source = prev.interviewCards.find((c) => c.id === id);
      if (!source) return prev;
      const copy: InterviewCueCard = {
        ...source,
        id: createId('card'),
        question: `${source.question} (Copy)`,
        bullets: source.bullets.map((b) => ({ ...b, id: createId('bul') })),
        updatedAt: Date.now(),
      };
      const idx = prev.interviewCards.findIndex((c) => c.id === id);
      const next = [...prev.interviewCards];
      next.splice(idx + 1, 0, copy);
      return {
        ...prev,
        interviewCards: next,
        activeCardId: copy.id,
      };
    });
  }, []);

  const handleDeleteCard = useCallback((id: string) => {
    setStudio((prev) => {
      if (prev.interviewCards.length <= 1) return prev;
      const remaining = prev.interviewCards.filter((c) => c.id !== id);
      const nextActive =
        prev.activeCardId === id ? remaining[0].id : prev.activeCardId;
      return {
        ...prev,
        interviewCards: remaining,
        activeCardId: nextActive,
      };
    });
  }, []);

  const handleUpdateSettings = useCallback(
    (patch: Partial<PrompterSettings>) => {
      setStudio((prev) => ({
        ...prev,
        settings: {
          ...prev.settings,
          ...patch,
        },
      }));
    },
    []
  );

  const handleUpdateKeyBindings = useCallback((next: KeyBindings) => {
    setStudio((prev) => ({
      ...prev,
      keyBindings: next,
    }));
  }, []);

  const handleLaunchInterviewOverlay = useCallback(() => {
    // Always yield built-in Camera Monitor on overlay launch so Zoom has uninterrupted webcam access
    if (studio.settings.showCameraMonitor) {
      handleUpdateSettings({ showCameraMonitor: false });
    }
    setIsRundownStage(false);
    setMode('interview-overlay');
    void desktopStealth.enterInterviewOverlay(
      studio.settings.overlayWebcamPreset
    );
  }, [
    desktopStealth,
    handleUpdateSettings,
    studio.settings.overlayWebcamPreset,
    studio.settings.showCameraMonitor,
  ]);

  const handleExitInterviewOverlay = useCallback(() => {
    setMode('editor');
    void desktopStealth.exitInterviewOverlay();
  }, [desktopStealth]);

  const stageScript = useMemo(() => {
    if (isMonitorWindow) {
      if (remoteMonitorScript) {
        return remoteMonitorScript;
      }
      if (monitorParams.source === 'rundown' && rundownComposite) {
        return rundownComposite;
      }
      if (monitorParams.source === 'card') {
        const matchedCard =
          studio.interviewCards.find((c) => c.id === monitorParams.id) ||
          activeCard;
        return buildInterviewCardMonitorScript(matchedCard);
      }
      if (monitorParams.source === 'script' && monitorParams.id) {
        const matchedScript = studio.scripts.find(
          (s) => s.id === monitorParams.id
        );
        if (matchedScript) return matchedScript;
      }
      return activeScript;
    }
    if (isRundownStage && rundownComposite) {
      return rundownComposite;
    }
    return activeScript;
  }, [
    activeCard,
    activeScript,
    isMonitorWindow,
    isRundownStage,
    monitorParams.id,
    monitorParams.source,
    remoteMonitorScript,
    rundownComposite,
    studio.interviewCards,
    studio.scripts,
  ]);

  return (
    <>
      {mode === 'interview-overlay' && !isMonitorWindow ? (
        <InterviewOverlay
          scripts={studio.scripts}
          activeScript={activeScript}
          initialSource={overlayInitialSource}
          cards={studio.interviewCards}
          activeCardId={activeCard.id}
          settings={studio.settings}
          isDesktop={desktopStealth.isDesktop}
          stealthState={desktopStealth.stealthState}
          lastGlobalShortcut={lastGlobalShortcut}
          onSelectScript={handleSelectScript}
          onAddScript={(title, content) => {
            const id = `script_${Date.now()}`;
            setStudio((prev) => ({
              ...prev,
              scripts: [
                {
                  id,
                  title,
                  folder: 'Ph.D. Defense',
                  createdAt: Date.now(),
                  updatedAt: Date.now(),
                  snapshots: [],
                  content,
                },
                ...prev.scripts,
              ],
              activeScriptId: id,
              folders: prev.folders.includes('Ph.D. Defense') ? prev.folders : [...prev.folders, 'Ph.D. Defense'],
            }));
          }}
          onSelectCard={handleSelectCard}
          onAddCard={(question, answer) => {
            const id = `card_${Date.now()}`;
            setStudio((prev) => ({
              ...prev,
              interviewCards: [
                {
                  id,
                  question,
                  category: 'Custom KB',
                  keywords: [question.split(' ')[0] || 'Custom'],
                  bullets: [{ id: `b_${Date.now()}`, tag: 'Key Point', text: answer.slice(0, 140) }],
                  fullScript: answer,
                  updatedAt: Date.now(),
                },
                ...prev.interviewCards,
              ],
              activeCardId: id,
            }));
          }}
          onUpdateSettings={handleUpdateSettings}
          onSetCaptureProtection={(enabled) =>
            void desktopStealth.setCaptureProtection(enabled)
          }
          onSetHideFromTaskbar={(hidden) =>
            void desktopStealth.setHideFromTaskbar(hidden)
          }
          onSetClickThroughGhost={(enabled) =>
            void desktopStealth.setClickThroughGhost(enabled)
          }
          onSetTemporaryMouseCapture={desktopStealth.setTemporaryMouseCapture}
          onSetOverlayOpacity={(val) =>
            void desktopStealth.setOverlayOpacity(val)
          }
          onSnapOverlay={(preset) =>
            void desktopStealth.snapOverlayToWebcam(preset)
          }
          onTogglePanicHide={() => void desktopStealth.togglePanicHide()}
          onOpenSettings={() => setSettingsOpen(true)}
          onExitOverlay={handleExitInterviewOverlay}
        />
      ) : mode === 'editor' && !isMonitorWindow ? (
        <EditorView
          studio={studio}
          scripts={studio.scripts}
          activeScript={activeScript}
          folders={studio.folders}
          rundownScriptIds={studio.rundownScriptIds}
          interviewCards={studio.interviewCards}
          activeCard={activeCard}
          settings={studio.settings}
          isDesktop={desktopStealth.isDesktop}
          stealthState={desktopStealth.stealthState}
          storageWarning={storageWarning}
          onDismissStorageWarning={() => setStorageWarning(null)}
          onSelectScript={handleSelectScript}
          onCreateScript={handleCreateScript}
          onUpdateScript={handleUpdateScript}
          onSaveSnapshot={handleSaveSnapshot}
          onRestoreSnapshot={handleRestoreSnapshot}
          onDuplicateScript={handleDuplicateScript}
          onDeleteScript={handleDeleteScript}
          onImportScripts={handleImportScripts}
          onRestoreWorkspaceBackup={handleRestoreWorkspaceBackup}
          onAddFolder={handleAddFolder}
          onUpdateRundown={handleUpdateRundown}
          onSelectCard={handleSelectCard}
          onCreateCard={handleCreateCard}
          onUpdateCard={handleUpdateCard}
          onDuplicateCard={handleDuplicateCard}
          onDeleteCard={handleDeleteCard}
          onUpdateSettings={handleUpdateSettings}
          onLaunchStage={() => {
            setIsRundownStage(false);
            setIsStealthStage(false);
            setMode('stage');
          }}
          onLaunchStealthStage={() => {
            setIsRundownStage(false);
            setIsStealthStage(false);
            setOverlayInitialSource('speech');
            setMode('interview-overlay');
            void desktopStealth.enterInterviewOverlay(
              studio.settings.overlayWebcamPreset
            );
          }}
          onLaunchRundown={() => {
            setIsRundownStage(true);
            setIsStealthStage(false);
            setMode('stage');
          }}
          onLaunchInterviewOverlay={handleLaunchInterviewOverlay}
          onOpenSettings={() => setSettingsOpen(true)}
          monitorHref={monitorHref}
          onOpenMonitorClick={handleOpenMonitorClick}
          editorPeerConnected={editorPeerConnected}
          onActiveTabChange={setEditorTab}
        />
      ) : (
        <PrompterStage
          script={stageScript}
          settings={studio.settings}
          keyBindings={studio.keyBindings}
          isSettingsOpen={settingsOpen}
          isMonitorWindow={isMonitorWindow}
          monitorSourceLabel={
            isMonitorWindow ? monitorSourceLabel : activeMonitorTarget.sourceLabel
          }
          monitorHref={monitorHref}
          onOpenMonitorClick={handleOpenMonitorClick}
          canInlineEdit={!isMonitorWindow && !isRundownStage}
          detectedMeetingApp={desktopStealth.stealthState.detectedMeetingApp}
          isStealthStage={isStealthStage}
          overlayOpacity={desktopStealth.stealthState.overlayOpacity}
          lastGlobalShortcut={lastGlobalShortcut}
          onToggleStealthStage={() => {
            setIsStealthStage((prev) => {
              const next = !prev;
              if (next) {
                void desktopStealth.enterInterviewOverlay(
                  studio.settings.overlayWebcamPreset
                );
              } else {
                void desktopStealth.exitInterviewOverlay();
              }
              return next;
            });
          }}
          onSetOverlayOpacity={(val) =>
            void desktopStealth.setOverlayOpacity(val)
          }
          onUpdateSettings={handleUpdateSettings}
          onInlineEditScript={(nextContent) =>
            handleUpdateScript(activeScript.id, { content: nextContent })
          }
          onRemoteScriptReceive={(remote, sourceLabel) => {
            setRemoteMonitorScript(remote);
            if (sourceLabel) setMonitorSourceLabel(sourceLabel);
          }}
          onExitStage={() => {
            if (isStealthStage) {
              setIsStealthStage(false);
              void desktopStealth.exitInterviewOverlay();
            }
            setIsRundownStage(false);
            setMode('editor');
          }}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      )}

      <SettingsModal
        isOpen={settingsOpen}
        settings={studio.settings}
        keyBindings={studio.keyBindings}
        isDesktop={desktopStealth.isDesktop}
        stealthState={desktopStealth.stealthState}
        onUpdateSettings={handleUpdateSettings}
        onUpdateKeyBindings={handleUpdateKeyBindings}
        onSetCaptureProtection={(enabled) =>
          void desktopStealth.setCaptureProtection(enabled)
        }
        onSetHideFromTaskbar={(hidden) =>
          void desktopStealth.setHideFromTaskbar(hidden)
        }
        onClose={() => setSettingsOpen(false)}
      />

      {mode !== 'interview-overlay' && <OfflineIndicator />}
    </>
  );
}
