import type { EcoSpot } from '../types/biodiversity';

/**
 * 14 Public Hong Kong Park & Natural Site Baselines (Simple Mode).
 * All WGS84 coordinates verified via OpenStreetMap Nominatim (HK bounding box).
 * Detailed biological notes & featured species mappings are stored inside
 * encrypted vault-curated.enc.json and merged upon vault unlock.
 */
export const ECO_SPOTS: EcoSpot[] = [
  {
    id: 'mai-po',
    zhName: '米埔自然保護區',
    enName: 'Mai Po Nature Reserve',
    region: 'NT',
    districtZh: '元朗區',
    coordinates: [22.49132, 114.03621],
    primaryHabitat: 'wetland',
    habitats: ['wetland', 'mangrove', 'coastal'],
    conservationDesignation: '拉姆薩爾國際重要濕地／限制地區',
    permitRequired: true,
    permitInfo:
      '進入米埔自然保護區須持漁護署簽發之進入許可證，或報名認可機構導賞團進入。',
    bestMonths: [10, 11, 12, 1, 2, 3, 4],
    ecologicalHighlights: '后海灣核心濕地，包含傳統基圍魚塘、淡水池塘、潮間帶泥灘與紅樹林生境。',
    accessSummary:
      '由元朗乘專線小巴或巴士至米埔村／擔竿洲路，步行約 15–20 分鐘至訪客中心（須持有效許可證或預約）。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: '米埔內后海灣拉姆薩爾濕地及進入許可證指引',
        publisher: '漁農自然護理署 (AFCD)',
        url: 'https://www.afcd.gov.hk/',
      },
      {
        title: 'Mai Po Nature Reserve Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.49132&mlon=114.03621#map=14/22.49132/114.03621',
      },
    ],
  },
  {
    id: 'nam-sang-wai',
    zhName: '南生圍',
    enName: 'Nam Sang Wai',
    region: 'NT',
    districtZh: '元朗區',
    coordinates: [22.4624, 114.03797],
    primaryHabitat: 'wetland',
    habitats: ['wetland', 'mangrove'],
    conservationDesignation: '后海灣濕地緩衝區及魚塘生境',
    bestMonths: [10, 11, 12, 1, 2, 3],
    ecologicalHighlights: '位於錦田河與山貝河交匯處，擁有連片魚塘、蘆葦叢與潮汐泥灘，路徑平緩。',
    accessSummary:
      '於元朗港鐵站乘山貝路橫水渡或沿南生圍路步行前往，路徑平緩易行。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: 'Nam Sang Wai Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.4624&mlon=114.03797#map=15/22.4624/114.03797',
      },
    ],
  },
  {
    id: 'long-valley',
    zhName: '塱原自然生態公園',
    enName: 'Long Valley Nature Park',
    region: 'NT',
    districtZh: '北區',
    coordinates: [22.50834, 114.11362],
    primaryHabitat: 'wetland',
    habitats: ['wetland', 'stream'],
    conservationDesignation: '漁護署管理自然生態公園（約 37 公頃）',
    bestMonths: [9, 10, 11, 12, 1, 2, 3, 4],
    ecologicalHighlights: '大型相連淡水農耕濕地，劃分生態區、農業區及訪客區，設有步道與觀景設施。',
    accessSummary:
      '由上水港鐵站乘小巴或沿雙魚河單車徑／燕崗村步行進入訪客區，免費開放。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: '塱原自然生態公園官方資料及分區介紹',
        publisher: '漁農自然護理署 (LVNP)',
        url: 'https://www.lvnp.gov.hk/',
      },
      {
        title: 'Long Valley Nature Park Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.50834&mlon=114.11362#map=15/22.50834/114.11362',
      },
    ],
  },
  {
    id: 'tai-po-kau',
    zhName: '大埔滘自然護理區',
    enName: 'Tai Po Kau Nature Reserve',
    region: 'NT',
    districtZh: '大埔區',
    coordinates: [22.4199, 114.17936],
    primaryHabitat: 'forest',
    habitats: ['forest', 'stream'],
    conservationDesignation: '特別地區（Special Area）／自然護理區',
    bestMonths: [3, 4, 5, 6, 7, 8, 9, 10],
    ecologicalHighlights: '成熟次生林與山澗步徑，涵蓋四條色碼林徑（紅／藍／啡／黃徑）。',
    accessSummary:
      '乘巴士或小巴於大埔公路「松仔園」站落車，步行約 5 分鐘即達入口。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: '大埔滘自然護理區介紹',
        publisher: '漁農自然護理署 (AFCD)',
        url: 'https://www.afcd.gov.hk/',
      },
      {
        title: 'Tai Po Kau Nature Reserve Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.4199&mlon=114.17936#map=14/22.4199/114.17936',
      },
    ],
  },
  {
    id: 'ng-tung-chai',
    zhName: '梧桐寨',
    enName: 'Ng Tung Chai',
    region: 'NT',
    districtZh: '大埔區',
    coordinates: [22.43802, 114.1281],
    primaryHabitat: 'stream',
    habitats: ['stream', 'forest'],
    conservationDesignation: '大帽山郊野公園範圍及河溪生境',
    bestMonths: [4, 5, 6, 7, 8, 9, 10],
    ecologicalHighlights: '坐落大帽山北麓，擁有連環瀑布群（井底瀑、中瀑、主瀑、散髮瀑）與清涼林谷。',
    accessSummary:
      '由大埔墟或錦上路乘 64K 巴士至梧桐寨村入口，沿石級步徑上行至瀑布群（雨後濕滑須注意安全）。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: 'Ng Tung Chai Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.43802&mlon=114.1281#map=15/22.43802/114.1281',
      },
    ],
  },
  {
    id: 'tai-mo-shan',
    zhName: '大帽山郊野公園',
    enName: 'Tai Mo Shan Country Park',
    region: 'NT',
    districtZh: '荃灣區／大埔區',
    coordinates: [22.41012, 114.12459],
    primaryHabitat: 'grassland',
    habitats: ['grassland', 'stream', 'forest'],
    conservationDesignation: '郊野公園（全港最高峰 957 米周邊山地）',
    bestMonths: [4, 5, 6, 7, 8, 9, 10, 11],
    ecologicalHighlights: '垂直海拔跨度大，涵蓋山腳次生林、高地山澗、霧林及高山草坡景觀。',
    accessSummary:
      '乘 51 號巴士至「大帽山郊野公園」站（荃錦坳），沿大帽山道或麥理浩徑第八段步行。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: '大帽山郊野公園官方介紹',
        publisher: '漁農自然護理署 (AFCD)',
        url: 'https://www.afcd.gov.hk/',
      },
      {
        title: 'Tai Mo Shan Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.41012&mlon=114.12459#map=14/22.41012/114.12459',
      },
    ],
  },
  {
    id: 'sha-lo-tung',
    zhName: '沙羅洞',
    enName: 'Sha Lo Tung',
    region: 'NT',
    districtZh: '大埔區',
    coordinates: [22.47742, 114.18265],
    primaryHabitat: 'stream',
    habitats: ['stream', 'wetland', 'forest'],
    conservationDesignation: '具特殊科學價值地點（SSSI）／高地盆地河溪',
    bestMonths: [4, 5, 6, 7, 8, 9, 10],
    ecologicalHighlights: '位於八仙嶺郊野公園環抱之高地盆地，兼具淡水沼澤、天然溪澗與風水林。',
    accessSummary:
      '由大埔墟乘小巴或巴士至鳳園／汀角路路口，沿沙羅洞道步行上山約 45 分鐘。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: 'Sha Lo Tung Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.47742&mlon=114.18265#map=15/22.47742/114.18265',
      },
    ],
  },
  {
    id: 'fung-yuen',
    zhName: '鳳園',
    enName: 'Fung Yuen',
    region: 'NT',
    districtZh: '大埔區',
    coordinates: [22.4654, 114.18099],
    primaryHabitat: 'forest',
    habitats: ['forest', 'grassland'],
    conservationDesignation: '具特殊科學價值地點（SSSI）',
    bestMonths: [4, 5, 6, 7, 8, 9, 10, 11],
    ecologicalHighlights: '背山面谷之傳統鄉村風水林與林緣山谷地帶，微氣候溫暖避風。',
    accessSummary:
      '於大埔墟港鐵站乘 20P 專線小巴直達鳳園總站，步行數分鐘即達入口。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: 'Fung Yuen Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.4654&mlon=114.18099#map=15/22.4654/114.18099',
      },
    ],
  },
  {
    id: 'ting-kok',
    zhName: '汀角紅樹林',
    enName: 'Ting Kok Mangrove (SSSI)',
    region: 'NT',
    districtZh: '大埔區',
    coordinates: [22.47052, 114.22011],
    primaryHabitat: 'mangrove',
    habitats: ['mangrove', 'coastal'],
    conservationDesignation: '具特殊科學價值地點（SSSI）',
    bestMonths: [10, 11, 12, 1, 2, 3, 4],
    ecologicalHighlights: '吐露港北岸紅樹林與潮間帶泥灘海濱，設有沿岸生態步道。',
    accessSummary:
      '由大埔墟港鐵站乘 75K 巴士或 20C 小巴於「汀角」站落車，步行至海濱步道。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: 'Ting Kok Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.47052&mlon=114.22011#map=15/22.47052/114.22011',
      },
    ],
  },
  {
    id: 'shing-mun',
    zhName: '城門郊野公園',
    enName: 'Shing Mun Country Park',
    region: 'NT',
    districtZh: '荃灣區',
    coordinates: [22.38699, 114.15007],
    primaryHabitat: 'forest',
    habitats: ['forest', 'stream', 'wetland'],
    conservationDesignation: '郊野公園及城門風水林特別地區',
    bestMonths: [11, 12, 1, 2, 3, 4, 5],
    ecologicalHighlights: '環繞城門水塘之白千層林岸、風水林特別地區與環塘緩跑林道。',
    accessSummary:
      '由荃灣兆和街乘 82 號專線小巴直達城門水塘菠蘿壩總站。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: '城門郊野公園及城門風水林特別地區',
        publisher: '漁農自然護理署 (AFCD)',
        url: 'https://www.afcd.gov.hk/',
      },
      {
        title: 'Shing Mun Reservoir Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.38699&mlon=114.15007#map=14/22.38699/114.15007',
      },
    ],
  },
  {
    id: 'lam-tsuen',
    zhName: '林村谷及嘉道理一帶',
    enName: 'Lam Tsuen Valley & Kadoorie Foothills',
    region: 'NT',
    districtZh: '大埔區',
    coordinates: [22.42883, 114.12032],
    primaryHabitat: 'forest',
    habitats: ['forest', 'stream'],
    conservationDesignation: '大帽山北坡林谷生境及自然教育園區周邊',
    bestMonths: [3, 4, 5, 6, 7, 8, 9, 10],
    ecologicalHighlights: '位於大帽山與觀音山之間之山谷森林與溪流帶，林蔭清幽。',
    accessSummary:
      '乘 64K 巴士於「嘉道理農場」站落車；進入園區參觀請遵守開放時間與守則。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: 'Kadoorie Foothills Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.42883&mlon=114.12032#map=15/22.42883/114.12032',
      },
    ],
  },
  {
    id: 'lung-fu-shan',
    zhName: '龍虎山及薄扶林郊野公園',
    enName: 'Lung Fu Shan & Pok Fu Lam Country Park',
    region: 'HKI',
    districtZh: '中西區／南區',
    coordinates: [22.27727, 114.13489],
    primaryHabitat: 'forest',
    habitats: ['forest', 'stream'],
    conservationDesignation: '港島市區邊緣郊野公園',
    bestMonths: [3, 4, 5, 6, 7, 8, 9, 10],
    ecologicalHighlights: '貼近港島市中心之次生林、晨運徑與引水道林蔭走廊。',
    accessSummary:
      '由香港大學港鐵站沿克頓道步行約 15 分鐘直達郊野公園入口。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: '龍虎山及薄扶林郊野公園官方介紹',
        publisher: '漁農自然護理署 (AFCD)',
        url: 'https://www.afcd.gov.hk/',
      },
      {
        title: 'Lung Fu Shan Country Park Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.27727&mlon=114.13489#map=15/22.27727/114.13489',
      },
    ],
  },
  {
    id: 'tai-tam',
    zhName: '大潭郊野公園',
    enName: 'Tai Tam Country Park',
    region: 'HKI',
    districtZh: '南區／東區',
    coordinates: [22.24015, 114.22096],
    primaryHabitat: 'forest',
    habitats: ['forest', 'stream', 'wetland'],
    conservationDesignation: '港島大型郊野公園及水塘集水區',
    bestMonths: [3, 4, 5, 6, 7, 8, 9, 10],
    ecologicalHighlights: '大潭水塘群、次生林、山澗與大潭篤紅樹海灣組成之多層次郊野步徑。',
    accessSummary:
      '由西灣河乘 14 號巴士至「大潭郊野公園」站，或由陽明山莊沿大潭水塘道步入。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: '大潭郊野公園官方資料',
        publisher: '漁農自然護理署 (AFCD)',
        url: 'https://www.afcd.gov.hk/',
      },
      {
        title: 'Tai Tam Country Park Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.24015&mlon=114.22096#map=14/22.24015/114.22096',
      },
    ],
  },
  {
    id: 'pui-o',
    zhName: '貝澳濕地',
    enName: 'Pui O Wetland (South Lantau)',
    region: 'Islands',
    districtZh: '離島區（大嶼山）',
    coordinates: [22.24155, 113.97724],
    primaryHabitat: 'coastal',
    habitats: ['coastal', 'wetland', 'mangrove', 'stream'],
    conservationDesignation: '南大嶼海岸濕地及河溪生境',
    bestMonths: [3, 4, 5, 6, 7, 8, 9, 10],
    ecologicalHighlights: '集淡水沼澤、低地河溪、紅樹林與潮間帶沙泥灘於一身之南大嶼郊野地帶。',
    accessSummary:
      '由東涌港鐵站乘 3M 巴士或由梅窩乘 1 / 3M 巴士至「羅屋村」或「貝澳」站。',
    featuredSpeciesIds: [],
    sources: [
      {
        title: 'Pui O Coordinates',
        publisher: 'OpenStreetMap',
        url: 'https://www.openstreetmap.org/?mlat=22.24155&mlon=113.97724#map=15/22.24155/113.97724',
      },
    ],
  },
];
