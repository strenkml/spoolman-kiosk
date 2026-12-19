/**
 * How Spoolman describes multi-color filament:
 * - coaxial: the colors are coextruded side by side (half-and-half silk).
 * - longitudinal: the color changes along the strand.
 */
export type ColorDirection = 'coaxial' | 'longitudinal';

/** Color fields of a filament as Spoolman takes them. Hex has no #. */
export interface ColorFields {
  color_hex?: string;
  multi_color_hexes?: string[];
  multi_color_direction?: ColorDirection;
}

export const MIN_MULTI_COLORS = 2;
export const MAX_MULTI_COLORS = 4;

const HEX = /^[0-9A-F]{6}([0-9A-F]{2})?$/;

function normalizeHex(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const hex = v.trim().replace(/^#/, '').toUpperCase();
  return HEX.test(hex) ? hex : null;
}

const isDirection = (v: unknown): v is ColorDirection => v === 'coaxial' || v === 'longitudinal';

/** Turn the form's color list into filament fields: none, one color, or several with a direction. */
export function buildColorFields(colors: string[], direction: ColorDirection): ColorFields {
  const set = colors.filter(c => c !== '');
  if (set.length === 0) return {};
  if (set.length === 1) return { color_hex: set[0] };
  return { multi_color_hexes: set, multi_color_direction: direction };
}

/** Read and check the color fields of a request body. Returns null if they are not valid together. */
export function parseColorFields(raw: Record<string, unknown>): ColorFields | null {
  const { color_hex, multi_color_hexes, multi_color_direction } = raw;
  const hasSingle = color_hex !== undefined && color_hex !== null && color_hex !== '';
  const hasMulti = multi_color_hexes !== undefined && multi_color_hexes !== null;

  if (hasMulti) {
    if (hasSingle || !Array.isArray(multi_color_hexes) || !isDirection(multi_color_direction)) return null;
    if (multi_color_hexes.length < MIN_MULTI_COLORS || multi_color_hexes.length > MAX_MULTI_COLORS) return null;
    const hexes = multi_color_hexes.map(normalizeHex);
    if (hexes.some(h => h === null)) return null;
    return { multi_color_hexes: hexes as string[], multi_color_direction };
  }
  if (multi_color_direction !== undefined && multi_color_direction !== null) return null;
  if (!hasSingle) return {};
  const hex = normalizeHex(color_hex);
  return hex ? { color_hex: hex } : null;
}
