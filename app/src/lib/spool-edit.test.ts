import { describe, it, expect, vi } from 'vitest';
import { buildSpoolPatch, moveSpoolTags } from './spool-edit';

describe('buildSpoolPatch', () => {
  it('keeps only the editable fields that were sent', () => {
    const r = buildSpoolPatch({ remaining_weight: 420, price: 19.5, filament_id: 9, location: ' Shelf 2 ' });
    expect(r).toEqual({ ok: true, patch: { remaining_weight: 420, price: 19.5, location: 'Shelf 2' } });
  });

  it('clears price, spool weight and text when they are empty', () => {
    const r = buildSpoolPatch({ price: '', spool_weight: null, comment: '  ' });
    expect(r).toEqual({ ok: true, patch: { price: null, spool_weight: null, comment: null } });
  });

  it('rejects a bad number, a negative one and an emptied remaining weight', () => {
    expect(buildSpoolPatch({ price: 'abc' }).ok).toBe(false);
    expect(buildSpoolPatch({ spool_weight: -1 }).ok).toBe(false);
    expect(buildSpoolPatch({ remaining_weight: '' }).ok).toBe(false);
    expect(buildSpoolPatch({ remaining_weight: NaN }).ok).toBe(false);
  });

  it('rejects text that is too long or not text', () => {
    expect(buildSpoolPatch({ comment: 'x'.repeat(257) }).ok).toBe(false);
    expect(buildSpoolPatch({ lot_nr: 5 }).ok).toBe(false);
  });

  it('rejects a request with nothing to change', () => {
    expect(buildSpoolPatch({ filament_id: 3 })).toEqual({ ok: false, error: 'Nothing to change' });
  });
});

describe('moveSpoolTags', () => {
  it('moves every tag in order', async () => {
    const link = vi.fn(async (_uid: string) => {});
    expect(await moveSpoolTags(['AA', 'BB'], link)).toEqual({ moved: ['AA', 'BB'] });
    expect(link.mock.calls.map(c => c[0])).toEqual(['AA', 'BB']);
  });

  it('stops at the first failure and reports what moved', async () => {
    const link = vi.fn(async (uid: string) => { if (uid === 'BB') throw new Error('held'); });
    const r = await moveSpoolTags(['AA', 'BB', 'CC'], link);
    expect(r).toEqual({ moved: ['AA'], failed: { uid: 'BB', error: 'held' } });
    expect(link).toHaveBeenCalledTimes(2);
  });
});
