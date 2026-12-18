import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { SpoolmanClient } from '@/lib/api/spoolman';

export const dynamic = 'force-dynamic';

/** Search SpoolmanDB (Spoolman's external filament catalog) for the kiosk's new-spool form. */
export async function GET(request: NextRequest) {
  try {
    const q = (request.nextUrl.searchParams.get('q') ?? '').trim();
    if (!q) return NextResponse.json({ filaments: [] });
    const conn = await prisma.spoolmanConnection.findFirst();
    if (!conn) return NextResponse.json({ error: 'Spoolman not configured' }, { status: 400 });
    const filaments = await new SpoolmanClient(conn.url).searchExternalFilaments(q.slice(0, 100), 20);
    return NextResponse.json({ filaments });
  } catch (error) {
    console.error('Error searching SpoolmanDB:', error);
    return NextResponse.json({ error: 'Could not search SpoolmanDB' }, { status: 500 });
  }
}
