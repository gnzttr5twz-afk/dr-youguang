import { describe, expect, it } from 'vitest';
import { guidanceMs, zhInt } from './speech';

describe('spoken numbers', () => {
  it('reads degrees the way the result is spoken', () => {
    expect(zhInt(0)).toBe('零');
    expect(zhInt(15)).toBe('十五');
    expect(zhInt(45)).toBe('四十五');
    expect(zhInt(100)).toBe('一百');
    expect(zhInt(125)).toBe('一百二十五');
    expect(zhInt(150)).toBe('一百五十');
    expect(zhInt(200)).toBe('二百');
    expect(zhInt(250)).toBe('二百五十');
  });
});

describe('guidance timer', () => {
  it('bounds the wait so the next line is not tied to a speech end event', () => {
    expect(guidanceMs('好')).toBeGreaterThanOrEqual(800);
    expect(guidanceMs('把手機拿遠到線變模糊，再慢慢靠近。')).toBeLessThan(18000);
    expect(guidanceMs('x'.repeat(500))).toBe(18000);
  });
});
