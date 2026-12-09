import { frontAnalysis } from "./clinical";
import type { Analysis, AnalysisCard, Landmark } from "../types";

export function analyzeFrontPhoto(landmarks: Landmark[], image: HTMLImageElement): Analysis {
  const analysis = frontAnalysis(landmarks);
  try {
    const extra = measureTexture(image, landmarks);
    analysis.cards.push(...extra.cards);
    Object.assign(analysis.numbers, extra.numbers);
  } catch {
    analysis.cards.push({
      id: "texture-error",
      title: "紋路",
      value: "無法估計",
      detail: "這張照片沒能計算紋路。靜態紋不明顯時，仍請客戶抬眉、皺眉、微笑後再決定上臉肉毒。",
      tone: "info",
    });
  }
  return analysis;
}

function measureTexture(image: HTMLImageElement, landmarks: Landmark[]) {
  const max = 420;
  const scale = max / Math.max(image.naturalWidth, image.naturalHeight);
  const w = Math.max(2, Math.round(image.naturalWidth * scale));
  const h = Math.max(2, Math.round(image.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("canvas");
  ctx.drawImage(image, 0, 0, w, h);
  const pixels = ctx.getImageData(0, 0, w, h).data;
  const faceW = Math.hypot((landmarks[234].x - landmarks[454].x) * w, (landmarks[234].y - landmarks[454].y) * h) || w * 0.4;
  const forehead = midpoint(landmarks[10], landmarks[151] ?? landmarks[10]);
  const glabella = landmarks[9];
  const crowL = offset(landmarks[33], -0.05 * (faceW / w), 0.01);
  const crowR = offset(landmarks[263], 0.05 * (faceW / w), 0.01);
  const foldL = landmarks[205] ?? midpoint(landmarks[2], landmarks[61]);
  const foldR = landmarks[425] ?? midpoint(landmarks[2], landmarks[291]);
  const numbers = {
    foreheadTexture: highpass(pixels, w, h, forehead.x * w, forehead.y * h, faceW * 0.12, faceW * 0.06),
    glabellaTexture: highpass(pixels, w, h, glabella.x * w, glabella.y * h, faceW * 0.06, faceW * 0.05),
    crowTexture: (highpass(pixels, w, h, crowL.x * w, crowL.y * h, faceW * 0.05, faceW * 0.04) + highpass(pixels, w, h, crowR.x * w, crowR.y * h, faceW * 0.05, faceW * 0.04)) / 2,
    foldTexture: (highpass(pixels, w, h, foldL.x * w, foldL.y * h, faceW * 0.045, faceW * 0.06) + highpass(pixels, w, h, foldR.x * w, foldR.y * h, faceW * 0.045, faceW * 0.06)) / 2,
    tearDarkness: tearDarkness(pixels, w, h, landmarks, faceW),
  };
  const cards: AnalysisCard[] = [
    textureCard("forehead-texture", "額頭紋路", numbers.foreheadTexture, "請客戶抬眉確認動態紋。靜態照片只能估計皮膚對比。"),
    textureCard("glabella-texture", "眉間紋路", numbers.glabellaTexture, "請客戶皺眉確認。眉間肉毒的參考點仍會標出，劑量由醫師決定。"),
    textureCard("crows-texture", "魚尾紋路", numbers.crowTexture, "請客戶微笑確認眼角動態紋。"),
    textureCard("fold-texture", "法令紋對比", numbers.foldTexture, "法令紋深度要以視診為準，照片只估計陰影對比。"),
    {
      id: "tear-dark",
      title: "淚溝陰影",
      value: numbers.tearDarkness > 8 ? "偏暗" : "不明顯",
      detail:
        numbers.tearDarkness > 8
          ? `淚溝帶比下方臉頰暗約 ${Math.round(numbers.tearDarkness)}。可討論少量深層填充，注意丁達爾與血管。`
          : "照片上淚溝陰影不明顯，仍可依視診決定是否標記。",
      tone: numbers.tearDarkness > 8 ? "watch" : "info",
    },
  ];
  return { cards, numbers };
}

function textureCard(id: string, title: string, score: number, detail: string): AnalysisCard {
  const visible = score > 0.055;
  return {
    id,
    title,
    value: visible ? "靜態紋較明顯" : "靜態紋不明顯",
    detail,
    tone: visible ? "watch" : "info",
  };
}

function tearDarkness(pixels: Uint8ClampedArray, w: number, h: number, landmarks: Landmark[], faceW: number) {
  const left = landmarks[111] ?? landmarks[145];
  const right = landmarks[340] ?? landmarks[374];
  const samples = [left, right].filter(Boolean).map((point) => {
    const trough = meanLuma(pixels, w, h, point.x * w, point.y * h, faceW * 0.035, faceW * 0.02);
    const cheek = meanLuma(pixels, w, h, point.x * w, (point.y + 0.045) * h, faceW * 0.04, faceW * 0.025);
    return cheek - trough;
  });
  if (!samples.length) return 0;
  return samples.reduce((a, b) => a + b, 0) / samples.length;
}

function highpass(pixels: Uint8ClampedArray, w: number, h: number, cx: number, cy: number, rx: number, ry: number) {
  let acc = 0;
  let count = 0;
  const x0 = Math.max(2, Math.floor(cx - rx));
  const x1 = Math.min(w - 3, Math.ceil(cx + rx));
  const y0 = Math.max(2, Math.floor(cy - ry));
  const y1 = Math.min(h - 3, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      const center = luma(pixels, w, x, y);
      const around = (luma(pixels, w, x - 2, y) + luma(pixels, w, x + 2, y) + luma(pixels, w, x, y - 2) + luma(pixels, w, x, y + 2)) / 4;
      acc += Math.abs(center - around);
      count++;
    }
  }
  return count ? acc / count / 255 : 0;
}

function meanLuma(pixels: Uint8ClampedArray, w: number, h: number, cx: number, cy: number, rx: number, ry: number) {
  let acc = 0;
  let count = 0;
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(w - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(h - 1, Math.ceil(cy + ry));
  for (let y = y0; y <= y1; y += 2) {
    for (let x = x0; x <= x1; x += 2) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      acc += luma(pixels, w, x, y);
      count++;
    }
  }
  return count ? acc / count : 0;
}

function luma(pixels: Uint8ClampedArray, w: number, x: number, y: number) {
  const index = (y * w + x) * 4;
  return pixels[index] * 0.299 + pixels[index + 1] * 0.587 + pixels[index + 2] * 0.114;
}

function midpoint(a: Landmark, b: Landmark) {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}

function offset(point: Landmark, dx: number, dy: number) {
  return { x: point.x + dx, y: point.y + dy };
}
