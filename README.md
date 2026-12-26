# 香港生態誌 · HK BioAtlas (`v2.6.0`)

**香港郊野生態地圖、自訂景點記錄、個人隨手筆記與端到端加密生物多樣性參考工具**

- 線上網站（GitHub Pages）：https://davidshek.github.io/HKBioDiversity/

---

## v2.6.0 核心特色

1. **全視窗香港郊野生態地圖 ＋ 新增自訂生態景點**
   - 支援 OpenTopoMap 地形等高線、OpenStreetMap 標準地圖及 Esri 衛星影像多圖層切換。
   - 內建 14 個香港主要郊野及濕地參考點（WGS84 座標），並支援一鍵「新增景點」（可點擊地圖拾取座標、取用目前 GPS 或手填經緯度，於地圖以暖金色星標顯示並存於本機 `localStorage`）。
2. **個人隨手筆記（Take Notes）**
   - 支援建立一般筆記、景點筆記與分類標籤，內建即時搜尋、編輯刪除，以及一鍵匯出為 Markdown（`.md`）與 JSON，所有筆記僅存於個人裝置瀏覽器。
3. **進階生物資料庫（`AES-256-GCM` ＋ `PBKDF2-SHA256` 靜態加密金庫）**
   - 所有詳細物種圖鑑、漁護署官方動物分類名錄與寄主生態附錄均於離線透過瀏覽器原生 Web Crypto 標準（`AES-256-GCM` / `PBKDF2-SHA256`）加密為 `public/data/vault-*.enc.json`；公開倉庫與建置成品皆不含明文生物資料及任何密碼。
   - 解鎖後展開完整 7 大模組（含 門→綱→目→科→屬 五層分類篩選、物種詳情互動分類樹、《香港蜻蜓》專題辨識與雄／雌特徵及 `vs` 相似種對比、Part II 寄主生態雙向聯動、相似種對比與個人觀察日誌）。
4. **專屬香港山海蜻蜓指南針 App Icon 與 PWA 支援**
   - 配備向量 `favicon.svg`、iPhone 主畫面 `apple-touch-icon.png`（180×180）及 `manifest.webmanifest`，並支援日間／低眩光夜觀深色雙模式。

---

## 本機開發、加密打包與測試

需要 Node.js 22 LTS：

```bash
npm ci
npm run dev              # 啟動本機開發伺服器 (http://localhost:5173/)
npm run typecheck        # TypeScript 嚴格型別檢查
npm run test             # 執行 Vitest 完整測試（加密金庫、自訂景點、筆記與整合流程）
npm run build            # 建置正式版（base: /HKBioDiversity/）

# 本機重新加密生物資料金庫（明文僅存於 gitignored data-raw/vault-source/，透過環境變數注入密令）：
BIOATLAS_VAULT_KEY="<your-passphrase>" npm run encrypt:vaults
```
