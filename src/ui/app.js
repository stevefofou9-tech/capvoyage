// ==========================================================================
// CAPVOYAGE - POINT D'ENTRÉE (app.js)
// Session, voyages gardés sur l'appareil, synchronisation, et passage d'un écran à l'autre.
// ==========================================================================

import { BudgetEngine } from '../domain/BudgetEngine.js';
import { TodoService } from '../domain/TodoService.js';
import { TripDates } from '../domain/TripDates.js';
import { TripService } from '../domain/TripService.js';
import { TripStore } from '../domain/TripStore.js';
import { AuthService } from '../domain/AuthService.js';
import { PrepareView } from '../domain/PrepareView.js';
import { DestinationRules } from '../domain/DestinationRules.js';
import { Split } from '../domain/Split.js';
import { SyncQueue, SyncStatus } from '../domain/SyncQueue.js';
import { NowService, getLocalDateTime } from '../domain/NowService.js';
import { summarizeVersion } from '../domain/VersionSummary.js';
import { YearView } from '../domain/YearView.js';
import { icon } from './icons.js';
import { createLoginScreen } from './account.js';
import { createBudgetScreen } from './budget.js';
import { createCreateScreen } from './create.js';
import { dialHtml, morph } from './dial.js';
import { createHomeScreen } from './home.js';
import { createInviteScreen, keepInvite } from './invite.js';
import { createPlanScreen } from './plan.js';
import { createPrepareScreen } from './prepare.js';
import { createSplitScreen } from './split.js';
import { askChoice, bringToFront, clearPages, esc, historySettled, openDialog, plural, popPage, pushPage, setupSheet, startHistory } from './sheet.js';
import { createTripScreen } from './trip.js';

const SESSION_KEY = 'capvoyage_session';
const PASSPORTS_KEY = 'capvoyage_passports';
const LAST_EMAIL_KEY = 'capvoyage_last_email';
const OPEN_TRIP_KEY = 'capvoyage_open_trip'; // sessionStorage : un rechargement rouvre le même voyage
const DEMO_TRIP_ID = 'trip-cameroun-seed';
const APP_VERSION = '3.1';
// Build du code réellement chargé (app.js?v=...). Le demander au serveur ferait croire à un code
// périmé, restauré par iOS, qu'il est à jour.
const RUNNING_BUILD = new URL(import.meta.url).searchParams.get('v');
const RELOADED_FOR_KEY = 'capvoyage_reloaded_for';
const UPDATE_CHECK_MS = 30 * 60 * 1000;
const SYNC_RETRY_MS = 30000;
const NEWS_MS = 20000;         // voyage partagé ouvert : ce que l'autre a changé (REQ-9.8)
const SERVER_FIELDS = ['version', 'sharing', 'me', 'members', 'invited'];
const UNDO_MS = 6000;
const ENTER_MS = 700;

// Deux rangements séparés : un visiteur et un compte ne partagent rien sur l'appareil
const stores = {
  account: new TripStore({ storage: localStorage, key: 'capvoyage_trips_v1', legacyKey: 'capvoyage_trip_cache' }),
  demo: new TripStore({ storage: localStorage, key: 'capvoyage_demo_trips_v1', legacyKey: 'capvoyage_demo_trip' })
};

const state = {
  session: null,          // { token, email, isDemo }
  trip: null,             // voyage ouvert
  view: null,             // visitor, home, year, create, login, app
  activeTab: 'tab-todos',
  deleted: [],            // voyages supprimés, encore récupérables
  loading: false,
  failed: false,
  writes: 0,              // compte les enregistrements : une liste demandée avant l'un d'eux est périmée
  isReadOnly: false,      // lien de partage
  sharedSections: null,   // sections visibles par ce lien (ADR-006)
  syncQueue: null,        // envois en attente (ADR-003)
  swRegistration: null,
  build: null,
  updateAvailable: false
};

const elements = {
  tabButtons: document.querySelectorAll('.c-tab[data-tab]'),
  tabPanes: document.querySelectorAll('.tab-pane'),
  dialogUserProfile: document.getElementById('dialog-user-profile'),
  updateBanner: document.getElementById('update-banner'),
  profileVersionLabel: document.getElementById('profile-version-label')
};

const store = () => (isAuthenticated() ? stores.account : stores.demo);

// ==========================================================================
// SYSTÈME DE TOASTS & ACCESSIBILITÉ DES DIALOGUES (WCAG CONFORME)
// ==========================================================================
const screens = {};           // { home, create, login, trip, prepare, plan, budget }

export function showToast(message, options = {}) {
  const opts = typeof options === 'string' ? { type: options } : (options || {});
  const { type = 'info', undoCallback = null, actionLabel = 'Annuler', duration = 5000 } = opts;
  const actions = opts.actions || (undoCallback ? [{ label: actionLabel, run: undoCallback }] : []);
  const container = document.getElementById('toast-container');
  if (!container) return;

  bringToFront(container);

  const item = document.createElement('div');
  item.className = `toast-item toast-${type}`;
  // Dans un voyage, le message prend sa couleur
  const tripColor = state.view === 'app' && document.getElementById('view-app').className.match(/\btc-\d\b/);
  if (tripColor) item.classList.add(tripColor[0]);

  const failed = ['warning', 'danger', 'error'].includes(type);
  if (failed || type === 'success' || actions.length) {
    item.insertAdjacentHTML('beforeend', `<i class="toast-mark" aria-hidden="true">${icon(failed ? 'alert' : 'check', 20)}</i>`);
  }

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  item.appendChild(textSpan);

  let timerId = null;

  actions.forEach(({ label, run }) => {
    const button = document.createElement('button');
    button.className = `toast-undo-btn ${label === 'Annuler' ? '' : 'is-main'}`;
    button.textContent = label;
    button.addEventListener('click', () => {
      clearTimeout(timerId);
      item.remove();
      run();
    });
    item.appendChild(button);
  });

  container.appendChild(item);

  timerId = setTimeout(() => {
    item.style.opacity = '0';
    item.style.transform = 'translateY(8px)';
    item.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
    setTimeout(() => item.remove(), 200);
  }, duration);

  return {
    dismiss: () => {
      clearTimeout(timerId);
      item.remove();
    }
  };
}

// ==========================================================================
// OUVERTURE
// ==========================================================================

/** Remplace chaque <span data-icon="nom"> du HTML statique par l'icône SVG correspondante. */
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon, Number(el.dataset.iconSize) || 20);
  });
}

async function initApp() {
  state.reopen = sessionStorage.getItem(OPEN_TRIP_KEY);
  keepInvite();
  hydrateIcons();
  setupEventListeners();
  initSyncQueue();
  createScreens();
  startHistory();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', paintStatusBar);
  setInterval(renderClock, 60000);
  document.getElementById('visitor-dial').outerHTML = dialHtml([4.05, 9.7]);
  const appHeader = document.getElementById('trip-header');
  addEventListener('scroll', () => appHeader.classList.toggle('is-stuck', scrollY > 4), { passive: true });

  // 1. Vérification de la session en cache local (Device-first)
  try {
    const parsed = JSON.parse(localStorage.getItem(SESSION_KEY));
    if (parsed && (parsed.isDemo || parsed.token || parsed.email)) state.session = parsed;
  } catch (e) {
    console.warn('Session locale non valide');
  }

  // 2. Détection du mode Partage en Lecture Seule (?share=token)
  const urlParams = new URLSearchParams(window.location.search);
  const shareToken = urlParams.get('share');
  if (shareToken) {
    state.isReadOnly = true;
    document.body.classList.add('mode-readonly');
    document.getElementById('readonly-banner').hidden = false;
    await openSharedTrip(shareToken);
    registerServiceWorker();
    return;
  }

  try {
    const shareNotice = sessionStorage.getItem('capvoyage_share_notice');
    if (shareNotice) {
      sessionStorage.removeItem('capvoyage_share_notice');
      showToast(`${shareNotice}`, { type: 'warning', duration: 10000 });
    }
  } catch (e) { /* stockage indisponible */ }

  // 3. Les voyages, ou la page des visiteurs
  if (state.session) enterHome();
  else show('visitor');
  screens.invite.open();

  // 4. Enregistrement PWA (Service Worker)
  registerServiceWorker();
}

// --------------------------------------------------------------------------
// Mises à jour de l'application (ADR-009)
// --------------------------------------------------------------------------
function registerServiceWorker() {
  state.build = RUNNING_BUILD;
  renderVersionLabels();
  if (!window.location.protocol.startsWith('http')) return;
  // La détection ne dépend pas du Service Worker : certains navigateurs iOS n'en ont pas
  watchForUpdates();
  if (!('serviceWorker' in navigator)) return;

  // Répond au « PING » du nouveau Service Worker : « mon code sait gérer les mises à jour,
  // inutile de me recharger de force ».
  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'PING' && event.ports && event.ports[0]) {
      event.ports[0].postMessage({ type: 'PONG', build: state.build });
    }
  });

  // Un nouveau Service Worker a pris la main : proposer l'actualisation (jamais de rechargement surprise)
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadController) markUpdateAvailable();
  });

  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' })
    .then((registration) => { state.swRegistration = registration; })
    .catch(err => {
      console.warn('Enregistrement ServiceWorker non disponible:', err);
    });

}

function watchForUpdates() {
  // Revérification : démarrage, retour au premier plan, page restaurée, retour du réseau, toutes les 30 min
  const checkAndReload = async () => {
    await checkForUpdate();
    reloadIfIdle();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkAndReload();
  });
  window.addEventListener('pageshow', (event) => { if (event.persisted) checkAndReload(); });
  window.addEventListener('online', () => checkForUpdate());
  setInterval(() => checkForUpdate(), UPDATE_CHECK_MS);
  checkAndReload();

  document.getElementById('btn-update-now').addEventListener('click', () => applyUpdate());
  document.getElementById('btn-profile-refresh').addEventListener('click', () => hardRefresh());
}

// Rien d'ouvert ni de saisi : on recharge seul, une fois par version (sinon la barre reste affichée)
function reloadIfIdle() {
  if (!state.updateAvailable || !isIdleForReload()) return;
  const target = state.serverBuild || 'sw';
  if (sessionStorage.getItem(RELOADED_FOR_KEY) === target) return;
  sessionStorage.setItem(RELOADED_FOR_KEY, target);
  applyUpdate();
}

function renderVersionLabels() {
  const text = `Version ${APP_VERSION}${state.build ? ` · build ${state.build}` : ''}`;
  if (elements.profileVersionLabel) elements.profileVersionLabel.textContent = text;
}

async function fetchBuildId() {
  try {
    const res = await fetch('/api/version', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()).build || null;
  } catch (err) {
    return null;
  }
}

async function checkForUpdate() {
  if (!navigator.onLine) return;
  if (state.swRegistration) state.swRegistration.update().catch(() => {});
  const build = await fetchBuildId();
  if (!build) return;
  state.serverBuild = build;
  if (state.build === null) {
    state.build = build;
    renderVersionLabels();
  } else if (build !== state.build) {
    markUpdateAvailable();
  }
}

function markUpdateAvailable() {
  state.updateAvailable = true;
  if (elements.updateBanner) elements.updateBanner.hidden = false;
}

// Rien d'ouvert, aucune saisie en cours, aucune modification en attente de synchro
function isIdleForReload() {
  const active = document.activeElement;
  const typing = active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName);
  const pending = state.syncQueue && state.syncQueue.getStatus() === SyncStatus.PENDING;
  const asking = ['create', 'login', 'invite'].includes(state.view);
  return !document.querySelector('dialog[open]') && !typing && !pending && !asking;
}

// Termine la synchro en attente (3 s au plus) avant de recharger : aucune modification perdue
async function flushBeforeReload() {
  await Promise.race([
    flushSync().catch(() => {}),
    new Promise(resolve => setTimeout(resolve, 3000))
  ]);
  await historySettled();
}

async function applyUpdate() {
  await flushBeforeReload();
  window.location.reload();
}

// Actualisation complète : la page /reset désinscrit le Service Worker, vide les caches de l'app et le cache HTTP
// du navigateur (Clear-Site-Data: "cache"), sans jamais toucher au localStorage (ADR-009)
async function hardRefresh() {
  if (!navigator.onLine) {
    showToast("Connecte-toi à Internet pour actualiser l'application.", { type: 'warning' });
    return;
  }
  await flushBeforeReload();
  window.location.assign('/reset');
}

// ==========================================================================
// PASSER D'UN ÉCRAN À L'AUTRE
// ==========================================================================

const VIEWS = ['visitor', 'home', 'year', 'create', 'login', 'invite', 'app'];
const renderers = { home: () => screens.home.render(), year: () => screens.home.renderYear(), app: () => renderAll() };

function show(name) {
  const changed = state.view !== name;
  state.view = name;
  VIEWS.forEach(v => document.getElementById(`view-${v}`).classList.toggle('active', v === name));
  if (name !== 'app') sessionStorage.removeItem(OPEN_TRIP_KEY);
  renderers[name]?.();
  if (changed) scrollTo(0, 0);
  paintStatusBar();
}

/** La barre d'état du téléphone prolonge la couleur du haut de l'écran. */
function paintStatusBar() {
  const top = document.querySelector('.view-screen.active :is(.c-cover, .c-visitor)');
  const plain = getComputedStyle(document.body).backgroundColor;
  document.querySelector('meta[name="theme-color"]').content = top && state.view !== 'home' ? getComputedStyle(top).backgroundColor : plain;
}

function enterHome() {
  show('home');
  const open = state.reopen;
  state.reopen = null;
  if (open && store().get(open)) openTrip(open);
  refreshTrips();
  syncPassports();
}

/** Ouvre un voyage gardé sur l'appareil. Le retour ramène d'où l'on vient. */
function openTrip(id, { card = null, tab = null } = {}) {
  const trip = store().get(id);
  if (!trip) return;
  const from = state.view === 'year' ? 'year' : 'home';
  if (state.view === 'create') clearPages();
  if (state.view !== 'app') pushPage(() => show(from));
  state.trip = trip;
  morph(card, () => {
    switchTab(tab || homeTab());
    show('app');
    enterAnimation(document.getElementById('view-app'), 'is-opening');
  }, () => document.querySelector('.tab-pane.active .c-cover'));
  sessionStorage.setItem(OPEN_TRIP_KEY, id);
  openConflictDialog();
}

function enterAnimation(el, name) {
  el.classList.add(name);
  setTimeout(() => el.classList.remove(name), ENTER_MS);
}

/** Le voyage ouvert n'est plus là : retour à la liste. */
function leaveTrip() {
  state.trip = null;
  clearPages();
  show(state.session ? 'home' : 'visitor');
}

/** Avant le départ, on prépare ; ensuite, on dépense. */
function homeTab() {
  return NowService.getCurrentDay(state.trip, new Date()).phase === 'before' ? 'tab-todos' : 'tab-budget';
}

// ==========================================================================
// GESTION DU VOYAGE & PERSISTANCE (Offline-First)
// ==========================================================================

function isAuthenticated() {
  return !!(state.session && state.session.token && !state.session.isDemo);
}

function authHeaders(extra = {}) {
  return isAuthenticated() ? { ...extra, 'Authorization': `Bearer ${state.session.token}` } : { ...extra };
}

/** Appel au serveur : renvoie la réponse, ou lève l'erreur telle qu'elle peut s'afficher. */
async function callApi(method, url, body) {
  const res = await fetch(url, { method, headers: authHeaders(body ? { 'Content-Type': 'application/json' } : {}), body: body && JSON.stringify(body) })
    .catch(() => { throw Object.assign(new Error('Pas de réseau : réessaie une fois en ligne.'), { offline: true }); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || `Erreur ${res.status}`), { status: res.status, left: data.left });
  return data;
}

function readJsonStorage(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

// --------------------------------------------------------------------------
// Passeports du profil (REQ-7.8) : { passports, pending } gardé sur l'appareil, puis sur le compte
// --------------------------------------------------------------------------
function getPassports() {
  return DestinationRules.cleanPassports(readJsonStorage(PASSPORTS_KEY)?.passports);
}

function storePassports(passports, pending) {
  localStorage.setItem(PASSPORTS_KEY, JSON.stringify({ passports, pending }));
}

// Envoie un choix en attente, sinon relit celui du compte. Sans réseau, la copie locale fait foi.
async function syncPassports() {
  if (!isAuthenticated() || state.isReadOnly) return;
  const local = readJsonStorage(PASSPORTS_KEY);
  try {
    const res = await fetch('/api/user/profile', local?.pending
      ? { method: 'PUT', headers: authHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ passports: getPassports() }) }
      : { headers: authHeaders() });
    if (!res.ok) return;
    const { passports } = await res.json();
    // Un choix fait pendant l'échange n'est pas écrasé
    if (JSON.stringify(readJsonStorage(PASSPORTS_KEY)) !== JSON.stringify(local)) return;
    storePassports(passports, false);
    if (state.trip) screens.prepare.render();
  } catch { /* hors ligne : nouvel essai à la prochaine ouverture ou au retour du réseau */ }
}

function setupPassports() {
  const inputs = [...document.querySelectorAll('input[name="passport"]')];
  inputs.forEach(input => input.addEventListener('change', () => {
    // En démo aussi, le choix reste « en attente » : il suivra le compte s'il est créé ensuite
    storePassports(DestinationRules.cleanPassports(inputs.filter(i => i.checked).map(i => i.value)), true);
    renderPassports();
    if (state.trip) screens.prepare.render();
    syncPassports();
  }));
  window.addEventListener('online', () => syncPassports());
}

function renderPassports() {
  const passports = getPassports();
  document.querySelectorAll('input[name="passport"]').forEach(input => {
    input.checked = passports.includes(input.value);
  });
}

// --------------------------------------------------------------------------
// Synchronisation hors-ligne versionnée (ADR-003)
// --------------------------------------------------------------------------
class SessionExpiredError extends Error {}

function initSyncQueue() {
  const keep = trip => { state.writes++; stores.account.put(trip); if (state.trip?.id === trip.id) state.trip = trip; };
  state.syncQueue = new SyncQueue({
    storage: localStorage,
    transport: async (trip, baseVersion) => {
      if (!isAuthenticated()) throw new Error('Session absente');
      const res = await fetch('/api/trip', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ trip, baseVersion, merge: true })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) return { status: 'conflict', trip: data.trip };
      if (res.status === 401) throw new SessionExpiredError(data.error);
      if (res.status === 410) return { status: 'gone' };
      if (data.left) return { status: 'left' };
      // Refus définitif (voyage d'une autre personne, contenu invalide) : ne pas bloquer les autres envois
      if (!res.ok) throw Object.assign(new Error(data.error || `HTTP ${res.status}`), { refused: res.status >= 400 && res.status < 500 && res.status !== 429 });
      return { status: 'ok', trip: data.trip, merged: data.merged };
    },
    onStatus: renderSyncIndicator,
    onError: (err) => {
      if (err instanceof SessionExpiredError) handleSessionExpired();
      else if (err.refused) say(`Ce voyage reste sur ton téléphone, le compte l'a refusé : ${err.message}`, { type: 'warning', duration: 10000 });
    },
    onSaved: (serverTrip, merged) => {
      const trip = merged || stores.account.get(serverTrip.id);
      if (!trip) return;
      keep(withServerFields(trip, serverTrip));
      if (merged) renderCurrent();
    },
    onGone: dropGone,
    onLeft: dropLeft,
    onConflict: (serverTrip) => {
      keep(serverTrip);
      renderCurrent();
      openConflictDialog();
    }
  });

  setInterval(() => {
    if (state.syncQueue.getStatus() === SyncStatus.PENDING && navigator.onLine) flushSync();
  }, SYNC_RETRY_MS);

  // En cas de conflit, l'indicateur permet de trancher à tout moment
  document.getElementById('sync-indicator')?.addEventListener('click', () => {
    const status = state.syncQueue.getStatus();
    if (status === SyncStatus.PENDING) flushSync();
    else if (status === SyncStatus.CONFLICT) openConflictDialog();
  });
  setupVersionDialogs();
  renderSyncIndicator(state.syncQueue.getStatus());
}

function withServerFields(trip, serverTrip) {
  for (const key of SERVER_FIELDS) {
    if (serverTrip[key] === undefined) delete trip[key];
    else trip[key] = serverTrip[key];
  }
  return trip;
}

function dropTrip(tripId) {
  state.writes++;
  stores.account.remove(tripId);
  if (state.trip?.id === tripId) { closeDialogs(); leaveTrip(); }
  refreshTrips();
}

function dropGone(tripId) {
  const shared = stores.account.get(tripId)?.me && stores.account.get(tripId).me !== Split.OWNER;
  say(shared ? 'Ce voyage a été supprimé par la personne qui l’a créé.' : 'Ce voyage a été supprimé sur un autre appareil. Tu peux le récupérer en bas de tes voyages.', { duration: 10000 });
  dropTrip(tripId);
}

function dropLeft(tripId) {
  say('Ce voyage n’est plus partagé avec toi.', { duration: 10000 });
  dropTrip(tripId);
}

const closeDialogs = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());

// --------------------------------------------------------------------------
// Voyage partagé (ADR-014)
// --------------------------------------------------------------------------

/** La copie du serveur remplace celle du téléphone. Des changements pas encore envoyés gardent la leur. */
function takeServer(serverTrip) {
  const waiting = state.syncQueue.hasPending(serverTrip.id) && stores.account.get(serverTrip.id);
  const trip = waiting ? withServerFields(waiting, { ...serverTrip, version: waiting.version }) : serverTrip;
  state.writes++;
  stores.account.put(trip);
  if (state.trip?.id === trip.id) state.trip = trip;
  renderCurrent();
}

/** Envoie tout, ou dit pourquoi ce n'est pas possible. */
async function sendAll() {
  await flushSync();
  if (state.trip && state.syncQueue.hasPending(state.trip.id)) throw new Error('Pas de réseau : réessaie une fois en ligne.');
}

/** Voyage partagé, ouvert et visible : relit ce que les autres ont changé. */
async function checkNews() {
  const { trip, writes } = state;
  if (state.view !== 'app' || !trip || !(trip.members || trip.invited) || !isAuthenticated() || document.hidden || !navigator.onLine) return;
  if (state.syncQueue.hasPending(trip.id) || state.syncQueue.getConflict(trip.id)) return;
  const query = new URLSearchParams({ tripId: trip.id, version: trip.version, members: (trip.members || []).join() });
  try {
    const news = await callApi('GET', `/api/trip/news?${query}`);
    // Une modification faite pendant la lecture passe d'abord
    if (news.trip && writes === state.writes && state.trip?.id === trip.id) takeServer(news.trip);
  } catch (err) {
    if (state.trip?.id !== trip.id) return;
    if (err.status === 401) handleSessionExpired();
    else if (err.status === 410) dropGone(trip.id);
    else if (err.left) dropLeft(trip.id);
  }
}

function joinedTrip(trip) {
  state.writes++;
  stores.account.put(trip);
  clearPages();
  show('home');
  openTrip(trip.id);
  say(`Tu fais partie du voyage, ${Split.together(trip)}`, { type: 'success' });
}

async function quitCurrentTrip() {
  const { id } = state.trip;
  const name = TripDates.nameOf(state.trip);
  askChoice({
    title: `Quitter ${name} ?`,
    text: 'Le voyage disparaît de ton téléphone. Tes dépenses restent dans les comptes. Pour revenir, il faudra une nouvelle invitation.',
    choices: [{ label: 'Quitter le voyage', danger: true, run: async () => {
      try {
        await sendAll();
        await callApi('POST', '/api/trip/leave', { tripId: id });
      } catch (err) { say(err.message, { type: 'warning' }); return; }
      state.syncQueue.forget(id);
      dropTrip(id);
      say(`Tu as quitté ${name}`);
    } }]
  });
}

async function flushSync() {
  if (!state.syncQueue || !isAuthenticated()) return;
  await state.syncQueue.flush();
}

// --------------------------------------------------------------------------
// Conflit de synchronisation & versions précédentes
// --------------------------------------------------------------------------
function describeVersion(summary) {
  const when = summary.updatedAt
    ? new Date(summary.updatedAt).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })
    : 'date inconnue';
  const last = summary.lastExpenseDate ? ` (dernière le ${formatDateFr(summary.lastExpenseDate)})` : '';
  return `Modifiée le ${when} · ${plural(summary.expenses, 'dépense')}${last} · ${plural(summary.activities, 'activité')} · ${plural(summary.todos, 'tâche')}`;
}

function openConflictDialog() {
  // Seulement dans le voyage concerné : l'accueil le signale sur sa carte
  const local = state.view === 'app' && state.trip && state.syncQueue.getConflict(state.trip.id);
  const dialog = document.getElementById('dialog-sync-conflict');
  if (!local || dialog.open) return;
  const server = summarizeVersion(state.trip);
  const mine = summarizeVersion(local);
  document.getElementById('conflict-server-summary').textContent = describeVersion(server);
  document.getElementById('conflict-local-summary').textContent = describeVersion(mine);
  const localIsNewer = (mine.updatedAt || '') > (server.updatedAt || '');
  document.getElementById('conflict-local-tag').hidden = !localIsNewer;
  document.getElementById('conflict-server-tag').hidden = localIsNewer;
  openDialog(dialog);
}

function keepLocalVersion() {
  const { id, version } = state.trip;
  const local = state.syncQueue.restoreConflict(id, version);
  if (!local) return;
  state.trip = { ...local, version };
  state.writes++;
  stores.account.put(state.trip);
  renderAll();
  flushSync();
}

async function openHistoryDialog() {
  if (!state.trip || !isAuthenticated()) {
    showToast('Les versions précédentes sont disponibles sur un compte connecté.', { type: 'info' });
    return;
  }
  const res = await fetch(`/api/trip/history?tripId=${encodeURIComponent(state.trip.id)}`, { headers: authHeaders() }).catch(() => null);
  if (!res || !res.ok) {
    showToast('Historique indisponible : vérifie ta connexion.', { type: 'warning' });
    return;
  }
  const { versions } = await res.json();
  const list = document.getElementById('history-list');
  list.innerHTML = versions.length ? '' : '<p class="c-empty">Aucune version précédente pour l\'instant.</p>';
  versions.forEach(v => {
    const card = document.createElement('section');
    card.className = 'c-card';
    card.innerHTML = `
      <h3>${v.kind === 'refusee' ? 'Copie non retenue' : 'Ancienne version'}</h3>
      <p class="c-sub">${esc(describeVersion(v.summary))}</p>
      <button type="button" class="c-btn is-soft">Restaurer</button>
    `;
    card.querySelector('button').addEventListener('click', () => restoreFromHistory(v.id));
    list.appendChild(card);
  });
  openDialog(document.getElementById('dialog-history'));
}

async function restoreFromHistory(historyId) {
  // Les changements en attente partent d'abord : ils seront archivés, pas perdus
  await flushSync();
  const res = await fetch('/api/trip/restore', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ tripId: state.trip.id, historyId })
  }).catch(() => null);
  if (!res || !res.ok) {
    showToast('La restauration a échoué : vérifie ta connexion.', { type: 'error' });
    return;
  }
  const { trip } = await res.json();
  state.syncQueue.dismissConflict(trip.id);
  state.trip = trip;
  state.writes++;
  stores.account.put(trip);
  document.getElementById('dialog-history').close();
  renderAll();
  showToast('Version restaurée.', { type: 'success' });
}

function setupVersionDialogs() {
  const conflict = document.getElementById('dialog-sync-conflict');
  document.getElementById('btn-keep-server').addEventListener('click', () => {
    state.syncQueue.dismissConflict(state.trip.id);
    conflict.close();
  });
  document.getElementById('btn-keep-local').addEventListener('click', () => {
    conflict.close();
    keepLocalVersion();
  });
}

function renderSyncIndicator(status) {
  const el = document.getElementById('sync-indicator');
  if (!el) return;
  const showIndicator = isAuthenticated() && !state.isReadOnly;
  el.hidden = !showIndicator;
  const labels = {
    [SyncStatus.SAVED]: 'Enregistré',
    [SyncStatus.PENDING]: 'En attente de synchro',
    [SyncStatus.CONFLICT]: 'Conflit de synchronisation'
  };
  const icons = { [SyncStatus.SAVED]: 'cloud', [SyncStatus.PENDING]: 'cloudup', [SyncStatus.CONFLICT]: 'alert' };
  const label = labels[status] || '';
  el.innerHTML = label ? `${icon(icons[status] || 'cloud', 20)}<span class="sr-only">${label}</span>` : '';
  el.title = label;
  el.dataset.status = status;
}

function handleSessionExpired() {
  say('Ta session a expiré. Reconnecte-toi : tes modifications partiront ensuite.', { type: 'warning', duration: 8000 });
  localStorage.setItem(LAST_EMAIL_KEY, state.session?.email || '');
  state.session = null;
  localStorage.removeItem(SESSION_KEY);
  if (state.view !== 'login') leaveTrip();
}

/** Lien de partage : vue filtrée par le serveur, en lecture seule. */
async function openSharedTrip(token) {
  const res = await fetch(`/api/trip?share=${encodeURIComponent(token)}`).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!res || !res.ok) {
    showShareUnavailable(data.error || "Ce lien de partage n'est plus actif");
    return;
  }
  state.trip = {
    days: [], todos: [], contacts: [], expenses: [],
    currencies: JSON.parse(JSON.stringify(BudgetEngine.getSupportedCurrencies())),
    totalBudget: 0, baseCurrency: 'EUR',
    ...data
  };
  state.sharedSections = data.sharedSections || [];
  applySharedSectionsVisibility();
  show('app');
  enterAnimation(document.getElementById('view-app'), 'is-opening');
  // Lien qui ne partage que « Avec qui » : rien d'autre à montrer
  if (screens.trip.showsSharedPeople() && state.sharedSections.length === 1) screens.trip.openPeople();
}

/** Envoie ce qui attend, puis relit tous les voyages du compte. L'écran montre déjà ceux de l'appareil. */
async function refreshTrips() {
  if (!isAuthenticated()) return;
  state.loading = !stores.account.list().length;
  if (state.loading) renderCurrent();
  await flushSync();
  if (!isAuthenticated()) return;
  const { writes } = state;
  const res = await fetch('/api/user/trips', { headers: authHeaders() }).catch(() => null);
  const data = res?.ok ? await res.json().catch(() => null) : null;
  if (res?.status === 401) { state.loading = false; handleSessionExpired(); return; }
  if (!isAuthenticated()) return;
  if (data && writes !== state.writes) { refreshTrips(); return; } // une modification a eu lieu pendant la lecture
  state.loading = false;
  state.failed = !data;
  if (data) {
    stores.account.replace(data.trips.map(t => t.trip), id => state.syncQueue.hasPending(id));
    state.deleted = data.deleted;
    if (state.trip) state.trip = stores.account.get(state.trip.id);
    if (!state.trip && state.view === 'app') { leaveTrip(); return; }
  }
  renderCurrent();
  openConflictDialog();
}

function saveTripData() {
  if (!state.trip || state.isReadOnly) return;
  state.writes++;
  if (!store().put(state.trip)) say('Le stockage du téléphone est plein : garde l’application ouverte jusqu’à l’envoi.', { type: 'warning', duration: 10000 });
  if (!isAuthenticated()) return; // démo : uniquement sur cet appareil (REQ-SEC-3)
  state.syncQueue.enqueue(state.trip, state.trip.version ?? 1);
  flushSync();
}

// ==========================================================================
// RENDU COMPLET DES COMPOSANTS DE L'APPLICATION
// ==========================================================================

function createScreens() {
  const common = { getTrip: () => state.trip, isReadOnly: () => state.isReadOnly, change, undoable };
  const colorOf = trip => YearView.colors(store().list()).get(trip.id) ?? TripDates.colorIndex(trip);
  const split = createSplitScreen({ ...common, isAuthenticated, toast: say, callApi, sendAll, takeServer, signUp: () => { clearPages(); screens.login.open(); } });
  screens.budget = createBudgetScreen({ ...common, save: saveTripData, showBudgetTab, toast: say, split });
  screens.trip = createTripScreen({
    ...common,
    colorOf,
    isAuthenticated,
    split,
    sharedSections: () => state.sharedSections,
    go: { leave: leaveByButton, openBudget: () => screens.budget.openBudget(), openShare: openShareDialog, openHistory: openHistoryDialog, deleteTrip: askDeleteTrip, quitTrip: quitCurrentTrip }
  });
  screens.home = createHomeScreen({
    getTrips: () => store().list(),
    getDeleted: () => (isAuthenticated() ? state.deleted : []),
    getState: () => ({ loading: state.loading, failed: state.failed, demo: !isAuthenticated() }),
    hasConflict: id => isAuthenticated() && !!state.syncQueue.getConflict(id),
    go: {
      open: (id, card) => openTrip(id, { card }),
      create: () => screens.create.open(),
      expense: id => { state.trip = store().get(id); screens.budget.openEntry(); },
      year: () => { pushPage(() => show('home')); show('year'); },
      back: popPage,
      account: openAccount,
      signUp: () => screens.login.open(),
      undelete: undeleteTrip,
      retry: refreshTrips
    }
  });
  const leaveQuestions = () => show(state.session ? 'home' : 'visitor');
  screens.create = createCreateScreen({ getTrips: () => store().list(), show: () => show('create'), leave: leaveQuestions, onCreated: addTrip, toast: say });
  screens.login = createLoginScreen({ show: () => show('login'), leave: leaveQuestions, onSignedIn: signIn });
  screens.invite = createInviteScreen({
    show: () => show('invite'), leave: leaveQuestions, isAuthenticated, callApi, onJoined: joinedTrip,
    signUp: () => { clearPages(); screens.login.open(); }
  });
  screens.prepare = createPrepareScreen({ ...common, split, getPassports, notePrice: named => screens.budget.openEntry(named) });
  screens.plan = createPlanScreen({ ...common, openContact: screens.trip.openContact });
}

const renderCurrent = () => renderers[state.view]?.();

/** Une dépense notée depuis l'accueil ouvre le voyage sur son budget. */
function showBudgetTab() {
  if (state.view === 'app') switchTab('tab-budget');
  else openTrip(state.trip.id, { tab: 'tab-budget' });
}

function renderAll() {
  if (!state.trip) return;
  document.getElementById('demo-exit-banner').hidden = isAuthenticated() || state.isReadOnly;
  renderClock();
  screens.budget.render();
  if (state.syncQueue) renderSyncIndicator(state.syncQueue.getStatus());
}

/** Ce qui dépend de l'heure : relu chaque minute, redessiné seulement si le texte a changé. */
function renderClock() {
  if (state.view === 'home') screens.home.render();
  if (!state.trip || state.view !== 'app') return;
  screens.trip.render();
  screens.prepare.render();
  screens.plan.render();
}

/** Toute modification du voyage passe par ici : modifier, enregistrer, redessiner. */
function change(fn) {
  if (!state.trip || state.isReadOnly) return;
  fn(state.trip);
  saveTripData();
  renderCurrent();
}

let message = null; // un seul message à la fois : « Annuler » vise toujours la dernière action
function say(text, options) {
  message?.dismiss();
  message = showToast(text, options);
  return message;
}

function undoable(text, undo, more = []) {
  const tripId = state.trip.id;
  say(text, { duration: UNDO_MS, actions: [...more, { label: 'Annuler', run: () => { if (state.trip?.id === tripId) change(undo); } }] });
}

// ==========================================================================
// CONFIGURATION DES GESTIONNAIRES D'ÉVÉNEMENTS
// ==========================================================================

function setupEventListeners() {

  // Détection du statut réseau (En ligne / Hors-ligne)
  window.addEventListener('offline', () => {
    showToast('Mode hors ligne activé : tes modifications sont gardées sur cet appareil', 'warning');
  });
  window.addEventListener('online', async () => {
    await flushSync();
    if (isAuthenticated() && state.syncQueue.getStatus() === SyncStatus.SAVED) {
      showToast('Connexion rétablie : modifications synchronisées', 'success');
    }
  });

  setInterval(checkNews, NEWS_MS);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNews(); });

  // Compte, partage, versions, conflit : le voile, la poignée et le retour les ferment
  document.querySelectorAll('#dialog-user-profile, #dialog-share, #dialog-history, #dialog-sync-conflict').forEach(dialog => {
    setupSheet(dialog);
    dialog.addEventListener('click', event => { if (event.target.closest('[data-act="close"]')) dialog.close(); });
  });

  document.getElementById('btn-login').addEventListener('click', () => screens.login.open());
  document.getElementById('btn-start').addEventListener('click', () => screens.create.open());
  document.getElementById('btn-demo').addEventListener('click', openExample);
  document.getElementById('btn-demo-create-account').addEventListener('click', () => { popPage(); screens.login.open(); });

  // 4. Onglets
  elements.tabButtons.forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  document.getElementById('btn-profile-logout').addEventListener('click', () => { elements.dialogUserProfile.close(); logoutUser(); });

  setupShareDialog();
  setupPassports();
}

// --------------------------------------------------------------------------
// Créer, essayer, se connecter
// --------------------------------------------------------------------------
function startDemoSession() {
  if (state.session) return;
  state.session = AuthService.createDemoSession();
  localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
}

/** Range le voyage sur l'appareil, l'ouvre, puis l'envoie dès que possible. */
function addTrip(trip) {
  startDemoSession();
  trip.todos = PrepareView.withDueDates(TodoService.createDefaultTodos(trip.country, { days: trip.days.length, passports: getPassports(), types: trip.types }), trip.startDate);
  trip.version = 0; // jamais enregistré par le serveur
  store().put(trip);
  openTrip(trip.id, { tab: 'tab-todos' });
  saveTripData();
}

/** Le voyage d'exemple, comme s'il avait commencé la semaine dernière. */
async function openExample() {
  if (!stores.demo.get(DEMO_TRIP_ID)) {
    const button = document.getElementById('btn-demo');
    button.disabled = true;
    const trip = await callApi('GET', '/api/trip').catch(err => { say(err.message, { type: 'warning' }); return null; });
    button.disabled = false;
    if (!trip) return;
    const start = TripDates.addDays(getLocalDateTime().date, -8);
    const { shift } = TripDates.change(trip, start, TripDates.addDays(start, TripDates.length(trip) - 1));
    trip.expenses.forEach(e => { if (e.date) e.date = TripDates.addDays(e.date, shift); });
    stores.demo.put(trip);
  }
  startDemoSession();
  show('home');
  openTrip(DEMO_TRIP_ID);
}

async function signIn(data, typedEmail) {
  const email = data.email || data.user?.email || typedEmail;
  // Une autre personne sur ce téléphone ne reprend ni les voyages ni les envois de la précédente
  const last = localStorage.getItem(LAST_EMAIL_KEY);
  if (last && last !== email) { stores.account.clear(); state.syncQueue.clear(); }
  localStorage.removeItem(LAST_EMAIL_KEY);

  state.session = { token: data.token, email, isDemo: false };
  localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
  // Les voyages créés avant le compte le suivent. L'exemple, non.
  const mine = stores.demo.list().filter(t => t.id !== DEMO_TRIP_ID);
  mine.forEach(trip => {
    trip.version = 0;
    stores.account.put(trip);
    state.syncQueue.enqueue(trip, 0);
  });
  stores.demo.clear();
  state.trip = null;
  clearPages();
  enterHome();
  if (screens.invite.isWaiting()) { screens.invite.open(); return; }
  if (mine.length) say(`${plural(mine.length, 'voyage')} de ce téléphone ${mine.length > 1 ? 'sont' : 'est'} maintenant dans ton compte`, { duration: UNDO_MS });
}

// --------------------------------------------------------------------------
// Partage paramétrable (ADR-006)
// --------------------------------------------------------------------------
const SHARE_SECTION_TABS = {
  planning: 'tab-planning',
  todos: 'tab-todos',
  budget: 'tab-budget'
};

function getShareUrl(token) {
  return token ? `${window.location.origin}${window.location.pathname}?share=${token}` : '';
}

function renderShareDialog(sharing) {
  const dialog = document.getElementById('dialog-share');
  const enabled = !!sharing?.enabled;
  document.getElementById('share-enabled-toggle').checked = enabled;
  document.getElementById('share-status-label').textContent = enabled ? 'Lien de partage activé' : 'Lien de partage désactivé';
  dialog.querySelectorAll('input[name="share-section"]').forEach(input => {
    input.checked = !!sharing?.sections?.[input.value];
  });
  document.getElementById('share-link-input').value = enabled ? getShareUrl(sharing.token) : '';
  document.getElementById('share-link-group').hidden = !enabled;
  document.getElementById('btn-regenerate-share-link').hidden = !enabled;
}

async function updateSharing(changes) {
  const res = await fetch('/api/trip/sharing', {
    method: 'PUT',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ tripId: state.trip.id, ...changes })
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    handleSessionExpired();
    throw new Error('Session expirée');
  }
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  state.trip.sharing = data.sharing;
  state.writes++;
  stores.account.put(state.trip);
  renderShareDialog(data.sharing);
  return data.sharing;
}

function openShareDialog() {
  if (!isAuthenticated()) {
    showToast('Crée ton compte (gratuit, sans mot de passe) pour partager ton propre voyage.', { type: 'info', duration: 6000 });
    return;
  }
  if (!navigator.onLine) {
    showToast('Le partage se configure en ligne. Réessaie une fois connecté.', { type: 'warning' });
    return;
  }
  renderShareDialog(state.trip.sharing);
  openDialog(document.getElementById('dialog-share'));
}

function setupShareDialog() {
  const dialog = document.getElementById('dialog-share');
  const withErrorToast = (fn) => async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      showToast(`Partage : ${err.message}`, { type: 'danger' });
      renderShareDialog(state.trip?.sharing);
    }
  };

  document.getElementById('share-enabled-toggle').addEventListener('change', withErrorToast(async (e) => {
    const sharing = await updateSharing({ enabled: e.target.checked });
    showToast(sharing.enabled ? 'Lien de partage activé' : 'Lien de partage désactivé : il ne donne plus accès à rien', { type: 'success' });
  }));

  dialog.querySelectorAll('input[name="share-section"]').forEach(input => {
    input.addEventListener('change', withErrorToast(async () => {
      await updateSharing({ sections: { [input.value]: input.checked } });
    }));
  });

  document.getElementById('btn-copy-share-link').addEventListener('click', async () => {
    const url = document.getElementById('share-link-input').value;
    try {
      await navigator.clipboard.writeText(url);
      showToast('Lien copié dans le presse-papier !', { type: 'success' });
    } catch (e) {
      document.getElementById('share-link-input').select();
      showToast('Copie le lien sélectionné (Ctrl+C ou appui long).', { type: 'info' });
    }
  });

  document.getElementById('btn-regenerate-share-link').addEventListener('click', withErrorToast(async () => {
    if (!window.confirm("Régénérer le lien ? L'ancien lien cessera immédiatement de fonctionner.")) return;
    await updateSharing({ regenerate: true });
    showToast('Nouveau lien généré : l\'ancien ne fonctionne plus.', { type: 'success' });
  }));
}

// Consultation partagée : masquer les onglets non partagés et bloquer toute saisie
function applySharedSectionsVisibility() {
  const shared = (state.sharedSections || []).map(s => SHARE_SECTION_TABS[s]);
  elements.tabButtons.forEach(btn => { btn.hidden = !shared.includes(btn.dataset.tab); });
  document.getElementById('btn-shared-people').hidden = !screens.trip.showsSharedPeople();
  switchTab([...elements.tabButtons].find(btn => !btn.hidden)?.dataset.tab);
}

// Lien inactif : retour à l'accueil normal (hors lecture seule), message affiché après redirection
function showShareUnavailable(message) {
  try {
    sessionStorage.setItem('capvoyage_share_notice', message);
  } catch (e) { /* stockage indisponible : simple redirection */ }
  window.location.replace(window.location.pathname);
}

function switchTab(targetTabId) {
  elements.tabButtons.forEach(btn => btn.setAttribute('aria-selected', String(btn.dataset.tab === targetTabId)));
  elements.tabPanes.forEach(pane => pane.classList.toggle('active', pane.id === targetTabId));
  if (state.activeTab !== targetTabId) {
    window.scrollTo(0, 0);
    const pane = document.getElementById(targetTabId);
    if (pane) enterAnimation(pane, 'is-entering');
  }
  state.activeTab = targetTabId;
  // Le jour a pu changer depuis le dernier affichage, et un montant ne s'ajuste qu'une fois visible
  if (state.view === 'app' && state.trip) {
    if (targetTabId === 'tab-budget') screens.budget.render();
    if (targetTabId === 'tab-planning') screens.plan.render();
  }
}

// --------------------------------------------------------------------------
// Utilitaires de Formatage
// --------------------------------------------------------------------------
function formatDateFr(isoDate) {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

// --------------------------------------------------------------------------
// Compte, suppression, récupération
// --------------------------------------------------------------------------
function openAccount() {
  document.getElementById('profile-email-display').textContent = isAuthenticated() ? state.session.email : 'Sans compte, sur cet appareil';
  document.getElementById('btn-profile-logout').hidden = !isAuthenticated();
  renderPassports();
  openDialog(elements.dialogUserProfile);
}

/** Bouton retour d'un voyage. Un visiteur invité par un lien quitte le voyage partagé pour CapVoyage. */
function leaveByButton() {
  if (state.isReadOnly) window.location.assign(window.location.pathname);
  else popPage();
}

/** Un voyage partagé disparaît aussi pour les autres : on le dit avant. */
function askDeleteTrip() {
  const { trip } = state;
  const company = Split.together(trip);
  if (!company) { deleteCurrentTrip(); return; }
  askChoice({
    title: `Supprimer ${TripDates.nameOf(trip)} ?`, text: `Tu tiens ce voyage ${company} : il disparaît pour tout le monde. Tu peux le récupérer pendant 30 jours.`,
    choices: [{ label: 'Supprimer pour tous', danger: true, run: deleteCurrentTrip }]
  });
}

async function deleteCurrentTrip() {
  const { trip } = state;
  const { id } = trip;
  const name = TripDates.nameOf(trip);
  if (isAuthenticated()) {
    try {
      await flushSync(); // les dernières modifications partent avec lui
      await callApi('DELETE', '/api/trip', { tripId: id });
    } catch (err) {
      say(err.message, { type: 'warning' });
      return;
    }
    state.syncQueue.forget(id);
  }
  state.writes++;
  store().remove(id);
  leaveTrip();
  refreshTrips();
  const undo = isAuthenticated() ? () => undeleteTrip(id) : () => { stores.demo.put(trip); openTrip(id); };
  say(`${name} est supprimé`, { duration: UNDO_MS, actions: [{ label: 'Annuler', run: undo }] });
}

async function undeleteTrip(tripId) {
  try {
    await flushSync();
    const { trip } = await callApi('POST', '/api/trip/undelete', { tripId });
    state.writes++;
    stores.account.put(trip);
    state.deleted = state.deleted.filter(t => t.id !== tripId);
    openTrip(tripId);
    say(`${TripDates.nameOf(trip)} est de retour`);
  } catch (err) {
    say(err.message, { type: 'warning' });
  }
}

function logoutUser() {
  if (state.syncQueue && isAuthenticated() && state.syncQueue.getStatus() !== SyncStatus.SAVED) {
    const confirmed = window.confirm('Des modifications ne sont pas encore synchronisées avec le serveur et seront perdues. Se déconnecter quand même ?');
    if (!confirmed) return false;
  }
  state.syncQueue.clear();
  stores.account.clear();
  state.deleted = [];
  if (isAuthenticated()) {
    fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${state.session.token}` }
    }).catch(() => {});
  }
  state.session = null;
  localStorage.removeItem(SESSION_KEY);
  localStorage.removeItem(PASSPORTS_KEY);
  leaveTrip();
  return true;
}

// Lancement au chargement du DOM
document.addEventListener('DOMContentLoaded', initApp);
