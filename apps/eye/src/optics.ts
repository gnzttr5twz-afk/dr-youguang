/** Screen-card and refraction helpers. Distances are in metres unless named otherwise. */

export const CARD_WIDTH_MM = 85.6;
export const CARD_HEIGHT_MM = 53.98;
/** Spectacle vertex distance used to convert an ocular far-point into a glasses-plane power. */
export const VERTEX_M = 0.012;
export const FAR_STROKE_ARCMIN = 4.5;
export const NEAR_TEXT_ARCMIN = 18;

export type Hour = 1 | 2 | 3 | 4 | 5 | 6;
export type Nudge = -1 | 0 | 1;

export function roundQuarter(d: number): number {
  if (!Number.isFinite(d)) return 0;
  const sign = d < 0 ? -1 : 1;
  const steps = Math.round((Math.abs(d) + 1e-9) / 0.25);
  const out = sign * steps * 0.25;
  return Object.is(out, -0) ? 0 : Number(out.toFixed(2));
}

export function floorQuarter(d: number): number {
  if (!Number.isFinite(d)) return 0;
  return Number((Math.floor((d + 1e-9) / 0.25) * 0.25).toFixed(2));
}

export function ceilQuarter(d: number): number {
  if (!Number.isFinite(d)) return 0;
  return Number((Math.ceil((d - 1e-9) / 0.25) * 0.25).toFixed(2));
}

/** Ocular refraction (negative = myopia) at the cornea, converted to the 12 mm spectacle plane. */
export function farPointSpectacleDiopters(distanceM: number, vertexM = VERTEX_M): number {
  if (!(distanceM >= 0.08 && distanceM <= 5)) {
    throw new Error('far point distance out of range');
  }
  const ocular = -1 / distanceM;
  const denom = 1 - vertexM * ocular;
  if (Math.abs(denom) < 1e-6) return ocular;
  return ocular / denom;
}

export function median(values: number[]): number {
  if (!values.length) throw new Error('empty');
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function normalizeAxis(deg: number): number {
  if (!Number.isFinite(deg)) return 180;
  let a = deg % 180;
  if (a < 0) a += 180;
  if (a < 1e-6 || Math.abs(a - 180) < 1e-6) return 180;
  return Math.round(a);
}

/**
 * Minus-cylinder axis from the clock dial, rule of 30.
 * `hour` is the smaller number of the darker line pair (6 stands for the 12–6 line → 180°).
 * Clinical sources: smaller clock hour × 30. 12–6 → 180, 3–9 → 90, 1–7 → 30.
 */
export function axisFromHour(hour: Hour): number {
  return hour === 6 ? 180 : hour * 30;
}

const HOUR_ORDER: Hour[] = [6, 1, 2, 3, 4, 5];

export function axisFromSelection(hour: Hour, nudge: Nudge): number {
  if (nudge === 0) return axisFromHour(hour);
  const idx = HOUR_ORDER.indexOf(hour);
  const toward = HOUR_ORDER[(idx + (nudge === 1 ? 1 : 5)) % 6];
  return halfwayAxis(axisFromHour(hour), axisFromHour(toward));
}

function halfwayAxis(a: number, b: number): number {
  let diff = b - a;
  if (diff > 90) diff -= 180;
  if (diff < -90) diff += 180;
  return normalizeAxis(a + diff / 2);
}

/** The clock line perpendicular to `hour` (3 hours away). */
export function perpendicularHour(hour: Hour): Hour {
  const map: Record<Hour, Hour> = { 1: 4, 2: 5, 3: 6, 4: 1, 5: 2, 6: 3 };
  return map[hour];
}

export function lineLabel(hour: Hour): string {
  switch (hour) {
    case 6:
      return '垂直線（12–6 點）';
    case 3:
      return '水平線（3–9 點）';
    case 1:
      return '1–7 點方向';
    case 2:
      return '2–8 點方向';
    case 4:
      return '4–10 點方向';
    case 5:
      return '5–11 點方向';
  }
}

/** Whole-letter height in millimetres for a decimal acuity at a given distance. */
export function optotypeHeightMm(decimal: number, distanceMm: number): number {
  if (!(decimal > 0) || !(distanceMm > 0)) return 0;
  const arcmin = 5 / decimal;
  return arcminToMm(arcmin, distanceMm);
}

export function arcminToMm(arcmin: number, distanceMm: number): number {
  const rad = (arcmin * Math.PI) / (180 * 60);
  return distanceMm * Math.tan(rad);
}

export function hofstetter(age: number): { min: number; avg: number; max: number } {
  return {
    min: 15 - 0.25 * age,
    avg: 18.5 - 0.3 * age,
    max: 25 - 0.4 * age,
  };
}

/** Typical near-add bands used in Taiwan optical shops for a 40 cm working distance. */
export function ageAddBand(age: number): { low: number; high: number } {
  if (age < 40) return { low: 0, high: 0 };
  if (age < 45) return { low: 0.75, high: 1 };
  if (age < 50) return { low: 1.25, high: 1.5 };
  if (age < 55) return { low: 1.75, high: 2 };
  if (age < 60) return { low: 2, high: 2.25 };
  return { low: 2.25, high: 2.5 };
}

/**
 * Rough front-camera distance from a calibrated-size facial feature.
 * `featurePx` is measured on a canvas of `detectWidth`. HFOV is an assumption, not the phone's true value.
 */
export function roughDistanceMm(
  featurePx: number,
  detectWidth: number,
  realMm: number,
  hfovDeg = 73,
): number | null {
  if (!(featurePx > 2) || !(detectWidth > 0) || !(realMm > 0)) return null;
  const hfov = (hfovDeg * Math.PI) / 180;
  const focal = detectWidth / 2 / Math.tan(hfov / 2);
  return (realMm * focal) / featurePx;
}

export const ASSUMED_IRIS_MM = 11.7;
export const ASSUMED_EYE_WIDTH_MM = 28.5;
export const DETECT_WIDTH = 640;
