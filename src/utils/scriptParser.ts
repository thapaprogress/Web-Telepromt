import type {
  ChapterMarker,
  ParsedScript,
  ScriptBlock,
  SpeakerTag,
  WordToken,
} from '../types/teleprompter';

const SPEAKER_PALETTE = [
  '#38BDF8', // Cyan
  '#A78BFA', // Violet
  '#34D399', // Emerald
  '#FB923C', // Orange
  '#F472B6', // Pink
];

const ONES: ReadonlyArray<string> = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];

const TENS: ReadonlyArray<string> = [
  '',
  '',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
];

const ORDINAL_MAP: Record<string, string> = {
  '1st': 'first',
  '2nd': 'second',
  '3rd': 'third',
  '4th': 'fourth',
  '5th': 'fifth',
  '6th': 'sixth',
  '7th': 'seventh',
  '8th': 'eighth',
  '9th': 'ninth',
  '10th': 'tenth',
  '11th': 'eleventh',
  '12th': 'twelfth',
  '20th': 'twentieth',
  '30th': 'thirtieth',
};

const CONTRACTION_MAP: Record<string, string[]> = {
  dont: ['do', 'not'],
  doesnt: ['does', 'not'],
  didnt: ['did', 'not'],
  cant: ['can', 'not'],
  wont: ['will', 'not'],
  isnt: ['is', 'not'],
  arent: ['are', 'not'],
  wasnt: ['was', 'not'],
  werent: ['were', 'not'],
  im: ['i', 'am'],
  ive: ['i', 'have'],
  ill: ['i', 'will'],
  id: ['i', 'would'],
  youre: ['you', 'are'],
  youve: ['you', 'have'],
  youll: ['you', 'will'],
  weve: ['we', 'have'],
  were: ['we', 'are'],
  well: ['we', 'will'],
  theyre: ['they', 'are'],
  theyve: ['they', 'have'],
  thats: ['that', 'is'],
  whats: ['what', 'is'],
  heres: ['here', 'is'],
  theres: ['there', 'is'],
  lets: ['let', 'us'],
  its: ['it', 'is'],
};

/**
 * Convert integers 0..999 into spoken English word tokens for speech-to-script equivalence.
 */
export function numberToWords(n: number): string[] {
  if (!Number.isInteger(n) || n < 0 || n > 999) return [String(n)];
  if (n < 20) return [ONES[n]];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    return o === 0 ? [TENS[t]] : [TENS[t], ONES[o]];
  }
  const h = Math.floor(n / 100);
  const rem = n % 100;
  if (rem === 0) return [ONES[h], 'hundred'];
  return [ONES[h], 'hundred', ...numberToWords(rem)];
}

/**
 * Normalize a spoken word for fuzzy speech-recognition matching:
 * lowercase, strip punctuation while retaining letters/numbers/unicode scripts.
 */
export function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')
    .trim();
}

/**
 * Expand a normalized token into phonetic equivalents so "30" matches "thirty",
 * "4k" matches "four", "1st" matches "first", and "don't" matches "do not".
 */
export function getWordMatchVariants(normalized: string): string[] {
  if (!normalized) return [];
  const variants = new Set<string>([normalized]);

  if (ORDINAL_MAP[normalized]) {
    variants.add(ORDINAL_MAP[normalized]);
  }
  // Reverse ordinal lookup ("first" -> "1st")
  for (const [k, v] of Object.entries(ORDINAL_MAP)) {
    if (v === normalized) variants.add(k);
  }

  // Pure integer 0-999 -> spoken words joined & primary word
  if (/^\d{1,3}$/.test(normalized)) {
    const words = numberToWords(Number(normalized));
    variants.add(words.join(''));
    variants.add(words[0]);
    if (words.length > 1) variants.add(words[words.length - 1]);
  }

  // Spoken number words -> digits (0..99 common cases)
  const onesIdx = ONES.indexOf(normalized);
  if (onesIdx >= 0) variants.add(String(onesIdx));
  const tensIdx = TENS.indexOf(normalized);
  if (tensIdx >= 2) variants.add(String(tensIdx * 10));

  // Alphanumeric combos like "4k" -> "4k", "fourk", "four"
  const alphaNum = normalized.match(/^(\d{1,2})([a-z]{1,2})$/);
  if (alphaNum) {
    const numWords = numberToWords(Number(alphaNum[1]));
    variants.add(`${numWords.join('')}${alphaNum[2]}`);
    variants.add(numWords[0]);
  }

  // Contractions ("dont" -> "do", "donot")
  if (CONTRACTION_MAP[normalized]) {
    const parts = CONTRACTION_MAP[normalized];
    variants.add(parts.join(''));
    variants.add(parts[0]);
  }

  return Array.from(variants);
}

/**
 * Expand incoming speech transcript words into normalized sequence including
 * numeric digit/word normalization.
 */
export function normalizeTranscriptSequence(transcript: string): string[] {
  const raw = transcript
    .trim()
    .split(/\s+/)
    .map(normalizeWord)
    .filter(Boolean);

  // Merge adjacent multi-word contractions like ["do", "not"] -> also allow matching "dont"
  return raw;
}

/**
 * Fast Levenshtein distance using two flat rows (zero matrix allocation overhead).
 */
export function levenshteinDistance(a: string, b: string): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;

  const prev = new Int32Array(lenB + 1);
  const curr = new Int32Array(lenB + 1);

  for (let j = 0; j <= lenB; j++) {
    prev[j] = j;
  }

  for (let i = 1; i <= lenA; i++) {
    curr[0] = i;
    const charA = a.charCodeAt(i - 1);
    for (let j = 1; j <= lenB; j++) {
      const cost = charA === b.charCodeAt(j - 1) ? 0 : 1;
      const del = prev[j] + 1;
      const ins = curr[j - 1] + 1;
      const sub = prev[j - 1] + cost;
      curr[j] = del < ins ? (del < sub ? del : sub) : ins < sub ? ins : sub;
    }
    for (let j = 0; j <= lenB; j++) {
      prev[j] = curr[j];
    }
  }

  return prev[lenB];
}

function singlePairFuzzyMatch(spoken: string, target: string): boolean {
  if (!spoken || !target) return false;
  if (spoken === target) return true;
  const maxLen = Math.max(spoken.length, target.length);
  if (maxLen < 4) return false;
  const allowed = maxLen >= 7 ? 2 : 1;
  if (Math.abs(spoken.length - target.length) > allowed) return false;
  return levenshteinDistance(spoken, target) <= allowed;
}

/**
 * Check if two normalized words match under broadcast speech tolerance,
 * including spoken number, ordinal, and contraction equivalence.
 */
export function isFuzzyWordMatch(spoken: string, target: string): boolean {
  if (!spoken || !target) return false;
  if (singlePairFuzzyMatch(spoken, target)) return true;

  const spokenVariants = getWordMatchVariants(spoken);
  const targetVariants = getWordMatchVariants(target);

  for (const sv of spokenVariants) {
    for (const tv of targetVariants) {
      if (sv === tv || singlePairFuzzyMatch(sv, tv)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Parse pause duration in seconds from cues like [PAUSE 2s], [PAUSE 3.5s], [PAUSE 5].
 */
function parsePauseCueSeconds(directive: string): number | undefined {
  const match = directive.match(
    /^\[(?:pause|beat|hold)\s+(\d+(?:\.\d+)?)\s*(?:s|sec|secs|seconds?)?\]$/i
  );
  if (!match) return undefined;
  const val = Number(match[1]);
  if (!Number.isFinite(val) || val <= 0 || val > 30) return undefined;
  return val;
}

/**
 * Tokenize a single line of text into directives ([...], <...>),
 * highlights (==...==), and spoken words.
 */
function tokenizeLine(
  line: string,
  blockIndex: number,
  counters: { tokenId: number; spokenIndex: number; directiveCount: number }
): WordToken[] {
  const tokens: WordToken[] = [];
  const segmentRegex = /(\[[^\]\n]+\]|<[^>\n]+>|==[^=\n]+==)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  const pushPlainSegment = (text: string, isHighlighted: boolean) => {
    const words = text.trim().split(/\s+/).filter(Boolean);
    for (const rawWord of words) {
      const norm = normalizeWord(rawWord);
      const isSpoken = norm.length > 0;
      const spokenIndex = isSpoken ? counters.spokenIndex++ : -1;
      tokens.push({
        id: `tok_${counters.tokenId++}`,
        rawWord,
        normalizedWord: norm,
        isDirective: !isSpoken,
        isHighlighted,
        spokenIndex,
        blockIndex,
      });
    }
  };

  while ((match = segmentRegex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      pushPlainSegment(line.slice(lastIndex, match.index), false);
    }

    const segment = match[0];
    if (
      (segment.startsWith('[') && segment.endsWith(']')) ||
      (segment.startsWith('<') && segment.endsWith('>'))
    ) {
      counters.directiveCount++;
      const pauseSeconds = parsePauseCueSeconds(segment);
      tokens.push({
        id: `tok_${counters.tokenId++}`,
        rawWord: segment,
        normalizedWord: '',
        isDirective: true,
        isHighlighted: false,
        spokenIndex: -1,
        blockIndex,
        pauseSeconds,
      });
    } else if (segment.startsWith('==') && segment.endsWith('==')) {
      const inner = segment.slice(2, -2);
      pushPlainSegment(inner, true);
    }

    lastIndex = match.index + segment.length;
  }

  if (lastIndex < line.length) {
    pushPlainSegment(line.slice(lastIndex), false);
  }

  return tokens;
}

/**
 * Parse a complete script string into structured blocks, word tokens,
 * spoken-only token stream, timed pause cues, speakers, and clickable chapter markers.
 */
export function parseScript(content: string): ParsedScript {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const blocks: ScriptBlock[] = [];
  const allTokens: WordToken[] = [];
  const spokenTokens: WordToken[] = [];
  const pauseTokens: WordToken[] = [];
  const chapters: ChapterMarker[] = [];
  const speakerMap = new Map<string, SpeakerTag>();

  const counters = {
    tokenId: 0,
    spokenIndex: 0,
    directiveCount: 0,
  };

  const getOrAssignSpeaker = (rawName: string): SpeakerTag => {
    const clean = rawName.trim().toUpperCase();
    const existing = speakerMap.get(clean);
    if (existing) return existing;
    const tag: SpeakerTag = {
      name: clean,
      color: SPEAKER_PALETTE[speakerMap.size % SPEAKER_PALETTE.length],
    };
    speakerMap.set(clean, tag);
    return tag;
  };

  lines.forEach((rawLine, lineIdx) => {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      blocks.push({
        id: `blk_${lineIdx}`,
        lineIndex: lineIdx,
        type: 'empty',
        rawLine,
        tokens: [],
        spokenWordCount: 0,
      });
      return;
    }

    const chapterMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (chapterMatch) {
      const title = chapterMatch[1].trim();
      const chapterId = `chap_${chapters.length + 1}_${lineIdx}`;
      const marker: ChapterMarker = {
        id: chapterId,
        index: chapters.length + 1,
        title,
        blockIndex: lineIdx,
        firstTokenId: null,
        firstSpokenIndex: counters.spokenIndex,
      };
      chapters.push(marker);
      blocks.push({
        id: `blk_${lineIdx}`,
        lineIndex: lineIdx,
        type: 'chapter',
        chapterId,
        chapterTitle: title,
        rawLine,
        tokens: [],
        spokenWordCount: 0,
      });
      return;
    }

    // Detect multi-speaker cue prefix like "HOST:", "GUEST 1:", "CO-HOST:"
    let speaker: SpeakerTag | undefined;
    let bodyLine = trimmed;
    const speakerMatch = trimmed.match(/^([A-Z][A-Z0-9\s-]{1,18}):\s*(.*)$/);
    if (speakerMatch && !trimmed.startsWith('[')) {
      speaker = getOrAssignSpeaker(speakerMatch[1]);
      bodyLine = speakerMatch[2];
    }

    const lineTokens = tokenizeLine(bodyLine, lineIdx, counters);
    let lineSpokenCount = 0;

    for (const token of lineTokens) {
      allTokens.push(token);
      if (!token.isDirective && token.spokenIndex >= 0) {
        spokenTokens.push(token);
        lineSpokenCount++;
      }
      if (token.pauseSeconds && token.pauseSeconds > 0) {
        pauseTokens.push(token);
      }
    }

    if (lineTokens.length > 0) {
      for (let i = chapters.length - 1; i >= 0; i--) {
        if (chapters[i].firstTokenId === null) {
          chapters[i].firstTokenId = lineTokens[0].id;
        } else {
          break;
        }
      }
    }

    blocks.push({
      id: `blk_${lineIdx}`,
      lineIndex: lineIdx,
      type: 'paragraph',
      speaker,
      rawLine,
      tokens: lineTokens,
      spokenWordCount: lineSpokenCount,
    });
  });

  return {
    blocks,
    allTokens,
    spokenTokens,
    pauseTokens,
    spokenWordCount: spokenTokens.length,
    directiveCount: counters.directiveCount,
    chapters,
    speakers: Array.from(speakerMap.values()),
  };
}

/**
 * Replace a single line inside raw script content cleanly (for inline Stage typo edits).
 */
export function updateScriptLine(
  content: string,
  lineIndex: number,
  nextLineText: string
): string {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  if (lineIndex < 0 || lineIndex >= lines.length) return content;
  lines[lineIndex] = nextLineText;
  return lines.join('\n');
}

/**
 * Calculate total reading duration in seconds safely (guards against 0/NaN).
 */
export function calculateDurationSeconds(
  spokenWordCount: number,
  wpm: number
): number {
  if (
    !Number.isFinite(spokenWordCount) ||
    !Number.isFinite(wpm) ||
    spokenWordCount <= 0 ||
    wpm <= 0
  ) {
    return 0;
  }
  return (spokenWordCount / wpm) * 60;
}

/**
 * Format seconds as MM:SS (or HH:MM:SS if >= 60m). Guards against NaN/negative.
 */
export function formatTimeMMSS(totalSeconds: number, prefix = ''): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return `${prefix}00:00`;
  }
  const rounded = Math.ceil(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  if (hours > 0) {
    return `${prefix}${hours}:${mm}:${ss}`;
  }
  return `${prefix}${mm}:${ss}`;
}

/**
 * Smart Script Cleanup Utility:
 * 1. Expands spoken abbreviations (%, &, $) outside of [directives]/<directives>.
 * 2. Splits dense paragraphs (> 2 sentences) into readable 1-2 sentence breath paragraphs.
 */
export function smartCleanupScript(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n');
  const lines = normalized.split('\n');
  const resultLines: string[] = [];

  const expandOutsideDirectives = (text: string): string => {
    const parts = text.split(/(\[[^\]\n]+\]|<[^>\n]+>)/g);
    return parts
      .map((part) => {
        if (
          (part.startsWith('[') && part.endsWith(']')) ||
          (part.startsWith('<') && part.endsWith('>'))
        ) {
          return part;
        }
        return part
          .replace(
            /\$(\d[\d,.]*(?:\s?(?:million|billion|thousand|k|M|B))?)/g,
            '$1 dollars'
          )
          .replace(/\$/g, ' dollars')
          .replace(/(\d)\s*%/g, '$1 percent')
          .replace(/%/g, ' percent')
          .replace(/\s*&\s*/g, ' and ')
          .replace(/[ \t]{2,}/g, ' ');
      })
      .join('');
  };

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed) {
      if (resultLines.length > 0 && resultLines[resultLines.length - 1] !== '') {
        resultLines.push('');
      }
      continue;
    }

    if (
      /^#{1,3}\s+/.test(trimmed) ||
      /^(\[[^\]\n]+\]|<[^>\n]+>)$/.test(trimmed)
    ) {
      resultLines.push(trimmed);
      continue;
    }

    const expanded = expandOutsideDirectives(trimmed).trim();

    const sentences = expanded
      .replace(/([.!?]["”']?)\s+(?=[A-Z\[<=])/g, '$1\u0000')
      .split('\u0000')
      .map((s) => s.trim())
      .filter(Boolean);

    if (sentences.length <= 2) {
      resultLines.push(expanded);
    } else {
      for (let i = 0; i < sentences.length; i += 2) {
        const chunk = sentences.slice(i, i + 2).join(' ');
        resultLines.push(chunk);
        if (i + 2 < sentences.length) {
          resultLines.push('');
        }
      }
    }
  }

  return resultLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
