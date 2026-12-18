'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, PlusCircle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { SpoolColorSwatch } from '@/components/spool-color-swatch';
import { SpoolPickList } from '@/components/spool-pick-list';
import { KioskScale } from '@/components/kiosk-scale';
import type { ExternalFilament, Filament, Spool } from '@/lib/api/spoolman';
import type { RegisterSource } from '@/lib/register-spool';

type Picked =
  | { kind: 'clone'; spool: Spool }
  | { kind: 'external'; filament: ExternalFilament };

/** The newest spool of each filament, so the clone list is one row per kind of filament. */
export function newestSpoolPerFilament(spools: Spool[]): Spool[] {
  const byFilament = new Map<number, Spool>();
  for (const s of spools) {
    const prev = byFilament.get(s.filament.id);
    if (!prev || s.id > prev.id) byFilament.set(s.filament.id, s);
  }
  return [...byFilament.values()].sort((a, b) => b.id - a.id);
}

const swatchOf = (f: ExternalFilament) => ({
  color_hex: f.color_hex ?? null,
  multi_color_hexes: f.color_hexes?.join(',') ?? null,
  multi_color_direction: f.multi_color_direction ?? null,
}) as unknown as Filament;

const MATERIALS: Record<string, number> = { PLA: 1.24, PETG: 1.27, ABS: 1.04, ASA: 1.07, TPU: 1.21, PC: 1.2, PA: 1.14, PVA: 1.23 };
const COLORS: { name: string; hex: string }[] = [
  { name: 'Black', hex: '000000' }, { name: 'White', hex: 'FFFFFF' }, { name: 'Gray', hex: '808080' },
  { name: 'Red', hex: 'E02020' }, { name: 'Orange', hex: 'FF8000' }, { name: 'Yellow', hex: 'FFD900' },
  { name: 'Green', hex: '20A040' }, { name: 'Blue', hex: '2060E0' }, { name: 'Purple', hex: '8040C0' },
];

const toNumber = (v: string) => (v.trim() === '' ? undefined : Number(v));

/**
 * Kiosk panel for a tag Spoolman does not know yet: pick a spool to copy or a
 * SpoolmanDB filament, adjust the details, and create the spool with the tag
 * linked to it.
 */
export function KioskRegisterSpool({ uid, onCancel, onCreated }: {
  uid: string;
  onCancel: () => void;
  onCreated: (spoolId: number) => void;
}) {
  const [spools, setSpools] = useState<Spool[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<{ q: string; list: ExternalFilament[] } | null>(null);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [form, setForm] = useState({ initial_weight: '', spool_weight: '', price: '', location: '', lot_nr: '', comment: '' });
  const [locations, setLocations] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState({
    vendor: '', name: '', material: 'PLA', color: '', diameter: '1.75', density: '1.24', weight: '1000', spool_weight: '',
  });

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/spools?includeArchived=1', { signal: controller.signal })
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(d => setSpools(d.spools as Spool[]))
      .catch(err => { if (!controller.signal.aborted) { setLoadError('Could not load spools'); console.warn(err); } });
    fetch('/api/spoolman/locations', { signal: controller.signal })
      .then(r => (r.ok ? r.json() : { locations: [] }))
      .then(d => setLocations(d.locations ?? []))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Debounced SpoolmanDB search. Results carry the query they answer, so
  // "searching" is derived: a query of 2+ characters without its answer yet.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/spoolman/external-filaments?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then(d => setResults({ q, list: d.filaments as ExternalFilament[] }))
        .catch(() => { if (!controller.signal.aborted) setResults({ q, list: [] }); });
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query]);

  const trimmedQuery = query.trim();
  const searchActive = trimmedQuery.length >= 2;
  const searching = searchActive && results?.q !== trimmedQuery;
  const shownResults = searchActive && results?.q === trimmedQuery ? results.list : null;

  const cloneList = useMemo(() => (spools ? newestSpoolPerFilament(spools) : []), [spools]);

  const pick = (p: Picked) => {
    setError(null);
    setPicked(p);
    if (p.kind === 'clone') {
      const s = p.spool;
      setForm({
        initial_weight: String(s.initial_weight ?? s.filament.weight ?? ''),
        spool_weight: String(s.spool_weight ?? s.filament.spool_weight ?? ''),
        price: s.price !== undefined ? String(s.price) : '',
        location: s.location ?? '',
        lot_nr: '',
        comment: '',
      });
    } else {
      setForm({ initial_weight: String(p.filament.weight), spool_weight: p.filament.spool_weight ? String(p.filament.spool_weight) : '', price: '', location: '', lot_nr: '', comment: '' });
    }
  };

  const submit = () => {
    if (!picked) return;
    const source: RegisterSource = picked.kind === 'clone'
      ? { kind: 'clone', spoolId: picked.spool.id }
      : { kind: 'external', filament: picked.filament };
    return post(source, {
      initial_weight: toNumber(form.initial_weight),
      spool_weight: toNumber(form.spool_weight),
      price: toNumber(form.price),
      location: form.location,
      lot_nr: form.lot_nr,
      comment: form.comment,
    });
  };

  const manualValid = manual.name.trim() !== '' && manual.material.trim() !== ''
    && Number(manual.diameter) > 0 && Number(manual.density) > 0;

  const submitManual = () => {
    if (!manualValid) return;
    return post({
      kind: 'manual',
      filament: {
        vendor: manual.vendor.trim() || undefined,
        name: manual.name.trim(),
        material: manual.material.trim(),
        color_hex: manual.color || undefined,
        diameter: Number(manual.diameter),
        density: Number(manual.density),
        weight: toNumber(manual.weight),
        spool_weight: toNumber(manual.spool_weight),
      },
    }, {});
  };

  const post = async (source: RegisterSource, overrides: Record<string, unknown>) => {
    if (submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/spools/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ uid, source, overrides }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onCreated(data.spoolId as number);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not register the spool');
      setSubmitting(false);
    }
  };

  const field = (key: keyof typeof form, label: string, opts: { numeric?: boolean; list?: string } = {}) => (
    <div className="space-y-1">
      <Label htmlFor={`reg-${key}`} className="text-base">{label}</Label>
      <Input
        id={`reg-${key}`}
        value={form[key]}
        inputMode={opts.numeric ? 'decimal' : undefined}
        list={opts.list}
        onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}
        className="h-12 text-lg"
      />
    </div>
  );

  const header = (
    <div className="text-center">
      <h1 className="text-3xl font-bold">New spool</h1>
      <p className="text-base text-muted-foreground mt-1">
        Tag <span className="font-mono">{uid}</span> is not registered yet
      </p>
    </div>
  );

  if (picked) {
    const title = picked.kind === 'clone'
      ? `${picked.spool.filament.vendor?.name ? `${picked.spool.filament.vendor.name} ` : ''}${picked.spool.filament.name || picked.spool.filament.material}`
      : `${picked.filament.manufacturer} ${picked.filament.name}`;
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
        <KioskScale />
        <div className="w-full max-w-2xl space-y-4">
          {header}
          <div className="flex items-center gap-3 rounded-lg border p-3">
            <SpoolColorSwatch filament={picked.kind === 'clone' ? picked.spool.filament : swatchOf(picked.filament)} size="h-8 w-8" />
            <div className="min-w-0">
              <p className="font-medium truncate">{title}</p>
              <p className="text-sm text-muted-foreground">
                {picked.kind === 'clone' ? `Copy of spool #${picked.spool.id}` : 'From SpoolmanDB'}
                {' • '}{picked.kind === 'clone' ? picked.spool.filament.material : picked.filament.material}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {field('initial_weight', 'Net weight (g)', { numeric: true })}
            {field('spool_weight', 'Empty spool (g)', { numeric: true })}
            {field('price', 'Price', { numeric: true })}
            {field('location', 'Location', { list: 'reg-locations' })}
            {field('lot_nr', 'Lot nr')}
            {field('comment', 'Comment')}
          </div>
          <datalist id="reg-locations">
            {locations.map(l => <option key={l} value={l} />)}
          </datalist>
          {error && <p className="text-sm text-destructive text-center">{error}</p>}
          <Button size="lg" className="w-full h-16 text-xl" onClick={submit} disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <PlusCircle className="h-4 w-4 mr-2" />}
            Create and assign
          </Button>
          <Button variant="outline" className="w-full h-14 text-lg" onClick={() => setPicked(null)} disabled={submitting}>
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center p-4">
      <KioskScale />
      <div className="w-full max-w-2xl space-y-4">
        {header}
        <Tabs defaultValue="clone">
          <TabsList className="w-full h-14">
            <TabsTrigger value="clone" className="flex-1 h-14 text-lg">Copy a spool</TabsTrigger>
            <TabsTrigger value="db" className="flex-1 h-14 text-lg">SpoolmanDB</TabsTrigger>
            <TabsTrigger value="manual" className="flex-1 h-14 text-lg">New filament</TabsTrigger>
          </TabsList>
          <TabsContent value="clone" className="mt-3">
            {loadError ? (
              <p className="text-sm text-destructive text-center">{loadError}</p>
            ) : spools === null ? (
              <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
            ) : (
              <SpoolPickList touch spools={cloneList} onPick={spool => pick({ kind: 'clone', spool })} />
            )}
          </TabsContent>
          <TabsContent value="db" className="mt-3 space-y-2">
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search brand, name, material..."
              className="h-11"
            />
            {searching && <div className="flex justify-center py-3"><Loader2 className="h-4 w-4 animate-spin text-muted-foreground" /></div>}
            {shownResults && shownResults.length === 0 && (
              <p className="text-sm text-muted-foreground text-center py-3">No matches in SpoolmanDB</p>
            )}
            <div className="space-y-2 max-h-[45vh] overflow-y-auto">
              {(shownResults ?? []).map(f => (
                <Button
                  key={f.id}
                  variant="outline"
                  className="w-full justify-start h-auto min-h-16 py-3 px-4"
                  onClick={() => pick({ kind: 'external', filament: f })}
                >
                  <SpoolColorSwatch filament={swatchOf(f)} size="h-6 w-6" />
                  <div className="text-left ml-2 min-w-0 flex-1">
                    <p className="font-medium text-base truncate">{f.manufacturer} {f.name}</p>
                    <p className="text-sm text-muted-foreground">{f.material} • {f.weight}g • {f.diameter}mm</p>
                  </div>
                </Button>
              ))}
            </div>
          </TabsContent>
          <TabsContent value="manual" className="mt-3 space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="man-vendor" className="text-base">Brand</Label>
                <Input id="man-vendor" value={manual.vendor} className="h-12 text-lg"
                  onChange={e => setManual(m => ({ ...m, vendor: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="man-name" className="text-base">Name</Label>
                <Input id="man-name" value={manual.name} className="h-12 text-lg" placeholder="e.g. Galaxy Black"
                  onChange={e => setManual(m => ({ ...m, name: e.target.value }))} />
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-base">Material</Label>
              <div className="flex flex-wrap gap-2">
                {Object.keys(MATERIALS).map(mat => (
                  <Button key={mat} type="button" className="h-12 px-4 text-base"
                    variant={manual.material === mat ? 'default' : 'outline'}
                    onClick={() => setManual(m => ({ ...m, material: mat, density: String(MATERIALS[mat]) }))}>
                    {mat}
                  </Button>
                ))}
              </div>
            </div>
            <div className="space-y-1">
              <Label className="text-base">Color</Label>
              <div className="flex flex-wrap gap-2">
                {COLORS.map(c => (
                  <button key={c.hex} type="button" aria-label={c.name} title={c.name}
                    onClick={() => setManual(m => ({ ...m, color: c.hex }))}
                    className={`h-12 w-12 rounded-full border-2 ${manual.color === c.hex ? 'border-primary ring-2 ring-primary' : 'border-border'}`}
                    style={{ backgroundColor: `#${c.hex}` }} />
                ))}
                <Input value={manual.color} placeholder="hex" maxLength={8} className="h-12 w-28 text-lg font-mono"
                  onChange={e => setManual(m => ({ ...m, color: e.target.value.replace(/[^0-9a-fA-F]/g, '').toUpperCase() }))} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label className="text-base">Diameter (mm)</Label>
                <div className="flex gap-2">
                  {['1.75', '2.85'].map(d => (
                    <Button key={d} type="button" className="h-12 flex-1 text-base"
                      variant={manual.diameter === d ? 'default' : 'outline'}
                      onClick={() => setManual(m => ({ ...m, diameter: d }))}>{d}</Button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="man-density" className="text-base">Density (g/cm³)</Label>
                <Input id="man-density" inputMode="decimal" value={manual.density} className="h-12 text-lg"
                  onChange={e => setManual(m => ({ ...m, density: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="man-weight" className="text-base">Net weight (g)</Label>
                <Input id="man-weight" inputMode="decimal" value={manual.weight} className="h-12 text-lg"
                  onChange={e => setManual(m => ({ ...m, weight: e.target.value }))} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="man-spool" className="text-base">Empty spool (g)</Label>
                <Input id="man-spool" inputMode="decimal" value={manual.spool_weight} className="h-12 text-lg"
                  onChange={e => setManual(m => ({ ...m, spool_weight: e.target.value }))} />
              </div>
            </div>
            <Button size="lg" className="w-full h-16 text-xl" onClick={submitManual} disabled={!manualValid || submitting}>
              {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <PlusCircle className="h-4 w-4 mr-2" />}
              Create and assign
            </Button>
          </TabsContent>
        </Tabs>
        {error && <p className="text-base text-destructive text-center">{error}</p>}
        <Button variant="outline" className="w-full h-14 text-lg" onClick={onCancel}>Cancel</Button>
      </div>
    </div>
  );
}
