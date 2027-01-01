export type MorphologyClade =
  | 'birds'
  | 'odonata'
  | 'butterflies'
  | 'spiders'
  | 'reptiles';

export interface MorphologyDescriptorSpec {
  id: string;
  labelZh: string;
  labelEn: string;
  pattern: RegExp;
}

export interface MorphologyPartSpec {
  id: string;
  partZh: string;
  partEn: string;
  emoji: string;
  descriptors: MorphologyDescriptorSpec[];
}

export interface MorphologyTextItem {
  taxonName: string;
  taxonNameZh?: string;
  rank: 'order' | 'family' | 'genus' | 'species';
  sourceLabel: string;
  text: string;
}

export interface MorphologyHitExample {
  taxonName: string;
  taxonNameZh?: string;
  rank: 'order' | 'family' | 'genus' | 'species';
  sourceLabel: string;
  snippet: string;
}

export interface MorphologyDescriptorSummary {
  id: string;
  labelZh: string;
  labelEn: string;
  count: number;
  examples: MorphologyHitExample[];
}

export interface MorphologyPartSummary {
  id: string;
  partZh: string;
  partEn: string;
  emoji: string;
  descriptors: MorphologyDescriptorSummary[];
  totalMatchedTaxa: number;
}

export const MORPHOLOGY_CLADE_LABELS: Record<
  MorphologyClade,
  { labelZh: string; emoji: string; sourceHint: string }
> = {
  birds: {
    labelZh: '鳥綱（Aves）',
    emoji: '🐦',
    sourceHint: 'Winkler (2015) / Elphick (2014) / HKSC (2006) / Beaman & Madge',
  },
  odonata: {
    labelZh: '蜻蛉目（Odonata 成蟲與稚蟲）',
    emoji: '🐉',
    sourceHint: 'HKU 稚蟲圖鑑 / AFCD 2004 / 《中國習見蜻蜓》/ 《中國蜻蜓大圖鑑》',
  },
  butterflies: {
    labelZh: '蝴蝶（Papilionoidea）',
    emoji: '🦋',
    sourceHint: '綠色力量筆記 / 《中國蝶類志》/ 《中國灰蝶志》/ 《中國蝴蝶圖鑑》',
  },
  spiders: {
    labelZh: '蛛形綱・蜘蛛目（Araneae）',
    emoji: '🕷️',
    sourceHint: 'Spider Families of the World (2006) / 《中國蜘蛛生態大圖鑑》',
  },
  reptiles: {
    labelZh: '爬行綱（Reptilia 龜鱉・蜥蜴・蛇類）',
    emoji: '🦎',
    sourceHint: 'HKU 香港爬行動物圖鑑 (94 種) / Karsen et al. (1998)',
  },
};

const CLADE_PART_CATALOG: Record<MorphologyClade, MorphologyPartSpec[]> = {
  birds: [
    {
      id: 'bird-bill',
      partZh: '嘴喙形狀',
      partEn: 'Bill / Beak',
      emoji: '🦜',
      descriptors: [
        { id: 'b-hooked', labelZh: '強鉤狀（猛禽／伯勞）', labelEn: 'hooked / raptorial', pattern: /hooked|raptorial|鉤狀|嘴鉤|鷹嘴|強鉤/i },
        { id: 'b-decurved', labelZh: '下彎／鐮刀狀', labelEn: 'decurved / downcurved', pattern: /decurved|downcurved|sickle|下彎|下曲|弧形下彎/i },
        { id: 'b-upcurved', labelZh: '上翹／反嘴', labelEn: 'upcurved / upturned', pattern: /upcurved|upturned|recurved|上翹|上彎|反嘴/i },
        { id: 'b-conical', labelZh: '圓錐形厚喙（食籽）', labelEn: 'conical / stout / heavy', pattern: /\bconical\b|stout bill|thick bill|heavy bill|圓錐形|嘴粗厚|厚嘴/i },
        { id: 'b-slender', labelZh: '細長尖直（食蟲／探泥）', labelEn: 'slender / thin / needle-like', pattern: /slender bill|thin bill|fine bill|needle-like|dagger-like|嘴細長|細直|細尖/i },
        { id: 'b-broad-flat', labelZh: '寬扁／鴨嘴或杓狀', labelEn: 'broad / flattened / spatulate', pattern: /spatulate|flattened bill|broad bill|flat bill|lamellae|寬扁|扁平|匙狀|杓狀/i },
        { id: 'b-compressed', labelZh: '側扁如刀', labelEn: 'laterally compressed', pattern: /laterally compressed|knife-like|側扁/i },
        { id: 'b-serrated', labelZh: '具鋸齒／嘴緣缺刻', labelEn: 'serrated / toothed / notched', pattern: /serrated|tomial tooth|notched bill|鋸齒|隼齒|缺刻/i },
      ],
    },
    {
      id: 'bird-wings',
      partZh: '翼形與飛羽',
      partEn: 'Wings',
      emoji: '🪽',
      descriptors: [
        { id: 'w-long-pointed', labelZh: '狹長尖翼（遠飛／滑翔）', labelEn: 'long & pointed / narrow', pattern: /long,?\s+pointed|narrow wings|long wings|pointed wings|狹長|尖長|翼長而尖/i },
        { id: 'w-broad-rounded', labelZh: '寬圓翼（林棲／盤旋）', labelEn: 'broad & rounded / short', pattern: /broad,?\s+rounded|rounded wings|short,?\s+rounded|寬圓|短圓|翼短而圓/i },
        { id: 'w-slotted', labelZh: '翼尖指狀開叉（盤旋猛禽）', labelEn: 'slotted / fingered primaries', pattern: /slotted|fingered|emarginated|指狀|翼指|開叉/i },
        { id: 'w-wingbar', labelZh: '具翼斑／翼帶／翼鏡', labelEn: 'wing-bar / speculum', pattern: /wing-?bars?|speculum|翼斑|翼帶|翼鏡/i },
      ],
    },
    {
      id: 'bird-tail',
      partZh: '尾形變化',
      partEn: 'Tail',
      emoji: '🦚',
      descriptors: [
        { id: 't-forked', labelZh: '深叉尾／燕尾', labelEn: 'forked / deeply forked', pattern: /\bforked\b|swallow-?tail|叉尾|深叉|剪刀尾/i },
        { id: 't-graduated', labelZh: '楔尾／長凸尾（階梯狀）', labelEn: 'graduated / wedge-shaped', pattern: /graduated|wedge-?shaped|長尾|楔尾|凸尾/i },
        { id: 't-square', labelZh: '方尾／微凹尾', labelEn: 'square / notched', pattern: /square-?ended|square tail|notched tail|方尾|平尾|凹尾/i },
        { id: 't-rounded', labelZh: '圓尾／短尾', labelEn: 'rounded / short / stubby', pattern: /rounded tail|short tail|stubby tail|圓尾|短尾|尾極短/i },
        { id: 't-stiff', labelZh: '硬尾羽（支撐攀爬）', labelEn: 'stiff / spiny rectrices', pattern: /stiff(?:ened)?\s+(?:tail|rectrices)|spiny tail|硬尾|尾羽堅硬/i },
      ],
    },
    {
      id: 'bird-legs',
      partZh: '腿與腳趾',
      partEn: 'Legs & Feet',
      emoji: '🦩',
      descriptors: [
        { id: 'l-webbed', labelZh: '蹼足／全蹼／瓣蹼', labelEn: 'webbed / palmate / lobate', pattern: /webbed|palmate|totipalmate|lobate|蹼足|全蹼|瓣蹼/i },
        { id: 'l-zygodactyl', labelZh: '對趾足（攀緣）', labelEn: 'zygodactyl', pattern: /zygodactyl|對趾/i },
        { id: 'l-syndactyl', labelZh: '併趾足', labelEn: 'syndactyl', pattern: /syndactyl|併趾/i },
        { id: 'l-long-wading', labelZh: '修長涉水腿（長脛）', labelEn: 'long legs / long tarsus', pattern: /long legs|very long legs|long tarsi|stilt-like|腿細長|腳長|跗蹠甚長/i },
        { id: 'l-talons', labelZh: '強壯銳爪（猛禽）', labelEn: 'talons / powerful claws', pattern: /talons|sharp claws|strong feet|利爪|銳爪|爪強健/i },
      ],
    },
    {
      id: 'bird-head-plumage',
      partZh: '頭飾與羽衣',
      partEn: 'Head & Plumage',
      emoji: '🪶',
      descriptors: [
        { id: 'h-crest', labelZh: '具冠羽／羽冠', labelEn: 'crested / crest', pattern: /\bcrest(?:ed)?\b|tuft|冠羽|羽冠|頭冠/i },
        { id: 'h-bare-skin', labelZh: '面部裸皮／肉垂', labelEn: 'bare facial skin / wattle / casque', pattern: /bare (?:face|facial|skin)|wattle|casque|裸皮|肉垂|裸露/i },
        { id: 'h-dimorphic', labelZh: '雌雄異色／季節換羽', labelEn: 'sexually dimorphic / seasonal', pattern: /sexually dimorphic|dimorphism|breeding plumage|雌雄異色|繁殖羽/i },
        { id: 'h-iridescent', labelZh: '金屬光澤／鮮豔彩羽', labelEn: 'iridescent / glossy / metallic', pattern: /iridescent|metallic|glossy|金屬光澤|輝亮/i },
        { id: 'h-cryptic', labelZh: '保護色／縱紋斑駁', labelEn: 'cryptic / streaked / barred', pattern: /\bcryptic\b|streaked|barred|mottled|保護色|縱紋|橫斑/i },
      ],
    },
  ],

  odonata: [
    {
      id: 'odo-head-eyes',
      partZh: '頭部、複眼與觸角',
      partEn: 'Head, Eyes & Antennae',
      emoji: '👀',
      descriptors: [
        { id: 'oh-contiguous', labelZh: '兩複眼相連（合眼）', labelEn: 'eyes contiguous / meeting', pattern: /contiguous|eyes? meet|複眼相連|兩眼相接|複眼於頭頂相接/i },
        { id: 'oh-separated', labelZh: '兩複眼分離（春蜓／蟌）', labelEn: 'eyes separated / wide apart', pattern: /eyes? (?:widely )?separated|eyes? apart|複眼分離|兩眼分開|遠離/i },
        { id: 'oh-ant4', labelZh: '稚蟲 4 節粗大觸角（春蜓）', labelEn: '4-segmented antennae', pattern: /4[- ]segmented|four[- ]segmented|4\s*segments|四節|4節/i },
        { id: 'oh-ant7', labelZh: '稚蟲 7 節細長觸角／第 1 節特極長', labelEn: '7-segmented / elongate 1st segment', pattern: /7[- ]segmented|seven[- ]segmented|first segment.*long|長觸角|絲狀/i },
        { id: 'oh-postocular', labelZh: '具眼後斑／額部 T 形斑', labelEn: 'postocular spots / T-mark', pattern: /postocular|T-?shaped|眼後斑|單眼後色斑|T[」”]?形斑/i },
      ],
    },
    {
      id: 'odo-larval-labium',
      partZh: '稚蟲下唇面罩（Labium）',
      partEn: 'Larval Labium / Mask',
      emoji: '🎭',
      descriptors: [
        { id: 'ol-flat', labelZh: '扁平型前頦（蜓／春蜓／蟌）', labelEn: 'flat prementum', pattern: /\bflat\b.*(?:labium|prementum|mask)|(?:labium|prementum|mask).*\bflat\b|扁平/i },
        { id: 'ol-spoon', labelZh: '匙狀／杯狀面罩（蜻／偽蜻／大蜓）', labelEn: 'spoon-shaped / cupped mask', pattern: /spoon[- ]?shaped|cup[- ]?shaped|ladle|匙狀|杯狀/i },
        { id: 'ol-cleft', labelZh: '前頦具中央深裂（色蟌／絲蟌）', labelEn: 'median cleft / diamond opening', pattern: /median cleft|diamond[- ]?shaped|deep cleft|中裂|裂口/i },
        { id: 'ol-setae', labelZh: '具前頦剛毛與側葉剛毛', labelEn: 'premental / palpal setae', pattern: /premental setae|palpal setae|mental setae|剛毛/i },
        { id: 'ol-crenations', labelZh: '側葉內緣具深鋸齒／齒突', labelEn: 'crenations / toothed palp', pattern: /crenations?|serrated|teeth|toothed|鋸齒/i },
      ],
    },
    {
      id: 'odo-larval-gills-abdomen',
      partZh: '稚蟲尾鰓與腹刺',
      partEn: 'Larval Gills & Spines',
      emoji: '🌊',
      descriptors: [
        { id: 'og-lamellate', labelZh: '薄葉狀尾鰓（靜水蟌）', labelEn: 'lamellate / leaf-like gills', pattern: /lamella|leaf-?like|flat.*gill|葉狀/i },
        { id: 'og-saccoid', labelZh: '囊狀／膨大三稜尾鰓（急流）', labelEn: 'saccoid / swollen / triquetral', pattern: /saccoid|swollen|triquetral|inflated|囊狀|膨大|三稜/i },
        { id: 'og-ventral-gills', labelZh: '腹側 7 對絲狀氣管鰓（溪蟌）', labelEn: 'ventral abdominal gills', pattern: /abdominal gills|ventral gills|腹鰓/i },
        { id: 'og-dorsal-spines', labelZh: '具腹部背刺／背鉤', labelEn: 'dorsal spines / hooks', pattern: /dorsal spines?|dorsal hooks?|背刺|背鉤/i },
        { id: 'og-lateral-spines', labelZh: '具腹部側刺（S6–S9）', labelEn: 'lateral spines', pattern: /lateral spines?|側刺/i },
        { id: 'og-burrower', labelZh: '扁平鑽沙／泥底型（春蜓／短腹）', labelEn: 'flattened / burrowing / hairy', pattern: /burrow|flattened body|hairy|mud|sand|鑽沙|扁闊|多毛/i },
      ],
    },
    {
      id: 'odo-wings-abdomen',
      partZh: '成蟲翅脈與腹部',
      partEn: 'Adult Wings & Abdomen',
      emoji: '✨',
      descriptors: [
        { id: 'oa-petiolate', labelZh: '翅基成柄狀（束翅）', labelEn: 'petiolate / stalked wing', pattern: /petiolate|stalked|成柄狀|翅柄/i },
        { id: 'oa-coloured-wing', labelZh: '翅具金屬色／彩斑／褐色帶', labelEn: 'tinted / iridescent / banded wing', pattern: /amber|saffron|banded|metallic|金屬光澤|褐色|紅褐|斑帶|透明/i },
        { id: 'oa-pruinose', labelZh: '成熟雄蟲覆白粉／藍粉', labelEn: 'pruinose / pruinescence', pattern: /pruinose|pruinosity|pruinescence|白粉|藍粉|霜粉/i },
        { id: 'oa-clubbed', labelZh: '腹部末端膨大成棒狀（春蜓）', labelEn: 'clubbed / foliations on S8–S9', pattern: /clubbed|foliation|expanded|膨大|葉狀擴張|棒狀/i },
        { id: 'oa-slender', labelZh: '腹部極細長如針（蟌／長腹）', labelEn: 'slender / needle-like abdomen', pattern: /slender|elongate|細長|纖細/i },
      ],
    },
  ],

  butterflies: [
    {
      id: 'butt-antennae-body',
      partZh: '觸角、頭部與前足',
      partEn: 'Antennae & Legs',
      emoji: '📡',
      descriptors: [
        { id: 'ba-hooked', labelZh: '觸角端鉤（弄蝶）', labelEn: 'hooked apiculus', pattern: /端鉤|鉤狀|觸角.*彎|apiculus|hooked/i },
        { id: 'ba-clubbed', labelZh: '棒狀／錘狀觸角', labelEn: 'clubbed antennae', pattern: /棒狀|錘狀|膨大|clubbed/i },
        { id: 'ba-reduced-foreleg', labelZh: '前足退化縮短（蛺蝶／雄灰蝶）', labelEn: 'reduced forelegs', pattern: /前足退化|刷狀|癒合成1節|縮短|foretarsus|brush-footed/i },
        { id: 'ba-hairy-eyes', labelZh: '複眼被毛 vs 光滑', labelEn: 'hairy vs smooth eyes', pattern: /眼被毛|複眼被毛|眼光滑|複眼裸|hairy eyes/i },
      ],
    },
    {
      id: 'butt-wing-shape',
      partZh: '翅形、外緣與尾突',
      partEn: 'Wing Shape & Tails',
      emoji: '🦋',
      descriptors: [
        { id: 'bs-tailed', labelZh: '後翅具尾突（匙狀／絲狀／雙尾）', labelEn: 'tailed (spatulate / filamentous)', pattern: /尾突|長尾|雙尾|絲狀尾|匙狀尾|tailed/i },
        { id: 'bs-tailless', labelZh: '無尾突', labelEn: 'tailless', pattern: /無尾突|缺尾突|tailless/i },
        { id: 'bs-scalloped', labelZh: '外緣波狀／鋸齒狀／鉤狀頂角', labelEn: 'scalloped / dentate / falcate', pattern: /波狀|鋸齒狀|鉤狀|鐮狀|角突|齒狀|falcate|dentate/i },
        { id: 'bs-anal-lobe', labelZh: '後翅臀角具葉狀突（臀葉）', labelEn: 'anal lobe / tornal lobe', pattern: /臀葉|臀角.*葉|tornus|anal lobe/i },
      ],
    },
    {
      id: 'butt-venation',
      partZh: '翅脈與中室',
      partEn: 'Venation & Cell',
      emoji: '📐',
      descriptors: [
        { id: 'bv-open-cell', labelZh: '中室開放（多數蛺蝶）', labelEn: 'open discal cell', pattern: /中室開放|中室開式|開式/i },
        { id: 'bv-closed-cell', labelZh: '中室閉合（鳳蝶／粉蝶／斑蝶）', labelEn: 'closed discal cell', pattern: /中室閉合|中室閉式|閉式/i },
        { id: 'bv-cua-veins', labelZh: 'CuA / M / R 脈起點與分枝', labelEn: 'R / M / CuA vein branching', pattern: /CuA|徑脈|中脈|前翅\d+脈|分枝|分離|共柄/i },
      ],
    },
    {
      id: 'butt-pattern-ecology',
      partZh: '翅紋、性標與季節型',
      partEn: 'Pattern, Sex Brand & Forms',
      emoji: '🎨',
      descriptors: [
        { id: 'bp-eyespot', labelZh: '具眼斑（蛇目紋）', labelEn: 'ocelli / eyespots', pattern: /眼斑|蛇目|白瞳|ocellus|eyespot/i },
        { id: 'bp-metallic', labelZh: '具金屬藍／紫／綠光澤', labelEn: 'metallic blue / purple / iridescent', pattern: /金屬光澤|藍紫色|閃藍|輝藍|紫藍|翠綠|metallic|iridescent/i },
        { id: 'bp-sex-brand', labelZh: '雄蝶具性標／毛束', labelEn: 'sex brand / androconia', pattern: /性標|發香鱗|毛束|毛叢|androconia|brand/i },
        { id: 'bp-seasonal', labelZh: '旱季型／濕季型差異', labelEn: 'dry/wet seasonal form', pattern: /旱季|濕季|乾季|雨季|枯葉|季節型/i },
        { id: 'bp-band', labelZh: '具中帶／斜帶／亞外緣月斑', labelEn: 'median band / lunules', pattern: /白帶|斜帶|中帶|橫帶|月牙|新月斑|斑列/i },
      ],
    },
  ],

  spiders: [
    {
      id: 'spi-eyes-carapace',
      partZh: '眼式排列與背甲',
      partEn: 'Eyes & Carapace',
      emoji: '👁️',
      descriptors: [
        { id: 'se-8eyes', labelZh: '8 眼（2 列或 3 列）', labelEn: 'eight eyes', pattern: /eight eyes|8\s*eyes|8眼|八眼/i },
        { id: 'se-6eyes', labelZh: '6 眼（無前中眼或成對排列）', labelEn: 'six eyes', pattern: /six eyes|6\s*eyes|6眼|六眼/i },
        { id: 'se-large-ame', labelZh: '前中眼／後眼特大（跳蛛／狼蛛）', labelEn: 'enlarged AME / PME', pattern: /large\s+(?:anterior|posterior)\s+median|AME.*largest|enlarged|特大|極大/i },
        { id: 'se-procurved', labelZh: '眼列前曲 vs 後曲', labelEn: 'procurved / recurved eye row', pattern: /procurved|recurved|前曲|後曲/i },
        { id: 'se-fovea', labelZh: '背甲具中窩／頸溝／隆起', labelEn: 'fovea / elevated cephalic region', pattern: /\bfovea\b|thoracic groove|elevated|中窩|隆起|扁平/i },
      ],
    },
    {
      id: 'spi-chelicerae-legs',
      partZh: '螯肢、步足與跗爪',
      partEn: 'Chelicerae, Legs & Claws',
      emoji: '🦵',
      descriptors: [
        { id: 'sl-3claws', labelZh: '三爪類（結網型為主）', labelEn: 'three tarsal claws', pattern: /three\s+(?:tarsal\s+)?claws|3\s*claws|三爪|3爪/i },
        { id: 'sl-2claws', labelZh: '二爪類＋爪叢毛（游獵型）', labelEn: 'two claws & claw tufts', pattern: /two\s+(?:tarsal\s+)?claws|2\s*claws|claw tufts?|二爪|2爪|爪叢/i },
        { id: 'sl-laterigrade', labelZh: '橫行步足（蟹蛛／巨蟹蛛）', labelEn: 'laterigrade legs', pattern: /laterigrade|crab-like|橫行|向側伸展/i },
        { id: 'sl-long-slender', labelZh: '極細長步足（幽靈蛛／肖蛸）', labelEn: 'very long, slender legs', pattern: /long,?\s+(?:thin|slender)\s+legs|細長|極長/i },
        { id: 'sl-spiny', labelZh: '步足多長刺／聽毛／毛墊', labelEn: 'spiny / scopula / trichobothria', pattern: /scopula|trichobothria|spiny|spines|剛毛|毛墊|長刺/i },
      ],
    },
    {
      id: 'spi-abdomen-spinnerets',
      partZh: '腹部、篩器與紡器',
      partEn: 'Abdomen, Cribellum & Spinnerets',
      emoji: '🕸️',
      descriptors: [
        { id: 'sa-cribellate', labelZh: '具篩器與櫛器（Cribellate）', labelEn: 'cribellate (cribellum & calamistrum)', pattern: /cribellate|cribellum|calamistrum|篩器|櫛器/i },
        { id: 'sa-ecribellate', labelZh: '無篩器（Ecribellate）', labelEn: 'ecribellate', pattern: /ecribellate|無篩器/i },
        { id: 'sa-long-pls', labelZh: '後側紡器細長延伸', labelEn: 'elongated posterior spinnerets', pattern: /long.*spinnerets|elongate.*spinnerets|紡器.*長|長紡器/i },
        { id: 'sa-hard-spiny', labelZh: '腹部具硬盾／棘刺／擬蟻', labelEn: 'scutum / spines / ant-mimic', pattern: /scutum|dorsal shield|spiny abdomen|ant-?like|ant-?mimic|硬盾|棘刺|擬蟻/i },
      ],
    },
    {
      id: 'spi-web-ecology',
      partZh: '結網與捕食策略',
      partEn: 'Web Type & Hunting',
      emoji: '🎯',
      descriptors: [
        { id: 'sw-orb', labelZh: '圓網（平面／傾斜）', labelEn: 'orb web', pattern: /orb[- ]?web|圓網/i },
        { id: 'sw-sheet-funnel', labelZh: '片網／漏斗網／管網', labelEn: 'sheet / funnel / retreat web', pattern: /sheet[- ]?web|funnel[- ]?web|tubular|片網|漏斗網|管巢/i },
        { id: 'sw-tangle', labelZh: '立體不規則網（棚網）', labelEn: 'tangle / space / cobweb', pattern: /tangle[- ]?web|space[- ]?web|irregular web|cobweb|不規則網|立體網/i },
        { id: 'sw-hunter', labelZh: '不結網游獵／伏擊／掘洞', labelEn: 'wandering / ambush / burrowing', pattern: /wander|free[- ]?living|ambush|burrow|trapdoor|no web|游獵|伏擊|不結網|穴居/i },
      ],
    },
  ],

  reptiles: [
    {
      id: 'rep-scales-shell',
      partZh: '鱗被與龜鱉甲殼',
      partEn: 'Scales & Shell',
      emoji: '🛡️',
      descriptors: [
        { id: 'rs-keeled', labelZh: '起稜背鱗（稜鱗）', labelEn: 'keeled scales', pattern: /\bkeeled\b|weakly keeled|strongly keeled|moderately keeled|稜鱗|起稜/i },
        { id: 'rs-smooth', labelZh: '光滑背鱗（平滑亮澤）', labelEn: 'smooth / glossy scales', pattern: /smooth(?:\s+dorsal)?\s+scales?|scales?\s+(?:are\s+)?smooth|glossy|iridescent|光滑/i },
        { id: 'rs-granular', labelZh: '粒狀鱗／疣鱗（壁虎・蝰蛇頭）', labelEn: 'granular / tubercular scales', pattern: /granular|tubercle|tuberculate|粒狀鱗|疣鱗/i },
        { id: 'rs-carapace', labelZh: '骨質背甲與腹甲（水龜・海龜）', labelEn: 'carapace & plastron / scutes', pattern: /\bcarapace\b|\bplastron\b|\bscutes?\b|背甲|腹甲/i },
        { id: 'rs-hinged-soft', labelZh: '閉殼鉸鏈／軟殼鱉甲', labelEn: 'hinged plastron / soft-shelled', pattern: /hinged\s+plastron|soft[- ]?shelled|leathery|閉殼|軟殼/i },
      ],
    },
    {
      id: 'rep-head-eyes',
      partZh: '頭部、眼瞳與頭飾',
      partEn: 'Head, Eyes & Crest',
      emoji: '👁️',
      descriptors: [
        { id: 'rh-triangular', labelZh: '三角形頭（蝰蛇／擬態蛇）', labelEn: 'triangular / broad head', pattern: /triangular\s+head|head[^.]{0,30}triangular|三角形/i },
        { id: 'rh-vertical-pupil', labelZh: '直立貓眼瞳孔（夜行）', labelEn: 'vertical / slit-like pupil', pattern: /vertical[^.]{0,20}pupil|slit[- ]?like\s+pupil|直立瞳孔/i },
        { id: 'rh-round-pupil', labelZh: '圓形瞳孔', labelEn: 'round pupil', pattern: /round\s+pupil|圓形瞳孔/i },
        { id: 'rh-heat-pit', labelZh: '頰窩（紅外線熱感應）', labelEn: 'heat-sensing pit', pattern: /heat[- ]?sensing\s+pit|loreal\s+pit|頰窩/i },
        { id: 'rh-crest-gular', labelZh: '背鬣／喉囊／鉤喙', labelEn: 'crest / gular pouch / hooked beak', pattern: /\bcrest\b|gular\s+pouch|hooked\s+beak|unretractable|喉囊|背鬣|鉤喙/i },
      ],
    },
    {
      id: 'rep-venom-defence',
      partZh: '毒牙與防禦行為',
      partEn: 'Venom & Defence',
      emoji: '⚠️',
      descriptors: [
        { id: 'rv-venomous', labelZh: '劇毒／前毒牙（眼鏡蛇・蝰蛇・海蛇）', labelEn: 'venomous / fangs', pattern: /\bvenomous\b|hinged\s+fangs?|front\s+fangs?|neurotoxic|劇毒|毒牙/i },
        { id: 'rv-rear-fanged', labelZh: '後溝牙／微毒（林蛇・水蛇・瘦蛇）', labelEn: 'mildly venomous / rear-fanged', pattern: /mildly\s+venomous|rear[- ]?fanged|後溝牙|微毒/i },
        { id: 'rv-hood-inflate', labelZh: '膨頸／鼓身／立威擬態', labelEn: 'hood / flatten / inflate / hiss', pattern: /\bhood\b|flattens?\s+(?:its\s+)?neck|inflates?|\bhiss(?:es|ing)?\b|膨頸/i },
      ],
    },
    {
      id: 'rep-limbs-tail',
      partZh: '四肢、趾墊與尾型',
      partEn: 'Limbs, Digits & Tail',
      emoji: '🦎',
      descriptors: [
        { id: 'rl-toe-pads', labelZh: '趾下攀瓣／吸盤（壁虎）', labelEn: 'toe pads / lamellae / clawed', pattern: /toe\s+pads?|lamellae|adhesive|suction|趾墊|攀瓣/i },
        { id: 'rl-whip-tail', labelZh: '長鞭尾／纏繞尾', labelEn: 'long whip-like / prehensile tail', pattern: /whip[- ]?like|prehensile|very\s+long\s+tail|長尾|鞭尾/i },
        { id: 'rl-paddle-tail', labelZh: '側扁槳狀泳尾（海蛇）', labelEn: 'paddle-like / flattened tail', pattern: /paddle[- ]?like|laterally\s+compressed\s+tail|flattened\s+tail|槳狀尾/i },
        { id: 'rl-burrowing', labelZh: '四肢退化／圓柱鑽土體型', labelEn: 'limbless / worm-like / burrowing', pattern: /limbless|worm[- ]?like|burrow(?:ing|s)?|fossorial|無足|穴居|鑽土/i },
      ],
    },
    {
      id: 'rep-habits-repro',
      partZh: '活動時段、生境與繁殖',
      partEn: 'Habits, Habitat & Breeding',
      emoji: '🌙',
      descriptors: [
        { id: 'rb-nocturnal', labelZh: '夜行性（Nocturnal）', labelEn: 'nocturnal', pattern: /\bnocturnal\b|at\s+night|夜行/i },
        { id: 'rb-diurnal', labelZh: '日行性（Diurnal）', labelEn: 'diurnal / sun-loving', pattern: /\bdiurnal\b|sun[- ]?loving|basking|日行/i },
        { id: 'rb-arboreal', labelZh: '樹棲／灌叢攀爬', labelEn: 'arboreal / bushes / trees', pattern: /\barboreal\b|climbs?\s+(?:trees?|bushes|shrubs)|樹棲/i },
        { id: 'rb-aquatic', labelZh: '溪澗／濕地／海洋水棲', labelEn: 'streams / aquatic / marine', pattern: /\baquatic\b|\bmarine\b|mountain\s+streams?|hill\s+streams?|mangrove|溪澗|水棲|海洋/i },
        { id: 'rb-viviparous', labelZh: '卵胎生（直接產仔）', labelEn: 'viviparous / gives birth', pattern: /\bviviparous\b|gives?\s+birth|live\s+young|卵胎生/i },
        { id: 'rb-oviparous', labelZh: '卵生（產卵）', labelEn: 'oviparous / lays eggs', pattern: /\boviparous\b|lays?\s+(?:\d+[\s–-]*\d*\s+)?eggs?|clutch|卵生/i },
      ],
    },
  ],
};

export function getCladePartCatalog(clade: MorphologyClade): MorphologyPartSpec[] {
  return CLADE_PART_CATALOG[clade] || [];
}

function extractContextSnippet(text: string, matchIndex: number, matchLen: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const start = Math.max(0, matchIndex - 38);
  const end = Math.min(clean.length, matchIndex + matchLen + 68);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < clean.length ? '…' : '';
  return `${prefix}${clean.slice(start, end).trim()}${suffix}`;
}

/**
 * Pure data-driven morphological descriptor extractor.
 * Scans ONLY the real monograph texts passed in (`items`) and returns actual matched taxa,
 * frequencies, and verbatim snippets with source citations — zero fabricated entries.
 */
export function extractMorphologyMatrixFromTexts(
  clade: MorphologyClade,
  items: MorphologyTextItem[],
  maxExamplesPerDescriptor = 18
): MorphologyPartSummary[] {
  const catalog = getCladePartCatalog(clade);
  const normalizedItems = items
    .filter((it) => it.text && it.text.trim().length > 0)
    .map((it) => ({
      ...it,
      flatText: it.text.replace(/\s+/g, ' ').trim(),
    }));

  return catalog.map((part) => {
    const matchedTaxaSet = new Set<string>();
    const descriptors: MorphologyDescriptorSummary[] = part.descriptors.map((desc) => {
      const seenTaxon = new Set<string>();
      const examples: MorphologyHitExample[] = [];
      let totalCount = 0;

      for (const item of normalizedItems) {
        const m = desc.pattern.exec(item.flatText);
        if (!m) continue;
        const taxonKey = `${item.rank}:${item.taxonName.toLowerCase()}`;
        if (seenTaxon.has(taxonKey)) continue;
        seenTaxon.add(taxonKey);
        matchedTaxaSet.add(taxonKey);
        totalCount++;

        if (examples.length < maxExamplesPerDescriptor) {
          examples.push({
            taxonName: item.taxonName,
            taxonNameZh: item.taxonNameZh,
            rank: item.rank,
            sourceLabel: item.sourceLabel,
            snippet: extractContextSnippet(item.flatText, m.index, m[0].length),
          });
        }
      }

      return {
        id: desc.id,
        labelZh: desc.labelZh,
        labelEn: desc.labelEn,
        count: totalCount,
        examples,
      };
    });

    // Sort matched descriptors by frequency desc while keeping zero-hit descriptors at the end
    descriptors.sort((a, b) => b.count - a.count);

    return {
      id: part.id,
      partZh: part.partZh,
      partEn: part.partEn,
      emoji: part.emoji,
      descriptors,
      totalMatchedTaxa: matchedTaxaSet.size,
    };
  });
}
