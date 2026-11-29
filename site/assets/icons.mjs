// Line icons for the property pages (24×24, stroke = currentColor).
// Use by name in property.json theme.flatFeatures / theme.societyFeatures.
const P = {
  bed: '<path d="M3 18V7M3 13h18v5M21 13a3 3 0 0 0-3-3h-7v3"/><circle cx="7" cy="10.5" r="1.5"/>',
  bath: '<path d="M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-2zM6 12V5a2 2 0 0 1 4 0M7 19l-1 2M17 19l1 2"/>',
  area: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  floor: '<path d="M5 21V4l7-2v19M12 8h7v13M3 21h18M8 7h1M8 11h1M8 15h1M15 12h1M15 16h1"/>',
  car: '<path d="M5 16V11l2-5h10l2 5v5M3 16h18v3h-3M6 19H3M7 13h.01M17 13h.01M5 11h14"/>',
  sofa: '<path d="M4 11V8a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v3M2 13a2 2 0 0 1 4 0v2h12v-2a2 2 0 0 1 4 0v5H2zM5 18v2M19 18v2"/>',
  balcony: '<path d="M3 12h18M4 12v8M20 12v8M8 12v8M12 12v8M16 12v8M3 20h18M7 12V4h10v8"/>',
  kitchen: '<path d="M4 3h16v18H4zM4 10h16M8 6h.01M12 6h.01M16 6h.01M8 14v3"/>',
  wardrobe: '<path d="M5 3h14v18H5zM12 3v18M10 11v2M14 11v2M5 21v1M19 21v1"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  fan: '<circle cx="12" cy="12" r="2"/><path d="M12 10c0-4 1-7 4-7 2 0 2 3 0 5M14 12c4 0 7 1 7 4 0 2-3 2-5 0M12 14c0 4-1 7-4 7-2 0-2-3 0-5M10 12c-4 0-7-1-7-4 0-2 3-2 5 0"/>',
  water: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/><path d="M9.5 14.5a2.5 2.5 0 0 0 2.5 2.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  doorphone: '<rect x="6" y="2" width="12" height="20" rx="2"/><rect x="9" y="5" width="6" height="5" rx="1"/><path d="M10 15h4M10 18h4"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4M12 15v2"/>',
  window: '<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9 4v16M15 4v16M3 12h18"/>',
  tap: '<path d="M4 9h8a4 4 0 0 1 4 4v1M8 9V6M5 6h6M16 14v2M16 19v.01M14 21v.01M18 21v.01"/>',
  pool: '<path d="M2 18c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M2 14c2 0 2-1.5 4-1.5s2 1.5 4 1.5 2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5M8 12V5a2 2 0 0 1 4 0M16 12V5a2 2 0 0 0-4 0M8 8h8"/>',
  gym: '<path d="M6 7v10M18 7v10M3 9v6M21 9v6M6 12h12"/>',
  steam: '<path d="M8 3c-1.5 1.5 1.5 3 0 4.5S9.5 10.5 8 12M12 3c-1.5 1.5 1.5 3 0 4.5s1.5 3 0 4.5M16 3c-1.5 1.5 1.5 3 0 4.5s1.5 3 0 4.5M4 16h16v5H4z"/>',
  club: '<path d="M3 11 12 4l9 7M5 10v10h14V10M10 20v-5h4v5"/>',
  tennis: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6a9 9 0 0 1 0 12.8M18.4 5.6a9 9 0 0 0 0 12.8"/>',
  racket: '<ellipse cx="14" cy="9" rx="6" ry="6"/><path d="M10 13l-6 6 1 1 6-6M11 6l6 6M14 3v12M8 9h12"/>',
  cricket: '<path d="M14 3l7 7-9 9-3 1-4-4 1-3z M4 20l2-2"/><circle cx="18" cy="18" r="2"/>',
  run: '<circle cx="14" cy="4" r="2"/><path d="M6 21l3-6 3 2v4M8 11l2-4 4 1 2 4 3 1M10 7l-3 4"/>',
  kids: '<path d="M4 21V9l4-4 4 4v12M12 13l8 8M4 13h8"/>',
  games: '<path d="M6 8h12a4 4 0 0 1 4 4v1a4 4 0 0 1-7 2.6L14 15h-4l-1 .6A4 4 0 0 1 2 13v-1a4 4 0 0 1 4-4zM7 11v3M5.5 12.5h3M16 11h.01M18 13h.01"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  party: '<path d="M3 21l5-14 9 9zM14 4l1 2M19 9l2-1M17 3l-1 3 3-1M12 9c1-2 3-3 5-2"/>',
  paw: '<circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="15" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M8 17c0-3 2-5 4.5-5S17 14 17 17c0 2-2 3-4.5 2.5S8 19 8 17z"/>',
  shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
  tree: '<path d="M12 21v-6M7 15h10l-5-12z"/>',
  hall: '<path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-4h6v4M9 11h6"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  doc: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4"/>',
  family: '<circle cx="8" cy="7" r="2.5"/><circle cx="16" cy="7" r="2.5"/><circle cx="12" cy="13" r="2"/><path d="M3 20v-4a4 4 0 0 1 4-4h2M21 20v-4a4 4 0 0 0-4-4h-2M9 20v-2a3 3 0 0 1 6 0v2"/>',
  rupee: '<path d="M7 4h11M7 9h11M7 4h3a5 5 0 0 1 0 10H7l8 7"/>',
  nobroker: '<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8M9 8h6M9 11h6M9 8h2a3 3 0 0 1 0 6H9l4 3"/>',
  work: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12h18"/>',
  school: '<path d="M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5M22 9v6"/>',
  hospital: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M12 8v8M8 12h8"/>',
  shopping: '<path d="M3 4h2l2.5 11h11L21 7H6.2M9 20h.01M18 20h.01"/>',
  transit: '<rect x="5" y="3" width="14" height="14" rx="3"/><path d="M5 11h14M8 21l2-4M16 21l-2-4M9 14h.01M15 14h.01"/>',
  leisure: '<path d="M12 3v18M5 8c3 0 4 2 7 2s4-2 7-2M5 14c3 0 4 2 7 2s4-2 7-2"/>',
  pin: '<path d="M12 21s7-6.5 7-12a7 7 0 0 0-14 0c0 5.5 7 12 7 12z"/><circle cx="12" cy="9" r="2.5"/>',
  play: '<path d="M7 4l13 8-13 8z" fill="currentColor"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  check: '<path d="M4 12l5 5L20 6"/>',
  photo: '<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 8"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  left: '<path d="M15 5l-7 7 7 7"/>',
  right: '<path d="M9 5l7 7-7 7"/>',
};
const WA =
  '<path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2l-.4-.2z"/>';

export const ICON_NAMES = [...Object.keys(P), 'whatsapp'];

export function icon(name, cls = 'ic') {
  const body = name === 'whatsapp' ? WA : P[name] ?? P.check;
  return `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}
