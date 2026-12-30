import type { FieldNote, NoteTargetType } from '../types/biodiversity';

export const NOTES_STORAGE_KEY = 'hk_bioatlas_notes_v1';

const VALID_TARGET_TYPES: NoteTargetType[] = ['general', 'spot', 'species'];

export function isValidFieldNote(item: unknown): item is FieldNote {
  if (!item || typeof item !== 'object') return false;
  const obj = item as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    VALID_TARGET_TYPES.includes(obj.targetType as NoteTargetType) &&
    typeof obj.title === 'string' &&
    typeof obj.content === 'string' &&
    Array.isArray(obj.tags) &&
    typeof obj.createdAt === 'string' &&
    typeof obj.updatedAt === 'string'
  );
}

function normalizeImportedNote(raw: Record<string, unknown>, idx: number): FieldNote | null {
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const content = typeof raw.content === 'string' ? raw.content : '';
  if (!title && !content.trim()) return null;

  const now = new Date().toISOString();
  const rawType = raw.targetType as NoteTargetType;
  const targetType: NoteTargetType = VALID_TARGET_TYPES.includes(rawType)
    ? rawType
    : 'general';
  const tags = Array.isArray(raw.tags)
    ? raw.tags
        .map((t) => String(t).replace(/^#/, '').trim())
        .filter(Boolean)
    : [];

  return {
    id:
      typeof raw.id === 'string' && raw.id.trim()
        ? raw.id.trim()
        : `note-imp-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
    targetType,
    targetId:
      targetType !== 'general' && typeof raw.targetId === 'string' && raw.targetId.trim()
        ? raw.targetId.trim()
        : undefined,
    targetLabel:
      targetType !== 'general' && typeof raw.targetLabel === 'string' && raw.targetLabel.trim()
        ? raw.targetLabel.trim()
        : undefined,
    title: title || '未命名筆記',
    content,
    tags,
    createdAt: typeof raw.createdAt === 'string' && raw.createdAt ? raw.createdAt : now,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : now,
  };
}

export function loadFieldNotes(): FieldNote[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidFieldNote);
  } catch {
    return [];
  }
}

export function saveFieldNotes(notes: FieldNote[]): void {
  try {
    localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
  } catch {
    // ignore quota errors
  }
}

export function serializeNotesToJson(notes: FieldNote[]): string {
  return JSON.stringify(
    {
      schema: 'hk-bioatlas-notes-v1',
      exportedAt: new Date().toISOString(),
      count: notes.length,
      notes,
    },
    null,
    2
  );
}

export function serializeNotesToMarkdown(notes: FieldNote[]): string {
  const typeLabel: Record<NoteTargetType, string> = {
    general: '一般筆記',
    spot: '景點筆記',
    species: '物種筆記',
  };
  const blocks = notes.map((n) => {
    const lines = [
      `## ${n.title || '未命名筆記'}`,
      `- 類型：${typeLabel[n.targetType]}${n.targetLabel ? `（${n.targetLabel}）` : ''}`,
      `- 更新時間：${n.updatedAt.slice(0, 16).replace('T', ' ')}`,
    ];
    if (n.tags.length > 0) {
      lines.push(`- 標籤：${n.tags.map((t) => `#${t}`).join(' ')}`);
    }
    lines.push('', n.content, '');
    return lines.join('\n');
  });
  return `# 香港生態誌 — 個人隨手筆記\n\n${blocks.join('\n---\n\n')}`;
}

export function parseImportedNotesJson(rawJson: string): FieldNote[] {
  const parsed = JSON.parse(rawJson) as unknown;
  let candidates: unknown[] = [];
  if (Array.isArray(parsed)) {
    candidates = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj.notes)) {
      candidates = obj.notes;
    } else if (obj.note && typeof obj.note === 'object') {
      candidates = [obj.note];
    } else if (typeof obj.title === 'string' || typeof obj.content === 'string') {
      candidates = [obj];
    }
  }

  const valid = candidates
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c, i) => normalizeImportedNote(c, i))
    .filter((n): n is FieldNote => n !== null);

  if (valid.length === 0) {
    throw new Error('JSON 檔案中未找到有效的隨手筆記資料。');
  }
  return valid;
}

export function parseImportedNotesMarkdown(
  rawMd: string,
  fallbackTitle = '匯入筆記'
): FieldNote[] {
  const clean = rawMd.replace(/^\uFEFF/, '').trim();
  if (!clean) {
    throw new Error('Markdown 檔案內容為空。');
  }

  const now = new Date().toISOString();
  const sections = clean
    .replace(/^#\s+香港生態誌[^\n]*\n*/m, '')
    .split(/\n+---\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const notes: FieldNote[] = [];
  const reverseType: Record<string, NoteTargetType> = {
    一般筆記: 'general',
    景點筆記: 'spot',
    物種筆記: 'species',
  };

  sections.forEach((sec, idx) => {
    const lines = sec.split(/\r?\n/);
    let title = '';
    let targetType: NoteTargetType = 'general';
    let targetLabel: string | undefined;
    let updatedAt = now;
    let tags: string[] = [];
    const bodyLines: string[] = [];
    let inMeta = true;

    for (const line of lines) {
      const h2 = line.match(/^##\s+(.+)$/);
      if (h2 && !title && bodyLines.length === 0) {
        title = h2[1].trim();
        continue;
      }
      if (inMeta && line.startsWith('- 類型：')) {
        const m = line.match(/^-\s*類型：([^（(]+)(?:[（(](.+)[）)])?/);
        if (m) {
          targetType = reverseType[m[1].trim()] ?? 'general';
          if (m[2]?.trim()) targetLabel = m[2].trim();
        }
        continue;
      }
      if (inMeta && line.startsWith('- 更新時間：')) {
        const dt = line.replace(/^-\s*更新時間：/, '').trim();
        if (/^\d{4}-\d{2}-\d{2}/.test(dt)) {
          updatedAt = dt.includes('T') ? dt : `${dt.replace(' ', 'T')}:00.000Z`;
        }
        continue;
      }
      if (inMeta && line.startsWith('- 標籤：')) {
        tags = line
          .replace(/^-\s*標籤：/, '')
          .split(/[\s,，、]+/)
          .map((t) => t.replace(/^#/, '').trim())
          .filter(Boolean);
        continue;
      }
      if (inMeta && line.trim() === '') {
        inMeta = false;
        continue;
      }
      inMeta = false;
      bodyLines.push(line);
    }

    const content = bodyLines.join('\n').trim();
    if (!title && !content) return;

    notes.push({
      id: `note-md-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      targetType,
      targetLabel: targetType === 'general' ? undefined : targetLabel,
      title: title || fallbackTitle.replace(/\.md$/i, '') || '匯入筆記',
      content,
      tags,
      createdAt: updatedAt,
      updatedAt,
    });
  });

  if (notes.length === 0) {
    throw new Error('Markdown 檔案中未解析到有效筆記內容。');
  }
  return notes;
}

export function findNoteIdCollisions(
  existing: FieldNote[],
  imported: FieldNote[]
): FieldNote[] {
  const ids = new Set(existing.map((n) => n.id));
  return imported.filter((n) => ids.has(n.id));
}

export function mergeImportedNotes(
  existing: FieldNote[],
  imported: FieldNote[],
  mode: 'merge' | 'clone'
): {
  notes: FieldNote[];
  addedCount: number;
  updatedCount: number;
  skippedCount: number;
} {
  const now = new Date().toISOString();
  const byId = new Map(existing.map((n) => [n.id, n]));
  const result = [...existing];
  let addedCount = 0;
  let updatedCount = 0;
  let skippedCount = 0;

  for (const incoming of imported) {
    const match = byId.get(incoming.id);
    if (!match) {
      result.unshift(incoming);
      byId.set(incoming.id, incoming);
      addedCount++;
      continue;
    }

    if (mode === 'clone') {
      const cloned: FieldNote = {
        ...incoming,
        id: `note-clone-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title: incoming.title.endsWith('（匯入副本）')
          ? incoming.title
          : `${incoming.title}（匯入副本）`,
        updatedAt: now,
      };
      result.unshift(cloned);
      byId.set(cloned.id, cloned);
      addedCount++;
    } else {
      // Smart merge: keep whichever has the newer updatedAt (or update if incoming is newer/different)
      if (incoming.updatedAt > match.updatedAt) {
        const idx = result.findIndex((n) => n.id === match.id);
        if (idx >= 0) result[idx] = incoming;
        byId.set(match.id, incoming);
        updatedCount++;
      } else {
        skippedCount++;
      }
    }
  }

  // Keep newest updated first
  result.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return {
    notes: result,
    addedCount,
    updatedCount,
    skippedCount,
  };
}
