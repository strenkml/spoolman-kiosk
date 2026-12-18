import { describe, it, expect, vi } from 'vitest';
import type { ExternalFilament, Filament, Spool } from '@/lib/api/spoolman';
import { registerSpool, type RegisterDeps } from './register-spool';

const filament = (id: number, extra: Partial<Filament> = {}) => ({ id, weight: 1000, ...extra }) as unknown as Filament;
const spool = (id: number, extra: Partial<Spool> = {}) => ({ id, filament: filament(5), initial_weight: 1000, ...extra }) as unknown as Spool;
const ext = { id: 'polymaker_pla_black_1000_175', manufacturer: 'Polymaker', name: 'Black', material: 'PLA', density: 1.24, weight: 1000, spool_weight: 140, diameter: 1.75 } as ExternalFilament;

function deps(over: Partial<RegisterDeps> = {}): RegisterDeps {
  return {
    findSpoolByTagUid: vi.fn(async () => null),
    getSpool: vi.fn(async (id: number) => spool(id, { price: 20, location: 'Shelf', spool_weight: 200 })),
    findFilamentByExternalId: vi.fn(async () => null),
    createFilamentFromExternal: vi.fn(async () => filament(9, { weight: 1000, spool_weight: 140 })),
    createManualFilament: vi.fn(async () => filament(11)),
    createSpool: vi.fn(async () => spool(42)),
    deleteSpool: vi.fn(async () => {}),
    linkTagUid: vi.fn(async () => ({})),
    ...over,
  };
}

describe('registerSpool', () => {
  it('rejects a value that is not a tag UID', async () => {
    const d = deps();
    await expect(registerSpool({ uid: 'zz', source: { kind: 'clone', spoolId: 1 } }, d)).rejects.toThrow('tag UID');
    expect(d.createSpool).not.toHaveBeenCalled();
  });

  it('returns the spool a tag is already linked to without creating anything', async () => {
    const d = deps({ findSpoolByTagUid: vi.fn(async () => spool(7)) });
    const r = await registerSpool({ uid: '04:a2:b3:c4', source: { kind: 'clone', spoolId: 1 } }, d);
    expect(r).toEqual({ spoolId: 7, existing: true, createdFilament: false });
    expect(d.createSpool).not.toHaveBeenCalled();
  });

  it('clones a spool: same filament, its weights, price and location, overrides win', async () => {
    const d = deps();
    const r = await registerSpool({ uid: '04a2b3c4', source: { kind: 'clone', spoolId: 3 }, overrides: { location: 'AMS', comment: ' ' } }, d);
    expect(d.createSpool).toHaveBeenCalledWith({ filament_id: 5, initial_weight: 1000, spool_weight: 200, price: 20, location: 'AMS' });
    expect(d.linkTagUid).toHaveBeenCalledWith(42, '04A2B3C4', { move: false });
    expect(r).toEqual({ spoolId: 42, existing: false, createdFilament: false });
  });

  it('keeps a default when its override is present but undefined', async () => {
    const d = deps();
    await registerSpool({ uid: '04a2b3c4', source: { kind: 'clone', spoolId: 3 }, overrides: { price: undefined, location: undefined, initial_weight: 800 } }, d);
    expect(d.createSpool).toHaveBeenCalledWith({ filament_id: 5, initial_weight: 800, spool_weight: 200, price: 20, location: 'Shelf' });
  });

  it('reuses a filament already imported from SpoolmanDB', async () => {
    const d = deps({ findFilamentByExternalId: vi.fn(async () => filament(8, { weight: 750, spool_weight: 100 })) });
    const r = await registerSpool({ uid: '04a2b3c4', source: { kind: 'external', filament: ext } }, d);
    expect(d.createFilamentFromExternal).not.toHaveBeenCalled();
    expect(d.createSpool).toHaveBeenCalledWith({ filament_id: 8, initial_weight: 750, spool_weight: 100 });
    expect(r.createdFilament).toBe(false);
  });

  it('imports a SpoolmanDB filament that is missing', async () => {
    const d = deps();
    const r = await registerSpool({ uid: '04a2b3c4', source: { kind: 'external', filament: ext }, overrides: { initial_weight: 500 } }, d);
    expect(d.createFilamentFromExternal).toHaveBeenCalledWith(ext);
    expect(d.createSpool).toHaveBeenCalledWith({ filament_id: 9, initial_weight: 500, spool_weight: 140 });
    expect(r.createdFilament).toBe(true);
  });

  it('creates a filament and spool from hand-typed details', async () => {
    const d = deps();
    const manual = { vendor: 'Acme', name: 'Blue', material: 'PETG', diameter: 1.75, density: 1.27, weight: 750, spool_weight: 180, color_hex: '0000FF' };
    const r = await registerSpool({ uid: '04a2b3c4', source: { kind: 'manual', filament: manual }, overrides: { price: 25 } }, d);
    expect(d.createManualFilament).toHaveBeenCalledWith(manual);
    expect(d.createSpool).toHaveBeenCalledWith({ filament_id: 11, initial_weight: 750, spool_weight: 180, price: 25 });
    expect(r).toEqual({ spoolId: 42, existing: false, createdFilament: true });
  });

  it('deletes the new spool and rethrows when the tag cannot be linked', async () => {
    const err = new Error('held');
    const d = deps({ linkTagUid: vi.fn(async () => { throw err; }) });
    await expect(registerSpool({ uid: '04a2b3c4', source: { kind: 'clone', spoolId: 3 } }, d)).rejects.toBe(err);
    expect(d.deleteSpool).toHaveBeenCalledWith(42);
  });

  it('still rethrows the link error when the cleanup delete fails too', async () => {
    const err = new Error('held');
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const d = deps({ linkTagUid: vi.fn(async () => { throw err; }), deleteSpool: vi.fn(async () => { throw new Error('gone'); }) });
    await expect(registerSpool({ uid: '04a2b3c4', source: { kind: 'clone', spoolId: 3 } }, d)).rejects.toBe(err);
  });
});
