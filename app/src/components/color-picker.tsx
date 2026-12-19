'use client';

import { useState, type PointerEvent } from 'react';
import { X } from 'lucide-react';
import { hexToHsv, hsvToHex, type Hsv } from '@/lib/color';

const SWATCHES: { name: string; hex: string }[] = [
  { name: 'Black', hex: '000000' }, { name: 'Charcoal', hex: '3A3A3A' }, { name: 'Gray', hex: '808080' },
  { name: 'Silver', hex: 'C0C0C0' }, { name: 'White', hex: 'FFFFFF' }, { name: 'Natural', hex: 'F2E8D0' },
  { name: 'Red', hex: 'E02020' }, { name: 'Dark red', hex: '8B1A1A' }, { name: 'Pink', hex: 'FF80B0' },
  { name: 'Magenta', hex: 'D020A0' }, { name: 'Orange', hex: 'FF8000' }, { name: 'Gold', hex: 'D4A017' },
  { name: 'Yellow', hex: 'FFD900' }, { name: 'Lime', hex: '90E020' }, { name: 'Green', hex: '20A040' },
  { name: 'Dark green', hex: '106030' }, { name: 'Teal', hex: '10A090' }, { name: 'Cyan', hex: '20C0E0' },
  { name: 'Blue', hex: '2060E0' }, { name: 'Navy', hex: '102060' }, { name: 'Purple', hex: '8040C0' },
  { name: 'Brown', hex: '7A4A28' }, { name: 'Tan', hex: 'C8A070' }, { name: 'Olive', hex: '707020' },
];

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** Report the pointer's position inside `el` as fractions from 0 to 1. */
function fractions(e: PointerEvent<HTMLElement>) {
  const r = e.currentTarget.getBoundingClientRect();
  return { x: clamp01((e.clientX - r.left) / r.width), y: clamp01((e.clientY - r.top) / r.height) };
}

/**
 * Touch-friendly color picker: a saturation/brightness square, a hue slider and
 * a palette of common filament colors. `value` is a hex without the #, or ''
 * for no color. The picker keeps its own hue so dragging to black or gray does
 * not lose it.
 */
export function ColorPicker({ value, onChange, clearable = true }: {
  value: string;
  onChange: (hex: string) => void;
  /** Offer a Clear button. Turn off where a color is required. */
  clearable?: boolean;
}) {
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(value) ?? { h: 210, s: 0.7, v: 0.9 });

  const update = (next: Hsv) => {
    setHsv(next);
    onChange(hsvToHex(next));
  };
  const pickSwatch = (hex: string) => {
    // Keep the old hue for grays, which have none of their own.
    const parsed = hexToHsv(hex)!;
    update(parsed.s === 0 ? { ...parsed, h: hsv.h } : parsed);
  };

  const dragSquare = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const { x, y } = fractions(e);
    update({ ...hsv, s: x, v: 1 - y });
  };
  const dragHue = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    update({ ...hsv, h: fractions(e).x * 360 });
  };
  const grab = (e: PointerEvent<HTMLDivElement>, move: (e: PointerEvent<HTMLDivElement>) => void) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    move(e);
  };

  const current = value.toUpperCase();
  const shown = `#${hsvToHex(hsv)}`;

  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        <div
          role="slider"
          aria-label="Shade"
          aria-valuetext={shown}
          aria-valuenow={Math.round(hsv.s * 100)}
          className="relative flex-1 h-[clamp(9rem,22vh,14rem)] rounded-lg border cursor-crosshair select-none"
          style={{
            touchAction: 'none',
            backgroundColor: `#${hsvToHex({ h: hsv.h, s: 1, v: 1 })}`,
            backgroundImage: 'linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, transparent)',
          }}
          onPointerDown={e => grab(e, dragSquare)}
          onPointerMove={dragSquare}
        >
          {value && (
            <span
              className="pointer-events-none absolute h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.6)]"
              style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, backgroundColor: shown }}
            />
          )}
        </div>
        <div className="flex flex-col items-center gap-2 w-24">
          <div
            className="h-[clamp(5rem,13vh,8rem)] w-full rounded-lg border"
            style={value ? { backgroundColor: `#${current}` } : { backgroundImage: 'repeating-linear-gradient(45deg, transparent 0 6px, rgba(128,128,128,0.35) 6px 12px)' }}
          />
          <p className="font-mono text-sm text-muted-foreground">{value ? `#${current}` : 'No color'}</p>
          {value && clearable && (
            <button type="button" onClick={() => onChange('')}
              className="flex items-center gap-1 min-h-10 px-3 rounded-lg border text-sm">
              <X className="h-4 w-4" /> Clear
            </button>
          )}
        </div>
      </div>
      <div
        role="slider"
        aria-label="Hue"
        aria-valuenow={Math.round(hsv.h)}
        aria-valuemin={0}
        aria-valuemax={360}
        className="relative h-11 rounded-lg border cursor-pointer select-none"
        style={{
          touchAction: 'none',
          backgroundImage: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)',
        }}
        onPointerDown={e => grab(e, dragHue)}
        onPointerMove={dragHue}
      >
        <span
          className="pointer-events-none absolute top-1/2 h-9 w-3 -translate-x-1/2 -translate-y-1/2 rounded-sm border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.6)]"
          style={{ left: `${(hsv.h / 360) * 100}%`, backgroundColor: `#${hsvToHex({ h: hsv.h, s: 1, v: 1 })}` }}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        {SWATCHES.map(c => (
          <button key={c.hex} type="button" aria-label={c.name} title={c.name}
            onClick={() => pickSwatch(c.hex)}
            className={`h-11 w-11 rounded-full border-2 ${current === c.hex ? 'border-primary ring-2 ring-primary' : 'border-border'}`}
            style={{ backgroundColor: `#${c.hex}` }} />
        ))}
      </div>
    </div>
  );
}
