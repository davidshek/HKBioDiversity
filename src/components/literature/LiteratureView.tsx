import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Layers,
  Loader2,
  Search,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import {
  buildCnBirdOfficialRecord,
  buildCnDragonflyOfficialRecord,
  buildCnSpiderOfficialRecord,
  buildCollinsBirdOfficialRecord,
  buildTwButterflyOfficialRecord,
  loadAllOfficialBiodiversity,
  loadCnBirdsIndex,
  loadCnBirdsPlates,
  loadCnButterfliesIndex,
  loadCnButterfliesPlates,
  loadCnButterflyMonographs,
  loadCnDragonfliesIndex,
  loadCnDragonfliesPlates,
  loadCnOdonataClassics,
  loadCnSpidersIndex,
  loadCnSpidersPlates,
  loadCollinsBirdsBundle,
  loadDragonflyBooksFull,
  loadDragonflyBooksIndex,
  loadHkButterflyNotes,
  loadHkuOdonataLarvaeIndex,
  loadHkuOdonataLarvaePlates,
  loadHkuReptilesIndex,
  loadJidfDragonflyFull,
  loadJidfTablePlates,
  loadLiteratureFull,
  loadTwButterfliesBundle,
  loadWorldBirdMonographs,
  normalizeBinomialKey,
} from '../../services/officialChecklist';
import type {
  CnAtlasPlateItem,
  CnBirdsIndexBundle,
  CnButterfliesIndexBundle,
  CnButterflyMonographsBundle,
  CnDragonfliesIndexBundle,
  CnOdonataClassicsBundle,
  CnSpidersIndexBundle,
  CollinsBirdsBundle,
  DragonflyAnatomyDiagram,
  DragonflyBooksFullBundle,
  HkButterflyNotesBundle,
  HkuOdonataLarvaeIndexBundle,
  HkuReptilesIndexBundle,
  JidfDragonflyFullBundle,
  JidfTablePlate,
  LiteratureFullBundle,
  LiteratureIssueFull,
  LiteratureJumpRequest,
  LiteraturePageMention,
  OfficialChecklistSpecies,
  TwButterfliesBundle,
  WorldBirdMonographsBundle,
} from '../../types/biodiversity';

type LiteratureCollectionId =
  | 'hk-biodiversity'
  | 'dragonflies-1995'
  | 'dragonflies-2004'
  | 'jidf-reels'
  | 'cn-spiders-2017'
  | 'cn-dragonflies-2019'
  | 'hksc-birds'
  | 'cn-birds-2021'
  | 'collins-birds'
  | 'winkler-bird-families'
  | 'elphick-bird-families'
  | 'beaman-madge-birds'
  | 'odo-1984'
  | 'odo-2007'
  | 'cn-gomphidae'
  | 'cn-butterflies-1998'
  | 'tw-butterflies'
  | 'cn-dielei'
  | 'cn-huidie'
  | 'gp-butterfly-notes'
  | 'hku-odonata-larvae'
  | 'hku-reptiles';

type LiteratureGroupId =
  | 'general'
  | 'dragonflies'
  | 'spiders'
  | 'birds'
  | 'butterflies'
  | 'reptiles';

const COLLECTION_GROUPS: Array<{
  id: LiteratureGroupId;
  label: string;
  collections: Array<{
    id: LiteratureCollectionId;
    label: string;
    activeClass: string;
    idleClass: string;
  }>;
}> = [
  {
    id: 'general',
    label: '綜合',
    collections: [
      {
        id: 'hk-biodiversity',
        label: '《香港物種探索》第 1–28 期',
        activeClass: 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]',
        idleClass:
          'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]',
      },
    ],
  },
  {
    id: 'dragonflies',
    label: '蜻蜓 (8)',
    collections: [
      {
        id: 'dragonflies-2004',
        label: '《香港蜻蜓圖鑑》2004',
        activeClass: 'bg-amber-600 text-white',
        idleClass:
          'border border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300',
      },
      {
        id: 'dragonflies-1995',
        label: 'HK Dragonflies (1995)',
        activeClass: 'bg-amber-700 text-white',
        idleClass:
          'border border-amber-500/35 bg-amber-500/10 text-amber-800 hover:bg-amber-500/20 dark:text-amber-300',
      },
      {
        id: 'hku-odonata-larvae',
        label: 'HKU 香港蜻蜓稚蟲圖鑑',
        activeClass: 'bg-teal-600 text-white',
        idleClass:
          'border border-teal-500/35 bg-teal-500/10 text-teal-800 hover:bg-teal-500/20 dark:text-teal-300',
      },
      {
        id: 'jidf-reels',
        label: '《IDF 蜻蜓》Reels 2019–20',
        activeClass: 'bg-emerald-700 text-white',
        idleClass:
          'border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300',
      },
      {
        id: 'cn-dragonflies-2019',
        label: '《中國蜻蜓大圖鑑》上・下冊',
        activeClass: 'bg-sky-700 text-white',
        idleClass:
          'border border-sky-500/35 bg-sky-500/10 text-sky-800 hover:bg-sky-500/20 dark:text-sky-300',
      },
      {
        id: 'cn-gomphidae',
        label: '《中國春蜓分類》',
        activeClass: 'bg-teal-700 text-white',
        idleClass:
          'border border-teal-500/35 bg-teal-500/10 text-teal-800 hover:bg-teal-500/20 dark:text-teal-300',
      },
      {
        id: 'odo-2007',
        label: '《中國常見蜻蜓圖說》2007',
        activeClass: 'bg-sky-800 text-white',
        idleClass:
          'border border-sky-500/35 bg-sky-500/10 text-sky-800 hover:bg-sky-500/20 dark:text-sky-300',
      },
      {
        id: 'odo-1984',
        label: '《中國習見蜻蜓》1984',
        activeClass: 'bg-slate-700 text-white',
        idleClass:
          'border border-slate-500/35 bg-slate-500/10 text-slate-800 hover:bg-slate-500/20 dark:text-slate-300',
      },
    ],
  },
  {
    id: 'spiders',
    label: '蜘蛛',
    collections: [
      {
        id: 'cn-spiders-2017',
        label: '《中國蜘蛛生態大圖鑑》',
        activeClass: 'bg-violet-700 text-white',
        idleClass:
          'border border-violet-500/35 bg-violet-500/10 text-violet-800 hover:bg-violet-500/20 dark:text-violet-300',
      },
    ],
  },
  {
    id: 'birds',
    label: '鳥類 (6)',
    collections: [
      {
        id: 'hksc-birds',
        label: '《香港及華南鳥類野外手冊》',
        activeClass: 'bg-cyan-700 text-white',
        idleClass:
          'border border-cyan-500/35 bg-cyan-500/10 text-cyan-800 hover:bg-cyan-500/20 dark:text-cyan-300',
      },
      {
        id: 'cn-birds-2021',
        label: '《中國鳥類觀察手冊》',
        activeClass: 'bg-blue-700 text-white',
        idleClass:
          'border border-blue-500/35 bg-blue-500/10 text-blue-800 hover:bg-blue-500/20 dark:text-blue-300',
      },
      {
        id: 'collins-birds',
        label: 'Collins Birds of the World',
        activeClass: 'bg-indigo-700 text-white',
        idleClass:
          'border border-indigo-500/35 bg-indigo-500/10 text-indigo-800 hover:bg-indigo-500/20 dark:text-indigo-300',
      },
      {
        id: 'winkler-bird-families',
        label: 'Bird Families (Winkler 2015)',
        activeClass: 'bg-sky-700 text-white',
        idleClass:
          'border border-sky-500/35 bg-sky-500/10 text-sky-800 hover:bg-sky-500/20 dark:text-sky-300',
      },
      {
        id: 'elphick-bird-families',
        label: 'Bird Families (Elphick 2014)',
        activeClass: 'bg-blue-800 text-white',
        idleClass:
          'border border-blue-500/35 bg-blue-500/10 text-blue-800 hover:bg-blue-500/20 dark:text-blue-300',
      },
      {
        id: 'beaman-madge-birds',
        label: 'Bird Identification (Beaman & Madge)',
        activeClass: 'bg-slate-700 text-white',
        idleClass:
          'border border-slate-500/35 bg-slate-500/10 text-slate-800 hover:bg-slate-500/20 dark:text-slate-300',
      },
    ],
  },
  {
    id: 'butterflies',
    label: '蝴蝶 (5)',
    collections: [
      {
        id: 'cn-butterflies-1998',
        label: '《中國蝴蝶分類與鑑定》',
        activeClass: 'bg-rose-700 text-white',
        idleClass:
          'border border-rose-500/35 bg-rose-500/10 text-rose-800 hover:bg-rose-500/20 dark:text-rose-300',
      },
      {
        id: 'tw-butterflies',
        label: '《臺灣蝶類誌》全五卷',
        activeClass: 'bg-pink-700 text-white',
        idleClass:
          'border border-pink-500/35 bg-pink-500/10 text-pink-800 hover:bg-pink-500/20 dark:text-pink-300',
      },
      {
        id: 'cn-dielei',
        label: '《中國蝶類志》上・下冊',
        activeClass: 'bg-fuchsia-700 text-white',
        idleClass:
          'border border-fuchsia-500/35 bg-fuchsia-500/10 text-fuchsia-800 hover:bg-fuchsia-500/20 dark:text-fuchsia-300',
      },
      {
        id: 'cn-huidie',
        label: '《中國灰蝶志》',
        activeClass: 'bg-purple-700 text-white',
        idleClass:
          'border border-purple-500/35 bg-purple-500/10 text-purple-800 hover:bg-purple-500/20 dark:text-purple-300',
      },
      {
        id: 'gp-butterfly-notes',
        label: '綠色力量蝴蝶普查員筆記 (2022)',
        activeClass: 'bg-emerald-700 text-white',
        idleClass:
          'border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300',
      },
    ],
  },
  {
    id: 'reptiles',
    label: '爬行類 (1)',
    collections: [
      {
        id: 'hku-reptiles',
        label: 'HKU 香港爬行動物圖鑑（94 種 ＋ 歷史名錄）',
        activeClass: 'bg-emerald-700 text-white',
        idleClass:
          'border border-emerald-500/35 bg-emerald-500/10 text-emerald-800 hover:bg-emerald-500/20 dark:text-emerald-300',
      },
    ],
  },
];

function groupForCollection(col: LiteratureCollectionId): LiteratureGroupId {
  for (const g of COLLECTION_GROUPS) {
    if (g.collections.some((c) => c.id === col)) return g.id;
  }
  return 'general';
}

function adaptChaptersToIssues(
  chapters: Array<{
    id: string;
    title: string;
    pages: Array<{ page: number; title?: string; text: string }>;
  }>,
  dateLabel: string
): LiteratureIssueFull[] {
  return chapters.map((ch, idx) => ({
    id: ch.id,
    issueNum: idx + 1,
    issueLabel: ch.title,
    dateLabel,
    filename: ch.id,
    highlightTitle: ch.title,
    pageCount: ch.pages.length,
    mentionedSpeciesCount: 0,
    mentionedSpecies: [],
    pages: ch.pages.map((pg) => ({
      p: pg.page,
      text: pg.title ? `${pg.title}\n\n${pg.text}` : pg.text,
      mentions: [],
    })),
  }));
}

import type { BioGlossaryModalProps } from '../common/BioGlossaryModal';

interface LiteratureViewProps {
  onOpenOfficialSpecies: (item: OfficialChecklistSpecies) => void;
  jumpRequest?: LiteratureJumpRequest | null;
  onConsumeJump?: () => void;
  onOpenGlossary?: (opts?: Omit<BioGlossaryModalProps, 'onClose'>) => void;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

interface TextSegment {
  text: string;
  mention?: LiteraturePageMention;
  isHighlight?: boolean;
}

function buildLinkedSegments(
  text: string,
  mentions: LiteraturePageMention[],
  highlightTerm?: string
): TextSegment[] {
  if (!text) return [];
  const termToMention = new Map<string, LiteraturePageMention>();
  const terms: string[] = [];

  for (const m of mentions) {
    for (const rawTerm of m.t) {
      const t = rawTerm.trim();
      if (!t || t.length < 3) continue;
      if (!termToMention.has(t)) {
        termToMention.set(t, m);
        terms.push(t);
      }
    }
  }

  if (terms.length === 0 && !highlightTerm?.trim()) {
    return [{ text }];
  }

  // Sort longest terms first to prevent partial prefix matching
  terms.sort((a, b) => b.length - a.length);
  const hl = highlightTerm?.trim() || '';
  const allPatterns = terms.map(escapeRegExp);
  if (hl && !termToMention.has(hl)) {
    allPatterns.push(escapeRegExp(hl));
  }
  if (allPatterns.length === 0) return [{ text }];

  const regex = new RegExp(`(${allPatterns.join('|')})`, 'g');
  const out: TextSegment[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      out.push({ text: text.slice(lastIdx, match.index) });
    }
    const matchedStr = match[0];
    const mention = termToMention.get(matchedStr);
    const isHl =
      Boolean(hl) && matchedStr.toLowerCase() === hl.toLowerCase();
    out.push({ text: matchedStr, mention, isHighlight: isHl });
    lastIdx = match.index + matchedStr.length;
  }
  if (lastIdx < text.length) {
    out.push({ text: text.slice(lastIdx) });
  }
  return out;
}

export function LiteratureView({
  onOpenOfficialSpecies,
  jumpRequest,
  onConsumeJump,
  onOpenGlossary,
}: LiteratureViewProps) {
  const [activeCollection, setActiveCollection] =
    useState<LiteratureCollectionId>('hk-biodiversity');
  const [bundle, setBundle] = useState<LiteratureFullBundle | null>(null);
  const [dfBooksFull, setDfBooksFull] =
    useState<DragonflyBooksFullBundle | null>(null);
  const [dfAnatomyDiagrams, setDfAnatomyDiagrams] = useState<
    DragonflyAnatomyDiagram[]
  >([]);
  const [loadingDfBooks, setLoadingDfBooks] = useState(false);
  const [jidfFull, setJidfFull] = useState<JidfDragonflyFullBundle | null>(null);
  const [loadingJidfFull, setLoadingJidfFull] = useState(false);
  const [jidfPlates, setJidfPlates] = useState<JidfTablePlate[]>([]);
  const [loadingJidfPlates, setLoadingJidfPlates] = useState(false);
  const [cnSpidersBundle, setCnSpidersBundle] =
    useState<CnSpidersIndexBundle | null>(null);
  const [loadingCnSpiders, setLoadingCnSpiders] = useState(false);
  const [cnSpidersPlates, setCnSpidersPlates] = useState<CnAtlasPlateItem[]>(
    []
  );
  const [loadingCnSpidersPlates, setLoadingCnSpidersPlates] = useState(false);
  const [cnDfBundle, setCnDfBundle] =
    useState<CnDragonfliesIndexBundle | null>(null);
  const [loadingCnDf, setLoadingCnDf] = useState(false);
  const [cnDfPlates, setCnDfPlates] = useState<CnAtlasPlateItem[]>([]);
  const [loadingCnDfPlates, setLoadingCnDfPlates] = useState(false);
  const [cnBirdsBundle, setCnBirdsBundle] =
    useState<CnBirdsIndexBundle | null>(null);
  const [loadingCnBirds, setLoadingCnBirds] = useState(false);
  const [cnBirdsPlates, setCnBirdsPlates] = useState<CnAtlasPlateItem[]>([]);
  const [loadingCnBirdsPlates, setLoadingCnBirdsPlates] = useState(false);
  const [cnButterfliesBundle, setCnButterfliesBundle] =
    useState<CnButterfliesIndexBundle | null>(null);
  const [loadingCnButterflies, setLoadingCnButterflies] = useState(false);
  const [cnButterfliesPlates, setCnButterfliesPlates] = useState<
    CnAtlasPlateItem[]
  >([]);
  const [loadingCnButterfliesPlates, setLoadingCnButterfliesPlates] =
    useState(false);
  const [collinsBirdsBundle, setCollinsBirdsBundle] =
    useState<CollinsBirdsBundle | null>(null);
  const [loadingCollinsBirds, setLoadingCollinsBirds] = useState(false);
  const [twButterfliesBundle, setTwButterfliesBundle] =
    useState<TwButterfliesBundle | null>(null);
  const [loadingTwButterflies, setLoadingTwButterflies] = useState(false);
  const [worldBirdBundle, setWorldBirdBundle] =
    useState<WorldBirdMonographsBundle | null>(null);
  const [loadingWorldBird, setLoadingWorldBird] = useState(false);
  const [hkButterflyNotesBundle, setHkButterflyNotesBundle] =
    useState<HkButterflyNotesBundle | null>(null);
  const [loadingHkButterflyNotes, setLoadingHkButterflyNotes] = useState(false);
  const [cnOdoClassicsBundle, setCnOdoClassicsBundle] =
    useState<CnOdonataClassicsBundle | null>(null);
  const [loadingCnOdoClassics, setLoadingCnOdoClassics] = useState(false);
  const [cnButtMonoBundle, setCnButtMonoBundle] =
    useState<CnButterflyMonographsBundle | null>(null);
  const [loadingCnButtMono, setLoadingCnButtMono] = useState(false);
  const [hkuLarvaeBundle, setHkuLarvaeBundle] =
    useState<HkuOdonataLarvaeIndexBundle | null>(null);
  const [loadingHkuLarvae, setLoadingHkuLarvae] = useState(false);
  const [hkuLarvaePlates, setHkuLarvaePlates] = useState<CnAtlasPlateItem[]>([]);
  const [loadingHkuLarvaePlates, setLoadingHkuLarvaePlates] = useState(false);
  const [hkuReptilesBundle, setHkuReptilesBundle] =
    useState<HkuReptilesIndexBundle | null>(null);
  const [loadingHkuReptiles, setLoadingHkuReptiles] = useState(false);
  const [allSpecies, setAllSpecies] = useState<OfficialChecklistSpecies[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedIssueId, setSelectedIssueId] = useState<string>('issue-28');
  const [selectedPage, setSelectedPage] = useState<number>(1);
  const [viewMode, setViewMode] = useState<
    | 'page'
    | 'all-pages'
    | 'supplements'
    | 'anatomy'
    | 'jidf-tables'
    | 'cn-plates'
  >('page');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAllIssueSpecies, setShowAllIssueSpecies] = useState(false);
  const [activeHighlight, setActiveHighlight] = useState<{
    term: string;
    label?: string;
  } | null>(null);
  const [zoomedFigure, setZoomedFigure] = useState<{
    title: string;
    dataUri: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      loadLiteratureFull(),
      loadAllOfficialBiodiversity().catch(() => [] as OfficialChecklistSpecies[]),
    ])
      .then(([lit, spList]) => {
        if (cancelled) return;
        setBundle(lit);
        setAllSpecies(spList);
        if (lit.issues.length > 0) {
          setSelectedIssueId((prev) =>
            lit.issues.some((i) => i.id === prev)
              ? prev
              : lit.issues[lit.issues.length - 1].id
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : '未能載入《香港物種探索》文獻庫'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Lazy-load 1995 & 2004 Dragonfly Books full bundle + anatomy diagrams when selected
  useEffect(() => {
    if (
      (activeCollection !== 'dragonflies-1995' &&
        activeCollection !== 'dragonflies-2004') ||
      dfBooksFull
    ) {
      setLoadingDfBooks(false);
      return;
    }
    let cancelled = false;
    setLoadingDfBooks(true);
    Promise.all([loadDragonflyBooksFull(), loadDragonflyBooksIndex()])
      .then(([full, idx]) => {
        if (cancelled) return;
        setDfBooksFull(full);
        setDfAnatomyDiagrams(idx.anatomyDiagrams || []);
        setLoadingDfBooks(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingDfBooks(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, dfBooksFull]);

  // Lazy-load Reels (2019 & 2020) IDF full text when 4th collection is selected
  useEffect(() => {
    if (activeCollection !== 'jidf-reels' || jidfFull) {
      setLoadingJidfFull(false);
      return;
    }
    let cancelled = false;
    setLoadingJidfFull(true);
    loadJidfDragonflyFull()
      .then((full) => {
        if (cancelled) return;
        setJidfFull(full);
        setLoadingJidfFull(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingJidfFull(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, jidfFull]);

  // Lazy-load Reels original table reference plates ONLY when user opens the 'jidf-tables' view
  useEffect(() => {
    if (viewMode !== 'jidf-tables' || jidfPlates.length > 0) {
      setLoadingJidfPlates(false);
      return;
    }
    let cancelled = false;
    setLoadingJidfPlates(true);
    loadJidfTablePlates()
      .then((res) => {
        if (cancelled) return;
        setJidfPlates(res.plates || []);
        setLoadingJidfPlates(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingJidfPlates(false);
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, jidfPlates.length]);

  // Lazy-load Chinese Spiders Atlas (5th collection)
  useEffect(() => {
    if (activeCollection !== 'cn-spiders-2017' || cnSpidersBundle) {
      setLoadingCnSpiders(false);
      return;
    }
    let cancelled = false;
    setLoadingCnSpiders(true);
    loadCnSpidersIndex()
      .then((res) => {
        if (cancelled) return;
        setCnSpidersBundle(res);
        setLoadingCnSpiders(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingCnSpiders(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, cnSpidersBundle]);

  // Lazy-load Chinese Dragonflies Atlas (6th collection)
  useEffect(() => {
    if (activeCollection !== 'cn-dragonflies-2019' || cnDfBundle) {
      setLoadingCnDf(false);
      return;
    }
    let cancelled = false;
    setLoadingCnDf(true);
    loadCnDragonfliesIndex()
      .then((res) => {
        if (cancelled) return;
        setCnDfBundle(res);
        setLoadingCnDf(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingCnDf(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, cnDfBundle]);

  // Lazy-load HK & South China Birds + China Birdwatching Handbook (7th & 8th collections)
  useEffect(() => {
    if (
      (activeCollection !== 'hksc-birds' &&
        activeCollection !== 'cn-birds-2021') ||
      cnBirdsBundle
    ) {
      setLoadingCnBirds(false);
      return;
    }
    let cancelled = false;
    setLoadingCnBirds(true);
    loadCnBirdsIndex()
      .then((res) => {
        if (cancelled) return;
        setCnBirdsBundle(res);
        setLoadingCnBirds(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingCnBirds(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, cnBirdsBundle]);

  // Lazy-load Classification and Identification of Chinese Butterflies (9th collection)
  useEffect(() => {
    if (activeCollection !== 'cn-butterflies-1998' || cnButterfliesBundle) {
      setLoadingCnButterflies(false);
      return;
    }
    let cancelled = false;
    setLoadingCnButterflies(true);
    loadCnButterfliesIndex()
      .then((res) => {
        if (cancelled) return;
        setCnButterfliesBundle(res);
        setLoadingCnButterflies(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingCnButterflies(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, cnButterfliesBundle]);

  // Lazy-load Collins Birds of the World (10th collection)
  useEffect(() => {
    if (activeCollection !== 'collins-birds' || collinsBirdsBundle) {
      setLoadingCollinsBirds(false);
      return;
    }
    let cancelled = false;
    setLoadingCollinsBirds(true);
    loadCollinsBirdsBundle()
      .then((res) => {
        if (cancelled) return;
        setCollinsBirdsBundle(res);
        setLoadingCollinsBirds(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingCollinsBirds(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, collinsBirdsBundle]);

  // Lazy-load Butterfly Fauna of Taiwan Vol. I-V (11th collection)
  useEffect(() => {
    if (activeCollection !== 'tw-butterflies' || twButterfliesBundle) {
      setLoadingTwButterflies(false);
      return;
    }
    let cancelled = false;
    setLoadingTwButterflies(true);
    loadTwButterfliesBundle()
      .then((res) => {
        if (cancelled) return;
        setTwButterfliesBundle(res);
        setLoadingTwButterflies(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingTwButterflies(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, twButterfliesBundle]);

  // Lazy-load v2.25.0 World Bird Monographs (Winkler 2015, Elphick 2014, Beaman & Madge)
  useEffect(() => {
    if (
      (activeCollection !== 'winkler-bird-families' &&
        activeCollection !== 'elphick-bird-families' &&
        activeCollection !== 'beaman-madge-birds') ||
      worldBirdBundle
    ) {
      setLoadingWorldBird(false);
      return;
    }
    let cancelled = false;
    setLoadingWorldBird(true);
    loadWorldBirdMonographs()
      .then((res) => {
        if (cancelled) return;
        setWorldBirdBundle(res);
        setLoadingWorldBird(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingWorldBird(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, worldBirdBundle]);

  // Lazy-load v2.25.0 Green Power HK Butterfly Surveyor Training Notes (2022)
  useEffect(() => {
    if (activeCollection !== 'gp-butterfly-notes' || hkButterflyNotesBundle) {
      setLoadingHkButterflyNotes(false);
      return;
    }
    let cancelled = false;
    setLoadingHkButterflyNotes(true);
    loadHkButterflyNotes()
      .then((res) => {
        if (cancelled) return;
        setHkButterflyNotesBundle(res);
        setLoadingHkButterflyNotes(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingHkButterflyNotes(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, hkButterflyNotesBundle]);

  // Lazy-load Chinese Odonata Classics (13th-15th collections)
  useEffect(() => {
    if (
      (activeCollection !== 'odo-1984' &&
        activeCollection !== 'odo-2007' &&
        activeCollection !== 'cn-gomphidae') ||
      cnOdoClassicsBundle
    ) {
      setLoadingCnOdoClassics(false);
      return;
    }
    let cancelled = false;
    setLoadingCnOdoClassics(true);
    loadCnOdonataClassics()
      .then((res) => {
        if (cancelled) return;
        setCnOdoClassicsBundle(res);
        setLoadingCnOdoClassics(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingCnOdoClassics(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, cnOdoClassicsBundle]);

  // Lazy-load Chinese Butterfly Monographs (16th-17th collections)
  useEffect(() => {
    if (
      (activeCollection !== 'cn-dielei' && activeCollection !== 'cn-huidie') ||
      cnButtMonoBundle
    ) {
      setLoadingCnButtMono(false);
      return;
    }
    let cancelled = false;
    setLoadingCnButtMono(true);
    loadCnButterflyMonographs()
      .then((res) => {
        if (cancelled) return;
        setCnButtMonoBundle(res);
        setLoadingCnButtMono(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingCnButtMono(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, cnButtMonoBundle]);

  // Lazy-load HKU Odonata Larvae Pictorial Guide
  useEffect(() => {
    if (activeCollection !== 'hku-odonata-larvae' || hkuLarvaeBundle) {
      setLoadingHkuLarvae(false);
      return;
    }
    let cancelled = false;
    setLoadingHkuLarvae(true);
    loadHkuOdonataLarvaeIndex()
      .then((res) => {
        if (cancelled) return;
        setHkuLarvaeBundle(res);
        setLoadingHkuLarvae(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingHkuLarvae(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, hkuLarvaeBundle]);

  // Lazy-load HKU Reptiles of Hong Kong
  useEffect(() => {
    if (activeCollection !== 'hku-reptiles' || hkuReptilesBundle) {
      setLoadingHkuReptiles(false);
      return;
    }
    let cancelled = false;
    setLoadingHkuReptiles(true);
    loadHkuReptilesIndex()
      .then((res) => {
        if (cancelled) return;
        setHkuReptilesBundle(res);
        setLoadingHkuReptiles(false);
      })
      .catch(() => {
        if (!cancelled) setLoadingHkuReptiles(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCollection, hkuReptilesBundle]);

  // Lazy-load Chinese Spiders / Dragonflies / Birds / Butterflies plates ONLY when user opens 'cn-plates' view
  useEffect(() => {
    if (viewMode !== 'cn-plates') return;
    let cancelled = false;
    if (activeCollection === 'cn-spiders-2017' && cnSpidersPlates.length === 0) {
      setLoadingCnSpidersPlates(true);
      loadCnSpidersPlates()
        .then((res) => {
          if (cancelled) return;
          setCnSpidersPlates(res.plates || []);
          setLoadingCnSpidersPlates(false);
        })
        .catch(() => {
          if (!cancelled) setLoadingCnSpidersPlates(false);
        });
    } else if (
      activeCollection === 'cn-dragonflies-2019' &&
      cnDfPlates.length === 0
    ) {
      setLoadingCnDfPlates(true);
      loadCnDragonfliesPlates()
        .then((res) => {
          if (cancelled) return;
          setCnDfPlates(res.plates || []);
          setLoadingCnDfPlates(false);
        })
        .catch(() => {
          if (!cancelled) setLoadingCnDfPlates(false);
        });
    } else if (
      (activeCollection === 'hksc-birds' ||
        activeCollection === 'cn-birds-2021') &&
      cnBirdsPlates.length === 0
    ) {
      setLoadingCnBirdsPlates(true);
      loadCnBirdsPlates()
        .then((res) => {
          if (cancelled) return;
          setCnBirdsPlates(res.plates || []);
          setLoadingCnBirdsPlates(false);
        })
        .catch(() => {
          if (!cancelled) setLoadingCnBirdsPlates(false);
        });
    } else if (
      activeCollection === 'cn-butterflies-1998' &&
      cnButterfliesPlates.length === 0
    ) {
      setLoadingCnButterfliesPlates(true);
      loadCnButterfliesPlates()
        .then((res) => {
          if (cancelled) return;
          setCnButterfliesPlates(res.plates || []);
          setLoadingCnButterfliesPlates(false);
        })
        .catch(() => {
          if (!cancelled) setLoadingCnButterfliesPlates(false);
        });
    } else if (
      activeCollection === 'hku-odonata-larvae' &&
      hkuLarvaePlates.length === 0 &&
      hkuLarvaeBundle
    ) {
      setLoadingHkuLarvaePlates(true);
      loadHkuOdonataLarvaePlates()
        .then((res) => {
          if (cancelled) return;
          const adapted: CnAtlasPlateItem[] = hkuLarvaeBundle.overviewPlates
            .filter((p) => Boolean(res.platesById[p.id]))
            .map((p, idx) => ({
              id: p.id,
              key: p.id,
              titleZh: p.labelZh,
              subtitleZh: `${p.labelEn} · HKU School of Biological Sciences`,
              pdfPage: idx + 1,
              dataUri: res.platesById[p.id],
            }));
          setHkuLarvaePlates(adapted);
          setLoadingHkuLarvaePlates(false);
        })
        .catch(() => {
          if (!cancelled) setLoadingHkuLarvaePlates(false);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [
    viewMode,
    activeCollection,
    cnSpidersPlates.length,
    cnDfPlates.length,
    cnBirdsPlates.length,
    cnButterfliesPlates.length,
  ]);

  const activeIssues = useMemo<LiteratureIssueFull[]>(() => {
    if (activeCollection === 'hk-biodiversity') {
      return bundle?.issues ?? [];
    }
    if (activeCollection === 'jidf-reels') {
      return jidfFull?.chapters ?? [];
    }
    if (activeCollection === 'cn-spiders-2017') {
      return cnSpidersBundle?.chapters ?? [];
    }
    if (activeCollection === 'cn-dragonflies-2019') {
      return cnDfBundle?.chapters ?? [];
    }
    if (activeCollection === 'hksc-birds') {
      return cnBirdsBundle?.hkscChapters ?? [];
    }
    if (activeCollection === 'cn-birds-2021') {
      return cnBirdsBundle?.cnChapters ?? [];
    }
    if (activeCollection === 'cn-butterflies-1998') {
      return cnButterfliesBundle?.chapters ?? [];
    }
    if (activeCollection === 'collins-birds') {
      return collinsBirdsBundle?.chapters ?? [];
    }
    if (activeCollection === 'tw-butterflies') {
      return twButterfliesBundle?.chapters ?? [];
    }
    if (activeCollection === 'winkler-bird-families') {
      return adaptChaptersToIssues(
        (worldBirdBundle?.chapters ?? []).filter((c) => c.bookId === 'winkler'),
        '2015'
      );
    }
    if (activeCollection === 'elphick-bird-families') {
      return adaptChaptersToIssues(
        (worldBirdBundle?.chapters ?? []).filter((c) => c.bookId === 'elphick'),
        '2014'
      );
    }
    if (activeCollection === 'beaman-madge-birds') {
      return adaptChaptersToIssues(
        (worldBirdBundle?.chapters ?? []).filter(
          (c) => c.bookId === 'beaman-madge'
        ),
        'Beaman & Madge'
      );
    }
    if (activeCollection === 'gp-butterfly-notes') {
      return adaptChaptersToIssues(
        hkButterflyNotesBundle?.chapters ?? [],
        '2022'
      );
    }
    if (activeCollection === 'odo-1984') {
      return (cnOdoClassicsBundle?.chapters ?? []).filter((c) =>
        c.id.startsWith('odo1984')
      );
    }
    if (activeCollection === 'odo-2007') {
      return (cnOdoClassicsBundle?.chapters ?? []).filter((c) =>
        c.id.startsWith('odo2007')
      );
    }
    if (activeCollection === 'cn-gomphidae') {
      return (cnOdoClassicsBundle?.chapters ?? []).filter((c) =>
        c.id.startsWith('gomphidae')
      );
    }
    if (activeCollection === 'cn-dielei') {
      return (cnButtMonoBundle?.chapters ?? []).filter((c) =>
        c.id.startsWith('dielei')
      );
    }
    if (activeCollection === 'cn-huidie') {
      return (cnButtMonoBundle?.chapters ?? []).filter((c) =>
        c.id.startsWith('huidie')
      );
    }
    if (activeCollection === 'hku-odonata-larvae') {
      return hkuLarvaeBundle?.chapters ?? [];
    }
    if (activeCollection === 'hku-reptiles') {
      return hkuReptilesBundle?.chapters ?? [];
    }
    return dfBooksFull?.collections[activeCollection]?.chapters ?? [];
  }, [
    activeCollection,
    bundle,
    dfBooksFull,
    jidfFull,
    cnSpidersBundle,
    cnDfBundle,
    cnBirdsBundle,
    cnButterfliesBundle,
    collinsBirdsBundle,
    twButterfliesBundle,
    worldBirdBundle,
    hkButterflyNotesBundle,
    cnOdoClassicsBundle,
    cnButtMonoBundle,
    hkuLarvaeBundle,
    hkuReptilesBundle,
  ]);

  // Apply incoming jump from SpeciesDetailModal or TreeOfLifeView
  useEffect(() => {
    if (!jumpRequest) return;
    const targetCol: LiteratureCollectionId =
      jumpRequest.collectionId ?? 'hk-biodiversity';
    if (targetCol !== activeCollection) {
      setActiveCollection(targetCol);
      if (targetCol === 'jidf-reels' && !jidfFull) return;
      if (targetCol === 'cn-spiders-2017' && !cnSpidersBundle) return;
      if (targetCol === 'cn-dragonflies-2019' && !cnDfBundle) return;
      if (
        (targetCol === 'hksc-birds' || targetCol === 'cn-birds-2021') &&
        !cnBirdsBundle
      ) {
        return;
      }
      if (targetCol === 'cn-butterflies-1998' && !cnButterfliesBundle) return;
      if (targetCol === 'collins-birds' && !collinsBirdsBundle) return;
      if (targetCol === 'tw-butterflies' && !twButterfliesBundle) return;
      if (
        (targetCol === 'winkler-bird-families' ||
          targetCol === 'elphick-bird-families' ||
          targetCol === 'beaman-madge-birds') &&
        !worldBirdBundle
      ) {
        return;
      }
      if (targetCol === 'gp-butterfly-notes' && !hkButterflyNotesBundle) return;
      if (
        (targetCol === 'odo-1984' ||
          targetCol === 'odo-2007' ||
          targetCol === 'cn-gomphidae') &&
        !cnOdoClassicsBundle
      ) {
        return;
      }
      if (
        (targetCol === 'cn-dielei' || targetCol === 'cn-huidie') &&
        !cnButtMonoBundle
      ) {
        return;
      }
      if (targetCol === 'hku-odonata-larvae' && !hkuLarvaeBundle) {
        return;
      }
      if (targetCol === 'hku-reptiles' && !hkuReptilesBundle) {
        return;
      }
      if (
        (targetCol === 'dragonflies-1995' || targetCol === 'dragonflies-2004') &&
        !dfBooksFull
      ) {
        return;
      }
    }
    const pool =
      targetCol === 'hk-biodiversity'
        ? bundle?.issues ?? []
        : targetCol === 'jidf-reels'
          ? jidfFull?.chapters ?? []
          : targetCol === 'cn-spiders-2017'
            ? cnSpidersBundle?.chapters ?? []
            : targetCol === 'cn-dragonflies-2019'
              ? cnDfBundle?.chapters ?? []
              : targetCol === 'hksc-birds'
                ? cnBirdsBundle?.hkscChapters ?? []
                : targetCol === 'cn-birds-2021'
                  ? cnBirdsBundle?.cnChapters ?? []
                  : targetCol === 'cn-butterflies-1998'
                    ? cnButterfliesBundle?.chapters ?? []
                    : targetCol === 'collins-birds'
                      ? collinsBirdsBundle?.chapters ?? []
                      : targetCol === 'tw-butterflies'
                        ? twButterfliesBundle?.chapters ?? []
                        : targetCol === 'winkler-bird-families'
                          ? adaptChaptersToIssues(
                              (worldBirdBundle?.chapters ?? []).filter(
                                (c) => c.bookId === 'winkler'
                              ),
                              '2015'
                            )
                          : targetCol === 'elphick-bird-families'
                            ? adaptChaptersToIssues(
                                (worldBirdBundle?.chapters ?? []).filter(
                                  (c) => c.bookId === 'elphick'
                                ),
                                '2014'
                              )
                            : targetCol === 'beaman-madge-birds'
                              ? adaptChaptersToIssues(
                                  (worldBirdBundle?.chapters ?? []).filter(
                                    (c) => c.bookId === 'beaman-madge'
                                  ),
                                  'Beaman & Madge'
                                )
                              : targetCol === 'gp-butterfly-notes'
                                ? adaptChaptersToIssues(
                                    hkButterflyNotesBundle?.chapters ?? [],
                                    '2022'
                                  )
                                : targetCol === 'odo-1984'
                            ? (cnOdoClassicsBundle?.chapters ?? []).filter((c) =>
                                c.id.startsWith('odo1984')
                              )
                            : targetCol === 'odo-2007'
                              ? (cnOdoClassicsBundle?.chapters ?? []).filter(
                                  (c) => c.id.startsWith('odo2007')
                                )
                              : targetCol === 'cn-gomphidae'
                                ? (cnOdoClassicsBundle?.chapters ?? []).filter(
                                    (c) => c.id.startsWith('gomphidae')
                                  )
                                : targetCol === 'cn-dielei'
                                  ? (cnButtMonoBundle?.chapters ?? []).filter(
                                      (c) => c.id.startsWith('dielei')
                                    )
                                  : targetCol === 'cn-huidie'
                                    ? (cnButtMonoBundle?.chapters ?? []).filter(
                                        (c) => c.id.startsWith('huidie')
                                      )
                                    : targetCol === 'hku-odonata-larvae'
                                      ? hkuLarvaeBundle?.chapters ?? []
                                      : targetCol === 'hku-reptiles'
                                        ? hkuReptilesBundle?.chapters ?? []
                                        : dfBooksFull?.collections[targetCol]
                                            ?.chapters ?? [];
    if (pool.length === 0) return;

    const matchIssue =
      pool.find((i) => i.id === jumpRequest.issueId) ??
      (jumpRequest.page
        ? pool.find((i) => i.pages.some((p) => p.p === jumpRequest.page))
        : undefined) ??
      pool[0];

    if (matchIssue) {
      setSelectedIssueId(matchIssue.id);
      if (jumpRequest.openSupplement || jumpRequest.page === 0) {
        setViewMode('supplements');
      } else {
        setViewMode('page');
        setSelectedPage(Math.max(1, jumpRequest.page || matchIssue.pages[0]?.p || 1));
      }
      if (jumpRequest.highlightTerm) {
        setActiveHighlight({
          term: jumpRequest.highlightTerm,
          label: jumpRequest.speciesLabel,
        });
      }
      setSearchQuery('');
    }
    onConsumeJump?.();
  }, [
    jumpRequest,
    bundle,
    dfBooksFull,
    jidfFull,
    cnSpidersBundle,
    cnDfBundle,
    cnBirdsBundle,
    cnButterfliesBundle,
    collinsBirdsBundle,
    twButterfliesBundle,
    worldBirdBundle,
    hkButterflyNotesBundle,
    cnOdoClassicsBundle,
    cnButtMonoBundle,
    hkuLarvaeBundle,
    hkuReptilesBundle,
    activeCollection,
    onConsumeJump,
  ]);

  // Fast species lookup index for opening SpeciesDetailModal on any mention click
  const speciesLookup = useMemo(() => {
    const byExact = new Map<string, OfficialChecklistSpecies>();
    const byBin = new Map<string, OfficialChecklistSpecies>();
    for (const sp of allSpecies) {
      const exact = sp.scientificName.trim().toLowerCase();
      if (!byExact.has(exact)) byExact.set(exact, sp);
      const bin = normalizeBinomialKey(sp.scientificName);
      if (!byBin.has(bin)) byBin.set(bin, sp);
    }
    return { byExact, byBin };
  }, [allSpecies]);

  function handleOpenMentionedSpecies(sciKey: string, sciName: string, zhName: string) {
    const hit =
      speciesLookup.byExact.get(sciKey.toLowerCase()) ??
      speciesLookup.byBin.get(normalizeBinomialKey(sciName));
    if (hit) {
      onOpenOfficialSpecies(hit);
      return;
    }
    if (activeCollection === 'cn-spiders-2017' && cnSpidersBundle) {
      const idx =
        cnSpidersBundle.bySci[sciKey.toLowerCase()] ??
        cnSpidersBundle.bySci[normalizeBinomialKey(sciName)];
      if (typeof idx === 'number' && cnSpidersBundle.species[idx]) {
        onOpenOfficialSpecies(
          buildCnSpiderOfficialRecord(cnSpidersBundle.species[idx])
        );
        return;
      }
    }
    if (activeCollection === 'cn-dragonflies-2019' && cnDfBundle) {
      const idx =
        cnDfBundle.bySci[sciKey.toLowerCase()] ??
        cnDfBundle.bySci[normalizeBinomialKey(sciName)];
      if (typeof idx === 'number' && cnDfBundle.species[idx]) {
        onOpenOfficialSpecies(
          buildCnDragonflyOfficialRecord(cnDfBundle.species[idx])
        );
        return;
      }
    }
    if (
      (activeCollection === 'cn-birds-2021' ||
        activeCollection === 'hksc-birds') &&
      cnBirdsBundle
    ) {
      const idx =
        cnBirdsBundle.cnBySci[sciKey.toLowerCase()] ??
        cnBirdsBundle.cnBySci[normalizeBinomialKey(sciName)];
      if (typeof idx === 'number' && cnBirdsBundle.cnSpecies[idx]) {
        onOpenOfficialSpecies(
          buildCnBirdOfficialRecord(cnBirdsBundle.cnSpecies[idx])
        );
        return;
      }
    }
    if (activeCollection === 'collins-birds' && collinsBirdsBundle) {
      const idx =
        collinsBirdsBundle.bySci[sciKey.toLowerCase()] ??
        collinsBirdsBundle.bySci[normalizeBinomialKey(sciName)];
      if (typeof idx === 'number' && collinsBirdsBundle.species[idx]) {
        onOpenOfficialSpecies(
          buildCollinsBirdOfficialRecord(collinsBirdsBundle.species[idx])
        );
        return;
      }
    }
    if (activeCollection === 'tw-butterflies' && twButterfliesBundle) {
      const idx =
        twButterfliesBundle.bySci[sciKey.toLowerCase()] ??
        twButterfliesBundle.bySci[normalizeBinomialKey(sciName)];
      if (typeof idx === 'number' && twButterfliesBundle.species[idx]) {
        onOpenOfficialSpecies(
          buildTwButterflyOfficialRecord(twButterfliesBundle.species[idx])
        );
        return;
      }
    }
    // Graceful fallback if species list hasn't loaded yet
    onOpenOfficialSpecies({
      id: `lit-sp-${sciKey.replace(/\s+/g, '-')}`,
      scientificName: sciName,
      enName: '',
      zhName: zhName || sciName,
      phylum: '',
      phylumZh: '',
      className: '',
      classZh: '',
      order: '',
      orderZh: '',
      family: '',
      familyZh: '',
      genus: sciName.split(/\s+/)[0] || '',
      genusZh: '',
      checklistZh: '《香港物種探索》文獻連結',
      sourceKind: 'afcd_csv',
    });
  }

  const currentIssue = useMemo(() => {
    if (activeIssues.length === 0) return null;
    return (
      activeIssues.find((i) => i.id === selectedIssueId) ??
      activeIssues[0] ??
      null
    );
  }, [activeIssues, selectedIssueId]);

  const currentIssueIndex = useMemo(() => {
    if (!currentIssue) return -1;
    return activeIssues.findIndex((i) => i.id === currentIssue.id);
  }, [activeIssues, currentIssue]);

  const currentPageRecord = useMemo(() => {
    if (!currentIssue) return null;
    return (
      currentIssue.pages.find((pg) => pg.p === selectedPage) ??
      currentIssue.pages[0] ??
      null
    );
  }, [currentIssue, selectedPage]);

  const issueSupplements = useMemo(() => {
    if (activeCollection !== 'hk-biodiversity' || !bundle || !currentIssue) {
      return { tables: [], figures: [] };
    }
    return {
      tables: bundle.supplementaryTables.filter(
        (t) => t.issueId === currentIssue.id
      ),
      figures: bundle.supplementaryFigures.filter(
        (f) => f.issueId === currentIssue.id
      ),
    };
  }, [activeCollection, bundle, currentIssue]);

  const hasSupplements =
    issueSupplements.tables.length > 0 || issueSupplements.figures.length > 0;

  // Cross-issue / cross-chapter full-text + species search within active collection
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (activeIssues.length === 0 || q.length < 2) return [];
    const hits: Array<{
      issueId: string;
      issueLabel: string;
      dateLabel: string;
      page: number;
      snippet: string;
      matchedSpeciesCount: number;
    }> = [];
    for (const issue of activeIssues) {
      for (const pg of issue.pages) {
        const lowerText = pg.text.toLowerCase();
        const idx = lowerText.indexOf(q);
        const mentionHit =
          idx === -1 &&
          pg.mentions.some(
            (m) =>
              m.s.toLowerCase().includes(q) || m.z.toLowerCase().includes(q)
          );
        if (idx !== -1 || mentionHit) {
          let snippet = '';
          if (idx !== -1) {
            const start = Math.max(0, idx - 60);
            const end = Math.min(pg.text.length, idx + 150);
            snippet =
              (start > 0 ? '…' : '') +
              pg.text.slice(start, end).replace(/\s+/g, ' ').trim() +
              (end < pg.text.length ? '…' : '');
          } else {
            snippet = pg.text.slice(0, 180).replace(/\s+/g, ' ').trim() + '…';
          }
          hits.push({
            issueId: issue.id,
            issueLabel: issue.issueLabel,
            dateLabel: issue.dateLabel,
            page: pg.p,
            snippet,
            matchedSpeciesCount: pg.mentions.length,
          });
          if (hits.length >= 50) return hits;
        }
      }
    }
    return hits;
  }, [activeIssues, searchQuery]);

  function switchCollection(col: LiteratureCollectionId) {
    setActiveCollection(col);
    setSearchQuery('');
    setActiveHighlight(null);
    setShowAllIssueSpecies(false);
    setViewMode('page');
    if (col === 'hk-biodiversity' && bundle?.issues.length) {
      setSelectedIssueId(bundle.issues[bundle.issues.length - 1].id);
      setSelectedPage(1);
    } else if (col === 'jidf-reels' && jidfFull?.chapters.length) {
      setSelectedIssueId(jidfFull.chapters[0].id);
      setSelectedPage(jidfFull.chapters[0].pages[0]?.p || 1);
    } else if (col === 'cn-spiders-2017' && cnSpidersBundle?.chapters.length) {
      setSelectedIssueId(cnSpidersBundle.chapters[0].id);
      setSelectedPage(cnSpidersBundle.chapters[0].pages[0]?.p || 1);
    } else if (col === 'cn-dragonflies-2019' && cnDfBundle?.chapters.length) {
      setSelectedIssueId(cnDfBundle.chapters[0].id);
      setSelectedPage(cnDfBundle.chapters[0].pages[0]?.p || 1);
    } else if (col === 'hksc-birds' && cnBirdsBundle?.hkscChapters.length) {
      setSelectedIssueId(cnBirdsBundle.hkscChapters[0].id);
      setSelectedPage(cnBirdsBundle.hkscChapters[0].pages[0]?.p || 1);
    } else if (col === 'cn-birds-2021' && cnBirdsBundle?.cnChapters.length) {
      setSelectedIssueId(cnBirdsBundle.cnChapters[0].id);
      setSelectedPage(cnBirdsBundle.cnChapters[0].pages[0]?.p || 1);
    } else if (
      col === 'cn-butterflies-1998' &&
      cnButterfliesBundle?.chapters.length
    ) {
      setSelectedIssueId(cnButterfliesBundle.chapters[0].id);
      setSelectedPage(cnButterfliesBundle.chapters[0].pages[0]?.p || 1);
    } else if (col === 'collins-birds' && collinsBirdsBundle?.chapters.length) {
      setSelectedIssueId(collinsBirdsBundle.chapters[0].id);
      setSelectedPage(collinsBirdsBundle.chapters[0].pages[0]?.p || 1);
    } else if (col === 'tw-butterflies' && twButterfliesBundle?.chapters.length) {
      setSelectedIssueId(twButterfliesBundle.chapters[0].id);
      setSelectedPage(twButterfliesBundle.chapters[0].pages[0]?.p || 1);
    } else if (
      (col === 'dragonflies-1995' || col === 'dragonflies-2004') &&
      dfBooksFull
    ) {
      const firstChap = dfBooksFull.collections[col]?.chapters[0];
      if (firstChap) {
        setSelectedIssueId(firstChap.id);
        setSelectedPage(firstChap.pages[0]?.p || 1);
      }
    }
  }

  function selectIssue(issueId: string) {
    const found = activeIssues.find((i) => i.id === issueId);
    setSelectedIssueId(issueId);
    setSelectedPage(found?.pages[0]?.p || 1);
    setViewMode('page');
    setShowAllIssueSpecies(false);
    setActiveHighlight(null);
  }

  function renderLinkedParagraphs(
    text: string,
    mentions: LiteraturePageMention[],
    highlightTerm?: string
  ) {
    const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim());
    return (
      <div className="space-y-3 text-sm leading-relaxed text-[var(--text-primary)]">
        {paragraphs.map((para, pIdx) => {
          const segments = buildLinkedSegments(para, mentions, highlightTerm);
          return (
            <p key={pIdx} className="whitespace-pre-line break-words">
              {segments.map((seg, sIdx) => {
                if (seg.mention) {
                  const m = seg.mention;
                  return (
                    <button
                      key={sIdx}
                      type="button"
                      onClick={() => handleOpenMentionedSpecies(m.k, m.s, m.z)}
                      title={`開啟物種詳情：${m.z ? `${m.z} ` : ''}${m.s}`}
                      className={`inline rounded px-1 py-0.2 font-medium underline decoration-dotted underline-offset-2 transition-colors ${
                        seg.isHighlight
                          ? 'bg-amber-400/35 text-amber-950 decoration-amber-600 dark:bg-amber-400/25 dark:text-amber-200'
                          : 'bg-teal-500/12 text-teal-800 decoration-teal-600 hover:bg-teal-500/25 dark:text-teal-300'
                      }`}
                    >
                      {seg.text}
                    </button>
                  );
                }
                if (seg.isHighlight) {
                  return (
                    <mark
                      key={sIdx}
                      className="rounded bg-amber-300/60 px-0.5 text-amber-950 dark:bg-amber-500/30 dark:text-amber-100"
                    >
                      {seg.text}
                    </mark>
                  );
                }
                return <span key={sIdx}>{seg.text}</span>;
              })}
            </p>
          );
        })}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-16 text-sm text-[var(--text-muted)]">
        <Loader2 className="h-5 w-5 animate-spin text-[var(--accent-primary)]" />
        正在解密並載入《香港物種探索》全 26 期（504 頁）文獻庫…
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-[var(--danger-soft)] p-6 text-center text-sm text-[var(--danger)]">
        {error || '未能載入文獻庫'}
      </div>
    );
  }

  const activeGroupId = groupForCollection(activeCollection);
  const activeGroupDef =
    COLLECTION_GROUPS.find((g) => g.id === activeGroupId) ??
    COLLECTION_GROUPS[0];

  const isActiveCollectionLoading =
    ((activeCollection === 'dragonflies-1995' ||
      activeCollection === 'dragonflies-2004') &&
      !dfBooksFull &&
      loadingDfBooks) ||
    (activeCollection === 'jidf-reels' && !jidfFull && loadingJidfFull) ||
    (activeCollection === 'cn-spiders-2017' &&
      !cnSpidersBundle &&
      loadingCnSpiders) ||
    (activeCollection === 'cn-dragonflies-2019' && !cnDfBundle && loadingCnDf) ||
    ((activeCollection === 'hksc-birds' ||
      activeCollection === 'cn-birds-2021') &&
      !cnBirdsBundle &&
      loadingCnBirds) ||
    (activeCollection === 'cn-butterflies-1998' &&
      !cnButterfliesBundle &&
      loadingCnButterflies) ||
    (activeCollection === 'collins-birds' &&
      !collinsBirdsBundle &&
      loadingCollinsBirds) ||
    (activeCollection === 'tw-butterflies' &&
      !twButterfliesBundle &&
      loadingTwButterflies) ||
    ((activeCollection === 'winkler-bird-families' ||
      activeCollection === 'elphick-bird-families' ||
      activeCollection === 'beaman-madge-birds') &&
      !worldBirdBundle &&
      loadingWorldBird) ||
    (activeCollection === 'gp-butterfly-notes' &&
      !hkButterflyNotesBundle &&
      loadingHkButterflyNotes) ||
    ((activeCollection === 'odo-1984' ||
      activeCollection === 'odo-2007' ||
      activeCollection === 'cn-gomphidae') &&
      !cnOdoClassicsBundle &&
      loadingCnOdoClassics) ||
    ((activeCollection === 'cn-dielei' || activeCollection === 'cn-huidie') &&
      !cnButtMonoBundle &&
      loadingCnButtMono) ||
    (activeCollection === 'hku-odonata-larvae' &&
      !hkuLarvaeBundle &&
      loadingHkuLarvae) ||
    (activeCollection === 'hku-reptiles' &&
      !hkuReptilesBundle &&
      loadingHkuReptiles);

  const activeCnPlates =
    activeCollection === 'cn-spiders-2017'
      ? cnSpidersPlates
      : activeCollection === 'cn-dragonflies-2019'
        ? cnDfPlates
        : activeCollection === 'hksc-birds' ||
            activeCollection === 'cn-birds-2021'
          ? cnBirdsPlates
          : activeCollection === 'hku-odonata-larvae'
            ? hkuLarvaePlates
            : cnButterfliesPlates;

  const isActiveCnPlatesLoading =
    (activeCollection === 'cn-spiders-2017' &&
      cnSpidersPlates.length === 0 &&
      loadingCnSpidersPlates) ||
    (activeCollection === 'cn-dragonflies-2019' &&
      cnDfPlates.length === 0 &&
      loadingCnDfPlates) ||
    ((activeCollection === 'hksc-birds' ||
      activeCollection === 'cn-birds-2021') &&
      cnBirdsPlates.length === 0 &&
      loadingCnBirdsPlates) ||
    (activeCollection === 'hku-odonata-larvae' &&
      hkuLarvaePlates.length === 0 &&
      loadingHkuLarvaePlates) ||
    (activeCollection === 'cn-butterflies-1998' &&
      cnButterfliesPlates.length === 0 &&
      loadingCnButterfliesPlates);

  return (
    <div className="space-y-4">
      {/* Header, Compact 5-Taxon-Group Book Collection Switcher & Full-Text Search */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-xs sm:p-4 space-y-3">
        <div className="space-y-2 border-b border-[var(--border-subtle)] pb-2.5 text-xs">
          {/* Row 1: 5 Compact Taxon-Group Tabs (mobile-safe single/two row) */}
          <div
            role="tablist"
            aria-label="切換文獻類群"
            className="flex flex-wrap gap-1.5"
          >
            {COLLECTION_GROUPS.map((grp) => {
              const isSelected = grp.id === activeGroupId;
              return (
                <button
                  key={grp.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => {
                    if (!isSelected) {
                      switchCollection(grp.collections[0].id);
                    }
                  }}
                  className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                    isSelected
                      ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  {grp.label}
                </button>
              );
            })}
          </div>

          {/* Row 2: Books within the active taxon group */}
          <div
            role="tablist"
            aria-label="切換文獻書系"
            className="flex flex-wrap gap-1.5"
          >
            {activeGroupDef.collections.map((col) => (
              <button
                key={col.id}
                type="button"
                role="tab"
                aria-selected={activeCollection === col.id}
                onClick={() => switchCollection(col.id)}
                className={`rounded-full px-3 py-1 font-semibold transition-colors ${
                  activeCollection === col.id ? col.activeClass : col.idleClass
                }`}
              >
                {col.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 font-serif-editorial text-base font-bold text-[var(--text-primary)] sm:text-lg">
              <BookOpen className="h-5 w-5 shrink-0 text-[var(--accent-primary)]" />
              {activeCollection === 'hk-biodiversity'
                ? '《香港物種探索》文獻庫（第 1–28 期）'
                : activeCollection === 'jidf-reels'
                  ? '《IDF 香港蜻蜓調查專刊》（Reels 2019 No.30 & 2020 No.31）'
                  : activeCollection === 'cn-spiders-2017'
                    ? '《中國蜘蛛生態大圖鑑》（張志升、王露雨 主編 · 重慶大學出版社）'
                    : activeCollection === 'cn-dragonflies-2019'
                      ? '《中國蜻蜓大圖鑑》上・下冊（張浩淼 著 · 重慶大學出版社）'
                      : activeCollection === 'hksc-birds'
                        ? '《中國香港及華南鳥類野外手冊》（尹璉、費嘉倫、林超英 著）'
                        : activeCollection === 'cn-birds-2021'
                          ? '《中國鳥類觀察手冊》（劉陽、陳水華 主編 · 湖南科學技術出版社）'
                          : activeCollection === 'cn-butterflies-1998'
                            ? '《中國蝴蝶分類與鑑定》（周堯 著 · 河南科學技術出版社）'
                            : activeCollection === 'collins-birds'
                              ? 'Collins Birds of the World（Norman Arlott & Ber van Perlo · William Collins）'
                              : activeCollection === 'tw-butterflies'
                                ? '《臺灣蝶類誌》第一至五卷（徐堉峰等著 · 農委會林務局）'
                                : activeCollection === 'winkler-bird-families'
                                  ? 'Bird Families of the World（Winkler, Billerman & Lovette, 2015）'
                                  : activeCollection === 'elphick-bird-families'
                                    ? 'The Handbook of Bird Families（Jonathan Elphick, 2014）'
                                    : activeCollection === 'beaman-madge-birds'
                                      ? 'The Handbook of Bird Identification（Mark Beaman & Steve Madge）'
                                      : activeCollection === 'gp-butterfly-notes'
                                        ? '綠色力量「蝴蝶普查員」計劃課堂訓練筆記（2022 · 第一及二部份）'
                                        : activeCollection === 'odo-1984'
                                    ? '《中國習見蜻蜓》（隋敬之、孫洪國 編著 · 1984）'
                                    : activeCollection === 'odo-2007'
                                      ? '《中國常見蜻蜓圖說》（何時新等 著 · 2007）'
                                      : activeCollection === 'cn-gomphidae'
                                        ? '《中國春蜓分類》（趙修復 著 · 春蜓科權威專著）'
                                        : activeCollection === 'cn-dielei'
                                          ? '《中國蝶類志》上・下冊（周堯 主編）'
                                          : activeCollection === 'cn-huidie'
                                            ? '《中國灰蝶志》（王敏、范驍凌 著）'
                                            : activeCollection === 'hku-odonata-larvae'
                                              ? 'HKU 香港蜻蜓稚蟲（水蠆）圖鑑（School of Biological Sciences, HKU）'
                                              : activeCollection === 'hku-reptiles'
                                                ? 'HKU 香港爬行動物圖鑑與歷史名錄（School of Biological Sciences, HKU）'
                                                : activeCollection === 'dragonflies-2004'
                                                ? '《香港蜻蜓圖鑑》（第二版，2004 · 韋敬輝等／漁護署）'
                                                : 'Hong Kong Dragonflies（1995 · K.D.P. Wilson／市政局）'}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
              {activeCollection === 'hk-biodiversity' ? (
                <>
                  原整收錄 {bundle.totalIssues} 期共 {bundle.totalPages} 頁全文及第 26 期附表附圖 · 已自動建立{' '}
                  <strong className="text-[var(--accent-primary)]">
                    {bundle.linkedSpeciesCount.toLocaleString()} 種
                  </strong>{' '}
                  物種雙向連結（點擊內文物種名即開詳情）
                </>
              ) : activeCollection === 'jidf-reels' ? (
                jidfFull ? (
                  <>
                    原整收錄 IDF No.30 &amp; No.31 共 {jidfFull.totalPages} 頁（含 Table 2 保育評估名錄與 33 調查點報告）· 已連結{' '}
                    <strong className="text-emerald-700 dark:text-emerald-300">
                      {jidfFull.linkedSpeciesCount} 種
                    </strong>{' '}
                    香港蜻蜓並附 36 張原文表格附圖
                  </>
                ) : (
                  '正在按需解密 Reels (2019 & 2020) IDF 專刊全文…'
                )
              ) : activeCollection === 'cn-spiders-2017' ? (
                cnSpidersBundle ? (
                  <>
                    繁體化收錄全書 {cnSpidersBundle.totalFamilies} 科共{' '}
                    <strong className="text-violet-700 dark:text-violet-300">
                      {cnSpidersBundle.totalSpecies.toLocaleString()} 種
                    </strong>{' '}
                    中國蜘蛛（含香港配對 {cnSpidersBundle.hkMatchedCount} 種）· 按總論＋各科章節收錄並附各科顯微鑑定圖版
                  </>
                ) : (
                  '正在按需解密《中國蜘蛛生態大圖鑑》全文與 71 科索引…'
                )
              ) : activeCollection === 'cn-dragonflies-2019' ? (
                cnDfBundle ? (
                  <>
                    繁體化收錄上・下冊 {cnDfBundle.totalFamilies} 科{' '}
                    {cnDfBundle.totalGenera} 屬共{' '}
                    <strong className="text-sky-700 dark:text-sky-300">
                      {cnDfBundle.totalSpecies.toLocaleString()} 種
                    </strong>{' '}
                    中國蜻蜓（含香港配對 {cnDfBundle.hkMatchedCount} 種、越南配對{' '}
                    {cnDfBundle.vnMatchedCount} 種）· 附形態／翅脈概述圖版
                  </>
                ) : (
                  '正在按需解密《中國蜻蜓大圖鑑》上・下冊全文…'
                )
              ) : activeCollection === 'hksc-birds' ? (
                cnBirdsBundle ? (
                  <>
                    繁體化收錄全書{' '}
                    <strong className="text-cyan-700 dark:text-cyan-300">
                      {cnBirdsBundle.hkscMeta.totalSpecies.toLocaleString()} 種
                    </strong>{' '}
                    香港及華南鳥類野外辨識記述、觀鳥去處、觀鳥年曆與羽區解剖圖解
                  </>
                ) : (
                  '正在按需解密《中國香港及華南鳥類野外手冊》全文…'
                )
              ) : activeCollection === 'cn-birds-2021' ? (
                cnBirdsBundle ? (
                  <>
                    繁體化收錄全書 {cnBirdsBundle.cnMeta.totalFamilies} 科{' '}
                    {cnBirdsBundle.cnMeta.totalGenera} 屬共{' '}
                    <strong className="text-blue-700 dark:text-blue-300">
                      {cnBirdsBundle.cnMeta.totalSpecies.toLocaleString()} 種
                    </strong>{' '}
                    中國鳥類（含香港配對 {cnBirdsBundle.cnMeta.hkMatchedCount} 種）· 附形態結構圖版
                  </>
                ) : (
                  '正在按需解密《中國鳥類觀察手冊》全文…'
                )
              ) : activeCollection === 'cn-butterflies-1998' ? (
                cnButterfliesBundle ? (
                  <>
                    繁體化收錄全書 {cnButterfliesBundle.totalFamilies} 科{' '}
                    <strong className="text-rose-700 dark:text-rose-300">
                      {cnButterfliesBundle.totalGenera.toLocaleString()} 屬
                    </strong>{' '}
                    分類鑑定檔案、{cnButterfliesBundle.totalKeys} 份結構化二歧檢索表及總論＋12 科代表翅脈線描圖版
                  </>
                ) : (
                  '正在按需解密《中國蝴蝶分類與鑑定》全文與檢索表…'
                )
              ) : activeCollection === 'collins-birds' ? (
                collinsBirdsBundle ? (
                  <>
                    完整收錄全球 {collinsBirdsBundle.totalFamilies} 個世界鳥科共{' '}
                    <strong className="text-indigo-700 dark:text-indigo-300">
                      {collinsBirdsBundle.totalSpecies.toLocaleString()} 種
                    </strong>{' '}
                    世界鳥類（含香港配對 {collinsBirdsBundle.hkMatchedCount} 種）· 按鳥綱各目分章收錄體長、鳴聲、生境與全球分佈
                  </>
                ) : (
                  '正在按需解密《Collins Birds of the World》全球鳥類全文…'
                )
              ) : activeCollection === 'tw-butterflies' ? (
                twButterfliesBundle ? (
                  <>
                    中英雙語收錄全 5 卷（鳳蝶／粉蝶／弄蝶／灰蝶／蛺蝶＋圖版標本產地索引）共{' '}
                    <strong className="text-pink-700 dark:text-pink-300">
                      {twButterfliesBundle.totalSpecies.toLocaleString()} 種
                    </strong>{' '}
                    臺灣及東亞蝶類（含香港配對 {twButterfliesBundle.hkMatchedCount} 種）· 附權威臺灣俗名、幼蟲寄主植物與生物學記述
                  </>
                ) : (
                  '正在按需解密《臺灣蝶類誌》全五卷雙語文獻庫…'
                )
              ) : activeCollection === 'winkler-bird-families' ? (
                worldBirdBundle ? (
                  <>
                    收錄 Cornell Lab / Lynx Edicions 權威專著全{' '}
                    <strong className="text-sky-700 dark:text-sky-300">
                      {worldBirdBundle.books.winkler.totalFamilies} 個世界鳥科
                    </strong>{' '}
                    與 {worldBirdBundle.books.winkler.totalOrders} 個鳥目之形態、生境、食性、繁殖、保育與親緣關係結構化專文
                  </>
                ) : (
                  '正在按需解密 Bird Families of the World (Winkler 2015)…'
                )
              ) : activeCollection === 'elphick-bird-families' ? (
                worldBirdBundle ? (
                  <>
                    收錄全{' '}
                    <strong className="text-blue-700 dark:text-blue-300">
                      {worldBirdBundle.books.elphick.totalOrders} 個鳥目、{worldBirdBundle.books.elphick.totalFamilies} 個世界鳥科
                    </strong>{' '}
                    之生態習性與系統演化專述（Jonathan Elphick, 2014）
                  </>
                ) : (
                  '正在按需解密 The Handbook of Bird Families (Elphick 2014)…'
                )
              ) : activeCollection === 'beaman-madge-birds' ? (
                worldBirdBundle ? (
                  <>
                    收錄 {worldBirdBundle.books.beamanMadge.totalFamilies} 個鳥科換羽規律與{' '}
                    <strong className="text-slate-700 dark:text-slate-200">
                      {worldBirdBundle.books.beamanMadge.totalSpecies} 種鳥類
                    </strong>{' '}
                    （含香港配對 {worldBirdBundle.books.beamanMadge.hkMatchedSpecies} 種）之深度羽衣、齡期、換羽與相似種辨識解析
                  </>
                ) : (
                  '正在按需解密 The Handbook of Bird Identification (Beaman & Madge)…'
                )
              ) : activeCollection === 'gp-butterfly-notes' ? (
                hkButterflyNotesBundle ? (
                  <>
                    收錄綠色力量課堂訓練筆記（第一及二部份共 40 頁）、6 大蝶科要點與{' '}
                    <strong className="text-emerald-700 dark:text-emerald-300">
                      {hkButterflyNotesBundle.totalAccounts} 筆
                    </strong>{' '}
                    香港蝴蝶實戰辨認特徵及相似種對比（涵蓋 {hkButterflyNotesBundle.uniqueSpeciesCount} 種香港蝴蝶）
                  </>
                ) : (
                  '正在按需解密綠色力量「蝴蝶普查員」課堂訓練筆記…'
                )
              ) : activeCollection === 'odo-1984' ||
                activeCollection === 'odo-2007' ||
                activeCollection === 'cn-gomphidae' ? (
                cnOdoClassicsBundle ? (
                  <>
                    繁體化收錄中國蜻蜓經典三書共{' '}
                    <strong className="text-teal-700 dark:text-teal-300">
                      {cnOdoClassicsBundle.uniqueSpeciesCount.toLocaleString()} 種
                    </strong>{' '}
                    （含香港配對 {cnOdoClassicsBundle.hkMatchedCount} 種、越南配對{' '}
                    {cnOdoClassicsBundle.vnMatchedCount} 種）及 {cnOdoClassicsBundle.totalKeys}{' '}
                    份系統二歧檢索表
                  </>
                ) : (
                  '正在按需解密中國蜻蜓經典三書全文與檢索表…'
                )
              ) : activeCollection === 'cn-dielei' ||
                activeCollection === 'cn-huidie' ? (
                cnButtMonoBundle ? (
                  <>
                    繁體化收錄《中國蝶類志（上・下冊）》與《中國灰蝶志》共{' '}
                    <strong className="text-purple-700 dark:text-purple-300">
                      {cnButtMonoBundle.uniqueSpeciesCount.toLocaleString()} 種
                    </strong>{' '}
                    （含香港配對 {cnButtMonoBundle.hkMatchedCount} 種）及 {cnButtMonoBundle.totalKeys}{' '}
                    份蝶科／灰蝶科二歧檢索表
                  </>
                ) : (
                  '正在按需解密中國蝶類經典專著全文與檢索表…'
                )
              ) : activeCollection === 'hku-odonata-larvae' ? (
                hkuLarvaeBundle ? (
                  <>
                    原整收錄香港大學生物科學學院{' '}
                    <strong className="text-teal-700 dark:text-teal-300">
                      {hkuLarvaeBundle.totalSpecies} 種
                    </strong>{' '}
                    香港蜻蜓與豆娘稚蟲（水蠆）鑑定指南（香港 2021 名錄配對 {hkuLarvaeBundle.matchedHkCount}{' '}
                    種）、{hkuLarvaeBundle.totalOverviewPlates} 幅解剖對比圖版及{' '}
                    {hkuLarvaeBundle.totalSpeciesPhotos} 張顯微照片（點擊物種詳情頁可按需解密原圖）
                  </>
                ) : (
                  '正在按需解密 HKU 香港蜻蜓稚蟲圖鑑…'
                )
              ) : activeCollection === 'hku-reptiles' ? (
                hkuReptilesBundle ? (
                  <>
                    原整收錄香港大學生物科學學院{' '}
                    <strong className="text-emerald-700 dark:text-emerald-300">
                      {hkuReptilesBundle.totalSpecies} 種
                    </strong>{' '}
                    香港爬行動物（16 龜鱉・23 蜥蜴・55 蛇類，含 {hkuReptilesBundle.venomousCount} 種毒蛇／微毒蛇警示）、《HKU Reptile Checklist》三書歷史學名對照表及 {hkuReptilesBundle.totalPhotos} 張實拍相片
                  </>
                ) : (
                  '正在按需解密 HKU 香港爬行動物圖鑑與 Checklist…'
                )
              ) : dfBooksFull ? (
                <>
                  收錄 {dfBooksFull.collections[activeCollection].totalChapters}{' '}
                  個章節共 {dfBooksFull.collections[activeCollection].totalPages}{' '}
                  頁全文（Apple Vision 雙語 OCR）· 已自動銜接{' '}
                  <strong className="text-amber-700 dark:text-amber-300">
                    {dfBooksFull.collections[activeCollection].linkedSpeciesCount}{' '}
                    種
                  </strong>{' '}
                  香港蜻蜓雙向連結
                </>
              ) : (
                '正在按需解密蜻蜓專著全文文獻庫…'
              )}
            </p>
          </div>

          <div className="flex w-full items-center gap-2 sm:w-auto">
            <div className="relative flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  activeCollection === 'hk-biodiversity'
                    ? '跨 26 期搜尋全文／學名／中文名／關鍵字…'
                    : '於本書搜尋全文／學名／舊名／地點／關鍵字…'
                }
                aria-label="全文搜尋文獻庫"
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] py-1.5 pl-8 pr-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </div>
            {onOpenGlossary && (
              <button
                type="button"
                onClick={() =>
                  onOpenGlossary({
                    initialTab: 'dictionary',
                    initialCategory:
                      activeGroupId === 'birds'
                        ? 'birds'
                        : activeGroupId === 'dragonflies'
                          ? 'odonata'
                          : activeGroupId === 'butterflies'
                            ? 'butterflies'
                            : activeGroupId === 'spiders'
                              ? 'spiders'
                              : activeGroupId === 'reptiles'
                                ? 'reptiles'
                                : 'all',
                  })
                }
                title="即時查閱中英專有名詞詞典與形態形容詞"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--accent-primary)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent-primary)]"
              >
                <BookOpen className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                詞典
              </button>
            )}
          </div>
        </div>

        {/* Cross-Issue Search Results */}
        {searchQuery.trim().length >= 2 && (
          <div className="mt-3 rounded-xl border border-[var(--accent-primary)]/30 bg-[var(--bg-elevated)] p-3">
            <div className="flex items-center justify-between gap-2 pb-2 text-xs">
              <span className="font-semibold text-[var(--text-primary)]">
                全文檢索「{searchQuery.trim()}」：找到 {searchResults.length} 頁
                {searchResults.length >= 50 ? '（顯示前 50 頁）' : ''}
              </span>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-[11px] text-[var(--text-muted)] hover:underline"
              >
                清除搜尋
              </button>
            </div>
            {searchResults.length === 0 ? (
              <p className="py-3 text-center text-xs text-[var(--text-muted)]">
                全 26 期未找到相符內容。
              </p>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {searchResults.map((hit, idx) => (
                  <button
                    key={`${hit.issueId}-${hit.page}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSelectedIssueId(hit.issueId);
                      setSelectedPage(hit.page);
                      setViewMode('page');
                      setActiveHighlight({ term: searchQuery.trim() });
                    }}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-left transition-colors hover:border-[var(--accent-primary)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                      <span className="font-bold text-[var(--accent-primary)]">
                        {hit.issueLabel} · 第 {hit.page} 頁
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {hit.dateLabel} · 頁內連結 {hit.matchedSpeciesCount} 種
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-[var(--text-secondary)]">
                      {hit.snippet}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {isActiveCollectionLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] py-14 text-sm text-[var(--text-muted)]">
          <Loader2 className="h-5 w-5 animate-spin text-amber-600" />
          正在按需解密並載入專著全文文獻庫…
        </div>
      ) : (
      /* Main Split Layout: Issue / Chapter Directory + Reader */
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Desktop Issue / Chapter Sidebar */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-28 max-h-[75dvh] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 shadow-xs space-y-1">
            <p className="px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--text-muted)]">
              {activeCollection === 'hk-biodiversity'
                ? `全部期數（共 ${activeIssues.length} 期）`
                : `全書章節（共 ${activeIssues.length} 章）`}
            </p>
            {activeIssues.map((iss) => {
              const active = iss.id === currentIssue?.id;
              return (
                <button
                  key={iss.id}
                  type="button"
                  onClick={() => selectIssue(iss.id)}
                  className={`w-full rounded-lg px-2.5 py-2 text-left transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-primary)] ring-1 ring-[var(--accent-primary)]/40'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-muted)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 text-xs font-bold">
                    <span className="truncate">{iss.issueLabel}</span>
                    <span className="shrink-0 font-mono-sci text-[10px] opacity-75">
                      {iss.pageCount}p
                    </span>
                  </div>
                  <div className="mt-0.5 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                    <span>{iss.dateLabel || 'AFCD'}</span>
                    <span>{iss.mentionedSpeciesCount} 種連結</span>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Active Issue Reader Column */}
        {currentIssue && (
          <div className="space-y-3 lg:col-span-9">
            {/* Mobile Issue Picker + Prev/Next Issue */}
            <div className="flex items-center gap-2 lg:hidden">
              <select
                aria-label="選擇文獻期數或章節"
                value={currentIssue.id}
                onChange={(e) => selectIssue(e.target.value)}
                className="min-w-0 flex-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)]"
              >
                {activeIssues.map((iss) => (
                  <option key={iss.id} value={iss.id}>
                    {iss.issueLabel} ({iss.dateLabel || `${iss.pageCount}頁`} ·{' '}
                    {iss.mentionedSpeciesCount}種)
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={currentIssueIndex <= 0}
                onClick={() =>
                  currentIssueIndex > 0 &&
                  selectIssue(activeIssues[currentIssueIndex - 1].id)
                }
                aria-label="上一期或上一章"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={currentIssueIndex >= activeIssues.length - 1}
                onClick={() =>
                  currentIssueIndex < activeIssues.length - 1 &&
                  selectIssue(activeIssues[currentIssueIndex + 1].id)
                }
                aria-label="下一期或下一章"
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)] disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {/* Issue Info & Mode Controls */}
            <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent-primary)]">
                      <FileText className="h-3 w-3" /> {currentIssue.issueLabel}
                    </span>
                    {currentIssue.dateLabel && (
                      <span className="rounded-full bg-[var(--bg-muted)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
                        {currentIssue.dateLabel}
                      </span>
                    )}
                    <span className="font-mono-sci text-[11px] text-[var(--text-muted)]">
                      {currentIssue.pageCount} 頁 · {currentIssue.filename}
                    </span>
                  </div>
                  <p className="mt-1.5 line-clamp-2 text-xs text-[var(--text-secondary)]">
                    {currentIssue.highlightTitle}
                  </p>
                </div>

                {/* View Mode Switcher */}
                <div className="inline-flex flex-wrap gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)] p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setViewMode('page')}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                      viewMode === 'page'
                        ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    逐頁閱讀
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('all-pages')}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                      viewMode === 'all-pages'
                        ? 'bg-[var(--accent-primary)] text-white dark:text-[#0c1210]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    全期全文
                  </button>
                  {hasSupplements && (
                    <button
                      type="button"
                      onClick={() => setViewMode('supplements')}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                        viewMode === 'supplements'
                          ? 'bg-amber-600 text-white'
                          : 'text-amber-700 dark:text-amber-300'
                      }`}
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" /> 附表與附圖
                    </button>
                  )}
                  {(activeCollection === 'dragonflies-1995' ||
                    activeCollection === 'dragonflies-2004') &&
                    dfAnatomyDiagrams.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setViewMode('anatomy')}
                        className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                          viewMode === 'anatomy'
                            ? 'bg-amber-600 text-white'
                            : 'text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        <ImageIcon className="h-3.5 w-3.5" /> 解剖與翅脈圖解 (
                        {dfAnatomyDiagrams.length})
                      </button>
                    )}
                  {activeCollection === 'jidf-reels' && (
                    <button
                      type="button"
                      onClick={() => setViewMode('jidf-tables')}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                        viewMode === 'jidf-tables'
                          ? 'bg-emerald-600 text-white'
                          : 'text-emerald-700 dark:text-emerald-300'
                      }`}
                    >
                      <Table2 className="h-3.5 w-3.5" /> 原文表格附圖 (36)
                    </button>
                  )}
                  {(activeCollection === 'cn-spiders-2017' ||
                    activeCollection === 'cn-dragonflies-2019' ||
                    activeCollection === 'hksc-birds' ||
                    activeCollection === 'cn-birds-2021' ||
                    activeCollection === 'cn-butterflies-1998' ||
                    activeCollection === 'hku-odonata-larvae') && (
                    <button
                      type="button"
                      onClick={() => setViewMode('cn-plates')}
                      className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors ${
                        viewMode === 'cn-plates'
                          ? 'bg-violet-600 text-white'
                          : 'text-violet-700 dark:text-violet-300'
                      }`}
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                      {activeCollection === 'cn-spiders-2017'
                        ? '各科顯微鑑定圖版'
                        : activeCollection === 'cn-dragonflies-2019'
                          ? '形態／翅脈概述圖版'
                          : activeCollection === 'hksc-birds' ||
                              activeCollection === 'cn-birds-2021'
                            ? '鳥類羽區／形態圖版'
                            : activeCollection === 'hku-odonata-larvae'
                              ? 'HKU 稚蟲 13 幅解剖對比圖版'
                              : '形態與 12 科翅脈線描圖版'}
                    </button>
                  )}
                </div>
              </div>

              {/* Jump Highlight Banner */}
              {activeHighlight && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/12 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">
                  <span>
                    <Sparkles className="mr-1 inline h-3.5 w-3.5" />
                    已定位至關鍵字／物種：
                    <strong>
                      {activeHighlight.label || activeHighlight.term}
                    </strong>
                    （頁內已以琥珀色高亮標示）
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveHighlight(null)}
                    className="rounded px-1.5 py-0.5 text-[11px] hover:bg-amber-500/20"
                  >
                    清除標示
                  </button>
                </div>
              )}

              {/* Issue Mentioned Species Chips */}
              {currentIssue.mentionedSpecies.length > 0 && (
                <div>
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Layers className="h-3.5 w-3.5 text-[var(--accent-primary)]" />
                      本期雙向連結物種（{currentIssue.mentionedSpecies.length}{' '}
                      種，點擊開啟詳情）
                    </span>
                    {currentIssue.mentionedSpecies.length > 14 && (
                      <button
                        type="button"
                        onClick={() => setShowAllIssueSpecies((v) => !v)}
                        className="font-medium text-[var(--accent-primary)] hover:underline"
                      >
                        {showAllIssueSpecies
                          ? '收合清單'
                          : `展開全部 ${currentIssue.mentionedSpecies.length} 種`}
                      </button>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {(showAllIssueSpecies
                      ? currentIssue.mentionedSpecies
                      : currentIssue.mentionedSpecies.slice(0, 14)
                    ).map((sp) => (
                      <button
                        key={sp.k}
                        type="button"
                        onClick={() =>
                          handleOpenMentionedSpecies(sp.k, sp.s, sp.z)
                        }
                        className="inline-flex items-center gap-1 rounded-full border border-teal-500/30 bg-teal-500/8 px-2 py-0.5 text-[11px] text-[var(--text-primary)] hover:border-teal-500 hover:bg-teal-500/18"
                      >
                        {sp.z && <span className="font-semibold">{sp.z}</span>}
                        <span className="font-mono-sci italic text-[10px] text-[var(--text-secondary)]">
                          {sp.s}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>

            {/* VIEW 1: Single Page Reader */}
            {viewMode === 'page' && currentPageRecord && (
              <article
                aria-label={`${currentIssue.issueLabel} 第 ${currentPageRecord.p} 頁全文`}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5 space-y-4"
              >
                {/* Page Controls Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-[var(--text-primary)]">
                      第 {currentPageRecord.p} / {currentIssue.pageCount} 頁
                    </span>
                    <select
                      aria-label="跳至頁碼"
                      value={currentPageRecord.p}
                      onChange={(e) => setSelectedPage(Number(e.target.value))}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]"
                    >
                      {currentIssue.pages.map((pg) => (
                        <option key={pg.p} value={pg.p}>
                          第 {pg.p} 頁
                          {pg.mentions.length > 0
                            ? ` (${pg.mentions.length} 種)`
                            : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={currentPageRecord.p <= 1}
                      onClick={() =>
                        setSelectedPage((p) => Math.max(1, p - 1))
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> 上一頁
                    </button>
                    <button
                      type="button"
                      disabled={currentPageRecord.p >= currentIssue.pageCount}
                      onClick={() =>
                        setSelectedPage((p) =>
                          Math.min(currentIssue.pageCount, p + 1)
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2.5 py-1 font-medium text-[var(--text-primary)] hover:bg-[var(--bg-muted)] disabled:opacity-40"
                    >
                      下一頁 <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {/* Page Mentioned Species Pills */}
                {currentPageRecord.mentions.length > 0 && (
                  <div className="rounded-lg bg-[var(--bg-elevated)] p-2.5">
                    <p className="text-[11px] font-semibold text-[var(--text-muted)]">
                      本頁提及物種（{currentPageRecord.mentions.length} 種）：
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {currentPageRecord.mentions.map((m) => (
                        <button
                          key={m.k}
                          type="button"
                          onClick={() =>
                            handleOpenMentionedSpecies(m.k, m.s, m.z)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-teal-500/30 bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--accent-primary)] hover:bg-teal-500/12"
                        >
                          {m.z ? <span className="font-bold">{m.z}</span> : null}
                          <span className="font-mono-sci italic">{m.s}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Full Linked Page Text */}
                {renderLinkedParagraphs(
                  currentPageRecord.text,
                  currentPageRecord.mentions,
                  activeHighlight?.term
                )}
              </article>
            )}

            {/* VIEW 2: Full Issue Continuous Reader */}
            {viewMode === 'all-pages' && (
              <div className="space-y-4">
                {currentIssue.pages.map((pg) => (
                  <article
                    key={pg.p}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs sm:p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-2 text-xs">
                      <span className="font-bold text-[var(--accent-primary)]">
                        {currentIssue.issueLabel} · 第 {pg.p} 頁
                      </span>
                      {pg.mentions.length > 0 && (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          提及 {pg.mentions.length} 種物種
                        </span>
                      )}
                    </div>
                    {renderLinkedParagraphs(
                      pg.text,
                      pg.mentions,
                      activeHighlight?.term
                    )}
                  </article>
                ))}
              </div>
            )}

            {/* VIEW 3: Issue 26 Supplementary Tables (S1, S2) & Figures (S1, S2) */}
            {viewMode === 'supplements' && hasSupplements && (
              <div
                aria-label="第 26 期補充附表與附圖"
                className="space-y-4"
              >
                {issueSupplements.tables.map((tbl) => (
                  <section
                    key={tbl.name}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="flex items-center gap-1.5 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                        <Table2 className="h-4 w-4 text-amber-600" />
                        附表 {tbl.name}（HKBiodiv26_Tables_S1_S2.xlsx · 共{' '}
                        {tbl.rows.length} 列）
                      </h3>
                      {tbl.mentions.length > 0 && (
                        <span className="rounded-full bg-teal-500/12 px-2 py-0.5 text-[11px] font-medium text-teal-700 dark:text-teal-300">
                          表內已連結 {tbl.mentions.length} 種物種
                        </span>
                      )}
                    </div>

                    <div className="max-h-96 overflow-auto rounded-lg border border-[var(--border-subtle)]">
                      <table className="w-full border-collapse text-left text-xs">
                        <tbody className="divide-y divide-[var(--border-subtle)]">
                          {tbl.rows.map((row, rIdx) => (
                            <tr
                              key={rIdx}
                              className={
                                rIdx < 2
                                  ? 'bg-[var(--bg-muted)]/70 font-semibold text-[var(--text-primary)]'
                                  : 'hover:bg-[var(--bg-elevated)]'
                              }
                            >
                              {row.map((cell, cIdx) => {
                                const segs =
                                  rIdx >= 2 && tbl.mentions.length > 0
                                    ? buildLinkedSegments(
                                        cell,
                                        tbl.mentions,
                                        activeHighlight?.term
                                      )
                                    : [{ text: cell }];
                                return (
                                  <td
                                    key={cIdx}
                                    className="whitespace-nowrap px-2.5 py-1.5 text-[var(--text-secondary)]"
                                  >
                                    {segs.map((seg, sIdx) =>
                                      seg.mention ? (
                                        <button
                                          key={sIdx}
                                          type="button"
                                          onClick={() =>
                                            handleOpenMentionedSpecies(
                                              seg.mention!.k,
                                              seg.mention!.s,
                                              seg.mention!.z
                                            )
                                          }
                                          className="rounded bg-teal-500/12 px-1 font-medium text-teal-800 underline decoration-dotted hover:bg-teal-500/25 dark:text-teal-300"
                                        >
                                          {seg.text}
                                        </button>
                                      ) : (
                                        <span key={sIdx}>{seg.text}</span>
                                      )
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                ))}

                {issueSupplements.figures.length > 0 && (
                  <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 shadow-xs space-y-3">
                    <h3 className="flex items-center gap-1.5 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                      <ImageIcon className="h-4 w-4 text-amber-600" />
                      第 26 期補充附圖（點擊放大檢視）
                    </h3>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {issueSupplements.figures.map((fig) => (
                        <figure
                          key={fig.id}
                          className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setZoomedFigure({
                                title: fig.title,
                                dataUri: fig.dataUri,
                              })
                            }
                            className="block w-full overflow-hidden rounded-lg bg-white"
                          >
                            <img
                              src={fig.dataUri}
                              alt={fig.title}
                              className="h-auto w-full object-contain"
                            />
                          </button>
                          <figcaption className="mt-2 flex items-center justify-between text-xs text-[var(--text-muted)]">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {fig.title}
                            </span>
                            <span className="font-mono-sci text-[10px]">
                              {fig.filename}
                            </span>
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* VIEW 4: Dragonfly Anatomy & Wing Venation Reference Plates (2004 p.12–18) */}
            {viewMode === 'anatomy' &&
              activeCollection !== 'hk-biodiversity' &&
              dfAnatomyDiagrams.length > 0 && (
                <section
                  aria-label="蜻蜓解剖與翅脈術語圖解"
                  className="rounded-xl border border-amber-500/35 bg-[var(--bg-surface)] p-4 shadow-xs space-y-3"
                >
                  <div>
                    <h3 className="flex items-center gap-1.5 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                      <ImageIcon className="h-4 w-4 text-amber-600" />
                      蜻蜓解剖與翅脈術語圖解（《香港蜻蜓圖鑑》2004 p.12–18 · 點擊放大）
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      配合二歧檢索表與形態記述對照頭、胸、腹、翅脈符號（Pt, N, Arc, Ax, Px, q, T, sT, CuP）與稚蟲結構。
                    </p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {dfAnatomyDiagrams.map((diag) => (
                      <figure
                        key={diag.id}
                        className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setZoomedFigure({
                              title: diag.titleZh,
                              dataUri: diag.dataUri,
                            })
                          }
                          className="block w-full overflow-hidden rounded-lg bg-white"
                        >
                          <img
                            src={diag.dataUri}
                            alt={diag.titleZh}
                            loading="lazy"
                            className="h-auto w-full object-contain"
                          />
                        </button>
                        <figcaption className="mt-2 space-y-0.5 text-xs">
                          <p className="font-bold text-[var(--text-primary)]">
                            {diag.titleZh}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)]">
                            {diag.captionZh || diag.titleEn}
                          </p>
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </section>
              )}
            {/* VIEW 5: Reels (2019 & 2020) Original Published Table Plates (Lazy-Loaded) */}
            {viewMode === 'jidf-tables' && activeCollection === 'jidf-reels' && (
              <section
                aria-label="Reels 2019 2020 原文表格附圖"
                className="rounded-xl border border-emerald-500/35 bg-[var(--bg-surface)] p-4 shadow-xs space-y-3"
              >
                <div>
                  <h3 className="flex items-center gap-1.5 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                    <Table2 className="h-4 w-4 text-emerald-600" />
                    Reels (2019 &amp; 2020) 原文核心表格高清晰附圖（點擊放大核對）
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    包含 IDF No.30 Table 2（香港蜻蜓保育評估全表）與 Figure 3，以及 IDF No.31 Table 1–2（地點保育排名）與 Appendix 1.1–1.3（33 點×物種矩陣）。
                  </p>
                </div>
                {loadingJidfPlates && jidfPlates.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
                    <Loader2 className="h-4 w-4 animate-spin text-emerald-600" />
                    正在按需解密 36 張原文表格附圖…
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                    {jidfPlates.map((plt) => (
                      <figure
                        key={plt.id}
                        className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setZoomedFigure({
                              title: plt.title,
                              dataUri: plt.dataUri,
                            })
                          }
                          className="block w-full overflow-hidden rounded-lg bg-white"
                        >
                          <img
                            src={plt.dataUri}
                            alt={plt.title}
                            loading="lazy"
                            className="h-auto w-full object-contain"
                          />
                        </button>
                        <figcaption className="mt-2 text-xs font-semibold text-[var(--text-primary)]">
                          {plt.title}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                )}
              </section>
            )}
            {/* VIEW 6: Chinese Spiders / Dragonflies / Birds / Butterflies Diagnostic & Overview Plates (Lazy-Loaded) */}
            {viewMode === 'cn-plates' &&
              (activeCollection === 'cn-spiders-2017' ||
                activeCollection === 'cn-dragonflies-2019' ||
                activeCollection === 'hksc-birds' ||
                activeCollection === 'cn-birds-2021' ||
                activeCollection === 'cn-butterflies-1998') && (
                <section
                  aria-label="專著關鍵鑑定圖版"
                  className="rounded-xl border border-violet-500/35 bg-[var(--bg-surface)] p-4 shadow-xs space-y-3"
                >
                  <div>
                    <h3 className="flex items-center gap-1.5 font-serif-editorial text-sm font-bold text-[var(--text-primary)]">
                      <ImageIcon className="h-4 w-4 text-violet-600" />
                      {activeCollection === 'cn-spiders-2017'
                        ? '《中國蜘蛛生態大圖鑑》各科顯微鑑定與代表圖版（點擊放大）'
                        : activeCollection === 'cn-dragonflies-2019'
                          ? '《中國蜻蜓大圖鑑》總論形態、翅脈與特徵圖版（點擊放大）'
                          : activeCollection === 'hksc-birds' ||
                              activeCollection === 'cn-birds-2021'
                            ? '鳥類羽區結構、飛羽與形態圖解（點擊放大）'
                            : '《中國蝴蝶分類與鑑定》形態總論與 12 科代表翅脈線描圖版（點擊放大）'}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      按需延遲解密載入原書關鍵鑑定與形態圖版，方便對照科屬辨識特徵。
                    </p>
                  </div>
                  {isActiveCnPlatesLoading ? (
                    <div className="flex items-center justify-center gap-2 py-12 text-xs text-[var(--text-muted)]">
                      <Loader2 className="h-4 w-4 animate-spin text-violet-600" />
                      正在按需解密關鍵鑑定圖版…
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {activeCnPlates.map((plt) => (
                        <figure
                          key={plt.id}
                          className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setZoomedFigure({
                                title: plt.titleZh,
                                dataUri: plt.dataUri,
                              })
                            }
                            className="block w-full overflow-hidden rounded-lg bg-white"
                          >
                            <img
                              src={plt.dataUri}
                              alt={plt.titleZh}
                              loading="lazy"
                              className="h-auto w-full object-contain"
                            />
                          </button>
                          <figcaption className="mt-2 space-y-0.5 text-xs">
                            <p className="font-bold text-[var(--text-primary)]">
                              {plt.titleZh}
                            </p>
                            {plt.subtitleZh && (
                              <p className="text-[11px] text-[var(--text-muted)]">
                                {plt.subtitleZh}
                              </p>
                            )}
                          </figcaption>
                        </figure>
                      ))}
                    </div>
                  )}
                </section>
              )}
          </div>
        )}
      </div>
      )}

      {/* Zoomed Supplementary Figure Modal */}
      {zoomedFigure && (
        <div
          className="fixed inset-0 z-[1300] flex items-center justify-center bg-black/75 p-3 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={zoomedFigure.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setZoomedFigure(null);
          }}
        >
          <div className="max-h-[92dvh] max-w-5xl overflow-auto rounded-2xl bg-[var(--bg-surface)] p-3 shadow-2xl">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[var(--text-primary)]">
                {zoomedFigure.title}
              </span>
              <button
                type="button"
                onClick={() => setZoomedFigure(null)}
                aria-label="關閉附圖預覽"
                className="rounded-lg border border-[var(--border-subtle)] p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <img
              src={zoomedFigure.dataUri}
              alt={zoomedFigure.title}
              className="h-auto max-h-[82dvh] w-auto rounded-lg bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
}
