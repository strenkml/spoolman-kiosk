import { describe, it, expect } from 'vitest';
import { deletePreset, listPresets, parsePresets, savePreset, type PresetStore } from './spool-weight-presets';

const memoryStore = (initial: string | null = null): PresetStore & { value: string | null } => {
  const s = {
    value: initial,
    read: async () => s.value,
    write: async (v: string) => { s.value = v; },
  };
  return s;
};

describe('parsePresets', () => {
  it('returns an empty list for missing or broken data', () => {
    expect(parsePresets(null)).toEqual([]);
    expect(parsePresets('not json')).toEqual([]);
    expect(parsePresets('{"weight":200}')).toEqual([]);
  });

  it('drops invalid entries and sorts by weight', () => {
    const raw = JSON.stringify([{ weight: 250, name: ' Sunlu ' }, { weight: -5 }, { weight: 'x' }, null, { weight: 180 }]);
    expect(parsePresets(raw)).toEqual([{ weight: 180 }, { weight: 250, name: 'Sunlu' }]);
  });
});

describe('savePreset', () => {
  it('adds a preset and keeps the list sorted', async () => {
    const store = memoryStore();
    await savePreset(store, { weight: 250, name: 'Cardboard' });
    const list = await savePreset(store, { weight: 140 });
    expect(list).toEqual([{ weight: 140 }, { weight: 250, name: 'Cardboard' }]);
    expect(await listPresets(store)).toEqual(list);
  });

  it('replaces the name when the weight is saved again', async () => {
    const store = memoryStore();
    await savePreset(store, { weight: 250, name: 'Old' });
    expect(await savePreset(store, { weight: 250, name: 'New' })).toEqual([{ weight: 250, name: 'New' }]);
    expect(await savePreset(store, { weight: 250 })).toEqual([{ weight: 250 }]);
  });

  it('rounds to one decimal and rejects bad weights without writing', async () => {
    const store = memoryStore();
    expect(await savePreset(store, { weight: 212.34 })).toEqual([{ weight: 212.3 }]);
    for (const weight of [0, -1, NaN, Infinity, 5001, '200', undefined]) {
      expect(await savePreset(store, { weight })).toBeNull();
    }
    expect(await listPresets(store)).toEqual([{ weight: 212.3 }]);
  });
});

describe('deletePreset', () => {
  it('removes only the matching weight', async () => {
    const store = memoryStore();
    await savePreset(store, { weight: 140 });
    await savePreset(store, { weight: 250 });
    expect(await deletePreset(store, 140)).toEqual([{ weight: 250 }]);
    expect(await deletePreset(store, 999)).toEqual([{ weight: 250 }]);
  });
});
