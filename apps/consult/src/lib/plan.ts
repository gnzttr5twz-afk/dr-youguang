import { MASSETER_CAUTION, NOSE_VASCULAR_CAUTION } from "../config/injectionRules";
import { deriveManualGeometry, faceBox } from "./clinical";
import type {
  DoseUnit,
  GroupId,
  InjectionPoint,
  InjectionRule,
  Landmark,
  ManualProfile,
  PhotoView,
  ProductId,
  SideName,
} from "../types";

export function splitAmount(total: number, weights: number[], unit: DoseUnit): number[] {
  if (weights.length === 0) return [];
  const sum = weights.reduce((a, b) => a + b, 0) || 1;
  const decimals = unit === "U" ? 0 : unit === "vial" ? 1 : 2;
  const factor = 10 ** decimals;
  const out = weights.map((weight) => Math.round((total * weight) / sum * factor) / factor);
  const drift = Math.round((total - out.reduce((a, b) => a + b, 0)) * factor) / factor;
  out[out.length - 1] = Math.round((out[out.length - 1] + drift) * factor) / factor;
  return out;
}

export function dosesForRule(rule: InjectionRule): number[] {
  const doses = new Array<number>(rule.anchors.length).fill(0);
  if (rule.scope === "per-side") {
    for (const side of ["left", "right"] as const) {
      const indexed = rule.anchors.map((anchor, index) => ({ anchor, index })).filter((item) => item.anchor.side === side);
      const split = splitAmount(rule.defaultDose, indexed.map((item) => item.anchor.doseShare ?? 1), rule.unit);
      indexed.forEach((item, index) => {
        doses[item.index] = split[index] ?? 0;
      });
    }
    return doses;
  }
  return splitAmount(rule.defaultDose, rule.anchors.map((anchor) => anchor.doseShare ?? 1), rule.unit);
}

export function ruleApplies(rule: InjectionRule, view: PhotoView) {
  return rule.view === "both" || rule.view === view;
}

export function buildPoints(rules: InjectionRule[], landmarks: Landmark[], view: PhotoView): InjectionPoint[] {
  const box = faceBox(landmarks);
  const points: InjectionPoint[] = [];
  for (const rule of rules) {
    if (!ruleApplies(rule, view)) continue;
    const doses = dosesForRule(rule);
    rule.anchors.forEach((anchor, index) => {
      const lm = landmarks[anchor.index];
      if (!lm) return;
      points.push(
        makePoint(rule, view, index, anchor.side, clamp01(lm.x + anchor.ox * box.width), clamp01(lm.y + anchor.oy * box.width), doses[index] ?? 0, anchor.doseShare ?? 1),
      );
    });
  }
  return points;
}

export function buildManualSidePoints(rules: InjectionRule[], manual: Required<ManualProfile>): InjectionPoint[] {
  const geometry = deriveManualGeometry(manual);
  const positions: Record<string, Array<{ x: number; y: number }>> = {
    "nose-radix": [geometry.radix],
    "nose-dorsum": [geometry.dorsumHigh, geometry.dorsumLow],
    "nose-tip": [manual.nose],
    lips: [manual.upper, manual.lower],
    chin: [manual.chin],
  };
  const points: InjectionPoint[] = [];
  for (const rule of rules) {
    const spots = positions[rule.id];
    if (!spots || !ruleApplies(rule, "side")) continue;
    const doses = dosesForRule(rule);
    rule.anchors.forEach((anchor, index) => {
      const spot = spots[Math.min(index, spots.length - 1)];
      points.push(makePoint(rule, "side", index, anchor.side, clamp01(spot.x), clamp01(spot.y), doses[index] ?? 0, anchor.doseShare ?? 1));
    });
  }
  return points;
}

function makePoint(
  rule: InjectionRule,
  view: PhotoView,
  index: number,
  side: SideName,
  x: number,
  y: number,
  dose: number,
  weight: number,
): InjectionPoint {
  return {
    id: `${view}:${rule.id}:${index}`,
    ruleId: rule.id,
    group: rule.group,
    view,
    area: rule.area,
    product: rule.product,
    unit: rule.unit,
    scope: rule.scope,
    side,
    x,
    y,
    dose,
    weight,
    areaMin: rule.doseMin,
    areaMax: rule.doseMax,
    areaDefault: rule.defaultDose,
    depth: rule.depth,
    caution: rule.caution,
    warp: rule.warp,
    simNote: rule.simNote,
    auto: true,
    moved: false,
    doseTouched: false,
    depthTouched: false,
  };
}

function clamp01(n: number) {
  return Math.min(0.98, Math.max(0.02, n));
}

export function formatDose(dose: number, unit: DoseUnit) {
  const n = Math.round(dose * 100) / 100;
  const text = Number.isInteger(n) ? String(n) : String(n);
  if (unit === "U") return `${text} U`;
  if (unit === "cc") return `${text} cc`;
  return `${text} 瓶`;
}

export function sideLabel(side: SideName) {
  if (side === "left") return "畫面左";
  if (side === "right") return "畫面右";
  return "中線";
}

const LINKED_ON_SIDE = new Set(["nose-radix", "nose-dorsum", "nose-tip", "lips", "chin", "jawline"]);

export function isCounted(point: InjectionPoint, hasFront: boolean) {
  return !(hasFront && point.view === "side" && LINKED_ON_SIDE.has(point.ruleId));
}

export function selectPoints(opts: {
  points: InjectionPoint[];
  rules: InjectionRule[];
  groups: Record<GroupId, boolean>;
  dismissed: string[];
  hasFront: boolean;
  hasSide: boolean;
}) {
  const enabled = new Set(opts.rules.filter((rule) => rule.enabled).map((rule) => rule.id));
  const visible = opts.points.filter((point) => {
    if (!opts.groups[point.group] || !enabled.has(point.ruleId) || opts.dismissed.includes(point.id)) return false;
    if (point.view === "front" && !opts.hasFront) return false;
    if (point.view === "side" && !opts.hasSide) return false;
    return true;
  });
  return {
    visible,
    counted: visible.filter((point) => isCounted(point, opts.hasFront)),
  };
}

export interface AreaRow {
  key: string;
  rule: InjectionRule;
  side: SideName;
  points: InjectionPoint[];
  sum: number;
}

export function areaRows(rules: InjectionRule[], points: InjectionPoint[]): AreaRow[] {
  const rows: AreaRow[] = [];
  for (const rule of rules) {
    const related = points.filter((point) => point.ruleId === rule.id);
    if (rule.scope === "per-side") {
      for (const side of ["left", "right"] as const) {
        const subset = related.filter((point) => point.side === side);
        if (!subset.length) continue;
        rows.push({ key: `${rule.id}:${side}`, rule, side, points: subset, sum: sumDose(subset) });
      }
    } else if (related.length) {
      rows.push({ key: rule.id, rule, side: "mid", points: related, sum: sumDose(related) });
    }
  }
  return rows;
}

export function sumDose(points: InjectionPoint[]) {
  return Math.round(points.reduce((sum, point) => sum + point.dose, 0) * 100) / 100;
}

export interface ProductTotal {
  product: ProductId;
  unit: DoseUnit;
  total: number;
}

export function productTotals(points: InjectionPoint[]): ProductTotal[] {
  const order: ProductId[] = ["ha", "toxin", "biostim"];
  return order
    .map((product) => {
      const subset = points.filter((point) => point.product === product);
      if (!subset.length) return null;
      return { product, unit: subset[0].unit, total: sumDose(subset) };
    })
    .filter((item): item is ProductTotal => Boolean(item));
}

export function planWarnings(rules: InjectionRule[], counted: InjectionPoint[]) {
  const warnings: string[] = [];
  for (const row of areaRows(rules, counted)) {
    if (row.sum > row.rule.doseMax + 1e-6 || row.sum < row.rule.doseMin - 1e-6) {
      const where = row.rule.scope === "per-side" ? sideLabel(row.side) : "";
      warnings.push(
        `${row.rule.area}${where}合計 ${formatDose(row.sum, row.rule.unit)}，超出參考 ${formatDose(row.rule.doseMin, row.rule.unit)}–${formatDose(row.rule.doseMax, row.rule.unit)}。`,
      );
    }
  }
  if (counted.some((point) => point.ruleId === "cheek") && counted.some((point) => point.ruleId === "cheek-biostim")) {
    warnings.push("蘋果肌同時有玻尿酸與膠原蛋白刺激劑，請確認是否為同一療程或分期。");
  }
  if (counted.some((point) => point.ruleId === "temple") && counted.some((point) => point.ruleId === "temple-biostim")) {
    warnings.push("太陽穴同時有玻尿酸與膠原蛋白刺激劑，請確認是否重複計算。");
  }
  const views = new Map<string, Set<string>>();
  for (const point of counted) {
    const set = views.get(point.ruleId) ?? new Set<string>();
    set.add(point.view);
    views.set(point.ruleId, set);
  }
  for (const [ruleId, set] of views) {
    if (set.size > 1) {
      const area = counted.find((point) => point.ruleId === ruleId)?.area ?? ruleId;
      warnings.push(`${area}在正面與側面都有計入總量的點，請確認沒有重複計算。`);
    }
  }
  return warnings;
}

export function clinicalNotices(counted: InjectionPoint[]) {
  const notes: string[] = [];
  if (counted.some((point) => point.ruleId.startsWith("nose"))) notes.push(NOSE_VASCULAR_CAUTION);
  if (counted.some((point) => point.ruleId === "masseter")) notes.push(MASSETER_CAUTION);
  return notes;
}

export function doseScaleForRules(rules: InjectionRule[], counted: InjectionPoint[]) {
  const scale: Record<string, number> = {};
  for (const rule of rules) {
    const related = counted.filter((point) => point.ruleId === rule.id);
    if (!related.length || rule.defaultDose <= 0) {
      scale[rule.id] = related.length ? 1 : 0;
      continue;
    }
    if (rule.scope === "per-side") {
      const ratios = (["left", "right"] as const)
        .map((side) => {
          const subset = related.filter((point) => point.side === side);
          if (!subset.length) return 0;
          return sumDose(subset) / rule.defaultDose;
        })
        .filter((ratio) => ratio > 0);
      scale[rule.id] = ratios.length ? ratios.reduce((a, b) => a + b, 0) / ratios.length : 0;
    } else {
      scale[rule.id] = sumDose(related) / rule.defaultDose;
    }
  }
  return scale;
}

export function refreshRuleMeta(points: InjectionPoint[], rules: InjectionRule[]) {
  const byId = new Map(rules.map((rule) => [rule.id, rule]));
  return points.map((point) => {
    const rule = byId.get(point.ruleId);
    if (!rule) return point;
    return {
      ...point,
      group: rule.group,
      area: rule.area,
      areaMin: rule.doseMin,
      areaMax: rule.doseMax,
      areaDefault: rule.defaultDose,
      depth: point.depthTouched ? point.depth : rule.depth,
      caution: rule.caution,
      simNote: rule.simNote,
      product: rule.product,
      unit: rule.unit,
    };
  });
}

export function exportRows(rules: InjectionRule[], counted: InjectionPoint[]) {
  return rules
    .map((rule) => {
      const related = counted.filter((point) => point.ruleId === rule.id);
      if (!related.length) return null;
      let doseText = "";
      if (rule.scope === "per-side") {
        const parts = (["left", "right"] as const)
          .map((side) => {
            const subset = related.filter((point) => point.side === side);
            if (!subset.length) return "";
            return `${sideLabel(side)} ${formatDose(sumDose(subset), rule.unit)}`;
          })
          .filter(Boolean);
        doseText = parts.join(" · ");
      } else {
        doseText = formatDose(sumDose(related), rule.unit);
      }
      return { rule, doseText, depth: related[0]?.depth || rule.depth };
    })
    .filter((row): row is { rule: InjectionRule; doseText: string; depth: string } => Boolean(row));
}
