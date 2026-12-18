'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SpoolColorSwatch } from '@/components/spool-color-swatch';
import { SpoolPickList } from '@/components/spool-pick-list';
import type { Spool } from '@/lib/api/spoolman';
import { moveSpoolTags } from '@/lib/spool-edit';

const name = (s: Spool) =>
  `${s.filament.vendor?.name ? `${s.filament.vendor.name} ` : ''}${s.filament.name || s.filament.material}`;

/**
 * Kiosk panel to move a spool's tag to a different spool, for a tag that was
 * put on the wrong spool. The tag then identifies the other spool.
 */
export function KioskRemapSpool({ spool, onMoved }: {
  spool: Spool;
  onMoved: (spoolId: number) => void;
}) {
  const uids = (spool.tags ?? []).map(t => t.uid);
  const [spools, setSpools] = useState<Spool[] | null>(null);
  const [picked, setPicked] = useState<Spool | null>(null);
  const [moving, setMoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/spools', { signal: controller.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(d => setSpools(d.spools ?? []))
      .catch(err => { if (!controller.signal.aborted) setError(err.message || 'Could not load the spools'); });
    return () => controller.abort();
  }, []);

  const move = async () => {
    if (!picked || moving) return;
    setMoving(true);
    setError(null);
    const result = await moveSpoolTags(uids, async uid => {
      const res = await fetch('/api/spools/tag', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spoolId: picked.id, uid, move: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      if (data.supported === false) throw new Error('Spoolman 0.27 or newer is needed to move a tag');
    });
    if (result.failed) {
      setError(`Could not move tag ${result.failed.uid}: ${result.failed.error}`);
      setMoving(false);
      return;
    }
    onMoved(picked.id);
  };

  if (uids.length === 0) {
    return (
      <p className="text-lg text-muted-foreground text-center py-8">
        This spool has no tag to move.
      </p>
    );
  }

  if (picked) {
    return (
      <div className="space-y-4">
        <div className="rounded-xl border-2 border-primary bg-primary/5 p-4 space-y-3">
          <p className="text-lg">
            Move tag <span className="font-mono">{uids.join(', ')}</span> from
          </p>
          <div className="flex items-center gap-3">
            <SpoolColorSwatch filament={spool.filament} size="h-8 w-8" />
            <p className="text-xl font-semibold">{name(spool)} <span className="text-muted-foreground">#{spool.id}</span></p>
          </div>
          <p className="text-lg">to</p>
          <div className="flex items-center gap-3">
            <SpoolColorSwatch filament={picked.filament} size="h-8 w-8" />
            <p className="text-xl font-semibold">{name(picked)} <span className="text-muted-foreground">#{picked.id}</span></p>
          </div>
        </div>
        {error && <p className="text-base text-destructive text-center">{error}</p>}
        <Button size="lg" className="w-full h-16 text-xl" onClick={move} disabled={moving}>
          {moving && <Loader2 className="h-5 w-5 mr-2 animate-spin" />}
          Move tag
        </Button>
        <button
          type="button"
          onClick={() => { setPicked(null); setError(null); }}
          disabled={moving}
          className="w-full min-h-14 rounded-lg border text-lg font-medium disabled:opacity-50"
        >
          Pick another spool
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="text-lg text-muted-foreground">
        Pick the spool this tag belongs on. It will stop identifying #{spool.id}.
      </p>
      {spools === null && !error && (
        <div className="flex justify-center py-8">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
      )}
      {error && <p className="text-base text-destructive text-center">{error}</p>}
      {spools && <SpoolPickList spools={spools} excludeId={spool.id} onPick={setPicked} touch />}
    </div>
  );
}
