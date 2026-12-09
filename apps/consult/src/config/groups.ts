import type { GroupId } from "../types";

export interface TreatmentGroup {
  id: GroupId;
  title: string;
  short: string;
  blurb: string;
}

export const GROUPS: TreatmentGroup[] = [
  { id: "upper-toxin", title: "額頭・眉間・魚尾紋", short: "上臉肉毒", blurb: "肉毒桿菌素" },
  { id: "tear-fold", title: "淚溝・法令紋", short: "淚溝法令", blurb: "玻尿酸" },
  { id: "midface", title: "蘋果肌・太陽穴", short: "中臉", blurb: "玻尿酸" },
  { id: "nose", title: "鼻子", short: "鼻部", blurb: "玻尿酸・血管高風險" },
  { id: "lips", title: "嘴唇", short: "嘴唇", blurb: "玻尿酸" },
  { id: "contour", title: "下巴・下顎線・嚼肌", short: "下臉輪廓", blurb: "玻尿酸＋肉毒" },
];

export function allGroupsOn(): Record<GroupId, boolean> {
  return {
    "upper-toxin": true,
    "tear-fold": true,
    midface: true,
    nose: true,
    lips: true,
    contour: true,
  };
}
