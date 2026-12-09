import type { Hour, Nudge } from './optics';

export type EyeId = 'OD' | 'OS';
export type DistanceSource = 'camera-calibrated' | 'tape' | 'camera-rough' | 'camera-arm';
export type Confidence = 'stable' | 'fair' | 'limited';

export interface Trial {
  kind: 'blur' | 'clear';
  cm: number;
  source: DistanceSource;
}

export interface EyeResult {
  measurable: boolean;
  sphere: number;
  sphereLow: number;
  sphereHigh: number;
  plusUnknown: boolean;
  cylinder: number;
  cylinderLow: number;
  cylinderHigh: number;
  axis: number | null;
  axisSlack: number;
  add: number;
  addLow: number;
  addHigh: number;
  workingCm: number;
  nearCm: number | null;
  aa: number | null;
  confidence: Confidence;
  notes: string[];
  fanSpecified: boolean;
  meridians: {
    hour: Hour;
    distanceCm: number | null;
    diopter: number | null;
    censored: boolean;
    trials: Trial[];
  }[];
}

export interface RefractionRecord {
  type: 'refraction';
  id: string;
  createdAt: string;
  age: number;
  pxPerMm: number;
  distanceSource: DistanceSource;
  eyes: Partial<Record<EyeId, EyeResult>>;
}

export interface AcuityEye {
  decimal: number;
  logMAR: number;
  snellen6: number;
  snellen20: number;
  distanceCm: number;
  withGlasses: boolean;
  optotype: 'E' | 'C';
}

export interface AcuityRecord {
  type: 'acuity';
  id: string;
  createdAt: string;
  eyes: Partial<Record<EyeId, AcuityEye>>;
}

export interface DuochromeRecord {
  type: 'duochrome';
  id: string;
  createdAt: string;
  choice: 'red' | 'green' | 'equal';
  withGlasses: boolean;
  distanceCm: number;
}

export interface AmslerRecord {
  type: 'amsler';
  id: string;
  createdAt: string;
  eyes: Partial<Record<EyeId, { marked: number }>>;
}

export interface ColorRecord {
  type: 'color';
  id: string;
  createdAt: string;
  correct: number;
  total: number;
  demoFailed: boolean;
}

export type HistoryItem =
  | RefractionRecord
  | AcuityRecord
  | DuochromeRecord
  | AmslerRecord
  | ColorRecord;

export interface CameraProfile {
  k: number;
  feature: 'iris' | 'eye-width';
  detectWidth: number;
  calibratedAtMm: number;
  createdAt: string;
  stability: number;
  /** tape: measured 40 cm. arm: card at a straight arm, about 60 cm. */
  method?: 'tape' | 'arm';
}

export interface Store {
  theme: 'auto' | 'light' | 'dark';
  pxPerMm: number | null;
  camera: CameraProfile | null;
  history: HistoryItem[];
}

export interface EyeDraft {
  fanSame: boolean;
  fanHour: Hour | null;
  fanNudge: Nudge;
  trialsA: Trial[];
  trialsB: Trial[];
  near: number[];
  neverClear: boolean;
}
