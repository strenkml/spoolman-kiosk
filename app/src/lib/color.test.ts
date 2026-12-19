import { describe, it, expect } from 'vitest';
import { hexToHsv, hsvToHex } from './color';

describe('hsvToHex', () => {
  it('converts the primaries, white and black', () => {
    expect(hsvToHex({ h: 0, s: 1, v: 1 })).toBe('FF0000');
    expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe('00FF00');
    expect(hsvToHex({ h: 240, s: 1, v: 1 })).toBe('0000FF');
    expect(hsvToHex({ h: 0, s: 0, v: 1 })).toBe('FFFFFF');
    expect(hsvToHex({ h: 200, s: 0.5, v: 0 })).toBe('000000');
  });

  it('wraps and clamps out-of-range input', () => {
    expect(hsvToHex({ h: 360, s: 2, v: 2 })).toBe('FF0000');
    expect(hsvToHex({ h: -120, s: 1, v: 1 })).toBe('0000FF');
  });
});

describe('hexToHsv', () => {
  it('parses with or without #, and ignores alpha', () => {
    expect(hexToHsv('#00ff00')).toEqual({ h: 120, s: 1, v: 1 });
    expect(hexToHsv('0000FFCC')).toEqual({ h: 240, s: 1, v: 1 });
    expect(hexToHsv('808080')).toMatchObject({ h: 0, s: 0 });
  });

  it('rejects anything that is not a hex color', () => {
    expect(hexToHsv('')).toBeNull();
    expect(hexToHsv('FFF')).toBeNull();
    expect(hexToHsv('GG0000')).toBeNull();
  });

  it('round-trips through hsvToHex', () => {
    for (const hex of ['E02020', 'FF8000', '2060E0', '8040C0', '123456', 'FFD900']) {
      expect(hsvToHex(hexToHsv(hex)!)).toBe(hex);
    }
  });
});
