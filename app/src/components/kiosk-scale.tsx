'use client';

import { useEffect } from 'react';

/**
 * Scale the whole page for a touch screen. Tailwind sizes are in rem, so
 * raising the root font size makes text, buttons and spacing grow together,
 * which the phone-sized vw clamps on the kiosk screens never did on a tablet.
 * Follows the shorter screen side, so it works in either orientation.
 */
export const KIOSK_ROOT_FONT_SIZE = 'clamp(18px, 2.6vmin, 30px)';

export function KioskScale() {
  useEffect(() => {
    const root = document.documentElement;
    const previous = root.style.fontSize;
    root.style.fontSize = KIOSK_ROOT_FONT_SIZE;
    return () => { root.style.fontSize = previous; };
  }, []);
  return null;
}
