const paths = {
  cube: '<path d="m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5"/>',
  layers: '<path d="m2 7 10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>',
  cycle: '<path d="M3 10a9 9 0 0 1 15-5l3 3m0-5v5h-5M21 14a9 9 0 0 1-15 5l-3-3m0 5v-5h5"/><path d="M12 8v8m-3-6 6 4m-6 0 6-4"/>',
  door: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M5 15h14M12 2v13M9.4 7v4m5.2-4v4M10 18h4"/>',
  explode: '<path d="m7 9 5-3 5 3v6l-5 3-5-3zM7 9l5 3 5-3m-5 3v6M2 6V2h4M2 2l4 4m12 0 4-4m-4 0h4v4M2 18v4h4m-4 0 4-4m12 4h4v-4m-4 0 4 4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4M17.6 17.6 19 19M5 19l1.4-1.4M17.6 6.4 19 5"/>',
  moon: '<path d="M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z"/>',
  cad: '<rect x="2.5" y="4" width="19" height="16" rx="2"/><path d="M3 9h18M8 9v11m8-11v11"/>',
  reset: '<path d="M3 5v6h6M3 11a9 9 0 1 1 2 7"/>',
  fit: '<path d="M8 3H3v5m13-5h5v5M3 16v5h5m8 0h5v-5"/><circle cx="12" cy="12" r="4"/>',
  eye: '<path d="M2 12c6-10 14-10 20 0-6 10-14 10-20 0Z"/><circle cx="12" cy="12" r="3"/>',
  off: '<path d="m3 3 18 18M2 12q3-6 7-6m4 0q5 0 9 6l-3 4m-4 2q-7 2-13-6"/>',
  section: '<path d="M4 5h16v14H4zM10 5v14M4 10l5-5M4 16l6-6M7 19l3-3M14 2v20"/>',
  quad: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  glass: '<path d="M5 4h10v15H5zM9 2h10v15h-4M8 9l3-3m-3 8 5-5"/>',
  play: '<path d="m7 4 13 8L7 20Z" fill="currentColor" stroke="none"/>', pause: '<path d="M7 5h3v14H7zm7 0h3v14h-3z" fill="currentColor" stroke="none"/>',
  film: '<rect x="2.5" y="4.5" width="19" height="15" rx="2"/><path d="M6 5v14M18 5v14M3 10h3m-3 4h3m12-4h3m-3 4h3m-11-5 5 3-5 3z"/>',
  next: '<path d="m9 5 7 7-7 7"/>', close: '<path d="m6 6 12 12M6 18 18 6"/>', back: '<path d="M20 12H4m7-7-7 7 7 7"/>',
  search: '<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',
  snow: '<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 11l4-1-1-4m10 12-1-4 4-1M4 13l4 1-1 4M17 6l-1 4 4 1"/>',
  heat: '<path d="M9 15V5a3 3 0 0 1 6 0v10a5 5 0 1 1-6 0ZM12 9v9M18 6h3m-3 4h2"/>',
  power: '<path d="M12 2v10M6 5a9 9 0 1 0 12 0"/>',
  fullscreen: '<path d="M9 3H3v6m12-6h6v6M3 15v6h6m6 0h6v-6"/>',
  ruler: '<path d="M3 7h18v10H3zM7 7v5m5-5v3m5-3v5"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12M3 5h1m-1 7h1m-1 7h1"/>',
  undo: '<path d="M4 9h10a6 6 0 0 1 0 12H9M4 9l5-5M4 9l5 5"/>',
  focus: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
  arrow: '<path d="M3 12h17m-6-6 6 6-6 6"/>',
  fan: '<circle cx="12" cy="12" r="2"/><path d="M10 11C2 2 14-1 15 6c.3 2-1 3-3 4m2 2c11-3 9 10 2 7-2-1-2-2-3-5m-2 0c-3 11-14 3-7-1 2-1 3-1 6 0"/>'
}
export function icon(name, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.cube}</svg>`
}
export const emblem = `<svg width="35" height="36" viewBox="0 0 36 40" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linejoin="round" stroke-linecap="square"><path d="M31 10 18 2 3 11v18l15 9 13-8M18 10v20M9 15l18 10m0-10L9 25"/><path stroke-width="1.8" d="M15 12l3 3 3-3m-6 16 3-3 3 3m-10-9 3-1-1-4m10 0-1 4 3 1m0 2-3 1 1 4m-10 0 1-4-3-1"/></svg>`
