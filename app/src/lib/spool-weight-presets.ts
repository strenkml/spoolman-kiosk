/** An empty spool weight the user saved to reuse across filaments. */
export interface SpoolWeightPreset {
  /** Grams. Unique: saving the same weight again replaces the name. */
  weight: number;
  name?: string;
}

export const MAX_PRESET_WEIGHT = 5000;
const MAX_NAME = 32;

/** Where the presets are kept, so the logic below does not depend on a database. */
export interface PresetStore {
  read: () => Promise<string | null>;
  write: (value: string) => Promise<void>;
}

const roundWeight = (w: number) => Math.round(w * 10) / 10;

function clean(raw: unknown): SpoolWeightPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const { weight, name } = raw as { weight?: unknown; name?: unknown };
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0 || weight > MAX_PRESET_WEIGHT) return null;
  const label = typeof name === 'string' ? name.trim().slice(0, MAX_NAME) : '';
  return { weight: roundWeight(weight), ...(label ? { name: label } : {}) };
}

const sorted = (list: SpoolWeightPreset[]) => [...list].sort((a, b) => a.weight - b.weight);

/** Read the stored presets, dropping anything malformed. */
export function parsePresets(raw: string | null): SpoolWeightPreset[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const byWeight = new Map<number, SpoolWeightPreset>();
    for (const item of parsed) {
      const p = clean(item);
      if (p) byWeight.set(p.weight, p);
    }
    return sorted([...byWeight.values()]);
  } catch {
    return [];
  }
}

export async function listPresets(store: PresetStore): Promise<SpoolWeightPreset[]> {
  return parsePresets(await store.read());
}

/** Save a weight, replacing the name of one with the same weight. Returns null for an invalid weight. */
export async function savePreset(store: PresetStore, input: { weight: unknown; name?: unknown }): Promise<SpoolWeightPreset[] | null> {
  const preset = clean(input);
  if (!preset) return null;
  const next = sorted([...(await listPresets(store)).filter(p => p.weight !== preset.weight), preset]);
  await store.write(JSON.stringify(next));
  return next;
}

export async function deletePreset(store: PresetStore, weight: number): Promise<SpoolWeightPreset[]> {
  const next = (await listPresets(store)).filter(p => p.weight !== roundWeight(weight));
  await store.write(JSON.stringify(next));
  return next;
}
