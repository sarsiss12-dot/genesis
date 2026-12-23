/**
 * HUD.1-01 local line icons (no icon font, no network): 24x24 stroke paths
 * drawn with currentColor, so the token colours apply.
 */
export const ICONS = {
  energy: 'M13 2 4 14h7l-1 8 9-12h-7z',
  materials: 'M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5M12 12v10',
  food: 'M5 19c0-8 6-14 15-15-1 9-7 15-15 15zM5 19l7-7',
  people: 'M9 8a3 3 0 1 0 0-.1M3 20c0-4 3-6 6-6s6 2 6 6M16 6a3 3 0 1 1 0 6M17 14c2.5 .5 4 2.5 4 6',
  build: 'M3 21h18M5 21V11l7-6 7 6v10M9 21v-6h6v6',
  economy: 'M4 20V10M10 20V4M16 20v-8M22 20H2',
  species: 'M7 3c0 6 10 6 10 12s-10 6-10 6M17 3c0 6-10 6-10 12M8 7h8M8 17h8',
  research: 'M9 3h6M10 3v6l-5 10a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-10V3M7 15h10',
  units: 'M12 3 20 12 12 21 4 12z',
  vehicle: 'M3 15h18v-4l-3-4H9l-3 4H3zM7 19a2 2 0 1 0 0-.1M17 19a2 2 0 1 0 0-.1M9 7v4h9',
  diplomacy: 'M8 12a4 4 0 1 0 0-.1M16 12a4 4 0 1 0 0-.1',
  automation: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15',
  menu: 'M4 7h16M4 12h16M4 17h16',
  fullscreen: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5',
  pause: 'M8 5v14M16 5v14',
  home: 'M3 12 12 4l9 8M6 10v10h12V10',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  pin: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
  focus: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v4M12 18v4M2 12h4M18 12h4',
  close: 'M6 6l12 12M18 6 6 18',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2',
  drop: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z',
  mine: 'M4 20 14 10M8 5c5-2 9 0 11 6M8 5l3 3M19 11l-3-1',
  charge: 'M4 8h14v8H4zM18 11h2v2h-2M8 10v4M12 10v4',
  grid: 'M12 3v18M7 21 12 8l5 13M6 8h12',
} as const;
export type IconName = keyof typeof ICONS;

/** An inline SVG icon element (aria-hidden; the button carries the label). */
export function icon(name: IconName, size = 18): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ic');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', ICONS[name]);
  p.setAttribute('fill', 'none');
  p.setAttribute('stroke', 'currentColor');
  p.setAttribute('stroke-width', '1.8');
  p.setAttribute('stroke-linecap', 'round');
  p.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(p);
  return svg;
}
