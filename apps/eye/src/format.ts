import { roundQuarter } from './optics';
import type { Confidence, EyeId, EyeResult } from './types';

export function formatD(d: number): string {
  const q = roundQuarter(d);
  const abs = Math.abs(q).toFixed(2);
  if (q > 0) return `+${abs}`;
  if (q < 0) return `−${abs}`;
  return '0.00';
}

export function formatDExact(d: number): string {
  if (!Number.isFinite(d)) return '—';
  const abs = Math.abs(d).toFixed(2);
  if (d > 0.005) return `+${abs}`;
  if (d < -0.005) return `−${abs}`;
  return '0.00';
}

export function degreeOf(d: number): number {
  return Math.round(Math.abs(roundQuarter(d)) * 100);
}

export function eyeName(eye: EyeId): string {
  return eye === 'OD' ? '右眼' : '左眼';
}

export function confidenceLabel(c: Confidence): string {
  if (c === 'stable') return '較穩定';
  if (c === 'fair') return '普通';
  return '僅供參考';
}

export interface SphereHeadline {
  kicker: string;
  degree: number | null;
  range: string;
}

export function sphereHeadline(eye: EyeResult): SphereHeadline {
  if (!eye.measurable) {
    return { kicker: '無法估計', degree: null, range: '最近仍看不清，沒有給度數' };
  }
  const range = sphereRangeText(eye);
  if (eye.sphere < -0.125) {
    return { kicker: '近視', degree: degreeOf(eye.sphere), range };
  }
  if (eye.sphere > 0.125) {
    return { kicker: '遠視', degree: degreeOf(eye.sphere), range };
  }
  return {
    kicker: eye.plusUnknown ? '未測得明顯近視' : '球面',
    degree: 0,
    range,
  };
}

export function sphereRangeText(eye: EyeResult): string {
  if (!eye.measurable) return '無法估計';
  const low = eye.sphereLow;
  const high = eye.sphereHigh;
  if (high <= -0.125) {
    return `估計範圍 近視 ${degreeOf(high)}–${degreeOf(low)} 度`;
  }
  if (low >= 0.125) {
    return `估計範圍 遠視 ${degreeOf(low)}–${degreeOf(high)} 度`;
  }
  const myo = low < -0.125 ? `近視 0–${degreeOf(low)} 度` : '近視不明顯';
  if (eye.plusUnknown) return `估計範圍 ${myo}；遠視無法用這個方法量到`;
  if (high > 0.125) return `估計範圍 ${myo}，也可能有遠視 0–${degreeOf(high)} 度`;
  return `估計範圍 ${myo}`;
}

export function cylinderText(eye: EyeResult): { degree: number; range: string; axis: string | null } {
  if (!eye.measurable || eye.cylinder === 0) {
    const mag = eye.measurable ? degreeOf(eye.cylinderLow) : 0;
    return {
      degree: 0,
      range: mag >= 25 ? `可能在 0–${mag} 度以內` : '不明顯（小於 25 度）',
      axis: null,
    };
  }
  const highDeg = degreeOf(eye.cylinderHigh);
  const lowDeg = degreeOf(eye.cylinderLow);
  const range =
    eye.cylinderHigh >= -0.125
      ? `估計範圍 0–${lowDeg} 度`
      : `估計範圍 ${highDeg}–${lowDeg} 度`;
  const axis =
    eye.axis == null ? null : `${eye.axis}°（±${eye.axisSlack}°）`;
  return { degree: degreeOf(eye.cylinder), range, axis };
}

/** Everyday sentence for the result screen, e.g. 右眼：近視約 200 度、散光約 75 度. */
export function plainEyeLine(eye: EyeId, result?: EyeResult): string {
  const name = eyeName(eye);
  if (!result) return `${name}：這次沒有測`;
  if (!result.measurable) return `${name}：這次看不出度數`;
  const head = sphereHeadline(result);
  const cyl = cylinderText(result);
  const bits: string[] = [];
  if (head.degree == null) bits.push('看不出度數');
  else if (head.degree === 0) bits.push('沒有測到明顯近視');
  else bits.push(`${head.kicker}約 ${head.degree} 度`);
  if (cyl.degree > 0) bits.push(`散光約 ${cyl.degree} 度`);
  let line = `${name}：${bits.join('、')}`;
  if (result.add >= 0.5) line += `。看近大約再加 ${degreeOf(result.add)} 度`;
  return line;
}

export function oralPhrase(eye: EyeResult): string {
  if (!eye.measurable) return '這次無法給出口語度數';
  const sph = sphereHeadline(eye);
  const cyl = cylinderText(eye);
  if (cyl.degree === 0) {
    if ((sph.degree ?? 0) === 0) return '球面約 0 度，散光不明顯';
    return `${sph.kicker} ${sph.degree} 度，散光不明顯`;
  }
  const axis = eye.axis == null ? '' : `、軸 ${eye.axis}°`;
  if ((sph.degree ?? 0) === 0) return `散光 ${cyl.degree} 度${axis}（球面約 0 度）`;
  return `${sph.kicker} ${sph.degree} 度、散光 ${cyl.degree} 度${axis}`;
}

export function standardLine(eye: EyeResult): string {
  if (!eye.measurable) return 'SPH —  CYL —  AXIS —';
  const axis = eye.axis == null || eye.cylinder === 0 ? '—' : `${eye.axis}°`;
  return `SPH ${formatD(eye.sphere)}   CYL ${formatD(eye.cylinder)}   AXIS ${axis}   ADD ${formatD(eye.add)}`;
}

export function addText(eye: EyeResult): string {
  const deg = degreeOf(eye.add);
  const low = degreeOf(eye.addLow);
  const high = degreeOf(eye.addHigh);
  if (deg === 0 && high < 25) return `看 ${eye.workingCm} 公分：目前不太需要加入度`;
  return `看 ${eye.workingCm} 公分：約 ${deg} 度（${formatD(eye.add)}），範圍 ${low}–${high} 度`;
}

export function liveDegree(cm: number | null): { degree: number | null; diopter: string; hint: string } {
  if (cm == null || !(cm >= 8 && cm <= 500)) {
    return { degree: null, diopter: '—', hint: '尚未量到距離' };
  }
  const s = -1 / (cm / 100);
  const vertex = s / (1 - 0.012 * s);
  const q = roundQuarter(vertex);
  return {
    degree: Math.round(Math.abs(q) * 100),
    diopter: formatD(q),
    hint: '若這就是遠點，約為近視',
  };
}
