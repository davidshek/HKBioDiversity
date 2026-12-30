import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Compass,
  Eye,
  EyeOff,
  History,
  Layers,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  findEntryInTrip,
  type UpsertTripSpeciesInput,
} from '../../services/fieldTripStorage';
import { RECENT_CATEGORY_LABELS } from '../../services/recentSpeciesStorage';
import type {
  FieldTrip,
  RecentSpeciesCategory,
  RecentSpeciesRecord,
} from '../../types/biodiversity';

interface RecentSpeciesModalProps {
  records: RecentSpeciesRecord[];
  activeTrip: FieldTrip | null;
  onClose: () => void;
  onOpenRecentSpecies: (record: RecentSpeciesRecord) => void;
  onTogglePin: (key: string) => void;
  onRemoveRecent: (key: string) => void;
  onClearUnpinned: () => void;
  onQuickAddToActiveTrip?: (payload: UpsertTripSpeciesInput) => void;
}

type FilterOption = 'all' | 'pinned' | RecentSpeciesCategory;

const FILTER_TABS: Array<{ id: FilterOption; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'pinned', label: '★ 釘選重點' },
  { id: 'birds', label: '鳥類' },
  { id: 'lepidoptera', label: '蝶／蛾' },
  { id: 'odonata', label: '蜻蜓' },
  { id: 'spiders', label: '蜘蛛' },
  { id: 'herps', label: '兩棲／爬行' },
  { id: 'plants', label: '植物' },
  { id: 'other', label: '其他' },
];

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diffMs) || diffMs < 60_000) return '剛剛';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins} 分鐘前`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} 小時前`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} 日前`;
  return iso.slice(0, 10);
}

export function RecentSpeciesModal({
  records,
  activeTrip,
  onClose,
  onOpenRecentSpecies,
  onTogglePin,
  onRemoveRecent,
  onClearUnpinned,
  onQuickAddToActiveTrip,
}: RecentSpeciesModalProps) {
  const [mode, setMode] = useState<'list' | 'flashcard'>('list');
  const [filter, setFilter] = useState<FilterOption>('all');
  const [query, setQuery] = useState('');

  // Flashcard review state
  const [quizDirection, setQuizDirection] = useState<'sciToZh' | 'zhToSci'>(
    'sciToZh'
  );
  const [cardIndex, setCardIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);

  const filteredRecords = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.filter((r) => {
      if (filter === 'pinned' && !r.pinned) return false;
      if (filter !== 'all' && filter !== 'pinned' && r.taxonCategory !== filter) {
        return false;
      }
      if (q) {
        const hay = `${r.zhName} ${r.twName ?? ''} ${r.enName ?? ''} ${r.scientificName} ${r.familyZh ?? ''} ${r.family ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [records, filter, query]);

  const unpinnedCount = useMemo(
    () => records.filter((r) => !r.pinned).length,
    [records]
  );

  // Keep flashcard index valid when filter changes
  useEffect(() => {
    setCardIndex(0);
    setRevealed(false);
  }, [filter, query, mode]);

  const currentCard =
    filteredRecords.length > 0
      ? filteredRecords[Math.min(cardIndex, filteredRecords.length - 1)]
      : null;

  // Keyboard shortcuts in flashcard mode (Left / Right / Space / Escape)
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (mode !== 'flashcard' || filteredRecords.length === 0) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        setCardIndex((i) => (i + 1) % filteredRecords.length);
        setRevealed(false);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCardIndex(
          (i) => (i - 1 + filteredRecords.length) % filteredRecords.length
        );
        setRevealed(false);
      } else if (e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'BUTTON') {
          e.preventDefault();
          setRevealed((r) => !r);
        }
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, filteredRecords.length, onClose]);

  function handleQuickAdd(rec: RecentSpeciesRecord) {
    if (!activeTrip || !onQuickAddToActiveTrip) return;
    onQuickAddToActiveTrip({
      scientificName: rec.scientificName,
      zhName: rec.zhName,
      enName: rec.enName,
      twName: rec.twName,
      curatedSpeciesId: rec.curatedSpeciesId,
      officialSnapshot: rec.officialSnapshot,
      taxonGroupLabel: RECENT_CATEGORY_LABELS[rec.taxonCategory],
      orderZh: rec.orderZh,
      family: rec.family,
      familyZh: rec.familyZh,
      count: 1,
      method: 'seen',
    });
  }

  return (
    <div
      className="fixed inset-0 z-[1150] flex items-center justify-center bg-black/55 p-2 sm:p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="近期瀏覽物種與快速溫習"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-page)] shadow-2xl">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-[var(--accent-primary)]" />
            <div>
              <h2 className="font-serif-editorial text-base font-bold text-[var(--text-primary)] sm:text-lg">
                近期瀏覽與快速溫習
              </h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                自動記低最近睇過嘅物種（共 {records.length} 種）· 點擊即開完整檔案
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setMode('list')}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  mode === 'list'
                    ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                近期清單
              </button>
              <button
                type="button"
                onClick={() => setMode('flashcard')}
                className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                  mode === 'flashcard'
                    ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                快速翻睇溫習
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉近期瀏覽視窗"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Filter Bar */}
        <div className="space-y-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 px-4 py-2.5">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {FILTER_TABS.map((tab) => {
              const count =
                tab.id === 'all'
                  ? records.length
                  : tab.id === 'pinned'
                    ? records.filter((r) => r.pinned).length
                    : records.filter((r) => r.taxonCategory === tab.id).length;
              if (tab.id !== 'all' && tab.id !== 'pinned' && count === 0) {
                return null;
              }
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  {tab.label} ({count})
                </button>
              );
            })}
          </div>

          {mode === 'list' && records.length > 0 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="篩選最近睇過嘅物種中文名、台灣名、學名或科名…"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)]"
              />
            </div>
          )}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {filteredRecords.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] py-14 text-center text-xs text-[var(--text-muted)]">
              <History className="mb-2 h-7 w-7 opacity-40" />
              <p className="font-semibold text-[var(--text-secondary)]">
                {records.length === 0
                  ? '暫時未有最近瀏覽記錄'
                  : '目前篩選條件下沒有符合的物種'}
              </p>
              <p className="mt-1">
                喺物種名錄、生命樹、生態地圖或文獻點開任何物種詳情，都會自動記低方便溫習。
              </p>
            </div>
          ) : mode === 'list' ? (
            <div className="space-y-2">
              {filteredRecords.map((rec) => {
                const inActiveTrip = Boolean(
                  activeTrip && findEntryInTrip(activeTrip, rec.scientificName)
                );
                return (
                  <article
                    key={rec.key}
                    className="flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 transition-colors hover:border-[var(--accent-primary)]/45"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenRecentSpecies(rec);
                      }}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      {rec.thumbnailUrl ? (
                        <img
                          src={rec.thumbnailUrl}
                          alt={rec.zhName}
                          className="h-11 w-11 shrink-0 rounded-lg object-cover border border-[var(--border-subtle)]"
                          loading="lazy"
                        />
                      ) : (
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-muted)]">
                          <Layers className="h-4 w-4 opacity-60" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                            {rec.zhName}
                          </span>
                          {rec.twName && rec.twName !== rec.zhName && (
                            <span className="rounded bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-medium text-amber-800 dark:text-amber-300">
                              台：{rec.twName}
                            </span>
                          )}
                          <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] text-[var(--text-muted)]">
                            {RECENT_CATEGORY_LABELS[rec.taxonCategory]}
                          </span>
                        </div>
                        <p className="truncate font-mono-sci text-[11px] italic text-[var(--text-secondary)]">
                          {rec.scientificName}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-[var(--text-muted)]">
                          {rec.familyZh && <span>{rec.familyZh}</span>}
                          <span>睇過 {rec.viewCount} 次</span>
                          <span>· {formatRelativeTime(rec.lastViewedAt)}</span>
                        </p>
                      </div>
                    </button>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onTogglePin(rec.key)}
                        aria-label={rec.pinned ? '取消釘選重點溫習' : '釘選重點溫習'}
                        title={rec.pinned ? '取消釘選重點溫習' : '釘選重點溫習'}
                        className={`rounded-lg p-1.5 transition-colors ${
                          rec.pinned
                            ? 'bg-amber-500/15 text-amber-500'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-amber-500'
                        }`}
                      >
                        <Star
                          className={`h-4 w-4 ${rec.pinned ? 'fill-current' : ''}`}
                        />
                      </button>

                      {activeTrip && onQuickAddToActiveTrip && (
                        <button
                          type="button"
                          onClick={() => handleQuickAdd(rec)}
                          title={
                            inActiveTrip
                              ? `已在行程「${activeTrip.title}」內`
                              : `一鍵加入進行中行程「${activeTrip.title}」`
                          }
                          className={`inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-semibold ${
                            inActiveTrip
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--accent-primary)] hover:bg-[var(--accent-soft)]'
                          }`}
                        >
                          {inActiveTrip ? (
                            <>
                              <Check className="h-3 w-3" /> 行程
                            </>
                          ) : (
                            <>
                              <Plus className="h-3 w-3" /> 行程
                            </>
                          )}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => onRemoveRecent(rec.key)}
                        aria-label={`移除 ${rec.zhName}`}
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--danger-soft)] hover:text-[var(--danger)]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : currentCard ? (
            /* Flashcard Quick Review Mode */
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-mono-sci font-semibold text-[var(--accent-primary)]">
                  第 {Math.min(cardIndex + 1, filteredRecords.length)} /{' '}
                  {filteredRecords.length} 種
                </span>
                <div className="inline-flex rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setQuizDirection('sciToZh');
                      setRevealed(false);
                    }}
                    className={`rounded px-2 py-1 font-medium ${
                      quizDirection === 'sciToZh'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    睇學名估中文名
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuizDirection('zhToSci');
                      setRevealed(false);
                    }}
                    className={`rounded px-2 py-1 font-medium ${
                      quizDirection === 'zhToSci'
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] font-semibold'
                        : 'text-[var(--text-muted)]'
                    }`}
                  >
                    睇中文名估學名
                  </button>
                </div>
              </div>

              {/* Flashcard Surface */}
              <div
                onClick={() => setRevealed((r) => !r)}
                className="cursor-pointer rounded-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] p-6 text-center shadow-sm transition-all hover:border-[var(--accent-primary)]/50"
              >
                <div className="flex items-center justify-center gap-2 text-[11px] text-[var(--text-muted)]">
                  <span className="rounded-full bg-[var(--bg-muted)] px-2.5 py-0.5 font-medium">
                    {RECENT_CATEGORY_LABELS[currentCard.taxonCategory]}
                  </span>
                  {currentCard.familyZh && (
                    <span>
                      {currentCard.familyZh}
                      {currentCard.family ? ` (${currentCard.family})` : ''}
                    </span>
                  )}
                </div>

                {currentCard.thumbnailUrl && (
                  <img
                    src={currentCard.thumbnailUrl}
                    alt="溫習縮圖"
                    className="mx-auto mt-4 h-36 w-52 rounded-xl object-cover border border-[var(--border-subtle)]"
                  />
                )}

                <div className="mt-4">
                  {quizDirection === 'sciToZh' ? (
                    <>
                      <p className="font-mono-sci text-xl font-bold italic text-[var(--text-primary)] sm:text-2xl">
                        {currentCard.scientificName}
                      </p>
                      {currentCard.enName && (
                        <p className="mt-1 text-xs text-[var(--text-muted)]">
                          {currentCard.enName}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <p className="font-serif-editorial text-2xl font-bold text-[var(--text-primary)] sm:text-3xl">
                        {currentCard.zhName}
                      </p>
                      {currentCard.twName &&
                        currentCard.twName !== currentCard.zhName && (
                          <p className="mt-1 text-xs text-amber-700 dark:text-amber-300">
                            台灣名：{currentCard.twName}
                          </p>
                        )}
                    </>
                  )}
                </div>

                {/* Answer Area */}
                <div className="mt-5 border-t border-dashed border-[var(--border-subtle)] pt-4">
                  {revealed ? (
                    <div className="space-y-1.5">
                      {quizDirection === 'sciToZh' ? (
                        <>
                          <p className="font-serif-editorial text-2xl font-bold text-[var(--accent-primary)]">
                            {currentCard.zhName}
                          </p>
                          {currentCard.twName && (
                            <p className="text-xs font-medium text-amber-700 dark:text-amber-300">
                              台灣名：{currentCard.twName}
                            </p>
                          )}
                        </>
                      ) : (
                        <>
                          <p className="font-mono-sci text-lg font-bold italic text-[var(--accent-primary)]">
                            {currentCard.scientificName}
                          </p>
                          {currentCard.enName && (
                            <p className="text-xs text-[var(--text-secondary)]">
                              {currentCard.enName}
                            </p>
                          )}
                        </>
                      )}
                      {(currentCard.orderZh || currentCard.familyZh) && (
                        <p className="text-xs text-[var(--text-muted)]">
                          分類：
                          {[currentCard.orderZh, currentCard.familyZh]
                            .filter(Boolean)
                            .join(' › ')}
                        </p>
                      )}
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setRevealed(true);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-4 py-2 text-xs font-semibold text-[var(--accent-primary)]"
                    >
                      <Eye className="h-4 w-4" /> 點擊顯示答案
                    </button>
                  )}
                </div>
              </div>

              {/* Flashcard Controls */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setCardIndex(
                        (i) =>
                          (i - 1 + filteredRecords.length) %
                          filteredRecords.length
                      );
                      setRevealed(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                  >
                    <ChevronLeft className="h-4 w-4" /> 上一種
                  </button>
                  <button
                    type="button"
                    onClick={() => setRevealed((r) => !r)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
                  >
                    {revealed ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> 隱藏
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" /> 顯示答案
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardIndex((i) => (i + 1) % filteredRecords.length);
                      setRevealed(false);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-muted)]"
                  >
                    下一種 <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTogglePin(currentCard.key)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                      currentCard.pinned
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    <Star
                      className={`h-3.5 w-3.5 ${currentCard.pinned ? 'fill-current' : ''}`}
                    />
                    {currentCard.pinned ? '已釘選' : '釘選'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenRecentSpecies(currentCard);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white dark:text-[#0c1210]"
                  >
                    完整檔案 <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer */}
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] text-[11px] text-[var(--text-muted)]">
          <div className="flex items-center gap-1.5">
            {activeTrip ? (
              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                <Compass className="h-3.5 w-3.5" /> 進行中行程：{activeTrip.title}
              </span>
            ) : (
              <span>已釘選物種永久保留，未釘選最多自動記最近 60 種</span>
            )}
          </div>
          {unpinnedCount > 0 && (
            <button
              type="button"
              onClick={onClearUnpinned}
              className="text-[11px] font-medium text-red-600 hover:underline dark:text-red-400"
            >
              清除未釘選紀錄 ({unpinnedCount})
            </button>
          )}
        </footer>
      </div>
    </div>
  );
}
