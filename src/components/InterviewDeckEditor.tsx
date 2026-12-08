import { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ListChecks,
  Plus,
  Sparkles,
  Trash2,
  Video,
} from 'lucide-react';
import type {
  CueBullet,
  InterviewCueCard,
  StarTag,
} from '../types/teleprompter';

export interface InterviewDeckEditorProps {
  card: InterviewCueCard;
  onUpdateCard: (
    id: string,
    patch: Partial<
      Pick<
        InterviewCueCard,
        'question' | 'category' | 'keywords' | 'bullets' | 'fullScript'
      >
    >
  ) => void;
  onLaunchOverlay: () => void;
}

const STAR_TAGS: StarTag[] = [
  'Key Point',
  'Situation',
  'Task',
  'Action',
  'Result',
];

const CATEGORIES = [
  'Intro',
  'Behavioral',
  'Technical',
  'Leadership',
  'Closing',
  'General',
];

function tagTextColor(tag: StarTag): string {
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

export function InterviewDeckEditor({
  card,
  onUpdateCard,
  onLaunchOverlay,
}: InterviewDeckEditorProps) {
  const [keywordsDraft, setKeywordsDraft] = useState<string>(
    card.keywords.join(', ')
  );
  const [trackedCardId, setTrackedCardId] = useState<string>(card.id);

  // Keep local comma-separated keyword string synced when switching cards
  if (trackedCardId !== card.id) {
    setTrackedCardId(card.id);
    setKeywordsDraft(card.keywords.join(', '));
  }

  const updateBullet = (bulletId: string, patch: Partial<CueBullet>) => {
    const next = card.bullets.map((b) =>
      b.id === bulletId ? { ...b, ...patch } : b
    );
    onUpdateCard(card.id, { bullets: next });
  };

  const addBullet = (tag: StarTag = 'Key Point') => {
    const newBullet: CueBullet = {
      id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      tag,
      text: '',
    };
    onUpdateCard(card.id, { bullets: [...card.bullets, newBullet] });
  };

  const addStarScaffold = () => {
    const now = Date.now();
    const starRows: CueBullet[] = [
      { id: `b_${now}_s`, tag: 'Situation', text: 'Context and stakes:' },
      { id: `b_${now}_t`, tag: 'Task', text: 'Your specific goal or constraint:' },
      { id: `b_${now}_a`, tag: 'Action', text: 'Key technical or leadership steps you drove:' },
      { id: `b_${now}_r`, tag: 'Result', text: 'Measurable outcome (%, latency, revenue, team impact):' },
    ];
    onUpdateCard(card.id, { bullets: [...card.bullets, ...starRows] });
  };

  const moveBullet = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= card.bullets.length) return;
    const copy = [...card.bullets];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    onUpdateCard(card.id, { bullets: copy });
  };

  const removeBullet = (bulletId: string) => {
    onUpdateCard(card.id, {
      bullets: card.bullets.filter((b) => b.id !== bulletId),
    });
  };

  const syncScriptFromBullets = () => {
    const lines = card.bullets
      .map((b) => b.text.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    onUpdateCard(card.id, { fullScript: lines.join('\n\n') });
  };

  return (
    <div className="flex-1 flex min-h-0 bg-[#020617]">
      {/* Left: Q&A Card Editor */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {/* Card Header Bar */}
        <div className="px-5 lg:px-7 py-4 border-b border-slate-800/80 bg-[#080F1E] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-1 min-w-[220px]">
            <ListChecks className="w-4 h-4 text-sky-400 shrink-0" />
            <input
              type="text"
              value={card.question}
              onChange={(e) =>
                onUpdateCard(card.id, { question: e.target.value })
              }
              placeholder="Interview question or topic prompt..."
              aria-label="Interview question"
              className="flex-1 min-w-0 bg-transparent text-base font-display font-semibold text-white placeholder:text-slate-500 focus:outline-none border-b border-transparent focus:border-sky-500/60 py-0.5"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              value={card.category}
              onChange={(e) =>
                onUpdateCard(card.id, { category: e.target.value })
              }
              aria-label="Card category"
              className="px-2.5 py-1.5 rounded-lg bg-[#0F172A] border border-slate-800 text-xs text-slate-200 focus:outline-none focus:border-sky-500/60"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={onLaunchOverlay}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-slate-950 transition-colors whitespace-nowrap"
            >
              <Video className="w-3.5 h-3.5" />
              Test in Webcam Overlay
            </button>
          </div>
        </div>

        {/* Trigger Keywords */}
        <div className="px-5 lg:px-7 py-3.5 border-b border-slate-800/80 bg-[#060C18] flex flex-col sm:flex-row sm:items-center gap-2.5">
          <label
            htmlFor="qa-keywords-input"
            className="text-xs font-medium text-slate-400 whitespace-nowrap shrink-0"
          >
            Jump Keywords
          </label>
          <input
            id="qa-keywords-input"
            type="text"
            value={keywordsDraft}
            onChange={(e) => {
              const raw = e.target.value;
              setKeywordsDraft(raw);
              const parsed = raw
                .split(',')
                .map((k) => k.trim().toLowerCase())
                .filter(Boolean);
              onUpdateCard(card.id, { keywords: parsed });
            }}
            placeholder="salary, conflict, leadership, design (press Ctrl+Shift+K live to jump)"
            className="flex-1 px-3 py-1.5 rounded-lg bg-[#0F172A] border border-slate-800 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-500/60"
          />
        </div>

        {/* Structured Bullet Talking Points */}
        <div className="p-5 lg:p-7 space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Natural Talking Bullets
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Short, scannable anchors for natural delivery without reading
                  word-for-word.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={addStarScaffold}
                  className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-[#0F172A] hover:bg-slate-800 border border-slate-800 transition-colors whitespace-nowrap"
                >
                  Add STAR Block
                </button>
                <button
                  type="button"
                  onClick={() => addBullet('Key Point')}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5 text-sky-400" />
                  Add Bullet
                </button>
              </div>
            </div>

            {card.bullets.length === 0 ? (
              <div className="p-6 rounded-xl border border-slate-800 bg-[#0B1222] text-center">
                <p className="text-xs text-slate-400 mb-3">
                  No talking bullets on this card yet.
                </p>
                <button
                  type="button"
                  onClick={() => addBullet('Key Point')}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors"
                >
                  Add First Talking Point
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-xl bg-[#070E1B] overflow-hidden">
                {card.bullets.map((bullet, idx) => (
                  <div
                    key={bullet.id}
                    className="p-3 flex flex-col sm:flex-row sm:items-start gap-2.5"
                  >
                    <select
                      value={bullet.tag}
                      onChange={(e) =>
                        updateBullet(bullet.id, {
                          tag: e.target.value as StarTag,
                        })
                      }
                      aria-label="Bullet tag"
                      className={`px-2 py-1.5 rounded-md bg-[#0F172A] border border-slate-800 text-[11px] font-mono-tabular font-semibold focus:outline-none focus:border-sky-500 shrink-0 ${tagTextColor(
                        bullet.tag
                      )}`}
                    >
                      {STAR_TAGS.map((t) => (
                        <option key={t} value={t} className="text-slate-100">
                          {t}
                        </option>
                      ))}
                    </select>

                    <textarea
                      rows={2}
                      value={bullet.text}
                      onChange={(e) =>
                        updateBullet(bullet.id, { text: e.target.value })
                      }
                      placeholder="Concise key phrase, number, or outcome..."
                      className="flex-1 min-w-0 resize-none bg-transparent text-sm leading-relaxed text-slate-100 placeholder:text-slate-600 focus:outline-none py-0.5"
                    />

                    <div className="flex items-center gap-0.5 shrink-0 self-end sm:self-start">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveBullet(idx, -1)}
                        title="Move up"
                        className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === card.bullets.length - 1}
                        onClick={() => moveBullet(idx, 1)}
                        title="Move down"
                        className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeBullet(bullet.id)}
                        title="Remove bullet"
                        className="p-1.5 rounded text-slate-500 hover:text-red-400 hover:bg-slate-800"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Full Teleprompter Roll Script for this Q&A Card */}
          <div className="pt-5 border-t border-slate-800/80 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-semibold text-white">
                  Full Roll Script (Optional)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  Used when you toggle from Bullet Mode to Teleprompter Roll
                  inside the Interview Overlay.
                </p>
              </div>
              <button
                type="button"
                onClick={syncScriptFromBullets}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-200 bg-[#0F172A] hover:bg-slate-800 border border-slate-800 transition-colors whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#FACC15]" />
                Copy from Bullets
              </button>
            </div>
            <textarea
              rows={6}
              value={card.fullScript}
              onChange={(e) =>
                onUpdateCard(card.id, { fullScript: e.target.value })
              }
              placeholder="Write a full word-for-word spoken answer here (supports [PAUSE 1s] and ==highlights==)..."
              className="w-full rounded-xl bg-[#040914] border border-slate-800 p-4 text-sm leading-relaxed text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-sky-500/60"
            />
          </div>
        </div>
      </div>

      {/* Right: Compact Webcam-Anchor Preview */}
      <div className="hidden xl:flex w-[390px] shrink-0 flex-col border-l border-slate-800/90 bg-[#040710]">
        <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between text-xs">
          <span className="font-medium text-slate-200">
            Webcam Overlay Preview
          </span>
          <span className="font-mono-tabular text-[11px] text-slate-500">
            Compact · Top-Center
          </span>
        </div>

        <div className="p-5 flex-1 flex flex-col gap-4">
          <div className="rounded-xl bg-black/90 border border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800/80">
              <span className="text-xs font-display font-semibold text-white truncate">
                {card.question || 'Untitled Q&A Card'}
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-500 shrink-0">
                {card.category}
              </span>
            </div>

            <ul className="space-y-2.5">
              {card.bullets.length === 0 ? (
                <li className="text-xs text-slate-500">
                  Add bullets on the left to preview your scannable talking
                  points.
                </li>
              ) : (
                card.bullets.map((b) => (
                  <li key={b.id} className="text-[13px] leading-snug text-slate-100">
                    <span
                      className={`font-mono-tabular text-[10px] font-semibold uppercase tracking-wider mr-2 ${tagTextColor(
                        b.tag
                      )}`}
                    >
                      {b.tag}
                    </span>
                    <span>{b.text || '...'}</span>
                  </li>
                ))
              )}
            </ul>
          </div>

          <div className="text-xs text-slate-400 leading-relaxed space-y-2 pt-2 border-t border-slate-800/70">
            <p className="text-slate-300 font-medium">
              Live Interview Hotkeys (.exe)
            </p>
            <div className="space-y-1 font-mono-tabular text-[11px]">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Panic-Hide / Show</span>
                <span className="text-slate-200">Ctrl+Shift+H</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Ghost Click-Through</span>
                <span className="text-slate-200">Ctrl+Shift+G</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Instant Keyword Jump</span>
                <span className="text-slate-200">Ctrl+Shift+K</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Prev / Next Q&A Card</span>
                <span className="text-slate-200">Ctrl+Shift+←/→</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Play / Pause Roll</span>
                <span className="text-slate-200">Ctrl+Shift+Space</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
