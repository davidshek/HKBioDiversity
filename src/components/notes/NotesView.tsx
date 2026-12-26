import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Edit3,
  FileText,
  MapPin,
  NotebookPen,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  loadFieldNotes,
  saveFieldNotes,
  serializeNotesToMarkdown,
} from '../../services/notesStorage';
import type {
  EcoSpot,
  FieldNote,
  NoteTargetType,
  Species,
} from '../../types/biodiversity';

export interface NotePrefill {
  targetType: NoteTargetType;
  targetId?: string;
  targetLabel?: string;
}

interface NotesViewProps {
  isUnlocked: boolean;
  spots: EcoSpot[];
  speciesList: Species[];
  prefill?: NotePrefill | null;
  onClearPrefill?: () => void;
  onJumpToSpot?: (spotId: string) => void;
  onOpenCuratedSpecies?: (speciesId: string) => void;
  /**
   * Stealth command handler: returns 'unlocked' | 'locked' | 'invalid_unlock' | 'normal'
   * Never saves command entries into notes when handled as unlock/lock.
   */
  onCheckCommand: (
    title: string,
    content: string,
    tagsRaw: string
  ) => Promise<'unlocked' | 'locked' | 'invalid_unlock' | 'normal'>;
}

const TARGET_LABEL: Record<NoteTargetType, string> = {
  general: '一般筆記',
  spot: '景點筆記',
  species: '物種筆記',
};

export function NotesView({
  isUnlocked,
  spots,
  speciesList,
  prefill,
  onClearPrefill,
  onJumpToSpot,
  onOpenCuratedSpecies,
  onCheckCommand,
}: NotesViewProps) {
  const [notes, setNotes] = useState<FieldNote[]>(() => loadFieldNotes());
  const [filterType, setFilterType] = useState<'all' | NoteTargetType>('all');
  const [query, setQuery] = useState('');

  // Editor form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [targetType, setTargetType] = useState<NoteTargetType>('general');
  const [targetId, setTargetId] = useState('');
  const [targetLabel, setTargetLabel] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tagsRaw, setTagsRaw] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  useEffect(() => {
    saveFieldNotes(notes);
  }, [notes]);

  // Apply incoming prefill (e.g. from Map spot card or Species detail modal)
  useEffect(() => {
    if (!prefill) return;
    setEditingId(null);
    setTargetType(
      prefill.targetType === 'species' && !isUnlocked
        ? 'general'
        : prefill.targetType
    );
    setTargetId(prefill.targetId || '');
    setTargetLabel(prefill.targetLabel || '');
    setTitle(
      prefill.targetLabel ? `${prefill.targetLabel} 筆記` : ''
    );
    setContent('');
    setTagsRaw('');
    onClearPrefill?.();
  }, [prefill, isUnlocked, onClearPrefill]);

  // If user locks back to Simple Mode while viewing species filter, reset cleanly
  useEffect(() => {
    if (!isUnlocked) {
      if (filterType === 'species') setFilterType('all');
      if (targetType === 'species') {
        setTargetType('general');
        setTargetId('');
        setTargetLabel('');
      }
    }
  }, [isUnlocked, filterType, targetType]);

  function resetForm() {
    setEditingId(null);
    setTargetType('general');
    setTargetId('');
    setTargetLabel('');
    setTitle('');
    setContent('');
    setTagsRaw('');
  }

  function handleSelectSpotTarget(spotId: string) {
    setTargetId(spotId);
    const found = spots.find((s) => s.id === spotId);
    setTargetLabel(found ? found.zhName : '');
  }

  function handleSelectSpeciesTarget(spId: string) {
    setTargetId(spId);
    const found = speciesList.find((s) => s.id === spId);
    setTargetLabel(found ? `${found.zhName} (${found.scientificName})` : '');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedTitle = title.trim();
    const trimmedContent = content.trim();
    if (!trimmedTitle && !trimmedContent) return;

    setSubmitting(true);
    setStatusMessage(null);
    try {
      // Check stealth unlock / lock command ONLY when creating a new note
      if (!editingId) {
        const result = await onCheckCommand(trimmedTitle, trimmedContent, tagsRaw);
        if (result === 'unlocked') {
          resetForm();
          setStatusMessage('已更新進階資料顯示。');
          return;
        }
        if (result === 'locked') {
          resetForm();
          setStatusMessage('已切換至簡約模式。');
          return;
        }
        if (result === 'invalid_unlock') {
          resetForm();
          setStatusMessage('指令未生效，請檢查輸入。');
          return;
        }
      }

      const tags = tagsRaw
        .split(/[,，、\s]+/)
        .map((t) => t.replace(/^#/, '').trim())
        .filter(Boolean);
      const now = new Date().toISOString();

      let resolvedLabel = targetLabel.trim();
      if (targetType === 'spot' && targetId && !resolvedLabel) {
        resolvedLabel = spots.find((s) => s.id === targetId)?.zhName || '';
      } else if (targetType === 'species' && targetId && !resolvedLabel) {
        const sp = speciesList.find((s) => s.id === targetId);
        resolvedLabel = sp ? `${sp.zhName} (${sp.scientificName})` : '';
      }

      if (editingId) {
        setNotes((prev) =>
          prev.map((n) =>
            n.id === editingId
              ? {
                  ...n,
                  targetType,
                  targetId: targetType === 'general' ? undefined : targetId || undefined,
                  targetLabel: targetType === 'general' ? undefined : resolvedLabel || undefined,
                  title: trimmedTitle || '未命名筆記',
                  content: trimmedContent,
                  tags,
                  updatedAt: now,
                }
              : n
          )
        );
        setStatusMessage('已更新筆記。');
      } else {
        const newNote: FieldNote = {
          id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          targetType,
          targetId: targetType === 'general' ? undefined : targetId || undefined,
          targetLabel: targetType === 'general' ? undefined : resolvedLabel || undefined,
          title: trimmedTitle || (resolvedLabel ? `${resolvedLabel} 筆記` : '隨手筆記'),
          content: trimmedContent,
          tags,
          createdAt: now,
          updatedAt: now,
        };
        setNotes((prev) => [newNote, ...prev]);
        setStatusMessage('已儲存筆記至本機。');
      }
      resetForm();
    } finally {
      setSubmitting(false);
    }
  }

  function handleStartEdit(note: FieldNote) {
    setEditingId(note.id);
    setTargetType(
      note.targetType === 'species' && !isUnlocked ? 'general' : note.targetType
    );
    setTargetId(note.targetId || '');
    setTargetLabel(note.targetLabel || '');
    setTitle(note.title);
    setContent(note.content);
    setTagsRaw(note.tags.join(', '));
    setStatusMessage(null);
  }

  function handleDeleteNote(id: string) {
    setNotes((prev) => prev.filter((n) => n.id !== id));
    if (editingId === id) resetForm();
  }

  function downloadFile(filename: string, body: string, mime: string) {
    const blob = new Blob([body], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const visibleNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter((n) => {
      if (!isUnlocked && n.targetType === 'species') return false;
      if (filterType !== 'all' && n.targetType !== filterType) return false;
      if (q) {
        const hay = `${n.title} ${n.content} ${n.targetLabel || ''} ${n.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [notes, isUnlocked, filterType, query]);

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left: Note Composer */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs lg:col-span-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
            <NotebookPen className="h-5 w-5 text-[var(--accent-primary)]" />
            {editingId ? '編輯筆記' : '新增隨手筆記'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
            >
              <X className="h-3.5 w-3.5" /> 取消編輯
            </button>
          )}
        </div>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          所有筆記僅儲存於你目前裝置嘅瀏覽器（本機 `localStorage`），不會上傳至公開伺服器。
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {/* Note Category */}
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]">
              筆記分類
            </span>
            <div className="flex flex-wrap gap-1.5">
              {(
                isUnlocked
                  ? (['general', 'spot', 'species'] as NoteTargetType[])
                  : (['general', 'spot'] as NoteTargetType[])
              ).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTargetType(t);
                    setTargetId('');
                    setTargetLabel('');
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    targetType === t
                      ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  {TARGET_LABEL[t]}
                </button>
              ))}
            </div>
          </div>

          {/* Spot selector */}
          {targetType === 'spot' && (
            <div>
              <label
                htmlFor="note-spot-select"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                關聯生態景點
              </label>
              <select
                id="note-spot-select"
                value={targetId}
                onChange={(e) => handleSelectSpotTarget(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">選擇景點（可選）…</option>
                {spots.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.isCustom ? '★ ' : ''}
                    {s.zhName}（{s.districtZh}）
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Species selector (Unlocked only) */}
          {targetType === 'species' && isUnlocked && (
            <div className="space-y-2">
              <label
                htmlFor="note-species-select"
                className="block text-xs font-semibold text-[var(--text-secondary)]"
              >
                關聯物種
              </label>
              <select
                id="note-species-select"
                value={targetId}
                onChange={(e) => handleSelectSpeciesTarget(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-2 text-xs text-[var(--text-primary)]"
              >
                <option value="">選擇精選物種或於下方手填名稱…</option>
                {speciesList.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    {sp.zhName} · {sp.scientificName}
                  </option>
                ))}
              </select>
              <input
                type="text"
                aria-label="自訂物種名稱"
                value={targetLabel}
                onChange={(e) => setTargetLabel(e.target.value)}
                placeholder="或輸入任意官方名錄物種中／學名…"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="note-title-input"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              筆記標題（選填）
            </label>
            <input
              id="note-title-input"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例如：大埔滘紅徑路況、裝備清單…"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="note-content-input"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              筆記內容
            </label>
            <textarea
              id="note-content-input"
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="記低路線觀察、微生境筆記、天氣或個人想法…"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="note-tags-input"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              標籤（以逗號或空格分隔，選填）
            </label>
            <input
              id="note-tags-input"
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              placeholder="例如：夜行, 溪澗, 雨後"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
            />
          </div>

          {statusMessage && (
            <p className="rounded-lg bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent-primary)]">
              {statusMessage}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting || (!title.trim() && !content.trim())}
            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[var(--accent-primary-hover)] disabled:opacity-50 dark:text-[#0c1210]"
          >
            <Plus className="h-4 w-4" />
            {submitting ? '處理中…' : editingId ? '儲存修改' : '儲存筆記'}
          </button>
        </form>
      </section>

      {/* Right: Saved Notes List */}
      <section className="space-y-3 lg:col-span-7">
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                isUnlocked
                  ? (['all', 'general', 'spot', 'species'] as const)
                  : (['all', 'general', 'spot'] as const)
              ).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setFilterType(tab)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    filterType === tab
                      ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  {tab === 'all' ? '全部筆記' : TARGET_LABEL[tab]}
                </button>
              ))}
            </div>

            {visibleNotes.length > 0 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      'hk_bioatlas_notes.md',
                      serializeNotesToMarkdown(visibleNotes),
                      'text/markdown;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  <FileText className="h-3.5 w-3.5" /> 匯出 MD
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      'hk_bioatlas_notes.json',
                      JSON.stringify(visibleNotes, null, 2),
                      'application/json;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                >
                  <Download className="h-3.5 w-3.5" /> 匯出 JSON
                </button>
              </div>
            )}
          </div>

          <div className="relative mt-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜尋筆記標題、內容、景點或標籤…"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
        </div>

        {visibleNotes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-surface)] py-14 text-center text-xs text-[var(--text-muted)]">
            暫時未有符合條件嘅筆記。你可以喺左邊記錄行程、景點心得或隨手筆記。
          </div>
        ) : (
          <div className="space-y-3">
            {visibleNotes.map((note) => (
              <article
                key={note.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-[var(--bg-muted)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                        {TARGET_LABEL[note.targetType]}
                      </span>
                      {note.targetType === 'spot' && note.targetLabel && (
                        <button
                          type="button"
                          onClick={() =>
                            note.targetId && onJumpToSpot?.(note.targetId)
                          }
                          className="inline-flex items-center gap-1 rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-primary)] hover:underline"
                        >
                          <MapPin className="h-3 w-3" /> {note.targetLabel}
                        </button>
                      )}
                      {note.targetType === 'species' &&
                        isUnlocked &&
                        note.targetLabel && (
                          <button
                            type="button"
                            onClick={() =>
                              note.targetId &&
                              onOpenCuratedSpecies?.(note.targetId)
                            }
                            className="inline-flex items-center gap-1 rounded bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--accent-primary)] hover:underline"
                          >
                            <Sparkles className="h-3 w-3" /> {note.targetLabel}
                          </button>
                        )}
                      <span className="font-mono-sci text-[10px] text-[var(--text-muted)]">
                        {note.updatedAt.slice(0, 16).replace('T', ' ')}
                      </span>
                    </div>
                    <h3 className="mt-1.5 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                      {note.title}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleStartEdit(note)}
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                      aria-label={`編輯筆記 ${note.title}`}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note.id)}
                      className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      aria-label={`刪除筆記 ${note.title}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {note.content && (
                  <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-[var(--text-secondary)]">
                    {note.content}
                  </p>
                )}

                {note.tags.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {note.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-0.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[10px] text-[var(--text-muted)]"
                      >
                        <Tag className="h-2.5 w-2.5" /> {tag}
                      </span>
                    ))}
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
