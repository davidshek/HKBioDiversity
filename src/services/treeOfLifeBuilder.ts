import type {
  BioKingdom,
  GenusHKPhotoSpecies,
  OfficialChecklistSpecies,
  TreeTaxonRank,
} from '../types/biodiversity';
import { extractGenusName, normalizeBinomialKey } from './officialChecklist';

export interface TreeTaxonNode {
  /** Canonical stable key: `${rank}:${scientificName}` (parent-disambiguated on homonym collision) */
  key: string;
  rank: TreeTaxonRank;
  scientificName: string;
  zhName: string;
  kingdom: BioKingdom;
  parentKey: string | null;
  ancestorKeys: string[];
  childrenKeys: string[];
  speciesCount: number;
  genusCount: number;
  /** Phylogenetic / systematic sequence rank (lower = more basal / earlier in systematic order) */
  phyloRankOrder: number;
  /** Optional phylogenetic subclade label (e.g. Subfamily under Family, Suborder/Superfamily under Order) */
  subcladeName?: string;
  subcladeZh?: string;
  /** True for reference study families/genera added from authoritative monographs (not yet in official HK checklist) */
  isStudyReferenceOnly?: boolean;
  /** Optional short study source badge (e.g. '世界蜘蛛科' or '中國大圖鑑') */
  studySourceTag?: string;
  /** Optional count of study species from《中國蜘蛛生態大圖鑑》/《中國蜻蜓大圖鑑》under this node */
  cnStudySpeciesCount?: number;
  /** Populated only for rank === 'genus' */
  species: OfficialChecklistSpecies[];
}

export interface TreeOfLifeIndex {
  rootKeys: string[];
  byKey: Record<string, TreeTaxonNode>;
  totalSpecies: number;
  totalGenera: number;
  totalNodes: number;
}

export interface BuildTreeOfLifeOptions {
  /** Optional map of normalized scientific name (lowercase exact or binomial) -> Clements/eBird taxonOrder */
  ebirdOrderBySci?: Record<string, number>;
  /** Optional world spider families (Jocqué & Dippenaar-Schoeman 2007) injected under Arachnida -> Araneae for learning */
  extraSpiderFamilies?: Array<{
    family: string;
    zhName: string;
    clade: string;
  }>;
  /** Optional Chinese Spider Atlas (71 families, 1,139 species) genera injected under Arachnida -> Araneae */
  extraCnSpiderGenera?: Array<{
    genus: string;
    genusZh: string;
    family: string;
    familyZh: string;
    speciesCount: number;
  }>;
  /** Optional Chinese Dragonfly Atlas (23 families, 175 genera, 820 species) genera injected under Insecta -> Odonata */
  extraCnDragonflyGenera?: Array<{
    genus: string;
    genusZh: string;
    family: string;
    familyZh: string;
    suborder: string;
    suborderZh: string;
    speciesCount: number;
  }>;
  /** Optional Chinese Birds Field Guide (1,491 species) genera injected under Chordata -> Aves */
  extraCnBirdGenera?: Array<{
    genus: string;
    family: string;
    familyZh: string;
    order: string;
    orderZh: string;
    speciesCount: number;
  }>;
  /** Optional Chinese Butterflies Classification & Identification (Chou Io) genera injected under Insecta -> Lepidoptera */
  extraCnButterflyGenera?: Array<{
    genus: string;
    genusZh: string;
    family: string;
    familyZh: string;
  }>;
  /** Optional Collins Birds of the World (~249 world bird families) injected under Chordata -> Aves */
  extraCollinsBirdFamilies?: Array<{
    family: string;
    zhName: string;
    enName?: string;
    order: string;
    orderZh: string;
    speciesCount: number;
  }>;
  /** Optional Butterfly Fauna of Taiwan (Vol. 1-5) genera injected under Insecta -> Lepidoptera */
  extraTwButterflyGenera?: Array<{
    genus: string;
    genusZh: string;
    family: string;
    familyZh: string;
    speciesCount: number;
  }>;
}

export type TreeChildSortMode = 'phylo' | 'alpha' | 'count';

export const TREE_RANK_META: Record<
  TreeTaxonRank,
  { zh: string; en: string; nextRank: TreeTaxonRank | null }
> = {
  kingdom: { zh: '界', en: 'Kingdom', nextRank: 'phylum' },
  phylum: { zh: '門', en: 'Phylum', nextRank: 'class' },
  class: { zh: '綱', en: 'Class', nextRank: 'order' },
  order: { zh: '目', en: 'Order', nextRank: 'family' },
  family: { zh: '科', en: 'Family', nextRank: 'genus' },
  genus: { zh: '屬', en: 'Genus', nextRank: null },
};

const KINGDOM_ZH_FALLBACK: Record<BioKingdom, string> = {
  Animalia: '動物界',
  Plantae: '植物界',
  Algae: '海藻',
  Fungi: '真菌界',
};

/**
 * Phylogenetic kingdom ordering:
 * Opisthokonta (Animalia, Fungi) -> Archaeplastida (Plantae, Algae)
 */
const KINGDOM_SORT_ORDER: Record<BioKingdom, number> = {
  Animalia: 0,
  Fungi: 1,
  Plantae: 2,
  Algae: 3,
};

/**
 * Authoritative basal-to-derived phylogenetic sequences for major HK clades:
 * - Animalia phyla (Radiata -> Lophotrochozoa -> Ecdysozoa -> Deuterostomia)
 * - Chordata & Arthropoda classes
 * - Hexapoda / Insecta orders (Misof et al. 2014, Science 346:763–767)
 * - Vertebrate non-avian orders (Amphibia, Reptilia, Mammalia)
 * - Vascular Plant classes (Polypodiopsida -> Pinopsida -> Liliopsida -> Magnoliopsida)
 */
const PHYLUM_PHYLO_ORDER: Record<string, number> = {
  Porifera: 5,
  Cnidaria: 10,
  Platyhelminthes: 15,
  Sipuncula: 20,
  Annelida: 25,
  Mollusca: 30,
  Arthropoda: 40,
  Echinodermata: 50,
  Chordata: 60,
  'Marine Invertebrates': 90,
  Tracheophyta: 10,
  Basidiomycota: 10,
  'Marine Algae': 10,
};

const CLASS_PHYLO_ORDER: Record<string, number> = {
  // Chordata
  Elasmobranchii: 10,
  Chondrichthyes: 11,
  Actinopterygii: 20,
  Actinopteri: 21,
  Amphibia: 30,
  Reptilia: 40,
  Aves: 50,
  Mammalia: 60,
  // Arthropoda (Chelicerata -> Crustacea -> Hexapoda)
  Arachnida: 10,
  Thecostraca: 20,
  Malacostraca: 30,
  Entognatha: 40,
  Insecta: 50,
  // Plantae (Tracheophyta)
  Polypodiopsida: 10,
  Pinopsida: 20,
  Liliopsida: 30,
  Magnoliopsida: 40,
};

const ORDER_PHYLO_ORDER: Record<string, number> = {
  // Hexapoda / Insecta (Misof et al. 2014 phylogenomics)
  Protura: 10,
  Collembola: 11,
  Diplura: 12,
  Archaeognatha: 20,
  Zygentoma: 21,
  Ephemeroptera: 30,
  Odonata: 31,
  Plecoptera: 40,
  Dermaptera: 41,
  Zoraptera: 42,
  Orthoptera: 43,
  Phasmida: 44,
  Embioptera: 45,
  Mantodea: 46,
  Blattodea: 47,
  Blattaria: 48,
  Isoptera: 49,
  Psocoptera: 50,
  Phthiraptera: 51,
  Thysanoptera: 52,
  Hemiptera: 53,
  Hymenoptera: 60,
  Strepsiptera: 61,
  Coleoptera: 62,
  Raphidioptera: 63,
  Megaloptera: 64,
  Neuroptera: 65,
  Trichoptera: 66,
  Lepidoptera: 67,
  Mecoptera: 68,
  Siphonaptera: 69,
  Diptera: 70,
  // Amphibia
  Caudata: 10,
  Anura: 20,
  // Reptilia
  Testudines: 10,
  Crocodilia: 20,
  Squamata: 30,
  // Mammalia
  Eulipotyphla: 10,
  Soricomorpha: 11,
  Chiroptera: 20,
  Pholidota: 30,
  Carnivora: 40,
  Artiodactyla: 50,
  Cetartiodactyla: 51,
  Cetacea: 52,
  Lagomorpha: 60,
  Rodentia: 70,
  Primates: 80,
};

function cleanRankName(raw: string | undefined, fallback: string): string {
  const trimmed = String(raw || '').trim();
  return trimmed || fallback;
}

function makeBaseKey(
  rank: TreeTaxonRank,
  sciName: string,
  kingdom: BioKingdom
): string {
  if (rank === 'kingdom') return `kingdom:${kingdom}`;
  // Scope generic placeholder labels by kingdom so Animalia/Plantae Unplaced never collide
  if (sciName.startsWith('Unplaced')) {
    return `${rank}:${kingdom}:${sciName}`;
  }
  return `${rank}:${sciName}`;
}

function resolveEBirdOrder(
  sp: OfficialChecklistSpecies,
  ebirdOrderBySci?: Record<string, number>
): number | null {
  if (typeof sp.ebirdTaxonOrder === 'number' && Number.isFinite(sp.ebirdTaxonOrder)) {
    return sp.ebirdTaxonOrder;
  }
  if (!ebirdOrderBySci) return null;
  const exact = sp.scientificName.trim().toLowerCase();
  if (typeof ebirdOrderBySci[exact] === 'number') {
    return ebirdOrderBySci[exact];
  }
  const bin = normalizeBinomialKey(sp.scientificName);
  if (bin && typeof ebirdOrderBySci[bin] === 'number') {
    return ebirdOrderBySci[bin];
  }
  return null;
}

export function sortTreeChildNodes(
  nodes: TreeTaxonNode[],
  mode: TreeChildSortMode
): TreeTaxonNode[] {
  const copy = [...nodes];
  if (mode === 'alpha') {
    return copy.sort((a, b) => a.scientificName.localeCompare(b.scientificName));
  }
  if (mode === 'count') {
    return copy.sort((a, b) => {
      if (b.speciesCount !== a.speciesCount) {
        return b.speciesCount - a.speciesCount;
      }
      return a.scientificName.localeCompare(b.scientificName);
    });
  }
  // Default: 'phylo' (Phylogenetic / Systematic sequence)
  return copy.sort((a, b) => {
    if (a.phyloRankOrder !== b.phyloRankOrder) {
      return a.phyloRankOrder - b.phyloRankOrder;
    }
    return a.scientificName.localeCompare(b.scientificName);
  });
}

/**
 * Builds an in-memory multi-kingdom Tree of Life across all official HK species
 * (Kingdom -> Phylum -> Class -> Order -> Family -> Genus -> Species).
 *
 * Guarantees:
 * 1. 100% completeness with ZERO homonym/cross-family node drops: first-seen nodes
 *    retain backward-compatible canonical keys (`rank:sciName`), while cross-family or
 *    cross-kingdom homonyms under a different parent receive a parent-scoped key
 *    (`${rank}:${sciName}@@${parentKey}`).
 * 2. Phylogenetic / systematic default ordering across all ranks (Kingdom -> Genus),
 *    preserving Clements/eBird taxonOrder for birds, Misof (2014) order phylogeny +
 *    suborder/superfamily/subfamily grouping for insects, and systematic checklist
 *    order for all other clades.
 */
export function buildTreeOfLife(
  speciesList: OfficialChecklistSpecies[],
  options?: BuildTreeOfLifeOptions
): TreeOfLifeIndex {
  const ebirdOrderBySci = options?.ebirdOrderBySci;
  const byKey: Record<string, TreeTaxonNode> = {};
  const childSets = new Map<string, Set<string>>();
  const genusSets = new Map<string, Set<string>>();
  const rootSet = new Set<string>();
  const firstParentByBaseKey = new Map<string, string | null>();
  const minSpeciesSeqByNode = new Map<string, number>();
  const minSubcladeSeq = new Map<string, number>();

  function resolveScopedNodeKey(
    rank: TreeTaxonRank,
    sciName: string,
    kingdom: BioKingdom,
    parentKey: string | null
  ): string {
    const baseKey = makeBaseKey(rank, sciName, kingdom);
    if (!firstParentByBaseKey.has(baseKey)) {
      firstParentByBaseKey.set(baseKey, parentKey);
      return baseKey;
    }
    if (firstParentByBaseKey.get(baseKey) === parentKey) {
      return baseKey;
    }
    return `${baseKey}@@${parentKey ?? 'root'}`;
  }

  function ensureNode(params: {
    key: string;
    rank: TreeTaxonRank;
    scientificName: string;
    zhName: string;
    kingdom: BioKingdom;
    parentKey: string | null;
    ancestorKeys: string[];
    subcladeName?: string;
    subcladeZh?: string;
  }): TreeTaxonNode {
    const existing = byKey[params.key];
    if (existing) {
      if (!existing.zhName && params.zhName) {
        existing.zhName = params.zhName;
      }
      if (!existing.subcladeName && params.subcladeName) {
        existing.subcladeName = params.subcladeName;
      }
      if (!existing.subcladeZh && params.subcladeZh) {
        existing.subcladeZh = params.subcladeZh;
      }
      return existing;
    }
    const created: TreeTaxonNode = {
      key: params.key,
      rank: params.rank,
      scientificName: params.scientificName,
      zhName: params.zhName,
      kingdom: params.kingdom,
      parentKey: params.parentKey,
      ancestorKeys: params.ancestorKeys,
      childrenKeys: [],
      speciesCount: 0,
      genusCount: 0,
      phyloRankOrder: Number.MAX_SAFE_INTEGER,
      subcladeName: params.subcladeName || undefined,
      subcladeZh: params.subcladeZh || undefined,
      species: [],
    };
    byKey[params.key] = created;
    childSets.set(params.key, new Set());
    genusSets.set(params.key, new Set());
    if (params.parentKey === null) {
      rootSet.add(params.key);
    } else {
      childSets.get(params.parentKey)?.add(params.key);
    }
    return created;
  }

  // Also keep per-species systematic sequence so species within a genus stay phylogenetically ordered
  const speciesSeqById = new Map<string, number>();

  for (let idx = 0; idx < speciesList.length; idx++) {
    const sp = speciesList[idx];
    const kingdom = (sp.kingdom || 'Animalia') as BioKingdom;
    const kingdomZh = sp.kingdomZh || KINGDOM_ZH_FALLBACK[kingdom] || kingdom;
    const phylum = cleanRankName(sp.phylum, `Unplaced Phylum (${kingdom})`);
    const phylumZh =
      sp.phylumZh?.trim() || (phylum.startsWith('Unplaced') ? '未歸類門' : '');
    const className = cleanRankName(
      sp.className,
      sp.hkbihGroupZh ? `Group ${sp.hkbihGroupZh}` : `Unplaced Class (${phylum})`
    );
    const classZh = sp.classZh?.trim() || sp.hkbihGroupZh?.trim() || '';
    const order = cleanRankName(sp.order, `Unplaced Order (${className})`);
    const orderZh = sp.orderZh?.trim() || '';
    const family = cleanRankName(sp.family, `Unplaced Family (${order})`);
    const familyZh = sp.familyZh?.trim() || '';
    const genus = cleanRankName(
      sp.genus || sp.scientificName.trim().split(/\s+/)[0],
      `Unplaced Genus (${family})`
    );
    const genusZh = sp.genusZh?.trim() || '';

    const familySubcladeName =
      sp.superfamily?.trim() || sp.suborder?.trim() || '';
    const familySubcladeZh =
      sp.superfamilyZh?.trim() || sp.suborderZh?.trim() || '';
    const genusSubcladeName = sp.subfamily?.trim() || '';
    const genusSubcladeZh = sp.subfamilyZh?.trim() || '';

    const kKey = resolveScopedNodeKey('kingdom', kingdom, kingdom, null);
    const pKey = resolveScopedNodeKey('phylum', phylum, kingdom, kKey);
    const cKey = resolveScopedNodeKey('class', className, kingdom, pKey);
    const oKey = resolveScopedNodeKey('order', order, kingdom, cKey);
    const fKey = resolveScopedNodeKey('family', family, kingdom, oKey);
    const gKey = resolveScopedNodeKey('genus', genus, kingdom, fKey);

    const kNode = ensureNode({
      key: kKey,
      rank: 'kingdom',
      scientificName: kingdom,
      zhName: kingdomZh,
      kingdom,
      parentKey: null,
      ancestorKeys: [],
    });
    const pNode = ensureNode({
      key: pKey,
      rank: 'phylum',
      scientificName: phylum,
      zhName: phylumZh,
      kingdom,
      parentKey: kKey,
      ancestorKeys: [kKey],
    });
    const cNode = ensureNode({
      key: cKey,
      rank: 'class',
      scientificName: className,
      zhName: classZh,
      kingdom,
      parentKey: pKey,
      ancestorKeys: [kKey, pKey],
    });
    const oNode = ensureNode({
      key: oKey,
      rank: 'order',
      scientificName: order,
      zhName: orderZh,
      kingdom,
      parentKey: cKey,
      ancestorKeys: [kKey, pKey, cKey],
    });
    const fNode = ensureNode({
      key: fKey,
      rank: 'family',
      scientificName: family,
      zhName: familyZh,
      kingdom,
      parentKey: oKey,
      ancestorKeys: [kKey, pKey, cKey, oKey],
      subcladeName: familySubcladeName,
      subcladeZh: familySubcladeZh,
    });
    const gNode = ensureNode({
      key: gKey,
      rank: 'genus',
      scientificName: genus,
      zhName: genusZh,
      kingdom,
      parentKey: fKey,
      ancestorKeys: [kKey, pKey, cKey, oKey, fKey],
      subcladeName: genusSubcladeName,
      subcladeZh: genusSubcladeZh,
    });

    // Systematic sequence priority for this species:
    // 1. Exact Clements/eBird taxonOrder for birds (scaled under 1_000_000)
    // 2. AFCD checklist page & original systematic index otherwise
    const ebirdOrd = resolveEBirdOrder(sp, ebirdOrderBySci);
    const speciesSeq =
      ebirdOrd !== null
        ? ebirdOrd
        : typeof sp.pdfPage === 'number' && sp.pdfPage > 0
          ? 1_000_000 + sp.pdfPage * 100_000 + idx
          : 500_000_000 + idx;
    speciesSeqById.set(sp.id, speciesSeq);

    const chain = [kNode, pNode, cNode, oNode, fNode, gNode];
    for (const n of chain) {
      n.speciesCount++;
      genusSets.get(n.key)?.add(gKey);
      const prevSeq = minSpeciesSeqByNode.get(n.key);
      if (prevSeq === undefined || speciesSeq < prevSeq) {
        minSpeciesSeqByNode.set(n.key, speciesSeq);
      }
    }

    // Track earliest systematic sequence for each (parentKey, subcladeName) group
    // so sister families/genera in the same suborder/superfamily/subfamily cluster together
    if (familySubcladeName) {
      const scKey = `${oKey}::${familySubcladeName.toLowerCase()}`;
      const prevSc = minSubcladeSeq.get(scKey);
      if (prevSc === undefined || speciesSeq < prevSc) {
        minSubcladeSeq.set(scKey, speciesSeq);
      }
    }
    if (genusSubcladeName) {
      const scKey = `${fKey}::${genusSubcladeName.toLowerCase()}`;
      const prevSc = minSubcladeSeq.get(scKey);
      if (prevSc === undefined || speciesSeq < prevSc) {
        minSubcladeSeq.set(scKey, speciesSeq);
      }
    }

    gNode.species.push(sp);
  }

  // Inject authoritative world spider families (Jocqué & Dippenaar-Schoeman 2007) under Animalia -> Arthropoda -> Arachnida -> Araneae
  const extraSpiders = options?.extraSpiderFamilies;
  if (extraSpiders && extraSpiders.length > 0) {
    const kKey = 'kingdom:Animalia';
    const kNode = ensureNode({
      key: kKey,
      rank: 'kingdom',
      scientificName: 'Animalia',
      zhName: '動物界',
      kingdom: 'Animalia',
      parentKey: null,
      ancestorKeys: [],
    });
    const pKey = resolveScopedNodeKey('phylum', 'Arthropoda', 'Animalia', kKey);
    ensureNode({
      key: pKey,
      rank: 'phylum',
      scientificName: 'Arthropoda',
      zhName: '節肢動物門',
      kingdom: 'Animalia',
      parentKey: kKey,
      ancestorKeys: [kKey],
    });
    const cKey = resolveScopedNodeKey('class', 'Arachnida', 'Animalia', pKey);
    ensureNode({
      key: cKey,
      rank: 'class',
      scientificName: 'Arachnida',
      zhName: '蛛形綱',
      kingdom: 'Animalia',
      parentKey: pKey,
      ancestorKeys: [kKey, pKey],
    });
    const oKey = resolveScopedNodeKey('order', 'Araneae', 'Animalia', cKey);
    ensureNode({
      key: oKey,
      rank: 'order',
      scientificName: 'Araneae',
      zhName: '蜘蛛目',
      kingdom: 'Animalia',
      parentKey: cKey,
      ancestorKeys: [kKey, pKey, cKey],
    });
    void kNode;

    const cladeRank = (clade: string): number => {
      if (clade.startsWith('Mesothelae')) return 1;
      if (clade.startsWith('Mygalomorphae')) return 2;
      return 3;
    };

    extraSpiders.forEach((sf, sIdx) => {
      const fKey = resolveScopedNodeKey('family', sf.family, 'Animalia', oKey);
      const existed = Boolean(byKey[fKey]);
      const cladeShort = sf.clade.split('（')[0].trim();
      const fNode = ensureNode({
        key: fKey,
        rank: 'family',
        scientificName: sf.family,
        zhName: sf.zhName,
        kingdom: 'Animalia',
        parentKey: oKey,
        ancestorKeys: [kKey, pKey, cKey, oKey],
        subcladeName: cladeShort,
        subcladeZh: sf.clade,
      });
      if (!existed) {
        fNode.isStudyReferenceOnly = true;
        fNode.studySourceTag = '世界蜘蛛科';
      }
      // Give Mesothelae -> Mygalomorphae -> Araneomorphae clean basal-to-derived ordering
      const seq = 800_000_000 + cladeRank(sf.clade) * 10_000 + sIdx;
      if (!minSpeciesSeqByNode.has(fKey)) {
        minSpeciesSeqByNode.set(fKey, seq);
      }
      const scKey = `${oKey}::${cladeShort.toLowerCase()}`;
      if (!minSubcladeSeq.has(scKey)) {
        minSubcladeSeq.set(scKey, cladeRank(sf.clade) * 100);
      }
    });
  }

  // Inject Chinese Spider Atlas genera (71 families, 1,139 species) under Animalia -> Arthropoda -> Arachnida -> Araneae
  const extraCnSpiders = options?.extraCnSpiderGenera;
  if (extraCnSpiders && extraCnSpiders.length > 0) {
    const kKey = 'kingdom:Animalia';
    ensureNode({
      key: kKey,
      rank: 'kingdom',
      scientificName: 'Animalia',
      zhName: '動物界',
      kingdom: 'Animalia',
      parentKey: null,
      ancestorKeys: [],
    });
    const pKey = resolveScopedNodeKey('phylum', 'Arthropoda', 'Animalia', kKey);
    ensureNode({
      key: pKey,
      rank: 'phylum',
      scientificName: 'Arthropoda',
      zhName: '節肢動物門',
      kingdom: 'Animalia',
      parentKey: kKey,
      ancestorKeys: [kKey],
    });
    const cKey = resolveScopedNodeKey('class', 'Arachnida', 'Animalia', pKey);
    ensureNode({
      key: cKey,
      rank: 'class',
      scientificName: 'Arachnida',
      zhName: '蛛形綱',
      kingdom: 'Animalia',
      parentKey: pKey,
      ancestorKeys: [kKey, pKey],
    });
    const oKey = resolveScopedNodeKey('order', 'Araneae', 'Animalia', cKey);
    const oNode = ensureNode({
      key: oKey,
      rank: 'order',
      scientificName: 'Araneae',
      zhName: '蜘蛛目',
      kingdom: 'Animalia',
      parentKey: cKey,
      ancestorKeys: [kKey, pKey, cKey],
    });

    extraCnSpiders.forEach((g, idx) => {
      if (!g.family || !g.genus) return;
      const fKey = resolveScopedNodeKey('family', g.family, 'Animalia', oKey);
      const fExisted = Boolean(byKey[fKey]);
      const fNode = ensureNode({
        key: fKey,
        rank: 'family',
        scientificName: g.family,
        zhName: g.familyZh || g.family,
        kingdom: 'Animalia',
        parentKey: oKey,
        ancestorKeys: [kKey, pKey, cKey, oKey],
      });
      if (!fExisted) {
        fNode.isStudyReferenceOnly = true;
        fNode.studySourceTag = '中國大圖鑑';
      }
      fNode.cnStudySpeciesCount = (fNode.cnStudySpeciesCount ?? 0) + g.speciesCount;
      oNode.cnStudySpeciesCount = (oNode.cnStudySpeciesCount ?? 0) + g.speciesCount;

      const gKey = resolveScopedNodeKey('genus', g.genus, 'Animalia', fKey);
      const gExisted = Boolean(byKey[gKey]);
      const gNode = ensureNode({
        key: gKey,
        rank: 'genus',
        scientificName: g.genus,
        zhName: g.genusZh || '',
        kingdom: 'Animalia',
        parentKey: fKey,
        ancestorKeys: [kKey, pKey, cKey, oKey, fKey],
      });
      if (!gExisted) {
        gNode.isStudyReferenceOnly = true;
        gNode.studySourceTag = '中國大圖鑑';
      }
      gNode.cnStudySpeciesCount = (gNode.cnStudySpeciesCount ?? 0) + g.speciesCount;
      const seq = 850_000_000 + idx;
      if (!minSpeciesSeqByNode.has(gKey)) {
        minSpeciesSeqByNode.set(gKey, seq);
      }
    });
  }

  // Inject Chinese Dragonfly Atlas genera (23 families, 175 genera, 820 species) under Animalia -> Arthropoda -> Insecta -> Odonata
  const extraCnDf = options?.extraCnDragonflyGenera;
  if (extraCnDf && extraCnDf.length > 0) {
    const kKey = 'kingdom:Animalia';
    ensureNode({
      key: kKey,
      rank: 'kingdom',
      scientificName: 'Animalia',
      zhName: '動物界',
      kingdom: 'Animalia',
      parentKey: null,
      ancestorKeys: [],
    });
    const pKey = resolveScopedNodeKey('phylum', 'Arthropoda', 'Animalia', kKey);
    ensureNode({
      key: pKey,
      rank: 'phylum',
      scientificName: 'Arthropoda',
      zhName: '節肢動物門',
      kingdom: 'Animalia',
      parentKey: kKey,
      ancestorKeys: [kKey],
    });
    const cKey = resolveScopedNodeKey('class', 'Insecta', 'Animalia', pKey);
    ensureNode({
      key: cKey,
      rank: 'class',
      scientificName: 'Insecta',
      zhName: '昆蟲綱',
      kingdom: 'Animalia',
      parentKey: pKey,
      ancestorKeys: [kKey, pKey],
    });
    const oKey = resolveScopedNodeKey('order', 'Odonata', 'Animalia', cKey);
    const oNode = ensureNode({
      key: oKey,
      rank: 'order',
      scientificName: 'Odonata',
      zhName: '蜻蛉目',
      kingdom: 'Animalia',
      parentKey: cKey,
      ancestorKeys: [kKey, pKey, cKey],
    });

    extraCnDf.forEach((g, idx) => {
      if (!g.family || !g.genus) return;
      const fKey = resolveScopedNodeKey('family', g.family, 'Animalia', oKey);
      const fExisted = Boolean(byKey[fKey]);
      const fNode = ensureNode({
        key: fKey,
        rank: 'family',
        scientificName: g.family,
        zhName: g.familyZh || g.family,
        kingdom: 'Animalia',
        parentKey: oKey,
        ancestorKeys: [kKey, pKey, cKey, oKey],
        subcladeName: g.suborder || undefined,
        subcladeZh: g.suborderZh || undefined,
      });
      if (!fExisted) {
        fNode.isStudyReferenceOnly = true;
        fNode.studySourceTag = '中國大圖鑑';
      }
      fNode.cnStudySpeciesCount = (fNode.cnStudySpeciesCount ?? 0) + g.speciesCount;
      oNode.cnStudySpeciesCount = (oNode.cnStudySpeciesCount ?? 0) + g.speciesCount;

      const gKey = resolveScopedNodeKey('genus', g.genus, 'Animalia', fKey);
      const gExisted = Boolean(byKey[gKey]);
      const gNode = ensureNode({
        key: gKey,
        rank: 'genus',
        scientificName: g.genus,
        zhName: g.genusZh || '',
        kingdom: 'Animalia',
        parentKey: fKey,
        ancestorKeys: [kKey, pKey, cKey, oKey, fKey],
      });
      if (!gExisted) {
        gNode.isStudyReferenceOnly = true;
        gNode.studySourceTag = '中國大圖鑑';
      }
      gNode.cnStudySpeciesCount = (gNode.cnStudySpeciesCount ?? 0) + g.speciesCount;
      const seq = 860_000_000 + idx;
      if (!minSpeciesSeqByNode.has(gKey)) {
        minSpeciesSeqByNode.set(gKey, seq);
      }
    });
  }

  // Inject Chinese Birds Handbook (1,491 species) genera under Animalia -> Chordata -> Aves
  const extraCnBirds = options?.extraCnBirdGenera;
  if (extraCnBirds && extraCnBirds.length > 0) {
    const kKey = 'kingdom:Animalia';
    ensureNode({
      key: kKey,
      rank: 'kingdom',
      scientificName: 'Animalia',
      zhName: '動物界',
      kingdom: 'Animalia',
      parentKey: null,
      ancestorKeys: [],
    });
    const pKey = resolveScopedNodeKey('phylum', 'Chordata', 'Animalia', kKey);
    ensureNode({
      key: pKey,
      rank: 'phylum',
      scientificName: 'Chordata',
      zhName: '脊索動物門',
      kingdom: 'Animalia',
      parentKey: kKey,
      ancestorKeys: [kKey],
    });
    const cKey = resolveScopedNodeKey('class', 'Aves', 'Animalia', pKey);
    const cNode = ensureNode({
      key: cKey,
      rank: 'class',
      scientificName: 'Aves',
      zhName: '鳥綱',
      kingdom: 'Animalia',
      parentKey: pKey,
      ancestorKeys: [kKey, pKey],
    });

    extraCnBirds.forEach((g, idx) => {
      if (!g.order || !g.family || !g.genus) return;
      const oKey = resolveScopedNodeKey('order', g.order, 'Animalia', cKey);
      const oExisted = Boolean(byKey[oKey]);
      const oNode = ensureNode({
        key: oKey,
        rank: 'order',
        scientificName: g.order,
        zhName: g.orderZh || g.order,
        kingdom: 'Animalia',
        parentKey: cKey,
        ancestorKeys: [kKey, pKey, cKey],
      });
      if (!oExisted) {
        oNode.isStudyReferenceOnly = true;
        oNode.studySourceTag = '中國鳥類手冊';
      }
      oNode.cnStudySpeciesCount = (oNode.cnStudySpeciesCount ?? 0) + g.speciesCount;
      cNode.cnStudySpeciesCount = (cNode.cnStudySpeciesCount ?? 0) + g.speciesCount;

      const fKey = resolveScopedNodeKey('family', g.family, 'Animalia', oKey);
      const fExisted = Boolean(byKey[fKey]);
      const fNode = ensureNode({
        key: fKey,
        rank: 'family',
        scientificName: g.family,
        zhName: g.familyZh || g.family,
        kingdom: 'Animalia',
        parentKey: oKey,
        ancestorKeys: [kKey, pKey, cKey, oKey],
      });
      if (!fExisted) {
        fNode.isStudyReferenceOnly = true;
        fNode.studySourceTag = '中國鳥類手冊';
      }
      fNode.cnStudySpeciesCount = (fNode.cnStudySpeciesCount ?? 0) + g.speciesCount;

      const gKey = resolveScopedNodeKey('genus', g.genus, 'Animalia', fKey);
      const gExisted = Boolean(byKey[gKey]);
      const gNode = ensureNode({
        key: gKey,
        rank: 'genus',
        scientificName: g.genus,
        zhName: '',
        kingdom: 'Animalia',
        parentKey: fKey,
        ancestorKeys: [kKey, pKey, cKey, oKey, fKey],
      });
      if (!gExisted) {
        gNode.isStudyReferenceOnly = true;
        gNode.studySourceTag = '中國鳥類手冊';
      }
      gNode.cnStudySpeciesCount = (gNode.cnStudySpeciesCount ?? 0) + g.speciesCount;
      const seq = 870_000_000 + idx;
      if (!minSpeciesSeqByNode.has(gKey)) {
        minSpeciesSeqByNode.set(gKey, seq);
      }
    });
  }

  // Inject Chinese Butterflies Classification & Identification (Chou Io) genera under Insecta -> Lepidoptera
  const extraCnButt = options?.extraCnButterflyGenera;
  if (extraCnButt && extraCnButt.length > 0) {
    const kKey = 'kingdom:Animalia';
    ensureNode({
      key: kKey,
      rank: 'kingdom',
      scientificName: 'Animalia',
      zhName: '動物界',
      kingdom: 'Animalia',
      parentKey: null,
      ancestorKeys: [],
    });
    const pKey = resolveScopedNodeKey('phylum', 'Arthropoda', 'Animalia', kKey);
    ensureNode({
      key: pKey,
      rank: 'phylum',
      scientificName: 'Arthropoda',
      zhName: '節肢動物門',
      kingdom: 'Animalia',
      parentKey: kKey,
      ancestorKeys: [kKey],
    });
    const cKey = resolveScopedNodeKey('class', 'Insecta', 'Animalia', pKey);
    ensureNode({
      key: cKey,
      rank: 'class',
      scientificName: 'Insecta',
      zhName: '昆蟲綱',
      kingdom: 'Animalia',
      parentKey: pKey,
      ancestorKeys: [kKey, pKey],
    });
    const oKey = resolveScopedNodeKey('order', 'Lepidoptera', 'Animalia', cKey);
    ensureNode({
      key: oKey,
      rank: 'order',
      scientificName: 'Lepidoptera',
      zhName: '鱗翅目',
      kingdom: 'Animalia',
      parentKey: cKey,
      ancestorKeys: [kKey, pKey, cKey],
    });

    extraCnButt.forEach((g, idx) => {
      if (!g.family || !g.genus) return;
      const fKey = resolveScopedNodeKey('family', g.family, 'Animalia', oKey);
      const fExisted = Boolean(byKey[fKey]);
      const fNode = ensureNode({
        key: fKey,
        rank: 'family',
        scientificName: g.family,
        zhName: g.familyZh || g.family,
        kingdom: 'Animalia',
        parentKey: oKey,
        ancestorKeys: [kKey, pKey, cKey, oKey],
      });
      if (!fExisted) {
        fNode.isStudyReferenceOnly = true;
        fNode.studySourceTag = '中國蝴蝶分類';
      }

      const gKey = resolveScopedNodeKey('genus', g.genus, 'Animalia', fKey);
      const gExisted = Boolean(byKey[gKey]);
      const gNode = ensureNode({
        key: gKey,
        rank: 'genus',
        scientificName: g.genus,
        zhName: g.genusZh || '',
        kingdom: 'Animalia',
        parentKey: fKey,
        ancestorKeys: [kKey, pKey, cKey, oKey, fKey],
      });
      if (!gExisted) {
        gNode.isStudyReferenceOnly = true;
        gNode.studySourceTag = '中國蝴蝶分類';
      }
      const seq = 880_000_000 + idx;
      if (!minSpeciesSeqByNode.has(gKey)) {
        minSpeciesSeqByNode.set(gKey, seq);
      }
    });
  }

  // Inject Collins Birds of the World (~249 world bird families) under Animalia -> Chordata -> Aves
  const extraCollinsFams = options?.extraCollinsBirdFamilies;
  if (extraCollinsFams && extraCollinsFams.length > 0) {
    const kKey = 'kingdom:Animalia';
    ensureNode({
      key: kKey,
      rank: 'kingdom',
      scientificName: 'Animalia',
      zhName: '動物界',
      kingdom: 'Animalia',
      parentKey: null,
      ancestorKeys: [],
    });
    const pKey = resolveScopedNodeKey('phylum', 'Chordata', 'Animalia', kKey);
    ensureNode({
      key: pKey,
      rank: 'phylum',
      scientificName: 'Chordata',
      zhName: '脊索動物門',
      kingdom: 'Animalia',
      parentKey: kKey,
      ancestorKeys: [kKey],
    });
    const cKey = resolveScopedNodeKey('class', 'Aves', 'Animalia', pKey);
    ensureNode({
      key: cKey,
      rank: 'class',
      scientificName: 'Aves',
      zhName: '鳥綱',
      kingdom: 'Animalia',
      parentKey: pKey,
      ancestorKeys: [kKey, pKey],
    });

    extraCollinsFams.forEach((f, idx) => {
      if (!f.order || !f.family) return;
      const oKey = resolveScopedNodeKey('order', f.order, 'Animalia', cKey);
      const oExisted = Boolean(byKey[oKey]);
      const oNode = ensureNode({
        key: oKey,
        rank: 'order',
        scientificName: f.order,
        zhName: f.orderZh || f.order,
        kingdom: 'Animalia',
        parentKey: cKey,
        ancestorKeys: [kKey, pKey, cKey],
      });
      if (!oExisted) {
        oNode.isStudyReferenceOnly = true;
        oNode.studySourceTag = '世界鳥科';
      }

      const fKey = resolveScopedNodeKey('family', f.family, 'Animalia', oKey);
      const fExisted = Boolean(byKey[fKey]);
      const fNode = ensureNode({
        key: fKey,
        rank: 'family',
        scientificName: f.family,
        zhName: f.zhName || f.enName || f.family,
        kingdom: 'Animalia',
        parentKey: oKey,
        ancestorKeys: [kKey, pKey, cKey, oKey],
      });
      if (!fExisted) {
        fNode.isStudyReferenceOnly = true;
        fNode.studySourceTag = '世界鳥科';
        fNode.cnStudySpeciesCount = f.speciesCount;
      }
      const seq = 885_000_000 + idx;
      if (!minSpeciesSeqByNode.has(fKey)) {
        minSpeciesSeqByNode.set(fKey, seq);
      }
    });
  }

  // Inject Butterfly Fauna of Taiwan (Vol. 1-5) genera under Animalia -> Arthropoda -> Insecta -> Lepidoptera
  const extraTwButt = options?.extraTwButterflyGenera;
  if (extraTwButt && extraTwButt.length > 0) {
    const kKey = 'kingdom:Animalia';
    ensureNode({
      key: kKey,
      rank: 'kingdom',
      scientificName: 'Animalia',
      zhName: '動物界',
      kingdom: 'Animalia',
      parentKey: null,
      ancestorKeys: [],
    });
    const pKey = resolveScopedNodeKey('phylum', 'Arthropoda', 'Animalia', kKey);
    ensureNode({
      key: pKey,
      rank: 'phylum',
      scientificName: 'Arthropoda',
      zhName: '節肢動物門',
      kingdom: 'Animalia',
      parentKey: kKey,
      ancestorKeys: [kKey],
    });
    const cKey = resolveScopedNodeKey('class', 'Insecta', 'Animalia', pKey);
    ensureNode({
      key: cKey,
      rank: 'class',
      scientificName: 'Insecta',
      zhName: '昆蟲綱',
      kingdom: 'Animalia',
      parentKey: pKey,
      ancestorKeys: [kKey, pKey],
    });
    const oKey = resolveScopedNodeKey('order', 'Lepidoptera', 'Animalia', cKey);
    ensureNode({
      key: oKey,
      rank: 'order',
      scientificName: 'Lepidoptera',
      zhName: '鱗翅目',
      kingdom: 'Animalia',
      parentKey: cKey,
      ancestorKeys: [kKey, pKey, cKey],
    });

    extraTwButt.forEach((g, idx) => {
      if (!g.family || !g.genus) return;
      const fKey = resolveScopedNodeKey('family', g.family, 'Animalia', oKey);
      const fExisted = Boolean(byKey[fKey]);
      const fNode = ensureNode({
        key: fKey,
        rank: 'family',
        scientificName: g.family,
        zhName: g.familyZh || g.family,
        kingdom: 'Animalia',
        parentKey: oKey,
        ancestorKeys: [kKey, pKey, cKey, oKey],
      });
      if (!fExisted) {
        fNode.isStudyReferenceOnly = true;
        fNode.studySourceTag = '臺灣蝶類誌';
      }

      const gKey = resolveScopedNodeKey('genus', g.genus, 'Animalia', fKey);
      const gExisted = Boolean(byKey[gKey]);
      const gNode = ensureNode({
        key: gKey,
        rank: 'genus',
        scientificName: g.genus,
        zhName: g.genusZh || '',
        kingdom: 'Animalia',
        parentKey: fKey,
        ancestorKeys: [kKey, pKey, cKey, oKey, fKey],
      });
      if (!gExisted) {
        gNode.isStudyReferenceOnly = true;
        gNode.studySourceTag = '臺灣蝶類誌';
        gNode.cnStudySpeciesCount = (gNode.cnStudySpeciesCount ?? 0) + g.speciesCount;
      }
      const seq = 890_000_000 + idx;
      if (!minSpeciesSeqByNode.has(gKey)) {
        minSpeciesSeqByNode.set(gKey, seq);
      }
    });
  }

  // Assign authoritative phylogenetic rank order to every node
  for (const node of Object.values(byKey)) {
    const isUnplaced = node.scientificName.startsWith('Unplaced');
    const minSeq = minSpeciesSeqByNode.get(node.key) ?? 900_000_000;

    if (isUnplaced) {
      node.phyloRankOrder = 999_000_000_000 + minSeq;
      continue;
    }

    if (node.rank === 'kingdom') {
      node.phyloRankOrder = KINGDOM_SORT_ORDER[node.kingdom] ?? 99;
    } else if (node.rank === 'phylum') {
      node.phyloRankOrder =
        PHYLUM_PHYLO_ORDER[node.scientificName] ?? 1000 + minSeq;
    } else if (node.rank === 'class') {
      node.phyloRankOrder =
        CLASS_PHYLO_ORDER[node.scientificName] ?? 1000 + minSeq;
    } else if (node.rank === 'order') {
      const explicit = ORDER_PHYLO_ORDER[node.scientificName];
      node.phyloRankOrder =
        explicit !== undefined ? explicit : 1000 + minSeq;
    } else if (
      (node.rank === 'family' || node.rank === 'genus') &&
      node.subcladeName &&
      node.parentKey
    ) {
      const scKey = `${node.parentKey}::${node.subcladeName.toLowerCase()}`;
      const cladeBase = minSubcladeSeq.get(scKey) ?? minSeq;
      // Group strictly by subclade first, then by systematic order inside the subclade
      node.phyloRankOrder = cladeBase * 100 + (minSeq % 100);
    } else {
      node.phyloRankOrder = minSeq;
    }
  }

  let totalGenera = 0;
  for (const node of Object.values(byKey)) {
    const kidNodes = [...(childSets.get(node.key) || [])]
      .map((k) => byKey[k])
      .filter(Boolean);
    node.childrenKeys = sortTreeChildNodes(kidNodes, 'phylo').map((n) => n.key);
    node.genusCount = genusSets.get(node.key)?.size ?? 0;
    if (node.rank === 'genus') {
      totalGenera++;
      node.species.sort((a, b) => {
        const sa = speciesSeqById.get(a.id) ?? Number.MAX_SAFE_INTEGER;
        const sb = speciesSeqById.get(b.id) ?? Number.MAX_SAFE_INTEGER;
        if (sa !== sb) return sa - sb;
        return a.scientificName.localeCompare(b.scientificName);
      });
    }
  }

  const rootKeys = [...rootSet].sort(
    (a, b) =>
      (KINGDOM_SORT_ORDER[byKey[a].kingdom] ?? 99) -
      (KINGDOM_SORT_ORDER[byKey[b].kingdom] ?? 99)
  );

  return {
    rootKeys,
    byKey,
    totalSpecies: speciesList.length,
    totalGenera,
    totalNodes: Object.keys(byKey).length,
  };
}

/**
 * Searches across all taxonomic ranks (Kingdom -> Genus) by Latin or Chinese name.
 * Prioritizes exact matches, prefix matches, and higher taxonomic ranks / species counts.
 */
export function searchTreeNodes(
  index: TreeOfLifeIndex,
  rawQuery: string,
  limit = 20
): TreeTaxonNode[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const matches: Array<{ node: TreeTaxonNode; score: number }> = [];
  for (const node of Object.values(index.byKey)) {
    const sci = node.scientificName.toLowerCase();
    const zh = node.zhName.toLowerCase();
    if (!sci.includes(q) && !zh.includes(q)) continue;

    let score = 0;
    if (sci === q || zh === q) score += 1000;
    else if (sci.startsWith(q) || zh.startsWith(q)) score += 300;
    else score += 50;

    score += Math.min(200, Math.log10(node.speciesCount + 1) * 40);
    matches.push({ node, score });
  }

  matches.sort(
    (a, b) =>
      b.score - a.score ||
      b.node.speciesCount - a.node.speciesCount ||
      a.node.scientificName.localeCompare(b.node.scientificName)
  );
  return matches.slice(0, limit).map((m) => m.node);
}

/**
 * Recursively collects ALL official HK species beneath any node (Order, Family, Genus, etc.)
 * in strict Tree of Life phylogenetic / systematic pre-order (Kingdom -> Phylum -> Class ->
 * Order -> Family -> Subfamily-grouped Genus -> Species), guaranteeing 100% completeness.
 */
export function collectOfficialSpeciesForNode(
  index: TreeOfLifeIndex,
  nodeKey: string
): OfficialChecklistSpecies[] {
  const start = index.byKey[nodeKey];
  if (!start) return [];
  if (start.rank === 'genus') return [...start.species];

  const out: OfficialChecklistSpecies[] = [];
  function dfs(node: TreeTaxonNode) {
    if (node.rank === 'genus') {
      for (const sp of node.species) out.push(sp);
      return;
    }
    for (const ck of node.childrenKeys) {
      const child = index.byKey[ck];
      if (child) dfs(child);
    }
  }
  dfs(start);
  return out;
}

export interface PhylogeneticRankMaps {
  speciesOrderById: Map<string, number>;
  genusOrderByName: Map<string, number>;
  rankOrderByName: Record<TreeTaxonRank, Map<string, number>>;
  suborderOrderByName: Map<string, number>;
  subfamilyOrderByName: Map<string, number>;
}

/**
 * Single pre-order DFS pass over the Tree of Life producing O(1) phylogenetic sequence
 * indices for every official species, genus, taxonomic rank, suborder, and subfamily.
 * Shared across Tree of Life Visual Field-Guide and Species Guide so both views order
 * taxa identically by evolutionary relatedness.
 */
export function buildPhylogeneticRankMaps(
  index: TreeOfLifeIndex
): PhylogeneticRankMaps {
  const speciesOrderById = new Map<string, number>();
  const genusOrderByName = new Map<string, number>();
  const rankOrderByName: Record<TreeTaxonRank, Map<string, number>> = {
    kingdom: new Map(),
    phylum: new Map(),
    class: new Map(),
    order: new Map(),
    family: new Map(),
    genus: new Map(),
  };
  const suborderOrderByName = new Map<string, number>();
  const subfamilyOrderByName = new Map<string, number>();

  let spSeq = 0;
  let nodeSeq = 0;

  function dfs(node: TreeTaxonNode) {
    const mySeq = nodeSeq++;
    const lowerName = node.scientificName.toLowerCase();
    if (!rankOrderByName[node.rank].has(lowerName)) {
      rankOrderByName[node.rank].set(lowerName, mySeq);
    }
    if (node.rank === 'genus') {
      if (!genusOrderByName.has(lowerName)) {
        genusOrderByName.set(lowerName, mySeq);
      }
      for (const sp of node.species) {
        const mySpSeq = spSeq++;
        if (!speciesOrderById.has(sp.id)) {
          speciesOrderById.set(sp.id, mySpSeq);
        }
        const subord = sp.suborder?.trim().toLowerCase();
        if (subord && !suborderOrderByName.has(subord)) {
          suborderOrderByName.set(subord, mySpSeq);
        }
        const subfam = sp.subfamily?.trim().toLowerCase();
        if (subfam && !subfamilyOrderByName.has(subfam)) {
          subfamilyOrderByName.set(subfam, mySpSeq);
        }
      }
      return;
    }
    for (const ck of node.childrenKeys) {
      const child = index.byKey[ck];
      if (child) dfs(child);
    }
  }

  for (const rk of index.rootKeys) {
    const root = index.byKey[rk];
    if (root) dfs(root);
  }

  return {
    speciesOrderById,
    genusOrderByName,
    rankOrderByName,
    suborderOrderByName,
    subfamilyOrderByName,
  };
}

/**
 * Constructs a traceable OfficialChecklistSpecies record for an out-of-checklist
 * iNaturalist Hong Kong species so it opens the full SpeciesDetailModal cleanly
 * (inheriting known ancestor taxonomy from the active Tree of Life node when available).
 */
export function buildINatSupplementarySpecies(params: {
  inat: GenusHKPhotoSpecies;
  treeIndex?: TreeOfLifeIndex | null;
  contextNode?: TreeTaxonNode | null;
  fallbackTaxon?: {
    scientificName: string;
    zhName?: string;
    rank: TreeTaxonRank | 'species';
    kingdom?: BioKingdom;
  } | null;
}): OfficialChecklistSpecies {
  const { inat, treeIndex, contextNode, fallbackTaxon } = params;
  const sci = inat.scientificName.trim();
  const genusFromSci = extractGenusName(sci);

  let kingdom: BioKingdom = contextNode?.kingdom || fallbackTaxon?.kingdom || 'Animalia';
  let kingdomZh = KINGDOM_ZH_FALLBACK[kingdom] || '動物界';
  let phylum = '';
  let phylumZh = '';
  let className = '';
  let classZh = '';
  let order = '';
  let orderZh = '';
  let family = '';
  let familyZh = '';
  let genus = genusFromSci;
  let genusZh = '';

  if (treeIndex && contextNode) {
    const chain = [
      ...contextNode.ancestorKeys.map((k) => treeIndex.byKey[k]).filter(Boolean),
      contextNode,
    ];
    for (const n of chain) {
      if (n.scientificName.startsWith('Unplaced')) continue;
      if (n.rank === 'kingdom') {
        kingdom = n.kingdom;
        kingdomZh = n.zhName || KINGDOM_ZH_FALLBACK[n.kingdom] || kingdomZh;
      } else if (n.rank === 'phylum') {
        phylum = n.scientificName;
        phylumZh = n.zhName;
      } else if (n.rank === 'class') {
        className = n.scientificName;
        classZh = n.zhName;
      } else if (n.rank === 'order') {
        order = n.scientificName;
        orderZh = n.zhName;
      } else if (n.rank === 'family') {
        family = n.scientificName;
        familyZh = n.zhName;
      } else if (n.rank === 'genus' && (!genus || n.scientificName.toLowerCase() === genus.toLowerCase())) {
        genus = n.scientificName;
        genusZh = n.zhName;
      }
    }
    // If opened at Order/Family level and this iNat species belongs to a known HK genus, inherit its Chinese genus name too!
    if (genus && !genusZh) {
      const gNode = treeIndex.byKey[`genus:${genus}`];
      if (gNode && gNode.kingdom === kingdom && gNode.zhName) {
        genusZh = gNode.zhName;
      }
    }
  } else if (fallbackTaxon) {
    if (fallbackTaxon.rank === 'phylum') {
      phylum = fallbackTaxon.scientificName;
      phylumZh = fallbackTaxon.zhName || '';
    } else if (fallbackTaxon.rank === 'class') {
      className = fallbackTaxon.scientificName;
      classZh = fallbackTaxon.zhName || '';
    } else if (fallbackTaxon.rank === 'order') {
      order = fallbackTaxon.scientificName;
      orderZh = fallbackTaxon.zhName || '';
    } else if (fallbackTaxon.rank === 'family') {
      family = fallbackTaxon.scientificName;
      familyZh = fallbackTaxon.zhName || '';
    } else if (fallbackTaxon.rank === 'genus') {
      genus = fallbackTaxon.scientificName;
      genusZh = fallbackTaxon.zhName || '';
    }
  }

  return {
    id: `inat-hk-${inat.inatTaxonId}`,
    scientificName: sci,
    zhName: inat.commonName || '',
    enName: '',
    zhNameSource: inat.commonName ? 'iNaturalist HK (zh-HK)' : undefined,
    kingdom,
    kingdomZh,
    phylum,
    phylumZh,
    className,
    classZh,
    order,
    orderZh,
    family,
    familyZh,
    genus,
    genusZh,
    checklistEn: 'iNaturalist Hong Kong',
    checklistZh: 'iNaturalist 香港補充紀錄',
    sourceKind: 'inat_hk',
    inatTaxonId: inat.inatTaxonId,
    inatUrl: inat.inatUrl,
  };
}
