import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { deletePreset, listPresets, savePreset, type PresetStore } from '@/lib/spool-weight-presets';
import { parseJsonObject } from '@/lib/url-safety';

const KEY = 'spool_weight_presets';

const store: PresetStore = {
  read: async () => (await prisma.settings.findUnique({ where: { key: KEY } }))?.value ?? null,
  write: async value => {
    await prisma.settings.upsert({ where: { key: KEY }, create: { key: KEY, value }, update: { value } });
  },
};

/** GET /api/spool-weights: the saved empty spool weights. */
export async function GET() {
  try {
    return NextResponse.json({ presets: await listPresets(store) });
  } catch (error) {
    console.error('Error reading spool weight presets:', error);
    return NextResponse.json({ error: 'Failed to read the saved spool weights' }, { status: 500 });
  }
}

/** POST /api/spool-weights {weight, name?}: save an empty spool weight. */
export async function POST(request: NextRequest) {
  try {
    const parsed = await parseJsonObject(request);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const presets = await savePreset(store, { weight: parsed.data.weight, name: parsed.data.name });
    if (!presets) return NextResponse.json({ error: 'weight must be a number of grams above 0' }, { status: 400 });
    return NextResponse.json({ presets });
  } catch (error) {
    console.error('Error saving a spool weight preset:', error);
    return NextResponse.json({ error: 'Failed to save the spool weight' }, { status: 500 });
  }
}

/** DELETE /api/spool-weights?weight=250: forget a saved weight. */
export async function DELETE(request: NextRequest) {
  try {
    const weight = Number(request.nextUrl.searchParams.get('weight'));
    if (!Number.isFinite(weight) || weight <= 0) return NextResponse.json({ error: 'weight must be a number' }, { status: 400 });
    return NextResponse.json({ presets: await deletePreset(store, weight) });
  } catch (error) {
    console.error('Error deleting a spool weight preset:', error);
    return NextResponse.json({ error: 'Failed to delete the spool weight' }, { status: 500 });
  }
}
