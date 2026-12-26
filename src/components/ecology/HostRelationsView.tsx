import { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookText,
  Bug,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Package,
  Search,
  ShieldAlert,
  Sprout,
  X,
} from 'lucide-react';
import {
  loadInsectReferences,
  loadOtherHostRelations,
  loadPlantHosts,
  loadTaxonomyIndex,
} from '../../services/officialChecklist';
import type {
  EcologyJumpRequest,
  HostCategory,
  HostRelationRecord,
  InsectReferenceRecord,
  TaxonomyIndex,
} from '../../types/biodiversity';

type SubTab = HostCategory | 'references';
const PAGE_SIZE = 60;

interface HostRelationsViewProps {
  onOpenInsectDetail?: (row: HostRelationRecord) => void;
  jumpRequest?: EcologyJumpRequest | null;
  onConsumeJump?: () => void;
}

export function HostRelationsView({
  onOpenInsectDetail,
  jumpRequest,
  onConsumeJump,
}: HostRelationsViewProps) {
  const [subTab, setSubTab] = useState<SubTab>('plant');
  const [taxIndex, setTaxIndex] = useState<TaxonomyIndex | null>(null);
  const [plantHosts, setPlantHosts] = useState<HostRelationRecord[] | null>(
    null
  );
  const [otherHosts, setOtherHosts] = useState<Record<
    Exclude<HostCategory, 'plant'>,
    HostRelationRecord[]
  > | null>(null);
  const [references, setReferences] = useState<InsectReferenceRecord[] | null>(
    null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [jumpBanner, setJumpBanner] = useState<string | null>(null);
  const [page, setPage] = useState(1);

  useEffect(() => {
    if (!jumpRequest) return;
    setSubTab(jumpRequest.tab);
    setQuery(jumpRequest.query);
    setJumpBanner(jumpRequest.label || jumpRequest.query);
    setPage(1);
    onConsumeJump?.();
  }, [jumpRequest, onConsumeJump]);

  useEffect(() => {
    loadTaxonomyIndex()
      .then(setTaxIndex)
      .catch(() => {});
  }, []);

  // Lazy-load only the active Part II / References shard
  useEffect(() => {
    let cancelled = false;
    setError(null);
    setPage(1);

    async function ensureLoaded() {
      if (subTab === 'plant' && !plantHosts) {
        setLoading(true);
        try {
          const data = await loadPlantHosts();
          if (!cancelled) setPlantHosts(data);
        } catch (err) {
          if (!cancelled)
            setError(err instanceof Error ? err.message : '載入失敗');
        } finally {
          if (!cancelled) setLoading(false);
        }
      } else if (
        (subTab === 'stored' ||
          subTab === 'enemies' ||
          subTab === 'vertebrates') &&
        !otherHosts
      ) {
        setLoading(true);
        try {
          const data = await loadOtherHostRelations();
          if (!cancelled) setOtherHosts(data);
        } catch (err) {
          if (!cancelled)
            setError(err instanceof Error ? err.message : '載入失敗');
        } finally {
          if (!cancelled) setLoading(false);
        }
      } else if (subTab === 'references' && !references) {
        setLoading(true);
        try {
          const data = await loadInsectReferences();
          if (!cancelled) setReferences(data);
        } catch (err) {
          if (!cancelled)
            setError(err instanceof Error ? err.message : '載入失敗');
        } finally {
          if (!cancelled) setLoading(false);
        }
      }
    }

    ensureLoaded();
    return () => {
      cancelled = true;
    };
  }, [subTab, plantHosts, otherHosts, references]);

  const activeHostRows = useMemo<HostRelationRecord[]>(() => {
    if (subTab === 'plant') return plantHosts ?? [];
    if (subTab === 'stored') return otherHosts?.stored ?? [];
    if (subTab === 'enemies') return otherHosts?.enemies ?? [];
    if (subTab === 'vertebrates') return otherHosts?.vertebrates ?? [];
    return [];
  }, [subTab, plantHosts, otherHosts]);

  const filteredHosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeHostRows;
    return activeHostRows.filter((r) =>
      `${r.hostName} ${r.hostZhName || ''} ${r.hostOrder || ''} ${r.hostOrderZh || ''} ${r.hostFamily} ${r.hostFamilyZh || ''} ${r.hostGenus || ''} ${r.hostGenusZh || ''} ${r.hostCommonName} ${r.orderCode} ${r.insectFamily} ${r.insectFamilyZh || ''} ${r.insectGenus || ''} ${r.insectGenusZh || ''} ${r.insectScientificName} ${r.insectCommonName} ${r.insectZhName || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [activeHostRows, query]);

  const filteredRefs = useMemo(() => {
    const list = references ?? [];
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter((r) => r.citation.toLowerCase().includes(q));
  }, [references, query]);

  useEffect(() => {
    setPage(1);
  }, [query]);

  const totalCount =
    subTab === 'references' ? filteredRefs.length : filteredHosts.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const sliceStart = (page - 1) * PAGE_SIZE;

  const tabs: Array<{
    id: SubTab;
    label: string;
    count?: number;
    icon: typeof Sprout;
  }> = [
    {
      id: 'plant',
      label: '寄主植物與植食性昆蟲',
      count: taxIndex?.sources.insectsPdf.part2Counts.plant,
      icon: Sprout,
    },
    {
      id: 'enemies',
      label: '天敵與共棲無脊椎動物',
      count: taxIndex?.sources.insectsPdf.part2Counts.enemies,
      icon: Bug,
    },
    {
      id: 'stored',
      label: '倉儲物品與害蟲',
      count: taxIndex?.sources.insectsPdf.part2Counts.stored,
      icon: Package,
    },
    {
      id: 'vertebrates',
      label: '脊椎動物寄生／醫學昆蟲',
      count: taxIndex?.sources.insectsPdf.part2Counts.vertebrates,
      icon: ShieldAlert,
    },
    {
      id: 'references',
      label: '全冊文獻參考',
      count: taxIndex?.sources.insectsPdf.referencesCount,
      icon: BookText,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header & Sub-Tabs */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <h2 className="font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
          《香港昆蟲名錄 第二版》寄主生態關係與全冊文獻檢索
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
          完整收錄劉紹基（2025）漁護署《香港昆蟲名錄 第二版》（ISBN 978-988-70800-0-8）Part II 四大生態關係附錄（保留全部三名亞種學名）與全冊 1,400 條參考文獻。點擊任一關聯昆蟲即可開啟物種詳情頁。
        </p>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{t.label}</span>
                {typeof t.count === 'number' && (
                  <span className="font-mono-sci text-[10px] opacity-85">
                    ({t.count.toLocaleString()})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Searchable Table for Part II & References */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (!e.target.value) setJumpBanner(null);
              }}
              placeholder={
                subTab === 'references'
                  ? '搜尋作者、年份、期刊或文獻標題…'
                  : '搜尋寄主中／英／學名、植物目科屬（如 相思子屬、豆目、桑科、Ficus）或關聯昆蟲中／英／學名…'
              }
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </div>
          <span className="font-mono-sci text-xs text-[var(--text-muted)]">
            符合 {totalCount.toLocaleString()} 筆
          </span>
        </div>

        {jumpBanner && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--accent-soft)] px-3.5 py-2 text-xs text-[var(--accent-primary)]">
            <span>
              已由物種詳情頁聯動篩選：<strong>{jumpBanner}</strong>
            </span>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setJumpBanner(null);
              }}
              className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-primary)]/30 bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-medium hover:bg-[var(--bg-muted)]"
            >
              <X className="h-3 w-3" /> 清除篩選
            </button>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-14 text-sm text-[var(--text-muted)]">
            <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" />
            正在按需載入資料分片…
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-500/30 bg-[var(--danger-soft)] p-6 text-center text-sm text-[var(--danger)]">
            {error}
          </div>
        ) : subTab === 'references' ? (
          <ol className="space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs leading-relaxed">
            {filteredRefs
              .slice(sliceStart, sliceStart + PAGE_SIZE)
              .map((ref) => (
                <li
                  key={ref.index}
                  className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                >
                  <div>
                    <span className="mr-2 font-mono-sci font-semibold text-[var(--accent-primary)]">
                      #{ref.index}
                    </span>
                    <span className="text-[var(--text-primary)]">
                      {ref.citation}
                    </span>
                  </div>
                  <span className="shrink-0 font-mono-sci text-[10px] text-[var(--text-muted)]">
                    P.{ref.pdfPage}
                  </span>
                </li>
              ))}
          </ol>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-xs">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-muted)]/70">
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                    寄主 / 宿主
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                    寄主科別 / 備註
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                    目 / 科
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                    關聯昆蟲學名與俗名
                  </th>
                  <th className="px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                    頁碼
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredHosts
                  .slice(sliceStart, sliceStart + PAGE_SIZE)
                  .map((row, idx) => (
                    <tr
                      key={`${row.pdfPage}-${idx}`}
                      className="hover:bg-[var(--bg-elevated)]"
                    >
                      <td className="px-3 py-2 font-medium text-[var(--text-primary)]">
                        {row.hostZhName && (
                          <span className="mr-1.5 font-semibold text-emerald-700 dark:text-emerald-400">
                            {row.hostZhName}
                          </span>
                        )}
                        <span className="italic">{row.hostName}</span>
                      </td>
                      <td className="px-3 py-2 text-[var(--text-secondary)]">
                        {row.hostOrderZh && (
                          <span className="mr-1 rounded bg-[var(--bg-muted)] px-1 py-0.5 text-[10px] text-[var(--text-muted)]">
                            {row.hostOrderZh}
                          </span>
                        )}
                        {row.hostFamilyZh && (
                          <span className="mr-1 font-medium text-[var(--text-primary)]">
                            {row.hostFamilyZh}
                          </span>
                        )}
                        {row.hostFamily}
                        {row.hostCommonName ? ` · ${row.hostCommonName}` : ''}
                      </td>
                      <td className="px-3 py-2 text-[11px] text-[var(--text-muted)]">
                        <span className="font-mono-sci">
                          {row.orderCode ? `[${row.orderCode}] ` : ''}
                        </span>
                        {row.insectFamilyZh && (
                          <span className="mr-1 font-medium text-[var(--text-secondary)]">
                            {row.insectFamilyZh}
                          </span>
                        )}
                        <span className="font-mono-sci">{row.insectFamily}</span>
                      </td>
                      <td className="px-3 py-2 text-[var(--text-primary)]">
                        {onOpenInsectDetail ? (
                          <button
                            type="button"
                            onClick={() => onOpenInsectDetail(row)}
                            className="group inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-left transition-colors hover:text-[var(--accent-primary)]"
                            aria-label={`查看 ${row.insectZhName || row.insectScientificName} 物種詳情`}
                          >
                            {row.insectZhName && (
                              <span className="font-semibold text-[var(--accent-primary)] underline-offset-2 group-hover:underline">
                                {row.insectZhName}
                              </span>
                            )}
                            <span className="font-mono-sci italic underline-offset-2 group-hover:underline">
                              {row.insectScientificName}
                            </span>
                            {row.insectCommonName ? (
                              <span className="text-[11px] text-[var(--text-muted)]">
                                ({row.insectCommonName})
                              </span>
                            ) : null}
                            <ArrowUpRight className="h-3 w-3 shrink-0 text-[var(--text-muted)] opacity-70 group-hover:text-[var(--accent-primary)] group-hover:opacity-100" />
                          </button>
                        ) : (
                          <>
                            {row.insectZhName && (
                              <span className="mr-1.5 font-semibold text-[var(--accent-primary)]">
                                {row.insectZhName}
                              </span>
                            )}
                            <span className="font-mono-sci italic">
                              {row.insectScientificName}
                            </span>
                            {row.insectCommonName ? (
                              <span className="ml-1.5 text-[11px] text-[var(--text-muted)]">
                                ({row.insectCommonName})
                              </span>
                            ) : null}
                          </>
                        )}
                      </td>
                      <td className="px-3 py-2 font-mono-sci text-[11px] text-[var(--text-muted)]">
                        P.{row.pdfPage}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}

        {totalCount > PAGE_SIZE && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 text-xs">
            <span className="text-[var(--text-muted)]">
              第 <strong className="text-[var(--text-primary)]">{page}</strong> /{' '}
              {totalPages} 頁（共 {totalCount.toLocaleString()} 筆）
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" /> 上一頁
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] disabled:opacity-40"
              >
                下一頁 <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
