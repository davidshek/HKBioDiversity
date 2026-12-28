import type {
  BioKingdom,
  OfficialChecklistSpecies,
  TreeTaxonRank,
} from '../types/biodiversity';
import { normalizeBinomialKey } from './officialChecklist';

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
      node.species.sort((a, b) => a.scientificName.localeCompare(b.scientificName));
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
 * Recursively collects ALL official HK species beneath any node (Order, Family, Genus, etc.),
 * sorted by scientificName, guaranteeing 100% completeness including unpictured species.
 */
export function collectOfficialSpeciesForNode(
  index: TreeOfLifeIndex,
  nodeKey: string
): OfficialChecklistSpecies[] {
  const start = index.byKey[nodeKey];
  if (!start) return [];
  if (start.rank === 'genus') return [...start.species];

  const out: OfficialChecklistSpecies[] = [];
  const stack: TreeTaxonNode[] = [start];
  while (stack.length > 0) {
    const cur = stack.pop()!;
    if (cur.rank === 'genus') {
      for (const sp of cur.species) out.push(sp);
    } else {
      for (const ck of cur.childrenKeys) {
        const child = index.byKey[ck];
        if (child) stack.push(child);
      }
    }
  }
  out.sort((a, b) => a.scientificName.localeCompare(b.scientificName));
  return out;
}
