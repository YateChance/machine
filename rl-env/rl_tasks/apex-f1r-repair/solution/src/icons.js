const glyphs={
  assembly:'M12 2 2.8 7.2v9.6L12 22l9.2-5.2V7.2L12 2ZM3 7.3l9 5.2 9-5.2M12 12.5V22m-4.5-17.3 9.1 5.1',
  explode:'m2 7 10-5 10 5-10 5L2 7Zm0 5 10 5 10-5M2 17l10 5 10-5',
  motion:'M2 12h5l3.6-8 3.5 16 3.3-8H22',
  light:'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  moon:'M20.5 14.4a8.7 8.7 0 0 1-10.9-11 9.2 9.2 0 1 0 10.9 11Z',
  camera:'M3 6.8h4.2L9.1 4h5.8l1.9 2.8H21a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V7.8a1 1 0 0 1 1-1ZM16.4 13a4.4 4.4 0 1 1-8.8 0 4.4 4.4 0 1 1 8.8 0Z',
  fullscreen:'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6',
  menu:'M8 5h13M8 12h13M8 19h13M3 5h.4M3 12h.4M3 19h.4',
  tree:'M3 3h6v5H3zM6 8v10h6m0-6H6m6-2h9v4h-9zm0 6h9v4h-9z',
  close:'m5 5 14 14M19 5 5 19',right:'m9 5 7 7-7 7',down:'m5 9 7 7 7-7',up:'m5 15 7-7 7 7',
  reset:'M3.5 10A8.7 8.7 0 1 1 6 18.2M3.5 4v6h6',
  eye:'M2 12Q12-2 22 12 12 26 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  hidden:'M2 3l20 18M4.7 7.7A14 14 0 0 0 2 12q7 9.8 15 5.2M9 5.6Q16 3 22 12l-2.2 3.1M10 10a3 3 0 0 0 4 4',
  isolate:'M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M7 9l5-2.8L17 9v6l-5 2.8L7 15Z',
  search:'M16 10a6 6 0 1 1-12 0 6 6 0 1 1 12 0Zm-1.5 4.5L21 21',
  cut:'M4 4h15l-3 5h5L9 21l1-8H3L4 4ZM6 21 18 3',
  section:'M4 5h16v14H4ZM9 5v14m6-14L9 11m11-6L9 16m11-6-9 9m9-4-4 4',
  quad:'M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm11 0h7v7h-7z',
  rotate:'M11.5 4a7 7 0 0 0-7 7v3a7 7 0 0 0 14 0v-3a7 7 0 0 0-7-7ZM11.5 4v7H5',
  pan:'M12 4a7 7 0 0 0-7 7v3a7 7 0 0 0 14 0v-3a7 7 0 0 0-7-7Zm0 0v7h7',
  scroll:'M12 4a7 7 0 0 0-7 7v3a7 7 0 0 0 14 0v-3a7 7 0 0 0-7-7Zm0 4v3',
  check:'m5 12 4 4L19 6',play:'M7 4v16l13-8L7 4Z',pause:'M8 5v14m8-14v14',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5',undo:'M9 5 3 11l6 6M3 11h10q7 0 7 8',
  home:'m3 10 9-7 9 7v10h-6v-7H9v7H3Z',
  dimension:'M4 6v12m16-12v12M4 12h16m-12-4-4 4 4 4m8-8 4 4-4 4'
}
export function icon(name,size=18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`
}
