# 最終驗收報告

驗收日期：2026-12-27（台灣時間）。

正式網址：https://laibh82519.github.io/hamburger-investment-notes/

Repository：https://github.com/laibh82519/hamburger-investment-notes

## 遷移與部署

取得 Sites 第二版完整原始碼，原始 commit `c661cd08559923291f5ef3dcedb4b54d921078e2`。首頁 HTML、CSS、插圖及原正式 confirmed.json 逐位元相同；既有 26 項測試檔也逐位元相同。只為發布安全與失敗保留需求補強核對／前端程式，沒有重新設計。

保留原配色、字型、插圖、手機／桌面響應式版面、個股與異動資訊、我的想法、AI 複盤、小結與返回慢慢自由連結。實測桌面 1280px、手機 390px，插圖載入正常且沒有水平溢出。正常模式呈現雙欄／單欄；簡易模式保留空白 thought 與 AI review。

GitHub Pages main /docs 已成功部署，六個可讀公開檔案逐一與本機比對一致。`.nojekyll` 為第七個白名單檔案。資料來源目前無股數異動，故 confirmed.json 仍為 `null`，沒有發布合成文章或捏造真實想法。

## 自動測試及雲端實測

**63 項通過、0 失敗**（原有 26 + 新增 37），本機與 GitHub 標準 Ubuntu runner 均通過。

- 最終程式 commit：`cbd2353e0a5a0cc7b9d14ef1ba0e574a526b3727`。
- Verify：https://github.com/laibh82519/hamburger-investment-notes/actions/runs/52102003773
- 無草稿雲端驗收：https://github.com/laibh82519/hamburger-investment-notes/actions/runs/52102041391
- Pages 部署：https://github.com/laibh82519/hamburger-investment-notes/actions/runs/52102001920
- Secret 拒絕驗收：https://github.com/laibh82519/hamburger-investment-notes/actions/runs/52101453997 （刻意提供 confirmed=false，預期工作流程失敗以停止發布；不是未修復的測試失敗）。

無草稿雲端驗收實際執行私人槽位讀取、來源讀取與核對，回報「沒有已確認草稿，保留正式內容」。正式檔案包裝與 git commit 步驟均跳過，公開版本一致故沒有再要求建置。

| 使用者驗收情境 | 結果與範圍 |
|---|---|
| 1 正常模式 | 自動測試 + 本機合成資料畫面通過 |
| 2 簡易模式 | thought 留白、保留 review 與小結通過 |
| 3 手機／桌面 | 390px／1280px 實際瀏覽器通過 |
| 4 台美股同時異動 | 合成資料完整匹配與漏列拒絕通過 |
| 5 僅台股 | 通過 |
| 6 僅美股 | 通過 |
| 7 台灣週六／美股週五 | 通過，排程不按週末跳過 |
| 8 休市及無異動 | 按來源 empty/baseline 停止，不推測日曆 |
| 9 更新延遲 | 舊 release 等待、新資料放行；公開部署落後單次重試通過 |
| 10 更新失敗 | 保留正式檔通過；前端保留上一份已核准來源快照 |
| 11 重複發布 | 相同 release 與不同 release 的相同異動均拒絕 |
| 12 代號／名稱／股數／日期 | 錯配、方向、小數精度、from/to 區間拒絕通過 |
| 13 私人草稿隔離 | 實際 Secret 提交與拒絕通過；未進原始碼或部署 |
| 14 憑證及日誌 | 測試標記未洩漏、token 遮罩、來源與正式包掃描無憑證 |
| 15 07:00 前 | 06:59:59 拒絕、07:00 放行通過 |
| 16 無草稿 | 真實 GitHub Secret `null`、真實來源、雲端成功且無發布 |
| 17 Pages 與網址 | 正式 HTTP 200、資產相符、原生 Pages build 成功 |
| 18 Mac 關機獨立運作 | GitHub 雲端 Ubuntu 實際執行，沒有 localhost、Mac 檔案或 Mac runner 依賴；未實際將使用中的 Mac 關機 |

## 私人資料與權限

`PENDING_NOTE` 是單一 repository Secret，UTF-8 47,000 bytes 上限。驗收只用非個人測試標記，未讀取或提交任何真實私人草稿。測試標記未出現在雲端日誌；完成 GitHub 再驗證後槽位已覆寫成 JSON `null`。無草稿雲端成功證明不再殘留原測試值。

公開網站的 `/PENDING_NOTE`、`/.private/pending.json`、`/automation/publish.mjs` 均為 404。只部署七個白名單檔案，未使用前端密碼或 CSS 隱藏私人資料。GitHub 原生部署 artifacts 只含公開站點，不接收未核准草稿。Secret 不依賴 GitHub 結構化秘密遮罩來保密：程式不輸出草稿、例外內容或來源回應。實際日誌檢查亦未發現標記。

唯讀確認目前 0 位協作者，只有擁有者能貢獻至此 repo；有寫入權的人日後仍可修改 workflow 讀出 Secret，故不要加入不信任的寫入者。Verify 是 contents:read、無 secrets。發布為此 repo 的 contents:write + pages:write，其餘權限 none，不新增 PAT、Google OAuth 或帳號層權限。

## 費用與排程啟用

唯讀確認 GitHub Free，帳號既有 Actions／Packages 的 US$0 預算皆顯示 Usage blocked。沒有修改預算、付款方式或其他帳號付費設定。公開 repo 的標準 Ubuntu runner 免費且不扣 Kronos 私人專案的 included compute。GitHub 原生 Pages 仍產生約 62 KB、保留一天的部署 artifact，因此會共用儲存池；零新增費用依賴既有 US$0 超額阻擋持續有效，免費儲存不足時可能停止部署。

`Conditional publication` 為 active，`PUBLICATION_ENABLED=true`；已完成無草稿驗收，正式啟用條件式自動發布。目前槽位為 `null`，所以排程會安全檢查並保持現況，不會自行生成內容。

UTC `0,25 23 * * *`、`25 0,2 * * *`，相當於台灣每日 07:00、07:25、08:25、10:25。每日四次有限檢查，各 job 最長 5 分鐘、單次來源請求最長 9 秒，沒有無限輪詢。來源有資料且與已確認草稿完整一致才發布。超過當日 publishOn 不補發；週六仍執行。GitHub 排程可能延遲／遺漏，長期無活動可能停用，需要留意 GitHub 通知。

估算每月最多 120 次條件檢查，約 24–120 runner 分鐘（設定逾時上限 600 分鐘，另加實際有文章時 Pages 建置），預估新增費用 US$0。自動發布的 AI／Codex／付費 API 使用量為 0。本次建置以及日後本人與 ChatGPT 整理複盤的對話，仍使用當時方案的對話額度。

## 使用方式與限制

每晚在 ChatGPT 提供真實想法或指定簡易模式；審閱 AI 複盤及小結、確認後產出固定 JSON，覆寫同一 PENDING_NOTE Secret。新對話提供 repo URL 和 DRAFTS.md 說明；有電腦操作工具及 GitHub 登入時可代填正式 UI，否則本人貼上 JSON。GitHub 連接器沒有設定 Secret 的工具，不能保證任何 ChatGPT 新對話都可直接提交，也不能讀回舊 Secret 草稿。GitHub 可能要求本人重新驗證，驗收中已實際發生一次。

尚未出現真實新持股異動與真實已確認複盤，因此「第一篇真實文章」仍待日後來源與草稿出現。所有正向交易配對測試採合成資料，未冒充已完成真實交易文章發布。無歷史資料庫，以目前正式版本、日期及指紋判重；不能宣稱有永久跨所有歷史版本的判重清單。已發布內容會留在公開 Git 歷史，不能視為可撤回秘密。

確認本次沒有修改原 Sites、慢慢自由網站、本機原 repo 或它的 Actions、Google Drive、Kronos；原 repo 工作目錄保持乾淨，HEAD 仍為 `99525c26e2c87849bfa1f27f9d584cc62a0c8453`。新專案只唯讀取得慢慢自由的公開 live.json。

第二階段以 tests/slots.test.mjs 和既有合成測試核對雙槽、人工優先、截止及提交競速。未驗證實際排隊證明、Dot 送稿、正式 Secrets 或線上部署。
