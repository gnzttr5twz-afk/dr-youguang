# Dr. 有光 醫美注射規劃

診所內部使用的諮詢工具。醫師與客戶當面討論注射部位、參考劑量，並看一張標明「模擬示意，非實際結果」的前後對照。照片預設只在瀏覽器裡處理。

## 流程

1. 勾選同意後，拍攝或上傳正面、側面。iPhone / iPad 可用相機。
2. 瀏覽器內用 MediaPipe Face Landmarker 偵測特徵點，估算三庭、五眼、對稱，以及側面 E-line（Ricketts）與下巴投影。
3. 六區可一鍵開關：額頭・眉間・魚尾紋（肉毒）、淚溝・法令紋、蘋果肌・太陽穴、鼻子、嘴唇、下巴・下顎線・嚼肌。
4. 注射點可拖移、新增、刪除，並改劑量。總量會分成玻尿酸 cc、肉毒單位、膠原蛋白刺激劑瓶數。
5. 本地模擬不需要 API 金鑰。可選的雲端高品質模擬才會把照片送到伺服器。
6. 匯出一頁 PNG 或 PDF 諮詢摘要。

側面若自動特徵對不上照片，請依提示依序點鼻尖、上唇、下唇、下巴。點可以再拖。

## 規則表

預設劑量、層次提示與錨點在 [`src/config/injectionRules.ts`](src/config/injectionRules.ts)。  
畫面上的「規則」可改區間，並匯出 / 匯入 JSON；那些調整只存在這台裝置。

這些數字是常見討論區間，不是處方。鼻部填充有血管風險提示。嚼肌劑量必須觸診確認。

## 開發

需要 Node.js 22。

```bash
npm ci
npm run dev
```

`npm run dev` 會先把 MediaPipe wasm、字型，以及臉部模型放到 `public/`。模型約 4 MB，從 Google 儲存空間下載。

```bash
npm test
npm run build
npm start
```

`npm start` 會在 `PORT`（預設 8787）同時提供靜態檔與 `/api/simulate`。

## 部署

### 只有本地模擬

```bash
npm ci
npm run build
```

把 `dist/` 放到任何靜態網站。不需要 API 金鑰。特徵模型與 wasm 會在建置時放進 `dist/mediapipe/`，瀏覽時不必再連到 Google。

### 要含雲端高品質模擬

用 Node 22 跑同一個服務：

```bash
npm ci
npm run build
IMAGE_PROVIDER=openai IMAGE_API_KEY=你的金鑰 npm start
```

Docker：

```bash
docker build -t dr-youguang .
docker run -p 8787:8787 -e IMAGE_API_KEY=你的金鑰 dr-youguang
```

Render 可用 repo 裡的 `render.yaml`。把 `IMAGE_API_KEY` 設成 secret。

公開網址代表任何有連結的人都能打開這個內部工具。若要限制診所人員，請在主機前面加登入或網路限制。照片仍然不會被這個程式存檔；只有按下雲端模擬時才離開瀏覽器。

## 雲端影像模型

| 項目 | 預設 OpenAI | 改用 Gemini |
| --- | --- | --- |
| `IMAGE_PROVIDER` | `openai` | `gemini` |
| 金鑰 | `IMAGE_API_KEY` 或 `OPENAI_API_KEY` | `IMAGE_API_KEY` 或 `GEMINI_API_KEY` |
| 模型 | `gpt-image-1` | `gemini-2.5-flash-image` |
| 覆寫模型 | `IMAGE_MODEL` | `IMAGE_MODEL` |

沒有金鑰時，`/api/health` 會回 `configured: false`，按鈕會說明要設哪一個變數。本地示意不受影響。

雲端模式會再要一次同意。伺服器不把照片寫進磁碟，並對每個 IP 每小時限制約 12 次。
