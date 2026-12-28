import type {
  BioKingdom,
  OfficialChecklistSpecies,
  TreeTaxonRank,
} from '../types/biodiversity';

export interface TreeTaxonNode {
  /** Canonical stable key: `${rank}:${scientificName}` */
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

const KINGDOM_SORT_ORDER: Record<BioKingdom, number> = {
  Animalia: 0,
  Plantae: 1,
  Algae: 2,
  Fungi: 3,
};

function cleanRankName(raw: string | undefined, fallback: string): string {
  const trimmed = String(raw || '').trim();
  return trimmed || fallback;
}

function makeScopedKey(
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

/**
 * Builds an in-memory multi-kingdom Tree of Life across all official HK species
 * (Kingdom -> Phylum -> Class -> Order -> Family -> Genus -> Species).
 * Guarantees 100% completeness: every species and every genus is preserved even
 * when intermediate ranks are blank or when no reference photos exist.
 */
export function buildTreeOfLife(
  speciesList: OfficialChecklistSpecies[]
): TreeOfLifeIndex {
  const byKey: Record<string, TreeTaxonNode> = {};
  const childSets = new Map<string, Set<string>>();
  const genusSets = new Map<string, Set<string>>();
  const rootSet = new Set<string>();

  function ensureNode(params: {
    key: string;
    rank: TreeTaxonRank;
    scientificName: string;
    zhName: string;
    kingdom: BioKingdom;
    parentKey: string | null;
    ancestorKeys: string[];
  }): TreeTaxonNode {
    const existing = byKey[params.key];
    if (existing) {
      if (!existing.zhName && params.zhName) {
        existing.zhName = params.zhName;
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

  for (const sp of speciesList) {
    const kingdom = (sp.kingdom || 'Animalia') as BioKingdom;
    const kingdomZh = sp.kingdomZh || KINGDOM_ZH_FALLBACK[kingdom] || kingdom;
    const phylum = cleanRankName(sp.phylum, `Unplaced Phylum (${kingdom})`);
    const phylumZh = sp.phylumZh?.trim() || (phylum.startsWith('Unplaced') ? '未歸類門' : '');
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

    const kKey = makeScopedKey('kingdom', kingdom, kingdom);
    const pKey = makeScopedKey('phylum', phylum, kingdom);
    const cKey = makeScopedKey('class', className, kingdom);
    const oKey = makeScopedKey('order', order, kingdom);
    const fKey = makeScopedKey('family', family, kingdom);
    const gKey = makeScopedKey('genus', genus, kingdom);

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
    });
    const gNode = ensureNode({
      key: gKey,
      rank: 'genus',
      scientificName: genus,
      zhName: genusZh,
      kingdom,
      parentKey: fKey,
      ancestorKeys: [kKey, pKey, cKey, oKey, fKey],
    });

    const chain = [kNode, pNode, cNode, oNode, fNode, gNode];
    for (const n of chain) {
      n.speciesCount++;
      genusSets.get(n.key)?.add(gKey);
    }
    gNode.species.push(sp);
  }

  let totalGenera = 0;
  for (const node of Object.values(byKey)) {
    const kids = [...(childSets.get(node.key) || [])];
    kids.sort((a, b) => {
      const na = byKey[a];
      const nb = byKey[b];
      if (nb.speciesCount !== na.speciesCount) {
        return nb.speciesCount - na.speciesCount;
      }
      return na.scientificName.localeCompare(nb.scientificName);
    });
    node.childrenKeys = kids;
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
