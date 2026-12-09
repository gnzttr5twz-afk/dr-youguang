import { describe, expect, it } from 'vitest';
import {
  arcminToMm,
  axisFromSelection,
  farPointSpectacleDiopters,
  normalizeAxis,
  optotypeHeightMm,
  perpendicularHour,
  roughDistanceMm,
  roundQuarter,
} from './optics';
import { buildEyeResult } from './rx';
import { oralPhrase, sphereHeadline } from './format';
import type { Trial } from './types';

const tape = (cm: number, kind: Trial['kind'] = 'blur'): Trial => ({
  kind,
  cm,
  source: 'tape',
});

describe('rounding and vertex', () => {
  it('rounds halves away from zero', () => {
    expect(roundQuarter(-3.125)).toBe(-3.25);
    expect(roundQuarter(-3.1)).toBe(-3);
    expect(roundQuarter(0.125)).toBe(0.25);
    expect(roundQuarter(-0.12)).toBe(0);
  });

  it('converts a known far point to spectacle refraction', () => {
    const at18 = farPointSpectacleDiopters(0.188);
    expect(at18).toBeCloseTo(-5, 2);
    const atThird = farPointSpectacleDiopters(1 / 3);
    expect(atThird).toBeCloseTo(-2.9, 1);
    expect(roundQuarter(atThird)).toBe(-3);
  });
});

describe('clock dial axis', () => {
  it('follows the rule of 30', () => {
    expect(axisFromSelection(6, 0)).toBe(180);
    expect(axisFromSelection(3, 0)).toBe(90);
    expect(axisFromSelection(1, 0)).toBe(30);
    expect(axisFromSelection(2, 0)).toBe(60);
    expect(axisFromSelection(4, 0)).toBe(120);
    expect(axisFromSelection(5, 0)).toBe(150);
  });

  it('nudges to the halfway axis, including the wrap at 180', () => {
    expect(axisFromSelection(6, 1)).toBe(15);
    expect(axisFromSelection(1, -1)).toBe(15);
    expect(axisFromSelection(5, 1)).toBe(165);
    expect(axisFromSelection(3, 1)).toBe(105);
  });

  it('maps perpendicular clock lines', () => {
    expect(perpendicularHour(6)).toBe(3);
    expect(perpendicularHour(1)).toBe(4);
    expect(perpendicularHour(3)).toBe(6);
    expect(normalizeAxis(180 + 90)).toBe(90);
  });
});

describe('optotype size', () => {
  it('matches the classic 6 m 20/20 letter', () => {
    expect(optotypeHeightMm(1, 6000)).toBeCloseTo(8.73, 1);
    expect(arcminToMm(1, 6000)).toBeCloseTo(1.745, 2);
  });
});

describe('rough distance', () => {
  it('round-trips a known iris size', () => {
    const width = 640;
    const real = 11.7;
    const distance = 400;
    const hfov = 73;
    const focal = width / 2 / Math.tan(((hfov / 2) * Math.PI) / 180);
    const px = (real * focal) / distance;
    expect(roughDistanceMm(px, width, real, hfov)).toBeCloseTo(distance, 4);
  });
});

describe('prescription assembly', () => {
  it('estimates myopia, cylinder and add from repeated far points', () => {
    const eye = buildEyeResult({
      age: 46,
      fanHour: 6,
      fanNudge: 0,
      hourA: 6,
      hourB: 3,
      trialsA: [tape(50), tape(48), tape(52)],
      trialsB: [tape(28), tape(27), tape(29)],
      nearCms: [22, 23, 21],
      workingCm: 40,
      neverClear: false,
    });
    expect(eye.measurable).toBe(true);
    expect(eye.sphere).toBe(-2);
    expect(eye.cylinder).toBe(-1.5);
    expect(eye.axis).toBe(180);
    expect(eye.sphereLow).toBeLessThanOrEqual(-2);
    expect(eye.sphereHigh).toBeGreaterThanOrEqual(-2);
    expect(eye.add).toBe(1.25);
    expect(eye.confidence).toBe('stable');
    const head = sphereHeadline(eye);
    expect(head.kicker).toBe('近視');
    expect(head.degree).toBe(200);
    expect(oralPhrase(eye)).toBe('近視 200 度、散光 150 度、軸 180°');
  });

  it('flips the axis when the sharper clock line is actually the more myopic meridian', () => {
    const eye = buildEyeResult({
      age: 30,
      fanHour: 6,
      fanNudge: 0,
      hourA: 6,
      hourB: 3,
      trialsA: [tape(25), tape(25), tape(26)],
      trialsB: [tape(50), tape(50), tape(52)],
      nearCms: [12, 12, 13],
      workingCm: 40,
      neverClear: false,
    });
    expect(eye.axis).toBe(90);
    expect(eye.sphere).toBeCloseTo(-2, 2);
    expect(eye.cylinder).toBeLessThan(-1);
    expect(eye.add).toBe(0);
  });

  it('does not invent hyperopia when the chart stays clear', () => {
    const eye = buildEyeResult({
      age: 24,
      fanHour: null,
      fanNudge: 0,
      hourA: 6,
      hourB: 3,
      trialsA: [tape(200, 'clear'), tape(200, 'clear'), tape(180, 'clear')],
      trialsB: [tape(200, 'clear'), tape(200, 'clear'), tape(200, 'clear')],
      nearCms: [12, 11, 12],
      workingCm: 40,
      neverClear: false,
    });
    expect(eye.sphere).toBe(0);
    expect(eye.plusUnknown).toBe(true);
    expect(eye.cylinder).toBe(0);
    expect(sphereHeadline(eye).kicker).toContain('未測得');
    expect(eye.notes.some((n) => n.includes('遠視'))).toBe(true);
  });

  it('treats one clear meridian as simple myopic astigmatism without a plus number', () => {
    const eye = buildEyeResult({
      age: 32,
      fanHour: 6,
      fanNudge: 0,
      hourA: 6,
      hourB: 3,
      trialsA: [tape(200, 'clear'), tape(200, 'clear'), tape(200, 'clear')],
      trialsB: [tape(40), tape(40), tape(42)],
      nearCms: [14, 14, 15],
      workingCm: 40,
      neverClear: false,
    });
    expect(eye.sphere).toBe(0);
    expect(eye.plusUnknown).toBe(true);
    expect(eye.cylinder).toBeLessThanOrEqual(-2);
    expect(eye.axis).toBe(180);
  });

  it('refuses a number when nothing is ever clear', () => {
    const eye = buildEyeResult({
      age: 55,
      fanHour: null,
      fanNudge: 0,
      hourA: 6,
      hourB: 3,
      trialsA: [],
      trialsB: [],
      nearCms: [],
      workingCm: 40,
      neverClear: true,
    });
    expect(eye.measurable).toBe(false);
    expect(eye.confidence).toBe('limited');
  });
});
