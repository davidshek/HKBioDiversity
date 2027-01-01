export type TaxonGroup = 'birds' | 'amphibians' | 'reptiles' | 'insects' | 'mammals';

export type HabitatType =
  | 'wetland'
  | 'forest'
  | 'stream'
  | 'mangrove'
  | 'grassland'
  | 'coastal';

export type HKRegion = 'NT' | 'KLN' | 'HKI' | 'Islands';

export type IUCNStatus = 'LC' | 'NT' | 'VU' | 'EN' | 'CR' | 'DD' | 'NE';

export type ActivityPeriod = 'diurnal' | 'nocturnal' | 'crepuscular' | 'both';

export interface Citation {
  title: string;
  publisher: string;
  url: string;
  note?: string;
}

export interface VerifiedPhoto {
  url: string;
  attribution: string;
  license: string;
  sourceUrl: string;
  caption?: string;
}

export interface TraitComparison {
  trait: string;
  selfValue: string;
  otherValue: string;
}

export interface SimilarSpeciesLink {
  speciesId: string;
  summary: string;
  comparisons: TraitComparison[];
}

export interface Species {
  id: string;
  zhName: string;
  enName: string;
  scientificName: string;
  familyZh: string;
  familyEn: string;
  taxonGroup: TaxonGroup;
  inatTaxonId: number;
  gbifTaxonKey: number;
  iucnStatus: IUCNStatus;
  hkProtection: string[];
  localStatus: string;
  locationSensitivity: 'standard' | 'high';
  habitats: HabitatType[];
  activeMonths: number[];
  activityPeriod: ActivityPeriod;
  sizeRange: string;
  diagnosticTraits: string[];
  ecologyNotes: string;
  seasonalNotes: string;
  hotspotIds: string[];
  similarSpecies: SimilarSpeciesLink[];
  referencePhoto: VerifiedPhoto;
  sources: Citation[];
}

export interface EcoSpot {
  id: string;
  zhName: string;
  enName: string;
  region: HKRegion;
  districtZh: string;
  coordinates: [number, number];
  primaryHabitat: HabitatType;
  habitats: HabitatType[];
  conservationDesignation: string;
  permitRequired?: boolean;
  permitInfo?: string;
  bestMonths: number[];
  ecologicalHighlights: string;
  accessSummary: string;
  featuredSpeciesIds: string[];
  sources: Citation[];
  isCustom?: boolean;
  createdAt?: string;
  isReelsSurveySite?: boolean;
  reelsSurvey?: ReelsDragonflySiteSurvey;
}

export type NoteTargetType = 'general' | 'spot' | 'species';

export interface FieldNote {
  id: string;
  targetType: NoteTargetType;
  targetId?: string;
  targetLabel?: string;
  title: string;
  content: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface EncryptedVaultEnvelope {
  v: 1;
  alg: 'AES-256-GCM';
  kdf: 'PBKDF2-SHA256';
  iter: number;
  salt: string;
  iv: string;
  ct: string;
}

export interface ClassicComparisonPair {
  id: string;
  title: string;
  subtitle: string;
  leftId: string;
  rightId: string;
}

export interface CuratedVaultBundle {
  speciesList: Species[];
  classicComparisonPairs: ClassicComparisonPair[];
  curatedAliases: Record<string, string>;
  spotEnrichments: Record<
    string,
    {
      ecologicalHighlights: string;
      featuredSpeciesIds: string[];
    }
  >;
}

export interface FieldObservation {
  id: string;
  speciesId: string | null;
  speciesName: string;
  scientificName?: string;
  spotId: string | null;
  locationName: string;
  observedDate: string;
  timeOfDay: 'diurnal' | 'nocturnal' | 'crepuscular';
  count: number;
  coordinates?: [number, number];
  notes: string;
  createdAt: string;
}

export interface INatObservationRecord {
  id: number;
  observedOn: string;
  placeGuess: string;
  userLogin: string;
  userName: string;
  photoUrl: string | null;
  photoAttribution: string;
  photoLicense: string;
  obscured: boolean;
  coordinates: [number, number] | null;
  taxonName: string;
  taxonPreferredCommonName: string;
  uri: string;
}

export interface GbifHKStats {
  totalOccurrences: number;
  taxonKey: number;
  datasets: {
    datasetKey: string;
    title: string;
    count: number;
    url: string;
  }[];
  gbifSpeciesUrl: string;
  gbifHkSearchUrl: string;
}

export interface CsvExportMeta {
  filename: string;
  title: string;
  source: string;
  rowCount: number;
  sizeBytes: number;
  relativePath: string;
}

export interface TaxonomyFamilyNode {
  name: string;
  zh: string;
  count: number;
}

export interface TaxonomyOrderNode {
  name: string;
  zh: string;
  count: number;
  families: TaxonomyFamilyNode[];
}

export interface TaxonomyClassNode {
  name: string;
  zh: string;
  count: number;
  orders: TaxonomyOrderNode[];
}

export interface TaxonomyPhylumNode {
  name: string;
  zh: string;
  count: number;
  classes: TaxonomyClassNode[];
}

export interface TaxonomyIndex {
  generatedAt: string;
  sources: {
    biodiversityCsv: {
      title: string;
      url: string;
      csvUrl: string;
      chordataCount: number;
      csvInsectEnrichedCount: number;
    };
    insectsPdf: {
      title: string;
      isbn: string;
      url: string;
      speciesCount: number;
      synonymsCount: number;
      part2Counts: {
        plant: number;
        stored: number;
        enemies: number;
        vertebrates: number;
      };
      referencesCount: number;
    };
  };
  totalAnimaliaSpecies: number;
  taxonomyTree: TaxonomyPhylumNode[];
}

export type BioKingdom = 'Animalia' | 'Plantae' | 'Algae' | 'Fungi';

export interface OfficialChecklistSpecies {
  id: string;
  scientificName: string;
  authority?: string;
  enName: string;
  zhName: string;
  zhNameSource?: string;
  kingdom?: BioKingdom;
  kingdomZh?: string;
  phylum: string;
  phylumZh: string;
  className: string;
  classZh: string;
  order: string;
  orderZh: string;
  suborder?: string;
  suborderZh?: string;
  superfamily?: string;
  superfamilyZh?: string;
  family: string;
  familyZh: string;
  subfamily?: string;
  subfamilyZh?: string;
  genus: string;
  genusZh: string;
  checklistEn?: string;
  checklistZh?: string;
  pdfPage?: number;
  synonyms?: string[];
  sourceKind:
    | 'afcd_csv'
    | 'afcd_insects_2nd_ed'
    | 'hkbih'
    | 'ebird'
    | 'inat_hk'
    | 'vn_odonata_checklist'
    | 'gbif_country'
    | 'cn_spiders_atlas'
    | 'cn_dragonflies_atlas'
    | 'cn_birds_handbook'
    | 'collins_world_birds'
    | 'tw_butterflies_fauna'
    | 'hku_reptiles';
  curatedSpeciesId?: string;
  isPart2Fallback?: boolean;
  ebirdSpeciesCode?: string;
  ebirdTaxonOrder?: number;
  inatTaxonId?: number;
  inatUrl?: string;
  /** Optional ISO-3166-1 alpha-2 region code (default 'HK') */
  regionCode?: string;
  /** Optional Taiwan Chinese common name (from Excel / iNaturalist zh-TW) */
  zhNameTw?: string;
  /** Optional IUCN Red List category (e.g. CR, EN, VU, NT, LC, DD, NE) */
  iucnCategory?: string;
  /** Regional geographic distribution details (e.g. Northern / Central / Southern Vietnam provinces) */
  regionDistribution?: {
    north?: string;
    central?: string;
    south?: string;
  };
  /** Availability of COI DNA barcode sequence */
  coiBarcodeAvailable?: boolean | null;
  /** Whether this overseas checklist species also occurs in the Hong Kong official catalog */
  sharedWithHK?: boolean;
  /** Optional GBIF usageKey & occurrence count for GBIF-imported country checklists */
  gbifTaxonKey?: number;
  gbifOccurrenceCount?: number;
  hkbihSpeciesId?: number;
  hkbihGroupId?: number;
  hkbihGroupZh?: string;
  hkbihSubGroupZh?: string;
  plantTypeZh?: string;
  hkbihNative?: string;
  hkbihHasCap?: boolean;
}

export type HostCategory = 'plant' | 'stored' | 'enemies' | 'vertebrates';

export interface HostRelationRecord {
  category: HostCategory;
  hostName: string;
  hostOrder?: string;
  hostOrderZh?: string;
  hostFamily: string;
  hostFamilyZh?: string;
  hostGenus?: string;
  hostGenusZh?: string;
  hostCommonName: string;
  hostZhName?: string;
  orderCode: string;
  insectFamily: string;
  insectFamilyZh?: string;
  insectGenus?: string;
  insectGenusZh?: string;
  insectScientificName: string;
  insectCommonName: string;
  insectZhName?: string;
  pdfPage: number;
}

export interface EcologyJumpRequest {
  tab: HostCategory;
  query: string;
  label?: string;
}

export interface TaxonomyFilterJumpRequest {
  phylum?: string;
  className?: string;
  order?: string;
  suborder?: string;
  family?: string;
  subfamily?: string;
  genus?: string;
}

export type SpeciesTagsMap = Record<string, string[]>;
export type SpeciesPhotoProgressMap = Record<string, string[]>;

export interface InsectReferenceRecord {
  index: number;
  citation: string;
  pdfPage: number;
}

export interface DragonflyGuideProfile {
  id: string;
  zhName: string;
  scientificName: string;
  afcdSpeciesId?: string;
  family?: string;
  familyZh?: string;
  genus?: string;
  genusZh?: string;
  habitat: string;
  bodyLength: string;
  hkDistribution: string;
  flightSeason: string;
  similarSpeciesNames: string[];
  traitsGeneral: string[];
  traitsMale: string[];
  traitsFemale: string[];
  extraNotes: string[];
  sourceUrl: string;
}

export interface DragonflyVsEntry {
  zhName: string;
  scientificName?: string;
  afcdSpeciesId?: string;
  guideSpeciesId?: string;
  traits: string[];
}

export interface DragonflyVsComparison {
  id: string;
  title: string;
  entries: DragonflyVsEntry[];
  sourceUrl: string;
}

export interface DragonflyGuideBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceSiteUrl: string;
  copyright: string;
  speciesCount: number;
  afcdMatchedCount: number;
  comparisonsCount: number;
  species: DragonflyGuideProfile[];
  comparisons: DragonflyVsComparison[];
}

export interface HkbihCompactProfile {
  id: number;
  u: string;
  g: number;
  gz: string;
  sg?: string;
  pt?: string;
  az?: string;
  ae?: string;
  syn?: string;
  nat?: string;
  end?: string;
  inv?: string;
  c170?: 1;
  c586?: 1;
  c96?: 1;
  iucn?: string;
  hkr?: string;
  fel?: string;
  cvr?: string;
  rpp?: string;
  cpr?: string;
  cit?: string;
  fl?: string;
  fr?: string;
  dt?: string;
  de?: string;
  du?: string;
  ht?: string;
  ld?: string;
  gd?: string;
  rm?: string;
  dp?: string;
  do?: string;
}

export interface HkbihProfilesBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceSiteUrl: string;
  copyright: string;
  totalProfiles: number;
  byId: Record<string, HkbihCompactProfile>;
  bySci: Record<string, number>;
}

export interface HkbihSpeciesGroupStat {
  groupId: number;
  groupZh: string;
  groupEn: string;
  kingdom: BioKingdom;
  total: number;
  matchedExisting: number;
  added: number;
}

export interface HkbihSpeciesVaultPayload {
  generatedAt: string;
  sourceTitle: string;
  sourceSiteUrl: string;
  totalHkbihSpecies: number;
  matchedExistingCount: number;
  addedSpeciesCount: number;
  kingdomAddedCounts: Record<BioKingdom, number>;
  groupStats: HkbihSpeciesGroupStat[];
  species: Array<
    [
      string,
      string,
      string,
      string,
      string,
      BioKingdom,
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
      number,
      string,
      string,
      string,
      string,
      0 | 1,
    ]
  >;
}

export type LiteratureExcerptTag =
  | '辨識特徵'
  | '生境生態'
  | '分佈季節'
  | '新紀錄／保育'
  | '文獻提及';

export interface LiteraturePageMention {
  k: string;
  s: string;
  z: string;
  t: string[];
}

export interface LiteratureIssueMention {
  k: string;
  s: string;
  z: string;
  g?: string;
}

export interface LiteratureIssueSummary {
  id: string;
  issueNum: number;
  issueLabel: string;
  dateLabel: string;
  filename: string;
  highlightTitle: string;
  pageCount: number;
  mentionedSpeciesCount: number;
}

export interface SpeciesLiteratureExcerpt {
  issueId: string;
  issueNum: number;
  issueLabel: string;
  dateLabel: string;
  page: number;
  matchedTerm: string;
  categories: LiteratureExcerptTag[];
  snippet: string;
}

export interface SpeciesLiteratureEntry {
  totalMentions: number;
  excerpts: SpeciesLiteratureExcerpt[];
  occurrences: Array<[string, number, number]>;
}

export interface LiteratureIndexBundle {
  generatedAt: string;
  sourceTitle: string;
  totalIssues: number;
  totalPages: number;
  totalChars: number;
  linkedSpeciesCount: number;
  totalExcerpts: number;
  issues: LiteratureIssueSummary[];
  bySpecies: Record<string, SpeciesLiteratureEntry>;
}

export interface LiteraturePageRecord {
  p: number;
  text: string;
  mentions: LiteraturePageMention[];
}

export interface LiteratureIssueFull extends LiteratureIssueSummary {
  mentionedSpecies: LiteratureIssueMention[];
  pages: LiteraturePageRecord[];
}

export interface LiteratureTableData {
  name: string;
  issueId: string;
  rows: string[][];
  mentions: LiteraturePageMention[];
}

export interface LiteratureFigureData {
  id: string;
  issueId: string;
  title: string;
  filename: string;
  dataUri: string;
}

export interface LiteratureFullBundle {
  generatedAt: string;
  sourceTitle: string;
  totalIssues: number;
  totalPages: number;
  linkedSpeciesCount: number;
  issues: LiteratureIssueFull[];
  supplementaryTables: LiteratureTableData[];
  supplementaryFigures: LiteratureFigureData[];
}

export interface LiteratureJumpRequest {
  collectionId?:
    | 'hk-biodiversity'
    | 'dragonflies-1995'
    | 'dragonflies-2004'
    | 'jidf-reels'
    | 'cn-spiders-2017'
    | 'cn-dragonflies-2019'
    | 'hksc-birds'
    | 'cn-birds-2021'
    | 'cn-butterflies-1998'
    | 'collins-birds'
    | 'tw-butterflies'
    | 'winkler-bird-families'
    | 'elphick-bird-families'
    | 'beaman-madge-birds'
    | 'gp-butterfly-notes'
    | 'odo-1984'
    | 'odo-2007'
    | 'cn-gomphidae'
    | 'cn-dielei'
    | 'cn-huidie'
    | 'hku-odonata-larvae'
    | 'hku-reptiles';
  issueId: string;
  page?: number;
  highlightTerm?: string;
  speciesLabel?: string;
  openSupplement?: boolean;
}

export interface AnimalSoundRecording {
  id: string;
  source: 'xeno-canto' | 'inaturalist';
  audioUrl: string;
  sonogramUrl?: string;
  pageUrl: string;
  recordist: string;
  license: string;
  location: string;
  country?: string;
  isHongKong: boolean;
  date: string;
  callType?: string;
  quality?: string;
  length?: string;
  remarks?: string;
}

export interface EBirdTaxonMeta {
  c: string;
  zh?: string;
  en?: string;
  o?: string;
  f?: string;
  to: number;
  hk: 0 | 1;
  mf?: number[];
}

export interface EBirdHotspotRecord {
  locId: string;
  locName: string;
  lat: number;
  lng: number;
  latestObsDt: string;
  numSpeciesAllTime: number;
  numChecklistsAllTime: number;
}

export interface EBirdSightingRecord {
  speciesCode: string;
  sciName: string;
  comNameZh: string;
  comNameEn: string;
  locId: string;
  locName: string;
  obsDt: string;
  howMany: number | null;
  lat: number | null;
  lng: number | null;
  subId: string;
  isNotable: boolean;
  obsValid: boolean;
  obsReviewed: boolean;
  locationPrivate: boolean;
  userDisplayName?: string;
}

export type EBirdAddedBirdTuple = [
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
];

export interface EBirdHKBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceUrl: string;
  apiDocsUrl: string;
  recentWindowDays: number;
  stats: {
    hkSpplistCount: number;
    matchedExistingBirds: number;
    addedBirdsCount: number;
    hotspotsCount: number;
    recentSightingsCount: number;
    notableSightingsCount: number;
    notableSpeciesCount: number;
    hasApiKeyData: boolean;
  };
  ebdMeta: {
    filename: string;
    totalCompleteChecklists: number;
    speciesWithFreqCount: number;
  } | null;
  bySci: Record<string, EBirdTaxonMeta>;
  addedBirds: EBirdAddedBirdTuple[];
  hotspots: EBirdHotspotRecord[];
  recentSightings: EBirdSightingRecord[];
  notableSightings: EBirdSightingRecord[];
}

export type TreeTaxonRank =
  | 'kingdom'
  | 'phylum'
  | 'class'
  | 'order'
  | 'family'
  | 'genus';

export interface TaxonAuthoritativeSummary {
  title: string;
  extract: string;
  url: string;
  thumbnailUrl?: string;
  sourceLabel: string;
  language: 'zh-HK' | 'en';
}

export interface DichotomousKeyBranch {
  label: string;
  description: string;
  nextCouplet?: number;
  resultTaxon?: string;
  notes?: string;
}

export interface DichotomousKeyCouplet {
  number: number;
  leadA: DichotomousKeyBranch;
  leadB: DichotomousKeyBranch;
}

export interface DichotomousKey {
  id: string;
  title: string;
  source?: string;
  couplets: DichotomousKeyCouplet[];
  updatedAt: string;
}

export interface PersonalTaxonNote {
  nodeKey: string;
  rank: TreeTaxonRank;
  scientificName: string;
  zhName: string;
  summary: string;
  diagnosticTraits: string[];
  references: string;
  keys?: DichotomousKey[];
  updatedAt: string;
}

export type PersonalTaxonNotesMap = Record<string, PersonalTaxonNote>;

export interface GenusHKPhotoSpecies {
  inatTaxonId: number;
  scientificName: string;
  commonName: string;
  hkObsCount: number;
  photoUrl: string | null;
  photoAttribution: string;
  photoLicense: string;
  inatUrl: string;
}

export interface GenusHKGalleryResult {
  genusName: string;
  genusInatTaxonId: number | null;
  genusInatUrl: string;
  hkTotalSpeciesCount: number;
  species: GenusHKPhotoSpecies[];
}

export interface TaxonHKGalleryResult {
  taxonName: string;
  rank: 'class' | 'order' | 'family' | 'genus';
  inatTaxonId: number | null;
  inatUrl: string;
  hkTotalSpeciesCount: number;
  species: GenusHKPhotoSpecies[];
  month?: number | 'all';
  placeLabel?: string;
}

export interface SpeciesMapFocusRequest {
  scientificName: string;
  zhName: string;
  enName?: string;
  inatTaxonId?: number | null;
  isBird?: boolean;
  ebirdSpeciesCode?: string;
  ebirdTaxonOrder?: number;
  locationSensitivity?: 'standard' | 'high';
  initialMonth?: number | 'all';
}

export interface SssiSiteRecord {
  code: string;
  zhName: string;
  enName: string;
  region: HKRegion;
  districtZh: string;
  designatedDate: string;
  areaHa: number | null;
  coordinates: [number, number];
  coordSource: string;
  primaryHabitat: HabitatType;
  summaryZh: string;
  summaryEn: string;
  ecologicalFeaturesZh: string[];
  ecologicalFeaturesEn: string[];
  mentionedSpecies: LiteratureIssueMention[];
  linkedEcoSpotIds: string[];
  sourceFilename: string;
  hasBoundaryMap: boolean;
  notes?: string;
}

export interface SssiVaultBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceAuthority: string;
  totalActiveCount: number;
  deletedCodes: Array<{ code: string; zhName: string; note: string }>;
  sites: SssiSiteRecord[];
}

export interface SssiBoundaryMapImage {
  dataUri: string;
  width: number;
  height: number;
  sourceFilename: string;
}

export interface SssiMapsVaultBundle {
  generatedAt: string;
  totalMaps: number;
  byCode: Record<string, SssiBoundaryMapImage>;
}

export interface DragonflyMeasurements {
  maleAbdomenAppMm?: string;
  maleHindwingMm?: string;
  femaleAbdomenAppMm?: string;
  femaleHindwingMm?: string;
  totalLengthMm?: string;
  larvaMm?: string;
  raw1995?: string;
}

export interface DragonflyBook1995Account {
  bookSciName: string;
  page: number;
  chapterId: string;
  intro: string;
  measurements?: string;
  descriptionMale?: string;
  descriptionFemale?: string;
  hkDistribution?: string;
  furtherRange?: string;
}

export interface DragonflyBook2004Account {
  bookSciName: string;
  bookZhName?: string;
  bookEnName?: string;
  page: number;
  chapterId: string;
  summaryZh?: string;
  summaryEn?: string;
  measurements?: DragonflyMeasurements;
  statusDistributionZh?: string;
  statusDistributionEn?: string;
  furtherRangeZh?: string;
  furtherRangeEn?: string;
}

export interface DragonflyBookSpeciesAccount {
  canonicalSciName: string;
  zhName: string;
  enName: string;
  family: string;
  genus: string;
  book1995?: DragonflyBook1995Account;
  book2004?: DragonflyBook2004Account;
}

export interface DragonflyAnatomyDiagram {
  id: string;
  titleZh: string;
  titleEn: string;
  bookId: 'dragonflies-2004' | 'dragonflies-1995';
  page: number;
  captionZh?: string;
  captionEn?: string;
  dataUri: string;
}

export interface BuiltinDichotomousKey extends DichotomousKey {
  nodeKey: string;
  rank: TreeTaxonRank;
  taxonSciName: string;
  taxonZhName?: string;
  bookId:
    | 'dragonflies-2004'
    | 'dragonflies-1995'
    | 'spiders-2007'
    | 'cn-butterflies-1998'
    | 'odo-1984'
    | 'odo-2007'
    | 'cn-gomphidae'
    | 'cn-dielei'
    | 'cn-huidie'
    | 'hku-odonata-larvae'
    | 'hku-reptiles';
  bookPage: number;
}

export interface DragonflyBookMeta {
  id: 'dragonflies-1995' | 'dragonflies-2004';
  titleZh: string;
  titleEn: string;
  authors: string;
  publisher: string;
  year: number;
  speciesCount: number;
  pageCount: number;
}

export interface DragonflyBooksIndexBundle {
  generatedAt: string;
  books: DragonflyBookMeta[];
  matchedSpeciesCount: number;
  bySci: Record<string, DragonflyBookSpeciesAccount>;
  aliasToCanonical: Record<string, string>;
  keysByNodeKey: Record<string, BuiltinDichotomousKey[]>;
  anatomyDiagrams: DragonflyAnatomyDiagram[];
}

export interface DragonflyBookFullCollection {
  id: 'dragonflies-1995' | 'dragonflies-2004';
  titleZh: string;
  titleEn: string;
  authors: string;
  publisher: string;
  year: number;
  totalChapters: number;
  totalPages: number;
  linkedSpeciesCount: number;
  chapters: LiteratureIssueFull[];
}

export interface DragonflyBooksFullBundle {
  generatedAt: string;
  collections: {
    'dragonflies-1995': DragonflyBookFullCollection;
    'dragonflies-2004': DragonflyBookFullCollection;
  };
}

export interface ReelsDragonflySiteSurvey {
  siteNumber: number;
  siteCode: string;
  enName: string;
  zhName: string;
  region: HKRegion;
  districtZh: string;
  primaryHabitat: HabitatType;
  coordinates: [number, number];
  elevationM: number | null;
  surveyDates: string[];
  gpsRaw: string;
  speciesRichness?: number;
  conservationRank?: number;
  conservationScore?: number;
  isNewKeySite?: boolean;
  summaryEn: string;
  recordedSpecies: LiteratureIssueMention[];
  pdfPage: number;
  mergedEcoSpotId?: string;
}

export interface ReelsSpeciesAssessment {
  canonicalSciName: string;
  bookSciName: string;
  zhName: string;
  redList?: string;
  conservationStatus?: string;
  notesEn?: string;
  recordedSiteNumbers: number[];
  table2Page?: number;
}

export interface JidfDragonflyIndexBundle {
  generatedAt: string;
  sourceTitle: string;
  authors: string;
  totalSites: number;
  compositeRankings: Array<{
    code: string;
    zhName: string;
    rank: number;
    score: number;
    memberSiteNumbers: number[];
  }>;
  sites: ReelsDragonflySiteSurvey[];
  matchedSpeciesCount: number;
  bySci: Record<string, ReelsSpeciesAssessment>;
  aliasToCanonical: Record<string, string>;
}

export interface JidfDragonflyFullBundle {
  generatedAt: string;
  id: 'jidf-reels';
  titleZh: string;
  titleEn: string;
  authors: string;
  publisher: string;
  totalChapters: number;
  totalPages: number;
  linkedSpeciesCount: number;
  chapters: LiteratureIssueFull[];
}

export interface JidfTablePlate {
  id: string;
  bookId: 'jidf2019' | 'jidf2020';
  page: number;
  title: string;
  dataUri: string;
}

export interface JidfTablesVaultBundle {
  generatedAt: string;
  totalPlates: number;
  plates: JidfTablePlate[];
}

export interface SpiderFamilyProfile {
  family: string;
  zhName: string;
  enName: string;
  authorYear: string;
  typeGenus: string;
  generaSummary: string;
  speciesCountNote?: string;
  clade: string;
  diagnosticCharacters: string;
  descriptiveSections: Array<{ part: string; detail: string }>;
  taxonomicStatus?: string;
  distribution: string;
  lifestyle: string;
  literature?: string;
  bookPage: number;
  pdfPage: number;
  hasPlate: boolean;
}

export interface SpiderMorphologyDiagram {
  id: string;
  titleZh: string;
  titleEn: string;
  bookId: 'spiders-2007';
  page: number;
  dataUri: string;
}

export interface SpiderGlossaryEntry {
  term: string;
  definition: string;
}

export interface SpiderPhylogenyClade {
  number: number;
  name: string;
  characters: string;
}

export interface SpiderBooksIndexBundle {
  generatedAt: string;
  sourceTitle: string;
  authors: string;
  publisher: string;
  totalFamilies: number;
  familiesList: Array<{
    family: string;
    zhName: string;
    enName: string;
    clade: string;
  }>;
  byFamily: Record<string, SpiderFamilyProfile>;
  keys: BuiltinDichotomousKey[];
  morphologyDiagrams: SpiderMorphologyDiagram[];
  glossary: SpiderGlossaryEntry[];
  phylogenyClades: SpiderPhylogenyClade[];
}

export interface SpiderPlatesVaultBundle {
  generatedAt: string;
  totalPlates: number;
  byFamily: Record<string, { family: string; zhName: string; dataUri: string }>;
}

export interface CnSpiderFamilyProfile {
  family: string;
  zhName: string;
  bookPage: number;
  pdfPage: number;
  descriptionZh: string;
  speciesCount: number;
  hasPlate: boolean;
  platePdfPage?: number;
}

export interface CnSpiderSpeciesAccount {
  id: string;
  scientificName: string;
  zhName: string;
  zhNameSimplified?: string;
  family: string;
  familyZh: string;
  genus: string;
  genusZh?: string;
  diagnosisZh: string;
  habitsZh: string;
  distributionZh: string;
  bookPage: number;
  pdfPage: number;
  chapterId: string;
  inHK?: boolean;
}

export interface CnSpidersIndexBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceTitleEn: string;
  authors: string;
  publisher: string;
  totalFamilies: number;
  totalSpecies: number;
  hkMatchedCount: number;
  familiesByName: Record<string, CnSpiderFamilyProfile>;
  generaList: Array<{
    genus: string;
    genusZh: string;
    family: string;
    familyZh: string;
    speciesCount: number;
  }>;
  species: CnSpiderSpeciesAccount[];
  bySci: Record<string, number>;
  chapters: LiteratureIssueFull[];
}

export interface CnAtlasPlateItem {
  id: string;
  key: string;
  titleZh: string;
  subtitleZh?: string;
  bookPage?: number;
  pdfPage: number;
  dataUri: string;
}

export interface CnSpidersPlatesBundle {
  generatedAt: string;
  totalPlates: number;
  byFamily: Record<string, CnAtlasPlateItem>;
  plates: CnAtlasPlateItem[];
}

export interface CnDragonflyTaxonProfile {
  rank: 'family' | 'genus';
  name: string;
  zhName: string;
  authorYear?: string;
  suborder?: string;
  suborderZh?: string;
  family?: string;
  familyZh?: string;
  descriptionZh: string;
  descriptionEn?: string;
  volume: 1 | 2;
  bookPage: number;
  pdfPage: number;
}

export interface CnDragonflySpeciesAccount {
  id: string;
  scientificName: string;
  authority?: string;
  zhName: string;
  zhNameSimplified?: string;
  suborder: string;
  suborderZh: string;
  family: string;
  familyZh: string;
  genus: string;
  genusZh: string;
  morphologyZh: string;
  measurementsZh: string;
  habitatZh: string;
  distributionZh: string;
  flightSeasonZh: string;
  identificationEn?: string;
  volume: 1 | 2;
  bookPage: number;
  pdfPage: number;
  chapterId: string;
  inHK?: boolean;
  inVN?: boolean;
}

export interface CnDragonfliesIndexBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceTitleEn: string;
  authors: string;
  publisher: string;
  totalFamilies: number;
  totalGenera: number;
  totalSpecies: number;
  hkMatchedCount: number;
  vnMatchedCount: number;
  familiesByName: Record<string, CnDragonflyTaxonProfile>;
  generaByName: Record<string, CnDragonflyTaxonProfile>;
  generaList: Array<{
    genus: string;
    genusZh: string;
    family: string;
    familyZh: string;
    suborder: string;
    suborderZh: string;
    speciesCount: number;
  }>;
  species: CnDragonflySpeciesAccount[];
  bySci: Record<string, number>;
  aliasToSci: Record<string, string>;
  chapters: LiteratureIssueFull[];
}

export interface CnDragonfliesPlatesBundle {
  generatedAt: string;
  totalPlates: number;
  plates: CnAtlasPlateItem[];
}

export interface HkscBirdAccount {
  id: string;
  scientificName: string;
  zhName: string;
  zhNameSimplified?: string;
  enName: string;
  observationNotesZh: string;
  statusZh: string;
  distributionZh: string;
  bookPage: number;
  pdfPage: number;
  chapterId: string;
}

export interface CnBirdAccount {
  id: string;
  scientificName: string;
  zhName: string;
  zhNameSimplified?: string;
  enName: string;
  order: string;
  orderZh: string;
  family: string;
  familyZh: string;
  genus: string;
  lengthCm?: string;
  wingspanCm?: string;
  habitatZh: string;
  habitsZh: string;
  distributionZh: string;
  voiceZh: string;
  bookPage: number;
  pdfPage: number;
  chapterId: string;
  inHK?: boolean;
}

export interface HkscBirdFamilyProfile {
  family: string;
  bookFamilyRaw: string;
  zhName: string;
  enName?: string;
  descriptionZh: string;
  mappingNoteZh?: string;
  bookPage: number;
  pdfPage: number;
  chapterId: string;
}

export interface CnBirdTaxonOverviewProfile {
  rank: 'order' | 'family';
  name: string;
  zhName: string;
  descriptionZh: string;
  statsNoteZh?: string;
  bookPage: number;
  pdfPage: number;
  chapterId: string;
}

export interface CnBirdsIndexBundle {
  generatedAt: string;
  hkscMeta: {
    sourceTitle: string;
    authors: string;
    publisher: string;
    totalSpecies: number;
    totalFamilies?: number;
  };
  cnMeta: {
    sourceTitle: string;
    authors: string;
    publisher: string;
    totalFamilies: number;
    totalGenera: number;
    totalSpecies: number;
    hkMatchedCount: number;
    totalOrderOverviews?: number;
    totalFamilyOverviews?: number;
  };
  hkscSpecies: HkscBirdAccount[];
  hkscBySci: Record<string, number>;
  hkscFamiliesByName?: Record<string, HkscBirdFamilyProfile[]>;
  cnSpecies: CnBirdAccount[];
  cnBySci: Record<string, number>;
  cnOrdersByName?: Record<string, CnBirdTaxonOverviewProfile>;
  cnFamiliesByName?: Record<string, CnBirdTaxonOverviewProfile>;
  cnGeneraList: Array<{
    genus: string;
    family: string;
    familyZh: string;
    order: string;
    orderZh: string;
    speciesCount: number;
  }>;
  hkscChapters: LiteratureIssueFull[];
  cnChapters: LiteratureIssueFull[];
}

export interface CnBirdsPlatesBundle {
  generatedAt: string;
  totalPlates: number;
  hkscPlates: CnAtlasPlateItem[];
  cnPlates: CnAtlasPlateItem[];
  plates: CnAtlasPlateItem[];
}

export interface CnButterflyFamilyProfile {
  family: string;
  modernFamily: string;
  zhName: string;
  descriptionZh: string;
  bookPage: number;
  pdfPage: number;
  genusCount: number;
  hasVenationPlate: boolean;
}

export interface CnButterflyGenusProfile {
  genus: string;
  zhName: string;
  authorYear?: string;
  typeSpecies?: string;
  traditionalFamily: string;
  traditionalFamilyZh: string;
  modernFamily: string;
  modernFamilyZh: string;
  subfamilyZh?: string;
  tribeZh?: string;
  diagnosisZh: string;
  genitaliaZh?: string;
  hostPlantsZh?: string;
  speciesCountNote?: string;
  bookPage: number;
  pdfPage: number;
  chapterId: string;
}

export interface CnButterfliesIndexBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceTitleEn: string;
  authors: string;
  publisher: string;
  totalFamilies: number;
  totalGenera: number;
  totalKeys: number;
  familiesByName: Record<string, CnButterflyFamilyProfile>;
  generaByName: Record<string, CnButterflyGenusProfile>;
  generaList: Array<{
    genus: string;
    genusZh: string;
    family: string;
    familyZh: string;
  }>;
  keysByNodeKey: Record<string, BuiltinDichotomousKey[]>;
  chapters: LiteratureIssueFull[];
}

export interface CnButterfliesPlatesBundle {
  generatedAt: string;
  totalPlates: number;
  byFamily: Record<string, CnAtlasPlateItem>;
  plates: CnAtlasPlateItem[];
}

export interface CollinsBirdFamilyProfile {
  family: string;
  enName: string;
  zhName: string;
  order: string;
  orderZh: string;
  speciesCount: number;
  firstPlate?: number;
  firstPdfPage?: number;
  chapterId?: string;
  summaryEn?: string;
}

export interface CollinsBirdSpeciesAccount {
  id: string;
  scientificName: string;
  enName: string;
  family: string;
  familyZh: string;
  order: string;
  orderZh: string;
  genus: string;
  sizeCm?: string;
  notesEn: string;
  voiceEn?: string;
  habitatEn?: string;
  distributionEn?: string;
  plateNumber?: number;
  pdfPage: number;
  chapterId: string;
  inHK?: boolean;
}

export interface CollinsBirdsBundle {
  generatedAt: string;
  sourceTitle: string;
  publisher: string;
  totalFamilies: number;
  totalSpecies: number;
  hkMatchedCount: number;
  familiesList: CollinsBirdFamilyProfile[];
  familiesByName: Record<string, CollinsBirdFamilyProfile>;
  species: CollinsBirdSpeciesAccount[];
  bySci: Record<string, number>;
  chapters: LiteratureIssueFull[];
}

export interface TwButterflyTaxonProfile {
  rank: 'family' | 'genus';
  name: string;
  zhName: string;
  volume: 1 | 2 | 3 | 4 | 5;
  family: string;
  familyZh: string;
  typeSpecies?: string;
  descriptionZh?: string;
  descriptionEn?: string;
  bookPage: number;
  chapterId: string;
}

export interface TwButterflySpeciesAccount {
  id: string;
  scientificName: string;
  authority?: string;
  zhNameTw: string;
  altNamesTw?: string[];
  volume: 1 | 2 | 3 | 4 | 5;
  family: string;
  familyZh: string;
  genus: string;
  genusZh?: string;
  globalDistZh?: string;
  taiwanDistZh?: string;
  hostPlantsZh?: string;
  hostPlantsEn?: string;
  biologyZh?: string;
  variationZh?: string;
  remarksZh?: string;
  specimenRecordsZh?: string;
  bookPage: number;
  chapterId: string;
  inHK?: boolean;
}

export interface TwButterfliesBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceTitleEn: string;
  authors: string;
  publisher: string;
  totalVolumes: number;
  totalFamilies: number;
  totalGenera: number;
  totalSpecies: number;
  hkMatchedCount: number;
  familiesByName: Record<string, TwButterflyTaxonProfile>;
  generaByName: Record<string, TwButterflyTaxonProfile>;
  generaList: Array<{
    genus: string;
    genusZh: string;
    family: string;
    familyZh: string;
    speciesCount: number;
  }>;
  species: TwButterflySpeciesAccount[];
  bySci: Record<string, number>;
  chapters: LiteratureIssueFull[];
}

// ── Field Trip Checklists (v2.22.0) ───────────────────────────────────────────
export type FieldTripDetectionMethod =
  | 'seen'
  | 'heard'
  | 'photographed'
  | 'uncertain';

export interface FieldTripSpeciesEntry {
  id: string;
  scientificName: string;
  zhName: string;
  enName?: string;
  twName?: string;
  curatedSpeciesId?: string;
  officialSnapshot?: OfficialChecklistSpecies;
  taxonGroupLabel?: string;
  orderZh?: string;
  family?: string;
  familyZh?: string;
  count: number;
  method: FieldTripDetectionMethod;
  notes: string;
  addedAt: string;
}

export interface FieldTrip {
  id: string;
  title: string;
  date: string;
  timeOfDay: 'diurnal' | 'nocturnal' | 'crepuscular';
  locationName: string;
  spotId?: string | null;
  regionCode: string;
  routeOrWeather?: string;
  notes: string;
  entries: FieldTripSpeciesEntry[];
  createdAt: string;
  updatedAt: string;
}

// ── Recently Viewed & Quick Review (v2.22.0) ──────────────────────────────────
export type RecentSpeciesCategory =
  | 'birds'
  | 'lepidoptera'
  | 'odonata'
  | 'spiders'
  | 'herps'
  | 'plants'
  | 'other';

export interface RecentSpeciesRecord {
  key: string;
  scientificName: string;
  zhName: string;
  enName?: string;
  twName?: string;
  curatedSpeciesId?: string;
  officialSnapshot?: OfficialChecklistSpecies;
  taxonCategory: RecentSpeciesCategory;
  order?: string;
  orderZh?: string;
  family?: string;
  familyZh?: string;
  regionCode?: string;
  thumbnailUrl?: string;
  pinned: boolean;
  viewCount: number;
  lastViewedAt: string;
}

// ── v2.23.0 + v2.25.0: Classic Monographs, World Bird Monographs & HK Butterfly Notes ──
export interface WorldBirdMonographChapter {
  id: string;
  bookId: 'winkler' | 'elphick' | 'beaman-madge';
  title: string;
  startPage: number;
  pages: Array<{
    page: number;
    title?: string;
    text: string;
  }>;
}

export interface WinklerBirdOrderProfile {
  order: string;
  families: string[];
  summary: string;
  page: number;
}

export interface WinklerBirdFamilyProfile {
  family: string;
  enName: string;
  bookPage: number;
  pdfPage: number;
  chapterId: string;
  relatedFamilies: string;
  similarBirds: string;
  description: string;
  habitat: string;
  food: string;
  breeding: string;
  conservation: string;
  relationships: string;
}

export interface ElphickBirdOrderProfile {
  order: string;
  bookPage: number;
  endPage: number;
  chapterId: string;
  summary: string;
}

export interface ElphickBirdFamilyProfile {
  family: string;
  bookPage: number;
  endPage: number;
  chapterId: string;
  summary: string;
}

export interface BeamanMadgeFamilyProfile {
  family: string;
  enName: string;
  speciesCountNote: string;
  chapterId: string;
  overview: string;
  keyFeatures: string;
}

export interface BeamanMadgeSpeciesAccount {
  scientificName: string;
  enName: string;
  family: string;
  chapterId: string;
  measurements: string;
  identification: string;
  sexAge: string;
  voice: string;
  statusHabitat: string;
  variation: string;
  notes: string;
}

export interface WorldBirdMonographsBundle {
  generatedAt: string;
  books: {
    winkler: {
      title: string;
      authors: string;
      publisher: string;
      totalOrders: number;
      totalFamilies: number;
    };
    elphick: {
      title: string;
      authors: string;
      publisher: string;
      totalOrders: number;
      totalFamilies: number;
    };
    beamanMadge: {
      title: string;
      authors: string;
      publisher: string;
      totalFamilies: number;
      totalSpecies: number;
      hkMatchedSpecies: number;
    };
  };
  familyAliases: Record<string, string[]>;
  winklerOrdersByName: Record<string, WinklerBirdOrderProfile>;
  winklerFamiliesByName: Record<string, WinklerBirdFamilyProfile>;
  elphickOrdersByName: Record<string, ElphickBirdOrderProfile>;
  elphickFamiliesByName: Record<string, ElphickBirdFamilyProfile>;
  bmFamiliesByName: Record<string, BeamanMadgeFamilyProfile>;
  bmSpeciesBySci: Record<string, BeamanMadgeSpeciesAccount>;
  chapters: WorldBirdMonographChapter[];
}

export interface HkButterflyNoteFamilyProfile {
  traditionalFamilyZh: string;
  modernFamily: string;
  lecturePart: 1 | 2;
  chapterId: string;
  page: number;
  traits: string[];
}

export interface HkButterflyNoteSimilarSpecies {
  zhName: string;
  scientificName: string;
  differenceZh: string;
}

export interface HkButterflyNoteSpeciesAccount {
  id: string;
  zhName: string;
  formNote: string;
  scientificName: string;
  traditionalFamilyZh: string;
  family: string;
  lecturePart: 1 | 2;
  chapterId: string;
  page: number;
  diagnosticBullets: string[];
  similarSpecies: HkButterflyNoteSimilarSpecies[];
}

export interface HkButterflyNotesBundle {
  generatedAt: string;
  sourceTitle: string;
  publisher: string;
  totalAccounts: number;
  uniqueSpeciesCount: number;
  matchedAccountsCount: number;
  totalSimilarComparisons: number;
  matchedSimilarComparisons: number;
  familiesByModern: Record<string, HkButterflyNoteFamilyProfile[]>;
  speciesBySci: Record<string, HkButterflyNoteSpeciesAccount[]>;
  speciesByZh: Record<string, HkButterflyNoteSpeciesAccount[]>;
  chapters: Array<{
    id: string;
    bookId: 'gp-butterfly-notes';
    title: string;
    startPage: number;
    pages: Array<{
      page: number;
      title?: string;
      text: string;
    }>;
  }>;
}

export interface ClassicMonographSpeciesAccount {
  id: string;
  bookId: 'odo1984' | 'odo2007' | 'gomphidae' | 'dielei' | 'huidie';
  bookTitleZh: string;
  scientificName: string;
  zhName: string;
  synonyms?: string[];
  family?: string;
  familyZh?: string;
  genus?: string;
  descriptionZh: string;
  hostPlantsZh?: string;
  distributionZh?: string;
  bookPage: number;
  chapterId: string;
  inHK?: boolean;
  inVN?: boolean;
}

export interface ClassicDichotomousKey {
  id: string;
  bookId: 'odo1984' | 'odo2007' | 'gomphidae' | 'dielei' | 'huidie';
  bookTitleZh: string;
  targetRank: 'order' | 'family' | 'subfamily' | 'genus';
  targetName: string;
  titleZh: string;
  couplets: Array<{
    number: string;
    leadA: string;
    resultA: string;
    leadB: string;
    resultB: string;
  }>;
  bookPage: number;
  chapterId: string;
}

export interface CnOdonataClassicsBundle {
  generatedAt: string;
  books: Array<{
    id: 'odo1984' | 'odo2007' | 'gomphidae';
    titleZh: string;
    authors: string;
    year: string;
    pageCount: number;
    speciesCount: number;
    keyCount: number;
  }>;
  totalSpeciesEntries: number;
  uniqueSpeciesCount: number;
  hkMatchedCount: number;
  vnMatchedCount: number;
  totalKeys: number;
  accounts: ClassicMonographSpeciesAccount[];
  bySci: Record<string, number[]>;
  keys: ClassicDichotomousKey[];
  keysByTarget: Record<string, number[]>;
  chapters: LiteratureIssueFull[];
}

export interface CnButterflyMonographsBundle {
  generatedAt: string;
  books: Array<{
    id: 'dielei' | 'huidie';
    titleZh: string;
    authors: string;
    year: string;
    pageCount: number;
    speciesCount: number;
    keyCount: number;
  }>;
  totalSpeciesEntries: number;
  uniqueSpeciesCount: number;
  hkMatchedCount: number;
  totalKeys: number;
  accounts: ClassicMonographSpeciesAccount[];
  bySci: Record<string, number[]>;
  keys: ClassicDichotomousKey[];
  keysByTarget: Record<string, number[]>;
  chapters: LiteratureIssueFull[];
}

export interface HkuOdonataLarvaPhotoMeta {
  id: string;
  labelZh: string;
  labelEn: string;
  sourceUrl: string;
}

export interface HkuOdonataLarvaAccount {
  id: string;
  hkuSciName: string;
  scientificName: string;
  zhName: string;
  enName: string;
  suborder: 'Anisoptera' | 'Zygoptera';
  family: string;
  sourceUrl: string;
  habitatEn: string;
  appearanceEn: string;
  remarksEn: string;
  photos: HkuOdonataLarvaPhotoMeta[];
}

export interface HkuOdonataLarvaOverviewPlate {
  id: string;
  filename: string;
  labelZh: string;
  labelEn: string;
  sourceUrl: string;
}

export interface HkuOdonataLarvaeIndexBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceOrg: string;
  sourceUrl: string;
  copyrightNotice: string;
  overviewIntroEn: string;
  gillsOverviewEn: string;
  idFeaturesGuide: string[];
  referencesText: string;
  totalSpecies: number;
  matchedHkCount: number;
  totalOverviewPlates: number;
  totalSpeciesPhotos: number;
  overviewPlates: HkuOdonataLarvaOverviewPlate[];
  accounts: HkuOdonataLarvaAccount[];
  bySci: Record<string, string>;
  byFamily: Record<string, string[]>;
  chapters: LiteratureIssueFull[];
}

export interface HkuOdonataLarvaePlatesBundle {
  generatedAt: string;
  totalPlates: number;
  platesById: Record<string, string>;
}

export interface HkuOdonataLarvaePhotosBundle {
  generatedAt: string;
  suborder: 'Anisoptera' | 'Zygoptera';
  totalPhotos: number;
  photosById: Record<string, string>;
}

export interface HkuReptilePhotoMeta {
  id: string;
  labelZh: string;
  labelEn: string;
  sourceUrl: string;
}

export interface HkuReptileChecklistRow {
  order: string;
  family: string;
  scientificName: string;
  commonName: string;
  chineseName: string;
  status: string;
  adesKendrick2004: string;
  karsen1998: string;
  uetz: string;
}

export interface HkuReptileAddedSpeciesRecord {
  id: string;
  scientificName: string;
  authority?: string;
  enName: string;
  zhName: string;
  order: string;
  orderZh: string;
  suborder?: string;
  suborderZh?: string;
  family: string;
  familyZh: string;
  genus: string;
  genusZh: string;
  originStatus: string;
  synonyms: string[];
}

export interface HkuReptileAccount {
  id: string;
  group: 'snakes' | 'lizards' | 'turtles';
  hkuSciName: string;
  scientificName: string;
  authority: string;
  enName: string;
  zhName: string;
  otherEnNames: string;
  otherZhNames: string;
  venomousStatus: string;
  order: string;
  orderZh: string;
  suborder: string;
  suborderZh: string;
  family: string;
  familyZh: string;
  genus: string;
  genusZh: string;
  sizeText: string;
  originStatus: string;
  descriptionEn: string;
  habitatEn: string;
  behaviourEn: string;
  dietEn: string;
  reproductionEn: string;
  distributionEn: string;
  conservationStatusEn: string;
  adesKendrick2004: string;
  karsen1998: string;
  uetz: string;
  matchedExistingCatalog: boolean;
  sourceUrl: string;
  photos: HkuReptilePhotoMeta[];
}

export interface HkuReptilesIndexBundle {
  generatedAt: string;
  sourceTitle: string;
  sourceOrg: string;
  sourceUrl: string;
  checklistPdfUrl: string;
  copyrightNotice: string;
  introEn: string;
  referencesText: string;
  totalSpecies: number;
  matchedExistingCount: number;
  addedUniqueCount: number;
  venomousCount: number;
  totalPhotos: number;
  checklistRows: HkuReptileChecklistRow[];
  addedSpecies: HkuReptileAddedSpeciesRecord[];
  accounts: HkuReptileAccount[];
  bySci: Record<string, string>;
  byFamily: Record<string, string[]>;
  chapters: LiteratureIssueFull[];
}

export interface HkuReptilesPhotosBundle {
  generatedAt: string;
  group: 'snakes' | 'lizards' | 'turtles';
  totalPhotos: number;
  photosById: Record<string, string>;
}
