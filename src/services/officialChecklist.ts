import type {
  BeamanMadgeFamilyProfile,
  BeamanMadgeSpeciesAccount,
  BioKingdom,
  ClassicDichotomousKey,
  ClassicMonographSpeciesAccount,
  CnBirdAccount,
  CnBirdsIndexBundle,
  CnBirdsPlatesBundle,
  CnBirdTaxonOverviewProfile,
  CnButterfliesIndexBundle,
  CnButterfliesPlatesBundle,
  CnButterflyGenusProfile,
  CnButterflyMonographsBundle,
  CnDragonfliesIndexBundle,
  CnDragonfliesPlatesBundle,
  CnDragonflySpeciesAccount,
  CnOdonataClassicsBundle,
  CnSpidersIndexBundle,
  CnSpidersPlatesBundle,
  CnSpiderSpeciesAccount,
  CollinsBirdsBundle,
  CollinsBirdSpeciesAccount,
  ElphickBirdFamilyProfile,
  HkButterflyNoteFamilyProfile,
  HkButterflyNotesBundle,
  HkButterflyNoteSpeciesAccount,
  HkuOdonataLarvaAccount,
  HkuOdonataLarvaeIndexBundle,
  HkuOdonataLarvaePhotosBundle,
  HkuOdonataLarvaePlatesBundle,
  HkuReptileAccount,
  HkuReptilesIndexBundle,
  HkuReptilesPhotosBundle,
  WinklerBirdFamilyProfile,
  WorldBirdMonographsBundle,
  DragonflyBookSpeciesAccount,
  DragonflyBooksFullBundle,
  DragonflyBooksIndexBundle,
  DragonflyGuideBundle,
  DragonflyGuideProfile,
  DragonflyVsComparison,
  EBirdHKBundle,
  EBirdSightingRecord,
  EBirdTaxonMeta,
  HkbihCompactProfile,
  HkbihProfilesBundle,
  HkbihSpeciesVaultPayload,
  HkscBirdAccount,
  HkscBirdFamilyProfile,
  HostCategory,
  HostRelationRecord,
  InsectReferenceRecord,
  JidfDragonflyFullBundle,
  JidfDragonflyIndexBundle,
  JidfTablesVaultBundle,
  LiteratureFullBundle,
  LiteratureIndexBundle,
  OfficialChecklistSpecies,
  ReelsSpeciesAssessment,
  Species,
  SpeciesLiteratureEntry,
  SpiderBooksIndexBundle,
  SpiderPlatesVaultBundle,
  SssiMapsVaultBundle,
  SssiVaultBundle,
  TaxonomyIndex,
  TwButterfliesBundle,
  TwButterflySpeciesAccount,
} from '../types/biodiversity';
import { fetchDecryptedVaultShard } from './vaultCrypto';

const curatedByNormName = new Map<string, string>();

/**
 * Registers decrypted curated species + taxonomic aliases in memory upon vault unlock.
 */
export function setCuratedSpeciesIndex(
  speciesList: Species[],
  aliases: Record<string, string>
): void {
  curatedByNormName.clear();
  for (const sp of speciesList) {
    curatedByNormName.set(sp.scientificName.toLowerCase(), sp.id);
  }
  for (const [alias, id] of Object.entries(aliases)) {
    curatedByNormName.set(alias.toLowerCase(), id);
  }
}

export function normalizeBinomialKey(sciName: string): string {
  const cleaned = sciName
    .replace(/\([A-Z][a-z]+\)\s+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  const parts = cleaned.split(' ');
  return parts.length >= 2 ? `${parts[0]} ${parts[1]}` : cleaned;
}

export function matchCuratedSpeciesId(sciName: string): string | undefined {
  const exact = sciName.trim().toLowerCase();
  return (
    curatedByNormName.get(exact) ??
    curatedByNormName.get(normalizeBinomialKey(sciName))
  );
}

let indexPromise: Promise<TaxonomyIndex> | null = null;
let chordataPromise: Promise<OfficialChecklistSpecies[]> | null = null;
let insectsPromise: Promise<OfficialChecklistSpecies[]> | null = null;
let plantHostsPromise: Promise<HostRelationRecord[]> | null = null;
let otherHostsPromise: Promise<Record<Exclude<HostCategory, 'plant'>, HostRelationRecord[]>> | null = null;
let referencesPromise: Promise<InsectReferenceRecord[]> | null = null;
let allAnimaliaPromise: Promise<OfficialChecklistSpecies[]> | null = null;
let allBiodiversityPromise: Promise<OfficialChecklistSpecies[]> | null = null;
let dragonflyGuidePromise: Promise<DragonflyGuideBundle> | null = null;
let hkbihAddedSpeciesPromise: Promise<OfficialChecklistSpecies[]> | null = null;
let hkbihProfilesPromise: Promise<HkbihProfilesBundle> | null = null;
let literatureIndexPromise: Promise<LiteratureIndexBundle> | null = null;
let literatureFullPromise: Promise<LiteratureFullBundle> | null = null;
let ebirdBundlePromise: Promise<EBirdHKBundle> | null = null;
let vietnamOdonataPromise: Promise<OfficialChecklistSpecies[]> | null = null;
let sssiBundlePromise: Promise<SssiVaultBundle> | null = null;
let sssiMapsBundlePromise: Promise<SssiMapsVaultBundle> | null = null;
let dragonflyBooksIndexPromise: Promise<DragonflyBooksIndexBundle> | null = null;
let dragonflyBooksFullPromise: Promise<DragonflyBooksFullBundle> | null = null;
let jidfIndexPromise: Promise<JidfDragonflyIndexBundle> | null = null;
let jidfFullPromise: Promise<JidfDragonflyFullBundle> | null = null;
let jidfTablesPromise: Promise<JidfTablesVaultBundle> | null = null;
let spiderBooksIndexPromise: Promise<SpiderBooksIndexBundle> | null = null;
let spiderPlatesPromise: Promise<SpiderPlatesVaultBundle> | null = null;
let cnSpidersIndexPromise: Promise<CnSpidersIndexBundle> | null = null;
let cnSpidersPlatesPromise: Promise<CnSpidersPlatesBundle> | null = null;
let cnDragonfliesIndexPromise: Promise<CnDragonfliesIndexBundle> | null = null;
let cnDragonfliesPlatesPromise: Promise<CnDragonfliesPlatesBundle> | null = null;
let cnBirdsIndexPromise: Promise<CnBirdsIndexBundle> | null = null;
let cnBirdsPlatesPromise: Promise<CnBirdsPlatesBundle> | null = null;
let cnButterfliesIndexPromise: Promise<CnButterfliesIndexBundle> | null = null;
let cnButterfliesPlatesPromise: Promise<CnButterfliesPlatesBundle> | null = null;
let collinsBirdsPromise: Promise<CollinsBirdsBundle> | null = null;
let twButterfliesPromise: Promise<TwButterfliesBundle> | null = null;
let cnOdonataClassicsPromise: Promise<CnOdonataClassicsBundle> | null = null;
let cnButterflyMonographsPromise: Promise<CnButterflyMonographsBundle> | null = null;
let worldBirdMonographsPromise: Promise<WorldBirdMonographsBundle> | null = null;
let hkButterflyNotesPromise: Promise<HkButterflyNotesBundle> | null = null;
let hkuOdonataLarvaeIndexPromise: Promise<HkuOdonataLarvaeIndexBundle> | null = null;
let hkuOdonataLarvaePlatesPromise: Promise<HkuOdonataLarvaePlatesBundle> | null = null;
let hkuOdonataAnisopteraPhotosPromise: Promise<HkuOdonataLarvaePhotosBundle> | null = null;
let hkuOdonataZygopteraPhotosPromise: Promise<HkuOdonataLarvaePhotosBundle> | null = null;
let hkuReptilesIndexPromise: Promise<HkuReptilesIndexBundle> | null = null;
let hkuReptilesSnakesPhotosPromise: Promise<HkuReptilesPhotosBundle> | null = null;
let hkuReptilesLizardsPhotosPromise: Promise<HkuReptilesPhotosBundle> | null = null;
let hkuReptilesTurtlesPhotosPromise: Promise<HkuReptilesPhotosBundle> | null = null;

/**
 * Clears all decrypted biological checklist caches from memory upon vault lock.
 */
export function clearOfficialChecklistCache(): void {
  curatedByNormName.clear();
  indexPromise = null;
  chordataPromise = null;
  insectsPromise = null;
  plantHostsPromise = null;
  otherHostsPromise = null;
  referencesPromise = null;
  allAnimaliaPromise = null;
  allBiodiversityPromise = null;
  dragonflyGuidePromise = null;
  hkbihAddedSpeciesPromise = null;
  hkbihProfilesPromise = null;
  literatureIndexPromise = null;
  literatureFullPromise = null;
  ebirdBundlePromise = null;
  vietnamOdonataPromise = null;
  sssiBundlePromise = null;
  sssiMapsBundlePromise = null;
  dragonflyBooksIndexPromise = null;
  dragonflyBooksFullPromise = null;
  jidfIndexPromise = null;
  jidfFullPromise = null;
  jidfTablesPromise = null;
  spiderBooksIndexPromise = null;
  spiderPlatesPromise = null;
  cnSpidersIndexPromise = null;
  cnSpidersPlatesPromise = null;
  cnDragonfliesIndexPromise = null;
  cnDragonfliesPlatesPromise = null;
  cnBirdsIndexPromise = null;
  cnBirdsPlatesPromise = null;
  cnButterfliesIndexPromise = null;
  cnButterfliesPlatesPromise = null;
  collinsBirdsPromise = null;
  twButterfliesPromise = null;
  cnOdonataClassicsPromise = null;
  cnButterflyMonographsPromise = null;
  worldBirdMonographsPromise = null;
  hkButterflyNotesPromise = null;
  hkuOdonataLarvaeIndexPromise = null;
  hkuOdonataLarvaePlatesPromise = null;
  hkuOdonataAnisopteraPhotosPromise = null;
  hkuOdonataZygopteraPhotosPromise = null;
  hkuReptilesIndexPromise = null;
  hkuReptilesSnakesPhotosPromise = null;
  hkuReptilesLizardsPhotosPromise = null;
  hkuReptilesTurtlesPhotosPromise = null;
}

export function loadTaxonomyIndex(): Promise<TaxonomyIndex> {
  if (!indexPromise) {
    indexPromise = fetchDecryptedVaultShard<TaxonomyIndex>(
      'vault-taxonomy-index.enc.json'
    ).catch((err) => {
      indexPromise = null;
      throw err;
    });
  }
  return indexPromise;
}

export function extractGenusName(sciName: string): string {
  const first = String(sciName || '').trim().split(/\s+/)[0] || '';
  return /^[A-Z][a-z-]+$/.test(first) ? first : '';
}

const ORDER_CODE_MAP: Record<string, { order: string; orderZh: string }> = {
  ARCH: { order: 'Archaeognatha', orderZh: '石蛃目' },
  BLAT: { order: 'Blattodea', orderZh: '蜚蠊目' },
  COLE: { order: 'Coleoptera', orderZh: '鞘翅目' },
  COLL: { order: 'Collembola', orderZh: '彈尾目' },
  DERM: { order: 'Dermaptera', orderZh: '革翅目' },
  DIPL: { order: 'Diplura', orderZh: '雙尾目' },
  DIPT: { order: 'Diptera', orderZh: '雙翅目' },
  EMBI: { order: 'Embioptera', orderZh: '紡足目' },
  EPHE: { order: 'Ephemeroptera', orderZh: '蜉蝣目' },
  HEMI: { order: 'Hemiptera', orderZh: '半翅目' },
  HYME: { order: 'Hymenoptera', orderZh: '膜翅目' },
  ISOP: { order: 'Isoptera', orderZh: '等翅目' },
  LEPI: { order: 'Lepidoptera', orderZh: '鱗翅目' },
  MANT: { order: 'Mantodea', orderZh: '螳螂目' },
  MECO: { order: 'Mecoptera', orderZh: '長翅目' },
  MEGA: { order: 'Megaloptera', orderZh: '廣翅目' },
  NEUR: { order: 'Neuroptera', orderZh: '脈翅目' },
  ODON: { order: 'Odonata', orderZh: '蜻蛉目' },
  ORTH: { order: 'Orthoptera', orderZh: '直翅目' },
  PHAS: { order: 'Phasmida', orderZh: '䗛目' },
  PHTH: { order: 'Phthiraptera', orderZh: '蝨目' },
  PLEC: { order: 'Plecoptera', orderZh: '襀翅目' },
  PROT: { order: 'Protura', orderZh: '原尾目' },
  PSOC: { order: 'Psocoptera', orderZh: '囓蟲目' },
  RAPH: { order: 'Raphidioptera', orderZh: '蛇蛉目' },
  SIPH: { order: 'Siphonaptera', orderZh: '蚤目' },
  STRE: { order: 'Strepsiptera', orderZh: '撚翅目' },
  THYS: { order: 'Thysanoptera', orderZh: '纓翅目' },
  TRIC: { order: 'Trichoptera', orderZh: '毛翅目' },
  ZORA: { order: 'Zoraptera', orderZh: '缺翅目' },
  ZYGE: { order: 'Zygentoma', orderZh: '衣魚目' },
};

type ChordataTuple = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string?,
  string?,
];

export function loadChordataChecklist(): Promise<OfficialChecklistSpecies[]> {
  if (!chordataPromise) {
    chordataPromise = fetchDecryptedVaultShard<ChordataTuple[]>(
      'vault-chordata.enc.json'
    )
      .then((rows) =>
        rows.map((r) => ({
          id: r[0],
          scientificName: r[1],
          enName: r[2],
          zhName: r[3],
          phylum: r[4],
          phylumZh: r[5],
          className: r[6],
          classZh: r[7],
          order: r[8],
          orderZh: r[9],
          family: r[10],
          familyZh: r[11],
          genus: r[14] || extractGenusName(r[1]),
          genusZh: r[15] || '',
          checklistEn: r[12],
          checklistZh: r[13],
          sourceKind: 'afcd_csv' as const,
          curatedSpeciesId: matchCuratedSpeciesId(r[1]),
        }))
      )
      .catch((err) => {
        chordataPromise = null;
        throw err;
      });
  }
  return chordataPromise;
}

type InsectTuple = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  string[],
  string?,
  string?,
  string?,
  string?,
  string?,
  string?,
  string?,
  string?,
];

export function loadInsectsChecklist(): Promise<OfficialChecklistSpecies[]> {
  if (!insectsPromise) {
    insectsPromise = fetchDecryptedVaultShard<InsectTuple[]>(
      'vault-insects.enc.json'
    )
      .then((rows) =>
        rows.map((r) => ({
          id: r[0],
          scientificName: r[1],
          authority: r[2],
          phylum: 'Arthropoda',
          phylumZh: '節肢動物門',
          className: r[3],
          classZh: r[4],
          order: r[5],
          orderZh: r[6],
          suborder: r[18] || '',
          suborderZh: r[19] || '',
          superfamily: r[20] || '',
          superfamilyZh: r[21] || '',
          family: r[7],
          familyZh: r[8],
          subfamily: r[9],
          subfamilyZh: r[15] || '',
          genus: r[16] || extractGenusName(r[1]),
          genusZh: r[17] || '',
          zhName: r[10],
          zhNameSource: r[14] || (r[10] ? 'AFCD data.gov.hk CSV' : undefined),
          enName: r[11],
          pdfPage: r[12],
          synonyms: r[13],
          checklistEn: 'Insects (2nd Ed.)',
          checklistZh: '香港昆蟲名錄（第二版）',
          sourceKind: 'afcd_insects_2nd_ed' as const,
          curatedSpeciesId: matchCuratedSpeciesId(r[1]),
        }))
      )
      .catch((err) => {
        insectsPromise = null;
        throw err;
      });
  }
  return insectsPromise;
}

type HostTuple = [
  string,
  string,
  string,
  string,
  string,
  string,
  string,
  number,
  string?,
  string?,
  string?,
  string?,
  string?,
  string?,
  string?,
  string?,
  string?,
  string?,
];

function mapHostTuple(category: HostCategory, t: HostTuple): HostRelationRecord {
  return {
    category,
    hostName: t[0],
    hostFamily: t[1],
    hostCommonName: t[2],
    orderCode: t[3],
    insectFamily: t[4],
    insectScientificName: t[5],
    insectCommonName: t[6],
    pdfPage: t[7],
    insectZhName: t[8] || '',
    hostFamilyZh: t[9] || '',
    insectFamilyZh: t[10] || '',
    insectGenus: t[11] || extractGenusName(t[5]),
    insectGenusZh: t[12] || '',
    hostOrder: t[13] || '',
    hostOrderZh: t[14] || '',
    hostGenus: t[15] || (category !== 'stored' ? extractGenusName(t[0]) : ''),
    hostGenusZh: t[16] || '',
    hostZhName: t[17] || '',
  };
}

export function loadPlantHosts(): Promise<HostRelationRecord[]> {
  if (!plantHostsPromise) {
    plantHostsPromise = fetchDecryptedVaultShard<HostTuple[]>(
      'vault-hosts-plant.enc.json'
    )
      .then((rows) => rows.map((t) => mapHostTuple('plant', t)))
      .catch((err) => {
        plantHostsPromise = null;
        throw err;
      });
  }
  return plantHostsPromise;
}

export function loadOtherHostRelations(): Promise<
  Record<Exclude<HostCategory, 'plant'>, HostRelationRecord[]>
> {
  if (!otherHostsPromise) {
    otherHostsPromise = fetchDecryptedVaultShard<{
      stored: HostTuple[];
      enemies: HostTuple[];
      vertebrates: HostTuple[];
    }>('vault-hosts-other.enc.json')
      .then((obj) => ({
        stored: obj.stored.map((t) => mapHostTuple('stored', t)),
        enemies: obj.enemies.map((t) => mapHostTuple('enemies', t)),
        vertebrates: obj.vertebrates.map((t) => mapHostTuple('vertebrates', t)),
      }))
      .catch((err) => {
        otherHostsPromise = null;
        throw err;
      });
  }
  return otherHostsPromise;
}

export function loadInsectReferences(): Promise<InsectReferenceRecord[]> {
  if (!referencesPromise) {
    referencesPromise = fetchDecryptedVaultShard<Array<[number, string, number]>>(
      'vault-references.enc.json'
    )
      .then((rows) =>
        rows.map((r) => ({
          index: r[0],
          citation: r[1],
          pdfPage: r[2],
        }))
      )
      .catch((err) => {
        referencesPromise = null;
        throw err;
      });
  }
  return referencesPromise;
}

export async function getEcologicalRelationsForInsect(
  scientificName: string
): Promise<{
  plantHosts: HostRelationRecord[];
  storedProducts: HostRelationRecord[];
  naturalEnemies: HostRelationRecord[];
  vertebrateHosts: HostRelationRecord[];
}> {
  const targetBinomial = normalizeBinomialKey(scientificName);
  const [plants, others] = await Promise.all([
    loadPlantHosts(),
    loadOtherHostRelations(),
  ]);

  const matches = (r: HostRelationRecord) =>
    normalizeBinomialKey(r.insectScientificName) === targetBinomial;

  return {
    plantHosts: plants.filter(matches),
    storedProducts: others.stored.filter(matches),
    naturalEnemies: others.enemies.filter(matches),
    vertebrateHosts: others.vertebrates.filter(matches),
  };
}

export function loadAllOfficialAnimalia(): Promise<OfficialChecklistSpecies[]> {
  if (!allAnimaliaPromise) {
    allAnimaliaPromise = Promise.all([
      loadChordataChecklist(),
      loadInsectsChecklist(),
    ])
      .then(([chordates, insects]) => [...chordates, ...insects])
      .catch((err) => {
        allAnimaliaPromise = null;
        throw err;
      });
  }
  return allAnimaliaPromise;
}

export async function findOfficialSpeciesForCurated(
  curatedId: string,
  scientificName: string
): Promise<OfficialChecklistSpecies | null> {
  const all = await loadAllOfficialAnimalia();
  const byId = all.find((item) => item.curatedSpeciesId === curatedId);
  if (byId) return byId;
  const norm = normalizeBinomialKey(scientificName);
  return (
    all.find(
      (item) =>
        item.scientificName.toLowerCase() === scientificName.toLowerCase() ||
        normalizeBinomialKey(item.scientificName) === norm
    ) ?? null
  );
}

const insectLookupCache = new WeakMap<
  OfficialChecklistSpecies[],
  {
    byExact: Map<string, OfficialChecklistSpecies>;
    bySynonym: Map<string, OfficialChecklistSpecies>;
    byBinomial: Map<string, OfficialChecklistSpecies>;
  }
>();

function getInsectLookupIndex(insectsList: OfficialChecklistSpecies[]) {
  let idx = insectLookupCache.get(insectsList);
  if (!idx) {
    const byExact = new Map<string, OfficialChecklistSpecies>();
    const bySynonym = new Map<string, OfficialChecklistSpecies>();
    const byBinomial = new Map<string, OfficialChecklistSpecies>();
    for (const sp of insectsList) {
      const exact = sp.scientificName.trim().toLowerCase();
      if (!byExact.has(exact)) byExact.set(exact, sp);
      const bin = normalizeBinomialKey(sp.scientificName);
      if (bin && !byBinomial.has(bin)) byBinomial.set(bin, sp);
      for (const syn of sp.synonyms ?? []) {
        const synBin = normalizeBinomialKey(syn);
        if (synBin && !bySynonym.has(synBin)) bySynonym.set(synBin, sp);
      }
    }
    idx = { byExact, bySynonym, byBinomial };
    insectLookupCache.set(insectsList, idx);
  }
  return idx;
}

/**
 * Resolves a Part II host-association row to its official Part I insect record
 * (exact -> synonym -> binomial), or constructs a traceable Part II fallback
 * OfficialChecklistSpecies record so every single Part II row opens smoothly.
 */
export function loadDragonflyGuide(): Promise<DragonflyGuideBundle> {
  if (!dragonflyGuidePromise) {
    dragonflyGuidePromise = fetchDecryptedVaultShard<DragonflyGuideBundle>(
      'vault-dragonflies.enc.json'
    ).catch((err) => {
      dragonflyGuidePromise = null;
      throw err;
    });
  }
  return dragonflyGuidePromise;
}

function normalizeZhVariant(str: string): string {
  return String(str || '')
    .replace(/僞/g, '偽')
    .replace(/鈎/g, '鉤')
    .replace(/峯/g, '峰')
    .replace(/羣/g, '群')
    .replace(/綫/g, '線')
    .replace(/裏/g, '裡')
    .replace(/\s+/g, '')
    .trim();
}

export function findDragonflyProfile(
  bundle: DragonflyGuideBundle,
  scientificName: string,
  zhName?: string
): DragonflyGuideProfile | null {
  const exact = scientificName.trim().toLowerCase();
  const bin = normalizeBinomialKey(scientificName);
  const byExact = bundle.species.find(
    (s) => s.scientificName.trim().toLowerCase() === exact
  );
  if (byExact) return byExact;
  const byBin = bundle.species.find(
    (s) => normalizeBinomialKey(s.scientificName) === bin
  );
  if (byBin) return byBin;
  if (zhName) {
    const normZh = normalizeZhVariant(zhName);
    const byZh = bundle.species.find(
      (s) => normalizeZhVariant(s.zhName) === normZh
    );
    if (byZh) return byZh;
  }
  return null;
}

export function findDragonflyComparisonsForSpecies(
  bundle: DragonflyGuideBundle,
  profile: DragonflyGuideProfile
): DragonflyVsComparison[] {
  const normZh = normalizeZhVariant(profile.zhName);
  const normSci = normalizeBinomialKey(profile.scientificName);
  return bundle.comparisons.filter((cmp) =>
    cmp.entries.some(
      (e) =>
        e.guideSpeciesId === profile.id ||
        (e.scientificName && normalizeBinomialKey(e.scientificName) === normSci) ||
        normalizeZhVariant(e.zhName) === normZh
    )
  );
}

export function buildOfficialRecordForDragonflyProfile(
  profile: DragonflyGuideProfile
): OfficialChecklistSpecies {
  const genus = profile.genus || extractGenusName(profile.scientificName);
  return {
    id: profile.afcdSpeciesId || profile.id,
    scientificName: profile.scientificName,
    enName: '',
    zhName: profile.zhName,
    zhNameSource: '香港蜻蜓 (hkdragonfly.com)',
    phylum: 'Arthropoda',
    phylumZh: '節肢動物門',
    className: 'Insecta',
    classZh: '昆蟲綱',
    order: 'Odonata',
    orderZh: '蜻蛉目',
    family: profile.family || 'Odonata',
    familyZh: profile.familyZh || '蜻蛉目',
    genus,
    genusZh: profile.genusZh || '',
    checklistEn: 'HK Dragonfly Guide',
    checklistZh: '香港蜻蜓圖鑑 (hkdragonfly.com)',
    sourceKind: 'afcd_insects_2nd_ed',
    curatedSpeciesId: matchCuratedSpeciesId(profile.scientificName),
  };
}

export function loadHkbihAddedSpecies(): Promise<OfficialChecklistSpecies[]> {
  if (!hkbihAddedSpeciesPromise) {
    hkbihAddedSpeciesPromise = fetchDecryptedVaultShard<HkbihSpeciesVaultPayload>(
      'vault-hkbih-species.enc.json'
    )
      .then((payload) =>
        (payload.species || []).map((t) => ({
          id: t[0],
          scientificName: t[1],
          authority: t[2] || undefined,
          zhName: t[3] || '',
          enName: t[4] || '',
          zhNameSource: t[3] ? '漁護署 HKBIH (bih.gov.hk)' : undefined,
          kingdom: (t[5] || 'Animalia') as BioKingdom,
          kingdomZh: t[6] || '動物界',
          phylum: t[7] || '',
          phylumZh: t[8] || '',
          className: t[9] || '',
          classZh: t[10] || '',
          order: t[11] || '',
          orderZh: t[12] || '',
          family: t[13] || '',
          familyZh: t[14] || '',
          genus: t[15] || extractGenusName(t[1]),
          genusZh: t[16] || '',
          checklistEn: 'HKBIH Species Database',
          checklistZh: t[19] ? `HKBIH · ${t[19]}` : 'HKBIH 物種資料庫',
          sourceKind: 'hkbih' as const,
          curatedSpeciesId: matchCuratedSpeciesId(t[1]),
          hkbihSpeciesId: t[17],
          hkbihGroupId: t[18],
          hkbihGroupZh: t[19] || '',
          hkbihSubGroupZh: t[20] || undefined,
          plantTypeZh: t[21] || undefined,
          hkbihNative: t[22] || undefined,
          hkbihHasCap: t[23] === 1,
        }))
      )
      .catch((err) => {
        hkbihAddedSpeciesPromise = null;
        throw err;
      });
  }
  return hkbihAddedSpeciesPromise;
}

export function loadHkbihProfiles(): Promise<HkbihProfilesBundle> {
  if (!hkbihProfilesPromise) {
    hkbihProfilesPromise = fetchDecryptedVaultShard<HkbihProfilesBundle>(
      'vault-hkbih-profiles.enc.json'
    ).catch((err) => {
      hkbihProfilesPromise = null;
      throw err;
    });
  }
  return hkbihProfilesPromise;
}

export function findHkbihProfile(
  bundle: HkbihProfilesBundle,
  scientificName: string,
  hkbihSpeciesId?: number
): HkbihCompactProfile | null {
  if (hkbihSpeciesId != null) {
    const direct = bundle.byId[String(hkbihSpeciesId)];
    if (direct) return direct;
  }
  const exact = scientificName.trim().toLowerCase();
  const idExact = bundle.bySci[exact];
  if (idExact != null && bundle.byId[String(idExact)]) {
    return bundle.byId[String(idExact)];
  }
  const bin = normalizeBinomialKey(scientificName);
  const idBin = bundle.bySci[bin];
  if (idBin != null && bundle.byId[String(idBin)]) {
    return bundle.byId[String(idBin)];
  }
  return null;
}

export function loadAllOfficialBiodiversity(): Promise<
  OfficialChecklistSpecies[]
> {
  if (!allBiodiversityPromise) {
    allBiodiversityPromise = Promise.all([
      loadChordataChecklist(),
      loadInsectsChecklist(),
      loadHkbihAddedSpecies().catch(() => [] as OfficialChecklistSpecies[]),
      loadEBirdAddedSpecies().catch(() => [] as OfficialChecklistSpecies[]),
      loadHkuAddedReptiles().catch(() => [] as OfficialChecklistSpecies[]),
    ])
      .then(([chordates, insects, hkbihAdded, ebirdAdded, hkuReptilesAdded]) => {
        const base: OfficialChecklistSpecies[] = [
          ...chordates.map((c) => ({
            ...c,
            kingdom: 'Animalia' as BioKingdom,
            kingdomZh: '動物界',
            regionCode: 'HK',
          })),
          ...insects.map((i) => ({
            ...i,
            kingdom: 'Animalia' as BioKingdom,
            kingdomZh: '動物界',
            regionCode: 'HK',
          })),
          ...hkbihAdded.map((h) => ({ ...h, regionCode: 'HK' })),
          ...ebirdAdded.map((e) => ({ ...e, regionCode: 'HK' })),
        ];
        if (hkuReptilesAdded.length === 0) return base;
        const existingBins = new Set(
          base.map((s) => normalizeBinomialKey(s.scientificName))
        );
        const uniqueReptiles = hkuReptilesAdded.filter((r) => {
          const bin = normalizeBinomialKey(r.scientificName);
          if (!bin || existingBins.has(bin)) return false;
          existingBins.add(bin);
          return true;
        });
        return [...base, ...uniqueReptiles];
      })
      .catch((err) => {
        allBiodiversityPromise = null;
        throw err;
      });
  }
  return allBiodiversityPromise;
}

type VietnamOdonataTuple = [
  string, // 0: id
  string, // 1: scientificName
  string, // 2: authority
  string, // 3: zhName
  string, // 4: zhNameSource
  string, // 5: zhNameTw
  string, // 6: enName
  string, // 7: suborder
  string, // 8: suborderZh
  string, // 9: family
  string, // 10: familyZh
  string, // 11: genus
  string, // 12: genusZh
  string, // 13: iucn
  string, // 14: north
  string, // 15: central
  string, // 16: south
  number, // 17: coiFlag (1/0/-1)
  number, // 18: sharedWithHK (0/1)
  number, // 19: inatTaxonId (0 if unknown)
  number, // 20: checklistNo
  string[], // 21: synonyms
];

interface VietnamOdonataVaultPayload {
  generatedAt: string;
  regionCode: string;
  sourceTitle: string;
  totalSpecies: number;
  species: VietnamOdonataTuple[];
}

export function loadVietnamOdonataChecklist(): Promise<
  OfficialChecklistSpecies[]
> {
  if (!vietnamOdonataPromise) {
    vietnamOdonataPromise = fetchDecryptedVaultShard<VietnamOdonataVaultPayload>(
      'vault-vn-odonata.enc.json'
    )
      .then((payload) =>
        (payload.species || []).map((t) => ({
          id: t[0],
          scientificName: t[1],
          authority: t[2] || undefined,
          zhName: t[3] || '',
          zhNameSource: t[4] || undefined,
          zhNameTw: t[5] || undefined,
          enName: t[6] || '',
          kingdom: 'Animalia' as BioKingdom,
          kingdomZh: '動物界',
          phylum: 'Arthropoda',
          phylumZh: '節肢動物門',
          className: 'Insecta',
          classZh: '昆蟲綱',
          order: 'Odonata',
          orderZh: '蜻蛉目',
          suborder: t[7] || '',
          suborderZh: t[8] || '',
          family: t[9] || '',
          familyZh: t[10] || '',
          genus: t[11] || extractGenusName(t[1]),
          genusZh: t[12] || '',
          iucnCategory: t[13] || undefined,
          regionDistribution:
            t[14] || t[15] || t[16]
              ? {
                  north: t[14] || undefined,
                  central: t[15] || undefined,
                  south: t[16] || undefined,
                }
              : undefined,
          coiBarcodeAvailable: t[17] === 1 ? true : t[17] === 0 ? false : null,
          sharedWithHK: t[18] === 1,
          inatTaxonId: t[19] > 0 ? t[19] : undefined,
          synonyms: Array.isArray(t[21]) && t[21].length > 0 ? t[21] : undefined,
          checklistEn: 'Checklist of Vietnam Odonata (2026)',
          checklistZh: '越南蜻蜓名錄（2026 · 499 種）',
          sourceKind: 'vn_odonata_checklist' as const,
          regionCode: 'VN',
        }))
      )
      .catch((err) => {
        vietnamOdonataPromise = null;
        throw err;
      });
  }
  return vietnamOdonataPromise;
}

/**
 * Loads the complete species catalog for any selected country/region:
 *  - 'HK': Official Hong Kong multi-kingdom catalog (15,815 spp.) + any custom GBIF HK batches
 *  - 'VN': Built-in Vietnam Odonata checklist (499 spp.) + any custom GBIF VN batches
 *  - Any other 2-letter ISO code: Custom GBIF-imported batches for that country
 */
export async function loadBiodiversityForRegion(
  regionCode: string,
  customSpeciesForRegion: OfficialChecklistSpecies[] = []
): Promise<OfficialChecklistSpecies[]> {
  const code = String(regionCode || 'HK').trim().toUpperCase();
  let base: OfficialChecklistSpecies[] = [];
  if (code === 'HK') {
    base = await loadAllOfficialBiodiversity();
  } else if (code === 'VN') {
    base = await loadVietnamOdonataChecklist().catch(
      () => [] as OfficialChecklistSpecies[]
    );
  }
  if (customSpeciesForRegion.length === 0) return base;

  const seenBins = new Set(base.map((s) => normalizeBinomialKey(s.scientificName)));
  const extras: OfficialChecklistSpecies[] = [];
  for (const sp of customSpeciesForRegion) {
    const bin = normalizeBinomialKey(sp.scientificName);
    if (bin && seenBins.has(bin)) continue;
    if (bin) seenBins.add(bin);
    extras.push(sp);
  }
  return [...base, ...extras];
}

export function loadEBirdHKBundle(): Promise<EBirdHKBundle> {
  if (!ebirdBundlePromise) {
    ebirdBundlePromise = fetchDecryptedVaultShard<EBirdHKBundle>(
      'vault-ebird.enc.json'
    ).catch((err) => {
      ebirdBundlePromise = null;
      throw err;
    });
  }
  return ebirdBundlePromise;
}

export function mapEBirdAddedBirds(
  bundle: EBirdHKBundle
): OfficialChecklistSpecies[] {
  return (bundle.addedBirds || []).map((t) => ({
    id: t[0],
    scientificName: t[1],
    enName: t[2] || '',
    zhName: t[3] || '',
    zhNameSource: t[4] || undefined,
    kingdom: 'Animalia' as BioKingdom,
    kingdomZh: '動物界',
    phylum: 'Chordata',
    phylumZh: '脊索動物門',
    className: 'Aves',
    classZh: '鳥綱',
    order: t[5] || '',
    orderZh: t[6] || '',
    family: t[7] || '',
    familyZh: t[8] || '',
    genus: t[9] || extractGenusName(t[1]),
    genusZh: t[10] || '',
    checklistEn: 'eBird Hong Kong Checklist',
    checklistZh: 'eBird 香港鳥類名錄',
    sourceKind: 'ebird' as const,
    curatedSpeciesId: matchCuratedSpeciesId(t[1]),
    ebirdSpeciesCode: t[11],
    ebirdTaxonOrder: typeof t[12] === 'number' ? t[12] : undefined,
  }));
}

export function loadEBirdAddedSpecies(): Promise<OfficialChecklistSpecies[]> {
  return loadEBirdHKBundle().then(mapEBirdAddedBirds);
}

export function findEBirdTaxonForSpecies(
  bundle: EBirdHKBundle,
  scientificName: string,
  ebirdSpeciesCode?: string
): EBirdTaxonMeta | null {
  const exact = scientificName.trim().toLowerCase();
  if (bundle.bySci[exact]) return bundle.bySci[exact];
  const bin = normalizeBinomialKey(scientificName);
  if (bundle.bySci[bin]) return bundle.bySci[bin];
  if (ebirdSpeciesCode) {
    for (const meta of Object.values(bundle.bySci)) {
      if (meta.c === ebirdSpeciesCode) return meta;
    }
  }
  return null;
}

export function findEBirdSightingsForSpecies(
  bundle: EBirdHKBundle,
  speciesCode: string
): EBirdSightingRecord[] {
  if (!speciesCode) return [];
  const seen = new Set<string>();
  const combined: EBirdSightingRecord[] = [];
  for (const s of [...(bundle.notableSightings || []), ...(bundle.recentSightings || [])]) {
    if (s.speciesCode !== speciesCode) continue;
    const key = `${s.subId || ''}|${s.locId || ''}|${s.obsDt || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    combined.push(s);
  }
  combined.sort((a, b) => b.obsDt.localeCompare(a.obsDt));
  return combined;
}

export function buildOfficialRecordForEBirdSighting(
  sighting: EBirdSightingRecord,
  bundle?: EBirdHKBundle | null
): OfficialChecklistSpecies {
  const meta = bundle
    ? findEBirdTaxonForSpecies(bundle, sighting.sciName, sighting.speciesCode)
    : null;
  const genus = extractGenusName(sighting.sciName);
  return {
    id: `ebird-${sighting.speciesCode}`,
    scientificName: sighting.sciName,
    enName: sighting.comNameEn || meta?.en || '',
    zhName: sighting.comNameZh || meta?.zh || '',
    zhNameSource: sighting.comNameZh ? 'eBird (zh_HK)' : undefined,
    kingdom: 'Animalia',
    kingdomZh: '動物界',
    phylum: 'Chordata',
    phylumZh: '脊索動物門',
    className: 'Aves',
    classZh: '鳥綱',
    order: meta?.o || '',
    orderZh: '',
    family: meta?.f || '',
    familyZh: '',
    genus,
    genusZh: '',
    checklistEn: 'eBird Hong Kong Sighting',
    checklistZh: 'eBird 香港近期鳥訊',
    sourceKind: 'ebird',
    curatedSpeciesId: matchCuratedSpeciesId(sighting.sciName),
    ebirdSpeciesCode: sighting.speciesCode,
  };
}

export function loadLiteratureIndex(): Promise<LiteratureIndexBundle> {
  if (!literatureIndexPromise) {
    literatureIndexPromise = fetchDecryptedVaultShard<LiteratureIndexBundle>(
      'vault-literature-index.enc.json'
    ).catch((err) => {
      literatureIndexPromise = null;
      throw err;
    });
  }
  return literatureIndexPromise;
}

export function loadLiteratureFull(): Promise<LiteratureFullBundle> {
  if (!literatureFullPromise) {
    literatureFullPromise = fetchDecryptedVaultShard<LiteratureFullBundle>(
      'vault-literature-full.enc.json'
    ).catch((err) => {
      literatureFullPromise = null;
      throw err;
    });
  }
  return literatureFullPromise;
}

export function findLiteratureEntryForSpecies(
  index: LiteratureIndexBundle,
  scientificName: string
): SpeciesLiteratureEntry | null {
  const exact = scientificName.trim().toLowerCase();
  if (index.bySpecies[exact]) return index.bySpecies[exact];
  const bin = normalizeBinomialKey(scientificName);
  if (index.bySpecies[bin]) return index.bySpecies[bin];
  return null;
}

export function loadSssiBundle(): Promise<SssiVaultBundle> {
  if (!sssiBundlePromise) {
    sssiBundlePromise = fetchDecryptedVaultShard<SssiVaultBundle>(
      'vault-sssi.enc.json'
    ).catch((err) => {
      sssiBundlePromise = null;
      throw err;
    });
  }
  return sssiBundlePromise;
}

export function loadSssiMapsBundle(): Promise<SssiMapsVaultBundle> {
  if (!sssiMapsBundlePromise) {
    sssiMapsBundlePromise = fetchDecryptedVaultShard<SssiMapsVaultBundle>(
      'vault-sssi-maps.enc.json'
    ).catch((err) => {
      sssiMapsBundlePromise = null;
      throw err;
    });
  }
  return sssiMapsBundlePromise;
}

export function loadDragonflyBooksIndex(): Promise<DragonflyBooksIndexBundle> {
  if (!dragonflyBooksIndexPromise) {
    dragonflyBooksIndexPromise =
      fetchDecryptedVaultShard<DragonflyBooksIndexBundle>(
        'vault-dragonfly-books-index.enc.json'
      ).catch((err) => {
        dragonflyBooksIndexPromise = null;
        throw err;
      });
  }
  return dragonflyBooksIndexPromise;
}

export function loadDragonflyBooksFull(): Promise<DragonflyBooksFullBundle> {
  if (!dragonflyBooksFullPromise) {
    dragonflyBooksFullPromise =
      fetchDecryptedVaultShard<DragonflyBooksFullBundle>(
        'vault-dragonfly-books-full.enc.json'
      ).catch((err) => {
        dragonflyBooksFullPromise = null;
        throw err;
      });
  }
  return dragonflyBooksFullPromise;
}

export function findDragonflyBookAccount(
  bundle: DragonflyBooksIndexBundle,
  scientificName: string,
  synonyms?: string[]
): DragonflyBookSpeciesAccount | null {
  const candidates: string[] = [];
  const push = (raw?: string) => {
    if (!raw) return;
    const cleaned = raw
      .replace(/^[^A-Za-z]+/, '')
      .replace(/（[^）]*）/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim();
    if (!cleaned) return;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    if (exact && !candidates.includes(exact)) candidates.push(exact);
    if (bin && !candidates.includes(bin)) candidates.push(bin);
  };

  push(scientificName);
  if (synonyms) {
    for (const s of synonyms) {
      // Handle notes like "舊學名（香港蜻蜓書 AFCD 2011）：Rhipidolestes janetae"
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/);
      if (m) push(m[0]);
      else push(s);
    }
  }

  for (const key of candidates) {
    if (bundle.bySci[key]) return bundle.bySci[key];
    const mapped = bundle.aliasToCanonical?.[key];
    if (mapped && bundle.bySci[mapped]) return bundle.bySci[mapped];
  }
  return null;
}

export function loadJidfDragonflyIndex(): Promise<JidfDragonflyIndexBundle> {
  if (!jidfIndexPromise) {
    jidfIndexPromise = fetchDecryptedVaultShard<JidfDragonflyIndexBundle>(
      'vault-jidf-index.enc.json'
    ).catch((err) => {
      jidfIndexPromise = null;
      throw err;
    });
  }
  return jidfIndexPromise;
}

export function loadJidfDragonflyFull(): Promise<JidfDragonflyFullBundle> {
  if (!jidfFullPromise) {
    jidfFullPromise = fetchDecryptedVaultShard<JidfDragonflyFullBundle>(
      'vault-jidf-full.enc.json'
    ).catch((err) => {
      jidfFullPromise = null;
      throw err;
    });
  }
  return jidfFullPromise;
}

export function loadJidfTablePlates(): Promise<JidfTablesVaultBundle> {
  if (!jidfTablesPromise) {
    jidfTablesPromise = fetchDecryptedVaultShard<JidfTablesVaultBundle>(
      'vault-jidf-tables.enc.json'
    ).catch((err) => {
      jidfTablesPromise = null;
      throw err;
    });
  }
  return jidfTablesPromise;
}

export function findReelsAssessmentForSpecies(
  bundle: JidfDragonflyIndexBundle,
  scientificName: string,
  synonyms?: string[]
): ReelsSpeciesAssessment | null {
  const candidates: string[] = [];
  const push = (raw?: string) => {
    if (!raw) return;
    const cleaned = raw
      .replace(/^[^A-Za-z]+/, '')
      .replace(/（[^）]*）/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim();
    if (!cleaned) return;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    if (exact && !candidates.includes(exact)) candidates.push(exact);
    if (bin && !candidates.includes(bin)) candidates.push(bin);
  };
  push(scientificName);
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/);
      if (m) push(m[0]);
      else push(s);
    }
  }
  for (const key of candidates) {
    if (bundle.bySci[key]) return bundle.bySci[key];
    const mapped = bundle.aliasToCanonical?.[key];
    if (mapped && bundle.bySci[mapped]) return bundle.bySci[mapped];
  }
  return null;
}

export function loadSpiderBooksIndex(): Promise<SpiderBooksIndexBundle> {
  if (!spiderBooksIndexPromise) {
    spiderBooksIndexPromise = fetchDecryptedVaultShard<SpiderBooksIndexBundle>(
      'vault-spiders-index.enc.json'
    ).catch((err) => {
      spiderBooksIndexPromise = null;
      throw err;
    });
  }
  return spiderBooksIndexPromise;
}

export function loadSpiderPlatesBundle(): Promise<SpiderPlatesVaultBundle> {
  if (!spiderPlatesPromise) {
    spiderPlatesPromise = fetchDecryptedVaultShard<SpiderPlatesVaultBundle>(
      'vault-spiders-plates.enc.json'
    ).catch((err) => {
      spiderPlatesPromise = null;
      throw err;
    });
  }
  return spiderPlatesPromise;
}

export function loadCnSpidersIndex(): Promise<CnSpidersIndexBundle> {
  if (!cnSpidersIndexPromise) {
    cnSpidersIndexPromise = fetchDecryptedVaultShard<CnSpidersIndexBundle>(
      'vault-cn-spiders-index.enc.json'
    ).catch((err) => {
      cnSpidersIndexPromise = null;
      throw err;
    });
  }
  return cnSpidersIndexPromise;
}

export function loadCnSpidersPlates(): Promise<CnSpidersPlatesBundle> {
  if (!cnSpidersPlatesPromise) {
    cnSpidersPlatesPromise = fetchDecryptedVaultShard<CnSpidersPlatesBundle>(
      'vault-cn-spiders-plates.enc.json'
    ).catch((err) => {
      cnSpidersPlatesPromise = null;
      throw err;
    });
  }
  return cnSpidersPlatesPromise;
}

export function loadCnDragonfliesIndex(): Promise<CnDragonfliesIndexBundle> {
  if (!cnDragonfliesIndexPromise) {
    cnDragonfliesIndexPromise =
      fetchDecryptedVaultShard<CnDragonfliesIndexBundle>(
        'vault-cn-dragonflies-index.enc.json'
      ).catch((err) => {
        cnDragonfliesIndexPromise = null;
        throw err;
      });
  }
  return cnDragonfliesIndexPromise;
}

export function loadCnDragonfliesPlates(): Promise<CnDragonfliesPlatesBundle> {
  if (!cnDragonfliesPlatesPromise) {
    cnDragonfliesPlatesPromise =
      fetchDecryptedVaultShard<CnDragonfliesPlatesBundle>(
        'vault-cn-dragonflies-plates.enc.json'
      ).catch((err) => {
        cnDragonfliesPlatesPromise = null;
        throw err;
      });
  }
  return cnDragonfliesPlatesPromise;
}

export function findCnSpiderAccount(
  bundle: CnSpidersIndexBundle,
  scientificName: string,
  synonyms?: string[]
): CnSpiderSpeciesAccount | null {
  const tryLookup = (raw?: string): CnSpiderSpeciesAccount | null => {
    if (!raw) return null;
    const cleaned = raw
      .replace(/^[^A-Za-z]+/, '')
      .replace(/（[^）]*）/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim();
    if (!cleaned) return null;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    const idx = bundle.bySci[exact] ?? bundle.bySci[bin];
    return typeof idx === 'number' ? bundle.species[idx] ?? null : null;
  };
  const direct = tryLookup(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/);
      const hit = tryLookup(m ? m[0] : s);
      if (hit) return hit;
    }
  }
  return null;
}

export function findCnDragonflyAccount(
  bundle: CnDragonfliesIndexBundle,
  scientificName: string,
  synonyms?: string[]
): CnDragonflySpeciesAccount | null {
  const tryLookup = (raw?: string): CnDragonflySpeciesAccount | null => {
    if (!raw) return null;
    const cleaned = raw
      .replace(/^[^A-Za-z]+/, '')
      .replace(/（[^）]*）/g, '')
      .replace(/\([^)]*\)/g, '')
      .trim();
    if (!cleaned) return null;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    const idx =
      bundle.bySci[exact] ??
      bundle.bySci[bin] ??
      (bundle.aliasToSci?.[exact] ? bundle.bySci[bundle.aliasToSci[exact]] : undefined) ??
      (bundle.aliasToSci?.[bin] ? bundle.bySci[bundle.aliasToSci[bin]] : undefined);
    return typeof idx === 'number' ? bundle.species[idx] ?? null : null;
  };
  const direct = tryLookup(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+(?:\s+[a-z]+)?/);
      const hit = tryLookup(m ? m[0] : s);
      if (hit) return hit;
    }
  }
  return null;
}

export function buildCnSpiderOfficialRecord(
  sp: CnSpiderSpeciesAccount
): OfficialChecklistSpecies {
  return {
    id: sp.id,
    scientificName: sp.scientificName,
    enName: '',
    zhName: sp.zhName,
    zhNameSource: '《中國蜘蛛生態大圖鑑》',
    kingdom: 'Animalia',
    kingdomZh: '動物界',
    phylum: 'Arthropoda',
    phylumZh: '節肢動物門',
    className: 'Arachnida',
    classZh: '蛛形綱',
    order: 'Araneae',
    orderZh: '蜘蛛目',
    family: sp.family,
    familyZh: sp.familyZh,
    genus: sp.genus || extractGenusName(sp.scientificName),
    genusZh: sp.genusZh || '',
    pdfPage: sp.bookPage,
    checklistEn: 'Chinese Spiders Illustrated',
    checklistZh: '《中國蜘蛛生態大圖鑑》學習種',
    sourceKind: 'cn_spiders_atlas',
    regionCode: sp.inHK ? 'HK' : 'CN',
  };
}

export function buildCnDragonflyOfficialRecord(
  sp: CnDragonflySpeciesAccount
): OfficialChecklistSpecies {
  return {
    id: sp.id,
    scientificName: sp.scientificName,
    authority: sp.authority,
    enName: '',
    zhName: sp.zhName,
    zhNameSource: '《中國蜻蜓大圖鑑》',
    kingdom: 'Animalia',
    kingdomZh: '動物界',
    phylum: 'Arthropoda',
    phylumZh: '節肢動物門',
    className: 'Insecta',
    classZh: '昆蟲綱',
    order: 'Odonata',
    orderZh: '蜻蛉目',
    suborder: sp.suborder,
    suborderZh: sp.suborderZh,
    family: sp.family,
    familyZh: sp.familyZh,
    genus: sp.genus || extractGenusName(sp.scientificName),
    genusZh: sp.genusZh || '',
    pdfPage: sp.bookPage,
    checklistEn: 'Dragonflies and Damselflies of China',
    checklistZh: '《中國蜻蜓大圖鑑》學習種',
    sourceKind: 'cn_dragonflies_atlas',
    regionCode: sp.inHK ? 'HK' : 'CN',
  };
}

export function loadCnBirdsIndex(): Promise<CnBirdsIndexBundle> {
  if (!cnBirdsIndexPromise) {
    cnBirdsIndexPromise = fetchDecryptedVaultShard<CnBirdsIndexBundle>(
      'vault-cn-birds-index.enc.json'
    ).catch((err) => {
      cnBirdsIndexPromise = null;
      throw err;
    });
  }
  return cnBirdsIndexPromise;
}

export function loadCnBirdsPlates(): Promise<CnBirdsPlatesBundle> {
  if (!cnBirdsPlatesPromise) {
    cnBirdsPlatesPromise = fetchDecryptedVaultShard<CnBirdsPlatesBundle>(
      'vault-cn-birds-plates.enc.json'
    ).catch((err) => {
      cnBirdsPlatesPromise = null;
      throw err;
    });
  }
  return cnBirdsPlatesPromise;
}

export function loadCnButterfliesIndex(): Promise<CnButterfliesIndexBundle> {
  if (!cnButterfliesIndexPromise) {
    cnButterfliesIndexPromise =
      fetchDecryptedVaultShard<CnButterfliesIndexBundle>(
        'vault-cn-butterflies-index.enc.json'
      ).catch((err) => {
        cnButterfliesIndexPromise = null;
        throw err;
      });
  }
  return cnButterfliesIndexPromise;
}

export function loadCnButterfliesPlates(): Promise<CnButterfliesPlatesBundle> {
  if (!cnButterfliesPlatesPromise) {
    cnButterfliesPlatesPromise =
      fetchDecryptedVaultShard<CnButterfliesPlatesBundle>(
        'vault-cn-butterflies-plates.enc.json'
      ).catch((err) => {
        cnButterfliesPlatesPromise = null;
        throw err;
      });
  }
  return cnButterfliesPlatesPromise;
}

export function findHkscBirdAccount(
  bundle: CnBirdsIndexBundle,
  scientificName: string,
  synonyms?: string[]
): HkscBirdAccount | null {
  const tryKey = (raw?: string): HkscBirdAccount | null => {
    if (!raw) return null;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return null;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    const idx = bundle.hkscBySci[exact] ?? bundle.hkscBySci[bin];
    return typeof idx === 'number' ? bundle.hkscSpecies[idx] ?? null : null;
  };
  const direct = tryKey(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      const hit = tryKey(m ? m[0] : s);
      if (hit) return hit;
    }
  }
  return null;
}

export function findCnBirdAccount(
  bundle: CnBirdsIndexBundle,
  scientificName: string,
  synonyms?: string[]
): CnBirdAccount | null {
  const tryKey = (raw?: string): CnBirdAccount | null => {
    if (!raw) return null;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return null;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    const idx = bundle.cnBySci[exact] ?? bundle.cnBySci[bin];
    return typeof idx === 'number' ? bundle.cnSpecies[idx] ?? null : null;
  };
  const direct = tryKey(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      const hit = tryKey(m ? m[0] : s);
      if (hit) return hit;
    }
  }
  return null;
}

export function buildCnBirdOfficialRecord(
  sp: CnBirdAccount
): OfficialChecklistSpecies {
  return {
    id: sp.id,
    scientificName: sp.scientificName,
    enName: sp.enName || '',
    zhName: sp.zhName,
    zhNameSource: '《中國鳥類觀察手冊》',
    kingdom: 'Animalia',
    kingdomZh: '動物界',
    phylum: 'Chordata',
    phylumZh: '脊索動物門',
    className: 'Aves',
    classZh: '鳥綱',
    order: sp.order || 'Passeriformes',
    orderZh: sp.orderZh || '',
    family: sp.family || 'Unplaced',
    familyZh: sp.familyZh || '',
    genus: sp.genus || extractGenusName(sp.scientificName),
    genusZh: '',
    pdfPage: sp.bookPage,
    checklistEn: 'CNG Field Guide to the Birds of China',
    checklistZh: '《中國鳥類觀察手冊》學習種',
    sourceKind: 'cn_birds_handbook',
    regionCode: sp.inHK ? 'HK' : 'CN',
  };
}

export function findCnButterflyGenusProfile(
  bundle: CnButterfliesIndexBundle,
  genusOrSci: string
): CnButterflyGenusProfile | null {
  const g = extractGenusName(genusOrSci) || genusOrSci.trim();
  if (!g) return null;
  return bundle.generaByName[g.toLowerCase()] ?? null;
}

export function findHkscBirdFamilyProfiles(
  bundle: CnBirdsIndexBundle,
  familyName: string
): HkscBirdFamilyProfile[] {
  const key = familyName.trim().toLowerCase();
  if (!key || !bundle.hkscFamiliesByName) return [];
  return bundle.hkscFamiliesByName[key] ?? [];
}

export function findCnBirdOrderOverview(
  bundle: CnBirdsIndexBundle,
  orderName: string
): CnBirdTaxonOverviewProfile | null {
  const key = orderName.trim().toLowerCase();
  if (!key || !bundle.cnOrdersByName) return null;
  return bundle.cnOrdersByName[key] ?? null;
}

export function findCnBirdFamilyOverview(
  bundle: CnBirdsIndexBundle,
  familyName: string
): CnBirdTaxonOverviewProfile | null {
  const key = familyName.trim().toLowerCase();
  if (!key || !bundle.cnFamiliesByName) return null;
  return bundle.cnFamiliesByName[key] ?? null;
}

export function loadCollinsBirdsBundle(): Promise<CollinsBirdsBundle> {
  if (!collinsBirdsPromise) {
    collinsBirdsPromise = fetchDecryptedVaultShard<CollinsBirdsBundle>(
      'vault-collins-birds.enc.json'
    ).catch((err) => {
      collinsBirdsPromise = null;
      throw err;
    });
  }
  return collinsBirdsPromise;
}

export function findCollinsBirdAccount(
  bundle: CollinsBirdsBundle,
  scientificName: string,
  synonyms?: string[]
): CollinsBirdSpeciesAccount | null {
  const tryKey = (raw?: string): CollinsBirdSpeciesAccount | null => {
    if (!raw) return null;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return null;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    const idx = bundle.bySci[exact] ?? bundle.bySci[bin];
    return typeof idx === 'number' ? bundle.species[idx] ?? null : null;
  };
  const direct = tryKey(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      const hit = tryKey(m ? m[0] : s);
      if (hit) return hit;
    }
  }
  return null;
}

export function buildCollinsBirdOfficialRecord(
  sp: CollinsBirdSpeciesAccount
): OfficialChecklistSpecies {
  return {
    id: sp.id,
    scientificName: sp.scientificName,
    enName: sp.enName,
    zhName: sp.enName,
    kingdom: 'Animalia',
    kingdomZh: '動物界',
    phylum: 'Chordata',
    phylumZh: '脊索動物門',
    className: 'Aves',
    classZh: '鳥綱',
    order: sp.order || 'Passeriformes',
    orderZh: sp.orderZh || '',
    family: sp.family,
    familyZh: sp.familyZh || '',
    genus: sp.genus || extractGenusName(sp.scientificName),
    genusZh: '',
    pdfPage: sp.pdfPage,
    checklistEn: 'Collins Birds of the World',
    checklistZh: '《Collins 世界鳥類》學習種',
    sourceKind: 'collins_world_birds',
    regionCode: sp.inHK ? 'HK' : undefined,
  };
}

export function loadTwButterfliesBundle(): Promise<TwButterfliesBundle> {
  if (!twButterfliesPromise) {
    twButterfliesPromise = fetchDecryptedVaultShard<TwButterfliesBundle>(
      'vault-tw-butterflies.enc.json'
    ).catch((err) => {
      twButterfliesPromise = null;
      throw err;
    });
  }
  return twButterfliesPromise;
}

export function findTwButterflyAccount(
  bundle: TwButterfliesBundle,
  scientificName: string,
  synonyms?: string[]
): TwButterflySpeciesAccount | null {
  const tryKey = (raw?: string): TwButterflySpeciesAccount | null => {
    if (!raw) return null;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return null;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    const idx = bundle.bySci[exact] ?? bundle.bySci[bin];
    return typeof idx === 'number' ? bundle.species[idx] ?? null : null;
  };
  const direct = tryKey(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      const hit = tryKey(m ? m[0] : s);
      if (hit) return hit;
    }
  }
  return null;
}

export function buildTwButterflyOfficialRecord(
  sp: TwButterflySpeciesAccount
): OfficialChecklistSpecies {
  return {
    id: sp.id,
    scientificName: sp.scientificName,
    authority: sp.authority,
    enName: '',
    zhName: sp.zhNameTw,
    zhNameTw: sp.zhNameTw,
    zhNameSource: '《臺灣蝶類誌》',
    kingdom: 'Animalia',
    kingdomZh: '動物界',
    phylum: 'Arthropoda',
    phylumZh: '節肢動物門',
    className: 'Insecta',
    classZh: '昆蟲綱',
    order: 'Lepidoptera',
    orderZh: '鱗翅目',
    family: sp.family,
    familyZh: sp.familyZh,
    genus: sp.genus || extractGenusName(sp.scientificName),
    genusZh: sp.genusZh || '',
    pdfPage: sp.bookPage,
    checklistEn: 'Butterfly Fauna of Taiwan (Vol. I–V)',
    checklistZh: '《臺灣蝶類誌》學習種',
    sourceKind: 'tw_butterflies_fauna',
    regionCode: sp.inHK ? 'HK' : 'TW',
  };
}

export function loadWorldBirdMonographs(): Promise<WorldBirdMonographsBundle> {
  if (!worldBirdMonographsPromise) {
    worldBirdMonographsPromise = fetchDecryptedVaultShard<WorldBirdMonographsBundle>(
      'vault-world-bird-monographs.enc.json'
    ).catch((err) => {
      worldBirdMonographsPromise = null;
      throw err;
    });
  }
  return worldBirdMonographsPromise;
}

export function findWinklerBirdFamily(
  bundle: WorldBirdMonographsBundle,
  familyName: string
): WinklerBirdFamilyProfile | null {
  const key = familyName.trim().toLowerCase();
  if (!key) return null;
  if (bundle.winklerFamiliesByName[key]) return bundle.winklerFamiliesByName[key];
  for (const alias of bundle.familyAliases?.[key] ?? []) {
    if (bundle.winklerFamiliesByName[alias]) return bundle.winklerFamiliesByName[alias];
  }
  return null;
}

export function findElphickBirdFamily(
  bundle: WorldBirdMonographsBundle,
  familyName: string
): ElphickBirdFamilyProfile | null {
  const key = familyName.trim().toLowerCase();
  if (!key) return null;
  if (bundle.elphickFamiliesByName[key]) return bundle.elphickFamiliesByName[key];
  for (const alias of bundle.familyAliases?.[key] ?? []) {
    if (bundle.elphickFamiliesByName[alias]) return bundle.elphickFamiliesByName[alias];
  }
  return null;
}

export function findBeamanMadgeBirdFamily(
  bundle: WorldBirdMonographsBundle,
  familyName: string
): BeamanMadgeFamilyProfile | null {
  const key = familyName.trim().toLowerCase();
  if (!key) return null;
  if (bundle.bmFamiliesByName[key]) return bundle.bmFamiliesByName[key];
  for (const alias of bundle.familyAliases?.[key] ?? []) {
    if (bundle.bmFamiliesByName[alias]) return bundle.bmFamiliesByName[alias];
  }
  return null;
}

export function findBeamanMadgeBirdAccount(
  bundle: WorldBirdMonographsBundle,
  scientificName: string,
  synonyms?: string[]
): BeamanMadgeSpeciesAccount | null {
  const tryKey = (raw?: string): BeamanMadgeSpeciesAccount | null => {
    if (!raw) return null;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return null;
    const exact = cleaned.toLowerCase();
    if (bundle.bmSpeciesBySci[exact]) return bundle.bmSpeciesBySci[exact];
    const bin = normalizeBinomialKey(cleaned);
    if (bin && bundle.bmSpeciesBySci[bin]) return bundle.bmSpeciesBySci[bin];
    return null;
  };
  const direct = tryKey(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      const found = tryKey(m ? m[0] : s);
      if (found) return found;
    }
  }
  return null;
}

export function loadHkButterflyNotes(): Promise<HkButterflyNotesBundle> {
  if (!hkButterflyNotesPromise) {
    hkButterflyNotesPromise = fetchDecryptedVaultShard<HkButterflyNotesBundle>(
      'vault-hk-butterfly-notes.enc.json'
    ).catch((err) => {
      hkButterflyNotesPromise = null;
      throw err;
    });
  }
  return hkButterflyNotesPromise;
}

export function findHkButterflyNoteFamilies(
  bundle: HkButterflyNotesBundle,
  familyName: string
): HkButterflyNoteFamilyProfile[] {
  const key = familyName.trim().toLowerCase();
  return bundle.familiesByModern[key] ?? [];
}

export function findHkButterflyNoteAccounts(
  bundle: HkButterflyNotesBundle,
  scientificName: string,
  zhName?: string
): HkButterflyNoteSpeciesAccount[] {
  const seen = new Set<string>();
  const out: HkButterflyNoteSpeciesAccount[] = [];
  const pushAll = (arr?: HkButterflyNoteSpeciesAccount[]) => {
    if (!arr) return;
    for (const acc of arr) {
      if (!seen.has(acc.id)) {
        seen.add(acc.id);
        out.push(acc);
      }
    }
  };
  const cleaned = scientificName.replace(/^[^A-Za-z]+/, '').trim();
  if (cleaned) {
    const exact = cleaned.toLowerCase();
    pushAll(bundle.speciesBySci[exact]);
    const bin = normalizeBinomialKey(cleaned);
    if (bin) {
      pushAll(bundle.speciesBySci[bin]);
      for (const [k, list] of Object.entries(bundle.speciesBySci)) {
        if (k === bin || k.startsWith(`${bin} `)) {
          pushAll(list);
        }
      }
    }
  }
  if (out.length === 0 && zhName) {
    const normZh = zhName.replace(/鳯/g, '鳳').replace(/\s+/g, '').trim();
    pushAll(bundle.speciesByZh[normZh]);
  }
  return out;
}

export function loadCnOdonataClassics(): Promise<CnOdonataClassicsBundle> {
  if (!cnOdonataClassicsPromise) {
    cnOdonataClassicsPromise = fetchDecryptedVaultShard<CnOdonataClassicsBundle>(
      'vault-cn-odonata-classics.enc.json'
    ).catch((err) => {
      cnOdonataClassicsPromise = null;
      throw err;
    });
  }
  return cnOdonataClassicsPromise;
}

export function findOdonataClassicAccounts(
  bundle: CnOdonataClassicsBundle,
  scientificName: string,
  synonyms?: string[]
): ClassicMonographSpeciesAccount[] {
  const hitIndexes = new Set<number>();
  const tryKey = (raw?: string) => {
    if (!raw) return;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    for (const idx of bundle.bySci[exact] ?? []) hitIndexes.add(idx);
    for (const idx of bundle.bySci[bin] ?? []) hitIndexes.add(idx);
  };
  tryKey(scientificName);
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      tryKey(m ? m[0] : s);
    }
  }
  return Array.from(hitIndexes)
    .map((i) => bundle.accounts[i])
    .filter((a): a is ClassicMonographSpeciesAccount => Boolean(a));
}

export function findOdonataClassicKeys(
  bundle: CnOdonataClassicsBundle,
  rank: 'order' | 'family' | 'subfamily' | 'genus',
  targetName: string
): ClassicDichotomousKey[] {
  const key = `${rank}:${targetName.trim().toLowerCase()}`;
  const idxs = bundle.keysByTarget[key] ?? [];
  return idxs
    .map((i) => bundle.keys[i])
    .filter((k): k is ClassicDichotomousKey => Boolean(k));
}

export function loadCnButterflyMonographs(): Promise<CnButterflyMonographsBundle> {
  if (!cnButterflyMonographsPromise) {
    cnButterflyMonographsPromise = fetchDecryptedVaultShard<CnButterflyMonographsBundle>(
      'vault-cn-butterfly-monographs.enc.json'
    ).catch((err) => {
      cnButterflyMonographsPromise = null;
      throw err;
    });
  }
  return cnButterflyMonographsPromise;
}

export function findButterflyMonographAccounts(
  bundle: CnButterflyMonographsBundle,
  scientificName: string,
  synonyms?: string[]
): ClassicMonographSpeciesAccount[] {
  const hitIndexes = new Set<number>();
  const tryKey = (raw?: string) => {
    if (!raw) return;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return;
    const exact = cleaned.toLowerCase();
    const bin = normalizeBinomialKey(cleaned);
    for (const idx of bundle.bySci[exact] ?? []) hitIndexes.add(idx);
    for (const idx of bundle.bySci[bin] ?? []) hitIndexes.add(idx);
  };
  tryKey(scientificName);
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      tryKey(m ? m[0] : s);
    }
  }
  return Array.from(hitIndexes)
    .map((i) => bundle.accounts[i])
    .filter((a): a is ClassicMonographSpeciesAccount => Boolean(a));
}

export function findButterflyMonographKeys(
  bundle: CnButterflyMonographsBundle,
  rank: 'order' | 'family' | 'subfamily' | 'genus',
  targetName: string
): ClassicDichotomousKey[] {
  const key = `${rank}:${targetName.trim().toLowerCase()}`;
  const idxs = bundle.keysByTarget[key] ?? [];
  return idxs
    .map((i) => bundle.keys[i])
    .filter((k): k is ClassicDichotomousKey => Boolean(k));
}

export function loadHkuOdonataLarvaeIndex(): Promise<HkuOdonataLarvaeIndexBundle> {
  if (!hkuOdonataLarvaeIndexPromise) {
    hkuOdonataLarvaeIndexPromise = fetchDecryptedVaultShard<HkuOdonataLarvaeIndexBundle>(
      'vault-hku-odonata-larvae-index.enc.json'
    ).catch((err) => {
      hkuOdonataLarvaeIndexPromise = null;
      throw err;
    });
  }
  return hkuOdonataLarvaeIndexPromise;
}

export function loadHkuOdonataLarvaePlates(): Promise<HkuOdonataLarvaePlatesBundle> {
  if (!hkuOdonataLarvaePlatesPromise) {
    hkuOdonataLarvaePlatesPromise = fetchDecryptedVaultShard<HkuOdonataLarvaePlatesBundle>(
      'vault-hku-odonata-larvae-plates.enc.json'
    ).catch((err) => {
      hkuOdonataLarvaePlatesPromise = null;
      throw err;
    });
  }
  return hkuOdonataLarvaePlatesPromise;
}

export function loadHkuOdonataLarvaePhotos(
  suborder: 'Anisoptera' | 'Zygoptera'
): Promise<HkuOdonataLarvaePhotosBundle> {
  if (suborder === 'Anisoptera') {
    if (!hkuOdonataAnisopteraPhotosPromise) {
      hkuOdonataAnisopteraPhotosPromise = fetchDecryptedVaultShard<HkuOdonataLarvaePhotosBundle>(
        'vault-hku-odonata-larvae-anisoptera-photos.enc.json'
      ).catch((err) => {
        hkuOdonataAnisopteraPhotosPromise = null;
        throw err;
      });
    }
    return hkuOdonataAnisopteraPhotosPromise;
  }
  if (!hkuOdonataZygopteraPhotosPromise) {
    hkuOdonataZygopteraPhotosPromise = fetchDecryptedVaultShard<HkuOdonataLarvaePhotosBundle>(
      'vault-hku-odonata-larvae-zygoptera-photos.enc.json'
    ).catch((err) => {
      hkuOdonataZygopteraPhotosPromise = null;
      throw err;
    });
  }
  return hkuOdonataZygopteraPhotosPromise;
}

export function findHkuLarvaAccountForSpecies(
  bundle: HkuOdonataLarvaeIndexBundle,
  scientificName: string,
  synonyms?: string[]
): HkuOdonataLarvaAccount | null {
  const tryKey = (raw?: string): HkuOdonataLarvaAccount | null => {
    if (!raw) return null;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return null;
    const exactId = bundle.bySci[cleaned.toLowerCase()];
    if (exactId) {
      return bundle.accounts.find((a) => a.id === exactId) ?? null;
    }
    const binId = bundle.bySci[normalizeBinomialKey(cleaned)];
    if (binId) {
      return bundle.accounts.find((a) => a.id === binId) ?? null;
    }
    return null;
  };
  const direct = tryKey(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      const found = tryKey(m ? m[0] : s);
      if (found) return found;
    }
  }
  return null;
}

export function loadHkuReptilesIndex(): Promise<HkuReptilesIndexBundle> {
  if (!hkuReptilesIndexPromise) {
    hkuReptilesIndexPromise = fetchDecryptedVaultShard<HkuReptilesIndexBundle>(
      'vault-hku-reptiles-index.enc.json'
    ).catch((err) => {
      hkuReptilesIndexPromise = null;
      throw err;
    });
  }
  return hkuReptilesIndexPromise;
}

export function loadHkuReptilesPhotos(
  group: 'snakes' | 'lizards' | 'turtles'
): Promise<HkuReptilesPhotosBundle> {
  if (group === 'snakes') {
    if (!hkuReptilesSnakesPhotosPromise) {
      hkuReptilesSnakesPhotosPromise = fetchDecryptedVaultShard<HkuReptilesPhotosBundle>(
        'vault-hku-reptiles-snakes-photos.enc.json'
      ).catch((err) => {
        hkuReptilesSnakesPhotosPromise = null;
        throw err;
      });
    }
    return hkuReptilesSnakesPhotosPromise;
  }
  if (group === 'lizards') {
    if (!hkuReptilesLizardsPhotosPromise) {
      hkuReptilesLizardsPhotosPromise = fetchDecryptedVaultShard<HkuReptilesPhotosBundle>(
        'vault-hku-reptiles-lizards-photos.enc.json'
      ).catch((err) => {
        hkuReptilesLizardsPhotosPromise = null;
        throw err;
      });
    }
    return hkuReptilesLizardsPhotosPromise;
  }
  if (!hkuReptilesTurtlesPhotosPromise) {
    hkuReptilesTurtlesPhotosPromise = fetchDecryptedVaultShard<HkuReptilesPhotosBundle>(
      'vault-hku-reptiles-turtles-photos.enc.json'
    ).catch((err) => {
      hkuReptilesTurtlesPhotosPromise = null;
      throw err;
    });
  }
  return hkuReptilesTurtlesPhotosPromise;
}

export function mapHkuAddedReptiles(
  bundle: HkuReptilesIndexBundle
): OfficialChecklistSpecies[] {
  return (bundle.addedSpecies || []).map((r) => ({
    id: r.id,
    scientificName: r.scientificName,
    authority: r.authority || undefined,
    enName: r.enName || '',
    zhName: r.zhName || '',
    zhNameSource: 'HKU 香港爬行動物名錄 (2012)',
    kingdom: 'Animalia' as BioKingdom,
    kingdomZh: '動物界',
    phylum: 'Chordata',
    phylumZh: '脊索動物門',
    className: 'Reptilia',
    classZh: '爬行綱',
    order: r.order || 'Squamata',
    orderZh: r.orderZh || '有鱗目',
    suborder: r.suborder || undefined,
    suborderZh: r.suborderZh || undefined,
    family: r.family || 'Unplaced',
    familyZh: r.familyZh || '',
    genus: r.genus || extractGenusName(r.scientificName),
    genusZh: r.genusZh || '',
    synonyms: r.synonyms?.length ? r.synonyms : undefined,
    checklistEn: `HKU Checklist of Reptiles in Hong Kong (${r.originStatus || 'Recorded'})`,
    checklistZh: `HKU 香港爬行動物名錄補充（${r.originStatus === 'Introduced' ? '外來種' : r.originStatus === 'Uncertain' ? '現況待定／歷史紀錄' : '原生紀錄'}）`,
    sourceKind: 'hku_reptiles' as const,
    curatedSpeciesId: matchCuratedSpeciesId(r.scientificName),
    regionCode: 'HK',
  }));
}

export function loadHkuAddedReptiles(): Promise<OfficialChecklistSpecies[]> {
  return loadHkuReptilesIndex().then(mapHkuAddedReptiles);
}

export function findHkuReptileAccountForSpecies(
  bundle: HkuReptilesIndexBundle,
  scientificName: string,
  synonyms?: string[]
): HkuReptileAccount | null {
  const tryKey = (raw?: string): HkuReptileAccount | null => {
    if (!raw) return null;
    const cleaned = raw.replace(/^[^A-Za-z]+/, '').trim();
    if (!cleaned) return null;
    const exactId = bundle.bySci[cleaned.toLowerCase()];
    if (exactId) {
      return bundle.accounts.find((a) => a.id === exactId) ?? null;
    }
    const binId = bundle.bySci[normalizeBinomialKey(cleaned)];
    if (binId) {
      return bundle.accounts.find((a) => a.id === binId) ?? null;
    }
    return null;
  };
  const direct = tryKey(scientificName);
  if (direct) return direct;
  if (synonyms) {
    for (const s of synonyms) {
      const m = s.match(/[A-Z][a-z]+\s+[a-z]+/);
      const found = tryKey(m ? m[0] : s);
      if (found) return found;
    }
  }
  return null;
}

export function resolveOfficialInsectForHostRow(
  row: HostRelationRecord,
  insectsList: OfficialChecklistSpecies[]
): OfficialChecklistSpecies {
  const { byExact, bySynonym, byBinomial } = getInsectLookupIndex(insectsList);
  const exactKey = row.insectScientificName.trim().toLowerCase();
  const binKey = normalizeBinomialKey(row.insectScientificName);

  const matched =
    byExact.get(exactKey) ??
    bySynonym.get(binKey) ??
    (!binKey.endsWith(' sp.') && !binKey.endsWith(' spp.')
      ? byBinomial.get(binKey)
      : undefined);

  if (matched) return matched;

  const ordMeta = ORDER_CODE_MAP[(row.orderCode || '').toUpperCase()];
  const genus = row.insectGenus || extractGenusName(row.insectScientificName);

  return {
    id: `afcd-p2-${row.category}-${row.pdfPage}-${exactKey.replace(/[^a-z0-9]+/g, '-')}`,
    scientificName: row.insectScientificName,
    enName: row.insectCommonName || '',
    zhName: row.insectZhName || '',
    phylum: 'Arthropoda',
    phylumZh: '節肢動物門',
    className: 'Insecta',
    classZh: '昆蟲綱',
    order: ordMeta?.order || row.orderCode || 'Unplaced',
    orderZh: ordMeta?.orderZh || '',
    family: row.insectFamily || 'Unplaced',
    familyZh: row.insectFamilyZh || '',
    genus,
    genusZh: row.insectGenusZh || '',
    pdfPage: row.pdfPage,
    checklistEn: 'Insects (2nd Ed.) Part II',
    checklistZh: '香港昆蟲名錄（第二版）Part II 附錄',
    sourceKind: 'afcd_insects_2nd_ed',
    curatedSpeciesId: matchCuratedSpeciesId(row.insectScientificName),
    isPart2Fallback: true,
  };
}
