# Dr. 有光 自我驗光

手機上的裸眼屈光篩檢。估計每隻眼的近視或遠視、散光與軸、老花加入度，用台灣習慣的「度」（屈光度 × 100）和 SPH / CYL / AXIS 一起顯示。

這不是處方，不能拿去配眼鏡。資料只存在這支手機的 localStorage，沒有帳號，也沒有後端。

## 本地執行

```bash
npm install
npm test
npm run dev
```

開發網址是 `http://localhost:5173`。前置鏡頭需要 HTTPS 或 localhost。

```bash
npm run build
npm run preview
```

`dist/` 是靜態檔，用任何靜態空間即可。路由是 hash，不必設定 SPA rewrite。

## 部署

建置後上傳 `dist/`：

- Cloudflare Pages：建置指令 `npm run build`，輸出目錄 `dist`
- Netlify：同上
- GitHub Pages：上傳 `dist`，或把 `base` 設成儲存庫路徑後再建置

鏡頭測距會在使用者按下「前置鏡頭」時才下載約 13 MB 的臉部模型與 WASM，檔案跟網站放在一起，不會把度數送到別處。網站本身必須是 HTTPS，iPhone Safari 才開得了相機。

## 測什麼

1. 用健保卡、身分證或信用卡的短邊（53.98 mm）校正螢幕。
2. 用捲尺在固定距離校正前置鏡頭的虹膜大小，之後用虹膜估計距離；也可以每次手動輸入公分。
3. 每眼看鐘面選散光方向，再沿兩個主方向各做三次遠點，取中位數。
4. 近點三次，估計看 40 公分（可改）的老花加入度。
5. 輔助：視力（E / 蘭氏 C）、紅綠測試、方格表、自製色點。

度數會四捨五入到 25 度，並給估計範圍。已知限制寫在 App 的「準確度與測法」。
