import type { Analysis, AnalysisCard, Landmark, ManualProfile, Pt } from "../types";

export const OVAL = [
  10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176,
  149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109,
];

const SYMMETRY_PAIRS: Array<[number, number]> = [
  [33, 263],
  [133, 362],
  [61, 291],
  [172, 397],
  [234, 454],
  [54, 284],
  [107, 336],
  [70, 300],
];

export function dist(a: Pt, b: Pt) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

export function faceBox(lms: Landmark[]) {
  let minX = 1;
  let minY = 1;
  let maxX = 0;
  let maxY = 0;
  for (const index of OVAL) {
    const p = lms[index];
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y);
    maxY = Math.max(maxY, p.y);
  }
  if (maxX <= minX || maxY <= minY) {
    return { minX: 0.2, minY: 0.15, maxX: 0.8, maxY: 0.9, width: 0.6, height: 0.75 };
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function anteriorSignX(nose: Pt, others: Pt[]) {
  const mean = others.reduce((sum, p) => sum + p.x, 0) / Math.max(1, others.length);
  const sign = Math.sign(nose.x - mean);
  return sign === 0 ? -1 : sign;
}

export function anteriorCoord(p: Pt, sign: number) {
  return p.x * sign;
}

/** Positive when the point sits on the posterior side of the E-line. */
export function mmBehindELine(p: Pt, nose: Pt, chin: Pt, mmPerUnit: number, posteriorSignX: number) {
  const abx = chin.x - nose.x;
  const aby = chin.y - nose.y;
  const len = Math.hypot(abx, aby) || 1;
  const nx = -aby / len;
  const ny = abx / len;
  const signed = (p.x - nose.x) * nx + (p.y - nose.y) * ny;
  const normalPosterior = Math.sign(nx * posteriorSignX) || 1;
  return signed * normalPosterior * mmPerUnit;
}

export function chinProjectionMm(chin: Pt, subnasale: Pt, anteriorSign: number, mmPerUnit: number) {
  return (anteriorCoord(chin, anteriorSign) - anteriorCoord(subnasale, anteriorSign)) * mmPerUnit;
}

export function assessSide(lms: Landmark[]): "ok" | "unreliable" {
  const eyeL = lms[33];
  const eyeR = lms[263];
  const cheekL = lms[234];
  const cheekR = lms[454];
  const nose = lms[1];
  if (!eyeL || !eyeR || !cheekL || !cheekR || !nose) return "unreliable";
  const eye = Math.hypot(eyeL.x - eyeR.x, eyeL.y - eyeR.y);
  const cheek = Math.hypot(cheekL.x - cheekR.x, cheekL.y - cheekR.y);
  if (cheek < 0.04 || eye / cheek > 0.34) return "unreliable";
  const minX = Math.min(cheekL.x, cheekR.x, lms[172]?.x ?? cheekL.x, lms[397]?.x ?? cheekR.x);
  const maxX = Math.max(cheekL.x, cheekR.x, lms[172]?.x ?? cheekL.x, lms[397]?.x ?? cheekR.x);
  const width = maxX - minX;
  if (width < 0.04) return "unreliable";
  const edge = Math.min(Math.abs(nose.x - minX), Math.abs(nose.x - maxX)) / width;
  if (edge > 0.38) return "unreliable";
  return "ok";
}

export interface ProfileSample {
  nose: Pt;
  upper: Pt;
  lower: Pt;
  chin: Pt;
  subnasale: Pt;
  glabella?: Pt;
  scaleNote: string;
}

export function profileFromLandmarks(lms: Landmark[]): ProfileSample {
  const nose = lms[1];
  const upper = lms[0];
  const lower = lms[17];
  const sign = anteriorSignX(nose, [lms[152], upper, lower]);
  let chin = lms[152];
  let best = anteriorCoord(chin, sign);
  for (const index of [152, 175, 199, 200, 148, 377, 176, 400]) {
    const p = lms[index];
    if (!p) continue;
    const score = anteriorCoord(p, sign);
    if (score > best) {
      chin = p;
      best = score;
    }
  }
  return {
    nose,
    upper,
    lower,
    chin,
    subnasale: lms[2],
    glabella: lms[9],
    scaleNote: "比例尺以眉間到下巴約 105 mm 估算，不是實測，誤差可達數毫米。",
  };
}

export function profileFromManual(manual: Required<ManualProfile>): ProfileSample {
  const sign = anteriorSignX(manual.nose, [manual.chin, manual.upper, manual.lower]);
  const posterior = -sign;
  const lip = Math.hypot(manual.nose.x - manual.upper.x, manual.nose.y - manual.upper.y) || 0.06;
  return {
    nose: manual.nose,
    upper: manual.upper,
    lower: manual.lower,
    chin: manual.chin,
    subnasale: {
      x: manual.nose.x + posterior * lip * 0.22,
      y: manual.nose.y * 0.58 + manual.upper.y * 0.42,
    },
    scaleNote: "手動標定以鼻尖到下巴約 80 mm 換算，請盡量水平拍攝。誤差可達數毫米。",
  };
}

export function manualComplete(manual: ManualProfile | null | undefined): manual is Required<ManualProfile> {
  return Boolean(manual?.nose && manual.upper && manual.lower && manual.chin);
}

export function analyzeProfile(sample: ProfileSample): Analysis {
  const sign = anteriorSignX(sample.nose, [sample.chin, sample.upper, sample.lower]);
  const posterior = -sign;
  const span = sample.glabella ? dist(sample.glabella, sample.chin) : dist(sample.nose, sample.chin);
  const assumed = sample.glabella ? 105 : 80;
  const mmPer = span > 0.02 ? assumed / span : 200;
  const upperBehind = mmBehindELine(sample.upper, sample.nose, sample.chin, mmPer, posterior);
  const lowerBehind = mmBehindELine(sample.lower, sample.nose, sample.chin, mmPer, posterior);
  const chinMm = chinProjectionMm(sample.chin, sample.subnasale, sign, mmPer);
  const wild = [upperBehind, lowerBehind, chinMm].some((n) => Math.abs(n) > 30);
  const narrative = profileNarrative({ upperBehindMm: upperBehind, lowerBehindMm: lowerBehind, chinProjectionMm: chinMm });
  const cards: AnalysisCard[] = [
    {
      id: "eline-upper",
      title: "上唇與 E-line",
      value: formatBehind(upperBehind),
      detail: "Ricketts 審美線由鼻尖連到下巴最前點。正值表示唇在線的後方。亞洲人唇部常更貼近這條線。",
      tone: wild ? "info" : Math.abs(upperBehind) > 6 ? "watch" : "ok",
    },
    {
      id: "eline-lower",
      title: "下唇與 E-line",
      value: formatBehind(lowerBehind),
      detail: "下唇通常比上唇更接近 E-line。照片角度會改變這個距離。",
      tone: wild ? "info" : Math.abs(lowerBehind) > 6 ? "watch" : "ok",
    },
    {
      id: "chin-projection",
      title: "下巴相對鼻下點",
      value: `${chinMm >= 0 ? "前" : "後"} ${Math.abs(chinMm).toFixed(1)} mm`,
      detail: "正值表示下巴比鼻下點更前。輕微偏後很常見，不必直接當成必須治療。",
      tone: wild ? "info" : chinMm < -6 || chinMm > 4 ? "watch" : "ok",
    },
    {
      id: "profile-read",
      title: "鼻唇頷關係",
      value: wild ? "請再確認標點" : narrative.tone === "ok" ? "大致協調" : "可討論",
      detail: `${wild ? "數值異常偏大，請改手動標定或確認側面是否水平。" : narrative.text}${sample.scaleNote}`,
      tone: wild ? "info" : narrative.tone,
    },
  ];
  return {
    cards,
    numbers: {
      upperBehindMm: upperBehind,
      lowerBehindMm: lowerBehind,
      chinProjectionMm: chinMm,
      mmPerUnit: mmPer,
    },
  };
}

function formatBehind(mm: number) {
  if (mm >= 0.4) return `線後 ${mm.toFixed(1)} mm`;
  if (mm <= -0.4) return `線前 ${Math.abs(mm).toFixed(1)} mm`;
  return "貼近 E-line";
}

function profileNarrative(nums: { upperBehindMm: number; lowerBehindMm: number; chinProjectionMm: number }) {
  const bits: string[] = [];
  const chin = nums.chinProjectionMm;
  if (chin < -6) bits.push("下巴相對鼻下點偏後，可討論下巴前移");
  else if (chin > 4) bits.push("下巴投影已足夠，不宜再大幅前移");
  else bits.push("下巴投影落在常見討論範圍");
  const ahead = nums.upperBehindMm < -1 || nums.lowerBehindMm < -1;
  const flat = nums.upperBehindMm > 6 && nums.lowerBehindMm > 6;
  if (ahead && chin < -4) bits.push("唇部在 E-line 前方，同時下巴偏後，增加唇量要保守");
  else if (ahead) bits.push("唇部在 E-line 前方，再增加唇量需謹慎");
  else if (flat && chin >= -4) bits.push("唇部距 E-line 較遠，可討論少量唇部支撐");
  else bits.push("唇與 E-line 的關係接近常見亞洲輪廓");
  bits.push("鼻根、鼻背與鼻頭請同時看側面；鼻部填充是血管高風險治療");
  const tone: AnalysisCard["tone"] = chin < -6 || ahead || flat ? "watch" : "ok";
  return { text: `${bits.join("。")}。`, tone };
}

export function frontAnalysis(lms: Landmark[]): Analysis {
  const third = thirds(lms);
  const fifth = fifths(lms);
  const symmetry = symmetryScore(lms);
  const lip = lipRatios(lms);
  const cards: AnalysisCard[] = [
    {
      id: "thirds",
      title: "三庭",
      value: `${pct(third.upper)} / ${pct(third.middle)} / ${pct(third.lower)}`,
      detail: "上庭：中庭：下庭，理想接近均分。髮際是由額點外推的估計，不是真正髮線，請以視診為準。",
      tone: [third.upper, third.middle, third.lower].some((n) => n < 0.28 || n > 0.4) ? "watch" : "ok",
    },
    {
      id: "fifths",
      title: "五眼",
      value: fifth.pcts.map((n) => Math.round(n)).join(" / "),
      detail: "由畫面左到右五段佔臉寬的百分比，理想各約 20。轉頭和廣角會讓兩側變寬。",
      tone: fifth.deviation > 5 ? "watch" : "ok",
    },
    {
      id: "symmetry",
      title: "左右對稱",
      value: `${Math.round(symmetry)}`,
      detail: "100 為這組特徵點完全對稱。輕微不對稱很常見，抬頭、燈光和鏡頭都會改變分數，不用這個分數決定治療。",
      tone: symmetry >= 90 ? "ok" : symmetry >= 80 ? "info" : "watch",
    },
    {
      id: "lips",
      title: "唇部比例",
      value: `1 : ${lip.lowerOverUpper.toFixed(2)}`,
      detail: "上唇高度對下唇高度。常被引用的討論值約 1 : 1.6，厚薄仍以視診和客戶期待為準。",
      tone: "info",
    },
    {
      id: "lower-third",
      title: "下庭分段",
      value: `1 : ${lip.lowerThirdRatio.toFixed(2)}`,
      detail: "鼻下到口裂，對口裂到下巴。常被引用的討論值約 1 : 2。",
      tone: "info",
    },
  ];
  return {
    cards,
    numbers: {
      upperThird: third.upper,
      middleThird: third.middle,
      lowerThird: third.lower,
      fifthDeviation: fifth.deviation,
      symmetry,
      lipLowerOverUpper: lip.lowerOverUpper,
      lowerThirdRatio: lip.lowerThirdRatio,
    },
  };
}

function thirds(lms: Landmark[]) {
  const brow = lms[9];
  const forehead = lms[10];
  const sub = lms[2];
  const chin = lms[152];
  const trichion = {
    x: forehead.x + 1.35 * (forehead.x - brow.x),
    y: forehead.y + 1.35 * (forehead.y - brow.y),
  };
  const upper = dist(trichion, brow);
  const middle = dist(brow, sub);
  const lower = dist(sub, chin);
  const total = upper + middle + lower || 1;
  return { upper: upper / total, middle: middle / total, lower: lower / total };
}

function fifths(lms: Landmark[]) {
  const leftOuter = lms[33].x < lms[263].x ? lms[33] : lms[263];
  const rightOuter = lms[33].x < lms[263].x ? lms[263] : lms[33];
  const leftInner = lms[133].x < lms[362].x ? lms[133] : lms[362];
  const rightInner = lms[133].x < lms[362].x ? lms[362] : lms[133];
  const leftEdge = lms[234].x < lms[454].x ? lms[234] : lms[454];
  const rightEdge = lms[234].x < lms[454].x ? lms[454] : lms[234];
  const xs = [leftEdge.x, leftOuter.x, leftInner.x, rightInner.x, rightOuter.x, rightEdge.x].sort((a, b) => a - b);
  const widths = [0, 1, 2, 3, 4].map((i) => xs[i + 1] - xs[i]);
  const total = widths.reduce((a, b) => a + b, 0) || 1;
  const pcts = widths.map((w) => (w / total) * 100);
  return { pcts, deviation: Math.max(...pcts.map((p) => Math.abs(p - 20))) };
}

function symmetryScore(lms: Landmark[]) {
  const mid = (lms[133].x + lms[362].x) / 2;
  let acc = 0;
  for (const [a, b] of SYMMETRY_PAIRS) {
    const pa = lms[a];
    const pb = lms[b];
    acc += Math.hypot(2 * mid - pa.x - pb.x, pa.y - pb.y);
  }
  const mean = acc / SYMMETRY_PAIRS.length;
  const faceW = dist(lms[234], lms[454]) || 0.4;
  return clamp(100 - (mean / faceW) * 280, 0, 100);
}

function lipRatios(lms: Landmark[]) {
  const upper = dist(lms[0], lms[13]) || 0.001;
  const lower = dist(lms[13], lms[17]) || 0.001;
  const upperLower = dist(lms[2], lms[13]) || 0.001;
  const lowerLower = dist(lms[13], lms[152]) || 0.001;
  return { lowerOverUpper: lower / upper, lowerThirdRatio: lowerLower / upperLower };
}

function pct(n: number) {
  return Math.round(n * 100);
}

export function deriveManualGeometry(manual: Required<ManualProfile>) {
  const sign = anteriorSignX(manual.nose, [manual.chin, manual.upper, manual.lower]);
  const posterior = -sign;
  const lip = Math.hypot(manual.nose.x - manual.upper.x, manual.nose.y - manual.upper.y) || 0.07;
  const radix = { x: manual.nose.x + posterior * lip * 0.35, y: manual.nose.y - lip * 1.05 };
  const dorsumHigh = { x: manual.nose.x + posterior * lip * 0.22, y: manual.nose.y - lip * 0.62 };
  const dorsumLow = { x: manual.nose.x + posterior * lip * 0.1, y: manual.nose.y - lip * 0.28 };
  return { radix, dorsumHigh, dorsumLow, sign };
}
