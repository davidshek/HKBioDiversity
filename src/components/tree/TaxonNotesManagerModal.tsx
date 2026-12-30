import { useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  CheckSquare,
  Download,
  FileText,
  KeyRound,
  NotebookPen,
  Search,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  filterTaxonNotesByKeys,
  mergePersonalTaxonNotesWithStats,
  parseImportedTaxonNotesJson,
  searchPersonalTaxonNotes,
  serializeTaxonNotesToJson,
  serializeTaxonNotesToMarkdown,
  type TaxonNotesMergeMode,
} from '../../services/taxonNotesStorage';
import type {
  PersonalTaxonNote,
  PersonalTaxonNotesMap,
  TreeTaxonRank,
} from '../../types/biodiversity';

interface TaxonNotesManagerModalProps {
  notesMap: PersonalTaxonNotesMap;
  onClose: () => void;
  onJumpToNode: (nodeKey: string) => void;
  onReplaceNotesMap: (next: PersonalTaxonNotesMap) => void;
  onDeleteNote: (nodeKey: string) => void;
}

const RANK_LABELS: Record<'all' | TreeTaxonRank, string> = {
  all: '全部層級',
  kingdom: '界',
  phylum: '門',
  class: '綱',
  order: '目',
  family: '科',
  genus: '屬',
};

function triggerDownload(filename: string, body: string, mime: string) {
  const blob = new Blob([body], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function TaxonNotesManagerModal({
  notesMap,
  onClose,
  onJumpToNode,
  onReplaceNotesMap,
  onDeleteNote,
}: TaxonNotesManagerModalProps) {
  const [query, setQuery] = useState('');
  const [rankFilter, setRankFilter] = useState<'all' | TreeTaxonRank>('all');
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(() => new Set());
  const [mergeMode, setMergeMode] = useState<TaxonNotesMergeMode>('smart_merge');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const totalCount = Object.keys(notesMap).length;

  const filteredNotes = useMemo(
    () => searchPersonalTaxonNotes(notesMap, query, rankFilter),
    [notesMap, query, rankFilter]
  );

  const selectedValidKeys = useMemo(
    () => Array.from(selectedKeys).filter((k) => Boolean(notesMap[k])),
    [selectedKeys, notesMap]
  );

  function toggleSelect(key: string) {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function handleSelectAllVisible() {
    if (
      filteredNotes.length > 0 &&
      filteredNotes.every((n) => selectedKeys.has(n.nodeKey))
    ) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(filteredNotes.map((n) => n.nodeKey)));
    }
  }

  function handleExport(format: 'json' | 'md', subsetKeys?: string[]) {
    const targetMap =
      subsetKeys && subsetKeys.length > 0
        ? filterTaxonNotesByKeys(notesMap, subsetKeys)
        : notesMap;
    const count = Object.keys(targetMap).length;
    if (count === 0) return;

    const stamp = new Date().toISOString().slice(0, 10);
    const suffix = subsetKeys && subsetKeys.length > 0 ? `-partial-${count}` : '-all';
    if (format === 'json') {
      triggerDownload(
        `hk-bioatlas-taxon-notes${suffix}-${stamp}.json`,
        serializeTaxonNotesToJson(targetMap),
        'application/json;charset=utf-8'
      );
      setStatusMessage(`已匯出 ${count} 筆分類筆記（JSON）。`);
    } else {
      triggerDownload(
        `hk-bioatlas-taxon-notes${suffix}-${stamp}.md`,
        serializeTaxonNotesToMarkdown(targetMap),
        'text/markdown;charset=utf-8'
      );
      setStatusMessage(`已匯出 ${count} 筆分類筆記（Markdown）。`);
    }
  }

  function handleExportSingle(note: PersonalTaxonNote, format: 'json' | 'md') {
    const safeName = (note.scientificName || note.zhName || 'taxon')
      .replace(/[\\/:*?"<>|\s]+/g, '_')
      .slice(0, 32);
    const sub = filterTaxonNotesByKeys(notesMap, [note.nodeKey]);
    if (format === 'json') {
      triggerDownload(
        `taxon-note-${safeName}.json`,
        serializeTaxonNotesToJson(sub),
        'application/json;charset=utf-8'
      );
      setStatusMessage(`已單獨匯出「${note.zhName || note.scientificName}」筆記 (JSON)。`);
    } else {
      triggerDownload(
        `taxon-note-${safeName}.md`,
        serializeTaxonNotesToMarkdown(sub),
        'text/markdown;charset=utf-8'
      );
      setStatusMessage(`已單獨匯出「${note.zhName || note.scientificName}」筆記 (MD)。`);
    }
  }

  async function handleImportMultipleFiles(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    try {
      let runningMap = notesMap;
      let totalAdded = 0;
      let totalMerged = 0;
      let totalSkipped = 0;

      for (const file of files) {
        const text = await file.text();
        const parsed = parseImportedTaxonNotesJson(text);
        const res = mergePersonalTaxonNotesWithStats(
          runningMap,
          parsed,
          mergeMode
        );
        runningMap = res.map;
        totalAdded += res.addedCount;
        totalMerged += res.mergedCount;
        totalSkipped += res.skippedCount;
      }

      onReplaceNotesMap(runningMap);
      setStatusMessage(
        `已整合 ${files.length} 個檔案：新增 ${totalAdded} 個節點、合併更新 ${totalMerged} 個既有節點${totalSkipped > 0 ? `（略過 ${totalSkipped}）` : ''}。`
      );
    } catch (err) {
      setStatusMessage(
        err instanceof Error
          ? `匯入失敗：${err.message}`
          : '匯入分類筆記 JSON 失敗，請檢查檔案格式。'
      );
    } finally {
      e.target.value = '';
    }
  }

  return (
    <div
      className="fixed inset-0 z-[1180] flex items-center justify-center bg-black/55 p-2 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="分類筆記庫（搜尋、導出與分次整合）"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <NotebookPen className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
            <div className="min-w-0">
              <h2 className="truncate font-serif-editorial text-base font-bold text-[var(--text-primary)] sm:text-lg">
                分類筆記庫（共 {totalCount} 個節點）
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                全文搜尋所有界／門／綱／目／科／屬筆記與自訂檢索表，支援一次導出或勾選分次整合
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉分類筆記庫"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Export & Multi-file Smart Import Toolbar */}
        <div className="space-y-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Export controls */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={totalCount === 0}
                onClick={() =>
                  handleExport(
                    'json',
                    selectedValidKeys.length > 0 ? selectedValidKeys : undefined
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-semibold text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:text-[var(--accent-primary)] disabled:opacity-45"
              >
                <Download className="h-3.5 w-3.5" />
                {selectedValidKeys.length > 0
                  ? `導出已選 (${selectedValidKeys.length}) JSON`
                  : '一次導出全部 JSON'}
              </button>
              <button
                type="button"
                disabled={totalCount === 0}
                onClick={() =>
                  handleExport(
                    'md',
                    selectedValidKeys.length > 0 ? selectedValidKeys : undefined
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] disabled:opacity-45"
              >
                <FileText className="h-3.5 w-3.5" />
                {selectedValidKeys.length > 0
                  ? `導出已選 (${selectedValidKeys.length}) MD`
                  : '導出 MD'}
              </button>
            </div>

            {/* Import controls with merge mode selector */}
            <div className="flex flex-wrap items-center gap-1.5">
              <select
                aria-label="分次匯入整合模式"
                value={mergeMode}
                onChange={(e) =>
                  setMergeMode(e.target.value as TaxonNotesMergeMode)
                }
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-[11px] font-medium text-[var(--text-primary)]"
              >
                <option value="smart_merge">智慧合併追加（不覆蓋舊內容）</option>
                <option value="prefer_newer">同節點以較新版更新</option>
                <option value="only_new">僅補入未有筆記的節點</option>
              </select>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1.5 font-semibold text-white hover:opacity-95 dark:text-[#0c1210]"
              >
                <Upload className="h-3.5 w-3.5" /> 分次匯入整合 (可多選)
              </button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".json,application/json"
                onChange={handleImportMultipleFiles}
                className="hidden"
              />
            </div>
          </div>

          {statusMessage && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)] px-3 py-1.5 text-[11px] font-medium text-[var(--accent-primary)]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                {statusMessage}
              </span>
              <button
                type="button"
                onClick={() => setStatusMessage(null)}
                className="underline"
              >
                關閉
              </button>
            </div>
          )}

          {/* Search & Rank Filter */}
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="快速搜尋分類筆記：科屬中英名、摘要、辨識特徵、檢索表或出處…"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              {(
                ['all', 'kingdom', 'phylum', 'class', 'order', 'family', 'genus'] as const
              ).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRankFilter(r)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                    rankFilter === r
                      ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                  }`}
                >
                  {RANK_LABELS[r]}
                </button>
              ))}
            </div>
          </div>

          {filteredNotes.length > 0 && (
            <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
              <button
                type="button"
                onClick={handleSelectAllVisible}
                className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
              >
                {filteredNotes.every((n) => selectedKeys.has(n.nodeKey)) ? (
                  <>
                    <CheckSquare className="h-3.5 w-3.5" /> 取消全選目前顯示 ({filteredNotes.length})
                  </>
                ) : (
                  <>
                    <Square className="h-3.5 w-3.5" /> 勾選目前顯示作分次導出 ({filteredNotes.length})
                  </>
                )}
              </button>
              {selectedValidKeys.length > 0 && (
                <span>已選 {selectedValidKeys.length} 筆</span>
              )}
            </div>
          )}
        </div>

        {/* Notes List */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-2.5">
          {filteredNotes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--border-strong)] py-14 text-center text-xs text-[var(--text-muted)]">
              {totalCount === 0
                ? '暫時未有任何分類筆記。你可於生命樹任意節點按「新增分類筆記」，或直接按上方「分次匯入整合」還原備份。'
                : '找不到符合條件的分類筆記。'}
            </div>
          ) : (
            filteredNotes.map((note) => {
              const checked = selectedKeys.has(note.nodeKey);
              const keyCount = note.keys?.length ?? 0;
              return (
                <article
                  key={note.nodeKey}
                  className={`rounded-xl border p-3 transition-colors ${
                    checked
                      ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => toggleSelect(note.nodeKey)}
                        aria-label={`勾選 ${note.zhName || note.scientificName}`}
                        className="mt-0.5 shrink-0 text-[var(--accent-primary)]"
                      >
                        {checked ? (
                          <CheckSquare className="h-4 w-4" />
                        ) : (
                          <Square className="h-4 w-4 text-[var(--text-muted)]" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                            {RANK_LABELS[note.rank]}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onJumpToNode(note.nodeKey);
                            }}
                            className="inline-flex items-center gap-1 text-left font-serif-editorial text-sm font-bold text-[var(--accent-primary)] hover:underline"
                          >
                            {note.zhName || note.scientificName}
                            <ArrowUpRight className="h-3.5 w-3.5 shrink-0" />
                          </button>
                          <span className="font-mono-sci text-[11px] italic text-[var(--text-muted)]">
                            {note.scientificName}
                          </span>
                          {keyCount > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-indigo-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                              <KeyRound className="h-2.5 w-2.5" /> 自訂檢索表 ×{keyCount}
                            </span>
                          )}
                        </div>
                        {note.summary && (
                          <p className="mt-1 line-clamp-2 whitespace-pre-wrap text-xs text-[var(--text-secondary)]">
                            {note.summary}
                          </p>
                        )}
                        {note.diagnosticTraits.length > 0 && (
                          <p className="mt-1 truncate text-[11px] text-[var(--text-muted)]">
                            要點：{note.diagnosticTraits.join(' · ')}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleExportSingle(note, 'json')}
                        title="單獨匯出此節點筆記 (JSON)"
                        aria-label={`單獨匯出 ${note.zhName || note.scientificName}`}
                        className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--accent-primary)]"
                      >
                        <Download className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(note.nodeKey)}
                        title="刪除此分類筆記"
                        aria-label={`刪除 ${note.zhName || note.scientificName} 筆記`}
                        className="rounded-md p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
