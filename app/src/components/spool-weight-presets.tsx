'use client';

import { useEffect, useState } from 'react';
import { BookmarkPlus, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { SpoolWeightPreset } from '@/lib/spool-weight-presets';

/**
 * Saved empty spool weights under a weight field: tap one to fill the field,
 * or save the weight currently typed so the next filament on the same kind of
 * spool is one tap.
 */
export function SpoolWeightPresets({ value, onPick }: {
  /** What is typed in the weight field now. */
  value: string;
  onPick: (weight: string) => void;
}) {
  const [presets, setPresets] = useState<SpoolWeightPreset[]>([]);
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/spool-weights', { signal: controller.signal })
      .then(r => (r.ok ? r.json() : { presets: [] }))
      .then(d => setPresets(d.presets ?? []))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const weight = value.trim() === '' ? NaN : Number(value);
  const saved = presets.some(p => p.weight === weight);
  const canSave = Number.isFinite(weight) && weight > 0 && !saved;

  const request = async (init: RequestInit, query = '') => {
    setError(null);
    try {
      const res = await fetch(`/api/spool-weights${query}`, init);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setPresets(data.presets ?? []);
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update saved weights');
      return false;
    }
  };

  const save = async () => {
    const ok = await request({
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ weight, name }),
    });
    if (ok) { setNaming(false); setName(''); }
  };

  if (presets.length === 0 && !canSave) return null;

  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">Saved empty spools</p>
      <div className="flex flex-wrap gap-2">
        {presets.map(p => (
          <div key={p.weight} className={`flex items-stretch rounded-lg border ${p.weight === weight ? 'border-primary ring-2 ring-primary' : ''}`}>
            <button type="button" onClick={() => onPick(String(p.weight))} className="min-h-11 px-3 text-base">
              {p.name ? `${p.name} · ` : ''}{p.weight} g
            </button>
            <button type="button" aria-label={`Forget ${p.weight} g`}
              onClick={() => request({ method: 'DELETE' }, `?weight=${p.weight}`)}
              className="min-h-11 w-10 flex items-center justify-center border-l text-muted-foreground">
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
        {canSave && !naming && (
          <Button type="button" variant="outline" className="h-11 text-base" onClick={() => setNaming(true)}>
            <BookmarkPlus className="h-4 w-4 mr-2" /> Save {weight} g
          </Button>
        )}
      </div>
      {canSave && naming && (
        <div className="flex gap-2">
          <Input value={name} maxLength={32} autoFocus placeholder={`Name for ${weight} g (optional)`} className="h-11 text-base"
            onChange={e => setName(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void save(); } }} />
          <Button type="button" className="h-11" onClick={save}><Check className="h-4 w-4 mr-1" /> Save</Button>
          <Button type="button" variant="outline" className="h-11" onClick={() => { setNaming(false); setName(''); }}>Cancel</Button>
        </div>
      )}
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}
