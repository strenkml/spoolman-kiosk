import { describe, it, expect } from 'vitest';
import { buildColorFields, parseColorFields } from './filament-colors';

describe('buildColorFields', () => {
  it('gives nothing, one color, or several with the direction', () => {
    expect(buildColorFields([], 'coaxial')).toEqual({});
    expect(buildColorFields([''], 'coaxial')).toEqual({});
    expect(buildColorFields(['FF0000'], 'longitudinal')).toEqual({ color_hex: 'FF0000' });
    expect(buildColorFields(['FF0000', '0000FF'], 'coaxial')).toEqual({
      multi_color_hexes: ['FF0000', '0000FF'], multi_color_direction: 'coaxial',
    });
  });
});

describe('parseColorFields', () => {
  it('accepts no color, one color, and a multi-color list', () => {
    expect(parseColorFields({})).toEqual({});
    expect(parseColorFields({ color_hex: '' })).toEqual({});
    expect(parseColorFields({ color_hex: '#ff8000' })).toEqual({ color_hex: 'FF8000' });
    expect(parseColorFields({ multi_color_hexes: ['#ff0000', '0000ffcc'], multi_color_direction: 'coaxial' }))
      .toEqual({ multi_color_hexes: ['FF0000', '0000FFCC'], multi_color_direction: 'coaxial' });
  });

  it('rejects what Spoolman would reject', () => {
    const two = ['FF0000', '0000FF'];
    expect(parseColorFields({ color_hex: 'GG0000' })).toBeNull();
    expect(parseColorFields({ color_hex: 'FFF' })).toBeNull();
    expect(parseColorFields({ multi_color_hexes: two })).toBeNull(); // no direction
    expect(parseColorFields({ multi_color_hexes: two, multi_color_direction: 'diagonal' })).toBeNull();
    expect(parseColorFields({ multi_color_hexes: ['FF0000'], multi_color_direction: 'coaxial' })).toBeNull();
    expect(parseColorFields({ multi_color_hexes: [...two, ...two, 'FFFFFF'], multi_color_direction: 'coaxial' })).toBeNull();
    expect(parseColorFields({ multi_color_hexes: ['FF0000', 'nope'], multi_color_direction: 'coaxial' })).toBeNull();
    expect(parseColorFields({ multi_color_hexes: 'FF0000,0000FF', multi_color_direction: 'coaxial' })).toBeNull();
    expect(parseColorFields({ color_hex: 'FF0000', multi_color_hexes: two, multi_color_direction: 'coaxial' })).toBeNull();
    expect(parseColorFields({ color_hex: 'FF0000', multi_color_direction: 'coaxial' })).toBeNull();
  });
});
