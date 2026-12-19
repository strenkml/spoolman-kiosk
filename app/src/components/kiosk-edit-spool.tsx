'use client';

import { useEffect, useState } from 'react';
import { Loader2, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SpoolWeightPresets } from '@/components/spool-weight-presets';
import type { Spool } from '@/lib/api/spoolman';

const toNumber = (v: string): number | '' => (v.trim() === '' ? '' : Number(v));

/** Kiosk panel to edit a spool's weight, price, location, lot number and comment. */
export function KioskEditSpool({ spool, onSaved, onBack }: {
  spool: Spool;
  onSaved: (spool: Spool) => void;
  onBack: () => void;
}) {
  const [form, setForm] = useState({
    remaining_weight: String(Math.round(spool.remaining_weight)),
    spool_weight: spool.spool_weight !== undefined ? String(spool.spool_weight) : '',
    price: spool.price !== undefined ? String(spool.price) : '',
    location: spool.location ?? '',
    lot_nr: spool.lot_nr ?? '',
    comment: spool.comment ?? '',
  });
  const [locations, setLocations] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/spoolman/locations', { signal: controller.signal })
      .then(r => (r.ok ? r.json() : { locations: [] }))
      .then(d => setLocations(d.locations ?? []))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/spools/${spool.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          remaining_weight: toNumber(form.remaining_weight),
          spool_weight: toNumber(form.spool_weight),
          price: toNumber(form.price),
          location: form.location,
          lot_nr: form.lot_nr,
          comment: form.comment,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onSaved(data.spool as Spool);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the spool');
      setSaving(false);
    }
  };

  const field = (key: keyof typeof form, label: string, opts: { numeric?: boolean; list?: string } = {}) => (
    <div className="space-y-1">
      <Label htmlFor={`edit-${key}`} className="text-base">{label}</Label>
      <Input
        id={`edit-${key}`}
        value={form[key]}
        inputMode={opts.numeric ? 'decimal' : undefined}
        list={opts.list}
        onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
        className="h-12 text-lg"
      />
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        {field('remaining_weight', 'Remaining (g)', { numeric: true })}
        {field('spool_weight', 'Empty spool (g)', { numeric: true })}
        {field('price', 'Price', { numeric: true })}
        {field('location', 'Location', { list: 'edit-locations' })}
        {field('lot_nr', 'Lot nr')}
        {field('comment', 'Comment')}
      </div>
      <SpoolWeightPresets value={form.spool_weight} onPick={w => setForm(f => ({ ...f, spool_weight: w }))} />
      <datalist id="edit-locations">
        {locations.map(l => <option key={l} value={l} />)}
      </datalist>
      {error && <p className="text-base text-destructive text-center">{error}</p>}
      <Button size="lg" className="w-full h-16 text-xl" onClick={save} disabled={saving}>
        {saving ? <Loader2 className="h-5 w-5 mr-2 animate-spin" /> : <Save className="h-5 w-5 mr-2" />}
        Save
      </Button>
      <button
        type="button"
        onClick={onBack}
        disabled={saving}
        className="w-full min-h-14 rounded-lg border text-lg font-medium disabled:opacity-50"
      >
        Discard changes
      </button>
    </div>
  );
}
