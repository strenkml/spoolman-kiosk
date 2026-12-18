import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { SpoolmanClient } from '@/lib/api/spoolman';
import { createActivityLog } from '@/lib/activity-log';
import { buildSpoolPatch } from '@/lib/spool-edit';
import { isPositiveSafeInt, parseJsonObject } from '@/lib/url-safety';

/** Edit a spool's weight, price, location, lot number or comment (kiosk Edit screen). */
export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const spoolId = Number((await params).id);
    if (!isPositiveSafeInt(spoolId)) {
      return NextResponse.json({ error: 'Spool ID must be a positive integer' }, { status: 400 });
    }
    const parsed = await parseJsonObject(request);
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const result = buildSpoolPatch(parsed.data);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });

    const spoolmanConnection = await prisma.spoolmanConnection.findFirst();
    if (!spoolmanConnection) {
      return NextResponse.json({ error: 'Spoolman not configured' }, { status: 400 });
    }
    const client = new SpoolmanClient(spoolmanConnection.url);
    const spool = await client.updateSpool(spoolId, result.patch);
    try {
      await createActivityLog({
        type: 'spool_edited',
        message: `Edited spool #${spoolId} (${Object.keys(result.patch).join(', ')})`,
        details: { spoolId, fields: Object.keys(result.patch) },
      });
    } catch (err) {
      console.warn('Could not log the spool edit:', err);
    }
    return NextResponse.json({ spool });
  } catch (error) {
    console.error('Error editing a spool:', error);
    return NextResponse.json({ error: 'Failed to edit the spool in Spoolman' }, { status: 500 });
  }
}
