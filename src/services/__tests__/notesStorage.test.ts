import { describe, expect, it } from 'vitest';
import {
  findNoteIdCollisions,
  mergeImportedNotes,
  parseImportedNotesJson,
  parseImportedNotesMarkdown,
  serializeNotesToJson,
  serializeNotesToMarkdown,
} from '../notesStorage';
import type { FieldNote } from '../../types/biodiversity';

const SAMPLE_NOTES: FieldNote[] = [
  {
    id: 'note-1',
    targetType: 'spot',
    targetId: 'mai-po',
    targetLabel: '米埔自然保護區',
    title: '米埔冬季水鳥紀錄',
    content: '見到大群黑臉琵鷺與反嘴鷸。',
    tags: ['米埔', '冬候鳥'],
    createdAt: '2026-12-20T08:00:00.000Z',
    updatedAt: '2026-12-20T09:00:00.000Z',
  },
  {
    id: 'note-2',
    targetType: 'general',
    title: '八仙嶺裝備清單',
    content: '帶微距鏡與雙筒望遠鏡。',
    tags: ['裝備'],
    createdAt: '2026-12-25T10:00:00.000Z',
    updatedAt: '2026-12-25T10:00:00.000Z',
  },
];

describe('notesStorage import/merge & export', () => {
  it('round-trips JSON (v1 schema and legacy raw array) and resolves collisions in merge vs clone modes', () => {
    const jsonV1 = serializeNotesToJson(SAMPLE_NOTES);
    const parsedV1 = parseImportedNotesJson(jsonV1);
    expect(parsedV1).toHaveLength(2);
    expect(parsedV1[0].id).toBe('note-1');

    const parsedLegacy = parseImportedNotesJson(JSON.stringify(SAMPLE_NOTES));
    expect(parsedLegacy).toHaveLength(2);

    const newerVersionOfNote1: FieldNote = {
      ...SAMPLE_NOTES[0],
      content: '補充：另外見到琵嘴鴨 12 隻。',
      updatedAt: '2026-12-30T11:00:00.000Z',
    };
    const newNote3: FieldNote = {
      id: 'note-3',
      targetType: 'general',
      title: '沙羅洞筆記',
      content: '蜻蜓數量豐富。',
      tags: ['沙羅洞'],
      createdAt: '2026-12-29T08:00:00.000Z',
      updatedAt: '2026-12-29T08:00:00.000Z',
    };

    const collisions = findNoteIdCollisions(SAMPLE_NOTES, [
      newerVersionOfNote1,
      newNote3,
    ]);
    expect(collisions).toHaveLength(1);

    const merged = mergeImportedNotes(
      SAMPLE_NOTES,
      [newerVersionOfNote1, newNote3],
      'merge'
    );
    expect(merged.addedCount).toBe(1);
    expect(merged.updatedCount).toBe(1);
    expect(merged.notes).toHaveLength(3);
    expect(merged.notes.find((n) => n.id === 'note-1')?.content).toContain(
      '琵嘴鴨'
    );

    const cloned = mergeImportedNotes(
      SAMPLE_NOTES,
      [newerVersionOfNote1],
      'clone'
    );
    expect(cloned.addedCount).toBe(1);
    expect(cloned.notes).toHaveLength(3);
    expect(cloned.notes.some((n) => n.title.includes('匯入副本'))).toBe(true);
  });

  it('round-trips Markdown export back into structured FieldNote objects', () => {
    const md = serializeNotesToMarkdown(SAMPLE_NOTES);
    const parsed = parseImportedNotesMarkdown(md);
    expect(parsed).toHaveLength(2);
    expect(parsed[0].title).toBe('米埔冬季水鳥紀錄');
    expect(parsed[0].targetType).toBe('spot');
    expect(parsed[0].targetLabel).toBe('米埔自然保護區');
    expect(parsed[0].tags).toEqual(['米埔', '冬候鳥']);
    expect(parsed[0].content).toContain('黑臉琵鷺');
    expect(parsed[1].title).toBe('八仙嶺裝備清單');
  });
});
