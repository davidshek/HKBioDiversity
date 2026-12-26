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
