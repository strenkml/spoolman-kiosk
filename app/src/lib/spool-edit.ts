/** The spool fields the kiosk's Edit screen can change. */
const NUMBER_FIELDS = ['remaining_weight', 'spool_weight', 'price'] as const;
const TEXT_FIELDS = ['location', 'lot_nr', 'comment'] as const;

export type SpoolPatchResult =
  | { ok: true; patch: Record<string, number | string | null> }
  | { ok: false; error: string };

/**
 * Check the fields of an edit request and build the PATCH for Spoolman.
 * Fields that are missing are left alone; an empty number or text clears the
 * field. Anything else in the request is ignored.
 */
export function buildSpoolPatch(input: Record<string, unknown>): SpoolPatchResult {
  const patch: Record<string, number | string | null> = {};
  for (const key of NUMBER_FIELDS) {
    if (!(key in input)) continue;
    const value = input[key];
    if (value === null || value === '') {
      // Spoolman can't clear a weight it derives; only price and spool weight can be emptied.
      if (key === 'remaining_weight') return { ok: false, error: 'remaining_weight must be a number' };
      patch[key] = null;
      continue;
    }
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      return { ok: false, error: `${key} must be a number, 0 or more` };
    }
    patch[key] = value;
  }
  for (const key of TEXT_FIELDS) {
    if (!(key in input)) continue;
    const value = input[key];
    if (value === null) { patch[key] = null; continue; }
    if (typeof value !== 'string' || value.length > 256) {
      return { ok: false, error: `${key} must be text of at most 256 characters` };
    }
    patch[key] = value.trim() === '' ? null : value.trim();
  }
  if (Object.keys(patch).length === 0) return { ok: false, error: 'Nothing to change' };
  return { ok: true, patch };
}

/**
 * Move every tag of a spool to another spool. Stops at the first tag that
 * cannot be moved, so a half-moved set is reported, not hidden.
 */
export async function moveSpoolTags(
  uids: string[],
  link: (uid: string) => Promise<void>,
): Promise<{ moved: string[]; failed?: { uid: string; error: string } }> {
  const moved: string[] = [];
  for (const uid of uids) {
    try {
      await link(uid);
      moved.push(uid);
    } catch (err) {
      return { moved, failed: { uid, error: err instanceof Error ? err.message : 'Could not move the tag' } };
    }
  }
  return { moved };
}
