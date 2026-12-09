import { describe, expect, it } from "vitest";
import { assessSide, frontAnalysis } from "../src/lib/clinical";
import type { Landmark } from "../src/types";

function balanced(): Landmark[] {
  const landmarks = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const put = (index: number, x: number, y: number) => {
    landmarks[index] = { x, y, z: 0 };
  };
  put(9, 0.5, 0.4);
  put(10, 0.5, 0.3234);
  put(2, 0.5, 0.58);
  put(152, 0.5, 0.76);
  put(0, 0.5, 0.62);
  put(13, 0.5, 0.66);
  put(17, 0.5, 0.7);
  put(1, 0.5, 0.52);
  put(234, 0.2, 0.5);
  put(454, 0.8, 0.5);
  put(33, 0.32, 0.42);
  put(263, 0.68, 0.42);
  put(133, 0.44, 0.42);
  put(362, 0.56, 0.42);
  put(61, 0.4, 0.64);
  put(291, 0.6, 0.64);
  put(172, 0.3, 0.7);
  put(397, 0.7, 0.7);
  put(54, 0.28, 0.34);
  put(284, 0.72, 0.34);
  put(107, 0.42, 0.38);
  put(336, 0.58, 0.38);
  put(70, 0.34, 0.38);
  put(300, 0.66, 0.38);
  return landmarks;
}

describe("front proportions", () => {
  it("scores a symmetric schematic face as balanced", () => {
    const analysis = frontAnalysis(balanced());
    expect(analysis.numbers.upperThird).toBeGreaterThan(0.3);
    expect(analysis.numbers.upperThird).toBeLessThan(0.36);
    expect(analysis.numbers.middleThird).toBeGreaterThan(0.3);
    expect(analysis.numbers.lowerThird).toBeGreaterThan(0.3);
    expect(analysis.numbers.fifthDeviation).toBeLessThan(1);
    expect(analysis.numbers.symmetry).toBeGreaterThan(95);
  });

  it("rejects a frontal mesh as a profile", () => {
    expect(assessSide(balanced())).toBe("unreliable");
  });
});
