import {
  ageAddBand,
  axisFromSelection,
  ceilQuarter,
  farPointSpectacleDiopters,
  floorQuarter,
  hofstetter,
  lineLabel,
  median,
  normalizeAxis,
  perpendicularHour,
  roundQuarter,
  type Hour,
  type Nudge,
} from './optics';
import type { Confidence, DistanceSource, EyeResult, Trial } from './types';

export interface BuildEyeInput {
  age: number;
  fanHour: Hour | null;
  fanNudge: Nudge;
  hourA: Hour;
  hourB: Hour;
  trialsA: Trial[];
  trialsB: Trial[];
  nearCms: number[];
  workingCm: number;
  neverClear: boolean;
}

interface Interval {
  mid: number;
  low: number;
  high: number;
  /** Trial-to-trial scatter only. Shared bias is kept out of the cylinder difference. */
  randomHalf: number;
  censored: boolean;
  plusUnknown: boolean;
  cm: number | null;
  n: number;
}

function systematicSph(trials: Trial[]): { sph: number; level: 'rough' | 'arm' | 'ok' } {
  if (trials.some((t) => t.source === 'camera-rough')) return { sph: 1, level: 'rough' };
  if (trials.some((t) => t.source === 'camera-arm')) return { sph: 0.75, level: 'arm' };
  return { sph: 0.5, level: 'ok' };
}

function interpret(trials: Trial[]):
  | { kind: 'blur'; diopters: number[]; cms: number[] }
  | { kind: 'censored'; cm: number }
  | null {
  const blur = trials.filter((t) => t.kind === 'blur');
  const clear = trials.filter((t) => t.kind === 'clear');
  if (!blur.length && !clear.length) return null;
  if (!blur.length) return { kind: 'censored', cm: Math.max(...clear.map((t) => t.cm)) };
  if (clear.length) {
    const maxClear = Math.max(...clear.map((t) => t.cm));
    const maxBlur = Math.max(...blur.map((t) => t.cm));
    if (maxClear > maxBlur + 5 && blur.length < 3) {
      return { kind: 'censored', cm: maxClear };
    }
  }
  return {
    kind: 'blur',
    diopters: blur.map((t) => farPointSpectacleDiopters(t.cm / 100)),
    cms: blur.map((t) => t.cm),
  };
}

function meridianInterval(trials: Trial[], systematic: number): Interval {
  const interp = interpret(trials);
  if (!interp) {
    return { mid: 0, low: 0, high: 0, randomHalf: 0.5, censored: true, plusUnknown: true, cm: null, n: 0 };
  }
  if (interp.kind === 'censored') {
    const bound = farPointSpectacleDiopters(interp.cm / 100);
    return {
      mid: 0,
      low: bound - 0.25,
      high: 0,
      randomHalf: Math.abs(bound),
      censored: true,
      plusUnknown: true,
      cm: interp.cm,
      n: trials.length,
    };
  }
  const mid = median(interp.diopters);
  const half =
    interp.diopters.length >= 2
      ? (Math.max(...interp.diopters) - Math.min(...interp.diopters)) / 2
      : 0.35;
  const extra = interp.diopters.length < 3 ? 0.25 : 0;
  const randomHalf = half + extra;
  const u = Math.max(systematic, randomHalf);
  return {
    mid,
    low: mid - u,
    high: mid + u,
    randomHalf,
    censored: false,
    plusUnknown: false,
    cm: median(interp.cms),
    n: interp.diopters.length,
  };
}

function dominantSource(trials: Trial[]): DistanceSource {
  if (trials.some((t) => t.source === 'camera-rough')) return 'camera-rough';
  if (trials.some((t) => t.source === 'camera-arm')) return 'camera-arm';
  if (trials.some((t) => t.source === 'camera-calibrated')) return 'camera-calibrated';
  return 'tape';
}

export function buildEyeResult(input: BuildEyeInput): EyeResult {
  const emptyMeridians = [
    { hour: input.hourA, distanceCm: null, diopter: null, censored: true, trials: input.trialsA },
    { hour: input.hourB, distanceCm: null, diopter: null, censored: true, trials: input.trialsB },
  ];

  if (input.neverClear) {
    return {
      measurable: false,
      sphere: 0,
      sphereLow: 0,
      sphereHigh: 0,
      plusUnknown: true,
      cylinder: 0,
      cylinderLow: 0,
      cylinderHigh: 0,
      axis: null,
      axisSlack: 0,
      add: 0,
      addLow: 0,
      addHigh: 0,
      workingCm: input.workingCm,
      nearCm: null,
      aa: null,
      confidence: 'limited',
      notes: [
        '最近的距離仍然看不清楚，沒辦法分辨是很高的近視、調節不足的遠視，或其他原因。',
        '請給眼科醫師檢查，不要用這次結果配鏡。',
      ],
      fanSpecified: input.fanHour != null,
      meridians: emptyMeridians,
    };
  }

  const allTrials = [...input.trialsA, ...input.trialsB];
  const sys = systematicSph(allTrials);
  const A = meridianInterval(input.trialsA, sys.sph);
  const B = meridianInterval(input.trialsB, sys.sph);
  const lessIsA = A.mid >= B.mid;
  const less = lessIsA ? A : B;
  const more = lessIsA ? B : A;
  const hourLess: Hour = lessIsA ? input.hourA : input.hourB;

  let sphere = roundQuarter(less.mid);
  let sphereLow = floorQuarter(less.low);
  let sphereHigh = ceilQuarter(Math.min(less.high, less.plusUnknown ? 0 : less.high));
  if (sphere < sphereLow) sphereLow = sphere;
  if (sphere > sphereHigh) sphereHigh = sphere;
  if (less.plusUnknown) sphereHigh = Math.min(sphereHigh, 0);

  const cylMid = more.mid - less.mid;
  const cylFloor = sys.level === 'rough' ? 0.75 : sys.level === 'arm' ? 0.5 : 0.25;
  const correlated = !A.censored && !B.censored;
  let cylLow = correlated ? cylMid - Math.max(cylFloor, Math.hypot(A.randomHalf, B.randomHalf)) : more.low - less.high;
  let cylHigh = correlated
    ? Math.min(0, cylMid + Math.max(cylFloor, Math.hypot(A.randomHalf, B.randomHalf)))
    : Math.min(0, more.high - less.low);
  let cylinder = roundQuarter(cylMid);
  if (cylinder > 0) cylinder = 0;
  let cylinderLow = floorQuarter(cylLow);
  let cylinderHigh = ceilQuarter(cylHigh);
  if (cylinderHigh > 0) cylinderHigh = 0;
  if (cylinder < cylinderLow) cylinderLow = cylinder;
  if (cylinder > cylinderHigh) cylinderHigh = cylinder;
  if (cylinder === 0) cylinderHigh = Math.min(0, cylinderHigh);

  const fanSpecified = input.fanHour != null;
  let axis: number | null = null;
  let axisSlack = 0;
  if (cylinder !== 0) {
    if (fanSpecified && input.fanHour) {
      const sharpAxis = axisFromSelection(input.fanHour, input.fanNudge);
      const perpAxis = normalizeAxis(sharpAxis + 90);
      axis = hourLess === input.hourA ? sharpAxis : perpAxis;
      axisSlack = Math.abs(cylinder) < 0.75 ? 20 : 15;
    } else {
      axis = axisFromSelection(hourLess, 0);
      axisSlack = 30;
    }
  }

  const near = summarizeNear({
    age: input.age,
    nearCms: input.nearCms,
    farCm: less.censored ? null : less.cm,
    workingCm: input.workingCm,
  });

  const width = sphereHigh - sphereLow;
  let confidence: Confidence = 'fair';
  if (sys.level === 'rough' || less.n < 2 || more.n < 2 || width >= 2.25 || (less.censored && more.censored)) {
    confidence = 'limited';
  } else if (
    sys.level === 'ok' &&
    !less.censored &&
    !more.censored &&
    less.n >= 3 &&
    more.n >= 3 &&
    width <= 1.5
  ) {
    confidence = 'stable';
  }

  const notes = buildNotes({
    age: input.age,
    confidence,
    rough: sys.level === 'rough',
    source: dominantSource(allTrials),
    plusUnknown: less.plusUnknown || more.plusUnknown,
    bothCensored: less.censored && more.censored,
    fanSpecified,
    cylinder,
    aa: near.aa,
    addMeasured: near.measured,
    nearInvalid: near.invalid,
    workingCm: input.workingCm,
  });

  return {
    measurable: true,
    sphere,
    sphereLow,
    sphereHigh,
    plusUnknown: less.plusUnknown,
    cylinder,
    cylinderLow,
    cylinderHigh,
    axis,
    axisSlack,
    add: near.add,
    addLow: near.addLow,
    addHigh: near.addHigh,
    workingCm: input.workingCm,
    nearCm: near.nearCm,
    aa: near.aa,
    confidence,
    notes,
    fanSpecified,
    meridians: [
      {
        hour: input.hourA,
        distanceCm: A.cm,
        diopter: A.censored ? null : A.mid,
        censored: A.censored,
        trials: input.trialsA,
      },
      {
        hour: input.hourB,
        distanceCm: B.cm,
        diopter: B.censored ? null : B.mid,
        censored: B.censored,
        trials: input.trialsB,
      },
    ],
  };
}

function summarizeNear(args: {
  age: number;
  nearCms: number[];
  farCm: number | null;
  workingCm: number;
}): {
  add: number;
  addLow: number;
  addHigh: number;
  aa: number | null;
  nearCm: number | null;
  measured: number | null;
  invalid: boolean;
} {
  const band = ageAddBand(args.age);
  const demand = 100 / args.workingCm;
  if (!args.nearCms.length) {
    const mid = args.age >= 40 ? roundQuarter((band.low + band.high) / 2) : 0;
    return {
      add: mid,
      addLow: floorQuarter(band.low),
      addHigh: ceilQuarter(band.high),
      aa: null,
      nearCm: null,
      measured: null,
      invalid: false,
    };
  }
  const nearCm = median(args.nearCms);
  const nearM = nearCm / 100;
  const farM = args.farCm != null ? args.farCm / 100 : null;
  if (farM != null && nearM >= farM - 0.01) {
    const mid = args.age >= 40 ? roundQuarter((band.low + band.high) / 2) : 0;
    return {
      add: mid,
      addLow: floorQuarter(band.low),
      addHigh: ceilQuarter(band.high),
      aa: null,
      nearCm,
      measured: null,
      invalid: true,
    };
  }
  const raw = 1 / nearM - (farM ? 1 / farM : 0);
  if (!(raw > 0)) {
    return {
      add: 0,
      addLow: 0,
      addHigh: 0,
      aa: null,
      nearCm,
      measured: null,
      invalid: true,
    };
  }
  const measured = Math.max(0, demand - raw / 2);
  let addLow = Math.max(0, measured - 0.5);
  let addHigh = measured + 0.5;
  if (args.age >= 40 && Math.abs(measured - (band.low + band.high) / 2) > 1) {
    addLow = Math.min(addLow, band.low);
    addHigh = Math.max(addHigh, band.high);
  }
  if (args.age < 38) {
    addHigh = Math.min(addHigh, Math.max(measured, 0.5));
  }
  return {
    add: roundQuarter(measured),
    addLow: floorQuarter(addLow),
    addHigh: ceilQuarter(addHigh),
    aa: raw,
    nearCm,
    measured,
    invalid: false,
  };
}

function buildNotes(args: {
  age: number;
  confidence: Confidence;
  rough: boolean;
  source: DistanceSource;
  plusUnknown: boolean;
  bothCensored: boolean;
  fanSpecified: boolean;
  cylinder: number;
  aa: number | null;
  addMeasured: number | null;
  nearInvalid: boolean;
  workingCm: number;
}): string[] {
  const notes = [
    '度數已換算到約 12 mm 的鏡片平面，並四捨五入到 25 度（0.25 D）。「度」是屈光度 × 100，和角度的「°」不同。',
    '這是裸眼遠點估計，不是處方。請由眼科醫師或驗光師驗光後再配鏡。',
  ];
  if (args.rough || args.source === 'camera-rough') {
    notes.push('這次沒有用捲尺或卡片校正距離，只靠眼睛大小大概估。誤差可能超過 100 度。');
  } else if (args.source === 'camera-arm') {
    notes.push('這次把伸直的手臂當成約 60 公分，再用卡片長度幫忙對距離。比捲尺粗，度數可能差大約 75 度。');
  } else if (args.source === 'camera-calibrated') {
    notes.push('距離用你校正過的前置鏡頭估算，並以多次中位數減少晃動。手沒拿穩或臉沒正對時，仍可能偏 25–50 度。');
  } else {
    notes.push('距離用你輸入的捲尺讀數。讀數本身可以很準，但「剛剛變清楚」的判斷通常仍有約 ±50 度的空間。');
  }
  if (args.confidence === 'stable') {
    notes.push('幾次結果相當接近。重複性好只代表沒有亂跳，不能把系統誤差消掉。');
  }
  if (args.bothCensored || args.plusUnknown) {
    notes.push(
      '在測得到的距離內沒有穩定的模糊點，所以沒有測到明顯近視。40 歲以下的遠視會被眼睛的調節掩蓋，這個方法量不到，請不要把 0 度解讀成「沒有遠視」。',
    );
  }
  if (!args.fanSpecified && args.cylinder !== 0) {
    notes.push('放射狀線看起來差不多，散光軸只依水平與垂直兩個方向估計，斜向散光比較不可靠。');
  }
  if (!args.fanSpecified && args.cylinder === 0) {
    notes.push('兩個方向的遠點很接近，而且放射圖沒有明顯較黑的線，散光可能小於 25 度。');
  }
  if (args.nearInvalid) {
    notes.push('近點比遠點還遠，這次近距離測試沒有採用，老花改用年齡的常見範圍。');
  }
  if (args.aa != null && args.age < 38 && (args.addMeasured ?? 0) >= 0.5) {
    notes.push('你的年齡通常還不會有老花。近點偏遠，有時是因為沒有真的用力看近，不一定代表需要老花眼鏡。');
  }
  if (args.aa != null && args.age >= 40) {
    const band = ageAddBand(args.age);
    const hof = hofstetter(args.age);
    notes.push(
      `同齡常見的 40 公分加入度大約是 ${Math.round(band.low * 100)}–${Math.round(band.high * 100)} 度。以年齡估算的平均調節力約 ${hof.avg.toFixed(1)} D。`,
    );
    if (args.addMeasured != null && Math.abs(args.addMeasured - (band.low + band.high) / 2) > 1) {
      notes.push('近點算出的老花和同齡常見範圍差比較多，範圍因此放寬。');
    }
  }
  if (args.workingCm !== 40 && args.addMeasured != null) {
    notes.push(`老花加入度是依看 ${args.workingCm} 公分計算的。看更近需要更高的加入度。`);
  }
  return notes;
}

export function hoursForDraft(fanSame: boolean, fanHour: Hour | null): { A: Hour; B: Hour } {
  if (fanSame || fanHour == null) return { A: 6, B: 3 };
  return { A: fanHour, B: perpendicularHour(fanHour) };
}

export function meridianTitle(hour: Hour): string {
  return lineLabel(hour);
}
