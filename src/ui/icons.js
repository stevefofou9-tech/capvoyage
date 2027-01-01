// ==========================================================================
// CAPVOYAGE - ICÔNES (design system « Cap »)
// Jeu unique dessiné en SVG : grille 24, trait 1,8, extrémités arrondies.
// Remplace les emojis de l'interface, écran par écran. Chaque icône est décorative
// (aria-hidden) : le libellé accessible est porté par le bouton ou le texte voisin.
// ==========================================================================

export const ICONS = {
  compass: '<circle cx="12" cy="12" r="9"/><path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="16.5" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
  checklist: '<path d="M10 6h10M10 12h10M10 18h10"/><path d="m3.5 6 1.3 1.3L7 5M3.5 12l1.3 1.3L7 11M3.5 18l1.3 1.3L7 17"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10.5h18"/><circle cx="16.5" cy="14.8" r=".9"/>',
  coins: '<circle cx="9" cy="9" r="5.5"/><path d="M16.8 9.9A5.5 5.5 0 1 1 9.9 16.8"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.6-3.4 3.2-5.5 6.5-5.5s5.9 2.1 6.5 5.5"/><circle cx="17.5" cy="9" r="2.5"/><path d="M18 14.6c2 .3 3.4 1.9 3.8 4.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  message: '<path d="M20.5 11.5a8.5 8.5 0 0 1-12.4 7.5L3.5 20.5l1.5-4.4a8.5 8.5 0 1 1 15.5-4.6z"/>',
  phone: '<path d="M5 4h3.5l1.7 4.3-2.2 1.4a11 11 0 0 0 6.3 6.3l1.4-2.2L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5C10.5 20 4 13.5 3.5 5.6A1.5 1.5 0 0 1 5 4z"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  more: '<circle cx="5.5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18.5" cy="12" r="1.2"/>',
  cloud: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a4 4 0 0 1-.5 8z"/><path d="m9.5 13.5 2 2 3.5-3.5"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="m8.2 10.8 7.6-3.6M8.2 13.2l7.6 3.6"/>',
  alert: '<path d="M12 3.5 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.1"/>',
  wifi: '<path d="M2.5 9a14 14 0 0 1 19 0M5.5 12.5a9.5 9.5 0 0 1 13 0M8.7 16a5 5 0 0 1 6.6 0"/><circle cx="12" cy="19.5" r="1"/>',
  swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
  bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.7.6 1 1.3 1 2.1h5c0-.8.3-1.5 1-2.1A6 6 0 0 0 12 3z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  send: '<path d="M21 3 3 10.5l7 2.5 2.5 7z"/><path d="m10 13 4-4"/>',
  filter: '<path d="M3.5 5h17l-6.5 8v6l-4-2v-4z"/>',
  home: '<path d="M3.5 11 12 4l8.5 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
  briefcase: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7M3 12.5h18"/>',
  train: '<rect x="5" y="3.5" width="14" height="14" rx="3"/><path d="M5 11.5h14M9 21l1.5-3.5M15 21l-1.5-3.5M9 14.5h.01M15 14.5h.01"/>',
  route: '<circle cx="6" cy="18.5" r="2.5"/><circle cx="18" cy="5.5" r="2.5"/><path d="M8.5 18.5H16a3.5 3.5 0 0 0 0-7H8a3 3 0 0 1 0-6h7.5"/>',
  undo: '<path d="M9 8h6a4.5 4.5 0 0 1 0 9H8M9 4 5 8l4 4"/>',
  pencil: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  cloudup: '<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 10.5a4 4 0 0 1-.5 8"/><path d="M12 19v-7M9 14.5l3-3 3 3"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20c.8-3.8 3.8-6 7.5-6s6.7 2.2 7.5 6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1"/>',
  logout: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4M15 8l4 4-4 4M19 12H9"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.5 5.7 3.5 9S14.5 18.3 12 21c-2.5-2.7-3.5-5.7-3.5-9S9.5 5.7 12 3z"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  // Catégories de dépense et pavé (« Cap »)
  food: '<path d="M6 3v7a2 2 0 0 0 4 0V3M8 3v18M17 21V3c-2.5 1-3.5 4-3.5 7.5H17"/>',
  ticket: '<path d="M3 7h18v3.5a1.5 1.5 0 0 0 0 3V17H3v-3.5a1.5 1.5 0 0 0 0-3zM14 7v10"/>',
  bag: '<path d="M5 8h14l1 13H4zM8.5 11V7a3.5 3.5 0 0 1 7 0v4"/>',
  heart: '<path d="M12 20.5C5 16 3 12.5 3 9.3A4.7 4.7 0 0 1 12 7.5a4.7 4.7 0 0 1 9 1.8c0 3.2-2 6.7-9 11.2z"/>',
  // Créer un voyage : le genre, avec qui
  city: '<path d="M4 21V8l6-3v16M10 21V10h10v11M13.5 14h.01M16.5 14h.01M13.5 17.5h.01M16.5 17.5h.01M7 11h.01M7 15h.01M2 21h20"/>',
  hill: '<path d="M2.5 19 9 7l4 7 2.5-4 6 9z"/>',
  family: '<circle cx="7.5" cy="7" r="3"/><circle cx="17" cy="9" r="2.6"/><circle cx="12.5" cy="14.5" r="2"/><path d="M2.5 20c.3-5 2-7.5 5-7.5 1 0 1.8.2 2.5.7M21.5 20c-.2-3.8-1.7-6-4.5-6-.7 0-1.3.1-1.8.4M9 21c.2-2.3 1.3-3.5 3.5-3.5S15.8 18.7 16 21"/>',
  duo: '<circle cx="8" cy="8.5" r="3.3"/><circle cx="16.5" cy="8.5" r="3.3"/><path d="M2 19.5c.4-3.5 2.7-5.5 6-5.5 2 0 3.5.7 4.5 2M12.5 19.5c.4-3.5 1.7-5.5 4-5.5 3 0 5 2 5.5 5.5"/>',
  crew: '<circle cx="12" cy="7.5" r="3.2"/><circle cx="4.8" cy="10" r="2.3"/><circle cx="19.2" cy="10" r="2.3"/><path d="M6.5 20c.4-4 2.5-6 5.5-6s5.1 2 5.5 6M1.5 18c.2-2.3 1.3-3.7 3.3-3.700M22.5 18c-.2-2.3-1.3-3.7-3.3-3.7"/>',
  newtrip: '<path d="M12.5 20H6a2.5 2.5 0 0 1-2.5-2.5v-8A2.5 2.5 0 0 1 6 7h12a2.5 2.5 0 0 1 2.5 2.5V12M8.5 7V5a1.5 1.5 0 0 1 1.5-1.5h4A1.5 1.5 0 0 1 15.5 5v2M18.5 15.500v6M15.5 18.5h6"/>',
  dots: '<path d="M5.5 12h.01M12 12h.01M18.5 12h.01" stroke-width="3.2"/>',
  backspace: '<path d="M9 5h11v14H9l-6-7zM12 9.5l5 5M17 9.5l-5 5"/>',
};

/** Catégorie d'activité → icône. */
export const CATEGORY_ICONS = { Famille: 'home', Amis: 'users', Loisir: 'compass', Travail: 'briefcase', Logistique: 'train' };

/**
 * Balisage SVG d'une icône. Un nom inconnu renvoie un SVG vide : l'interface ne casse jamais.
 * @param {string} name  clé de ICONS
 * @param {number} [size=20]  taille en pixels
 */
export function icon(name, size = 20) {
  const s = Number(size) || 20;
  return `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONS[name] || ''}</svg>`;
}
