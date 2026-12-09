import { GROUPS } from "../config/groups";
import { clinicalNotices, exportRows, formatDose, productTotals } from "./plan";
import type { GroupId, InjectionPoint, InjectionRule } from "../types";

export interface SheetModel {
  front: HTMLImageElement | null;
  side: HTMLImageElement | null;
  simFront: HTMLImageElement | null;
  simSide: HTMLImageElement | null;
  frontPoints: InjectionPoint[];
  sidePoints: InjectionPoint[];
  rules: InjectionRule[];
  counted: InjectionPoint[];
  groups: Record<GroupId, boolean>;
  physicianName: string;
  clientRef: string;
  dateLabel: string;
}

let fontPromise: Promise<void> | null = null;

export function ensureSheetFont() {
  if (!fontPromise) {
    fontPromise = (async () => {
      const base = import.meta.env.BASE_URL || "/dr-youguang/consult/";
      const regular = new FontFace("Noto Sans TC Export", `url(${base}fonts/NotoSansTC-400.woff2)`, { weight: "400" });
      const bold = new FontFace("Noto Sans TC Export", `url(${base}fonts/NotoSansTC-700.woff2)`, { weight: "700" });
      await Promise.all([regular.load(), bold.load()]);
      document.fonts.add(regular);
      document.fonts.add(bold);
    })().catch(() => undefined);
  }
  return fontPromise;
}

export async function renderSheet(model: SheetModel) {
  await ensureSheetFont();
  const canvas = document.createElement("canvas");
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext("2d");
  if (!ctx) return canvas;
  const ink = "#221c16";
  const muted = "#5e564c";
  const line = "#e4d9cc";
  const paper = "#fffcf8";
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#8a5a32";
  ctx.fillRect(0, 0, canvas.width, 10);

  const font = (weight: number, size: number) => `${weight} ${size}px "Noto Sans TC Export", "Noto Sans TC", sans-serif`;
  ctx.fillStyle = ink;
  ctx.font = font(700, 40);
  ctx.fillText("Dr. 有光", 48, 68);
  ctx.font = font(500, 22);
  ctx.fillStyle = "#8a5a32";
  ctx.fillText("醫美注射規劃諮詢摘要", 210, 66);
  ctx.fillStyle = muted;
  ctx.font = font(400, 16);
  ctx.fillText(model.dateLabel, 980, 64);

  ctx.fillStyle = ink;
  ctx.font = font(400, 16);
  ctx.fillText(`醫師　${model.physicianName || "＿＿＿＿＿＿"}`, 48, 108);
  ctx.fillText(`客戶代號　${model.clientRef || "＿＿＿＿"}`, 420, 108);
  ctx.fillText("供當面諮詢紀錄，非正式病歷", 860, 108);

  roundRect(ctx, 48, 126, 1144, 72, 12);
  ctx.fillStyle = "#f8efd8";
  ctx.fill();
  ctx.fillStyle = "#8a5a12";
  ctx.font = font(400, 16);
  wrapText(ctx, "參考規劃，不是處方。部位、產品、層次與劑量均由執行醫師決定。標示為模擬的影像是示意，不是實際治療結果。劑量取自常見討論區間，必須依產品與個別狀況調整。", 64, 150, 1112, 22);

  const rows = exportRows(model.rules, model.counted);
  const notices = clinicalNotices(model.counted);
  const off = GROUPS.filter((group) => !model.groups[group.id]).map((group) => group.title);
  const tableHeight = 36 + rows.length * 34 + (off.length ? 28 : 0);
  const noticeHeight = notices.length ? notices.length * 36 + 8 : 0;
  const reserved = 150 + tableHeight + noticeHeight + 150;
  const imageBudget = Math.max(280, canvas.height - 214 - reserved);
  const sideRow = model.side ? Math.round(imageBudget * 0.38) : 0;
  const frontRow = imageBudget - sideRow - (model.side ? 16 : 0);
  let y = 214;

  y = drawPair(ctx, y, frontRow, "諮詢前", model.front, model.frontPoints, "模擬示意，非實際結果", model.simFront) + 16;
  if (model.side) y = drawPair(ctx, y, sideRow, "側面・諮詢前", model.side, model.sidePoints, "側面・模擬示意，非實際結果", model.simSide) + 12;

  ctx.fillStyle = ink;
  ctx.font = font(700, 18);
  ctx.fillText("注射計畫", 48, y + 22);
  const totals = productTotals(model.counted);
  ctx.font = font(700, 16);
  ctx.fillStyle = "#8a5a32";
  const totalText = totals.length ? totals.map((item) => `${item.product === "ha" ? "玻尿酸" : item.product === "toxin" ? "肉毒桿菌素" : "膠原蛋白刺激劑"} ${formatDose(item.total, item.unit)}`).join("    ") : "尚未列入注射點";
  ctx.fillText(totalText, 180, y + 22);
  y += 36;

  ctx.fillStyle = "#f3eadf";
  ctx.fillRect(48, y, 1144, 28);
  ctx.fillStyle = ink;
  ctx.font = font(700, 14);
  ctx.fillText("區域", 60, y + 19);
  ctx.fillText("產品", 250, y + 19);
  ctx.fillText("劑量", 430, y + 19);
  ctx.fillText("層次／手法提示", 700, y + 19);
  y += 28;
  rows.forEach((row, index) => {
    if (index % 2 === 0) {
      ctx.fillStyle = "#faf7f2";
      ctx.fillRect(48, y, 1144, 34);
    }
    ctx.fillStyle = ink;
    ctx.font = font(500, 15);
    ctx.fillText(row.rule.area, 60, y + 22);
    ctx.font = font(400, 15);
    ctx.fillText(row.rule.product === "ha" ? "玻尿酸" : row.rule.product === "toxin" ? "肉毒桿菌素" : "膠原蛋白刺激劑", 250, y + 22);
    ctx.fillText(row.doseText, 430, y + 22);
    ctx.fillStyle = muted;
    ctx.fillText(trim(row.depth, 28), 700, y + 22);
    y += 34;
  });
  if (!rows.length) {
    ctx.fillStyle = muted;
    ctx.font = font(400, 15);
    ctx.fillText("這次沒有列入注射點。", 60, y + 24);
    y += 34;
  }
  if (off.length) {
    ctx.fillStyle = muted;
    ctx.font = font(400, 14);
    ctx.fillText(`本次未納入：${off.join("、")}`, 60, y + 20);
    y += 28;
  }
  y += 8;
  for (const notice of notices) {
    ctx.fillStyle = "#f8e8e4";
    roundRect(ctx, 48, y, 1144, 32, 8);
    ctx.fill();
    ctx.fillStyle = "#8d3b32";
    ctx.font = font(400, 13);
    ctx.fillText(trim(notice, 78), 60, y + 21);
    y += 38;
  }

  const signY = Math.max(y + 24, canvas.height - 150);
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(48, signY);
  ctx.lineTo(1192, signY);
  ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = font(500, 16);
  ctx.fillText("醫師簽名", 48, signY + 36);
  ctx.fillText("客戶簽名", 640, signY + 36);
  ctx.strokeStyle = ink;
  ctx.beginPath();
  ctx.moveTo(140, signY + 40);
  ctx.lineTo(520, signY + 40);
  ctx.moveTo(740, signY + 40);
  ctx.lineTo(1120, signY + 40);
  ctx.stroke();
  ctx.fillStyle = muted;
  ctx.font = font(400, 13);
  wrapText(ctx, "Dr. 有光 醫美注射規劃。本摘要只供診療討論。模擬影像非治療承諾。鼻部填充屬血管高風險，嚼肌劑量須觸診確認。最終臨床決策由執行醫師負責。", 48, signY + 72, 1100, 18);
  return canvas;
}

function drawPair(
  ctx: CanvasRenderingContext2D,
  y: number,
  height: number,
  leftLabel: string,
  left: HTMLImageElement | null,
  points: InjectionPoint[],
  rightLabel: string,
  right: HTMLImageElement | null,
) {
  const gap = 16;
  const width = (1144 - gap) / 2;
  drawFrame(ctx, 48, y, width, height, leftLabel, left, points);
  drawFrame(ctx, 48 + width + gap, y, width, height, rightLabel, right, []);
  return y + height;
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  image: HTMLImageElement | null,
  points: InjectionPoint[],
) {
  ctx.fillStyle = "#efeae2";
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = "#5e564c";
  ctx.font = `500 14px "Noto Sans TC Export", "Noto Sans TC", sans-serif`;
  ctx.fillText(label, x + 12, y + 20);
  if (!image) {
    ctx.fillText("無影像", x + 16, y + 48);
    return;
  }
  const box = contain(w - 16, h - 36, image.naturalWidth || image.width, image.naturalHeight || image.height);
  const dx = x + 8 + box.x;
  const dy = y + 28 + box.y;
  ctx.drawImage(image, dx, dy, box.w, box.h);
  for (const point of points) {
    const px = dx + point.x * box.w;
    const py = dy + point.y * box.h;
    ctx.beginPath();
    ctx.fillStyle = point.ruleId.startsWith("nose") ? "#8d3b32" : point.product === "toxin" ? "#2f6a52" : point.product === "biostim" ? "#3c4d6e" : "#8a5a32";
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }
}

function contain(cw: number, ch: number, iw: number, ih: number) {
  const scale = Math.min(cw / iw, ch / ih);
  const w = iw * scale;
  const h = ih * scale;
  return { x: (cw - w) / 2, y: (ch - h) / 2, w, h };
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number) {
  let line = "";
  let cursor = y;
  for (const char of text) {
    const next = line + char;
    if (ctx.measureText(next).width > maxWidth && line) {
      ctx.fillText(line, x, cursor);
      line = char;
      cursor += lineHeight;
    } else line = next;
  }
  if (line) ctx.fillText(line, x, cursor);
}

function trim(text: string, max: number) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
