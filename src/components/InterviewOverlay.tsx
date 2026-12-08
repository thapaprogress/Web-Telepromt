import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Ghost,
  GripHorizontal,
  ListChecks,
  Mic,
  MicOff,
  Minus,
  MonitorOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ScrollText,
  Search,
  Settings,
  Shield,
  ShieldOff,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  DesktopGlobalShortcutAction,
  DesktopStealthState,
  InterviewCueCard,
  PrompterSettings,
  ScriptItem,
  StarTag,
  WebcamAnchorPreset,
} from '../types/teleprompter';
import { parseScript } from '../utils/scriptParser';
import { usePrompterEngine } from '../hooks/usePrompterEngine';
import { useVoiceSync } from '../hooks/useVoiceSync';

export interface InterviewOverlayProps {
  scripts: ScriptItem[];
  activeScript: ScriptItem;
  initialSource?: 'speech' | 'qa';
  cards: InterviewCueCard[];
  activeCardId: string;
  settings: PrompterSettings;
  isDesktop: boolean;
  stealthState: DesktopStealthState;
  lastGlobalShortcut: { action: DesktopGlobalShortcutAction; seq: number } | null;
  onSelectScript: (id: string) => void;
  onAddScript: (title: string, content: string) => void;
  onSelectCard: (id: string) => void;
  onAddCard: (question: string, answer: string) => void;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onSetCaptureProtection: (enabled: boolean) => void;
  onSetHideFromTaskbar: (hidden: boolean) => void;
  onSetClickThroughGhost: (enabled: boolean) => void;
  onSetTemporaryMouseCapture: (capture: boolean) => void;
  onSetOverlayOpacity: (opacity: number) => void;
  onSnapOverlay: (preset: WebcamAnchorPreset) => void;
  onTogglePanicHide: () => void;
  onOpenSettings: () => void;
  onExitOverlay: () => void;
}

function starTagColor(tag: StarTag): string {
  switch (tag) {
    case 'Situation':
      return 'text-sky-400';
    case 'Task':
      return 'text-amber-300';
    case 'Action':
      return 'text-emerald-400';
    case 'Result':
      return 'text-[#FACC15]';
    default:
      return 'text-slate-400';
  }
}

export function InterviewOverlay({
  scripts,
  activeScript,
  initialSource = 'speech',
  cards,
  activeCardId,
  settings,
  isDesktop,
  stealthState,
  lastGlobalShortcut,
  onSelectScript,
  onAddScript,
  onSelectCard,
  onAddCard,
  onUpdateSettings,
  onSetCaptureProtection,
  onSetHideFromTaskbar,
  onSetClickThroughGhost,
  onSetTemporaryMouseCapture,
  onSetOverlayOpacity,
  onSnapOverlay,
  onTogglePanicHide,
  onOpenSettings,
  onExitOverlay,
}: InterviewOverlayProps) {
  const [sourceMode, setSourceMode] = useState<'speech' | 'qa'>(initialSource);
  const [addModal, setAddModal] = useState<'script' | 'kb' | null>(null);
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [isPlaying, setIsPlaying] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [activeBulletIdx, setActiveBulletIdx] = useState(0);
  const [jumpOpen, setJumpOpen] = useState(false);
  const [jumpQuery, setJumpQuery] = useState('');
  const [stealthPopoverOpen, setStealthPopoverOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const jumpInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const tokenDomMapRef = useRef<Map<string, HTMLSpanElement>>(new Map());
  const contentRefHolder = useRef<HTMLDivElement | null>(null);

  const activeCard = useMemo(
    () => cards.find((c) => c.id === activeCardId) || cards[0],
    [cards, activeCardId]
  );

  const activeCardIndex = useMemo(
    () => Math.max(0, cards.findIndex((c) => c.id === activeCard?.id)),
    [cards, activeCard]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Enable transparent document background when running inside frameless Electron window
  useEffect(() => {
    if (!isDesktop) return;
    document.documentElement.classList.add('cueglass-overlay-transparent');
    return () => {
      document.documentElement.classList.remove('cueglass-overlay-transparent');
    };
  }, [isDesktop]);

  useEffect(() => {
    setSourceMode(initialSource);
  }, [initialSource]);

  const isRollActive = sourceMode === 'speech' || settings.overlayViewMode === 'roll';

  // Build roll text from active Presentation Speech or Q&A card
  const rollText = useMemo(() => {
    if (sourceMode === 'speech') {
      return activeScript?.content ?? '';
    }
    if (!activeCard) return '';
    if (activeCard.fullScript.trim()) return activeCard.fullScript;
    return activeCard.bullets
      .map((b) => `${b.tag}: ${b.text}`)
      .join('\n\n');
  }, [sourceMode, activeScript, activeCard]);

  const parsedRoll = useMemo(() => parseScript(rollText), [rollText]);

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

  const lastVoiceMatchAtRef = useRef<number>(0);

  const engine = usePrompterEngine({
    wpm: settings.wpm,
    spokenWordCount: parsedRoll.spokenWordCount,
    isPlaying: isRollActive && isPlaying,
    isVoiceSyncActive: isRollActive && voiceEnabled,
    voiceHybridCruise: settings.voiceHybridCruise,
    lastVoiceMatchAt: lastVoiceMatchAtRef.current,
    honorPauseCues: settings.honorPauseCues,
    mirrorV: false,
    eyelinePosition: 28,
    onReachEnd: () => setIsPlaying(false),
  });

  contentRefHolder.current = engine.contentRef.current;

  const { voiceState, resetWordPointer } = useVoiceSync({
    enabled: isRollActive && voiceEnabled,
    language: settings.voiceLanguage,
    provider: settings.voiceEngineProvider,
    spokenTokens: parsedRoll.spokenTokens,
    onWordMatched: (tokenId) => {
      lastVoiceMatchAtRef.current = performance.now();
      const el = tokenDomMapRef.current.get(tokenId) || null;
      const top = getElementOffsetWithinContent(el);
      if (top !== null) {
        engine.scrollToElementOffset(top, false);
      }
    },
    onDisableRequested: () => setVoiceEnabled(false),
  });

  // Reset bullet focus & roll scroll position whenever switching Q&A cards
  useEffect(() => {
    setActiveBulletIdx(0);
    setIsPlaying(false);
    engine.resetToTop();
    resetWordPointer();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCard?.id]);

  // Filtered cards for Instant Keyword Jump bar
  const matchingCards = useMemo(() => {
    const q = jumpQuery.trim().toLowerCase();
    if (!q) return cards;
    return cards.filter((c) => {
      if (c.question.toLowerCase().includes(q)) return true;
      if (c.category.toLowerCase().includes(q)) return true;
      if (c.keywords.some((k) => k.toLowerCase().includes(q))) return true;
      return c.bullets.some((b) => b.text.toLowerCase().includes(q));
    });
  }, [cards, jumpQuery]);

  const cycleCard = useCallback(
    (delta: -1 | 1) => {
      if (cards.length <= 1) return;
      const nextIdx = (activeCardIndex + delta + cards.length) % cards.length;
      onSelectCard(cards[nextIdx].id);
      showToast(`Card ${nextIdx + 1}/${cards.length}: ${cards[nextIdx].question}`);
    },
    [activeCardIndex, cards, onSelectCard, showToast]
  );

  const openQuickJump = useCallback(() => {
    setJumpOpen(true);
    setJumpQuery('');
    window.requestAnimationFrame(() => {
      jumpInputRef.current?.focus();
    });
  }, []);

  // Handle Electron global OS hotkeys forwarded while Zoom has focus
  const processedShortcutSeqRef = useRef<number>(-1);
  useEffect(() => {
    if (!lastGlobalShortcut) return;
    if (lastGlobalShortcut.seq === processedShortcutSeqRef.current) return;
    processedShortcutSeqRef.current = lastGlobalShortcut.seq;

    switch (lastGlobalShortcut.action) {
      case 'togglePlay':
        if (settings.overlayViewMode === 'bullets') {
          onUpdateSettings({ overlayViewMode: 'roll' });
          setIsPlaying(true);
          showToast('Rolling Teleprompter');
        } else {
          setIsPlaying((p) => {
            const next = !p;
            showToast(next ? 'Rolling' : 'Paused');
            return next;
          });
        }
        break;
      case 'speedUp':
        if (settings.overlayViewMode === 'bullets') {
          setActiveBulletIdx((i) => Math.max(0, i - 1));
        } else {
          const up = Math.min(300, settings.wpm + 5);
          onUpdateSettings({ wpm: up });
          showToast(`${up} WPM`);
        }
        break;
      case 'speedDown':
        if (settings.overlayViewMode === 'bullets') {
          const maxB = Math.max(0, (activeCard?.bullets.length || 1) - 1);
          setActiveBulletIdx((i) => Math.min(maxB, i + 1));
        } else {
          const down = Math.max(40, settings.wpm - 5);
          onUpdateSettings({ wpm: down });
          showToast(`${down} WPM`);
        }
        break;
      case 'prevCard':
        cycleCard(-1);
        break;
      case 'nextCard':
        cycleCard(1);
        break;
      case 'panicHide':
        setIsPlaying(false);
        setVoiceEnabled(false);
        break;
      case 'toggleGhost':
        showToast(
          stealthState.clickThroughGhost
            ? 'Ghost Mode On (Clicks pass through)'
            : 'Ghost Mode Off'
        );
        break;
      case 'openQuickJump':
        openQuickJump();
        break;
    }
  }, [
    activeCard?.bullets.length,
    cycleCard,
    lastGlobalShortcut,
    onUpdateSettings,
    openQuickJump,
    settings.overlayViewMode,
    settings.wpm,
    showToast,
    stealthState.clickThroughGhost,
  ]);

  // Local keyboard shortcuts when overlay itself has focus (works in browser preview & desktop)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openQuickJump();
        return;
      }

      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'h' && !isDesktop) {
        e.preventDefault();
        setIsPlaying(false);
        setVoiceEnabled(false);
        onTogglePanicHide();
        return;
      }

      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'g' && !isDesktop) {
        e.preventDefault();
        onSetClickThroughGhost(!stealthState.clickThroughGhost);
        return;
      }

      if (e.key === 'Escape') {
        if (jumpOpen) {
          setJumpOpen(false);
          setJumpQuery('');
        } else if (stealthPopoverOpen) {
          setStealthPopoverOpen(false);
        } else if (stealthState.isHidden && !isDesktop) {
          onTogglePanicHide();
        }
        return;
      }

      if (isTyping) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (settings.overlayViewMode === 'roll') {
          setIsPlaying((p) => !p);
        } else {
          const maxB = Math.max(0, (activeCard?.bullets.length || 1) - 1);
          setActiveBulletIdx((i) => (i >= maxB ? 0 : i + 1));
        }
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        cycleCard(-1);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        cycleCard(1);
      } else if (e.code === 'ArrowDown') {
        e.preventDefault();
        if (settings.overlayViewMode === 'bullets') {
          const maxB = Math.max(0, (activeCard?.bullets.length || 1) - 1);
          setActiveBulletIdx((i) => Math.min(maxB, i + 1));
        } else {
          onUpdateSettings({ wpm: Math.max(40, settings.wpm - 5) });
        }
      } else if (e.code === 'ArrowUp') {
        e.preventDefault();
        if (settings.overlayViewMode === 'bullets') {
          setActiveBulletIdx((i) => Math.max(0, i - 1));
        } else {
          onUpdateSettings({ wpm: Math.min(300, settings.wpm + 5) });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeCard?.bullets.length,
    cycleCard,
    isDesktop,
    jumpOpen,
    onSetClickThroughGhost,
    onTogglePanicHide,
    onUpdateSettings,
    openQuickJump,
    settings.overlayViewMode,
    settings.wpm,
    stealthPopoverOpen,
    stealthState.clickThroughGhost,
    stealthState.isHidden,
  ]);

  const opacityValue = Math.min(1, Math.max(0.35, settings.overlayOpacity / 100));

  const overlayAlignClass =
    settings.overlayWebcamPreset === 'top-left'
      ? 'justify-start'
      : settings.overlayWebcamPreset === 'top-right'
      ? 'justify-end'
      : 'justify-center';

  const overlayCard = (
    <div
      className={`flex flex-col border border-slate-700/80 bg-[#050A14] text-slate-100 overflow-hidden transition-opacity duration-150 ${
        isDesktop
          ? 'w-full h-screen rounded-xl'
          : 'w-full max-w-[720px] h-[340px] rounded-xl shadow-2xl'
      } ${stealthState.clickThroughGhost ? 'ring-1 ring-amber-400/50' : ''}`}
      style={{
        opacity: isDesktop ? 1 : opacityValue,
        backgroundColor: isDesktop
          ? `rgba(4, 8, 18, ${Math.max(0.76, opacityValue)})`
          : '#050A14',
      }}
    >
      {/* Top Drag Strip & Compact Stealth Controls */}
      <div className="h-9 shrink-0 px-2.5 border-b border-slate-800/90 bg-[#0B1222]/95 flex items-center justify-between gap-2 electron-drag-region">
        <div className="flex items-center gap-2 min-w-0">
          <GripHorizontal className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <button
            type="button"
            onClick={() => {
              const next = !stealthState.captureProtection;
              onUpdateSettings({ stealthCaptureProtection: next });
              onSetCaptureProtection(next);
              showToast(
                next
                  ? 'Screen-share invisibility enabled'
                  : 'Screen-share invisibility disabled'
              );
            }}
            title="Toggle OS-level screen-share invisibility (Windows WDA_EXCLUDEFROMCAPTURE)"
            className={`electron-no-drag flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
              stealthState.captureProtection
                ? 'text-emerald-400 hover:bg-emerald-500/10'
                : 'text-amber-300 hover:bg-amber-500/10'
            }`}
          >
            {stealthState.captureProtection ? (
              <Shield className="w-3.5 h-3.5" />
            ) : (
              <ShieldOff className="w-3.5 h-3.5" />
            )}
            <span>
              {stealthState.captureProtection ? 'Stealth On' : 'Visible'}
            </span>
          </button>

          {stealthState.detectedMeetingApp && (
            <span className="hidden sm:inline text-[11px] text-slate-400 truncate">
              · {stealthState.detectedMeetingApp} detected (Camera free)
            </span>
          )}
        </div>

        {/* Center Segmented Switch: Presentation Speech vs Q&A KB + Always-Visible Opacity */}
        <div className="electron-no-drag flex items-center gap-1.5 shrink-0">
          <div className="flex items-center gap-0.5 p-0.5 rounded-md bg-slate-950 border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setSourceMode('speech');
                onUpdateSettings({ overlayViewMode: 'roll' });
              }}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                sourceMode === 'speech'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ScrollText className="w-3 h-3" />
              Speech
            </button>
            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setSourceMode('qa');
                onUpdateSettings({ overlayViewMode: 'bullets' });
              }}
              className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                sourceMode === 'qa'
                  ? 'bg-sky-500/20 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ListChecks className="w-3 h-3" />
              Q&amp;A KB
            </button>
          </div>
          <label
            title="Live see-through opacity"
            className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-950 border border-slate-800 text-[10px] text-slate-300 whitespace-nowrap"
          >
            <span>Op</span>
            <input
              type="range"
              min={35}
              max={100}
              step={5}
              value={settings.overlayOpacity}
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateSettings({ overlayOpacity: val });
                onSetOverlayOpacity(val);
              }}
              className="w-14 accent-emerald-400 cursor-pointer"
            />
            <span className="font-mono-tabular text-emerald-300 w-7 text-right">
              {settings.overlayOpacity}%
            </span>
          </label>
        </div>

        {/* Right Quick Stealth Actions */}
        <div
          className="electron-no-drag flex items-center gap-1 shrink-0"
          onMouseEnter={() => {
            if (stealthState.clickThroughGhost) {
              onSetTemporaryMouseCapture(true);
            }
          }}
          onMouseLeave={() => {
            if (stealthState.clickThroughGhost) {
              onSetTemporaryMouseCapture(false);
            }
          }}
        >
          <button
            type="button"
            onClick={() => openQuickJump()}
            title="Instant Keyword Jump (Ctrl+Shift+K)"
            className={`p-1 rounded transition-colors ${
              jumpOpen
                ? 'bg-sky-500/20 text-sky-300'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() =>
              onSetClickThroughGhost(!stealthState.clickThroughGhost)
            }
            title="Click-Through Ghost Mode (Ctrl+Shift+G)"
            className={`flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
              stealthState.clickThroughGhost
                ? 'bg-amber-500/20 text-amber-300'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <Ghost className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Ghost</span>
          </button>

          <button
            type="button"
            onClick={() => setStealthPopoverOpen((v) => !v)}
            title="Opacity, Webcam Snap & Taskbar Stealth"
            className={`p-1 rounded transition-colors ${
              stealthPopoverOpen
                ? 'bg-slate-800 text-white'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setVoiceEnabled(false);
              onTogglePanicHide();
            }}
            title="Panic-Hide Overlay (Ctrl+Shift+H)"
            className="p-1 rounded text-slate-400 hover:text-amber-300 hover:bg-slate-800 transition-colors"
          >
            <EyeOff className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setVoiceEnabled(false);
              onExitOverlay();
            }}
            title="Return to Studio Editor"
            className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Collapsible Stealth / Opacity / Webcam Anchor Strip */}
      {stealthPopoverOpen && (
        <div className="shrink-0 px-3 py-2 border-b border-slate-800 bg-[#080F1E] flex flex-wrap items-center justify-between gap-3 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Opacity</span>
            <input
              type="range"
              min={35}
              max={100}
              step={5}
              value={settings.overlayOpacity}
              onChange={(e) => {
                const val = Number(e.target.value);
                onUpdateSettings({ overlayOpacity: val });
                onSetOverlayOpacity(val);
              }}
              className="studio-slider w-24"
            />
            <span className="font-mono-tabular text-slate-200 w-8">
              {settings.overlayOpacity}%
            </span>
          </div>

          <div className="flex items-center gap-1">
            <span className="text-slate-400 mr-1">Snap</span>
            {(
              [
                { id: 'top-left', icon: AlignLeft, label: 'Top Left' },
                {
                  id: 'top-center',
                  icon: AlignCenterHorizontal,
                  label: 'Under Webcam (Center)',
                },
                { id: 'top-right', icon: AlignRight, label: 'Top Right' },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active = settings.overlayWebcamPreset === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  onClick={() => {
                    onUpdateSettings({ overlayWebcamPreset: item.id });
                    onSnapOverlay(item.id);
                  }}
                  className={`p-1 rounded transition-colors ${
                    active
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'text-slate-400 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !stealthState.hideFromTaskbar;
              onUpdateSettings({ stealthHideTaskbar: next });
              onSetHideFromTaskbar(next);
            }}
            className={`flex items-center gap-1 px-2 py-1 rounded border transition-colors whitespace-nowrap ${
              stealthState.hideFromTaskbar
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-900 text-slate-400 border-slate-700'
            }`}
          >
            <MonitorOff className="w-3 h-3" />
            Hide Taskbar & Alt-Tab:{' '}
            {stealthState.hideFromTaskbar ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-1 px-2 py-1 rounded bg-slate-900 text-slate-300 hover:text-white border border-slate-700 whitespace-nowrap"
          >
            <Settings className="w-3 h-3" />
            Voice & Keys
          </button>
        </div>
      )}

      {/* Instant Q&A Keyword Jump Bar OR Compact Card Topic Rail */}
      <div className="shrink-0 px-2.5 py-1.5 border-b border-slate-800/80 bg-[#070D19] flex items-center gap-2">
        {jumpOpen ? (
          <div className="flex-1 flex items-center gap-2">
            <Search className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <input
              ref={jumpInputRef}
              type="text"
              value={jumpQuery}
              onChange={(e) => setJumpQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && matchingCards.length > 0) {
                  e.preventDefault();
                  onSelectCard(matchingCards[0].id);
                  setJumpOpen(false);
                  setJumpQuery('');
                } else if (e.key === 'Escape') {
                  setJumpOpen(false);
                  setJumpQuery('');
                }
              }}
              placeholder="Type keyword (salary, conflict, design...) and press Enter"
              className="flex-1 min-w-0 bg-transparent text-xs text-white placeholder:text-slate-500 focus:outline-none"
            />
            <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
              {matchingCards.length} match
            </span>
            <button
              type="button"
              onClick={() => {
                setJumpOpen(false);
                setJumpQuery('');
              }}
              className="p-0.5 rounded text-slate-400 hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <button
              type="button"
              onClick={() => cycleCard(-1)}
              title="Previous card (Ctrl+Shift+Left)"
              className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>

            <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
              {cards.map((card, idx) => {
                const isSelected = card.id === activeCard?.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onSelectCard(card.id)}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 max-w-[175px] truncate ${
                      isSelected
                        ? 'bg-sky-500/20 text-sky-300'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="font-mono-tabular opacity-60 mr-1">
                      {idx + 1}.
                    </span>
                    {card.question}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => cycleCard(1)}
              title="Next card (Ctrl+Shift+Right)"
              className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 shrink-0"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </>
        )}
        {sourceMode === 'speech' && !jumpOpen && (
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 min-w-0">
            {scripts.map((sc) => (
              <button
                key={sc.id}
                type="button"
                onClick={() => {
                  setIsPlaying(false);
                  onSelectScript(sc.id);
                }}
                className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  sc.id === activeScript?.id
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/70'
                }`}
              >
                {sc.title}
              </button>
            ))}
          </div>
        )}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setNewTitle('');
              setNewContent('');
              setAddModal('script');
            }}
            className="flex items-center gap-0.5 px-2 py-0.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 text-[10px] font-semibold whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            Add Script
          </button>
          <button
            type="button"
            onClick={() => {
              setNewTitle('');
              setNewContent('');
              setAddModal('kb');
            }}
            className="flex items-center gap-0.5 px-2 py-0.5 rounded bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/30 text-[10px] font-semibold whitespace-nowrap"
          >
            <Plus className="w-3 h-3" />
            Add KB
          </button>
        </div>
      </div>

      {/* Live Keyword Search Results Dropdown */}
      {jumpOpen && jumpQuery.trim().length > 0 && (
        <div className="shrink-0 max-h-32 overflow-y-auto border-b border-slate-800 bg-[#0B1222] divide-y divide-slate-800/70">
          {matchingCards.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-500">
              No Q&A cards match "{jumpQuery}".
            </div>
          ) : (
            matchingCards.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onSelectCard(c.id);
                  setJumpOpen(false);
                  setJumpQuery('');
                }}
                className="w-full px-3 py-1.5 text-left hover:bg-slate-800/80 flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-slate-100 font-medium truncate">
                  {c.question}
                </span>
                <span className="text-[11px] text-slate-400 shrink-0">
                  {c.category}
                </span>
              </button>
            ))
          )}
        </div>
      )}

      {/* Main Content Area: Compact Bullets OR 120fps Teleprompter Roll */}
      {!isRollActive ? (
        <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2 relative">
          {!activeCard || activeCard.bullets.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              No talking bullets on this card. Switch to Roll mode or edit in
              Studio.
            </p>
          ) : (
            activeCard.bullets.map((b, idx) => {
              const isCurrent = idx === activeBulletIdx;
              const isPast = idx < activeBulletIdx;
              return (
                <div
                  key={b.id}
                  onClick={() => setActiveBulletIdx(idx)}
                  className={`px-3 py-2 rounded-lg cursor-pointer transition-colors ${
                    isCurrent
                      ? 'bg-slate-900/90 border border-sky-500/35 text-white'
                      : isPast
                      ? 'text-slate-500 hover:text-slate-300 border border-transparent'
                      : 'text-slate-200 hover:bg-slate-900/50 border border-transparent'
                  }`}
                >
                  <div className="flex items-baseline gap-2.5 leading-snug text-[15px]">
                    <span
                      className={`font-mono-tabular text-[10px] font-semibold uppercase tracking-wider shrink-0 ${
                        isPast ? 'text-slate-600' : starTagColor(b.tag)
                      }`}
                    >
                      {b.tag}
                    </span>
                    <span>{b.text}</span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div
          ref={engine.viewportRef}
          onWheel={engine.handleWheel}
          onPointerDown={engine.handlePointerDown}
          onPointerMove={engine.handlePointerMove}
          onPointerUp={engine.handlePointerUp}
          className="flex-1 relative overflow-hidden select-none prompter-edge-fade"
        >
          {/* Subtle Eyeline Band */}
          <div
            className="pointer-events-none absolute inset-x-0 border-y border-[#FACC15]/25 bg-[#FACC15]/[0.04]"
            style={{ top: '24%', height: '38px' }}
          />

          <div
            ref={engine.contentRef}
            style={{ willChange: 'transform' }}
            className="px-6"
          >
            <div style={{ height: `${Math.max(32, engine.eyelineInnerY)}px` }} />
            <div
              ref={engine.textBodyRef}
              className="space-y-3"
              style={{
                fontSize: `${Math.min(34, Math.max(18, Math.round(settings.fontSize * 0.36)))}px`,
                lineHeight: 1.45,
                color: settings.textColor,
              }}
            >
              {parsedRoll.blocks.map((block) => {
                if (block.type === 'empty') {
                  return <div key={block.id} className="h-1.5" />;
                }
                if (block.type === 'chapter') {
                  return (
                    <div
                      key={block.id}
                      className="text-xs font-mono-tabular text-sky-400 font-semibold"
                    >
                      {block.chapterTitle}
                    </div>
                  );
                }
                return (
                  <p key={block.id} className="font-medium tracking-[0.01em]">
                    {block.tokens.map((tok, tIdx) => {
                      const isMatched =
                        voiceEnabled && voiceState.matchedTokenId === tok.id;
                      return (
                        <span
                          key={tok.id}
                          ref={(node) => {
                            if (node) tokenDomMapRef.current.set(tok.id, node);
                            else tokenDomMapRef.current.delete(tok.id);
                          }}
                          className={
                            isMatched
                              ? 'underline decoration-[#FACC15] decoration-2 underline-offset-4'
                              : undefined
                          }
                        >
                          {tIdx > 0 ? ' ' : ''}
                          {tok.isDirective ? (
                            <span className="font-mono-tabular text-[0.65em] text-rose-400">
                              {tok.rawWord}
                            </span>
                          ) : tok.isHighlighted ? (
                            <span className="text-[#FACC15] font-semibold">
                              {tok.rawWord}
                            </span>
                          ) : (
                            tok.rawWord
                          )}
                        </span>
                      );
                    })}
                  </p>
                );
              })}
            </div>
            <div style={{ height: '140px' }} />
          </div>
        </div>
      )}

      {/* Slim Bottom Transport & Status Strip */}
      <div className="h-9 shrink-0 px-3 border-t border-slate-800/90 bg-[#0B1222]/95 flex items-center justify-between gap-2 text-[11px]">
        {isRollActive ? (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPlaying((p) => !p)}
              className={`flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-semibold transition-colors whitespace-nowrap ${
                isPlaying
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-sky-500 text-slate-950 hover:bg-sky-400'
              }`}
            >
              {isPlaying ? (
                <>
                  <Pause className="w-3 h-3 fill-current" />
                  Pause
                </>
              ) : (
                <>
                  <Play className="w-3 h-3 fill-current" />
                  Roll
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setIsPlaying(false);
                engine.resetToTop();
                resetWordPointer();
              }}
              title="Reset to top"
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <RotateCcw className="w-3 h-3" />
            </button>

            <div className="flex items-center gap-1 pl-1">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ wpm: Math.max(40, settings.wpm - 5) })
                }
                className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="font-mono-tabular text-slate-200 w-14 text-center">
                {settings.wpm} WPM
              </span>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ wpm: Math.min(300, settings.wpm + 5) })
                }
                className="p-0.5 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              title="Toggle Voice-Activated Scrolling (Offline Vosk / Web Speech / Hotkey Fallback)"
              className={`flex items-center gap-1 px-2 py-1 rounded font-medium transition-colors whitespace-nowrap ${
                voiceEnabled
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {voiceEnabled ? (
                <Mic className="w-3 h-3" />
              ) : (
                <MicOff className="w-3 h-3" />
              )}
              <span>
                {voiceState.status === 'loading-model'
                  ? `Loading ${voiceState.modelProgress}%`
                  : voiceEnabled
                  ? voiceState.activeEngine === 'offline-vosk'
                    ? 'Vosk Live'
                    : 'Voice Live'
                  : 'Voice'}
              </span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-slate-400 font-mono-tabular">
            <span>
              Point {Math.min(activeBulletIdx + 1, Math.max(1, activeCard?.bullets.length || 1))}/
              {Math.max(1, activeCard?.bullets.length || 1)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-sans text-slate-500">
              Space / Arrows to step
            </span>
          </div>
        )}

        <div className="text-[11px] text-slate-400 truncate">
          {toastMsg ? (
            <span className="text-sky-300">{toastMsg}</span>
          ) : voiceState.errorMessage ? (
            <span className="text-amber-300">{voiceState.errorMessage}</span>
          ) : (
            <span className="font-mono-tabular text-slate-500">
              Ctrl+Shift+H Hide · G Ghost · K Jump
            </span>
          )}
        </div>
      </div>
    </div>
  );

  const addModalNode = addModal ? (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!newTitle.trim() || !newContent.trim()) return;
          if (addModal === 'script') {
            onAddScript(newTitle.trim(), newContent.trim());
            setSourceMode('speech');
            onUpdateSettings({ overlayViewMode: 'roll' });
            showToast('Added presentation script');
          } else {
            onAddCard(newTitle.trim(), newContent.trim());
            setSourceMode('qa');
            showToast('Added Q&A knowledge card');
          }
          setAddModal(null);
        }}
        className="w-full max-w-md rounded-xl border border-slate-700 bg-[#0F172A] p-4 shadow-2xl space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-bold text-white">
            {addModal === 'script' ? 'Add Presentation Script' : 'Add Knowledge Base / Q&A Card'}
          </h4>
          <button
            type="button"
            onClick={() => setAddModal(null)}
            className="p-1 rounded text-slate-400 hover:text-white"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <input
          type="text"
          required
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder={addModal === 'script' ? 'Script Title (e.g. PhD Defense)' : 'Question or Topic'}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
        />
        <textarea
          required
          rows={5}
          value={newContent}
          onChange={(e) => setNewContent(e.target.value)}
          placeholder={addModal === 'script' ? 'Paste your speech script here...' : 'Paste your answer, facts, or bullet notes...'}
          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white focus:border-emerald-400 focus:outline-none"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setAddModal(null)}
            className="px-3 py-1 rounded-lg border border-slate-700 text-xs text-slate-300"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 text-xs font-bold"
          >
            Save &amp; Use
          </button>
        </div>
      </form>
    </div>
  ) : null;

  // Inside native Windows Electron .exe: render the frameless overlay directly filling the compact HWND
  if (isDesktop) {
    return (
      <>
        {overlayCard}
        {addModalNode}
      </>
    );
  }

  // Inside Web Browser Preview: frame the compact webcam overlay at the top of a clean simulated desktop canvas
  return (
    <div className="h-screen w-full bg-[#020617] flex flex-col overflow-hidden">
      {/* Simulated Webcam Lens Reference Strip */}
      <div className="shrink-0 px-4 py-2 border-b border-slate-800/80 bg-[#080F1E] flex items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2 text-slate-300 min-w-0">
          <span className="font-display font-semibold text-white whitespace-nowrap">
            Interview Overlay Preview
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-slate-400 truncate">
            In the Windows .exe build, this compact bar floats directly below
            your webcam invisible to Zoom screen-share.
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {stealthState.isHidden && (
            <button
              type="button"
              onClick={onTogglePanicHide}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-400 text-slate-950 hover:bg-amber-300 transition-colors whitespace-nowrap"
            >
              <Eye className="w-3.5 h-3.5" />
              Restore from Panic-Hide (Ctrl+Shift+H)
            </button>
          )}
          <button
            type="button"
            onClick={onExitOverlay}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Exit to Studio
          </button>
        </div>
      </div>

      {/* Desktop Canvas Workspace Simulation */}
      <div className="flex-1 p-4 sm:p-6 flex flex-col items-stretch justify-between relative bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.06),_transparent_55%)]">
        {/* Top Webcam Anchor Zone */}
        <div className={`w-full flex ${overlayAlignClass}`}>
          {stealthState.isHidden ? (
            <div className="w-full max-w-[720px] rounded-xl border border-dashed border-slate-700 bg-slate-950/60 p-6 text-center space-y-2">
              <p className="text-sm font-display font-semibold text-slate-200">
                Overlay Hidden (Panic-Hide Active)
              </p>
              <p className="text-xs text-slate-400">
                Scrolling paused. Press{' '}
                <span className="font-mono-tabular text-slate-200">
                  Ctrl+Shift+H
                </span>{' '}
                or click Restore above to bring it back without stealing Zoom
                focus.
              </p>
            </div>
          ) : (
            overlayCard
          )}
        </div>

        {/* Simulated Zoom Meeting Background Hint */}
        <div className="mx-auto max-w-2xl w-full rounded-xl border border-slate-800/70 bg-slate-950/50 p-5 text-center space-y-2">
          <p className="text-xs font-medium text-slate-300">
            Zoom / Microsoft Teams / Coding IDE sits cleanly underneath
          </p>
          <p className="text-xs text-slate-500 leading-relaxed">
            Test Bullet stepping (<span className="font-mono-tabular text-slate-300">Space</span>),
            card switching (<span className="font-mono-tabular text-slate-300">← / →</span>),
            instant keyword jump (<span className="font-mono-tabular text-slate-300">Ctrl+K</span>),
            opacity slider, and Panic-Hide (<span className="font-mono-tabular text-slate-300">Ctrl+Shift+H</span>) right here.
            When packaged via <span className="font-mono-tabular text-slate-300">npm run dist:win</span>,
            Windows applies <span className="font-mono-tabular text-slate-300">WDA_EXCLUDEFROMCAPTURE</span> so
            only you see this overlay.
          </p>
        </div>
      </div>
      {addModalNode}
    </div>
  );
}
