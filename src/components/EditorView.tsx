import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  FlipHorizontal2,
  FlipVertical2,
  FolderPlus,
  HardDriveDownload,
  Hash,
  Highlighter,
  History,
  ListChecks,
  ListVideo,
  Maximize2,
  Menu,
  Minus,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  UserRound,
  Video,
  X,
} from 'lucide-react';
import type {
  CountdownSeconds,
  DesktopStealthState,
  InterviewCueCard,
  PrompterSettings,
  ScriptItem,
  StorageSchema,
} from '../types/teleprompter';
import {
  calculateDurationSeconds,
  formatTimeMMSS,
  parseScript,
  smartCleanupScript,
} from '../utils/scriptParser';
import {
  exportWorkspaceBackupJson,
  importScriptFiles,
  parseWorkspaceBackupFile,
} from '../utils/fileImporters';
import { PWAInstallButton } from './PWAInstallButton';
import { InterviewDeckEditor } from './InterviewDeckEditor';

export interface EditorViewProps {
  studio: StorageSchema;
  scripts: ScriptItem[];
  activeScript: ScriptItem;
  folders: string[];
  rundownScriptIds: string[];
  interviewCards: InterviewCueCard[];
  activeCard: InterviewCueCard;
  settings: PrompterSettings;
  isDesktop: boolean;
  stealthState: DesktopStealthState;
  storageWarning: string | null;
  onDismissStorageWarning: () => void;
  onSelectScript: (id: string) => void;
  onCreateScript: (folder?: string) => void;
  onUpdateScript: (
    id: string,
    patch: Partial<Pick<ScriptItem, 'title' | 'content' | 'folder'>>
  ) => void;
  onSaveSnapshot: (id: string, label: string) => void;
  onRestoreSnapshot: (id: string, snapshotId: string) => void;
  onDuplicateScript: (id: string) => void;
  onDeleteScript: (id: string) => void;
  onImportScripts: (items: Array<{ title: string; content: string }>) => void;
  onRestoreWorkspaceBackup: (next: StorageSchema) => void;
  onAddFolder: (folderName: string) => void;
  onUpdateRundown: (nextIds: string[]) => void;
  onSelectCard: (id: string) => void;
  onCreateCard: () => void;
  onUpdateCard: (
    id: string,
    patch: Partial<
      Pick<
        InterviewCueCard,
        'question' | 'category' | 'keywords' | 'bullets' | 'fullScript'
      >
    >
  ) => void;
  onDuplicateCard: (id: string) => void;
  onDeleteCard: (id: string) => void;
  onUpdateSettings: (patch: Partial<PrompterSettings>) => void;
  onLaunchStage: () => void;
  onLaunchStealthStage: () => void;
  onLaunchRundown: () => void;
  onLaunchInterviewOverlay: () => void;
  onOpenSettings: () => void;
  monitorHref: string;
  onOpenMonitorClick: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  editorPeerConnected?: boolean;
  onActiveTabChange?: (tab: 'scripts' | 'interview' | 'rundown') => void;
}

const CUE_SNIPPETS: ReadonlyArray<{ label: string; snippet: string }> = [
  { label: '[PAUSE 2s]', snippet: '[PAUSE 2s]' },
  { label: '[CAMERA A]', snippet: '[CAMERA A]' },
  { label: '[B-ROLL]', snippet: '[B-ROLL]' },
  { label: '[SMILE / BREATHE]', snippet: '[SMILE / BREATHE]' },
];

export function EditorView({
  studio,
  scripts,
  activeScript,
  folders,
  rundownScriptIds,
  interviewCards,
  activeCard,
  settings,
  isDesktop,
  stealthState,
  storageWarning,
  onDismissStorageWarning,
  onSelectScript,
  onCreateScript,
  onUpdateScript,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDuplicateScript,
  onDeleteScript,
  onImportScripts,
  onRestoreWorkspaceBackup,
  onAddFolder,
  onUpdateRundown,
  onSelectCard,
  onCreateCard,
  onUpdateCard,
  onDuplicateCard,
  onDeleteCard,
  onUpdateSettings,
  onLaunchStage,
  onLaunchStealthStage,
  onLaunchRundown,
  onLaunchInterviewOverlay,
  onOpenSettings,
  monitorHref,
  onOpenMonitorClick,
  editorPeerConnected = false,
  onActiveTabChange,
}: EditorViewProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const backupInputRef = useRef<HTMLInputElement | null>(null);

  const [sidebarTab, setSidebarTabState] = useState<
    'scripts' | 'interview' | 'rundown'
  >('scripts');
  const setSidebarTab = (next: 'scripts' | 'interview' | 'rundown') => {
    setSidebarTabState(next);
    onActiveTabChange?.(next);
  };
  const [searchQuery, setSearchQuery] = useState('');
  const [cardSearchQuery, setCardSearchQuery] = useState('');
  const [selectedFolder, setSelectedFolder] = useState<string>('All');
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [showSplitPreview, setShowSplitPreview] = useState(true);
  const [showSnapshotsDrawer, setShowSnapshotsDrawer] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [stagePickerOpen, setStagePickerOpen] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addingFolder, setAddingFolder] = useState(false);
  const [newFolderDraft, setNewFolderDraft] = useState('');
  const [preCleanupBackup, setPreCleanupBackup] = useState<{
    scriptId: string;
    content: string;
  } | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const parsed = useMemo(
    () => parseScript(activeScript.content),
    [activeScript.content]
  );

  const estimatedSeconds = useMemo(
    () => calculateDurationSeconds(parsed.spokenWordCount, settings.wpm),
    [parsed.spokenWordCount, settings.wpm]
  );

  const rundownScripts = useMemo(
    () =>
      rundownScriptIds
        .map((id) => scripts.find((s) => s.id === id))
        .filter((s): s is ScriptItem => Boolean(s)),
    [rundownScriptIds, scripts]
  );

  const rundownStats = useMemo(() => {
    let words = 0;
    for (const s of rundownScripts) {
      words += parseScript(s.content).spokenWordCount;
    }
    return {
      words,
      seconds: calculateDurationSeconds(words, settings.wpm),
    };
  }, [rundownScripts, settings.wpm]);

  const filteredScripts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scripts.filter((s) => {
      const folderMatch =
        selectedFolder === 'All' || s.folder === selectedFolder;
      if (!folderMatch) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.content.toLowerCase().includes(q) ||
        s.folder.toLowerCase().includes(q)
      );
    });
  }, [scripts, searchQuery, selectedFolder]);

  const filteredCards = useMemo(() => {
    const q = cardSearchQuery.trim().toLowerCase();
    if (!q) return interviewCards;
    return interviewCards.filter(
      (c) =>
        c.question.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        c.keywords.some((k) => k.toLowerCase().includes(q)) ||
        c.bullets.some((b) => b.text.toLowerCase().includes(q))
    );
  }, [interviewCards, cardSearchQuery]);

  const showTransientNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const insertAtCursor = (
    textToInsert: string,
    mode: 'cue' | 'chapter' | 'highlight' | 'speaker'
  ) => {
    const textarea = textareaRef.current;
    const current = activeScript.content;

    if (!textarea) {
      onUpdateScript(activeScript.id, {
        content: `${current}\n${textToInsert}`,
      });
      return;
    }

    const start = textarea.selectionStart ?? current.length;
    const end = textarea.selectionEnd ?? current.length;
    const before = current.slice(0, start);
    const selected = current.slice(start, end);
    const after = current.slice(end);

    let nextContent = current;
    let nextCursor = start;

    if (mode === 'highlight') {
      const inner = selected.trim() || 'key phrase';
      const replacement = `==${inner}==`;
      nextContent = `${before}${replacement}${after}`;
      nextCursor = start + replacement.length;
    } else if (mode === 'chapter') {
      const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
      const prefix = needsLeadingNewline ? '\n\n# ' : '# ';
      const title = selected.trim() || 'Chapter Title';
      const suffix = after.startsWith('\n') ? '' : '\n';
      nextContent = `${before}${prefix}${title}${suffix}${after}`;
      nextCursor = start + prefix.length + title.length;
    } else if (mode === 'speaker') {
      const needsLeadingNewline = before.length > 0 && !before.endsWith('\n');
      const prefix = needsLeadingNewline ? '\n' : '';
      const label = `${prefix}${textToInsert} `;
      nextContent = `${before}${label}${selected}${after}`;
      nextCursor = start + label.length + selected.length;
    } else {
      const needsSpaceBefore = before.length > 0 && !/\s$/.test(before);
      const needsSpaceAfter = after.length > 0 && !/^\s/.test(after);
      const inserted = `${needsSpaceBefore ? ' ' : ''}${textToInsert}${needsSpaceAfter ? ' ' : ''}`;
      nextContent = `${before}${inserted}${after}`;
      nextCursor = start + inserted.length;
    }

    onUpdateScript(activeScript.id, { content: nextContent });

    window.requestAnimationFrame(() => {
      textarea.focus();
      textarea.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleSmartCleanup = () => {
    const cleaned = smartCleanupScript(activeScript.content);
    if (cleaned === activeScript.content) {
      showTransientNotice('Script is already cleanly formatted.');
      return;
    }
    onSaveSnapshot(activeScript.id, 'Before Smart Cleanup');
    setPreCleanupBackup({
      scriptId: activeScript.id,
      content: activeScript.content,
    });
    onUpdateScript(activeScript.id, { content: cleaned });
    showTransientNotice('Expanded symbols and split dense paragraphs.');
  };

  const handleUndoCleanup = () => {
    if (!preCleanupBackup || preCleanupBackup.scriptId !== activeScript.id) {
      return;
    }
    onUpdateScript(activeScript.id, { content: preCleanupBackup.content });
    setPreCleanupBackup(null);
    showTransientNotice('Restored previous script formatting.');
  };

  const handleExport = (ext: 'txt' | 'md') => {
    const safeName =
      activeScript.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'script';
    const blob = new Blob([activeScript.content], {
      type:
        ext === 'md'
          ? 'text/markdown;charset=utf-8'
          : 'text/plain;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${safeName}.${ext}`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showTransientNotice(`Exported ${safeName}.${ext}`);
  };

  const processImportedFiles = async (files: FileList | File[]) => {
    const { imported, skipped } = await importScriptFiles(files);
    if (imported.length > 0) {
      onImportScripts(imported);
      showTransientNotice(
        imported.length === 1
          ? `Imported "${imported[0].title}"`
          : `Imported ${imported.length} scripts`
      );
    } else if (skipped.length > 0) {
      showTransientNotice(
        'Supported formats: .txt, .md, .docx, and .srt/.vtt'
      );
    }
  };

  const handleRestoreBackupFile = async (file: File) => {
    try {
      const next = await parseWorkspaceBackupFile(file);
      onRestoreWorkspaceBackup(next);
      showTransientNotice(
        `Restored backup (${next.scripts.length} scripts)`
      );
    } catch {
      showTransientNotice('Invalid CueGlass JSON backup file.');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void processImportedFiles(e.dataTransfer.files);
    }
  };

  const commitRename = (id: string) => {
    const cleaned = renameDraft.trim();
    if (cleaned) {
      onUpdateScript(id, { title: cleaned });
    }
    setRenamingId(null);
    setRenameDraft('');
  };

  const commitNewFolder = () => {
    const trimmed = newFolderDraft.trim();
    if (trimmed) {
      onAddFolder(trimmed);
      setSelectedFolder(trimmed);
    }
    setAddingFolder(false);
    setNewFolderDraft('');
  };

  const moveRundownItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= rundownScriptIds.length) return;
    const copy = [...rundownScriptIds];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    onUpdateRundown(copy);
  };

  const snapshots = activeScript.snapshots || [];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1222] border-r border-slate-800/90">
      {/* Sidebar Segmented Switch: Scripts · Q&A Deck · Rundown */}
      <div className="p-3.5 border-b border-slate-800/80 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 rounded-lg border border-slate-800 flex-1">
            <button
              type="button"
              onClick={() => setSidebarTab('scripts')}
              className={`py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                sidebarTab === 'scripts'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Scripts
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('interview')}
              className={`py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                sidebarTab === 'interview'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Q&amp;A ({interviewCards.length})
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab('rundown')}
              className={`py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                sidebarTab === 'rundown'
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Rundown
            </button>
          </div>
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white"
            aria-label="Close library"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {sidebarTab === 'interview' && (
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={cardSearchQuery}
                onChange={(e) => setCardSearchQuery(e.target.value)}
                placeholder="Filter Q&A or keywords..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#0F172A] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/60"
              />
            </div>
            <button
              type="button"
              onClick={onCreateCard}
              title="Create new interview Q&A card"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Card
            </button>
          </div>
        )}

        {sidebarTab === 'scripts' && (
          <>
            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search scripts..."
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#0F172A] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/60"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  onCreateScript(
                    selectedFolder === 'All' ? 'General' : selectedFolder
                  )
                }
                title="Create new script"
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap shrink-0"
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                New
              </button>
            </div>

            <div className="flex items-center gap-1 flex-wrap">
              {['All', ...folders].map((folder) => {
                const active = selectedFolder === folder;
                return (
                  <button
                    key={folder}
                    type="button"
                    onClick={() => setSelectedFolder(folder)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                    }`}
                  >
                    {folder}
                  </button>
                );
              })}
              {!addingFolder ? (
                <button
                  type="button"
                  onClick={() => setAddingFolder(true)}
                  title="Create folder"
                  className="p-1 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800/60 transition-colors"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              ) : (
                <div className="flex items-center gap-1 w-full mt-1">
                  <input
                    type="text"
                    autoFocus
                    value={newFolderDraft}
                    onChange={(e) => setNewFolderDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitNewFolder();
                      if (e.key === 'Escape') {
                        setAddingFolder(false);
                        setNewFolderDraft('');
                      }
                    }}
                    placeholder="Folder name"
                    className="flex-1 min-w-0 px-2 py-1 rounded bg-[#0F172A] border border-slate-700 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={commitNewFolder}
                    className="p-1 rounded bg-sky-500 text-slate-950"
                    aria-label="Save folder"
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Tab Body: Script List OR Show Rundown Playlist */}
      {sidebarTab === 'scripts' ? (
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredScripts.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-slate-400 mb-3">
                No scripts match this filter.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedFolder('All');
                }}
                className="text-xs text-sky-400 hover:text-sky-300 font-medium"
              >
                Show all scripts
              </button>
            </div>
          ) : (
            filteredScripts.map((script) => {
              const isSelected = script.id === activeScript.id;
              const stats = parseScript(script.content);
              const durSec = calculateDurationSeconds(
                stats.spokenWordCount,
                settings.wpm
              );
              const inRundown = rundownScriptIds.includes(script.id);

              return (
                <div
                  key={script.id}
                  onClick={() => {
                    onSelectScript(script.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`group rounded-lg px-3 py-2.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#16223A] border border-slate-700/80'
                      : 'border border-transparent hover:bg-slate-900/80'
                  }`}
                >
                  {renamingId === script.id ? (
                    <div
                      className="flex items-center gap-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <input
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(script.id);
                          if (e.key === 'Escape') setRenamingId(null);
                        }}
                        onBlur={() => commitRename(script.id)}
                        className="flex-1 min-w-0 px-2 py-1 rounded bg-slate-950 border border-sky-500 text-xs text-white focus:outline-none"
                      />
                    </div>
                  ) : (
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium truncate ${
                            isSelected ? 'text-white' : 'text-slate-200'
                          }`}
                        >
                          {script.title || 'Untitled Script'}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-400 font-mono-tabular">
                          <span>{stats.spokenWordCount}w</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatTimeMMSS(durSec)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans truncate text-slate-500">
                            {script.folder}
                          </span>
                        </div>
                      </div>

                      <div
                        className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {!inRundown && (
                          <button
                            type="button"
                            title="Add to Show Rundown"
                            onClick={() => {
                              onUpdateRundown([...rundownScriptIds, script.id]);
                              showTransientNotice(
                                `Added "${script.title}" to Rundown`
                              );
                            }}
                            className="p-1 rounded text-slate-400 hover:text-sky-300 hover:bg-slate-700/70"
                          >
                            <ListVideo className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          type="button"
                          title="Rename script"
                          onClick={() => {
                            setRenamingId(script.id);
                            setRenameDraft(script.title);
                          }}
                          className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700/70"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          title="Duplicate script"
                          onClick={() => onDuplicateScript(script.id)}
                          className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700/70"
                        >
                          <Copy className="w-3 h-3" />
                        </button>
                        {scripts.length > 1 && (
                          <button
                            type="button"
                            title="Delete script"
                            onClick={() => setConfirmDeleteId(script.id)}
                            className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-700/70"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {confirmDeleteId === script.id && (
                    <div
                      className="mt-2 pt-2 border-t border-slate-700/70 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="text-[11px] text-red-300">
                        Delete script?
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-0.5 rounded text-[11px] text-slate-300 hover:bg-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteScript(script.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-0.5 rounded text-[11px] font-medium bg-red-600 text-white hover:bg-red-500"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      ) : sidebarTab === 'interview' ? (
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {filteredCards.length === 0 ? (
            <div className="px-3 py-8 text-center">
              <p className="text-xs text-slate-400 mb-3">
                No Q&amp;A cards match your filter.
              </p>
              <button
                type="button"
                onClick={() => setCardSearchQuery('')}
                className="text-xs text-sky-400 hover:text-sky-300 font-medium"
              >
                Show all Q&amp;A cards
              </button>
            </div>
          ) : (
            filteredCards.map((card, idx) => {
              const isSelected = card.id === activeCard.id;
              return (
                <div
                  key={card.id}
                  onClick={() => {
                    onSelectCard(card.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`group rounded-lg px-3 py-2.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'bg-[#16223A] border border-slate-700/80'
                      : 'border border-transparent hover:bg-slate-900/80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          isSelected ? 'text-white' : 'text-slate-200'
                        }`}
                      >
                        <span className="font-mono-tabular text-xs text-slate-500 mr-1.5">
                          {idx + 1}.
                        </span>
                        {card.question || 'Untitled Q&A Card'}
                      </p>
                      <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-400">
                        <span>{card.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          {card.bullets.length} bullets
                        </span>
                      </div>
                    </div>

                    <div
                      className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity shrink-0"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        title="Duplicate card"
                        onClick={() => onDuplicateCard(card.id)}
                        className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700/70"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {interviewCards.length > 1 && (
                        <button
                          type="button"
                          title="Delete card"
                          onClick={() => onDeleteCard(card.id)}
                          className="p-1 rounded text-slate-400 hover:text-red-400 hover:bg-slate-700/70"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="text-xs text-slate-400 leading-relaxed">
            Chain scripts back-to-back for continuous multi-segment broadcasts.
          </div>

          {rundownScripts.length > 0 && (
            <div className="space-y-1.5">
              {rundownScripts.map((seg, idx) => (
                <div
                  key={`${seg.id}_${idx}`}
                  className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[#0F172A] border border-slate-800 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="font-mono-tabular text-[11px] text-sky-400 shrink-0">
                      {idx + 1}.
                    </span>
                    <span className="text-slate-100 font-medium truncate">
                      {seg.title}
                    </span>
                  </div>
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveRundownItem(idx, -1)}
                      className="p-1 rounded text-slate-400 hover:text-white disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === rundownScripts.length - 1}
                      onClick={() => moveRundownItem(idx, 1)}
                      className="p-1 rounded text-slate-400 hover:text-white disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateRundown(
                          rundownScriptIds.filter((_, i) => i !== idx)
                        )
                      }
                      className="p-1 rounded text-slate-500 hover:text-red-400"
                      title="Remove from rundown"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Add available scripts to rundown */}
          <div className="pt-2 border-t border-slate-800 space-y-1.5">
            <span className="text-[11px] font-medium text-slate-400 block">
              Add segment to rundown
            </span>
            {scripts.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => onUpdateRundown([...rundownScriptIds, s.id])}
                className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors"
              >
                <span className="truncate">{s.title}</span>
                <Plus className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              </button>
            ))}
          </div>

          {rundownScripts.length > 0 && (
            <div className="pt-2 border-t border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-400">
                <span>{rundownStats.words} total words</span>
                <span className="text-white">
                  {formatTimeMMSS(rundownStats.seconds)}
                </span>
              </div>
              <button
                type="button"
                onClick={onLaunchRundown}
                className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold bg-[#FACC15] hover:bg-yellow-300 text-slate-950 transition-colors"
              >
                <Play className="w-3.5 h-3.5 fill-current" />
                Launch Show Rundown
              </button>
            </div>
          )}
        </div>
      )}

      {/* Import & Full Workspace JSON Backup Footer */}
      <div className="p-3 border-t border-slate-800/80 space-y-2">
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,.md,.markdown,.docx,.srt,.vtt,text/plain,text/markdown"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) {
              void processImportedFiles(e.target.files);
              e.target.value = '';
            }
          }}
        />
        <input
          ref={backupInputRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              void handleRestoreBackupFile(file);
              e.target.value = '';
            }
          }}
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-slate-200 bg-[#0F172A] hover:bg-slate-800 border border-slate-800 transition-colors"
        >
          <Upload className="w-3.5 h-3.5 text-sky-400" />
          Import .txt / .md / .docx / .srt
        </button>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => {
              exportWorkspaceBackupJson(studio);
              showTransientNotice('Exported studio JSON backup.');
            }}
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 transition-colors whitespace-nowrap"
          >
            <HardDriveDownload className="w-3 h-3 text-slate-400" />
            Backup JSON
          </button>
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-300 bg-slate-900/90 hover:bg-slate-800 border border-slate-800 transition-colors whitespace-nowrap"
          >
            <Upload className="w-3 h-3 text-slate-400" />
            Restore JSON
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="h-screen flex flex-col bg-[#020617] text-slate-100 overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsDragOver(false);
      }}
      onDrop={handleDrop}
    >
      {/* Storage Quota Warning Banner (only shown if localStorage write fails) */}
      {storageWarning && (
        <div className="shrink-0 px-4 py-2 bg-amber-950/90 border-b border-amber-500/40 flex items-center justify-between gap-3 text-xs text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <span className="truncate">{storageWarning}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => exportWorkspaceBackupJson(studio)}
              className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 font-semibold whitespace-nowrap"
            >
              Download Backup
            </button>
            <button
              type="button"
              onClick={onDismissStorageWarning}
              className="p-1 rounded text-amber-300 hover:text-white"
              aria-label="Dismiss warning"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Top Studio Bar */}
      <header
        className={`h-14 shrink-0 px-4 lg:px-6 border-b border-slate-800/90 bg-[#0B1222] flex items-center justify-between gap-4 ${
          isDesktop ? 'electron-drag-region' : ''
        }`}
      >
        <div className="flex items-center gap-3 shrink-0 electron-no-drag">
          <button
            type="button"
            onClick={() => setMobileSidebarOpen(true)}
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800"
            aria-label="Open script library"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            CueGlass Studio
          </span>
        </div>

        <div className="hidden xl:flex items-center gap-3 text-xs text-slate-400 font-mono-tabular whitespace-nowrap">
          {sidebarTab === 'interview' ? (
            <>
              <span className="text-emerald-400 font-sans font-medium">
                {stealthState.captureProtection
                  ? 'Stealth Armed'
                  : 'Stealth Off'}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="font-sans">
                {settings.autoDisableCameraInZoom
                  ? 'Zoom Camera Guard On'
                  : 'Camera Guard Off'}
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>{interviewCards.length} Q&amp;A cards</span>
              {stealthState.detectedMeetingApp && (
                <>
                  <span aria-hidden="true" className="text-slate-600">
                    ·
                  </span>
                  <span className="text-sky-300 font-sans">
                    {stealthState.detectedMeetingApp} active
                  </span>
                </>
              )}
            </>
          ) : (
            <>
              <span>
                <strong className="text-slate-100 font-semibold">
                  {parsed.spokenWordCount}
                </strong>{' '}
                spoken words
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>
                <strong className="text-slate-100 font-semibold">
                  {formatTimeMMSS(estimatedSeconds)}
                </strong>{' '}
                at {settings.wpm} WPM
              </span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>{parsed.chapters.length} chapters</span>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span>{parsed.directiveCount} cues</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 electron-no-drag">
          {!isDesktop && <PWAInstallButton />}
          <a
            href={monitorHref}
            target="_blank"
            rel="noopener"
            onClick={onOpenMonitorClick}
            title="Open synced OLED Stage Monitor showing the active script, Q&A card, or rundown"
            className={`hidden lg:flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              editorPeerConnected
                ? 'text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20'
                : 'text-slate-300 hover:text-white hover:bg-slate-800'
            }`}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            {editorPeerConnected ? 'Monitor Linked' : 'Monitor'}
          </a>
          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Settings className="w-4 h-4" />
            <span className="hidden sm:inline">Settings</span>
          </button>
          <button
            type="button"
            onClick={onLaunchInterviewOverlay}
            title="Launch compact stealth webcam overlay for live Zoom interviews"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-sky-300 border border-sky-500/30 transition-colors whitespace-nowrap shrink-0"
          >
            <Video className="w-3.5 h-3.5" />
            <span>Interview Overlay</span>
          </button>
          <button
            type="button"
            onClick={onLaunchStealthStage}
            title="Launch active presentation script inside compact transparent stealth overlay (hidden from Zoom screen-share)"
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35 transition-colors whitespace-nowrap shrink-0"
          >
            <Shield className="w-3.5 h-3.5" />
            <span>Stealth Stage</span>
          </button>
          <button
            type="button"
            onClick={() => setStagePickerOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5 fill-current" />
            Launch Stage
          </button>

          {/* Native Frameless Desktop Window Controls (only rendered inside Electron .exe) */}
          {isDesktop && (
            <div className="flex items-center gap-0.5 pl-2 ml-1 border-l border-slate-800">
              <button
                type="button"
                onClick={() => void window.cueglassDesktop?.minimizeWindow?.()}
                aria-label="Minimize window"
                className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  void window.cueglassDesktop?.toggleMaximizeWindow?.()
                }
                aria-label="Maximize window"
                className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void window.cueglassDesktop?.closeWindow?.()}
                aria-label="Close application"
                className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-red-600/80"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Quiet Live Interview Preflight Readiness Strip */}
      {(sidebarTab === 'interview' || stealthState.detectedMeetingApp) && (
        <div className="shrink-0 px-4 lg:px-6 py-2 border-b border-slate-800/80 bg-[#070D19] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5 text-slate-400">
            <Shield className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span className="text-slate-200 font-medium">
              Interview Preflight
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Zoom Screen-Share Stealth:{' '}
              <strong
                className={
                  settings.stealthCaptureProtection
                    ? 'text-emerald-400 font-medium'
                    : 'text-amber-300 font-medium'
                }
              >
                {settings.stealthCaptureProtection ? 'Protected' : 'Off'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Camera Auto-Guard:{' '}
              <strong className="text-slate-200 font-medium">
                {settings.autoDisableCameraInZoom ? 'Ready' : 'Manual'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Voice:{' '}
              <strong className="text-slate-200 font-medium">
                {settings.voiceEngineProvider === 'manual-only'
                  ? 'Silent Hotkeys'
                  : settings.voiceEngineProvider === 'offline-vosk'
                  ? 'Offline Vosk'
                  : 'Auto + Hotkey Fallback'}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-sky-400 hover:text-sky-300 font-medium whitespace-nowrap"
          >
            Configure Stealth &amp; .exe
          </button>
        </div>
      )}

      {/* Main Workspace Split */}
      <div className="flex-1 flex min-h-0 relative">
        <aside className="hidden lg:block w-72 shrink-0 h-full">
          {sidebarContent}
        </aside>

        {mobileSidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-black/70"
              onClick={() => setMobileSidebarOpen(false)}
            />
            <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
              {sidebarContent}
            </aside>
          </div>
        )}

        <main className="flex-1 flex flex-col min-w-0 bg-[#020617]">
          {sidebarTab === 'interview' ? (
            <InterviewDeckEditor
              card={activeCard}
              onUpdateCard={onUpdateCard}
              onLaunchOverlay={onLaunchInterviewOverlay}
            />
          ) : (
            <>
          {/* Active Script Meta Bar */}
          <div className="px-4 lg:px-6 py-3 border-b border-slate-800/80 flex flex-wrap items-center justify-between gap-3 bg-[#080F1E]">
            <div className="flex items-center gap-3 flex-1 min-w-[200px]">
              <FileText className="w-4 h-4 text-sky-400 shrink-0" />
              <input
                type="text"
                value={activeScript.title}
                onChange={(e) =>
                  onUpdateScript(activeScript.id, { title: e.target.value })
                }
                placeholder="Untitled Script"
                aria-label="Script title"
                className="flex-1 min-w-0 bg-transparent text-base font-display font-semibold text-white placeholder:text-slate-500 focus:outline-none border-b border-transparent focus:border-sky-500/60 py-0.5"
              />
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <select
                value={activeScript.folder}
                onChange={(e) =>
                  onUpdateScript(activeScript.id, { folder: e.target.value })
                }
                aria-label="Script folder"
                className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500/60"
              >
                {folders.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowSnapshotsDrawer((v) => !v)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  showSnapshotsDrawer
                    ? 'bg-slate-800 text-white border-slate-700'
                    : 'bg-[#0F172A] text-slate-300 border-slate-800 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5" />
                Snapshots ({snapshots.length})
              </button>

              <button
                type="button"
                onClick={() => setShowSplitPreview((v) => !v)}
                className={`hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  showSplitPreview
                    ? 'bg-slate-800 text-white border-slate-700'
                    : 'bg-[#0F172A] text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Cue Preview
              </button>

              <button
                type="button"
                onClick={() => handleExport('txt')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 bg-[#0F172A] hover:bg-slate-800 border border-slate-800 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                .txt
              </button>
              <button
                type="button"
                onClick={() => handleExport('md')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-300 bg-[#0F172A] hover:bg-slate-800 border border-slate-800 transition-colors whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                .md
              </button>
            </div>
          </div>

          {/* Revision Snapshots Strip */}
          {showSnapshotsDrawer && (
            <div className="px-4 lg:px-6 py-3 border-b border-slate-800 bg-slate-950/90 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    onSaveSnapshot(activeScript.id, 'Manual Snapshot');
                    showTransientNotice('Saved revision snapshot.');
                  }}
                  className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
                >
                  Save Snapshot
                </button>
                {snapshots.length === 0 ? (
                  <span className="text-xs text-slate-400">
                    No snapshots saved yet for this script.
                  </span>
                ) : (
                  snapshots.map((snap) => (
                    <button
                      key={snap.id}
                      type="button"
                      onClick={() => {
                        onRestoreSnapshot(activeScript.id, snap.id);
                        showTransientNotice(`Restored "${snap.label}"`);
                      }}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-slate-900 hover:bg-slate-800 border border-slate-800 text-xs text-slate-200 transition-colors"
                    >
                      <span>{snap.label}</span>
                      <span className="font-mono-tabular text-[11px] text-slate-500">
                        {new Date(snap.timestamp).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </button>
                  ))
                )}
              </div>
              <button
                type="button"
                onClick={() => setShowSnapshotsDrawer(false)}
                className="p-1 rounded text-slate-400 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Cue Insertion & Smart Cleanup Toolbar */}
          <div className="px-4 lg:px-6 py-2.5 border-b border-slate-800/80 bg-[#0B1222]/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {CUE_SNIPPETS.map((cue) => (
                <button
                  key={cue.label}
                  type="button"
                  onClick={() => insertAtCursor(cue.snippet, 'cue')}
                  className="px-2.5 py-1.5 rounded-md text-xs font-mono-tabular font-medium bg-[#0F172A] hover:bg-slate-800 text-rose-300 border border-slate-800 transition-colors whitespace-nowrap"
                >
                  {cue.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => insertAtCursor('', 'chapter')}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0F172A] hover:bg-slate-800 text-sky-300 border border-slate-800 transition-colors whitespace-nowrap"
              >
                <Hash className="w-3.5 h-3.5" />
                Chapter
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('', 'highlight')}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0F172A] hover:bg-slate-800 text-yellow-300 border border-slate-800 transition-colors whitespace-nowrap"
              >
                <Highlighter className="w-3.5 h-3.5" />
                Highlight
              </button>
              <button
                type="button"
                onClick={() => insertAtCursor('HOST:', 'speaker')}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium bg-[#0F172A] hover:bg-slate-800 text-emerald-300 border border-slate-800 transition-colors whitespace-nowrap"
              >
                <UserRound className="w-3.5 h-3.5" />
                Speaker
              </button>
            </div>

            <div className="flex items-center gap-2">
              {statusNotice && (
                <span className="text-xs text-sky-300 whitespace-nowrap">
                  {statusNotice}
                </span>
              )}
              {preCleanupBackup &&
                preCleanupBackup.scriptId === activeScript.id && (
                  <button
                    type="button"
                    onClick={handleUndoCleanup}
                    className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-300 hover:text-white bg-slate-800 border border-slate-700 transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Undo
                  </button>
                )}
              <button
                type="button"
                onClick={handleSmartCleanup}
                title="Expand %, &, $ into spoken words and break dense paragraphs into short breath blocks"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-yellow-400" />
                Smart Cleanup
              </button>
            </div>
          </div>

          {/* Editor Canvas + Live Parsed Preview */}
          <div className="flex-1 flex min-h-0">
            <div className="flex-1 flex flex-col min-w-0">
              <textarea
                ref={textareaRef}
                value={activeScript.content}
                onChange={(e) =>
                  onUpdateScript(activeScript.id, { content: e.target.value })
                }
                spellCheck
                placeholder="Write or paste your script here. Use # Heading for chapter markers, HOST: / GUEST: for speaker colors, [PAUSE 2s] or <smile> for non-spoken cues, and ==text== for yellow emphasis."
                className="flex-1 w-full resize-none bg-[#040914] p-5 lg:p-7 text-[15px] leading-7 text-slate-100 placeholder:text-slate-600 focus:outline-none font-sans"
              />
            </div>

            {showSplitPreview && (
              <div className="hidden xl:flex w-[420px] shrink-0 flex-col border-l border-slate-800/90 bg-black">
                <div className="px-4 py-2.5 border-b border-slate-900 flex items-center justify-between text-xs text-slate-400">
                  <span className="font-medium text-slate-300">
                    OLED Cue Preview
                  </span>
                  <div className="flex items-center gap-2 font-mono-tabular text-[11px] text-slate-500">
                    {parsed.speakers.length > 0 && (
                      <span>{parsed.speakers.length} speakers</span>
                    )}
                    <span>#000000 canvas</span>
                  </div>
                </div>
                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                  {parsed.blocks.length === 0 ||
                  activeScript.content.trim() === '' ? (
                    <p className="text-sm text-slate-600">
                      Formatted cues, speaker colors, yellow emphasis, and
                      chapter markers will appear here as you type.
                    </p>
                  ) : (
                    parsed.blocks.map((block) => {
                      if (block.type === 'empty') {
                        return <div key={block.id} className="h-2" />;
                      }
                      if (block.type === 'chapter') {
                        return (
                          <div
                            key={block.id}
                            className="pt-2 pb-1 border-b border-slate-800/80 flex items-center gap-2 text-sky-400 text-xs font-mono-tabular font-semibold tracking-wide"
                          >
                            <span>#</span>
                            <span>{block.chapterTitle}</span>
                          </div>
                        );
                      }
                      return (
                        <p
                          key={block.id}
                          className="text-base leading-relaxed text-white"
                        >
                          {block.speaker && (
                            <span
                              className="font-mono-tabular text-xs font-bold mr-2 tracking-wide"
                              style={{ color: block.speaker.color }}
                            >
                              {block.speaker.name}:
                            </span>
                          )}
                          {block.tokens.map((tok, idx) => (
                            <span key={tok.id}>
                              {idx > 0 ? ' ' : ''}
                              {tok.isDirective ? (
                                <span className="text-rose-400 font-mono-tabular text-xs font-medium">
                                  {tok.rawWord}
                                </span>
                              ) : tok.isHighlighted ? (
                                <span className="text-[#FACC15] font-semibold">
                                  {tok.rawWord}
                                </span>
                              ) : (
                                <span>{tok.rawWord}</span>
                              )}
                            </span>
                          ))}
                        </p>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Pre-Stage Quick Calibration Controls */}
          <div className="shrink-0 px-4 lg:px-6 py-3 border-t border-slate-800/90 bg-[#0B1222] flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-5">
              <label className="flex items-center gap-2.5 text-xs text-slate-300">
                <span className="text-slate-400 whitespace-nowrap">Pace</span>
                <input
                  type="range"
                  min={40}
                  max={300}
                  step={5}
                  value={settings.wpm}
                  onChange={(e) =>
                    onUpdateSettings({ wpm: Number(e.target.value) })
                  }
                  className="studio-slider w-24"
                />
                <span className="font-mono-tabular text-white w-16">
                  {settings.wpm} WPM
                </span>
              </label>

              <label className="flex items-center gap-2.5 text-xs text-slate-300">
                <span className="text-slate-400 whitespace-nowrap">Type</span>
                <input
                  type="range"
                  min={24}
                  max={140}
                  step={2}
                  value={settings.fontSize}
                  onChange={(e) =>
                    onUpdateSettings({ fontSize: Number(e.target.value) })
                  }
                  className="studio-slider w-24"
                />
                <span className="font-mono-tabular text-white w-11">
                  {settings.fontSize}px
                </span>
              </label>

              <div className="flex items-center gap-1.5 text-xs">
                <span className="text-slate-400 mr-1">Countdown</span>
                {([0, 3, 5, 10] as CountdownSeconds[]).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => onUpdateSettings({ countdownSeconds: sec })}
                    className={`px-2 py-1 rounded text-xs font-mono-tabular transition-colors ${
                      settings.countdownSeconds === sec
                        ? 'bg-sky-500 text-slate-950 font-semibold'
                        : 'bg-[#0F172A] text-slate-400 hover:text-white border border-slate-800'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ mirrorH: !settings.mirrorH })
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  settings.mirrorH
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                    : 'bg-[#0F172A] text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                Mirror H
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings({ mirrorV: !settings.mirrorV })
                }
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  settings.mirrorV
                    ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                    : 'bg-[#0F172A] text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                Mirror V
              </button>
            </div>
          </div>
            </>
          )}
        </main>
      </div>

      {/* 2-Option Launch Stage Mode Picker (Normal Use vs Interview / Zoom Stealth Use) */}
      {stagePickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setStagePickerOpen(false)}
        >
          <div
            className="max-w-lg w-full rounded-2xl border border-slate-700 bg-[#0F172A] p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-bold text-white">
                  Choose Stage Mode
                </h3>
                <p className="text-xs text-slate-400 mt-0.5 truncate max-w-sm">
                  Script: <span className="text-sky-300 font-medium">{activeScript.title}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setStagePickerOpen(false)}
                className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setStagePickerOpen(false);
                  onLaunchStage();
                }}
                className="text-left rounded-xl border border-slate-700 bg-slate-900/80 hover:border-sky-400 hover:bg-slate-800/80 p-4 transition-all space-y-2"
              >
                <div className="flex items-center gap-2 text-sky-300 font-semibold text-sm">
                  <Play className="w-4 h-4 fill-current" />
                  Normal Use (Studio)
                </div>
                <p className="text-xs text-slate-400 leading-relaxed">
                  Full-screen opaque black teleprompter for solo practice, camera recording, or beam-splitter monitor.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStagePickerOpen(false);
                  onLaunchStealthStage();
                }}
                className="text-left rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:border-emerald-400 hover:bg-emerald-500/20 p-4 transition-all space-y-2"
              >
                <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                  <Shield className="w-4 h-4" />
                  Interview / Zoom Use
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  Transparent, see-through overlay with live opacity slider, always-on-top under webcam &amp; hidden from Zoom screen-share.
                </p>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Drag & Drop Full-Viewport Import Overlay */}
      {isDragOver && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-sky-400 bg-[#0F172A] p-8 text-center">
            <Upload className="w-8 h-8 text-sky-400 mx-auto mb-3" />
            <p className="font-display text-lg font-semibold text-white">
              Drop script files to import
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Supports .txt, .md, Word (.docx), and Subtitles (.srt / .vtt)
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
