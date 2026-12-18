import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { SpoolmanClient, TagHeldError, type ExternalFilament, type ManualFilament } from '@/lib/api/spoolman';
import { createActivityLog } from '@/lib/activity-log';
import { registerSpool, type RegisterOverrides, type RegisterSource } from '@/lib/register-spool';
import { normalizeTagUid } from '@/lib/scan-codes';
import { isPositiveSafeInt, parseJsonObject } from '@/lib/url-safety';

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined);
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined);

function parseSource(raw: unknown): RegisterSource | null {
  if (!raw || typeof raw !== 'object') return null;
  const src = raw as Record<string, unknown>;
  if (src.kind === 'clone' && isPositiveSafeInt(src.spoolId)) return { kind: 'clone', spoolId: src.spoolId };
  if (src.kind === 'manual' && src.filament && typeof src.filament === 'object') {
    const f = src.filament as Record<string, unknown>;
    const name = str(f.name, 64);
    const material = str(f.material, 64);
    const diameter = num(f.diameter);
    const density = num(f.density);
    const color = typeof f.color_hex === 'string' ? f.color_hex.replace(/^#/, '') : '';
    if (!name || !material || !diameter || !density || (color && !/^[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$/.test(color))) return null;
    const manual: ManualFilament = {
      vendor: str(f.vendor, 64),
      name,
      material,
      diameter,
      density,
      weight: num(f.weight),
      spool_weight: num(f.spool_weight),
      ...(color ? { color_hex: color.toUpperCase() } : {}),
    };
    return { kind: 'manual', filament: manual };
  }
  if (src.kind === 'external' && src.filament && typeof src.filament === 'object') {
    const f = src.filament as Partial<ExternalFilament>;
    if (typeof f.id === 'string' && typeof f.manufacturer === 'string' && typeof f.name === 'string'
      && typeof f.material === 'string' && typeof f.density === 'number' && typeof f.weight === 'number'
      && typeof f.diameter === 'number') {
      return { kind: 'external', filament: f as ExternalFilament };
    }
  }
  return null;
}

/**
 * Register a spool for an NFC tag Spoolman does not know (kiosk mode): create
 * it from an existing spool or a SpoolmanDB filament and link the tag to it.
 */
export async function POST(request: NextRequest) {
  try {
    const parsed = await parseJsonObject(request);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const uid = typeof parsed.data.uid === 'string' ? normalizeTagUid(parsed.data.uid) : '';
    if (!uid) return NextResponse.json({ error: 'uid must be a tag UID' }, { status: 400 });
    const source = parseSource(parsed.data.source);
    if (!source) return NextResponse.json({ error: 'source must be a spool to copy, a SpoolmanDB filament, or a filament with a name, material, diameter and density' }, { status: 400 });
    const o = (parsed.data.overrides ?? {}) as Record<string, unknown>;
    const overrides: RegisterOverrides = {
      initial_weight: num(o.initial_weight),
      spool_weight: num(o.spool_weight),
      price: num(o.price),
      location: str(o.location, 64),
      lot_nr: str(o.lot_nr, 64),
      comment: str(o.comment, 1024),
    };

    const conn = await prisma.spoolmanConnection.findFirst();
    if (!conn) return NextResponse.json({ error: 'Spoolman not configured' }, { status: 400 });
    const client = new SpoolmanClient(conn.url);
    const support = await client.checkVersionAtLeast(27);
    if (support === 'unreachable') return NextResponse.json({ error: 'Spoolman could not be reached' }, { status: 503 });
    if (support === 'unsupported') {
      return NextResponse.json({ error: 'Registering tags needs Spoolman 0.27 or later' }, { status: 400 });
    }

    const result = await registerSpool({ uid, source, overrides }, {
      findSpoolByTagUid: u => client.findSpoolByTagUid(u),
      getSpool: id => client.getSpool(id),
      findFilamentByExternalId: id => client.findFilamentByExternalId(id),
      createFilamentFromExternal: ext => client.createFilamentFromExternal(ext),
      createManualFilament: f => client.createManualFilament(f),
      createSpool: body => client.createSpool(body),
      deleteSpool: id => client.deleteSpool(id),
      linkTagUid: (id, u, opts) => client.linkTagUid(id, u, opts),
    });

    if (!result.existing) {
      try {
        await createActivityLog({
          type: 'tag_linked',
          message: `Registered spool #${result.spoolId} for NFC tag ${uid} from the kiosk`,
          details: { spoolId: result.spoolId, uid, source: source.kind, createdFilament: result.createdFilament },
        });
      } catch (err) {
        console.warn('Could not log registered spool:', err);
      }
    }
    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof TagHeldError) return NextResponse.json({ error: error.message }, { status: 409 });
    console.error('Error registering a spool:', error);
    return NextResponse.json({ error: 'Failed to register the spool in Spoolman' }, { status: 500 });
  }
}
