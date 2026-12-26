import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bug,
  ExternalLink,
  Eye,
  GitCompare,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  ACTIVITY_META,
  HABITAT_META,
  MONTH_LABELS,
} from '../../data/constants';
import {
  buildOfficialRecordForDragonflyProfile,
  findDragonflyProfile,
  loadAllOfficialAnimalia,
  loadDragonflyGuide,
} from '../../services/officialChecklist';
import type {
  ClassicComparisonPair,
  DragonflyGuideBundle,
  OfficialChecklistSpecies,
  Species,
} from '../../types/biodiversity';
import {
  IucnBadge,
  LegalBadge,
  SeasonMiniStrip,
  TaxonBadge,
  VerifiedPhotoBox,
} from '../common/Badges';

interface SpeciesCompareViewProps {
  speciesList: Species[];
  classicPairs: ClassicComparisonPair[];
  leftId: string;
  rightId: string;
  onChangePair: (leftId: string, rightId: string) => void;
  onOpenDetail: (speciesId: string) => void;
  onOpenOfficialSpecies?: (item: OfficialChecklistSpecies) => void;
}

export function SpeciesCompareView({
  speciesList,
  classicPairs,
  leftId,
  rightId,
  onChangePair,
  onOpenDetail,
  onOpenOfficialSpecies,
}: SpeciesCompareViewProps) {
  const [dragonflyGuide, setDragonflyGuide] =
    useState<DragonflyGuideBundle | null>(null);
  const [vsQuery, setVsQuery] = useState('');

  useEffect(() => {
    let cancelled = false;
    loadDragonflyGuide()
      .then((bundle) => {
        if (!cancelled) setDragonflyGuide(bundle);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredDragonflyVs = useMemo(() => {
    if (!dragonflyGuide) return [];
    const q = vsQuery.trim().toLowerCase();
    if (!q) return dragonflyGuide.comparisons;
    return dragonflyGuide.comparisons.filter((cmp) =>
      `${cmp.title} ${cmp.entries.map((e) => `${e.zhName} ${e.scientificName || ''} ${e.traits.join(' ')}`).join(' ')}`
        .toLowerCase()
        .includes(q)
    );
  }, [dragonflyGuide, vsQuery]);

  async function handleOpenDragonflyEntry(zhOrSci: string) {
    if (!onOpenOfficialSpecies || !dragonflyGuide) return;
    const profile = findDragonflyProfile(dragonflyGuide, zhOrSci, zhOrSci);
    try {
      const all = await loadAllOfficialAnimalia();
      const hit = all.find(
        (m) =>
          (profile?.afcdSpeciesId && m.id === profile.afcdSpeciesId) ||
          (profile &&
            m.scientificName.toLowerCase() ===
              profile.scientificName.toLowerCase()) ||
          m.zhName === zhOrSci
      );
      if (hit) {
        onOpenOfficialSpecies(hit);
        return;
      }
    } catch {
      // fallback below
    }
    if (profile) {
      onOpenOfficialSpecies(buildOfficialRecordForDragonflyProfile(profile));
    }
  }
  const left = useMemo(
    () => speciesList.find((s) => s.id === leftId) ?? speciesList[0],
    [speciesList, leftId]
  );
  const right = useMemo(
    () => speciesList.find((s) => s.id === rightId) ?? speciesList[1],
    [speciesList, rightId]
  );

  // Check if a curated trait comparison exists in either direction
  const curatedComparison = useMemo(() => {
    const forward = left.similarSpecies.find((s) => s.speciesId === right.id);
    if (forward) {
      return {
        summary: forward.summary,
        rows: forward.comparisons.map((c) => ({
          trait: c.trait,
          leftVal: c.selfValue,
          rightVal: c.otherValue,
        })),
      };
    }
    const reverse = right.similarSpecies.find((s) => s.speciesId === left.id);
    if (reverse) {
      return {
        summary: reverse.summary,
        rows: reverse.comparisons.map((c) => ({
          trait: c.trait,
          leftVal: c.otherValue,
          rightVal: c.selfValue,
        })),
      };
    }
    return null;
  }, [left, right]);

  return (
    <div className="space-y-5">
      {/* Preset Classic HK Pairs */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
              <GitCompare className="h-5 w-5 text-[var(--accent-primary)]" />
              相似物種辨識對比
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              點選香港自然觀察最經典易混淆對比組，或自由揀選任何兩個物種作形態與生態對照。
            </p>
          </div>
          <button
            type="button"
            onClick={() => onChangePair(right.id, left.id)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" /> 左右互換
          </button>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {classicPairs.map((pair) => {
            const isSelected =
              (pair.leftId === left.id && pair.rightId === right.id) ||
              (pair.leftId === right.id && pair.rightId === left.id);
            return (
              <button
                key={pair.id}
                type="button"
                onClick={() => onChangePair(pair.leftId, pair.rightId)}
                className={`rounded-lg border p-2.5 text-left transition-all ${
                  isSelected
                    ? 'border-[var(--accent-primary)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] hover:border-[var(--border-strong)]'
                }`}
              >
                <p className="text-xs font-bold text-[var(--text-primary)]">
                  {pair.title}
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                  {pair.subtitle}
                </p>
              </button>
            );
          })}
        </div>

        {/* Free Selector */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="compare-left"
              className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
            >
              物種 A（左）
            </label>
            <select
              id="compare-left"
              value={left.id}
              onChange={(e) => onChangePair(e.target.value, right.id)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              {speciesList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.zhName} — {s.scientificName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label
              htmlFor="compare-right"
              className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
            >
              物種 B（右）
            </label>
            <select
              id="compare-right"
              value={right.id}
              onChange={(e) => onChangePair(left.id, e.target.value)}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
            >
              {speciesList.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.zhName} — {s.scientificName}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* Side-by-side Photo & Identity Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[left, right].map((sp, idx) => (
          <article
            key={`${sp.id}-${idx}`}
            className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs"
          >
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--text-secondary)]">
                    {idx === 0 ? '物種 A' : '物種 B'}
                  </span>
                  <TaxonBadge taxon={sp.taxonGroup} />
                  <IucnBadge status={sp.iucnStatus} compact />
                </div>
                <h3 className="mt-1.5 font-serif-editorial text-xl font-bold text-[var(--text-primary)]">
                  {sp.zhName}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  {sp.enName} ·{' '}
                  <span className="font-mono-sci italic">
                    {sp.scientificName}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenDetail(sp.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] shrink-0"
              >
                <Eye className="h-3.5 w-3.5" /> 詳情
              </button>
            </div>

            <VerifiedPhotoBox
              photo={sp.referencePhoto}
              alt={`${sp.zhName} (${sp.scientificName})`}
              aspectClass="aspect-[4/3]"
              showFullCredit
            />

            <div className="mt-3 flex flex-wrap gap-1.5">
              <LegalBadge labels={sp.hkProtection} />
            </div>
          </article>
        ))}
      </div>

      {/* Curated Diagnostic Contrast Table (when available) */}
      {curatedComparison && (
        <section className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-5 shadow-xs">
          <div className="flex items-start gap-2">
            <Sparkles className="mt-0.5 h-5 w-5 text-[var(--accent-primary)] shrink-0" />
            <div>
              <h3 className="font-serif-editorial text-base font-bold text-[var(--text-primary)]">
                重點形態辨識對照表
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {curatedComparison.summary}
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-muted)]/60">
                  <th className="w-1/5 px-3 py-2.5 font-semibold text-[var(--text-secondary)]">
                    辨識維度
                  </th>
                  <th className="w-2/5 px-3 py-2.5 font-bold text-[var(--text-primary)]">
                    {left.zhName}
                  </th>
                  <th className="w-2/5 px-3 py-2.5 font-bold text-[var(--text-primary)]">
                    {right.zhName}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {curatedComparison.rows.map((row) => (
                  <tr key={row.trait} className="align-top">
                    <td className="px-3 py-3 font-semibold text-[var(--accent-primary)]">
                      {row.trait}
                    </td>
                    <td className="px-3 py-3 leading-relaxed text-[var(--text-primary)]">
                      {row.leftVal}
                    </td>
                    <td className="px-3 py-3 leading-relaxed text-[var(--text-primary)]">
                      {row.rightVal}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Structured General Comparison Matrix */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <h3 className="mb-3 font-serif-editorial text-base font-bold text-[var(--text-primary)]">
          生態與分類規格總覽對照
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[var(--border-strong)] bg-[var(--bg-muted)]/60">
                <th className="w-1/5 px-3 py-2 font-semibold text-[var(--text-secondary)]">
                  項目
                </th>
                <th className="w-2/5 px-3 py-2 font-bold text-[var(--text-primary)]">
                  {left.zhName}
                </th>
                <th className="w-2/5 px-3 py-2 font-bold text-[var(--text-primary)]">
                  {right.zhName}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-[var(--text-muted)]">
                  科別／學名
                </td>
                <td className="px-3 py-2.5">
                  {left.familyZh} ·{' '}
                  <span className="font-mono-sci italic">
                    {left.scientificName}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  {right.familyZh} ·{' '}
                  <span className="font-mono-sci italic">
                    {right.scientificName}
                  </span>
                </td>
              </tr>
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-[var(--text-muted)]">
                  參考體型
                </td>
                <td className="px-3 py-2.5">{left.sizeRange}</td>
                <td className="px-3 py-2.5">{right.sizeRange}</td>
              </tr>
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-[var(--text-muted)]">
                  活動時段
                </td>
                <td className="px-3 py-2.5">
                  {ACTIVITY_META[left.activityPeriod].zh}
                </td>
                <td className="px-3 py-2.5">
                  {ACTIVITY_META[right.activityPeriod].zh}
                </td>
              </tr>
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-[var(--text-muted)]">
                  主要生境
                </td>
                <td className="px-3 py-2.5">
                  {left.habitats.map((h) => HABITAT_META[h].zh).join('、')}
                </td>
                <td className="px-3 py-2.5">
                  {right.habitats.map((h) => HABITAT_META[h].zh).join('、')}
                </td>
              </tr>
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-[var(--text-muted)]">
                  香港活躍季節
                </td>
                <td className="px-3 py-2.5 space-y-1.5">
                  <SeasonMiniStrip activeMonths={left.activeMonths} />
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {left.activeMonths.map((m) => MONTH_LABELS[m - 1]).join('、')}
                  </p>
                </td>
                <td className="px-3 py-2.5 space-y-1.5">
                  <SeasonMiniStrip activeMonths={right.activeMonths} />
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {right.activeMonths
                      .map((m) => MONTH_LABELS[m - 1])
                      .join('、')}
                  </p>
                </td>
              </tr>
              <tr className="align-top">
                <td className="px-3 py-2.5 font-medium text-[var(--text-muted)]">
                  全部診斷特徵
                </td>
                <td className="px-3 py-2.5">
                  <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                    {left.diagnosticTraits.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </td>
                <td className="px-3 py-2.5">
                  <ul className="list-disc space-y-1 pl-4 text-xs text-[var(--text-secondary)]">
                    {right.diagnosticTraits.map((t, i) => (
                      <li key={i}>{t}</li>
                    ))}
                  </ul>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      {/* HK Dragonfly (hkdragonfly.com) VS Confusing Species Comparisons */}
      {dragonflyGuide && dragonflyGuide.comparisons.length > 0 && (
        <section
          aria-label="香港蜻蜓易混淆種對比專區"
          className="rounded-xl border border-amber-500/35 bg-[var(--bg-surface)] p-4 shadow-xs space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
                <Bug className="h-5 w-5 text-amber-500" />
                香港蜻蜓易混淆種對比（vs 專區 · {dragonflyGuide.comparisons.length} 組）
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                資料來源：香港蜻蜓（hkdragonfly.com）· {dragonflyGuide.copyright}。點擊任一蜻蜓名稱可直接開啟詳細檔案。
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                value={vsQuery}
                onChange={(e) => setVsQuery(e.target.value)}
                placeholder="篩選蜻蜓對比組（中／學名／特徵）…"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {filteredDragonflyVs.map((cmp) => (
              <article
                key={cmp.id}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5"
              >
                <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2">
                  <h4 className="text-sm font-bold text-[var(--text-primary)]">
                    {cmp.title}
                  </h4>
                  <a
                    href={cmp.sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline shrink-0"
                  >
                    原頁 <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {cmp.entries.map((entry, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenDragonflyEntry(
                            entry.scientificName || entry.zhName
                          )
                        }
                        className="font-bold text-[var(--accent-primary)] hover:underline text-left"
                      >
                        {entry.zhName}
                      </button>
                      {entry.scientificName && (
                        <p className="font-mono-sci text-[10px] italic text-[var(--text-muted)]">
                          {entry.scientificName}
                        </p>
                      )}
                      <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                        {entry.traits.map((tr, ti) => (
                          <li key={ti}>{tr}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
