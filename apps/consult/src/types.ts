export const WARP_KINDS = [
  "smooth-forehead",
  "smooth-glabella",
  "smooth-crows",
  "trough",
  "fold",
  "cheek",
  "temple",
  "nose-radix",
  "nose-dorsum",
  "nose-tip",
  "lips",
  "chin",
  "jaw",
  "masseter",
] as const;

export type WarpKind = (typeof WARP_KINDS)[number];

export type ProductId = "ha" | "toxin" | "biostim";
export type DoseUnit = "cc" | "U" | "vial";
export type PhotoView = "front" | "side";
export type SideName = "mid" | "left" | "right";
export type GroupId = "upper-toxin" | "tear-fold" | "midface" | "nose" | "lips" | "contour";

export interface Anchor {
  side: SideName;
  index: number;
  /** Offset as a fraction of face width. +x is image right, +y is down. */
  ox: number;
  oy: number;
  doseShare?: number;
}

export interface InjectionRule {
  id: string;
  group: GroupId;
  area: string;
  product: ProductId;
  unit: DoseUnit;
  scope: "total" | "per-side";
  doseMin: number;
  doseMax: number;
  defaultDose: number;
  depth: string;
  caution?: string;
  simNote: string;
  view: PhotoView | "both";
  warp: WarpKind;
  anchors: Anchor[];
  enabled: boolean;
}

export interface InjectionPoint {
  id: string;
  ruleId: string;
  group: GroupId;
  view: PhotoView;
  area: string;
  product: ProductId;
  unit: DoseUnit;
  scope: "total" | "per-side";
  side: SideName;
  x: number;
  y: number;
  dose: number;
  /** Unnormalized share used to resplit a rule's default dose. */
  weight: number;
  areaMin: number;
  areaMax: number;
  areaDefault: number;
  depth: string;
  caution?: string;
  warp: WarpKind;
  simNote: string;
  auto: boolean;
  moved: boolean;
  doseTouched: boolean;
  depthTouched: boolean;
}

export interface Landmark {
  x: number;
  y: number;
  z?: number;
}

export interface Pt {
  x: number;
  y: number;
}

export interface ManualProfile {
  nose?: Pt;
  upper?: Pt;
  lower?: Pt;
  chin?: Pt;
}

export interface AnalysisCard {
  id: string;
  title: string;
  value: string;
  detail: string;
  tone: "ok" | "watch" | "info";
}

export interface Analysis {
  cards: AnalysisCard[];
  numbers: Record<string, number>;
}

export const PRODUCT_LABEL: Record<ProductId, string> = {
  ha: "玻尿酸",
  toxin: "肉毒桿菌素",
  biostim: "膠原蛋白刺激劑",
};

export const GROUP_IDS: GroupId[] = ["upper-toxin", "tear-fold", "midface", "nose", "lips", "contour"];
