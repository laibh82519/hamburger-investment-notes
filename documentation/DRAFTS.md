# 一份私人草稿

`PENDING_NOTE` 是 GitHub 加密保管的單一 Actions Secret。程式僅在受控 main 分支的專用工作流程，以環境變數讀進 Node 記憶體，沒有私人檔案、快取、Artifacts 或除錯輸出。放行後只抽取核准的公開欄位。GitHub repository 寫入者仍能修改 workflow 讀取 Secret，因此安全前提是只有信任的管理者具寫入權限，GitHub 帳號與裝置本身安全。這不是對 repository 管理者保密的保險箱。

GitHub 官方提醒結構化秘密未必會完整自動遮罩；本程式不依賴遮罩，完全不輸出秘密、解析例外或原始 HTTP 回應。不要開啟 shell trace、ACTIONS_STEP_DEBUG 或額外印出環境變數。

## 每晚流程

1. 在 ChatGPT 說明台美股操作、真實理由、交易後庫存日期與預期股數淨變動。簡易模式請直接說「我的想法留白」。
2. ChatGPT 以正常對話協助撰寫中立、批判的 AI 複盤；你審閱內容並明確確認。這段互動使用你當時的 ChatGPT／Codex 方案額度，無法保證對話本身零額度。
3. 產生下列 JSON。`from` 是上次有效庫存日期，`to` 是本次有效庫存日期，並非自行假定成交日。`previousRelease` 是發布前已知來源 releaseId；不同市場可有不同日期。尚不清楚必要資料就不要填猜測值，等待確認。
4. 到本 repository Settings → Secrets and variables → Actions，新建或更新 **PENDING_NOTE**。只貼進 Secret 欄位。每晚覆寫一份。
5. 下一個 publishOn 台灣 07:00 後由雲端檢查，晚於當日仍不匹配就不發；延遲仍需匹配原 cycleDate，不會換配下一個週期。

```json
{
  "schemaVersion": 1,
  "cycleDate": "2026-12-28",
  "confirmed": true,
  "mode": "normal",
  "summaryBy": "本人",
  "summary": "本人已確認的小結",
  "publishOn": "2026-12-29",
  "previousRelease": "提交時已知的舊來源版本",
  "rows": [
    {
      "market": "TW",
      "from": "2026-12-25",
      "to": "2026-12-28",
      "symbol": "TEST",
      "name": "純格式範例，禁止直接發布",
      "kind": "加碼",
      "quantityChange": "1",
      "thought": "本人已確認的想法",
      "review": "經本人審閱的真實 AI 複盤"
    }
  ]
}
```

簡易模式：`mode="simple"`、`thought=""`、`summaryBy="本人"`。不得以模板假裝 AI；沒有 review 會被拒絕。字串股數保留小數精度，加碼／新建倉正數、減碼／清倉負數。所有來源異動須完整列出，不能只交部分標的。

## 跨對話的實際限制

GitHub 連接器目前沒有設定 Actions Secrets 的工具；無法只憑一句「幫我提交」就保證所有新 ChatGPT 對話都能寫入。同一帳號、具電腦操作工具且 GitHub 瀏覽器仍已登入的對話，可透過 GitHub 正式 Secret UI 提交；工具或登入狀態不在時，由本人貼上 JSON 即可。新對話需提供此 repository URL 與上述格式／說明，不假設會自動繼承草稿或前一對話記憶。

不新增 PAT、OAuth app、Google Drive 權限、付費 API 或背景 AI。GitHub Secret 無法讀回，故新對話不能從 GitHub 還原舊草稿。若還沒確認，保持在私人 ChatGPT 對話中；正式確認後才提交單一槽位。

目前尚無真實已確認草稿；驗收使用合成資料，不冒充真實公開複盤。已實際透過 GitHub Secret UI 提交未確認測試標記，雲端安全拒絕，日誌未洩漏標記；完成 GitHub 身分再驗證後，槽位已覆寫為 JSON `null`，代表沒有草稿。正式啟用狀態與無草稿雲端驗收結果以 VERIFICATION.md 為準。清空槽位也可用同樣方式覆寫 `null`，不必建立新 Secret。

新版週期、延遲補發及去重規則以 JOINT_CYCLE_AUDIT.md 為準。previousRelease 保留供追溯；正式放行以完整的 cycleDate、兩市場來源及持股異動指紋配對，不單憑 releaseId 改變就放行。
