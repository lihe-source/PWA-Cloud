# 雲匣 DriveDock V3.0.1

> V3.0.1：修正兩個 PWA 共用 App ID 的問題。先閱讀 `PWA_INSTALL_FIX.md`，內含本版部署、保留資料與桌面重新安裝步驟。


此完整部署包以提供的 PWA-Cloud V2.9.0 原始碼為基礎，套用已確認的深海藍 UI 與雲朵收納匣 icon。可直接部署到既有 GitHub Pages，無須安裝套件或執行建置。

## 部署方式

1. 解壓縮 `PWA-Cloud-V3_0_0.zip`。
2. 開啟其中的 `PWA-Cloud-V3_0_0` 資料夾。
3. 將**資料夾內所有檔案**上傳至 `lihe-source/PWA-Cloud` 儲存庫根目錄，覆蓋同名檔案。不要把外層資料夾一起上傳，避免網址多一層路徑。
4. GitHub → Settings → Pages：Source 選 **Deploy from a branch**，Branch 選 `main`，資料夾選 `/(root)`，儲存。若原本已使用此設定，不必重設。
5. 等待 GitHub Pages 部署完成，再開啟 `https://lihe-source.github.io/PWA-Cloud/`。
6. 在「設定 → 版本與更新」確認目前版本為 **V3.0.1**。需要時按「檢查更新」；如有顯示「立即更新」，按下即可套用。

這份 ZIP 是可部署程式，不會代為修改 GitHub，也未直接部署到網站。

## 本版更新

- 深海藍與霧藍介面，保留深色／淺色切換，預設深色；已有裝置的主題偏好繼續保留。
- 新版雲朵＋收納匣 icon，同步套用頁首、favicon、PWA 與 iOS 主畫面圖示。
- 電腦維持檔案表格，支援欄位排序與欄位順序調整。窄畫面可在表格內左右捲動。
- 手機檔案改為直向列表，顯示檔名、容量與日期；保留下載及重新命名。按「選取」後可多選、全選、打包 ZIP 或刪除；「完成選取」會清除選取並退出選取模式。
- 手機另有排序下拉選單，與電腦共用排序設定。
- 手機備註採卡片排列，保留檢視、編輯、刪除及附件下載。
- 相片採縮圖網格，保留日期篩選、預覽、下載、複製、批次 ZIP 與刪除。
- 手機主畫面使用 `100dvh` 和彈性配置。頂欄與底部導覽不隨內容捲動，內容獨立捲動；底部導覽背景延伸至 iOS 安全區，不再使用浮高膠囊與額外的大段底部留白。
- 設定頁優先顯示帳戶、版本及外觀；Google 連線與進階設定可展開，首次尚未設定時會自動展開連線欄位。
- 移除未使用的舊後端、歷史佈景與大量重複尺寸圖示／啟動畫面。本包所有部署檔案均在同一層。

## Google 設定與資料

沿用原本的 Google Drive API、資料結構、權限判斷與瀏覽器儲存鍵名。升級本身不刪除雲端資料，也不清空帳戶或資料夾設定。

提供的原始 `config.js` 中 Google Client ID 與 Folder ID 均為空白，本包仍保留空白。若已在同一網址、同一瀏覽器或 PWA 儲存設定，可繼續沿用；新裝置需在「設定 → Google Drive 連線設定」填入資料並完成 Google 首次授權。

若你曾在 GitHub 的 `config.js` 預先填入公開 Client ID 或 Folder ID，請把原本的值帶入本包對應欄位再上傳。不要填入 Client Secret、Access Token、Refresh Token 或 Service Account 金鑰。

Google OAuth 的 Authorized JavaScript origins 應包含 `https://lihe-source.github.io`，不含 `/PWA-Cloud/`。短效授權過期時，Google 或瀏覽器仍可能要求重新確認，本版 UI 改造不會繞過授權要求。

資料功能維持原本限制：單檔最高 500 MB，每批最多 20 檔，8 MB 分段上傳；離線時只提供應用程式外殼，Google 檔案操作需要網路與有效授權。

## 更新與快取

- 啟動時自動檢查 `version.json`，不等待 Google 帳戶連線完成。
- 設定頁顯示目前版本、最新版本、手動檢查與自動更新開關。
- 發現新版本且自動更新已開啟時，下載完整程式資產並驗證 worker 版本，再重新載入。
- 上傳、ZIP 打包、下載、備註／檔名編輯視窗或尚未儲存的連線設定存在時，延後自動重新載入，避免中斷操作。
- 版本請求逾時、離線、版本格式錯誤或部署尚未完整時顯示錯誤，不假稱成功，也不反覆重新載入。
- 新快取名稱以網站路徑隔離，只清理本程式此路徑的舊快取，不刪除同個 GitHub 網域下其他 PWA 的快取。
- Google API 回應與使用者雲端檔案不會放入 Service Worker 快取。

既有 V2.9.0 的 Service Worker 會先依舊版流程完成第一次升級；上述新版更新保護在載入 V3.0.0 後生效。

iOS 已安裝捷徑的 icon 可能不會立即刷新。先確認網頁已是 V3.0.0；若舊圖示仍保留，可重新加入主畫面。移除舊 PWA 前，請先記下連線設定並確認檔案已存到 Google Drive。

## 部署檔案

`index.html`、`styles.css`、`app.js`、`zip-utils.js`、`config.js`、`sw.js`、`version.json`、`manifest.webmanifest`、`icon-192.png`、`icon-512.png`、`apple-touch-icon.png`、`favicon.ico`、`.nojekyll`、`README.md`。

不再引用舊的 `splash-*.png`、其他尺寸 `icon-*.png`、`apple-touch-icon-152.png`、`favicon-*.png`、`icon-master.png`、`handdrawn-theme.css`、`server.js`、`Dockerfile` 或舊後端 `package.json`。這些檔案若仍留在 GitHub，不影響新版；確認部署正常後可從儲存庫移除，以本包清單為準。不要刪除儲存庫裡自行新增的其他用途檔案。

## 驗證範圍

已完成 JavaScript 語法、原有控制項 ID 保留、檔案／圖示引用、版本一致性、CSS 結構檢查。

以模擬 DOM 執行實際程式的空資料／有資料渲染、事件綁定、手機選取／全選／排序、備註及相片渲染、視窗開關、主題儲存與更新操作保護。檔名與備註內容以文字渲染，測試內容不會當成 HTML 執行。

另以模擬 Service Worker 環境驗證完整資產快取、離線開啟、版本資訊不使用過期快取、排除 Google／私人檔案、不同 PWA 快取隔離、部署不完整阻擋與版本驗證後才重新載入。

未連接你的 Google 帳戶或實際操作雲端資料，未在實體 iPhone、iPad、Windows 瀏覽器完成端到端與畫面驗證。部署後請以既有 Google 帳戶確認上傳、下載、備註儲存、圖片複製及批次 ZIP；權限與公司網路限制仍以實際環境為準。示意圖片中的檔案、備註與照片不會加入正式程式。
