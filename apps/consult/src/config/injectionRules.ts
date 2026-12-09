import type { Anchor, InjectionRule, SideName } from "../types";

/**
 * Default consultation ranges for Dr. 有光.
 * Edit the numbers in this file to change the clinic defaults.
 * In the app, 規則表 edits are stored only on that device and can be reset.
 *
 * Ranges are conservative overlaps of commonly cited product labeling and
 * aesthetic consensus discussions. They are not a prescription.
 * OnabotulinumtoxinA glabella labeling is often 20 U and crow's feet 12 U
 * per side; masseter series often cite about 20–40 U per side. HA volumes
 * vary widely by product and are listed per area for discussion.
 */

export const NOSE_VASCULAR_CAUTION =
  "血管高風險：鼻背動脈與內眥動脈、眼動脈有吻合，栓塞可能造成皮膚壞死或視力受損。僅供受訓醫師，少量、低壓、緩慢，並依臨床判斷。";

export const MASSETER_CAUTION =
  "嚼肌（咬肌）須請客戶咬緊後觸診肌肉與安全區，照片標記不能取代觸診。避開笑肌與口角，並注意咬合和笑容。";

const L = (index: number, ox = 0, oy = 0, doseShare?: number): Anchor => ({
  side: "left",
  index,
  ox,
  oy,
  doseShare,
});
const R = (index: number, ox = 0, oy = 0, doseShare?: number): Anchor => ({
  side: "right",
  index,
  ox,
  oy,
  doseShare,
});
const M = (index: number, ox = 0, oy = 0, doseShare?: number): Anchor => ({
  side: "mid" as SideName,
  index,
  ox,
  oy,
  doseShare,
});

export const DEFAULT_RULES: InjectionRule[] = [
  {
    id: "forehead",
    group: "upper-toxin",
    area: "額頭紋",
    product: "toxin",
    unit: "U",
    scope: "total",
    doseMin: 4,
    doseMax: 12,
    defaultDose: 8,
    depth: "肌肉內，高位少量，避免眉下垂",
    simNote: "淡化額頭紋，眉形稍微放鬆",
    view: "front",
    warp: "smooth-forehead",
    enabled: true,
    anchors: [L(109, 0.03, 0.045), L(108, 0.012, 0.03), R(337, -0.012, 0.03), R(338, -0.03, 0.045)],
  },
  {
    id: "glabella",
    group: "upper-toxin",
    area: "眉間紋",
    product: "toxin",
    unit: "U",
    scope: "total",
    doseMin: 8,
    doseMax: 20,
    defaultDose: 12,
    depth: "肌肉內（皺眉肌、降眉間肌）",
    caution: "亞洲常見討論劑量常低於說明書眉間 20 U，避免壓眉。",
    simNote: "淡化眉間紋",
    view: "front",
    warp: "smooth-glabella",
    enabled: true,
    anchors: [
      M(9, 0, 0.02, 4),
      L(107, 0.012, 0.016, 2),
      R(336, -0.012, 0.016, 2),
      L(105, -0.004, 0.01, 2),
      R(334, 0.004, 0.01, 2),
    ],
  },
  {
    id: "crows",
    group: "upper-toxin",
    area: "魚尾紋",
    product: "toxin",
    unit: "U",
    scope: "per-side",
    doseMin: 6,
    doseMax: 12,
    defaultDose: 9,
    depth: "眼輪匝肌淺層，距外眼角",
    simNote: "淡化魚尾紋",
    view: "front",
    warp: "smooth-crows",
    enabled: true,
    anchors: [
      L(33, -0.045, -0.03),
      L(33, -0.058, 0.004),
      L(33, -0.04, 0.036),
      R(263, 0.045, -0.03),
      R(263, 0.058, 0.004),
      R(263, 0.04, 0.036),
    ],
  },
  {
    id: "tear",
    group: "tear-fold",
    area: "淚溝",
    product: "ha",
    unit: "cc",
    scope: "per-side",
    doseMin: 0.15,
    doseMax: 0.5,
    defaultDose: 0.3,
    depth: "骨膜上深層，緩慢少量",
    caution: "淺層可能出現丁達爾現象；內眥血管豐富。",
    simNote: "淚溝稍微填平",
    view: "front",
    warp: "trough",
    enabled: true,
    anchors: [L(111, -0.008, 0.016), L(117, 0.012, 0.022), R(340, 0.008, 0.016), R(346, -0.012, 0.022)],
  },
  {
    id: "nasolabial",
    group: "tear-fold",
    area: "法令紋",
    product: "ha",
    unit: "cc",
    scope: "per-side",
    doseMin: 0.3,
    doseMax: 1,
    defaultDose: 0.5,
    depth: "皮下深層，避開血管",
    caution: "注意面動脈走行，避免大量淺層灌注。",
    simNote: "法令紋稍微變淡",
    view: "front",
    warp: "fold",
    enabled: true,
    anchors: [L(205, -0.01, 0.01), L(187, -0.008, 0.02), R(425, 0.01, 0.01), R(411, 0.008, 0.02)],
  },
  {
    id: "cheek",
    group: "midface",
    area: "蘋果肌",
    product: "ha",
    unit: "cc",
    scope: "per-side",
    doseMin: 0.5,
    doseMax: 1.5,
    defaultDose: 0.8,
    depth: "骨膜上或深層皮下",
    simNote: "蘋果肌稍微豐盈",
    view: "front",
    warp: "cheek",
    enabled: true,
    anchors: [L(123, -0.01, 0.01), R(352, 0.01, 0.01)],
  },
  {
    id: "temple",
    group: "midface",
    area: "太陽穴",
    product: "ha",
    unit: "cc",
    scope: "per-side",
    doseMin: 0.5,
    doseMax: 1.5,
    defaultDose: 0.8,
    depth: "深層，注意顳淺動脈",
    caution: "顳淺動脈與中顳靜脈經過此區，宜深層、緩慢。",
    simNote: "太陽穴稍微飽滿",
    view: "front",
    warp: "temple",
    enabled: true,
    anchors: [L(54, 0.04, 0.02), R(284, -0.04, 0.02)],
  },
  {
    id: "nose-radix",
    group: "nose",
    area: "鼻根",
    product: "ha",
    unit: "cc",
    scope: "total",
    doseMin: 0.05,
    doseMax: 0.2,
    defaultDose: 0.1,
    depth: "骨膜上微量，低壓緩慢",
    caution: NOSE_VASCULAR_CAUTION,
    simNote: "鼻根稍微墊高",
    view: "both",
    warp: "nose-radix",
    enabled: true,
    anchors: [M(168, 0, 0.008)],
  },
  {
    id: "nose-dorsum",
    group: "nose",
    area: "鼻背",
    product: "ha",
    unit: "cc",
    scope: "total",
    doseMin: 0.1,
    doseMax: 0.4,
    defaultDose: 0.2,
    depth: "中線骨膜上，低壓緩慢",
    caution: NOSE_VASCULAR_CAUTION,
    simNote: "鼻背稍微挺直",
    view: "both",
    warp: "nose-dorsum",
    enabled: true,
    anchors: [M(6, 0, 0), M(197, 0, 0.006)],
  },
  {
    id: "nose-tip",
    group: "nose",
    area: "鼻頭",
    product: "ha",
    unit: "cc",
    scope: "total",
    doseMin: 0.05,
    doseMax: 0.2,
    defaultDose: 0.1,
    depth: "中線深層少量，避免淺層皮下",
    caution: NOSE_VASCULAR_CAUTION,
    simNote: "鼻頭稍微立體",
    view: "both",
    warp: "nose-tip",
    enabled: true,
    anchors: [M(1, 0, 0)],
  },
  {
    id: "lips",
    group: "lips",
    area: "嘴唇",
    product: "ha",
    unit: "cc",
    scope: "total",
    doseMin: 0.4,
    doseMax: 1,
    defaultDose: 0.6,
    depth: "乾濕唇交界／黏膜下",
    simNote: "嘴唇稍微豐潤",
    view: "both",
    warp: "lips",
    enabled: true,
    anchors: [M(0, 0, 0.008, 0.55), M(17, 0, -0.008, 0.45)],
  },
  {
    id: "chin",
    group: "contour",
    area: "下巴",
    product: "ha",
    unit: "cc",
    scope: "total",
    doseMin: 0.5,
    doseMax: 2,
    defaultDose: 1,
    depth: "骨膜上",
    simNote: "下巴投影稍微增加",
    view: "both",
    warp: "chin",
    enabled: true,
    anchors: [M(152, 0, -0.018)],
  },
  {
    id: "jawline",
    group: "contour",
    area: "下顎線",
    product: "ha",
    unit: "cc",
    scope: "per-side",
    doseMin: 0.5,
    doseMax: 1.5,
    defaultDose: 0.8,
    depth: "下顎骨膜上或皮下深層",
    simNote: "下顎線稍微清晰",
    view: "both",
    warp: "jaw",
    enabled: true,
    anchors: [L(150, -0.012, 0), L(176, -0.01, 0.004), R(379, 0.012, 0), R(400, 0.01, 0.004)],
  },
  {
    id: "masseter",
    group: "contour",
    area: "嚼肌",
    product: "toxin",
    unit: "U",
    scope: "per-side",
    doseMin: 20,
    doseMax: 40,
    defaultDose: 25,
    depth: "肌肉內三點，須咬緊觸診",
    caution: MASSETER_CAUTION,
    simNote: "嚼肌稍微變薄，下臉寬度減少",
    view: "front",
    warp: "masseter",
    enabled: true,
    anchors: [L(172, 0.02, -0.012), L(136, 0.016, -0.006), L(58, 0.022, 0.016), R(397, -0.02, -0.012), R(365, -0.016, -0.006), R(288, -0.022, 0.016)],
  },
  {
    id: "cheek-biostim",
    group: "midface",
    area: "蘋果肌（膠原刺激）",
    product: "biostim",
    unit: "vial",
    scope: "per-side",
    doseMin: 0.5,
    doseMax: 1.5,
    defaultDose: 1,
    depth: "深層皮下。瓶數與復水依產品差異大，可與玻尿酸分期",
    caution: "聚左旋乳酸、羥基磷灰石鈣、聚己內酯的瓶數不能直接對照玻尿酸 cc。",
    simNote: "蘋果肌區域稍微豐盈",
    view: "front",
    warp: "cheek",
    enabled: false,
    anchors: [L(50, -0.02, 0.02), R(280, 0.02, 0.02)],
  },
  {
    id: "temple-biostim",
    group: "midface",
    area: "太陽穴（膠原刺激）",
    product: "biostim",
    unit: "vial",
    scope: "per-side",
    doseMin: 0.5,
    doseMax: 1.5,
    defaultDose: 1,
    depth: "深層皮下。瓶數與復水依產品差異大",
    caution: "與玻尿酸同區時請確認是否分期，避免重複計算。",
    simNote: "太陽穴稍微飽滿",
    view: "front",
    warp: "temple",
    enabled: false,
    anchors: [L(21, 0.03, 0.02), R(251, -0.03, 0.02)],
  },
];

export const RULES_STORAGE_KEY = "dr-youguang-rules-v1";

export function cloneRules(source: InjectionRule[] = DEFAULT_RULES): InjectionRule[] {
  return source.map((rule) => ({
    ...rule,
    anchors: rule.anchors.map((anchor) => ({ ...anchor })),
  }));
}

export function mergeStoredRules(saved: unknown): InjectionRule[] {
  const list = Array.isArray(saved) ? saved : [];
  return cloneRules().map((rule) => {
    const found = list.find((item) => item && typeof item === "object" && (item as { id?: string }).id === rule.id) as
      | Partial<InjectionRule>
      | undefined;
    if (!found) return rule;
    const doseMin = numberOr(found.doseMin, rule.doseMin);
    const doseMax = numberOr(found.doseMax, rule.doseMax);
    const defaultDose = numberOr(found.defaultDose, rule.defaultDose);
    return {
      ...rule,
      doseMin,
      doseMax,
      defaultDose,
      depth: typeof found.depth === "string" && found.depth.trim() ? found.depth : rule.depth,
      caution: typeof found.caution === "string" ? found.caution : rule.caution,
      enabled: typeof found.enabled === "boolean" ? found.enabled : rule.enabled,
    };
  });
}

export function loadStoredRules(): InjectionRule[] {
  try {
    if (typeof localStorage === "undefined") return cloneRules();
    const raw = localStorage.getItem(RULES_STORAGE_KEY);
    if (!raw) return cloneRules();
    return mergeStoredRules(JSON.parse(raw));
  } catch {
    return cloneRules();
  }
}

export function saveStoredRules(rules: InjectionRule[]) {
  const payload = rules.map((rule) => ({
    id: rule.id,
    doseMin: rule.doseMin,
    doseMax: rule.doseMax,
    defaultDose: rule.defaultDose,
    depth: rule.depth,
    caution: rule.caution ?? "",
    enabled: rule.enabled,
  }));
  localStorage.setItem(RULES_STORAGE_KEY, JSON.stringify(payload));
}

function numberOr(value: unknown, fallback: number) {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : fallback;
}
