import {
  BookMarked,
  ExternalLink,
  Map,
  Scale,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import {
  AUTHORITATIVE_PLATFORMS,
  ETHICAL_GUIDELINES,
  MAP_TILE_LAYERS,
  type MapLayerId,
} from '../../data/constants';

export function SourcesAndEthicsView() {
  return (
    <div className="space-y-6">
      {/* Version & Official Checklist Backbone Info Card */}
      <section className="rounded-xl border border-[var(--accent-primary)]/40 bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-[var(--accent-primary)]" />
            <h2 className="font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
              版本資訊與官方名錄骨架
            </h2>
            <span className="rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 font-mono-sci text-xs font-bold text-[var(--accent-primary)]">
              v{__APP_VERSION__}
            </span>
          </div>
          <span className="font-mono-sci text-xs text-[var(--text-muted)]">
            建置日期：{__BUILD_DATE__}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              動物界分類骨架（脊索動物門 922 種 ＋ 蝴蝶／蜻蜓官方中文名）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              漁農自然護理署（AFCD）《香港生物多樣性物種名錄》（香港政府資料一線通 `data.gov.hk` 官方 CSV）
            </p>
            <a
              href="https://data.gov.hk/tc-data/dataset/hk-afcd-afcdlist-checklist-of-biodiversity"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
            >
              data.gov.hk 官方資料集頁面 <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              昆蟲名錄權威骨架（10,074 有效種、36,654 異名、Part II 寄主關係與 1,400 文獻）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              劉紹基（2025）。《香港昆蟲名錄 第二版》。漁農自然護理署（ISBN 978-988-70800-0-8）
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <a
                href="https://www.afcd.gov.hk/tc_chi/quarantine/qua_plants/files/Checklist_2nd_Edition.pdf"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
              >
                官方原版 PDF <ExternalLink className="h-3 w-3" />
              </a>
              <span className="text-[11px] text-[var(--text-muted)]">
                （完整保留三名亞種；所有昆蟲、各動物分類層級及 Part II 寄主植物「目／科／屬／種」中文名均按 漁護署 CSV → iNaturalist zh-HK/zh-TW → 中文維基 zh-hk → iNaturalist zh-CN 轉繁 嚴格查核補齊並標註出處；香港蜻蛉目詳細辨識特徵與 vs 相似種對比另致謝參考 <a href="https://www.hkdragonfly.com/" target="_blank" rel="noreferrer" className="text-[var(--accent-primary)] hover:underline">香港蜻蜓 hkdragonfly.com</a> © Ernest Chiu, Tom Li &amp; Nelson Wan，未複製原站相片）
              </span>
            </div>
          </div>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              香港具特殊科學價值地點（SSSI）登記冊（67 個現行有效地點）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              香港特別行政區政府規劃署（Planning Department）與漁護署（AFCD）《具特殊科學價值地點登記冊》（含官方邊界圖與指定資料；座標交叉核對自 OpenStreetMap 保育區界線與 Wikipedia；未解鎖簡易模式自動隱藏以保護敏感生境）。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              香港蜻蜓經典專著與檢索表（Wilson 1995 &amp; AFCD 2004）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              K.D.P. Wilson (1995) <em>Hong Kong Dragonflies</em>（香港市政局 Urban Council）；韋敬輝 Keith D.P. Wilson、譚子慧、關世平、胡嘉儀、黃兆輝、黃健 (2004)《香港蜻蜓圖鑑》（第二版，漁農自然護理署 AFCD）。已透過 2021 最新香港蜻蜓學名對照表銜接所有歷史舊名，並整合量度、形態詳述、成蟲二歧檢索表與解剖／翅脈術語圖解。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              IDF 香港蜻蜓保育評估與 33 處重點調查點（Reels 2019 &amp; 2020）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              Graham T. Reels (2019, 2020), <em>Faunistic Studies in South-east Asian and Pacific Island Odonata</em>（Journal of the International Dragonfly Fund, Nos. 30 &amp; 31, ISSN 2195-4534）。已完整收錄兩冊全文、Table 2 保育評估名錄與 33 個實測 GPS 生態調查景點（僅解鎖後加密顯示以保護敏感微生境）。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              世界蜘蛛科權威參考與分科檢索表（Jocqué &amp; Dippenaar-Schoeman 2007）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              R. Jocqué &amp; A.S. Dippenaar-Schoeman (2007), <em>Spider Families of the World</em>（2nd ed., Royal Museum for Central Africa, Belgium, ISBN 978-90-74752-11-4）。完整收錄全球 107 個蜘蛛科學習檔案、7 組互動二歧檢索表（含蛛網檢索表）、6 張形態術語總圖、181 條 Glossary 與 107 張科學形態線圖。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              《中國蜘蛛生態大圖鑑》（張志升、王露雨 主編 · 重慶大學出版社）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              張志升、王露雨 主編，<em>Chinese Spiders Illustrated《中國蜘蛛生態大圖鑑》</em>（重慶大學出版社）。收錄中國已知 71 科、逾 1,100 種蜘蛛之科級特徵、顯微鑑定圖版及物種形態識別、習性與地理分佈（繁體化整合至生命樹、物種詳情頁與文獻庫）。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              《中國蜻蜓大圖鑑》（上、下冊 · 張浩淼 著 · 重慶大學出版社）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              張浩淼（Haomiao Zhang）著，<em>Dragonflies and Damselflies of China《中國蜻蜓大圖鑑》</em>上、下冊（重慶大學出版社）。中英雙語收錄中國 3 亞目、23 科、175 屬、逾 800 種蜻蜓之科屬特徵、形態量度、棲息環境、飛行期與概述形態圖版（繁體化整合至生命樹、物種詳情頁與文獻庫）。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              《中國香港及華南鳥類野外手冊》（尹璉、費嘉倫、林超英 著 · 湖南教育出版社）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              Clive Viney, Karen Phillipps &amp; Lam Chiu Ying 著，<em>A Field Guide to Birds of Hong Kong and Southern Mainland of China</em>。收錄香港及華南鳥類觀察要點、居留狀況與分佈、香港觀鳥去處、觀鳥年曆及 P.J. Grant 鳥體羽區解剖圖。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              《中國鳥類觀察手冊》（劉陽、陳水華 主編 · 湖南科學技術出版社）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              劉陽、陳水華 主編，<em>The CNG Field Guide to the Birds of China《中國鳥類觀察手冊》</em>。系統收錄全中國 1,491 種鳥類之體長、翼展、生境、習性、分佈與鳴聲記述及導言鳥體外部形態圖（整合至生命樹鳥綱學習分區、物種詳情頁與文獻庫）。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              《中國蝴蝶分類與鑑定》（周堯 著 · 河南科學技術出版社）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              周堯（Prof. Chou Io）著，<em>Classification and Identification of Chinese Butterflies《中國蝴蝶分類與鑑定》</em>。收錄中國 12 傳統蝶科（對應現代 6 大蝶科）各科／亞科／族／屬形態與寄主特徵、系統互動二歧檢索表及各科代表翅脈線圖。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              《Collins Birds of the World》（Norman Arlott &amp; Ber van Perlo · William Collins / HarperCollins）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              完整收錄全球 234 個世界鳥科與逾萬種世界鳥類之體長、形態辨識、鳴聲（V）、生境（H）與全球分佈（D），掛載至生命樹鳥綱世界鳥科、物種詳情頁（支援香港、中國及全球 GBIF 導入鳥種）及「文獻」鳥類書系。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              《臺灣蝶類誌》第一至五卷（徐堉峰等著 · 行政院農業委員會林務局，2018–2021）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              徐堉峰、黃嘉龍、梁家源、黃智偉、沈宗諭 著，<em>Butterfly Fauna of Taiwan Vol. I–V</em>（鳳蝶科、粉蝶科、弄蝶科、灰蝶科、蛺蝶科解說篇及圖版標本產地索引）。提供權威臺灣中文俗名、中英雙語幼蟲寄主植物、分佈、生物學與標本採集飼養紀錄。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              <em>Bird Families of the World: An Invitation to the Spectacular Diversity of Birds</em>（Winkler, Billerman &amp; Lovette, 2015 · Cornell Lab of Ornithology / Lynx Edicions）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              收錄全球 200 個鳥科與 16 個鳥目之權威結構化專文（相關科、相似鳥類、形態特徵、生境、食性、繁殖、保育及系統親緣關係），純文字結構化整合至生命樹鳥綱節點及「文獻」鳥類書系。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              <em>The Handbook of Bird Families</em>（Jonathan Elphick, 2014 · Natural History Museum / Firefly Books）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              收錄全球 36 個鳥目與 234 個鳥科之生態習性、演化與行為專述，掛載至生命樹鳥綱目／科節點及「文獻」鳥類書系。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              <em>The Handbook of Bird Identification: For Europe and the Western Palearctic</em>（Mark Beaman &amp; Steve Madge · Christopher Helm / Bloomsbury）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              收錄 74 個鳥科換羽規律與 846 種鳥類（涵蓋 200 種香港常見冬候鳥、遷徙鷸鴴與猛禽）之深度野外辨識、性別齡期羽衣（SEX/AGE）、鳴聲與亞種變異解析，整合至物種詳情頁、生命樹與文獻庫。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              綠色力量《「蝴蝶普查員」計劃課堂訓練筆記》（第一及二部份，2022 · Green Power）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              涵蓋香港 6 大現代蝶科（含原 11 傳統蝶科分類）之野外總覽、274 筆實戰條列式辨認特徵（涵蓋 239 種香港蝴蝶）及可點按跳轉之香港常見相似種對比，整合至生命樹蝶科、物種詳情頁與「文獻」蝴蝶書系。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              中國蜻蜓經典三書：《中國習見蜻蜓》（隋敬之・孫洪國，1984）×《中國常見蜻蜓圖說》（何時新等，2007）×《中國春蜓分類》（趙修復）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              繁體化整合三部經典蜻蜓學專著（共 1,089 頁），收錄春蜓科（Gomphidae）與蜻蛉目系統二歧檢索表、形態辨識要點與分佈紀錄，掛載至生命樹檢索表、物種詳情頁精簡折疊專著卡與文獻全文檢索。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              中國蝶類經典三巨著：《中國蝶類志（上・下冊）》（周堯 主編）×《中國灰蝶志》（王敏・范驍凌 著）
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              繁體化收錄兩大權威蝶類誌書（三冊共 1,419 頁），涵蓋中國各蝶科與灰蝶科（Lycaenidae）亞科／族／屬／種二歧檢索表、形態、寄主植物與分佈記述，整合至生命樹、物種詳情頁折疊專著卡與文獻庫。
            </p>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              香港大學生物科學學院《Freshwater Macroinvertebrates in Hong Kong — Odonata Larvae》
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              School of Biological Sciences, The University of Hong Kong（Prof. David Dudgeon Lab）。收錄香港 72 種蜻蜓與豆娘稚蟲（水蠆）生境、外部形態描述、9 大科屬鑑定步驟、13 幅對比解剖圖版及 521 張顯微解剖照片（按權限加密保存於個人金庫，供野外與生態學習）。
            </p>
            <a
              href="https://www.biosch.hku.hk/ecology/staffhp/dd/macroinvertebrates/Odonata/odonata.html"
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
            >
              HKU Odonata Larvae Pictorial Guide 原頁 <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3.5 text-xs">
            <p className="font-semibold text-[var(--text-primary)]">
              香港大學生物科學學院《Reptiles of Hong Kong 香港爬行動物》與《HKU Reptile Checklist》
            </p>
            <p className="mt-1 text-[var(--text-secondary)]">
              Ecological Restoration and Conservation Laboratory, School of Biological Sciences, The University of Hong Kong（基於 Karsen, Lau &amp; Bogadek 1998 並更新至 2013 年）。收錄香港 94 種爬行動物（16 龜鱉、23 蜥蜴、55 蛇類，含 21 種毒蛇／微毒蛇安全警示）、Ades &amp; Kendrick (2004) × Karsen (1998) × Uetz 歷史學名對照表及 374 張多角度實拍相片（按權限以 AES-256-GCM 加密分片保存於個人金庫）。
            </p>
            <div className="mt-2 flex flex-wrap gap-3">
              <a
                href="https://www.biosch.hku.hk/ecology/hkreptiles/index.html"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
              >
                HKU 香港爬行動物主頁 <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://www.biosch.hku.hk/ecology/hkreptiles/HKU_Reptile_Checklist.pdf"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-medium text-[var(--accent-primary)] hover:underline"
              >
                HKU Reptile Checklist PDF <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Legal & Ethical Guidelines */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <Scale className="h-5 w-5 text-[var(--accent-primary)]" />
          <h2 className="font-serif-editorial text-xl font-bold text-[var(--text-primary)]">
            香港自然觀察道德守則與野生動物保護法例
          </h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
          進行野外探索與夜間觀察時，請嚴格遵守香港法例並尊重生境與動物福祉。以下法例摘要均對應香港特別行政區官方來源：
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3.5 md:grid-cols-2">
          {ETHICAL_GUIDELINES.map((item) => (
            <article
              key={item.title}
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-bold text-[var(--text-primary)]">
                  {item.title}
                </h3>
                <a
                  href={item.sourceUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent-primary)] hover:underline shrink-0"
                >
                  查閱來源 <ExternalLink className="h-3 w-3" />
                </a>
              </div>
              <p className="mt-1 text-[11px] font-semibold text-[var(--accent-amber)]">
                {item.law}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[var(--text-secondary)]">
                {item.detail}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Authoritative Data Sources Directory */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <BookMarked className="h-5 w-5 text-[var(--accent-primary)]" />
          <h2 className="font-serif-editorial text-xl font-bold text-[var(--text-primary)]">
            權威資料來源與公開資料庫出處總覽
          </h2>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
          本應用程式所有物種學名、iNaturalist Taxon ID、GBIF TaxonKey、IUCN 紅皮書等級、香港法例保護地位、景點 WGS84 座標及 CC 授權實拍相片，均經實際查核並附明確出處。本應用絕不使用 AI 生成生物假圖。
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {AUTHORITATIVE_PLATFORMS.map((platform) => (
            <div
              key={platform.name}
              className="flex flex-col justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-4"
            >
              <div>
                <p className="text-[11px] font-medium text-[var(--accent-primary)]">
                  {platform.publisher}
                </p>
                <h3 className="mt-0.5 text-sm font-bold text-[var(--text-primary)]">
                  {platform.name}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {platform.description}
                </p>
              </div>
              <div className="mt-3 border-t border-[var(--border-subtle)] pt-2">
                <a
                  href={platform.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent-primary)] hover:underline"
                >
                  {platform.url} <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Map Tile & API Technical Transparency */}
      <section className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-5 shadow-xs">
        <div className="flex items-center gap-2">
          <Map className="h-5 w-5 text-[var(--accent-primary)]" />
          <h2 className="font-serif-editorial text-lg font-bold text-[var(--text-primary)]">
            地圖圖磚版權與 API 請求透明度
          </h2>
        </div>
        <div className="mt-3 space-y-2 text-xs text-[var(--text-secondary)]">
          {(Object.keys(MAP_TILE_LAYERS) as MapLayerId[]).map((id) => {
            const layer = MAP_TILE_LAYERS[id];
            return (
              <div
                key={id}
                className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3"
              >
                <p className="font-semibold text-[var(--text-primary)]">
                  {layer.label}（最大縮放層級 {layer.maxZoom}）
                </p>
                <p
                  className="mt-1 text-[11px] text-[var(--text-muted)]"
                  dangerouslySetInnerHTML={{ __html: layer.attribution }}
                />
              </div>
            );
          })}
          <div className="flex items-start gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-3">
            <ShieldCheck className="mt-0.5 h-4 w-4 text-[var(--accent-primary)] shrink-0" />
            <p className="leading-relaxed">
              <strong>API 禮貌快取機制：</strong>
              查詢 iNaturalist API v1（`place_id=7613`）及 GBIF API v1（`country=HK`）時，本應用自動實施 30 分鐘瀏覽器端快取及請求節流隊列（避免超過每分鐘 60 次建議上限），並且尊重 iNaturalist 對受威脅物種之座標模糊化（`obscured`）。
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
