export interface NormPoint {
  x: number;
  y: number;
}

export interface FeatureSample {
  irisPx: number | null;
  eyeWidthPx: number | null;
  facing: boolean;
}

const LEFT_IRIS_RIM = [469, 470, 471, 472];
const RIGHT_IRIS_RIM = [474, 475, 476, 477];

function pixelDist(a: NormPoint, b: NormPoint, w: number, h: number): number {
  return Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);
}

function rimDiameter(landmarks: NormPoint[], indices: number[], w: number, h: number): number | null {
  let max = 0;
  for (let i = 0; i < indices.length; i++) {
    for (let j = i + 1; j < indices.length; j++) {
      const a = landmarks[indices[i]];
      const b = landmarks[indices[j]];
      if (!a || !b) return null;
      max = Math.max(max, pixelDist(a, b, w, h));
    }
  }
  return max > 1 ? max : null;
}

/** Average the two eyes, or keep the open eye when the other collapses (a wink). */
function combine(a: number | null, b: number | null): number | null {
  if (a && b) {
    const ratio = a / b;
    if (ratio < 0.72 || ratio > 1.38) return Math.max(a, b);
    return (a + b) / 2;
  }
  return a ?? b ?? null;
}

export function featuresFromLandmarks(landmarks: NormPoint[], w: number, h: number): FeatureSample {
  if (!landmarks || landmarks.length < 468 || !(w > 0) || !(h > 0)) {
    return { irisPx: null, eyeWidthPx: null, facing: false };
  }
  const leftIris = landmarks.length >= 478 ? rimDiameter(landmarks, LEFT_IRIS_RIM, w, h) : null;
  const rightIris = landmarks.length >= 478 ? rimDiameter(landmarks, RIGHT_IRIS_RIM, w, h) : null;
  const leftEye =
    landmarks[33] && landmarks[133] ? pixelDist(landmarks[33], landmarks[133], w, h) : null;
  const rightEye =
    landmarks[362] && landmarks[263] ? pixelDist(landmarks[362], landmarks[263], w, h) : null;
  const irisPx = combine(leftIris, rightIris);
  const eyeWidthPx = combine(leftEye, rightEye);
  const facing =
    leftIris != null &&
    rightIris != null &&
    leftIris / rightIris > 0.84 &&
    leftIris / rightIris < 1.19;
  return { irisPx, eyeWidthPx, facing };
}
