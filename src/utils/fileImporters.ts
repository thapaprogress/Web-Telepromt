import JSZip from 'jszip';
import type { StorageSchema } from '../types/teleprompter';
import { validateAndNormalizeStudioState } from './storage';

/**
 * Parse a .docx Word file entirely offline in the browser using JSZip + DOMParser.
 */
async function parseDocxFile(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const zip = await JSZip.loadAsync(buffer);
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Invalid .docx file: missing word/document.xml');
  }
  const xmlText = await docEntry.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');

  const paragraphs = Array.from(xmlDoc.getElementsByTagName('w:p'));
  const lines: string[] = [];

  for (const p of paragraphs) {
    // Check if paragraph is a heading style -> map to # Chapter Marker
    const pStyle = p.getElementsByTagName('w:pStyle')[0];
    const styleVal = pStyle?.getAttribute('w:val') || '';
    const isHeading = /^Heading[1-3]/i.test(styleVal);

    const textNodes = Array.from(p.getElementsByTagName('w:t'));
    const text = textNodes
      .map((n) => n.textContent || '')
      .join('')
      .trim();

    if (text) {
      lines.push(isHeading ? `# ${text}` : text);
    }
  }

  return lines.join('\n\n').trim();
}

/**
 * Parse a .srt / .vtt subtitle file by stripping sequence numbers and timecodes
 * into clean, readable teleprompter breath paragraphs.
 */
function parseSrtText(raw: string): string {
  const cleaned = raw
    .replace(/\r\n/g, '\n')
    .replace(/^WEBVTT\s*\n+/i, '')
    .trim();

  const blocks = cleaned.split(/\n{2,}/);
  const cues: string[] = [];

  for (const block of blocks) {
    const lines = block
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const spokenLines = lines.filter((line) => {
      if (/^\d+$/.test(line)) return false;
      if (/\d{1,2}:\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{1,2}:\d{2}:\d{2}[,.]\d{3}/.test(line)) {
        return false;
      }
      if (/\d{2}:\d{2}[,.]\d{3}\s*-->\s*\d{2}:\d{2}[,.]\d{3}/.test(line)) {
        return false;
      }
      return true;
    });

    if (spokenLines.length > 0) {
      // Strip HTML/ASS subtitle tags like <i> or {\an8}
      const text = spokenLines
        .join(' ')
        .replace(/<[^>]+>/g, '')
        .replace(/\{[^}]+\}/g, '')
        .trim();
      if (text) cues.push(text);
    }
  }

  // Combine short subtitle fragments into 2-cue breath paragraphs
  const paragraphs: string[] = [];
  for (let i = 0; i < cues.length; i += 2) {
    paragraphs.push(cues.slice(i, i + 2).join(' '));
  }
  return paragraphs.join('\n\n').trim();
}

export interface ImportedScriptResult {
  title: string;
  content: string;
}

export async function importScriptFiles(
  files: FileList | File[]
): Promise<{ imported: ImportedScriptResult[]; skipped: string[] }> {
  const imported: ImportedScriptResult[] = [];
  const skipped: string[] = [];

  for (const file of Array.from(files)) {
    const lower = file.name.toLowerCase();
    const baseTitle =
      file.name.replace(/\.(txt|md|markdown|docx|srt|vtt)$/i, '').trim() ||
      'Imported Script';

    try {
      if (lower.endsWith('.docx')) {
        const content = await parseDocxFile(file);
        if (content) imported.push({ title: baseTitle, content });
        else skipped.push(file.name);
      } else if (lower.endsWith('.srt') || lower.endsWith('.vtt')) {
        const raw = await file.text();
        const content = parseSrtText(raw);
        if (content) imported.push({ title: baseTitle, content });
        else skipped.push(file.name);
      } else if (
        lower.endsWith('.txt') ||
        lower.endsWith('.md') ||
        lower.endsWith('.markdown') ||
        file.type.startsWith('text/')
      ) {
        const content = await file.text();
        imported.push({ title: baseTitle, content });
      } else {
        skipped.push(file.name);
      }
    } catch {
      skipped.push(file.name);
    }
  }

  return { imported, skipped };
}

export function exportWorkspaceBackupJson(state: StorageSchema): void {
  const payload = JSON.stringify(
    {
      ...state,
      exportedAt: new Date().toISOString(),
    },
    null,
    2
  );
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `cueglass-studio-backup-${new Date()
    .toISOString()
    .slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function parseWorkspaceBackupFile(
  file: File
): Promise<StorageSchema> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<StorageSchema>;
  if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.scripts)) {
    throw new Error('File is not a valid CueGlass Studio JSON backup.');
  }
  return validateAndNormalizeStudioState(parsed);
}
