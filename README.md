# 漢堡的投資思考

從 Sites 第二版原始碼完整複製，保留原配色、字型、插圖、響應式版面與 26 項原測試。原始 Sites commit：`c661cd08559923291f5ef3dcedb4b54d921078e2`。未修改原 Sites、慢慢自由、Drive 或 Kronos。

正式網址：https://laibh82519.github.io/hamburger-investment-notes/

公開資料只由 https://laibh82519.github.io/hamburger-retirement-journal/data/live.json 唯讀取得。此資料是兩次有效庫存之間的**持股淨變動**，不是逐筆成交。

## 日常使用

晚上在 ChatGPT 提供真實操作想法，整理成正常模式或簡易模式；逐項看過 AI 複盤與小結，再明確確認待發布內容。簡易模式 thought 留白，review 仍須為真正的已確認複盤。程式不產生任何複盤、想法或小結，不呼叫 AI API。

草稿只存一個 GitHub Actions repository secret `PENDING_NOTE`（47,000 UTF-8 bytes 以內）。每次提交覆寫同一欄，不建私人資料庫。勿用 Issue、PR、workflow inputs、git 或前端管理頁交稿。

目前已啟用每日條件式發布；待發布槽位為 `null`，沒有草稿就不刊文。

完整格式與提交方式見 [草稿及安全說明](documentation/DRAFTS.md)。排程、安全界線與費用依據見 [運作說明](documentation/OPERATIONS.md)，驗收狀態見 [驗證報告](documentation/VERIFICATION.md)。

## 開發與部署

需要 Node.js 20+，無 npm 依賴。

```sh
node --test tests/*.test.mjs
node scripts/package.mjs
python3 -m http.server 4176 --bind 127.0.0.1 --directory docs
```

`dist/` 為來源；`docs/` 只含七個公開檔案，GitHub Pages 以 main /docs 發布。`documentation/` 是維護文件，不會部署。原版的離線 `scripts/stage.mjs` 予以保留供原始碼追溯；雲端路徑只執行 `automation/publish.mjs`，不要用舊 stage release 直接發布。

`Conditional publication` 工作流程在 `PUBLICATION_ENABLED` **精確為 `true`** 時才啟用日常發布；通過 Secret 隔離、無草稿與費用保護驗收後啟用，狀態詳見驗證報告。手動 acceptance 只跑合成測試及重新建置目前公開檔案，完全不讀私人草稿。Verify 對 PR 只讀且沒有 secrets。

正式內容發布後會出現在公開 Git 歷史。沒有歷史文章頁或歷史資料庫；公開 Git 歷史與 GitHub 的備份／保留行為不等於可刪除的私人儲存。Secret 消耗後不另存副本；舊值雖仍在單一 Secret 槽位，重複／過期檢查讓它失效，下次覆寫即可。不要把已發布資訊當成可撤回的秘密。

## 兩站聯合交易週期修正

新正式草稿必須填 `cycleDate`；`publishOn` 改為最早發布日，延遲補發保持原週期。新來源需要完整 trading 契約，舊 JSON 僅可閱讀。完整最新規則見 [聯合稽核](documentation/JOINT_CYCLE_AUDIT.md)，優先於舊版到隔天過期的敘述。四次原排程不變；不生成文章、不讀 Drive、不呼叫 AI。
