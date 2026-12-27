# 排程、費用與權限

## 四次有限檢查

UTC `0,25 23 * * *` 及 `25 0,2 * * *`，分別是台灣 **07:00、07:25、08:25、10:25**。每天最多四次，不以週末直接跳過。cron 可能延遲、遺漏或被 GitHub 停用，不是準點保證。程式另用 Asia/Taipei 的等效 UTC+8 時間硬性拒絕 07:00 前、以及 publishOn 過期草稿。

公開 repository 長期沒有活動時 GitHub 可能停用排程（官方規則目前為 60 天）；留意 GitHub Actions 通知及頁面狀態。超過備援檢查時間才出現資料，當日可手動執行 acceptance=false；到隔天不得沿用過期草稿，需重新確認。

沒有 confirmed 草稿就不生成文章。無異動、baseline、待確認、錯配或來源失敗均不更新正式檔。更換 releaseId 但重複淨異動也會拒絕。用目前正式內容中的版本與事件指紋判重，未建立歷史庫；來源若惡意重播非常久以前的同日資料，沒有永久歷史清單就不能證明曾否發布，仍以已確認草稿與日期限制阻擋日常錯配。

## 發布

公開源 main /docs，白名單七個檔案；不使用 upload-artifact、upload-pages-artifact 或 Actions cache。程式將放行後公開資料同步至 dist/confirmed.json 和 docs/confirmed.json，commit 只含這兩檔，以自動短效 GITHUB_TOKEN 推送，再呼叫 Pages build API。沒有 PAT 或長效金鑰。若 API 失敗，保留上一個已部署網頁，手動 acceptance 可重新要求目前公開檔案建置；須看公開 confirmed.json／網站確認完成，不把 commit 成功當作 Pages 上線成功。

既有前端配對功能保留，增加來源失敗／新來源尚未配對時顯示上一份正式複盤，避免誤套新異動。來源快照只保存那次已核准的公開異動。

## 最小權限

Verify: contents:read。發布 job: contents:write（只提交本 repo 公開正式檔）、pages:write（要求本 repo 的 Pages build）；其他權限 none。不接 PR 的 Secret，不使用 pull_request_target，不在私人 repo 執行，不改 workflow 的帳號預設權限。所有 jobs 使用 ubuntu-latest 標準 runner，checkout 固定完整 commit SHA。

工作流程與來源程式只寫入此新專案。沒有 Drive、Kronos 或慢慢自由的寫入端點與憑證。

## 費用依據

GitHub Free 支援公開 repository 的 Pages。公開 repository 的標準 hosted runner 免費，獨立於私人 repository／cloud sandbox 的共用 included compute。大型 runner 仍可能收費，本專案未使用。官方依據：

- https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages
- https://docs.github.com/en/billing/concepts/product-billing/github-actions
- https://docs.github.com/en/actions/reference/workflows-and-actions/workflow-syntax
- https://docs.github.com/en/rest/pages/pages#request-a-github-pages-build
- https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule
- https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-secrets

不新增 Actions artifacts 或 cache，因此沒有此專案的額外儲存池計費項。GitHub 原生 branch Pages 建置可能顯示平台產生的 Pages 部署項目，並非本 workflow 自行上傳的 Actions artifact；驗收會檢查新 repo artifact API。沒有調整帳號付款設定，未使用付費 AI API。

估算啟用後 30 天最多 120 次條件檢查。每次約 0.2–1 分鐘，約 24–120 runner 分鐘，timeout 絕對上限 600 分鐘；加上有文章時原生 Pages 建置（通常每日最多一次）。以標準公開 runner 與免費 Pages 規則計算新增費用 US$0，不扣 Kronos 私人運算額度。實際使用須由運行後統計，這是規劃估算。未啟用時沒有日常發布 job 的 runner 使用。
