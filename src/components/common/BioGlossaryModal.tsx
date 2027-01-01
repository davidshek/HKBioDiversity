import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Download,
  Loader2,
  Microscope,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BIO_GLOSSARY_CATEGORY_META,
  BUILTIN_BIO_GLOSSARY,
  type BioGlossaryCategory,
  type BioGlossaryTerm,
} from '../../data/bioGlossary';
import {
  addCustomGlossaryTerm,
  buildGlossaryExportJson,
  buildSpiderBookGlossaryTerms,
  importAndMergeCustomGlossaryJson,
  loadCustomGlossaryTerms,
  removeCustomGlossaryTerm,
  searchBioGlossary,
} from '../../services/glossaryStorage';
import {
  extractMorphologyMatrixFromTexts,
  MORPHOLOGY_CLADE_LABELS,
  type MorphologyClade,
  type MorphologyDescriptorSummary,
  type MorphologyPartSummary,
  type MorphologyTextItem,
} from '../../services/morphologyMatrix';
import {
  loadCnBirdsIndex,
  loadCnButterflyMonographs,
  loadCnOdonataClassics,
  loadCnSpidersIndex,
  loadDragonflyBooksIndex,
  loadHkButterflyNotes,
  loadHkuOdonataLarvaeIndex,
  loadHkuReptilesIndex,
  loadSpiderBooksIndex,
  loadWorldBirdMonographs,
} from '../../services/officialChecklist';

export interface BioGlossaryModalProps {
  initialTab?: 'dictionary' | 'morphology';
  initialQuery?: string;
  initialCategory?: BioGlossaryCategory | 'all';
  initialClade?: MorphologyClade;
  onClose: () => void;
}

const ALL_CATEGORIES: Array<BioGlossaryCategory | 'all' | 'custom'> = [
  'all',
  'birds',
  'odonata',
  'butterflies',
  'spiders',
  'reptiles',
  'general',
  'custom',
];

const ALL_CLADES: MorphologyClade[] = [
  'birds',
  'odonata',
  'butterflies',
  'spiders',
  'reptiles',
];

export function BioGlossaryModal({
  initialTab = 'dictionary',
  initialQuery = '',
  initialCategory = 'all',
  initialClade = 'birds',
  onClose,
}: BioGlossaryModalProps) {
  const [activeTab, setActiveTab] = useState<'dictionary' | 'morphology'>(initialTab);
  const [query, setQuery] = useState(initialQuery);
  const [category, setCategory] = useState<BioGlossaryCategory | 'all' | 'custom'>(
    initialCategory
  );
  const [customTerms, setCustomTerms] = useState<BioGlossaryTerm[]>(() =>
    loadCustomGlossaryTerms()
  );
  const [spiderTerms, setSpiderTerms] = useState<BioGlossaryTerm[]>([]);
  const [loadingSpiderTerms, setLoadingSpiderTerms] = useState(false);

  // Add custom term form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newEn, setNewEn] = useState('');
  const [newZh, setNewZh] = useState('');
  const [newAbbr, setNewAbbr] = useState('');
  const [newCategory, setNewCategory] = useState<BioGlossaryCategory>('odonata');
  const [newPartGroup, setNewPartGroup] = useState('');
  const [newDef, setNewDef] = useState('');
  const [newSource, setNewSource] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

  // Morphology tab state
  const [clade, setClade] = useState<MorphologyClade>(initialClade);
  const [matrixCache, setMatrixCache] = useState<
    Partial<Record<MorphologyClade, { parts: MorphologyPartSummary[]; corpusCount: number }>>
  >({});
  const [loadingMatrix, setLoadingMatrix] = useState(false);
  const [selectedDescriptorKey, setSelectedDescriptorKey] = useState<string | null>(null);

  // Escape key closes modal cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Lazily merge the 181 Spider Families of the World glossary entries
  useEffect(() => {
    let cancelled = false;
    setLoadingSpiderTerms(true);
    loadSpiderBooksIndex()
      .then((bundle) => {
        if (!cancelled) {
          setSpiderTerms(buildSpiderBookGlossaryTerms(bundle));
        }
      })
      .catch(() => {
        // Offline or vault locked — curated built-in dictionary remains fully functional
      })
      .finally(() => {
        if (!cancelled) setLoadingSpiderTerms(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load real monograph descriptions on demand for the selected clade in Morphology tab
  useEffect(() => {
    if (activeTab !== 'morphology') return;
    if (matrixCache[clade]) return;
    let cancelled = false;
    setLoadingMatrix(true);

    async function buildCladeCorpus(target: MorphologyClade): Promise<MorphologyTextItem[]> {
      const items: MorphologyTextItem[] = [];
      if (target === 'birds') {
        const [world, cnBirds] = await Promise.all([
          loadWorldBirdMonographs().catch(() => null),
          loadCnBirdsIndex().catch(() => null),
        ]);
        if (world) {
          for (const fam of Object.values(world.winklerFamiliesByName || {})) {
            const text = [fam.description, fam.habitat, fam.food, fam.breeding]
              .filter(Boolean)
              .join(' ');
            if (text) {
              items.push({
                taxonName: fam.family,
                taxonNameZh: fam.enName,
                rank: 'family',
                sourceLabel: 'Bird Families of the World (Winkler et al., 2015)',
                text,
              });
            }
          }
          for (const fam of Object.values(world.elphickFamiliesByName || {})) {
            if (fam.summary) {
              items.push({
                taxonName: fam.family,
                rank: 'family',
                sourceLabel: `The Handbook of Bird Families (Elphick, 2014) P.${fam.bookPage}`,
                text: fam.summary,
              });
            }
          }
        }
        if (cnBirds) {
          for (const list of Object.values(cnBirds.hkscFamiliesByName || {})) {
            for (const fam of list) {
              if (fam.descriptionZh) {
                items.push({
                  taxonName: fam.family,
                  taxonNameZh: fam.zhName,
                  rank: 'family',
                  sourceLabel: `《中國香港及華南鳥類野外手冊》(2006) P.${fam.bookPage}`,
                  text: fam.descriptionZh,
                });
              }
            }
          }
        }
      } else if (target === 'odonata') {
        const [hku, dfBooks, classics] = await Promise.all([
          loadHkuOdonataLarvaeIndex().catch(() => null),
          loadDragonflyBooksIndex().catch(() => null),
          loadCnOdonataClassics().catch(() => null),
        ]);
        if (hku) {
          for (const acc of hku.accounts || []) {
            const text = [acc.appearanceEn, acc.habitatEn, acc.remarksEn]
              .filter(Boolean)
              .join(' ');
            if (text) {
              items.push({
                taxonName: acc.scientificName,
                taxonNameZh: acc.zhName || acc.enName,
                rank: 'species',
                sourceLabel: `HKU 香港蜻蜓稚蟲圖鑑 (${acc.family})`,
                text,
              });
            }
          }
        }
        if (dfBooks) {
          for (const acc of Object.values(dfBooks.bySci || {})) {
            const text = [
              acc.book2004?.summaryZh,
              acc.book2004?.summaryEn,
              acc.book1995?.descriptionMale,
              acc.book1995?.descriptionFemale,
              acc.book1995?.intro,
            ]
              .filter(Boolean)
              .join(' ');
            if (text) {
              items.push({
                taxonName: acc.canonicalSciName,
                taxonNameZh: acc.zhName,
                rank: 'species',
                sourceLabel: '《香港蜻蜓圖鑑》(AFCD 2004) / Wilson (1995)',
                text,
              });
            }
          }
        }
        if (classics) {
          for (const acc of (classics.accounts || []).slice(0, 260)) {
            if (acc.descriptionZh) {
              items.push({
                taxonName: acc.scientificName,
                taxonNameZh: acc.zhName,
                rank: 'species',
                sourceLabel: `${acc.bookTitleZh} P.${acc.bookPage}`,
                text: acc.descriptionZh,
              });
            }
          }
        }
      } else if (target === 'butterflies') {
        const [gpNotes, buttMono] = await Promise.all([
          loadHkButterflyNotes().catch(() => null),
          loadCnButterflyMonographs().catch(() => null),
        ]);
        if (gpNotes) {
          for (const fams of Object.values(gpNotes.familiesByModern || {})) {
            for (const f of fams) {
              const text = (f.traits || []).join(' ');
              if (text) {
                items.push({
                  taxonName: f.modernFamily,
                  taxonNameZh: f.traditionalFamilyZh,
                  rank: 'family',
                  sourceLabel: `綠色力量《香港蝴蝶普查員筆記》(2022) P.${f.page}`,
                  text,
                });
              }
            }
          }
          for (const list of Object.values(gpNotes.speciesBySci || {})) {
            const sp = list[0];
            if (!sp) continue;
            const text = (sp.diagnosticBullets || []).join(' ');
            if (text) {
              items.push({
                taxonName: sp.scientificName,
                taxonNameZh: sp.zhName,
                rank: 'species',
                sourceLabel: `綠色力量筆記 (2022) P.${sp.page}`,
                text,
              });
            }
          }
        }
        if (buttMono) {
          for (const acc of (buttMono.accounts || []).slice(0, 320)) {
            if (acc.descriptionZh) {
              items.push({
                taxonName: acc.scientificName,
                taxonNameZh: acc.zhName,
                rank: 'species',
                sourceLabel: `${acc.bookTitleZh} P.${acc.bookPage}`,
                text: acc.descriptionZh,
              });
            }
          }
        }
      } else if (target === 'spiders') {
        const [sfow, cnSpi] = await Promise.all([
          loadSpiderBooksIndex().catch(() => null),
          loadCnSpidersIndex().catch(() => null),
        ]);
        if (sfow) {
          for (const fam of Object.values(sfow.byFamily || {})) {
            const text = [
              fam.diagnosticCharacters,
              ...(fam.descriptiveSections || []).map((s) => `${s.part} ${s.detail}`),
              fam.lifestyle,
            ]
              .filter(Boolean)
              .join(' ');
            if (text) {
              items.push({
                taxonName: fam.family,
                taxonNameZh: fam.zhName,
                rank: 'family',
                sourceLabel: `Spider Families of the World (2006) P.${fam.pdfPage}`,
                text,
              });
            }
          }
        }
        if (cnSpi) {
          for (const fam of Object.values(cnSpi.familiesByName || {})) {
            if (fam.descriptionZh) {
              items.push({
                taxonName: fam.family,
                taxonNameZh: fam.zhName,
                rank: 'family',
                sourceLabel: `《中國蜘蛛生態大圖鑑》(2017) P.${fam.bookPage}`,
                text: fam.descriptionZh,
              });
            }
          }
        }
      } else if (target === 'reptiles') {
        const hkuRep = await loadHkuReptilesIndex().catch(() => null);
        if (hkuRep) {
          for (const acc of hkuRep.accounts || []) {
            const text = [
              acc.venomousStatus,
              acc.descriptionEn,
              acc.habitatEn,
              acc.behaviourEn,
              acc.reproductionEn,
            ]
              .filter(Boolean)
              .join(' ');
            if (text) {
              items.push({
                taxonName: acc.scientificName,
                taxonNameZh: acc.zhName || acc.enName,
                rank: 'species',
                sourceLabel: `HKU 香港爬行動物圖鑑 (${acc.family})`,
                text,
              });
            }
          }
        }
      }
      return items;
    }

    buildCladeCorpus(clade)
      .then((corpus) => {
        if (cancelled) return;
        const parts = extractMorphologyMatrixFromTexts(clade, corpus, 16);
        setMatrixCache((prev) => ({
          ...prev,
          [clade]: { parts, corpusCount: corpus.length },
        }));
      })
      .finally(() => {
        if (!cancelled) setLoadingMatrix(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeTab, clade, matrixCache]);

  const allTerms = useMemo(
    () => [...customTerms, ...BUILTIN_BIO_GLOSSARY, ...spiderTerms],
    [customTerms, spiderTerms]
  );

  const filteredTerms = useMemo(() => {
    if (category === 'custom') {
      return searchBioGlossary(customTerms, query, 'all');
    }
    return searchBioGlossary(allTerms, query, category);
  }, [allTerms, customTerms, query, category]);

  const currentMatrix = matrixCache[clade];

  const activeDescriptor = useMemo<{
    part: MorphologyPartSummary;
    desc: MorphologyDescriptorSummary;
  } | null>(() => {
    if (!currentMatrix || !selectedDescriptorKey) return null;
    for (const part of currentMatrix.parts) {
      for (const desc of part.descriptors) {
        if (`${part.id}:${desc.id}` === selectedDescriptorKey) {
          return { part, desc };
        }
      }
    }
    return null;
  }, [currentMatrix, selectedDescriptorKey]);

  function handleAddTerm(e: React.FormEvent) {
    e.preventDefault();
    if (!newEn.trim() && !newZh.trim()) return;
    const updated = addCustomGlossaryTerm({
      en: newEn,
      zh: newZh,
      abbr: newAbbr,
      category: newCategory,
      partGroup: newPartGroup,
      definitionZh: newDef,
      source: newSource || '個人野外學習筆記',
    });
    setCustomTerms(updated);
    setNewEn('');
    setNewZh('');
    setNewAbbr('');
    setNewPartGroup('');
    setNewDef('');
    setNewSource('');
    setShowAddForm(false);
    setStatusMsg('已新增自訂專有名詞並保存於本機瀏覽器。');
  }

  function handleExportCustom() {
    const json = buildGlossaryExportJson(customTerms);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hk-bioatlas-glossary-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg(`已匯出 ${customTerms.length} 條個人自訂詞條。`);
  }

  function handleImportCustom(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const res = importAndMergeCustomGlossaryJson(String(reader.result || ''));
        setCustomTerms(res.terms);
        setStatusMsg(
          `匯入整合完成：新增 ${res.added} 條，略過重複 ${res.skipped} 條。`
        );
      } catch {
        setStatusMsg('匯入失敗：請確認檔案為有效 JSON 格式。');
      }
    };
    reader.readAsText(file, 'utf-8');
    e.target.value = '';
  }

  return (
    <div
      className="fixed inset-0 z-[1400] flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="中英自然專有名詞詞典與各部位形態形容詞總覽"
      onClick={onClose}
    >
      <div
        className="flex h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-2xl sm:h-[85dvh] sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 font-serif-editorial text-base font-bold text-[var(--text-primary)] sm:text-lg">
              <BookOpen className="h-4.5 w-4.5 shrink-0 text-[var(--accent-primary)]" />
              <span className="truncate">中英專有名詞詞典與形態形容詞</span>
            </h2>
            <p className="truncate text-[11px] text-[var(--text-muted)]">
              雙向查核專著術語（內建 {BUILTIN_BIO_GLOSSARY.length} 條雙語
              {spiderTerms.length > 0 ? ` ＋ ${spiderTerms.length} 條蜘蛛原著詞彙` : ''}
              {customTerms.length > 0 ? ` ＋ ${customTerms.length} 條自訂` : ''}）
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉詞典視窗"
            className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="flex border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 pt-2">
          <button
            type="button"
            onClick={() => setActiveTab('dictionary')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'dictionary'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            中英名詞詞典 ({allTerms.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('morphology')}
            className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
              activeTab === 'morphology'
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Microscope className="h-3.5 w-3.5" />
            各部位形態形容詞總覽
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] sm:p-4">
          {activeTab === 'dictionary' ? (
            <div className="space-y-3">
              {/* Search + Action Bar */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="搜尋英文或中文術語（如 Labium、眉紋、翅痣、篩器、tarsus…）"
                    aria-label="搜尋中英專有名詞"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-lg bg-[var(--accent-primary)] px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 dark:text-[#0c1210]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  新增詞條
                </button>
                <button
                  type="button"
                  onClick={handleExportCustom}
                  disabled={customTerms.length === 0}
                  title="匯出個人自訂詞條 JSON"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--accent-soft)] disabled:opacity-45"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">匯出</span>
                </button>
                <button
                  type="button"
                  onClick={() => importInputRef.current?.click()}
                  title="匯入整合自訂詞條 JSON"
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:bg-[var(--accent-soft)]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">匯入</span>
                </button>
                <input
                  ref={importInputRef}
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportCustom}
                />
              </div>

              {statusMsg && (
                <div className="flex items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-800 dark:text-emerald-200">
                  <span>{statusMsg}</span>
                  <button
                    type="button"
                    onClick={() => setStatusMsg(null)}
                    className="ml-2 text-[11px] underline"
                  >
                    收起
                  </button>
                </div>
              )}

              {/* Add Custom Term Inline Form */}
              {showAddForm && (
                <form
                  onSubmit={handleAddTerm}
                  className="space-y-2 rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--accent-soft)]/40 p-3"
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-[var(--text-primary)]">
                      新增個人中英專有名詞
                    </p>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="text-xs text-[var(--text-muted)] hover:underline"
                    >
                      取消
                    </button>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      value={newEn}
                      onChange={(e) => setNewEn(e.target.value)}
                      placeholder="英文名詞（例如 Premental setae）"
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newZh}
                      onChange={(e) => setNewZh(e.target.value)}
                      placeholder="中文譯名（例如 前頦剛毛）"
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                    />
                    <select
                      value={newCategory}
                      onChange={(e) =>
                        setNewCategory(e.target.value as BioGlossaryCategory)
                      }
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                    >
                      {(
                        Object.keys(BIO_GLOSSARY_CATEGORY_META) as BioGlossaryCategory[]
                      ).map((k) => (
                        <option key={k} value={k}>
                          {BIO_GLOSSARY_CATEGORY_META[k].emoji}{' '}
                          {BIO_GLOSSARY_CATEGORY_META[k].labelZh}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newAbbr}
                      onChange={(e) => setNewAbbr(e.target.value)}
                      placeholder="縮寫（選填，如 Ax / AME）"
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newPartGroup}
                      onChange={(e) => setNewPartGroup(e.target.value)}
                      placeholder="解剖部位分組（選填，如 下唇結構）"
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      value={newSource}
                      onChange={(e) => setNewSource(e.target.value)}
                      placeholder="文獻出處（例如 HKU 稚蟲圖鑑 P.1）"
                      className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <textarea
                    value={newDef}
                    onChange={(e) => setNewDef(e.target.value)}
                    rows={2}
                    placeholder="形態解釋與野外鑑別要點…"
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={!newEn.trim() && !newZh.trim()}
                      className="rounded-lg bg-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-45 dark:text-[#0c1210]"
                    >
                      儲存詞條
                    </button>
                  </div>
                </form>
              )}

              {/* Category Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5">
                {ALL_CATEGORIES.map((cat) => {
                  const active = category === cat;
                  const label =
                    cat === 'all'
                      ? `全部 (${allTerms.length})`
                      : cat === 'custom'
                        ? `⭐ 自訂 (${customTerms.length})`
                        : `${BIO_GLOSSARY_CATEGORY_META[cat].emoji} ${BIO_GLOSSARY_CATEGORY_META[cat].labelZh}`;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        active
                          ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--accent-soft)]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
                {loadingSpiderTerms && (
                  <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-muted)]">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    併入蜘蛛原著詞彙…
                  </span>
                )}
              </div>

              {/* Dictionary Cards */}
              {filteredTerms.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--text-muted)]">
                  找不到符合「{query}」的專有名詞，可點擊右上「＋ 新增詞條」自行收錄。
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredTerms.slice(0, 120).map((term) => {
                    const meta = BIO_GLOSSARY_CATEGORY_META[term.category];
                    return (
                      <div
                        key={term.id}
                        className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {term.zh && (
                                <span className="text-sm font-bold text-[var(--text-primary)]">
                                  {term.zh}
                                </span>
                              )}
                              {term.en && (
                                <span className="font-mono-sci text-xs font-semibold text-[var(--accent-primary)]">
                                  {term.en}
                                </span>
                              )}
                              {term.abbr && (
                                <span className="rounded bg-[var(--accent-soft)] px-1.5 py-0.5 font-mono-sci text-[10px] font-semibold text-[var(--accent-primary)]">
                                  {term.abbr}
                                </span>
                              )}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                              <span>
                                {meta.emoji} {meta.labelZh}
                              </span>
                              {term.partGroup && <span>· {term.partGroup}</span>}
                              {term.isCustom && (
                                <span className="rounded bg-amber-500/15 px-1.5 py-0.2 font-semibold text-amber-700 dark:text-amber-300">
                                  自訂
                                </span>
                              )}
                            </div>
                          </div>
                          {term.isCustom && (
                            <button
                              type="button"
                              onClick={() =>
                                setCustomTerms(removeCustomGlossaryTerm(term.id))
                              }
                              title="刪除此自訂詞條"
                              className="rounded p-1 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {term.definitionZh && (
                          <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                            {term.definitionZh}
                          </p>
                        )}
                        <p className="mt-1.5 text-[10px] text-[var(--text-muted)]">
                          出處：{term.source}
                        </p>
                      </div>
                    );
                  })}
                  {filteredTerms.length > 120 && (
                    <p className="py-2 text-center text-[11px] text-[var(--text-muted)]">
                      尚有 {filteredTerms.length - 120} 條結果，請輸入更精確的中英文關鍵字收窄範圍。
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3 text-xs leading-relaxed text-[var(--text-secondary)]">
                直接掃描本 App 已收錄嘅真實權威專著描述（目／科／屬／種），按<strong>解剖部位</strong>歸納常見形態形容詞與變化；點擊任何形容詞膠囊即可查看<strong>對應類群名單、原文摘錄及出處</strong>，方便系統比較學習。
              </div>

              {/* Clade Selector Pills */}
              <div className="flex flex-wrap gap-1.5">
                {ALL_CLADES.map((c) => {
                  const info = MORPHOLOGY_CLADE_LABELS[c];
                  const active = clade === c;
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => {
                        setClade(c);
                        setSelectedDescriptorKey(null);
                      }}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                          : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--accent-soft)]'
                      }`}
                    >
                      {info.emoji} {info.labelZh}
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-[var(--text-muted)]">
                資料來源：{MORPHOLOGY_CLADE_LABELS[clade].sourceHint}
                {currentMatrix ? `（已即時分析 ${currentMatrix.corpusCount} 篇專著記述）` : ''}
              </p>

              {loadingMatrix && !currentMatrix ? (
                <div className="flex items-center justify-center gap-2 py-10 text-xs text-[var(--text-muted)]">
                  <Loader2 className="h-4 w-4 animate-spin text-[var(--accent-primary)]" />
                  正在解密專著並歸納各部位形態形容詞…
                </div>
              ) : currentMatrix ? (
                <div className="space-y-3">
                  {currentMatrix.parts.map((part) => (
                    <div
                      key={part.id}
                      className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-xs font-bold text-[var(--text-primary)] sm:text-sm">
                          {part.emoji} {part.partZh}{' '}
                          <span className="font-mono-sci text-[11px] font-normal text-[var(--text-muted)]">
                            {part.partEn}
                          </span>
                        </h3>
                        <span className="rounded-full bg-[var(--accent-soft)] px-2 py-0.5 text-[10px] font-semibold text-[var(--accent-primary)]">
                          涵蓋 {part.totalMatchedTaxa} 個類群
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {part.descriptors.map((desc) => {
                          const key = `${part.id}:${desc.id}`;
                          const isSelected = selectedDescriptorKey === key;
                          return (
                            <button
                              key={desc.id}
                              type="button"
                              disabled={desc.count === 0}
                              onClick={() =>
                                setSelectedDescriptorKey(isSelected ? null : key)
                              }
                              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors disabled:opacity-40 ${
                                isSelected
                                  ? 'border-[var(--accent-primary)] bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)]'
                              }`}
                            >
                              <span>{desc.labelZh}</span>
                              <span className="font-mono-sci text-[10px] opacity-80">
                                ({desc.count})
                              </span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Expanded Reverse-Lookup Panel for the Selected Descriptor in this Part */}
                      {activeDescriptor && activeDescriptor.part.id === part.id && (
                        <div className="mt-3 space-y-2 rounded-xl border border-[var(--accent-primary)]/35 bg-[var(--bg-surface)] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-bold text-[var(--accent-primary)]">
                                {activeDescriptor.desc.labelZh} ·{' '}
                                <span className="font-mono-sci font-normal">
                                  {activeDescriptor.desc.labelEn}
                                </span>
                              </p>
                              <p className="text-[10px] text-[var(--text-muted)]">
                                專著命中 {activeDescriptor.desc.count} 個類群（顯示前{' '}
                                {activeDescriptor.desc.examples.length} 個代表原文出處）
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => setSelectedDescriptorKey(null)}
                              className="text-[11px] text-[var(--text-muted)] hover:underline"
                            >
                              收起
                            </button>
                          </div>
                          <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                            {activeDescriptor.desc.examples.map((ex, i) => (
                              <div
                                key={`${ex.taxonName}-${i}`}
                                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-1">
                                  <span className="font-semibold text-[var(--text-primary)]">
                                    {ex.taxonNameZh ? `${ex.taxonNameZh} ` : ''}
                                    <span className="font-mono-sci italic text-[var(--accent-primary)]">
                                      {ex.taxonName}
                                    </span>
                                  </span>
                                  <span className="text-[10px] text-[var(--text-muted)]">
                                    {ex.sourceLabel}
                                  </span>
                                </div>
                                <p className="mt-1 text-[11px] leading-relaxed text-[var(--text-secondary)]">
                                  {ex.snippet}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
