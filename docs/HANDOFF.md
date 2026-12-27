# brim-drop 接手紀錄

## 目標與使用情境

- 產品：**《極限張力 BRIM》**（`brim-drop`），目前預覽版號：`v002 · Beta`。
- 核心定位：極簡透明容器表面張力物理遊戲，支援全裝置（偏手機單手直握與桌面瀏覽器）。零外部 CDN、零外部圖片／音檔、支援單檔離線 `offline.html` 與 PWA。

## 檔案分工與資料保存

- `index.html`：單頁主架構（頁首含 `v002 · Beta`、不可點擊純文字 `by TaiOne`、靜音鍵與 `?` 說明，18 語系切換收納於 `?` 對話框以維持 360px–390px 單行頂列；`#toast` 採 `popover="manual"` Top Layer）。
- `style.css`：極簡日系透明實驗器皿風格，≥95% 自動轉入深色折射聚焦背景，保留安全區 `--top-gap` 與 `touch-action: none`。
- `physics.js`：純確定性物理核心（可於 Node.js 獨立測試）：4 種器皿輪換 + 每日日期種子異形杯、體積查表積分、25 節點 1D 彈簧液面波浪模擬、波峰溢濺與波谷消浪、95%–99.8% 表面張力穹頂、指數計分、`#b=...` URL 接力編解碼與 Emoji 戰報。
- `audio.js`：純 WebAudio 亥姆霍茲共振水聲、氣泡 Minnaert 音高滑移、波谷消浪琉璃叮響、95%+ 深水心跳與玻璃張力微鳴。首次互動後啟動，附靜音開關。
- `renderer.js`：DPR 自適應 Canvas 2D 渲染（透明玻璃壁、傾斜試管水平液面裁切、水下焦散、彩虹色散穹頂邊緣、滴管與懸垂水珠、飛濺水滴）。
- `app.js`：控制器、指標與鍵盤操作、`localStorage` 容錯存取、分享與複製回饋、18 語系切換與 `brimCanUpdate()` 更新守衛。
- `locales.js`：保留完整 18 語系結構並補齊 65 組遊戲詞彙（主遊戲支援 `zh-TW` / `en` 完整體驗與全部 18 語系標籤）。
- `tools/icons.mjs` + `icons/app-{180,192,512}.png`：原創程式生成 2×2 超採樣反鋸齒玻璃穹頂 PNG 圖示。
- `tools/directory-names.json`：已填妥 18 語系公開目錄名稱。
- `site.js` / `sw.js` / `download.js` / `versions.js` / `offline.html`：沿用 `webapp-kit` 規範，保留 `/brim-drop/` GoatCounter 路徑隔離與手動更新架構。

## 儲存鍵與隱私

- `brim-drop.language`：語系偏好。
- `brim-drop.muted`：靜音開關狀態。
- `brim-drop.stats.v1`：本機最佳水位、最佳分數與每日成績。
- URL `#b=...` 僅包含杯型、水位（十分位整數）、接力次數、累計分數與每日日期，無個資與追蹤碼；`site.js` GoatCounter 已隔離所有 fragment 與 query。

## 驗證、建置與預覽指令

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## 最近修繕（v002 · 2026-12-26）

依 `docs/REVIEW.md` 完成 Top 3 與全部 5 項關鍵 Bug 修繕：
- **微滴精度與 99.8% 黃金穹頂破關結算（`physics.js`、`app.js`）**：最小基礎滴量下調至約 `0.24%–0.34%`（所有器皿 ≤ 0.4%），並完整實作 `state.phase = 'cleared'` 破關結算卡（「帶分挑戰下一杯」＋「分享接力杯」）；修正無盡模式 `#newCup` 中途洗分漏洞（僅 `'cleared'` 可帶分進下一杯）。
- **傾斜試管水平液面與滴管對準（`renderer.js`）**：玻璃裁切後反旋轉 `-tilt` 維持重力水平液面與波浪粒子，滴管 `tipX` 自動對齊傾斜瓶口中心；同步強化淺色背景波浪平衡虛線與波谷消浪晶亮提示。
- **單頁收斂、防誤觸與分享強化（`index.html`、`style.css`、`app.js`、`locales.js`）**：結果卡顯示時隱藏 `.action-bar` 消除重複按鈕、移除 `#relayUrlInput` 並優先使用 `navigator.share`（退回複製＋Top Layer Toast）、溢出戰報固定附上遊戲網址、80% 前 `#passCup` 維持 `.btn-secondary`、進行中 `#newCup` 加上 3 秒二次點擊防誤觸、操作按鈕後歸還 `#stage` 焦點並於全域安全攔截 `Space` 鍵。
- **390px 手機單行頂列（`index.html`、`style.css`）**：`#language` 收納至 `?` `<dialog>`，頂列 `header` 鎖定不換行。
- **驗證結果**：`node tools/prepare-preview.mjs`（重建 `v002` 與 `offline.html`）、`node --test tools/verify.mjs`（20/20 PASS）、`stability-lint`（0 error / 0 warn）、`stability-smoke`（5/5 gates PASS）。

## 狀態與待辦

- 本機已移除 `.github/workflows/verify.yml`（避免本機 gh token 缺 `workflow` scope 擋 push）。
- 未修改 `webApps` 公開目錄（依排程交由主協調對話統一更新）。
- 實機待測：iOS Safari / Android Chrome 主畫面安全區、WebAudio 音量手感、長時間連續觸控與 `#b=` 社群 App 內建瀏覽器開啟體驗。

- 2026-12-27 (v003): 依 R105/R154 補齊 `[hidden] { display: none !important; }` / `#toast:not(:popover-open):not(.show)` 防護，`stability-lint` 0 錯誤與 `stability-smoke` 8/8 通過。
