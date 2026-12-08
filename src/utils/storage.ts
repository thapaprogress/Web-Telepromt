import type {
  CueBullet,
  InterviewCueCard,
  KeyBindings,
  PrompterSettings,
  ScriptItem,
  ScriptSnapshot,
  StarTag,
  StorageSchema,
} from '../types/teleprompter';

const STORAGE_KEY = 'cueglass_teleprompter_studio_v1';
const SCHEMA_VERSION = 3;

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  togglePlay: 'Space',
  speedUp: 'ArrowUp',
  speedDown: 'ArrowDown',
  nudgeBack: 'ArrowLeft',
  nudgeForward: 'ArrowRight',
  resetTop: 'KeyR',
  toggleMirrorH: 'KeyM',
  toggleVoiceSync: 'KeyV',
  toggleFullscreen: 'KeyF',
};

export const DEFAULT_SETTINGS: PrompterSettings = {
  wpm: 145,
  fontSize: 64,
  lineHeight: 1.5,
  horizontalMargin: 16,
  fontFamily: 'sans',
  textColor: '#FFFFFF',
  eyelineStyle: 'band',
  eyelinePosition: 32,
  edgeFade: true,
  mirrorH: false,
  mirrorV: false,
  countdownSeconds: 3,
  countdownBeep: true,
  voiceLanguage: 'en-US',
  voiceEngineProvider: 'auto',
  showCameraMonitor: false,
  honorPauseCues: true,
  voiceHybridCruise: true,
  autoRecordOnRoll: false,
  cameraDockPosition: 'top-center',
  cameraOpacity: 95,
  overlayOpacity: 88,
  overlayViewMode: 'bullets',
  overlayWebcamPreset: 'top-center',
  stealthCaptureProtection: true,
  stealthHideTaskbar: true,
  autoDisableCameraInZoom: true,
};

export const SAMPLE_INTERVIEW_CARDS: InterviewCueCard[] = [
  {
    id: 'card_intro_pitch',
    question: 'Tell me about yourself',
    category: 'Intro',
    keywords: ['intro', 'background', 'about', 'pitch', 'summary', 'experience'],
    updatedAt: 1735689600000,
    bullets: [
      {
        id: 'b_intro_1',
        tag: 'Key Point',
        text: 'Present: Senior product-focused engineer building low-latency web & desktop systems for 6+ years.',
      },
      {
        id: 'b_intro_2',
        tag: 'Action',
        text: 'Highlight: Led platform reliability overhaul cutting p95 latency by 48% and onboarding 40K daily users.',
      },
      {
        id: 'b_intro_3',
        tag: 'Result',
        text: 'Why here: Excited by this role’s scale, customer ownership, and direct impact on core product velocity.',
      },
    ],
    fullScript: `I’m a senior engineer focused on building fast, reliable web and desktop software over the past six years.

Most recently, I led the core frontend and systems architecture for our real-time workspace platform, where we cut p95 latency by 48 percent and scaled smoothly past forty thousand daily active users.

[PAUSE 1s]

What draws me to your team is the chance to combine hands-on architecture with close customer iteration on a product where responsiveness truly matters.`,
  },
  {
    id: 'card_conflict_star',
    question: 'Disagreement or conflict with a teammate',
    category: 'Behavioral',
    keywords: ['conflict', 'disagree', 'leadership', 'pushback', 'stakeholder', 'star'],
    updatedAt: 1735689650000,
    bullets: [
      {
        id: 'b_conf_1',
        tag: 'Situation',
        text: 'Launch week: Product wanted a full rewrite before Q4; backend lead warned of migration risk.',
      },
      {
        id: 'b_conf_2',
        tag: 'Task',
        text: 'Align both teams within 48 hours without slipping our enterprise client deadline.',
      },
      {
        id: 'b_conf_3',
        tag: 'Action',
        text: 'Ran a 30-min data review comparing failure modes; proposed a feature-flagged strangler rollout.',
      },
      {
        id: 'b_conf_4',
        tag: 'Result',
        text: 'Shipped on schedule with zero downtime; backend lead adopted the phased checklist for future releases.',
      },
    ],
    fullScript: `During a major Q4 enterprise launch, product leadership pushed for a full dashboard rewrite while our backend lead raised serious data-migration risks.

Instead of debating opinions in Slack, I scheduled a focused thirty-minute working session with both sides and laid out the concrete rollout risks against our launch date.

I proposed a feature-flagged phased migration that delivered the high-impact user flows immediately while keeping legacy writes safe behind a fallback switch.

We hit the launch window with zero customer incidents, and that phased checklist became our standard team playbook.`,
  },
  {
    id: 'card_system_design',
    question: 'System design framework',
    category: 'Technical',
    keywords: ['architecture', 'design', 'scale', 'latency', 'database', 'cache', 'api'],
    updatedAt: 1735689700000,
    bullets: [
      {
        id: 'b_sys_1',
        tag: 'Situation',
        text: 'Clarify scope first: Functional goals, DAU / QPS estimates, read-vs-write ratio, and SLA targets.',
      },
      {
        id: 'b_sys_2',
        tag: 'Task',
        text: 'Define API contracts and core data model before picking storage engines.',
      },
      {
        id: 'b_sys_3',
        tag: 'Action',
        text: 'Draw happy path end-to-end, then bottleneck-hunt: caching, sharding, queues, rate limiting.',
      },
      {
        id: 'b_sys_4',
        tag: 'Result',
        text: 'Close with observability: p99 latency alerts, graceful degradation, and cost trade-offs.',
      },
    ],
    fullScript: `Before jumping into boxes and arrows, let’s clarify the core functional requirements and target scale—specifically expected read-to-write ratio, peak throughput, and acceptable latency.

Next, I’ll sketch the core API endpoints and data schema, walk through the happy path from client to storage, and then address bottlenecks with targeted caching, async queues, and backpressure.

Finally, we can cover failure recovery, metrics, and operational trade-offs.`,
  },
  {
    id: 'card_salary_questions',
    question: 'Compensation & questions for interviewer',
    category: 'Closing',
    keywords: ['salary', 'comp', 'compensation', 'questions', 'ask', 'closing', 'culture'],
    updatedAt: 1735689750000,
    bullets: [
      {
        id: 'b_close_1',
        tag: 'Key Point',
        text: 'Comp anchor: Focus on total compensation & market band for this level; ask for the role’s budgeted range first.',
      },
      {
        id: 'b_close_2',
        tag: 'Key Point',
        text: 'Ask #1: What separates a good hire from an exceptional one in the first 90 days here?',
      },
      {
        id: 'b_close_3',
        tag: 'Key Point',
        text: 'Ask #2: What is the biggest technical or product bottleneck the team is tackling this quarter?',
      },
    ],
    fullScript: `I’m primarily looking for the right scope and team fit, and I’m targeting competitive total compensation aligned with the market band for this level—could you share the budgeted range for the role?

[PAUSE 1s]

For my questions: what separates someone who succeeds from someone who truly excels in their first ninety days on your team?`,
  },
];

export const SAMPLE_SCRIPTS: ScriptItem[] = [
  {
    id: 'sample_yt_tech_review',
    title: 'YouTube Tech Review Intro',
    folder: 'YouTube',
    createdAt: 1735689600000,
    updatedAt: 1735689600000,
    snapshots: [],
    content: `# Cold Open Hook
[CAMERA A] <smile>
HOST: Most creators spend thousands on lenses and lighting, yet completely overlook the single piece of glass sitting right in front of their camera.

[PAUSE 2s]

For the past ==30 days==, I shot every single A-roll take through a 70/30 optical beam-splitter rig to see if a real broadcast teleprompter actually makes you sound ==more natural== — or turns you into a news anchor robot.

# The Core Problem
[B-ROLL: Studio desk overhead shot]
Here is the honest truth about memorizing scripts. When you try to hold 4 paragraphs in your head, your pacing speeds up, your eyes drift off-axis, and you burn ==40 percent== of your edit cutting out filler words.

[CAMERA B] [SMILE / BREATHE]
By narrowing the reading column and placing your eyeline directly beneath the lens barrel, horizontal eye darting disappears completely.

# Real-World Performance Test
[B-ROLL: Voice tracking close-up]
GUEST: Even better, when you switch on ==voice-activated scrolling==, you can pause for emphasis, improvise a side joke, or take a breath — and the script waits patiently for you to resume.

[PAUSE 2s]

HOST: Let's break down the 3 studio settings that make this setup virtually invisible on 4K footage, starting with camera distance and focal length.

# Call to Action
[CAMERA A] <warm smile>
Drop your current focal length in the comments below, and let's dive right into the studio breakdown.`,
  },
  {
    id: 'sample_keynote_launch',
    title: 'Keynote Product Launch',
    folder: 'Keynotes',
    createdAt: 1735689700000,
    updatedAt: 1735689700000,
    snapshots: [],
    content: `# Opening Welcome
[CAMERA A] [SMILE / BREATHE]
HOST: Good morning everyone, and thank you for joining us live from the studio today.

[PAUSE 2s]

Over the last 12 months, our engineering team asked one deceptively simple question: why do the tools built for ==live production== still feel like they were designed two decades ago?

# The Breakthrough
[B-ROLL: Product silhouette reveal]
Today, we are introducing ==Horizon Studio== — a ground-up platform engineered for zero-latency collaboration across every camera, microphone, and control room display.

It runs completely offline when your venue Wi-Fi drops, locks frames at ==120 frames per second==, and adapts in real time to the rhythm of the speaker on stage.

# Three Core Pillars
[CAMERA B]
First, optical clarity. Pure black rendering eliminates glass haloing so talent can read effortlessly under harsh stage spotlights.

[PAUSE 2s]

Second, effortless control. Whether you run a wireless foot pedal, a stage clicker, or natural voice tracking, every transition settles smoothly without a single dropped frame.

Third, instant portability. Your entire show library lives right in your workspace, ready for last-minute script revisions 5 minutes before doors open.

# Closing Invitation
[CAMERA A] <pause and look center lens>
Everything you saw on stage today is available starting ==right now==. Thank you for building the future of live storytelling with us.`,
  },
];

export function createDefaultState(): StorageSchema {
  return {
    version: SCHEMA_VERSION,
    scripts: SAMPLE_SCRIPTS,
    activeScriptId: SAMPLE_SCRIPTS[0].id,
    folders: ['YouTube', 'Keynotes', 'Interviews', 'General'],
    rundownScriptIds: [SAMPLE_SCRIPTS[0].id, SAMPLE_SCRIPTS[1].id],
    interviewCards: SAMPLE_INTERVIEW_CARDS,
    activeCardId: SAMPLE_INTERVIEW_CARDS[0].id,
    settings: { ...DEFAULT_SETTINGS },
    keyBindings: { ...DEFAULT_KEY_BINDINGS },
  };
}

function sanitizeSnapshots(raw: unknown): ScriptSnapshot[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (s): s is ScriptSnapshot =>
        Boolean(s) &&
        typeof s === 'object' &&
        typeof (s as ScriptSnapshot).id === 'string' &&
        typeof (s as ScriptSnapshot).content === 'string' &&
        typeof (s as ScriptSnapshot).timestamp === 'number'
    )
    .slice(0, 10);
}

const VALID_STAR_TAGS = new Set<StarTag>([
  'Key Point',
  'Situation',
  'Task',
  'Action',
  'Result',
]);

function sanitizeBullets(raw: unknown): CueBullet[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (b): b is CueBullet =>
        Boolean(b) &&
        typeof b === 'object' &&
        typeof (b as CueBullet).id === 'string' &&
        typeof (b as CueBullet).text === 'string'
    )
    .map((b) => ({
      id: b.id,
      tag: VALID_STAR_TAGS.has(b.tag) ? b.tag : 'Key Point',
      text: b.text,
    }));
}

function sanitizeInterviewCards(raw: unknown): InterviewCueCard[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return SAMPLE_INTERVIEW_CARDS;
  }
  const cleaned = raw
    .filter(
      (c): c is InterviewCueCard =>
        Boolean(c) &&
        typeof c === 'object' &&
        typeof (c as InterviewCueCard).id === 'string' &&
        typeof (c as InterviewCueCard).question === 'string'
    )
    .map((c) => ({
      id: c.id,
      question: c.question,
      category:
        typeof c.category === 'string' && c.category.trim()
          ? c.category.trim()
          : 'General',
      keywords: Array.isArray(c.keywords)
        ? c.keywords.filter((k): k is string => typeof k === 'string')
        : [],
      bullets: sanitizeBullets(c.bullets),
      fullScript: typeof c.fullScript === 'string' ? c.fullScript : '',
      updatedAt: typeof c.updatedAt === 'number' ? c.updatedAt : Date.now(),
    }));
  return cleaned.length > 0 ? cleaned : SAMPLE_INTERVIEW_CARDS;
}

export function validateAndNormalizeStudioState(
  parsed: Partial<StorageSchema> | null | undefined
): StorageSchema {
  if (!parsed || typeof parsed !== 'object') {
    return createDefaultState();
  }

  const scripts: ScriptItem[] =
    Array.isArray(parsed.scripts) && parsed.scripts.length > 0
      ? parsed.scripts
          .filter(
            (s): s is ScriptItem =>
              Boolean(s) &&
              typeof s.id === 'string' &&
              typeof s.title === 'string' &&
              typeof s.content === 'string'
          )
          .map((s) => ({
            ...s,
            folder:
              typeof s.folder === 'string' && s.folder.trim()
                ? s.folder.trim()
                : 'General',
            createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
            updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
            snapshots: sanitizeSnapshots(s.snapshots),
          }))
      : SAMPLE_SCRIPTS;

  const validScripts = scripts.length > 0 ? scripts : SAMPLE_SCRIPTS;
  const scriptIdSet = new Set(validScripts.map((s) => s.id));

  const validActiveId = scriptIdSet.has(parsed.activeScriptId || '')
    ? (parsed.activeScriptId as string)
    : validScripts[0].id;

  const folderSet = new Set<string>(['YouTube', 'Keynotes', 'Interviews', 'General']);
  if (Array.isArray(parsed.folders)) {
    parsed.folders.forEach((f) => {
      if (typeof f === 'string' && f.trim()) folderSet.add(f.trim());
    });
  }
  validScripts.forEach((s) => {
    if (s.folder && s.folder.trim()) folderSet.add(s.folder.trim());
  });

  const rundownScriptIds = Array.isArray(parsed.rundownScriptIds)
    ? parsed.rundownScriptIds.filter(
        (id): id is string => typeof id === 'string' && scriptIdSet.has(id)
      )
    : [];

  const interviewCards = sanitizeInterviewCards(parsed.interviewCards);
  const cardIdSet = new Set(interviewCards.map((c) => c.id));
  const activeCardId = cardIdSet.has(parsed.activeCardId || '')
    ? (parsed.activeCardId as string)
    : interviewCards[0].id;

  const mergedSettings: PrompterSettings = {
    ...DEFAULT_SETTINGS,
    ...(parsed.settings && typeof parsed.settings === 'object'
      ? parsed.settings
      : {}),
  };

  mergedSettings.wpm = Math.min(300, Math.max(40, Number(mergedSettings.wpm) || 145));
  mergedSettings.fontSize = Math.min(140, Math.max(24, Number(mergedSettings.fontSize) || 64));
  mergedSettings.lineHeight = Math.min(2.2, Math.max(1.2, Number(mergedSettings.lineHeight) || 1.5));
  mergedSettings.horizontalMargin = Math.min(45, Math.max(10, Number(mergedSettings.horizontalMargin) || 16));
  mergedSettings.eyelinePosition = Math.min(50, Math.max(15, Number(mergedSettings.eyelinePosition) || 32));
  mergedSettings.cameraOpacity = Math.min(100, Math.max(40, Number(mergedSettings.cameraOpacity) || 95));
  mergedSettings.overlayOpacity = Math.min(100, Math.max(35, Number(mergedSettings.overlayOpacity) || 88));

  const mergedKeys: KeyBindings = {
    ...DEFAULT_KEY_BINDINGS,
    ...(parsed.keyBindings && typeof parsed.keyBindings === 'object'
      ? parsed.keyBindings
      : {}),
  };

  return {
    version: SCHEMA_VERSION,
    scripts: validScripts,
    activeScriptId: validActiveId,
    folders: Array.from(folderSet),
    rundownScriptIds,
    interviewCards,
    activeCardId,
    settings: mergedSettings,
    keyBindings: mergedKeys,
  };
}

export function loadStudioState(): StorageSchema {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return createDefaultState();
    }
    const parsed = JSON.parse(raw) as Partial<StorageSchema>;
    return validateAndNormalizeStudioState(parsed);
  } catch {
    return createDefaultState();
  }
}

export interface SaveResult {
  ok: boolean;
  error?: 'quota' | 'storage_unavailable';
}

export function saveStudioState(state: StorageSchema): SaveResult {
  const payload: StorageSchema = {
    ...state,
    version: SCHEMA_VERSION,
  };
  const serialized = JSON.stringify(payload);

  // Mirror automatically to Windows %APPDATA%/CueGlass/studio-data.json when running inside Electron
  if (typeof window !== 'undefined' && window.cueglassDesktop) {
    void window.cueglassDesktop
      .saveStudioDiskBackup(serialized)
      .catch(() => undefined);
  }

  try {
    window.localStorage.setItem(STORAGE_KEY, serialized);
    return { ok: true };
  } catch (err) {
    // If Electron disk persistence is active, treat browser quota error as non-fatal
    if (typeof window !== 'undefined' && window.cueglassDesktop) {
      return { ok: true };
    }
    const isQuota =
      err instanceof DOMException &&
      (err.name === 'QuotaExceededError' ||
        err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
        err.code === 22);
    return {
      ok: false,
      error: isQuota ? 'quota' : 'storage_unavailable',
    };
  }
}

export async function loadStudioStateFromDesktopDisk(): Promise<StorageSchema | null> {
  if (typeof window === 'undefined' || !window.cueglassDesktop) return null;
  try {
    const raw = await window.cueglassDesktop.loadStudioDiskBackup();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StorageSchema>;
    return validateAndNormalizeStudioState(parsed);
  } catch {
    return null;
  }
}

export function buildRundownCompositeScript(
  scripts: ScriptItem[],
  rundownIds: string[]
): ScriptItem | null {
  const ordered = rundownIds
    .map((id) => scripts.find((s) => s.id === id))
    .filter((s): s is ScriptItem => Boolean(s));
  if (ordered.length === 0) return null;

  const stitched = ordered
    .map(
      (s, i) =>
        `# Segment ${i + 1}: ${s.title}\n[SEGMENT ${i + 1} OF ${ordered.length}]\n\n${s.content.trim()}`
    )
    .join('\n\n[PAUSE 3s]\n\n');

  return {
    id: 'rundown_composite_live',
    title: `Show Rundown (${ordered.length} segments)`,
    folder: 'Rundown',
    content: stitched,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

export function buildInterviewCardMonitorScript(
  card: InterviewCueCard
): ScriptItem {
  const trimmedFull = card.fullScript.trim();
  const bulletsText = card.bullets
    .map((b) => `[${b.tag.toUpperCase()}]\n${b.text.trim()}`)
    .filter(Boolean)
    .join('\n\n');

  const body = trimmedFull
    ? `# ${card.question}\n[${card.category.toUpperCase()}]\n\n${trimmedFull}`
    : `# ${card.question}\n[${card.category.toUpperCase()}]\n\n${bulletsText || 'Add talking points or a full script for this cue card.'}`;

  return {
    id: `card_monitor_${card.id}`,
    title: card.question || 'Interview Cue Card',
    folder: card.category || 'Interview Q&A',
    content: body,
    createdAt: card.updatedAt || Date.now(),
    updatedAt: card.updatedAt || Date.now(),
  };
}

export interface MonitorSnapshotPayload {
  script: ScriptItem;
  settings: Partial<PrompterSettings>;
  sourceLabel?: string;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(input: string): Uint8Array {
  const padded =
    input.replace(/-/g, '+').replace(/_/g, '/') +
    '==='.slice((input.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Encodes the active script + display settings into a URL-safe hash fragment
 * so Pop-Up Monitor windows ALWAYS receive the exact active file even when
 * browser Storage Partitioning isolates an embedded preview iframe from a new tab.
 */
export function encodeMonitorSnapshot(payload: MonitorSnapshotPayload): string {
  try {
    const compact = {
      s: {
        id: payload.script.id,
        t: payload.script.title,
        f: payload.script.folder,
        c: payload.script.content,
        u: payload.script.updatedAt,
      },
      cfg: payload.settings,
      src: payload.sourceLabel || '',
    };
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    // Keep URL hash comfortably under browser limits (~48KB encoded)
    if (bytes.length > 36000) {
      return '';
    }
    return `cue=${bytesToBase64Url(bytes)}`;
  } catch {
    return '';
  }
}

export function decodeMonitorSnapshot(
  hashString: string
): MonitorSnapshotPayload | null {
  try {
    const cleaned = hashString.replace(/^#/, '');
    if (!cleaned) return null;
    const params = new URLSearchParams(cleaned);
    const encoded = params.get('cue');
    if (!encoded) return null;
    const bytes = base64UrlToBytes(encoded);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as {
      s?: { id?: string; t?: string; f?: string; c?: string; u?: number };
      cfg?: Partial<PrompterSettings>;
      src?: string;
    };
    if (!parsed?.s || typeof parsed.s.c !== 'string') return null;
    return {
      script: {
        id: typeof parsed.s.id === 'string' ? parsed.s.id : 'monitor_snapshot',
        title:
          typeof parsed.s.t === 'string' && parsed.s.t.trim()
            ? parsed.s.t
            : 'Synced Monitor Script',
        folder: typeof parsed.s.f === 'string' ? parsed.s.f : 'General',
        content: parsed.s.c,
        createdAt: typeof parsed.s.u === 'number' ? parsed.s.u : Date.now(),
        updatedAt: typeof parsed.s.u === 'number' ? parsed.s.u : Date.now(),
      },
      settings: parsed.cfg && typeof parsed.cfg === 'object' ? parsed.cfg : {},
      sourceLabel: typeof parsed.src === 'string' ? parsed.src : undefined,
    };
  } catch {
    return null;
  }
}

export function formatKeyCodeLabel(code: string): string {
  if (code === 'Space') return 'Space';
  if (code === 'ArrowUp') return 'Up';
  if (code === 'ArrowDown') return 'Down';
  if (code === 'ArrowLeft') return 'Left';
  if (code === 'ArrowRight') return 'Right';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}
