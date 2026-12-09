import { describe, expect, it } from "vitest";
import { GROUPS } from "../src/config/groups";
import { DEFAULT_RULES, NOSE_VASCULAR_CAUTION } from "../src/config/injectionRules";
import { analyzeProfile, anteriorSignX, chinProjectionMm, mmBehindELine, profileFromManual } from "../src/lib/clinical";
import {
  areaRows,
  buildPoints,
  dosesForRule,
  formatDose,
  planWarnings,
  productTotals,
  ruleApplies,
  selectPoints,
  splitAmount,
} from "../src/lib/plan";
import { WARP_KINDS, type GroupId, type Landmark } from "../src/types";
import { EFFECTS } from "../server/logic.mjs";

function mesh(): Landmark[] {
  return Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
}

describe("dose splits", () => {
  it("keeps glabella shares and masseter totals", () => {
    expect(splitAmount(12, [4, 2, 2, 2, 2], "U")).toEqual([4, 2, 2, 2, 2]);
    expect(splitAmount(25, [1, 1, 1], "U")).toEqual([8, 8, 9]);
    expect(splitAmount(0.3, [1, 1], "cc")).toEqual([0.15, 0.15]);
    const glabella = DEFAULT_RULES.find((rule) => rule.id === "glabella")!;
    expect(dosesForRule(glabella)).toEqual([4, 2, 2, 2, 2]);
    const masseter = DEFAULT_RULES.find((rule) => rule.id === "masseter")!;
    const doses = dosesForRule(masseter);
    expect(doses.slice(0, 3).reduce((a, b) => a + b, 0)).toBe(25);
    expect(doses.slice(3).reduce((a, b) => a + b, 0)).toBe(25);
  });

  it("keeps defaults inside published ranges", () => {
    for (const rule of DEFAULT_RULES) {
      expect(rule.doseMin).toBeLessThanOrEqual(rule.defaultDose);
      expect(rule.defaultDose).toBeLessThanOrEqual(rule.doseMax);
      expect(rule.anchors.length).toBeGreaterThan(0);
      expect(WARP_KINDS).toContain(rule.warp);
      for (const anchor of rule.anchors) expect(anchor.index).toBeGreaterThanOrEqual(0);
      for (const anchor of rule.anchors) expect(anchor.index).toBeLessThan(478);
    }
  });
});

describe("six treatment groups", () => {
  const required: Record<GroupId, string[]> = {
    "upper-toxin": ["forehead", "glabella", "crows"],
    "tear-fold": ["tear", "nasolabial"],
    midface: ["cheek", "temple"],
    nose: ["nose-radix", "nose-dorsum", "nose-tip"],
    lips: ["lips"],
    contour: ["chin", "jawline", "masseter"],
  };

  it("covers every area the clinic treats", () => {
    expect(GROUPS.map((group) => group.id)).toEqual(Object.keys(required));
    for (const [group, ids] of Object.entries(required)) {
      for (const id of ids) {
        const rule = DEFAULT_RULES.find((item) => item.id === id);
        expect(rule?.group).toBe(group);
        expect(rule?.enabled).toBe(true);
        expect(rule?.depth.length).toBeGreaterThan(0);
        expect(EFFECTS[id]).toBeTruthy();
      }
    }
    for (const id of required.nose) {
      expect(DEFAULT_RULES.find((rule) => rule.id === id)?.caution).toContain("血管");
    }
    expect(NOSE_VASCULAR_CAUTION).toContain("視力");
  });

  it("places a point for every enabled anchor", () => {
    const landmarks = mesh();
    const front = buildPoints(DEFAULT_RULES, landmarks, "front");
    const expected = DEFAULT_RULES.filter((rule) => ruleApplies(rule, "front")).reduce((sum, rule) => sum + rule.anchors.length, 0);
    expect(front).toHaveLength(expected);
    const side = buildPoints(DEFAULT_RULES, landmarks, "side");
    expect(new Set(side.map((point) => point.ruleId))).toEqual(new Set(["nose-radix", "nose-dorsum", "nose-tip", "lips", "chin", "jawline"]));
  });

  it("does not double count side points when a front photo exists", () => {
    const landmarks = mesh();
    const points = [...buildPoints(DEFAULT_RULES, landmarks, "front"), ...buildPoints(DEFAULT_RULES, landmarks, "side")];
    const groups = {
      "upper-toxin": true,
      "tear-fold": true,
      midface: true,
      nose: true,
      lips: true,
      contour: true,
    } as const;
    const selected = selectPoints({
      points,
      rules: DEFAULT_RULES,
      groups,
      dismissed: [],
      hasFront: true,
      hasSide: true,
    });
    expect(selected.counted.some((point) => point.view === "side" && point.ruleId === "lips")).toBe(false);
    expect(selected.visible.some((point) => point.view === "side" && point.ruleId === "lips")).toBe(true);
    const totals = productTotals(selected.counted);
    const ha = totals.find((item) => item.product === "ha")!;
    const lips = selected.counted.filter((point) => point.ruleId === "lips").reduce((sum, point) => sum + point.dose, 0);
    expect(lips).toBeCloseTo(0.6, 2);
    expect(ha.total).toBeGreaterThan(lips);
    expect(formatDose(ha.total, "cc")).toMatch(/cc$/);
    const rows = areaRows(DEFAULT_RULES, selected.counted);
    expect(rows.some((row) => row.rule.id === "masseter" && row.side === "left")).toBe(true);
    expect(planWarnings(DEFAULT_RULES, selected.counted).some((warning) => warning.includes("重複"))).toBe(false);
  });
});

describe("profile geometry", () => {
  it("reads a retrusive chin and lips behind the E-line", () => {
    const sample = profileFromManual({
      nose: { x: 0.3, y: 0.4 },
      upper: { x: 0.36, y: 0.52 },
      lower: { x: 0.37, y: 0.58 },
      chin: { x: 0.39, y: 0.7 },
    });
    const analysis = analyzeProfile(sample);
    expect(analysis.numbers.upperBehindMm).toBeGreaterThan(0);
    expect(analysis.numbers.chinProjectionMm).toBeLessThan(0);
    expect(analysis.cards.find((card) => card.id === "profile-read")?.detail).toContain("血管");
    const ahead = { x: 0.16, y: 0.58 };
    const sign = anteriorSignX(sample.nose, [sample.chin, sample.upper, sample.lower]);
    const mm = mmBehindELine(ahead, sample.nose, sample.chin, 80 / 0.4, -sign);
    expect(mm).toBeLessThan(0);
    expect(chinProjectionMm(sample.chin, sample.subnasale, sign, 200)).toBeLessThan(0);
  });
});
