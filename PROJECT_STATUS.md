# SafeTube 專案狀態與交接

最後更新日期為 2026-11-28（台灣時間）。

| 項目 | 狀態 |
| --- | --- |
| 名稱與用途 | SafeTube 小家影音館，供兒少安置機構 7–12 歲共用平板瀏覽審核過的影片，並提出許願。 |
| GitHub Repository | [milkpufftw-arch/SafeTube](https://github.com/milkpufftw-arch/SafeTube) |
| 開發版本 | 初版開發快照，尚無正式版本標籤。 |
| 本階段開發分支 | `codex/project-management-handoff`。已推送並核對遠端 SHA，也是首次推送後 GitHub 回報的預設分支。可用 `git ls-remote --symref origin` 查目前遠端分支與 SHA。 |
| `main` 起點 | 經擁有者確認，已推送並核對初版程式提交 `9d23c5131f3f63c68096eb474dc9f476bc20e86c`。 |
| 技術架構 | Google Sheets A–H 欄、綁定試算表的 Apps Script、單檔 HTML/CSS/JavaScript、YouTube IFrame Player API 和 oEmbed。 |
| 正式部署 | 尚未確認有正式網站或正式 Apps Script 部署。本專案沒有已驗證的正式網址。 |

## 已完成與進行中

- 已完成初版試算表初始化、嚴格白名單與 Video ID 解析、待審許願、工作人員快速上架、同影片查重及 oEmbed 失敗時的預設值。許願人與交接欄位不會出現在公開 API。
- 已完成繁中觸控版面、初次清單洗牌、分類與分齡篩選、標題及頻道搜尋、沙盒播放、播完與錯誤處理、休息計時與工作人員解鎖。
- 已完成部署與平板鎖定手冊，以及本輪管理、保存與交接文件。初版三個檔案納入保存範圍，功能與部署設定維持原樣。
- 交接分支與 `main` 起點均已保存。交接文件可對 `main` 建立 PR。此次雲端網路拒絕 `api.github.com` 請求，PR 尚待建立與審閱。[GitHub 比較與建立 PR](https://github.com/milkpufftw-arch/SafeTube/compare/main...codex/project-management-handoff?expand=1)

若接手環境無法以 `main` 開啟，請使用 `git clone --branch codex/project-management-handoff https://github.com/milkpufftw-arch/SafeTube.git` 取得交接版本。若在 Codex 選擇儲存庫分支，先選已查證存在的遠端分支。

## 外部服務與設定

| 服務 | 串接方式 |
| --- | --- |
| Google Sheets | 以機構管理的試算表為資料來源。執行 `setupSheet` 建立「影片白名單」及下拉選單，試算表 ID 由 Apps Script 的 Script Properties 保存。 |
| Apps Script | `/exec` 提供公開清單與許願端點。工作人員快速上架驗證 `Code.gs` 頂部設定的密碼。前端 POST 表單資料可避免小名與密碼出現在請求網址。 |
| YouTube | 後端使用公開 oEmbed 取得標題與頻道。前端載入 IFrame API，以核准 ID 建立隱私加強模式嵌入並載入縮圖。 |
| 靜態網站 | `index.html` 可透過 GitHub Pages 或 Netlify 以 HTTPS 提供。是否開啟託管及發布由機構決定。 |

執行時不使用環境變數，無需 `.env.example`。需要的部署設定為 `ADMIN_PIN`、`API_URL`、`SITE_NAME`、`THEME_COLOR` 與 `TIMER_UNLOCK_PIN`。保存時使用空白或示範值。正式上架密碼及試算表資料只留在機構管控的服務。

## 安裝、測試與部署

- 專案沒有套件或編譯步驟。安裝依 README.md 和 [部署手冊](兒少安置機構快速部署與平板鎖定手冊.md) 建立測試試算表及 Apps Script，再開啟 HTTPS 測試站。
- 語法檢查指令見 README.md。功能驗收以部署手冊第 6 節為基準，包含審核、查重、兩種分齡、播放器與休息畫面。使用合成測試資料。
- 初版曾通過 Apps Script 模擬及 Chromium 操作測試，涵蓋試算表初始化、權限分流與查重、跨來源重新導向、分齡與搜尋、播完與錯誤清理及計時。測試工具當時位於工作環境暫存區，儲存庫尚無自動化測試指令或 CI。
- 真實 Apps Script 匿名發布、YouTube 播放及實體 iPad／Android 橫直向尚待驗收。

## 已知問題與限制

- 免費 YouTube 嵌入可能出現廣告。部分影片會禁止嵌入，或因來源資訊與網路管制出錯。模擬測試可驗證收到 `ENDED` 事件後的清理流程，實機結果仍待驗收。
- 播放器限制 iframe 互動，館內目前有播放與暫停操作。裝置層級瀏覽範圍由機構的平板設定控制。網址分齡及計時可透過變更網址或分頁避開，前端解鎖值可由原始碼看到。
- 匿名部署可收到外部許願，仍須維持人工審核。試算表、發布配額與機構帳號政策也會影響使用。

## 最近成果與下一階段

最近一次重要成果為確認初版應用已保存於 `main`，並在開發分支保留適用於後續任務的分支、測試、提交、推送驗證、交接及備份規範。下一步是建立交接文件的 PR，交由擁有者審閱。

下一階段優先於獨立測試環境驗證匿名 Apps Script、實際 YouTube 播放與實體平板限制。依驗收結果處理發現的相容性問題，再由機構決定正式發布。後續可把模擬測試整理為儲存庫內的可重跑測試，以便不同環境接續。
