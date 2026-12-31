// ==========================================================================
// CAPVOYAGE - APPLICATION CLIENT-SIDE (app.js) V3
// Planification Jour par Jour & Préparation Sereine de Séjours à l'Étranger
// Spec-Driven Development • 100% Hors-Ligne • Passwordless & Démo
// ==========================================================================

import { BudgetEngine } from '../domain/BudgetEngine.js';
import { TodoService } from '../domain/TodoService.js';
import { TripDates } from '../domain/TripDates.js';
import { TripService } from '../domain/TripService.js';
import { AuthService } from '../domain/AuthService.js';
import { PrepareView } from '../domain/PrepareView.js';
import { DestinationRules } from '../domain/DestinationRules.js';
import { COUNTRIES_CATALOG, GeographyData } from '../domain/GeographyData.js';
import { SyncQueue, SyncStatus } from '../domain/SyncQueue.js';
import { NowService, getLocalDateTime } from '../domain/NowService.js';
import { summarizeVersion } from '../domain/VersionSummary.js';
import { icon } from './icons.js';
import { createBudgetScreen } from './budget.js';
import { createPlanScreen } from './plan.js';
import { createPrepareScreen } from './prepare.js';
import { bringToFront, historySettled, openDialog, startHistory } from './sheet.js';
import { createTripScreen } from './trip.js';

const DEMO_TRIP_KEY = 'capvoyage_demo_trip';
const PASSPORTS_KEY = 'capvoyage_passports';
const APP_VERSION = '2.5';
const UPDATE_CHECK_MS = 30 * 60 * 1000;
const SYNC_RETRY_MS = 30000;
const UNDO_MS = 6000;

// État global réactif de l'application
const state = {
  session: null,         // { token, email, isDemo }
  trip: null,            // Données complètes du voyage actif
  activeTab: 'tab-todos',
  isReadOnly: false,     // Mode consultation partagée (Lien magique)
  sharedSections: null,  // Sections visibles en consultation partagée (ADR-006)
  syncQueue: null,       // File de synchronisation hors-ligne (ADR-003)
  wizardContactsList: [], // Liste locale des contacts ajoutés pas-à-pas à l'étape 2
  swRegistration: null,  // Enregistrement du Service Worker (mises à jour, ADR-009)
  build: null,           // Identifiant de build du front chargé
  updateAvailable: false, // Une version plus récente est disponible
  wizardData: {
    country: 'Cameroun',
    mainCity: 'Douala',
    startDate: '',
    endDate: '',
    totalBudget: 2500,
    baseCurrency: 'EUR'
  }
};

// Sélecteurs d'éléments DOM
const elements = {
  // 1. Vues Principales
  viewLanding: document.getElementById('view-landing'),
  viewWizard: document.getElementById('view-wizard'),
  viewApp: document.getElementById('view-app'),

  // 2. Landing Page & Navigation Accès
  btnLandingOpenLogin: document.getElementById('btn-landing-open-login'),
  btnLandingDemo: document.getElementById('btn-landing-demo'),
  btnHeroStart: document.getElementById('btn-hero-start'),
  btnHeroDemo: document.getElementById('btn-hero-demo'),

  // 3. Modale Connexion Passwordless Email
  dialogLogin: document.getElementById('dialog-login'),
  loginStepEmail: document.getElementById('login-step-email'),
  formRequestCode: document.getElementById('form-request-code'),
  loginEmailInput: document.getElementById('login-email-input'),
  btnCancelLogin: document.getElementById('btn-cancel-login'),
  btnCloseLoginDialog: document.getElementById('btn-close-login-dialog'),
  loginStepCode: document.getElementById('login-step-code'),
  sentCodeTargetEmail: document.getElementById('sent-code-target-email'),
  devCodeBanner: document.getElementById('dev-code-banner'),
  formVerifyCode: document.getElementById('form-verify-code'),
  loginCodeInput: document.getElementById('login-code-input'),
  btnBackToEmail: document.getElementById('btn-back-to-email'),

  // 4. Onboarding Express (Wizard V3)
  btnWizardCancel: document.getElementById('btn-wizard-cancel'),
  dotStep1: document.getElementById('dot-step-1'),
  dotStep2: document.getElementById('dot-step-2'),
  wizardStep1: document.getElementById('wizard-step-1'),
  tabBtnPopular: document.getElementById('tab-btn-popular'),
  tabBtnCustom: document.getElementById('tab-btn-custom'),
  destPopularPane: document.getElementById('dest-popular-pane'),
  destCustomPane: document.getElementById('dest-custom-pane'),
  destPopularCards: document.getElementById('dest-popular-cards'),
  wizCascadingCitiesWrapper: document.getElementById('wiz-cascading-cities-wrapper'),
  wizCascadingCities: document.getElementById('wiz-cascading-cities'),
  wizCountryInput: document.getElementById('wiz-country-input'),
  wizCityInput: document.getElementById('wiz-city-input'),
  formWizardStep1: document.getElementById('form-wizard-step-1'),
  wizCountry: document.getElementById('wiz-country'),
  wizCity: document.getElementById('wiz-city'),
  wizStartDate: document.getElementById('wiz-start-date'),
  wizEndDate: document.getElementById('wiz-end-date'),
  wizBudget: document.getElementById('wiz-budget'),
  wizCurrency: document.getElementById('wiz-currency'),
  wizardStep2: document.getElementById('wizard-step-2'),
  btnWizBack1: document.getElementById('btn-wiz-back-1'),
  wizContactName: document.getElementById('wiz-contact-name'),
  wizContactRel: document.getElementById('wiz-contact-rel'),
  wizContactCity: document.getElementById('wiz-contact-city'),
  btnWizAddContact: document.getElementById('btn-wiz-add-contact'),
  wizAddedContactsList: document.getElementById('wiz-added-contacts-list'),
  wizNoContactsHint: document.getElementById('wiz-no-contacts-hint'),
  btnWizFinish: document.getElementById('btn-wiz-finish'),

  btnWizardDeleted: document.getElementById('btn-wizard-deleted'),

  // 5. Voyage
  tabButtons: document.querySelectorAll('.c-tab[data-tab]'),
  tabPanes: document.querySelectorAll('.tab-pane'),
  readonlyBanner: document.getElementById('readonly-banner'),

  // 13. Modale Profil & Multi-Voyages V3
  dialogUserProfile: document.getElementById('dialog-user-profile'),
  profileEmailDisplay: document.getElementById('profile-email-display'),
  userTripsList: document.getElementById('user-trips-list'),
  btnProfileNewTrip: document.getElementById('btn-profile-new-trip'),
  btnProfileLogout: document.getElementById('btn-profile-logout'),
  btnCloseProfile: document.getElementById('btn-close-profile'),
  btnCloseProfileDialog: document.getElementById('btn-close-profile-dialog'),

  // 14 ter. Mises à jour (ADR-009)
  updateBanner: document.getElementById('update-banner'),
  btnUpdateNow: document.getElementById('btn-update-now'),
  profileVersionLabel: document.getElementById('profile-version-label'),
  btnProfileRefresh: document.getElementById('btn-profile-refresh'),

};

// ==========================================================================
// SYSTÈME DE TOASTS & ACCESSIBILITÉ DES DIALOGUES (WCAG CONFORME)
// ==========================================================================
const screens = {};           // { budget, prepare, plan, trip }
let lastFocusedElement = null;

export function showToast(message, options = {}) {
  const opts = typeof options === 'string' ? { type: options } : (options || {});
  const { type = 'info', undoCallback = null, actionLabel = 'Annuler', duration = 5000 } = opts;
  const actions = opts.actions || (undoCallback ? [{ label: actionLabel, run: undoCallback }] : []);
  const container = document.getElementById('toast-container');
  if (!container) return;

  bringToFront(container);

  const item = document.createElement('div');
  item.className = `toast-item toast-${type}`;

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  item.appendChild(textSpan);

  let timerId = null;

  actions.forEach(({ label, run }) => {
    const button = document.createElement('button');
    button.className = 'toast-undo-btn';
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

export function openAccessibleDialog(dialogElement) {
  if (!dialogElement) return;
  lastFocusedElement = document.activeElement;
  openDialog(dialogElement);
}

export function closeAccessibleDialog(dialogElement) {
  if (!dialogElement) return;
  dialogElement.close();
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
}

// ==========================================================================
// CYCLE DE VIE & NAVIGATION DES ÉCRANS (Landing / Wizard / App)
// ==========================================================================

/** Remplace chaque <span data-icon="nom"> du HTML statique par l'icône SVG correspondante. */
function hydrateIcons(root = document) {
  root.querySelectorAll('[data-icon]').forEach((el) => {
    el.innerHTML = icon(el.dataset.icon, Number(el.dataset.iconSize) || 20);
  });
}

async function initApp() {
  hydrateIcons();
  setupEventListeners();
  initSyncQueue();
  createScreens();
  startHistory();
  setInterval(renderClock, 60000);

  // 1. Vérification de la session en cache local (Device-first)
  const cachedSession = localStorage.getItem('capvoyage_session');
  if (cachedSession) {
    try {
      const parsed = JSON.parse(cachedSession);
      if (parsed && (parsed.isDemo || parsed.token || parsed.email)) {
        state.session = parsed;
      }
    } catch (e) {
      console.warn('Session locale non valide');
    }
  }

  // 2. Détection du mode Partage en Lecture Seule (?share=token)
  const urlParams = new URLSearchParams(window.location.search);
  const shareToken = urlParams.get('share');
  if (shareToken) {
    state.isReadOnly = true;
    document.body.classList.add('mode-readonly');
    if (elements.readonlyBanner) {
      elements.readonlyBanner.hidden = false;
    }
    await enterAppView();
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

  // 3. Si aucune session, afficher la Landing Page
  if (!state.session) {
    showLandingView();
  } else {
    await enterAppView();
  }

  // 4. Enregistrement PWA (Service Worker)
  registerServiceWorker();
}

// --------------------------------------------------------------------------
// Mises à jour de l'application (ADR-009)
// --------------------------------------------------------------------------
function registerServiceWorker() {
  renderVersionLabels();
  if (!('serviceWorker' in navigator) || !window.location.protocol.startsWith('http')) return;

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

  // Revérification : retour au premier plan (PWA reprise sans navigation), retour du réseau, toutes les 30 min
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    if (!state.updateAvailable) await checkForUpdate();
    // Retour sur l'appli sans rien d'ouvert ni de saisi : on recharge discrètement, sinon la barre reste affichée
    if (state.updateAvailable && isIdleForReload()) applyUpdate();
  });
  window.addEventListener('online', () => checkForUpdate());
  setInterval(() => checkForUpdate(), UPDATE_CHECK_MS);
  checkForUpdate();

  if (elements.btnUpdateNow) elements.btnUpdateNow.addEventListener('click', () => applyUpdate());
  if (elements.btnProfileRefresh) elements.btnProfileRefresh.addEventListener('click', () => hardRefresh());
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
  return !document.querySelector('dialog[open]') && !typing && !pending;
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
    showToast("Connectez-vous à Internet pour actualiser l'application.", { type: 'warning' });
    return;
  }
  await flushBeforeReload();
  window.location.assign('/reset');
}

function showLandingView() {
  elements.viewLanding.classList.add('active');
  elements.viewWizard.classList.remove('active');
  elements.viewApp.classList.remove('active');

  // Ajustement dynamique des boutons d'appel à l'action si déjà connecté
  if (state.session) {
    elements.btnLandingOpenLogin.textContent = 'Mon voyage';
    elements.btnLandingOpenLogin.onclick = () => enterAppView();
    elements.btnHeroStart.textContent = 'Reprendre mon voyage';
    elements.btnHeroStart.onclick = () => enterAppView();
  } else {
    elements.btnLandingOpenLogin.textContent = 'Se Connecter';
    elements.btnLandingOpenLogin.onclick = () => openLoginModal();
    elements.btnHeroStart.textContent = 'Commencer mon voyage';
    elements.btnHeroStart.onclick = () => openLoginModal();
  }
}

function showWizardView() {
  elements.viewLanding.classList.remove('active');
  elements.viewApp.classList.remove('active');
  elements.viewWizard.classList.add('active');

  // Réinitialisation du Wizard à l'Étape 1
  setWizardStep(1);

  // Initialisation de la sélection visuelle de destination
  initDestinationSelector();

  // Réinitialisation de la liste des contacts unitaires (Étape 2)
  state.wizardContactsList = [];
  renderWizardContactsList();

  // Valeurs par défaut pratiques : jamais de dates déjà passées (départ dans 30 jours, 3 semaines)
  const today = getLocalDateTime().date;
  if (!state.wizardData.startDate || state.wizardData.startDate < today) {
    state.wizardData.startDate = addDays(today, 30);
    state.wizardData.endDate = addDays(today, 50);
  }
  elements.wizStartDate.value = state.wizardData.startDate;
  elements.wizEndDate.value = state.wizardData.endDate;
  elements.wizBudget.value = state.wizardData.totalBudget || 2500;
  updateWizardCurrencies(state.wizardData.baseCurrency);

  // Plus aucun voyage : le seul chemin vers ceux qu'on a supprimés passe par ici
  elements.btnWizardDeleted.hidden = true;
  if (isAuthenticated() && !state.trip) {
    callApi('GET', '/api/user/trips').then(({ deleted }) => { elements.btnWizardDeleted.hidden = !deleted.length; }).catch(() => {});
  }
}

// Remplit un choix de devise ; le champ disparaît quand il n'y a rien à choisir (REQ-5.6)
function fillCurrencySelect(select, currencies, selectedCode) {
  select.innerHTML = currencies
    .map(c => `<option value="${c.code}">${escapeHtml(c.name)} (${escapeHtml(c.symbol)})</option>`).join('');
  select.value = currencies.some(c => c.code === selectedCode) ? selectedCode : 'EUR';
  select.closest('.form-group').style.display = currencies.length > 1 ? '' : 'none';
}

// Assistant : l'euro et la devise du pays choisi
function updateWizardCurrencies(selectedCode = elements.wizCurrency.value) {
  const destination = { country: elements.wizCountry.value, baseCurrency: 'EUR' };
  fillCurrencySelect(elements.wizCurrency, BudgetEngine.getSelectableCurrencies(destination), selectedCode);
  updateWizardBudgetLabel();
}

// Le libellé du budget suit la devise choisie (le budget n'est plus implicitement en euros)
function updateWizardBudgetLabel() {
  const code = elements.wizCurrency.value || 'EUR';
  const sym = BudgetEngine.findCurrency(code)?.symbol || code;
  document.getElementById('wiz-budget-label').textContent = `Budget prévisionnel global (${sym}) *`;
}

// --------------------------------------------------------------------------
// Destinations Populaires & Cascade Dynamique Pays -> Villes (V3)
// --------------------------------------------------------------------------
function initDestinationSelector() {
  if (!elements.destPopularCards) return;
  elements.destPopularCards.innerHTML = '';

  COUNTRIES_CATALOG.forEach(country => {
    const card = document.createElement('div');
    card.className = 'dest-card';
    card.dataset.country = country.name;
    card.innerHTML = `
      <span class="dest-card-flag">${country.code || country.name.slice(0, 2).toUpperCase()}</span>
      <span class="dest-card-name">${country.name}</span>
    `;

    card.addEventListener('click', () => {
      selectDestinationCountry(country);
    });

    elements.destPopularCards.appendChild(card);
  });

  // Sélection initiale par défaut (Cameroun ou existant)
  const defaultCountry = COUNTRIES_CATALOG.find(c => c.name === (state.wizardData.country || 'Cameroun')) || COUNTRIES_CATALOG[0];
  if (defaultCountry) {
    selectDestinationCountry(defaultCountry);
  }
}

function selectDestinationCountry(country) {
  if (elements.destPopularCards) {
    elements.destPopularCards.querySelectorAll('.dest-card').forEach(c => {
      c.classList.toggle('selected', c.dataset.country === country.name);
    });
  }

  // Synchronisation des champs
  elements.wizCountry.value = country.name;
  if (elements.wizCountryInput) elements.wizCountryInput.value = country.name;
  updateWizardCurrencies();

  // Cascade animée des villes
  renderCascadingCities(country);
}

function renderCascadingCities(country) {
  if (!elements.wizCascadingCitiesWrapper || !elements.wizCascadingCities) return;
  elements.wizCascadingCities.innerHTML = '';
  elements.wizCascadingCitiesWrapper.style.display = 'block';

  const cities = country.cities || [];
  cities.forEach((city, idx) => {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'cascading-city-chip';
    chip.style.animationDelay = `${idx * 30}ms`;
    chip.textContent = city;
    chip.dataset.city = city;

    chip.addEventListener('click', () => {
      selectCity(city);
    });

    elements.wizCascadingCities.appendChild(chip);
  });

  // Sélection par défaut de la première ville
  const targetCity = (state.wizardData.mainCity && cities.includes(state.wizardData.mainCity)) ? state.wizardData.mainCity : cities[0];
  if (targetCity) {
    selectCity(targetCity);
  }
}

function selectCity(cityName) {
  if (elements.wizCascadingCities) {
    elements.wizCascadingCities.querySelectorAll('.cascading-city-chip').forEach(c => {
      c.classList.toggle('selected', c.dataset.city === cityName);
    });
  }
  elements.wizCity.value = cityName;
  if (elements.wizCityInput) elements.wizCityInput.value = cityName;
  if (elements.wizContactCity) elements.wizContactCity.value = cityName;
}

// --------------------------------------------------------------------------
// Contacts Multiples avec Validation Unitaire (Étape 2)
// --------------------------------------------------------------------------
function renderWizardContactsList() {
  if (!elements.wizAddedContactsList) return;
  elements.wizAddedContactsList.innerHTML = '';

  const contacts = state.wizardContactsList || [];

  if (contacts.length === 0) {
    if (elements.wizNoContactsHint) elements.wizAddedContactsList.appendChild(elements.wizNoContactsHint);
    return;
  }

  contacts.forEach((c, index) => {
    const chip = document.createElement('div');
    chip.className = 'wiz-contact-chip';
    chip.innerHTML = `
      <span>${escapeHtml(c.name)}</span>
      <span class="chip-rel">${escapeHtml(c.relationship || 'Proche')}</span>
      ${c.city ? `<span class="chip-rel">${escapeHtml(c.city)}</span>` : ''}
      <button type="button" class="chip-del" title="Retirer ce contact">&times;</button>
    `;

    chip.querySelector('.chip-del').addEventListener('click', () => {
      state.wizardContactsList.splice(index, 1);
      renderWizardContactsList();
    });

    elements.wizAddedContactsList.appendChild(chip);
  });
}

function setWizardStep(stepNumber) {
  // Panes
  elements.wizardStep1.classList.toggle('active', stepNumber === 1);
  elements.wizardStep2.classList.toggle('active', stepNumber === 2);

  // Indicateurs de progression
  elements.dotStep1.classList.toggle('active', stepNumber >= 1);
  elements.dotStep2.classList.toggle('active', stepNumber >= 2);
}

async function enterAppView() {
  elements.viewLanding.classList.remove('active');
  elements.viewWizard.classList.remove('active');
  elements.viewApp.classList.add('active');

  const demoBanner = document.getElementById('demo-exit-banner');
  if (demoBanner) demoBanner.hidden = isAuthenticated() || state.isReadOnly;

  await loadTripData();
  if (state.trip && !state.isReadOnly) switchTab(homeTab());
  renderAll();
  // Lien qui ne partage que « Avec qui » : rien d'autre à montrer
  if (state.trip && screens.trip.showsSharedPeople() && state.sharedSections.length === 1) screens.trip.openPeople();
  syncPassports();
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
    .catch(() => { throw new Error('Pas de réseau : réessaie une fois en ligne.'); });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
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
    input.closest('.purpose-card').classList.toggle('checked', input.checked);
  });
}

// --------------------------------------------------------------------------
// Synchronisation hors-ligne versionnée (ADR-003)
// --------------------------------------------------------------------------
class SessionExpiredError extends Error {}

function initSyncQueue() {
  state.syncQueue = new SyncQueue({
    storage: localStorage,
    transport: async (trip, baseVersion) => {
      if (!isAuthenticated()) throw new Error('Session absente');
      const res = await fetch('/api/trip', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify({ trip, baseVersion })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 409) return { status: 'conflict', trip: data.trip };
      if (res.status === 401) throw new SessionExpiredError(data.error);
      if (res.status === 410) return { status: 'gone' };
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return { status: 'ok', trip: data.trip };
    },
    onStatus: renderSyncIndicator,
    onError: (err) => {
      if (err instanceof SessionExpiredError) handleSessionExpired();
    },
    onSaved: (serverTrip) => {
      if (state.trip && state.trip.id === serverTrip.id) {
        state.trip.version = serverTrip.version;
        state.trip.sharing = serverTrip.sharing;
        localStorage.setItem('capvoyage_trip_cache', JSON.stringify(state.trip));
      }
    },
    onGone: (tripId) => {
      say('Ce voyage a été supprimé sur un autre appareil. Tu le retrouves dans « Mes voyages ».', { duration: 10000 });
      if (state.trip?.id !== tripId) return;
      forgetTrip();
      enterAppView();
    },
    onConflict: (serverTrip) => {
      if (state.trip && state.trip.id === serverTrip.id) {
        state.trip = serverTrip;
        localStorage.setItem('capvoyage_trip_cache', JSON.stringify(serverTrip));
        renderAll();
      }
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
  return `Modifiée le ${when} · ${summary.expenses} dépense(s)${last} · ${summary.activities} activité(s) · ${summary.todos} tâche(s)`;
}

function openConflictDialog() {
  const local = state.trip && state.syncQueue.getConflict(state.trip.id);
  const dialog = document.getElementById('dialog-sync-conflict');
  if (!local || dialog.open) return;
  const server = summarizeVersion(state.trip);
  const mine = summarizeVersion(local);
  document.getElementById('conflict-server-summary').textContent = describeVersion(server);
  document.getElementById('conflict-local-summary').textContent = describeVersion(mine);
  const localIsNewer = (mine.updatedAt || '') > (server.updatedAt || '');
  document.getElementById('conflict-local-tag').hidden = !localIsNewer;
  document.getElementById('conflict-server-tag').hidden = localIsNewer;
  openAccessibleDialog(dialog);
}

function keepLocalVersion() {
  const { id, version } = state.trip;
  const local = state.syncQueue.restoreConflict(id, version);
  if (!local) return;
  state.trip = { ...local, version };
  localStorage.setItem('capvoyage_trip_cache', JSON.stringify(state.trip));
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
    showToast('Historique indisponible : vérifiez votre connexion.', { type: 'warning' });
    return;
  }
  const { versions } = await res.json();
  const list = document.getElementById('history-list');
  list.innerHTML = versions.length ? '' : '<p class="empty-hint">Aucune version précédente pour l\'instant.</p>';
  versions.forEach(v => {
    const card = document.createElement('div');
    card.className = 'version-card';
    card.innerHTML = `
      <h4>${v.kind === 'refusee' ? 'Copie non retenue' : 'Ancienne version'}</h4>
      <p class="subtitle">${escapeHtml(describeVersion(v.summary))}</p>
      <button type="button" class="btn btn-secondary">Restaurer</button>
    `;
    card.querySelector('button').addEventListener('click', () => restoreFromHistory(v.id));
    list.appendChild(card);
  });
  openAccessibleDialog(document.getElementById('dialog-history'));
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
    showToast('La restauration a échoué : vérifiez votre connexion.', { type: 'error' });
    return;
  }
  const { trip } = await res.json();
  state.syncQueue.dismissConflict(trip.id);
  state.trip = trip;
  localStorage.setItem('capvoyage_trip_cache', JSON.stringify(trip));
  closeAccessibleDialog(document.getElementById('dialog-history'));
  renderAll();
  showToast('Version restaurée.', { type: 'success' });
}

function setupVersionDialogs() {
  const conflict = document.getElementById('dialog-sync-conflict');
  document.getElementById('btn-keep-server').addEventListener('click', () => {
    state.syncQueue.dismissConflict(state.trip.id);
    closeAccessibleDialog(conflict);
  });
  document.getElementById('btn-keep-local').addEventListener('click', () => {
    closeAccessibleDialog(conflict);
    keepLocalVersion();
  });
  document.getElementById('btn-conflict-later').addEventListener('click', () => closeAccessibleDialog(conflict));
  document.getElementById('btn-profile-history').addEventListener('click', openHistoryDialog);
  document.getElementById('btn-close-history').addEventListener('click', () => closeAccessibleDialog(document.getElementById('dialog-history')));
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
  showToast('Votre session a expiré : reconnectez-vous pour synchroniser vos modifications.', { type: 'warning', duration: 8000 });
  state.session = null;
  localStorage.removeItem('capvoyage_session');
  showLandingView();
}

async function loadTripData() {
  const urlParams = new URLSearchParams(window.location.search);
  const shareParam = urlParams.get('share');

  // 1. Consultation partagée : vue filtrée par le serveur, en lecture seule
  if (shareParam) {
    const res = await fetch(`/api/trip?share=${encodeURIComponent(shareParam)}`).catch(() => null);
    const data = res ? await res.json().catch(() => ({})) : {};
    if (!res || !res.ok) {
      state.trip = null;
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
    return;
  }

  // 2. Démo : copie locale propre à ce navigateur, jamais envoyée au serveur (REQ-SEC-3)
  if (!isAuthenticated()) {
    const localDemo = readJsonStorage(DEMO_TRIP_KEY);
    if (localDemo) {
      state.trip = localDemo;
      return;
    }
    try {
      const res = await fetch('/api/trip');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      state.trip = await res.json();
    } catch (err) {
      state.trip = TripService.createTrip({ country: 'Cameroun', startDate: '2026-11-01', endDate: '2026-11-21', totalBudget: 2500 });
      state.trip.todos = TodoService.createDefaultTodos('Cameroun');
    }
    localStorage.setItem(DEMO_TRIP_KEY, JSON.stringify(state.trip));
    return;
  }

  // 3. Compte connecté : envoyer d'abord les modifications en attente, puis lire le serveur
  await flushSync();
  if (!isAuthenticated()) return;
  const cached = readJsonStorage('capvoyage_trip_cache');
  if (cached && state.syncQueue.hasPending(cached.id)) {
    // Toujours hors-ligne : la copie locale est la plus récente
    state.trip = cached;
    return;
  }

  try {
    const res = await fetch('/api/trip', { headers: authHeaders() });
    if (res.status === 401) {
      handleSessionExpired();
      return;
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();

    // Si le compte authentifié n'a encore aucun voyage configuré, le guider vers le Wizard
    if (data.hasTrip === false) {
      state.trip = null;
      localStorage.removeItem('capvoyage_trip_cache');
      showWizardView();
      return;
    }

    state.trip = data;
    localStorage.setItem('capvoyage_trip_cache', JSON.stringify(data));
    // Un conflit détecté au démarrage se tranche une fois le voyage chargé
    openConflictDialog();
  } catch (err) {
    console.warn('Serveur distant non joignable, récupération depuis le stockage hors-ligne...', err);
    if (cached) {
      state.trip = cached;
    } else {
      // Utilisateur connecté sans aucun cache : ouvrir l'assistant
      showWizardView();
    }
  }
}

async function saveTripData() {
  if (!state.trip || state.isReadOnly) return;

  // Démo : uniquement sur cet appareil
  if (!isAuthenticated()) {
    localStorage.setItem(DEMO_TRIP_KEY, JSON.stringify(state.trip));
    return;
  }

  // 1. Sauvegarde instantanée dans le cache local (Offline-first)
  localStorage.setItem('capvoyage_trip_cache', JSON.stringify(state.trip));

  // 2. Mise en file puis synchronisation (rejouée automatiquement si hors-ligne)
  state.syncQueue.enqueue(state.trip, state.trip.version || 1);
  await flushSync();
}

// ==========================================================================
// RENDU COMPLET DES COMPOSANTS DE L'APPLICATION
// ==========================================================================

function createScreens() {
  const common = { getTrip: () => state.trip, isReadOnly: () => state.isReadOnly, change, undoable };
  screens.budget = createBudgetScreen({ ...common, save: saveTripData, showBudgetTab: () => switchTab('tab-budget'), toast: say });
  screens.trip = createTripScreen({
    ...common,
    isAuthenticated,
    sharedSections: () => state.sharedSections,
    go: { openTrips, openBudget: () => screens.budget.openBudget(), openShare: openShareDialog, deleteTrip: deleteCurrentTrip }
  });
  screens.prepare = createPrepareScreen({ ...common, getPassports, notePrice: named => screens.budget.openEntry(named) });
  screens.plan = createPlanScreen({ ...common, openContact: screens.trip.openContact });
}

function renderAll() {
  if (!state.trip) return;
  renderClock();
  screens.budget.render();
  if (state.syncQueue) renderSyncIndicator(state.syncQueue.getStatus());
}

/** Ce qui dépend de l'heure : relu chaque minute, redessiné seulement si le texte a changé. */
function renderClock() {
  if (!state.trip) return;
  screens.trip.render();
  screens.prepare.render();
  screens.plan.render();
}

/** Toute modification du voyage passe par ici : modifier, enregistrer, redessiner. */
function change(fn) {
  if (!state.trip || state.isReadOnly) return;
  fn(state.trip);
  saveTripData();
  renderAll();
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
    showToast('Mode hors ligne activé : vos modifications sont sauvegardées sur votre appareil', 'warning');
  });
  window.addEventListener('online', async () => {
    await flushSync();
    if (isAuthenticated() && state.syncQueue.getStatus() === SyncStatus.SAVED) {
      showToast('Connexion rétablie : modifications synchronisées', 'success');
    }
  });

  // Fermeture automatique au clic sur le backdrop (les feuilles du budget se gèrent elles-mêmes) et restauration focus
  document.querySelectorAll('.app-dialog').forEach(dialog => {
    dialog.addEventListener('click', (e) => {
      // Le fond est le <dialog> lui-même. Une case activée au clavier émet un clic en (0, 0) :
      // sans ce test, elle fermait la fenêtre.
      if (e.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isInDialog = (
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom
      );
      if (!isInDialog) {
        dialog.close();
      }
    });

    dialog.addEventListener('close', () => {
      if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
        lastFocusedElement.focus();
      }
    });
  });

  // 1. Navigation Landing & Authentification Passwordless
  elements.btnLandingDemo.addEventListener('click', () => enterDemoMode());
  elements.btnHeroDemo.addEventListener('click', () => enterDemoMode());

  elements.btnCloseLoginDialog.addEventListener('click', () => elements.dialogLogin.close());
  elements.btnCancelLogin.addEventListener('click', () => elements.dialogLogin.close());

  // Demande de Code par Email
  elements.formRequestCode.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = elements.loginEmailInput.value.trim();
    if (!email) return;

    try {
      const res = await fetch('/api/auth/request-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erreur lors de la demande de code');

      // Affichage de l'étape de validation du code
      elements.loginStepEmail.style.display = 'none';
      elements.loginStepCode.style.display = 'block';
      elements.sentCodeTargetEmail.textContent = email;

      if (data.devCode) {
        elements.devCodeBanner.style.display = 'block';
        elements.devCodeBanner.innerHTML = `<strong>Code de test : ${data.devCode}</strong> (pré-rempli automatiquement)`;
        elements.loginCodeInput.value = data.devCode;
      } else {
        elements.devCodeBanner.style.display = 'none';
        elements.loginCodeInput.value = '';
      }
    } catch (err) {
      showToast(`Erreur : ${err.message}`, { type: 'danger' });
    }
  });

  elements.btnBackToEmail.addEventListener('click', () => {
    elements.loginStepCode.style.display = 'none';
    elements.loginStepEmail.style.display = 'block';
  });

  // Validation du Code & Connexion
  elements.formVerifyCode.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = elements.sentCodeTargetEmail.textContent.trim();
    const code = elements.loginCodeInput.value.trim();

    try {
      const res = await fetch('/api/auth/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, code })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Code incorrect');

      state.session = {
        token: data.token,
        email: data.email || data.user?.email || email,
        isDemo: false
      };
      localStorage.setItem('capvoyage_session', JSON.stringify(state.session));
      // Nettoyer l'ancien cache local pour charger le vrai voyage de ce compte
      localStorage.removeItem('capvoyage_trip_cache');
      closeAccessibleDialog(elements.dialogLogin);

      // Si nouvel utilisateur ou aucun voyage configuré pour ce compte : aller à la config (Wizard)
      if (data.isNewUser || !data.hasTrip) {
        showWizardView();
      } else {
        await enterAppView();
      }
    } catch (err) {
      showToast(`Erreur : ${err.message}`, { type: 'danger' });
    }
  });

  // 3. Parcours Onboarding Wizard (< 3 minutes)
  elements.btnWizardCancel.addEventListener('click', () => {
    if (state.trip) enterAppView();
    else showLandingView();
  });

  elements.btnWizardDeleted.addEventListener('click', openTrips);

  // Onglets Destinations Populaires / Saisie Libre
  if (elements.tabBtnPopular && elements.tabBtnCustom) {
    elements.tabBtnPopular.addEventListener('click', () => {
      elements.tabBtnPopular.classList.add('active');
      elements.tabBtnCustom.classList.remove('active');
      elements.destPopularPane.style.display = 'block';
      elements.destCustomPane.style.display = 'none';
    });

    elements.tabBtnCustom.addEventListener('click', () => {
      elements.tabBtnCustom.classList.add('active');
      elements.tabBtnPopular.classList.remove('active');
      elements.destCustomPane.style.display = 'block';
      elements.destPopularPane.style.display = 'none';
      if (elements.wizCountryInput) elements.wizCountryInput.focus();
    });
  }

  // Synchronisation saisie libre vers champs techniques masqués
  if (elements.wizCountryInput) {
    elements.wizCountryInput.addEventListener('input', () => {
      elements.wizCountry.value = elements.wizCountryInput.value.trim();
      updateWizardCurrencies();
    });
  }
  if (elements.wizCityInput) {
    elements.wizCityInput.addEventListener('input', () => {
      elements.wizCity.value = elements.wizCityInput.value.trim();
    });
  }

  elements.wizCurrency.addEventListener('change', updateWizardBudgetLabel);
  elements.formWizardStep1.addEventListener('submit', (e) => {
    e.preventDefault();
    const country = elements.wizCountry.value.trim();
    const city = elements.wizCity.value.trim();

    if (!country) {
      showToast('Veuillez sélectionner un pays de destination.', { type: 'warning' });
      return;
    }
    if (!city) {
      showToast('Veuillez sélectionner ou renseigner une ville principale d\'arrivée.', { type: 'warning' });
      return;
    }

    const startDate = elements.wizStartDate.value;
    const endDate = elements.wizEndDate.value;

    if (new Date(endDate) < new Date(startDate)) {
      showToast('La date de retour doit être postérieure à la date de départ.', { type: 'warning' });
      return;
    }

    state.wizardData = {
      country,
      mainCity: city,
      startDate,
      endDate,
      totalBudget: parseFloat(elements.wizBudget.value),
      baseCurrency: elements.wizCurrency.value
    };

    setWizardStep(2);
  });

  elements.btnWizBack1.addEventListener('click', () => setWizardStep(1));

  // Étape 2 : contacts, facultatifs
  if (elements.btnWizAddContact) {
    if (elements.wizContactName) {
      elements.wizContactName.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          elements.btnWizAddContact.click();
        }
      });
    }

    elements.btnWizAddContact.addEventListener('click', () => {
      const name = elements.wizContactName.value.trim();
      if (!name) {
        showToast('Veuillez saisir le nom de la personne.', { type: 'warning' });
        return;
      }
      const relationship = elements.wizContactRel.value || 'Famille';
      const city = elements.wizContactCity.value.trim();
      state.wizardContactsList.push({ name, relationship, city });
      elements.wizContactName.value = '';
      renderWizardContactsList();
      elements.wizContactName.focus();
    });
  }

  if (elements.btnWizFinish) {
    elements.btnWizFinish.addEventListener('click', () => {
      // Un nom tapé mais pas encore ajouté n'est pas perdu
      if (elements.wizContactName.value.trim()) elements.btnWizAddContact.click();
      finishWizardSubmission(state.wizardContactsList);
    });
  }

  // 4. Onglets
  elements.tabButtons.forEach(btn => btn.addEventListener('click', () => switchTab(btn.dataset.tab)));

  // 5. Mes voyages et compte
  elements.userTripsList.addEventListener('click', (e) => {
    const { openTrip, undelete } = e.target.closest('button')?.dataset || {};
    if (openTrip) switchUserTrip(openTrip);
    if (undelete) undeleteTrip(undelete);
  });

  if (elements.btnProfileNewTrip) {
    elements.btnProfileNewTrip.addEventListener('click', () => {
      elements.dialogUserProfile.close();
      showWizardView();
    });
  }

  if (elements.btnProfileLogout) {
    elements.btnProfileLogout.addEventListener('click', () => {
      elements.dialogUserProfile.close();
      logoutUser();
    });
  }

  if (elements.btnCloseProfile) {
    elements.btnCloseProfile.addEventListener('click', () => elements.dialogUserProfile.close());
  }
  if (elements.btnCloseProfileDialog) {
    elements.btnCloseProfileDialog.addEventListener('click', () => elements.dialogUserProfile.close());
  }

  // Sortie du mode démo vers la création de compte (U6)
  document.getElementById('btn-demo-create-account')?.addEventListener('click', () => {
    state.session = null;
    localStorage.removeItem('capvoyage_session');
    showLandingView();
    openLoginModal();
  });

  setupShareDialog();
  setupPassports();
}

// --------------------------------------------------------------------------
// Fonctions d'Action du Wizard & Mode Démo
// --------------------------------------------------------------------------
async function finishWizardSubmission(initialContacts = []) {
  const payload = {
    ...state.wizardData,
    initialContacts
  };

  try {
    // Démo : le voyage est créé uniquement sur cet appareil (REQ-SEC-3)
    if (!isAuthenticated()) {
      const localTrip = TripService.createTripFromWizard(payload);
      localTrip.todos = PrepareView.withDueDates(TodoService.createDefaultTodos(localTrip.country, { days: localTrip.days.length, passports: getPassports() }), localTrip.startDate);
      localStorage.setItem(DEMO_TRIP_KEY, JSON.stringify(localTrip));
      await enterAppView();
      return;
    }

    await syncPassports(); // les tâches créées par le serveur suivent le passeport du compte
    const res = await fetch('/api/wizard/trip', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erreur lors de la création du voyage');

    state.trip = data.trip;
    localStorage.setItem('capvoyage_trip_cache', JSON.stringify(data.trip));
    await enterAppView();
  } catch (err) {
    showToast(`Erreur : ${err.message}`, { type: 'danger' });
  }
}

function enterDemoMode() {
  state.session = AuthService.createDemoSession();
  localStorage.setItem('capvoyage_session', JSON.stringify(state.session));
  localStorage.removeItem('capvoyage_trip_cache');
  enterAppView();
}

function openLoginModal() {
  elements.loginStepEmail.style.display = 'block';
  elements.loginStepCode.style.display = 'none';
  elements.devCodeBanner.style.display = 'none';
  elements.loginEmailInput.value = '';
  elements.loginCodeInput.value = '';
  openAccessibleDialog(elements.dialogLogin);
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
    input.closest('.purpose-card').classList.toggle('checked', input.checked);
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
  localStorage.setItem('capvoyage_trip_cache', JSON.stringify(state.trip));
  renderShareDialog(data.sharing);
  return data.sharing;
}

function openShareDialog() {
  if (!isAuthenticated()) {
    showToast('Créez votre compte (gratuit, sans mot de passe) pour partager votre propre voyage.', { type: 'info', duration: 6000 });
    return;
  }
  if (!navigator.onLine) {
    showToast('Le partage se configure en ligne. Réessayez une fois connecté.', { type: 'warning' });
    return;
  }
  renderShareDialog(state.trip.sharing);
  openAccessibleDialog(document.getElementById('dialog-share'));
}

function setupShareDialog() {
  const dialog = document.getElementById('dialog-share');
  if (!dialog) return;
  const close = () => closeAccessibleDialog(dialog);
  const withErrorToast = (fn) => async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      showToast(`Partage : ${err.message}`, { type: 'danger' });
      renderShareDialog(state.trip?.sharing);
    }
  };

  document.getElementById('btn-close-share-dialog').addEventListener('click', close);
  document.getElementById('btn-done-share').addEventListener('click', close);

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
      showToast('Copiez le lien sélectionné (Ctrl+C ou appui long).', { type: 'info' });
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
  if (state.activeTab !== targetTabId) window.scrollTo(0, 0);
  state.activeTab = targetTabId;
  // Le jour a pu changer depuis le dernier affichage, et un montant ne s'ajuste qu'une fois visible
  if (targetTabId === 'tab-budget' && state.trip) screens.budget.render();
}

// --------------------------------------------------------------------------
// Utilitaires de Formatage
// --------------------------------------------------------------------------
function addDays(isoDate, count) {
  const d = new Date(`${isoDate}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + count);
  return d.toISOString().slice(0, 10);
}

function formatDateFr(isoDate) {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// --------------------------------------------------------------------------
// Profil Utilisateur & Gestion Multi-Voyages (V3)
// --------------------------------------------------------------------------
async function openTrips() {
  // Lien de partage : le visiteur quitte le voyage partagé pour l'accueil de CapVoyage
  if (state.isReadOnly) {
    window.location.assign(window.location.pathname);
    return;
  }
  const signedIn = isAuthenticated();
  elements.profileEmailDisplay.textContent = signedIn ? state.session.email : 'Démo, sur cet appareil';
  document.getElementById('btn-profile-history').hidden = !signedIn || !state.trip;
  renderPassports();
  openAccessibleDialog(elements.dialogUserProfile);

  if (!signedIn) {
    elements.userTripsList.innerHTML = `${tripItemHtml({ ...state.trip, name: TripDates.nameOf(state.trip), isActive: true })}
      <p class="empty-hint">Avec un compte, tu gardes plusieurs voyages et tu les retrouves sur tous tes appareils.</p>`;
    return;
  }

  elements.userTripsList.innerHTML = '<p class="empty-hint">Chargement…</p>';
  try {
    const { trips, deleted } = await callApi('GET', '/api/user/trips');
    elements.userTripsList.innerHTML = `${trips.map(t => tripItemHtml(t)).join('') || '<p class="empty-hint">Aucun voyage pour le moment.</p>'}
      ${deleted.length ? `<h4 class="trips-deleted">Voyages supprimés</h4>${deleted.map(t => tripItemHtml(t, true)).join('')}` : ''}`;
  } catch (err) {
    elements.userTripsList.innerHTML = `<p class="empty-hint">${escapeHtml(err.message)}</p>`;
  }
}

function tripItemHtml(t, deleted = false) {
  const today = getLocalDateTime().date;
  const button = deleted ? `<button type="button" class="btn btn-secondary btn-sm" data-undelete="${escapeHtml(t.id)}">Récupérer</button>`
    : t.isActive ? '<span class="badge">Affiché</span>' : `<button type="button" class="btn btn-secondary btn-sm" data-open-trip="${escapeHtml(t.id)}">Ouvrir</button>`;
  return `<div class="trip-history-item ${t.isActive && !deleted ? 'active' : ''}">
    <div class="trip-item-info"><h5>${escapeHtml(t.name || t.title)}</h5>
      <p class="trip-item-meta">${TripDates.span(t.startDate, t.endDate, today)}${deleted ? `, encore ${t.daysLeft} jour${t.daysLeft > 1 ? 's' : ''} pour le récupérer` : ''}</p></div>
    <div class="trip-item-action">${button}</div></div>`;
}

/** Le voyage affiché n'est plus là : l'oublier sur cet appareil, sans toucher aux autres. */
function forgetTrip() {
  state.syncQueue.forget(state.trip.id);
  state.trip = null;
  localStorage.removeItem('capvoyage_trip_cache');
}

async function deleteCurrentTrip() {
  const { id } = state.trip;
  const name = TripDates.nameOf(state.trip);
  try {
    await flushSync(); // les dernières modifications partent avec lui
    await callApi('DELETE', '/api/trip', { tripId: id });
  } catch (err) {
    say(err.message, { type: 'warning' });
    return;
  }
  if (state.trip?.id === id) forgetTrip();
  await enterAppView();
  say(`${name} est supprimé`, { duration: UNDO_MS, actions: [{ label: 'Annuler', run: () => undeleteTrip(id) }] });
}

async function undeleteTrip(tripId) {
  try {
    await flushSync();
    const { trip } = await callApi('POST', '/api/trip/undelete', { tripId });
    state.trip = trip;
    localStorage.setItem('capvoyage_trip_cache', JSON.stringify(trip));
    if (elements.dialogUserProfile.open) elements.dialogUserProfile.close();
    await enterAppView();
    say(`${TripDates.nameOf(trip)} est de retour`);
  } catch (err) {
    say(err.message, { type: 'warning' });
  }
}

async function switchUserTrip(tripId) {
  try {
    await flushSync();
    const res = await fetch('/api/user/trips/switch', {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ tripId })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erreur lors du changement de voyage');

    state.trip = data.trip;
    localStorage.setItem('capvoyage_trip_cache', JSON.stringify(data.trip));
    closeAccessibleDialog(elements.dialogUserProfile);
    switchTab(homeTab());
    renderAll();
  } catch (err) {
    showToast(`Erreur : ${err.message}`, { type: 'danger' });
  }
}

function logoutUser() {
  if (state.syncQueue && isAuthenticated() && state.syncQueue.getStatus() !== SyncStatus.SAVED) {
    const confirmed = window.confirm('Des modifications ne sont pas encore synchronisées avec le serveur et seront perdues. Se déconnecter quand même ?');
    if (!confirmed) return false;
  }
  if (state.syncQueue) state.syncQueue.clear();
  if (isAuthenticated()) {
    fetch('/api/auth/logout', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${state.session.token}` }
    }).catch(() => {});
  }
  state.session = null;
  state.trip = null;
  localStorage.removeItem('capvoyage_session');
  localStorage.removeItem('capvoyage_trip_cache');
  localStorage.removeItem(PASSPORTS_KEY);
  showLandingView();
  return true;
}

// Lancement au chargement du DOM
document.addEventListener('DOMContentLoaded', initApp);
