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
import { SpeciesAudioSection } from '../common/SpeciesAudioSection';
import { isVocalSpeciesTaxon } from '../../services/soundRecordings';

interface SpeciesCompareViewProps {
  speciesList: Species[];
  classicPairs: ClassicComparisonPair[];
  leftId: string;
  rightId: string;
  activeDragonflyVsId?: string | null;
  onSelectDragonflyVs?: (vsId: string | null) => void;
  onChangePair: (leftId: string, rightId: string) => void;
  onOpenDetail: (speciesId: string) => void;
  onOpenOfficialSpecies?: (item: OfficialChecklistSpecies) => void;
}

export function SpeciesCompareView({
  speciesList,
  classicPairs,
  leftId,
  rightId,
  activeDragonflyVsId = null,
  onSelectDragonflyVs,
  onChangePair,
  onOpenDetail,
  onOpenOfficialSpecies,
}: SpeciesCompareViewProps) {
  const [dragonflyGuide, setDragonflyGuide] =
    useState<DragonflyGuideBundle | null>(null);
  const [presetQuery, setPresetQuery] = useState('');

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

  const filteredClassicPairs = useMemo(() => {
    const q = presetQuery.trim().toLowerCase();
    if (!q) return classicPairs;
    return classicPairs.filter((pair) =>
      `${pair.title} ${pair.subtitle}`.toLowerCase().includes(q)
    );
  }, [classicPairs, presetQuery]);

  const filteredDragonflyVs = useMemo(() => {
    if (!dragonflyGuide) return [];
    const q = presetQuery.trim().toLowerCase();
    if (!q) return dragonflyGuide.comparisons;
    return dragonflyGuide.comparisons.filter((cmp) =>
      `${cmp.title} ${cmp.entries.map((e) => `${e.zhName} ${e.scientificName || ''} ${e.traits.join(' ')}`).join(' ')}`
        .toLowerCase()
        .includes(q)
    );
  }, [dragonflyGuide, presetQuery]);

  const activeDragonflyVs = useMemo(() => {
    if (!activeDragonflyVsId || !dragonflyGuide) return null;
    return (
      dragonflyGuide.comparisons.find((c) => c.id === activeDragonflyVsId) ??
      null
    );
  }, [activeDragonflyVsId, dragonflyGuide]);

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
      {/* Unified Preset Pairs (Curated Classic HK Pairs + HK Dragonfly VS Pairs) */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
              <GitCompare className="h-5 w-5 text-[var(--accent-primary)]" />
              相似物種辨識對比
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              點選經典易混淆對比組或香港蜻蜓 vs 專組，亦可透過下方選單自由配對任何兩個精選物種。
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                value={presetQuery}
                onChange={(e) => setPresetQuery(e.target.value)}
                placeholder="篩選對比組（中文／學名／特徵）…"
                aria-label="篩選相似種對比組"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)]"
              />
            </div>
            {!activeDragonflyVs && (
              <button
                type="button"
                onClick={() => onChangePair(right.id, left.id)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" /> 左右互換
              </button>
            )}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {filteredClassicPairs.map((pair) => {
            const isSelected =
              !activeDragonflyVs &&
              ((pair.leftId === left.id && pair.rightId === right.id) ||
                (pair.leftId === right.id && pair.rightId === left.id));
            return (
              <button
                key={pair.id}
                type="button"
                onClick={() => {
                  onSelectDragonflyVs?.(null);
                  onChangePair(pair.leftId, pair.rightId);
                }}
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

          {filteredDragonflyVs.map((cmp) => {
            const isSelected = activeDragonflyVs?.id === cmp.id;
            return (
              <button
                key={cmp.id}
                type="button"
                onClick={() => onSelectDragonflyVs?.(cmp.id)}
                className={`rounded-lg border p-2.5 text-left transition-all ${
                  isSelected
                    ? 'border-amber-500 bg-amber-500/12 ring-1 ring-amber-500/40'
                    : 'border-amber-500/25 bg-[var(--bg-elevated)] hover:border-amber-500/60'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                    <Bug className="h-3 w-3" /> 蜻蜓 vs
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)]">
                    {cmp.entries.length} 種
                  </span>
                </div>
                <p className="mt-1 text-xs font-bold text-[var(--text-primary)]">
                  {cmp.title}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-[var(--text-muted)]">
                  hkdragonfly.com 辨識重點
                </p>
              </button>
            );
          })}
        </div>

        {filteredClassicPairs.length === 0 &&
          filteredDragonflyVs.length === 0 && (
            <p className="mt-3 rounded-lg bg-[var(--bg-muted)]/60 p-3 text-center text-xs text-[var(--text-muted)]">
              找不到符合「{presetQuery}」的對比組。
            </p>
          )}

        {/* Free Selector (switches back to curated 2-species comparison) */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] pt-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="compare-left"
              className="mb-1 block text-xs font-semibold text-[var(--text-muted)]"
            >
              精選自由配對 · 物種 A（左）
            </label>
            <select
              id="compare-left"
              value={left.id}
              onChange={(e) => {
                onSelectDragonflyVs?.(null);
                onChangePair(e.target.value, right.id);
              }}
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
              精選自由配對 · 物種 B（右）
            </label>
            <select
              id="compare-right"
              value={right.id}
              onChange={(e) => {
                onSelectDragonflyVs?.(null);
                onChangePair(left.id, e.target.value);
              }}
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

      {activeDragonflyVs && dragonflyGuide ? (
        /* Focused Single HK Dragonfly VS Comparison Stage */
        <section
          aria-label="香港蜻蜓易混淆種對比焦點"
          className="rounded-xl border border-amber-500/40 bg-[var(--bg-surface)] p-5 shadow-xs space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                  <Bug className="h-3.5 w-3.5" /> 香港蜻蜓相似種對比
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">
                  共 {activeDragonflyVs.entries.length} 種對照
                </span>
              </div>
              <h3 className="mt-1.5 font-serif-editorial text-xl font-bold text-[var(--text-primary)]">
                {activeDragonflyVs.title}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                資料來源：香港蜻蜓（hkdragonfly.com）· {dragonflyGuide.copyright}。點擊任一蜻蜓名稱可開啟完整圖鑑檔案。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <a
                href={activeDragonflyVs.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
              >
                原頁 <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => onSelectDragonflyVs?.(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
              >
                返回精選對比
              </button>
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-4 ${
              activeDragonflyVs.entries.length >= 3
                ? 'md:grid-cols-3'
                : 'md:grid-cols-2'
            }`}
          >
            {activeDragonflyVs.entries.map((entry, idx) => {
              const profile = findDragonflyProfile(
                dragonflyGuide,
                entry.scientificName || entry.zhName,
                entry.zhName
              );
              const sciName = entry.scientificName || profile?.scientificName;
              return (
                <article
                  key={`${activeDragonflyVs.id}-${idx}`}
                  className="flex flex-col rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenDragonflyEntry(sciName || entry.zhName)
                        }
                        className="font-serif-editorial text-lg font-bold text-[var(--accent-primary)] hover:underline text-left"
                      >
                        {entry.zhName}
                      </button>
                      {sciName && (
                        <p className="font-mono-sci text-xs italic text-[var(--text-muted)]">
                          {sciName}
                          {profile?.familyZh ? ` · ${profile.familyZh}` : ''}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenDragonflyEntry(sciName || entry.zhName)
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--accent-primary)] hover:bg-[var(--accent-soft)] shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5" /> 詳情
                    </button>
                  </div>

                  {profile &&
                    (profile.bodyLength ||
                      profile.flightSeason ||
                      profile.habitat) && (
                      <dl className="mt-2.5 grid grid-cols-1 gap-1.5 rounded-lg bg-[var(--bg-surface)] p-2.5 text-xs">
                        {profile.bodyLength && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-[var(--text-muted)]">體長</dt>
                            <dd className="font-medium text-[var(--text-primary)]">
                              {profile.bodyLength}
                            </dd>
                          </div>
                        )}
                        {profile.flightSeason && (
                          <div className="flex justify-between gap-2">
                            <dt className="text-[var(--text-muted)]">飛行季節</dt>
                            <dd className="font-medium text-[var(--text-primary)]">
                              {profile.flightSeason}
                            </dd>
                          </div>
                        )}
                        {profile.habitat && (
                          <div className="flex justify-between gap-2">
                            <dt className="shrink-0 text-[var(--text-muted)]">
                              生境
                            </dt>
                            <dd className="text-right font-medium text-[var(--text-primary)]">
                              {profile.habitat}
                            </dd>
                          </div>
                        )}
                      </dl>
                    )}

                  <div className="mt-3 flex-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                      辨識重點
                    </p>
                    <ul className="mt-1.5 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-[var(--text-primary)]">
                      {entry.traits.map((tr, ti) => (
                        <li key={ti}>{tr}</li>
                      ))}
                    </ul>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : (
        <>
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

      {/* Side-by-side Vocalization Comparison (shown when either species is vocal) */}
      {(isVocalSpeciesTaxon({ taxonGroup: left.taxonGroup }) ||
        isVocalSpeciesTaxon({ taxonGroup: right.taxonGroup })) && (
        <section
          aria-label="並列叫聲對比試聽"
          className="grid grid-cols-1 gap-4 md:grid-cols-2"
        >
          <div>
            {isVocalSpeciesTaxon({ taxonGroup: left.taxonGroup }) ? (
              <SpeciesAudioSection
                scientificName={left.scientificName}
                zhName={left.zhName}
                inatTaxonId={left.inatTaxonId}
                taxonomy={{ taxonGroup: left.taxonGroup }}
                compact
              />
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center text-xs text-[var(--text-muted)]">
                {left.zhName} 非發聲類群
              </div>
            )}
          </div>
          <div>
            {isVocalSpeciesTaxon({ taxonGroup: right.taxonGroup }) ? (
              <SpeciesAudioSection
                scientificName={right.scientificName}
                zhName={right.zhName}
                inatTaxonId={right.inatTaxonId}
                taxonomy={{ taxonGroup: right.taxonGroup }}
                compact
              />
            ) : (
              <div className="rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center text-xs text-[var(--text-muted)]">
                {right.zhName} 非發聲類群
              </div>
            )}
          </div>
        </section>
      )}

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
        </>
      )}
    </div>
  );
}
