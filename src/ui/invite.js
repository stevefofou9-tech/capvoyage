// ==========================================================================
// CAPVOYAGE - REJOINDRE UN VOYAGE PAR UN LIEN (REQ-9.5)
// Qui invite, quel voyage, et un seul bouton. Rien n'est rejoint sans un appui.
// ==========================================================================

import { Places } from '../domain/Places.js';
import { TripDates } from '../domain/TripDates.js';
import { getLocalDateTime } from '../domain/NowService.js';
import { dialHtml } from './dial.js';
import { icon } from './icons.js';
import { esc, popPage, pushPage } from './sheet.js';

const KEY = 'capvoyage_invite';

/** Lit le jeton du lien et le retire de l'adresse : il survit ainsi à la connexion, sans rester visible. */
export function keepInvite() {
  const token = /^#invite=([\w-]{10,64})$/.exec(location.hash)?.[1];
  if (!token) return;
  try { localStorage.setItem(KEY, token); } catch { /* stockage indisponible : le lien se rouvrira */ }
  history.replaceState(history.state, '', location.pathname + location.search);
}

/**
 * @param {object} deps
 * @param {() => void} deps.show   affiche cet écran
 * @param {() => void} deps.leave  réaffiche l'écran d'où l'on vient
 * @param {() => boolean} deps.isAuthenticated
 * @param {(method, url, body) => Promise<object>} deps.callApi
 * @param {() => void} deps.signUp
 * @param {(trip: object) => void} deps.onJoined
 */
export function createInviteScreen({ show, leave, isAuthenticated, callApi, signUp, onJoined }) {
  const view = document.getElementById('invite-view');
  let token = null;
  let details = null;

  const waiting = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const forget = () => { try { localStorage.removeItem(KEY); } catch { /* rien à oublier */ } };

  function draw({ title, text, buttons, trip = null }) {
    view.innerHTML = `<div class="c-visitor tc-${trip ? TripDates.colorIndex(trip) : 1}">${dialHtml(trip && Places.of(trip))}
      <header class="c-brand"><span class="c-name">CapVoyage</span></header>
      <div class="c-pitch"><h1>${esc(title)}</h1><p>${esc(text)}</p><p class="c-error" role="alert" hidden></p>${buttons}</div></div>`;
  }
  const button = (act, label, style = 'is-white') => `<button type="button" class="c-btn ${style}" data-act="${act}">${label}</button>`;

  /** Ouvre l'invitation gardée, s'il y en a une. */
  async function open() {
    token = waiting();
    if (!token) return;
    details = null;
    pushPage(leave);
    draw({ title: 'Une invitation', text: 'Un instant…', buttons: '' });
    show();
    await load();
  }

  async function load() {
    const asked = token;
    try {
      details = await callApi('POST', '/api/invite/read', { token });
    } catch (err) {
      if (asked !== token) return;
      const offline = !navigator.onLine || err.offline;
      if (!offline) forget();
      draw({ title: offline ? 'Pas de réseau' : 'Invitation expirée', text: offline ? 'L’invitation s’ouvrira dès la connexion revenue.' : err.message, buttons: (offline ? button('retry', 'Réessayer') : '') + button('later', offline ? 'Plus tard' : 'Continuer', 'is-clear') });
      return;
    }
    if (asked === token) drawDetails();
  }

  function drawDetails() {
    const { from, name, country, startDate, endDate } = details;
    draw({
      trip: { country, days: [{ city: name }] },
      title: `${name}, avec ${from}`,
      text: `${TripDates.span(startDate, endDate, getLocalDateTime().date)}. Préparatifs, programme et budget : le même voyage, chacun sur son téléphone.`,
      buttons: button('join', `${icon('check', 24)}${isAuthenticated() ? 'Rejoindre le voyage' : 'Rejoindre avec mon e-mail'}`) + button('later', 'Plus tard', 'is-clear')
    });
  }

  async function join() {
    if (!isAuthenticated()) { signUp(); return; }
    const main = view.querySelector('[data-act="join"]');
    main.disabled = true;
    try {
      const { trip } = await callApi('POST', '/api/invite/join', { token });
      forget();
      onJoined(trip);
    } catch (err) {
      main.disabled = false;
      const error = view.querySelector('.c-error');
      error.textContent = err.message;
      error.hidden = false;
    }
  }

  const ACTIONS = { join, retry: load, later: () => { forget(); token = null; popPage(); } };
  view.addEventListener('click', event => { const el = event.target.closest('[data-act]'); if (el) ACTIONS[el.dataset.act]?.(); });

  return { open, isWaiting: () => !!waiting() };
}
