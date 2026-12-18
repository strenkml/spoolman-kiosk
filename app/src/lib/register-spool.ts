import type { CreateSpoolBody, ExternalFilament, Filament, ManualFilament, Spool } from '@/lib/api/spoolman';
import { normalizeTagUid } from '@/lib/scan-codes';

export type RegisterSource =
  | { kind: 'clone'; spoolId: number }
  | { kind: 'external'; filament: ExternalFilament }
  | { kind: 'manual'; filament: ManualFilament };

/** What the user can change before the spool is created. */
export interface RegisterOverrides {
  initial_weight?: number;
  spool_weight?: number;
  price?: number;
  location?: string;
  lot_nr?: string;
  comment?: string;
}

export interface RegisterInput {
  uid: string;
  source: RegisterSource;
  overrides?: RegisterOverrides;
}

export interface RegisterResult {
  spoolId: number;
  /** The tag already belonged to this spool, so nothing was created. */
  existing: boolean;
  createdFilament: boolean;
}

export interface RegisterDeps {
  findSpoolByTagUid: (uid: string) => Promise<Spool | null>;
  getSpool: (id: number) => Promise<Spool>;
  findFilamentByExternalId: (externalId: string) => Promise<Filament | null>;
  createFilamentFromExternal: (ext: ExternalFilament) => Promise<Filament>;
  createManualFilament: (f: ManualFilament) => Promise<Filament>;
  createSpool: (body: CreateSpoolBody) => Promise<Spool>;
  deleteSpool: (id: number) => Promise<void>;
  linkTagUid: (spoolId: number, uid: string, opts: { move: boolean }) => Promise<unknown>;
}

/** Drop undefined and NaN so Spoolman only gets values that were set. */
function compact(body: CreateSpoolBody): CreateSpoolBody {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body)) {
    if (v === undefined || v === null || (typeof v === 'number' && Number.isNaN(v))) continue;
    if (typeof v === 'string' && v.trim() === '' && k !== 'filament_id') continue;
    out[k] = v;
  }
  return out as unknown as CreateSpoolBody;
}

/**
 * Register a spool for a tag Spoolman does not know: create it from an
 * existing spool or a SpoolmanDB filament, then link the tag. If linking
 * fails the new spool is deleted, so a failed registration leaves nothing behind.
 */
export async function registerSpool(input: RegisterInput, deps: RegisterDeps): Promise<RegisterResult> {
  const uid = normalizeTagUid(input.uid);
  if (!uid) throw new Error('uid must be a tag UID');

  const held = await deps.findSpoolByTagUid(uid);
  if (held) return { spoolId: held.id, existing: true, createdFilament: false };

  let defaults: CreateSpoolBody;
  let createdFilament = false;

  if (input.source.kind === 'clone') {
    const source = await deps.getSpool(input.source.spoolId);
    defaults = {
      filament_id: source.filament.id,
      initial_weight: source.initial_weight,
      price: source.price,
      spool_weight: source.spool_weight,
      location: source.location,
    };
  } else if (input.source.kind === 'manual') {
    const filament = await deps.createManualFilament(input.source.filament);
    createdFilament = true;
    defaults = {
      filament_id: filament.id,
      initial_weight: input.source.filament.weight,
      spool_weight: input.source.filament.spool_weight,
    };
  } else {
    const ext = input.source.filament;
    let filament = await deps.findFilamentByExternalId(ext.id);
    if (!filament) {
      filament = await deps.createFilamentFromExternal(ext);
      createdFilament = true;
    }
    defaults = {
      filament_id: filament.id,
      initial_weight: filament.weight ?? ext.weight,
      spool_weight: filament.spool_weight ?? ext.spool_weight ?? undefined,
    };
  }

  // An override the user left unset must not erase the default it would replace.
  const set = Object.fromEntries(Object.entries(input.overrides ?? {}).filter(([, v]) => v !== undefined));
  const spool = await deps.createSpool(compact({ ...defaults, ...set }));
  try {
    await deps.linkTagUid(spool.id, uid, { move: false });
  } catch (err) {
    await deps.deleteSpool(spool.id).catch(e => console.warn(`Could not remove spool #${spool.id} after a failed tag link:`, e));
    throw err;
  }
  return { spoolId: spool.id, existing: false, createdFilament };
}
