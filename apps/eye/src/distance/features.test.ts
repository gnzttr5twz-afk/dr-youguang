import { describe, expect, it } from 'vitest';
import { featuresFromLandmarks } from './features';

describe('iris features', () => {
  it('measures both irises and reports a forward-facing face', () => {
    const landmarks = Array.from({ length: 478 }, () => ({ x: 0, y: 0 }));
    landmarks[469] = { x: 0.2, y: 0.5 };
    landmarks[471] = { x: 0.1, y: 0.5 };
    landmarks[470] = { x: 0.15, y: 0.45 };
    landmarks[472] = { x: 0.15, y: 0.55 };
    landmarks[474] = { x: 0.7, y: 0.5 };
    landmarks[476] = { x: 0.6, y: 0.5 };
    landmarks[475] = { x: 0.65, y: 0.45 };
    landmarks[477] = { x: 0.65, y: 0.55 };
    const sample = featuresFromLandmarks(landmarks, 100, 100);
    expect(sample.irisPx).toBeCloseTo(10, 1);
    expect(sample.facing).toBe(true);
  });

  it('keeps the open eye when the other iris collapses', () => {
    const landmarks = Array.from({ length: 478 }, () => ({ x: 0, y: 0 }));
    landmarks[469] = { x: 0.2, y: 0.5 };
    landmarks[471] = { x: 0.1, y: 0.5 };
    landmarks[470] = { x: 0.15, y: 0.45 };
    landmarks[472] = { x: 0.15, y: 0.55 };
    landmarks[474] = { x: 0.62, y: 0.5 };
    landmarks[476] = { x: 0.6, y: 0.5 };
    landmarks[475] = { x: 0.61, y: 0.49 };
    landmarks[477] = { x: 0.61, y: 0.51 };
    const sample = featuresFromLandmarks(landmarks, 100, 100);
    expect(sample.irisPx).toBeGreaterThan(8);
    expect(sample.facing).toBe(false);
  });
});
