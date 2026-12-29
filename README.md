# 雲匣 DriveDock V3.4.0

2026-12-29 · 從 V3.3.0 升級，保留原 PWA 識別、資料夾格式、檔案分類與本機設定。前端仍可部署於 GitHub Pages。

## V3.4.0：手機開啟後自動登入

**想在短效授權過期後，重開手機 App 就直接看到檔案，請先完成下方一次性設定。** 這份 ZIP 不含任何人的登入資訊，沒有發布至網站。純 GitHub Pages 也能繼續使用：有效授權會自動沿用；授權到期後，手機可嘗試透過 Google One Tap 辨識原帳戶，但仍須按「恢復 Google 連線」向 Google 取得 Drive 權限。

### 網站管理者：一次設定

1. 保留原 Google Cloud 的 Drive API 與「網頁應用程式」OAuth 用戶端。確認已授權的 JavaScript 來源包含 `https://lihe-source.github.io`。本版使用 Google 登入彈窗，交換授權碼的 redirect_uri 也是這個來源；用戶端的重新導向 URI 可保留相同值。不含 /PWA-Cloud/，也不是 Worker 網址。應用程式沿用 openid、email、profile 與完整 Google Drive 權限。
2. 用文字編輯器開啟 `wrangler.toml`，將 GOOGLE_CLIENT_ID 的佔位文字換成相同用戶端的公開 ID。APP_ORIGIN 預設為上述來源。登入服務僅接受這組來源與用戶端。只使用自己管理的服務。
3. 使用已安裝 Node.js LTS 與 npm 的電腦，於解壓後有 wrangler.toml 的資料夾開啟終端機，用自己的 Cloudflare 帳號依序執行：

```sh
npx wrangler@4 login
npx wrangler@4 deploy
npx wrangler@4 secret put GOOGLE_CLIENT_SECRET
```

最後一個指令提示輸入時，才貼入同一個 Google Web Client 的 **Client Secret**。不得把密鑰寫進 config.js、wrangler.toml、GitHub 或手機畫面。部署會建立名為 drivedock-login 的 Worker 和 SESSIONS 儲存空間。若帳號已有其他同名 Worker，請先修改 toml 的 name 再執行。

4. 將部署輸出的完整 Worker 網址填入 `config.js`，例如 `AUTH_SERVICE: "https://drivedock-login.你的子網域.workers.dev",`，請替換整個範例為真實 HTTPS 網址，不加 /session 等路徑。前端 GOOGLE_CLIENT_ID 可預填同一個公開 ID 或在 App 貼上。**先填好再發布前端**，避免已安裝的 PWA 保留舊的 config.js 快取。
5. 依下節發布前端。在手機上用平常的入口開啟；若從主畫面啟動，就在該 App 內完成首次授權。至「設定 → 開啟時自動登入 Google」（預設開啟），舊版仍有有效授權時按「啟用自動續期」，其他情況使用 Google 登入。確認開關下方顯示「此裝置已啟用自動續期。」再關閉重開測試。另一台裝置、瀏覽器或獨立儲存空間須分別授權。

### 連線與排除

- 啟動、切回前景、恢復網路時檢查連線。使用中約在到期前 90 秒嘗試續期。若暫時離線，保留裝置連線並稍後重試。雲端檔案仍直接由瀏覽器與 Drive 傳輸。
- Worker 儲存 Google 核發的續期憑證與裝置公鑰；裝置使用 IndexedDB 保存不可匯出的私鑰。啟用續期後短效存取權杖僅存於記憶體。裝置綁定自授權起最長 30 天，Google 也可能提早終止。外部使用者且同意畫面仍為「測試中」的專案，Drive 續期憑證通常只有 7 天。
- 主動登出或關閉開關會停用這台裝置的自動登入，並嘗試刪除服務端紀錄；離線登出時本機仍會清除金鑰，遠端未刪的紀錄到期會清除。關閉開關後當前已登入的頁面仍可用到授權到期。共用手機請使用「登出」。
- 出現「Google 未提供續期權限」時，本次有效授權仍可使用。先在設定重新啟用續期；若仍無法取得，可至 [Google 帳戶的第三方連結](https://myaccount.google.com/connections) 移除這個應用程式的存取權再登入。移除前請留意，其他使用這個授權的裝置也可能需要重新登入。
- 若看見「此網站未設定續期服務」，檢查 config.js 是否已填好並更新 PWA。服務暫時無法使用時，檢查 Worker 密鑰、APP_ORIGIN、Client ID 與手機時間。瀏覽器無法保存網站資料、清除網站儲存空間或 Google 撤銷授權時，需重新授權。
- 技術參考：[Google 授權碼模式](https://developers.google.com/identity/oauth2/web/guides/use-code-model)、[Google 純前端授權](https://developers.google.com/identity/oauth2/web/guides/use-token-model)、[Google 憑證期限](https://developers.google.com/identity/protocols/oauth2#expiration)、[Cloudflare Durable Objects](https://developers.cloudflare.com/durable-objects/get-started/)。

## 啟用與升級

1. 解壓縮後，將與 index.html 同層的前端檔案（含 .nojekyll，排除 login-worker.mjs、wrangler.toml、README.md 和本機產生的隱藏目錄）放入原網站的發布根目錄。請維持 /PWA-Cloud/ 路徑，勿將外層版本資料夾一同放入網站。此版本以 https://lihe-source.github.io/PWA-Cloud/ 為既有網站路徑。ZIP 本身不會更動線上網站。
2. 原本若有自行填寫 config.js 的公開預設值，更新時僅帶入對應的 Client ID、Folder ID 和名稱。保留新版版本資訊。原裝置同來源、同瀏覽器儲存的設定會優先使用。請用 HTTPS 網址開啟，勿直接雙擊 index.html。
3. 首次使用：在 Google Cloud 專案啟用 Drive API，選用「網頁應用程式」OAuth 用戶端。進入「設定 → Google Drive 連線設定」，複製畫面顯示的 JavaScript 來源到相同用戶端的「已授權的 JavaScript 來源」。例如 https://lihe-source.github.io，不加 /PWA-Cloud/、結尾斜線或 #files。這個值應與登入頁的協定、主機及連接埠一致。
4. 將公開的 Web Client ID（結尾為 .apps.googleusercontent.com）及資料夾網址或 ID 貼進兩個欄位，按「儲存設定並登入」。不用匯入 JSON，請勿輸入密碼或用戶端密鑰。設定後可複製資料夾 ID。沿用原網站與 Google Cloud 專案、同一 Client ID、同一資料夾、具備存取權的帳戶，以查看原有資料。輸入名稱時，若找不到對應資料夾會建立一個新的資料夾。
5. 手機和電腦需各自連接一次，純前端模式在開啟自動登入時會保留本機設定、帳戶提示及尚有效的短效授權。帳戶授權不會透過 ZIP 或其他裝置傳送。回到前景會依資料新鮮度再同步；也可點重新整理。若出現 401 / no registered origin，請確認上一步登記的是相同 Web Client ID 的 JavaScript 來源，並等候設定生效。

## 其他功能與操作

- 手機：固定頁首與底部導覽。檔案清單用兩行呈現，長檔名保留副檔名。電腦：可拖放、按欄名排序、拖曳欄位調整順序。平板或窄視窗會收合部分欄位。設定與工具列可切換深淺色。
- 上傳：點「上傳檔案」或「選擇檔案」，選好後可增減，再按「開始上傳」。每批最多 20 個、單檔 500 MB。重複、空檔及超限項目會列出原因。傳輸時可收合並點下方進度回到佇列；中斷後可在同一頁重試，系統會先查詢上傳位置，略過已成功項目。佇列存於當次頁面，若關閉、強制重載或手機停止該頁面，需重新選取未完成項目。
- 下載：一般檔案點檔名或向下箭頭。相片、備註附件使用下載鍵。取得內容後由瀏覽器儲存，不開啟 Google Drive 頁面。進度列可取消、重試。網頁顯示「已送出下載」代表已交給瀏覽器；若未跳出儲存提示，20 秒內可按「再儲存」。若裝置顯示預覽或分享選單，可選「儲存到檔案」。同時下載多個項目請用「選取 → 打包 ZIP」。大型下載與打包需要足夠的裝置記憶體及空間。
- 登入過期：需重新授權時，請沿用同一帳戶與資料夾。若伺服器回覆 401，點下載通知中的「登入」後接續。若帳戶改變，會清除先前的暫存清單與待處理動作。
- 清單：以原有雲匣 appProperties 標記讀取此應用程式管理的檔案、相片與備註，不會列出整個 Google Drive 或任意放入資料夾的其他檔案。使用搜尋或類型篩選可快速定位；桌面按 / 聚焦搜尋框。每次先顯示 50 個檔案、36 張相片或 25 則備註。備註統計以載入的內容為準。
- 多選：全選涵蓋目前符合搜尋或篩選的檔案，含尚未展開的列。變更篩選時清除選取。刪除前會確認數量，每批最多 200 個；無權移除或失敗的項目會保留勾選。備註變更會先儲存成功再移除其舊附件。
- 更新：「設定 → 版本與更新」可看目前版本、最新版本及手動檢查。預設啟動時自動檢查並套用；編輯、排隊或傳輸中會延後更新。離線快取只儲存程式與圖示；同步、登入和檔案傳輸需要網路。
- 發布新版時請一次更新 version.json、sw.js、app.js、index.html、styles.css 版本標記與 config.js 版本資訊。若已部署但畫面仍舊，可在設定內按「檢查更新」；必要時關閉該站的其他分頁與已安裝的 PWA 再開啟。

## 驗證範圍

V3.4.0 在 Chromium 模擬手機畫面測試有效授權、首次登入後重開、自動續期、網路恢復、401 重試、帳戶不符、撤銷授權、登出與關閉自動登入。使用本機 Worker 執行環境測試授權碼交換、裝置續期與登出，並完成 Wrangler 打包檢查。Google 授權及 Drive 回應為模擬資料，尚未使用實際 Google 帳戶、正式 Cloudflare 服務或實體 iPhone / Android 驗證。
