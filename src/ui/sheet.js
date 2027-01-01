// ==========================================================================
// CAPVOYAGE - FEUILLES, CALENDRIER, PAVÉ (design system « Cap »)
// Ce que plusieurs écrans partagent : ouvrir une feuille, demander un texte, une date, une heure.
// L'historique du navigateur suit les feuilles : le geste retour en ferme une seule à la fois.
// ==========================================================================

import { HourInput } from '../domain/HourInput.js';
import { icon } from './icons.js';

export const NB = '\u00a0';
export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '<'];
const GHOST_TAP_MS = 350; // le second appui d'un double appui ne doit rien ouvrir dessous

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const plural = (n, word) => `${n}${NB}${word}${n > 1 ? 's' : ''}`;
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const buzz = () => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12); };

const pad2 = n => String(n).padStart(2, '0');
const longDate = (iso, options) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options }).format(new Date(`${iso}T12:00:00Z`));
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7); };

/** Un montant ne déborde jamais : il se réduit. */
export function fit(root) {
  root.querySelectorAll('.c-amount').forEach(el => {
    el.style.fontSize = '';
    const text = el.firstElementChild;
    const room = el.clientWidth;
    if (text && room > 0 && text.offsetWidth > room) {
      el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * room / text.offsetWidth) * 0.985}px`;
    }
  });
}

/** Une ligne de liste. Sans action, c'est un simple texte : rien ne se touche pour rien. */
export function rowHtml({ act, v = '', lead = '', title, small = [], end = '', attrs = '' }) {
  const body = `${lead}<span class="c-main"><b>${esc(title)}</b>${small.filter(Boolean).map(s => `<small>${s}</small>`).join('')}</span>${end}`;
  return act ? `<li><button type="button" class="c-row" data-act="${act}" data-v="${esc(v)}" ${attrs}>${body}</button></li>` : `<li><div class="c-row">${body}</div></li>`;
}
export const plainDisc = name => `<span class="c-disc c-plain">${icon(name, 24)}</span>`;
export const chevron = () => icon('right', 20);

const painted = new WeakMap();

/** Redessine sans faire perdre sa place au clavier ni au lecteur d'écran. */
export function repaint(root, html, always = false) {
  if (painted.get(root) === html && !always) return; // un appui en cours ne perd pas sa cible
  painted.set(root, html);
  const folds = [...root.querySelectorAll('details')].map(d => d.open);
  const el = root.contains(document.activeElement) ? document.activeElement : null;
  const act = el?.dataset?.act;
  const v = el?.dataset?.v;
  root.innerHTML = html;
  const details = root.querySelectorAll('details');
  if (details.length === folds.length) details.forEach((d, i) => { d.open = folds[i]; });
  if (!act) return;
  const same = [...root.querySelectorAll(`[data-act="${act}"]`)];
  (same.find(b => b.dataset.v === v) || same[0])?.focus({ preventScroll: true });
}

// ==========================================================================
// Historique : une entrée par fenêtre ouverte
// ==========================================================================
const screens = [];
let travelling = null;
let planned = null;
const depth = () => history.state?.depth || 0;

function followScreens() {
  planned = null;
  if (travelling) return;
  const missing = screens.length - depth();
  for (let i = 0; i < missing; i++) history.pushState({ depth: depth() + 1 }, '');
  if (missing < 0) {
    // Sans réponse du navigateur, on n'attend pas indéfiniment
    travelling = setTimeout(() => { travelling = null; }, 600);
    history.go(missing);
  }
}
const plan = () => { planned ??= setTimeout(followScreens); };

/** À appeler une fois, au démarrage. */
export function startHistory() {
  if (depth()) history.replaceState({ depth: 0 }, '');
  addEventListener('popstate', () => {
    if (travelling) { clearTimeout(travelling); travelling = null; plan(); return; }
    while (screens.length > depth()) screens.pop().close();
    if (depth() > screens.length) plan();
  });
}

/** L'historique a fini de suivre les feuilles : avant, un rechargement de la page serait annulé. */
export async function historySettled() {
  await new Promise(resolve => setTimeout(resolve, 50)); // la fermeture d'une fenêtre n'est annoncée qu'au tour suivant
  while (planned !== null || travelling) await new Promise(resolve => setTimeout(resolve, 20));
}

/** Une fenêtre ouverte rend le reste de la page inerte : un message doit vivre dans celle du dessus pour être touché. */
export function bringToFront(el) {
  const host = screens.findLast(d => d.open) || document.body; // une page n'a pas de « open »
  if (el.parentElement !== host) host.append(el);
}

export function openDialog(dialog) {
  if (!dialog || dialog.open) return;
  if (!dialog.dataset.followed) {
    dialog.dataset.followed = '1';
    dialog.addEventListener('close', () => {
      const i = screens.indexOf(dialog);
      if (i !== -1 && !dialog.open) screens.splice(i, 1);
      const messages = dialog.querySelector('#toast-container');
      if (messages) bringToFront(messages);
      plan();
    });
  }
  dialog.showModal();
  if (!screens.includes(dialog)) screens.push(dialog);
  if (planned === null) followScreens();
}

// ---------- Pages : un voyage, une année, une question de la création ----------

/** Un écran de plus dans l'historique. `leave` réaffiche le précédent, au geste retour comme au bouton. */
export function pushPage(leave) {
  screens.push({ close: leave });
  if (planned === null) followScreens();
}

/** Bouton retour d'une page. */
export function popPage() {
  const i = screens.findLastIndex(s => !s.showModal);
  if (i === -1) return;
  const [page] = screens.splice(i, 1);
  page.close();
  plan();
}

/** Retour à l'accueil d'un coup, sans repasser par les écrans intermédiaires. */
export function clearPages() {
  for (let i = screens.length - 1; i >= 0; i--) if (!screens[i].showModal) screens.splice(i, 1);
  plan();
}

let ignoreTapsUntil = 0;
/** Après un enregistrement qui ferme la feuille : le second appui d'un double appui ne compte pas. */
export const ignoreGhostTap = () => { ignoreTapsUntil = performance.now() + GHOST_TAP_MS; };
document.addEventListener('click', event => {
  if (performance.now() < ignoreTapsUntil) { event.preventDefault(); event.stopPropagation(); }
}, true);

// ==========================================================================
// Feuille basse
// ==========================================================================

/** Se ferme par le voile et en la faisant glisser. Échap et le retour Android sont natifs. */
export function setupSheet(dialog) {
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  const handle = dialog.querySelector('.c-grab');
  if (!handle) return;
  let from = null;
  let moved = 0;
  let startedAt = 0;
  handle.addEventListener('pointerdown', e => { from = e.clientY; moved = 0; startedAt = performance.now(); handle.setPointerCapture(e.pointerId); });
  handle.addEventListener('pointermove', e => {
    if (from === null) return;
    moved = Math.max(0, e.clientY - from);
    dialog.style.transition = 'none';
    dialog.style.transform = `translateY(${moved}px)`;
  });
  const end = () => {
    if (from === null) return;
    const quick = moved > 40 && moved / (performance.now() - startedAt) > 0.6;
    from = null;
    dialog.style.transition = '';
    dialog.style.transform = '';
    if (moved > 120 || quick) dialog.close();
  };
  // Un glissement finit par un clic sur la poignée : il ne doit pas fermer la feuille
  handle.addEventListener('click', e => { if (moved > 8) e.stopPropagation(); moved = 0; });
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

/**
 * Crée une feuille basse, ou une page entière avec son bouton retour.
 * `actions` : { nom: (valeur, élément) => … }, reliées aux éléments `data-act`.
 */
export function createSheet({ id, page = null, actions = {} }) {
  const dialog = document.createElement('dialog');
  dialog.id = id;
  dialog.className = `c-dialog${page ? ' c-page' : ''}`;
  const top = page
    ? `<header class="c-top"><button type="button" class="c-icon-btn" data-act="close" aria-label="Retour">${icon('left', 24)}</button><h2>${esc(page)}<small></small></h2></header>`
    : '<button type="button" class="c-grab" data-act="close" aria-label="Fermer"></button>';
  dialog.innerHTML = `<div class="c-content" tabindex="-1" autofocus>${top}<div class="c-body"></div></div>`;
  document.body.append(dialog);
  setupSheet(dialog);
  const body = dialog.querySelector('.c-body');
  dialog.addEventListener('click', event => {
    const el = event.target.closest('[data-act]');
    if (!el) return;
    if (el.dataset.act === 'close') dialog.close();
    else actions[el.dataset.act]?.(el.dataset.v, el);
  });
  return {
    dialog,
    body,
    get isOpen() { return dialog.open; },
    draw(html, label, always = false) {
      if (label) dialog.setAttribute('aria-label', label);
      repaint(body, html, always);
      fit(dialog);
    },
    open(html, label) {
      this.draw(html, label, true);
      openDialog(dialog);
      dialog.querySelector('.c-content').scrollTop = 0;
      dialog.querySelector('.c-content').focus({ preventScroll: true });
      fit(dialog);
    },
    subtitle(text) { dialog.querySelector('.c-top small').textContent = text; },
    close: () => dialog.close()
  };
}

// ==========================================================================
// Pavé et calendrier
// ==========================================================================

export function padHtml(withComma = true) {
  return `<div class="c-pad">${KEYS.map(k => (k === ',' && !withComma ? '<span></span>'
    : `<button type="button" data-act="key" data-v="${k}" aria-label="${k === '<' ? 'Effacer' : k === ',' ? 'Virgule' : k}">${k === '<' ? icon('backspace', 26) : k}</button>`)).join('')}</div>`;
}

/** Touche du clavier → touche du pavé, ou null. */
export function padKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  const key = { Backspace: '<', '.': ',' }[event.key] || event.key;
  return KEYS.includes(key) ? key : null;
}

/** Un mois. from et to : la date ou la période choisie ; stay : le séjour, teinté. */
export function calendarHtml({ month, from, to, stay = [], min, max, today }) {
  const [y, m] = month.split('-').map(Number);
  const blanks = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = Array.from({ length }, (_, i) => {
    const iso = `${month}-${pad2(i + 1)}`;
    const on = iso === from || iso === to;
    const tinted = (from && to && iso > from && iso < to) || (stay[0] && iso >= stay[0] && iso <= stay[1]);
    const classes = [on ? 'is-on' : tinted ? 'is-stay' : '', iso === today ? 'is-now' : ''].join(' ').trim();
    const off = (min && iso < min) || (max && iso > max);
    return `<button type="button" data-act="day" data-v="${iso}" class="${classes}" ${on ? 'aria-pressed="true"' : ''} ${off ? 'disabled' : ''} aria-label="${longDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })}">${i + 1}</button>`;
  }).join('');
  return `<div class="c-month"><button type="button" class="c-icon-btn" data-act="month" data-v="-1" aria-label="Mois précédent" ${min && month <= min.slice(0, 7) ? 'disabled' : ''}>${icon('left', 24)}</button>
      <b role="status">${longDate(`${month}-01`, { month: 'long', year: 'numeric' })}</b>
      <button type="button" class="c-icon-btn" data-act="month" data-v="1" aria-label="Mois suivant" ${max && month >= max.slice(0, 7) ? 'disabled' : ''}>${icon('right', 24)}</button></div>
    <div class="c-cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span aria-hidden="true">${d}</span>`).join('')}${'<i></i>'.repeat(blanks)}${cells}</div>`;
}

// ==========================================================================
// Trois questions courantes : un texte, une date (ou une période), une heure
// ==========================================================================

let choiceSheet = null;
let choiceAsk = null;

/** @param {object} ask  { title, text, choices: [{ label, soft, danger, run }] }  Fermer sans choisir ne fait rien. */
export function askChoice(ask) {
  choiceSheet ??= createSheet({
    id: 'dialog-choice',
    actions: { choose: v => { const { run } = choiceAsk.choices[Number(v)]; ignoreGhostTap(); choiceSheet.close(); run(); } }
  });
  choiceAsk = ask;
  choiceSheet.open(`<h2 class="c-title">${esc(ask.title)}</h2>${ask.text ? `<p class="c-sub c-center">${esc(ask.text)}</p>` : ''}
    ${ask.choices.map((c, i) => `<button type="button" class="c-btn ${c.danger ? 'is-danger' : c.soft ? 'is-soft' : ''}" data-act="choose" data-v="${i}">${esc(c.label)}</button>`).join('')}`, ask.title);
}

let textSheet = null;
let textAsk = null;

/**
 * @param {object} ask  { title, placeholder, value, ideas, submit, optional, long, type, onDone(texte), picks, onPick(v) }
 * Une proposition touchée répond aussitôt. `picks` : [{ v, label }], les envies à placer, montrées en premier.
 */
export function askText(ask) {
  const answer = value => {
    const text = (value ?? textSheet.body.querySelector('#ask-input').value).trim();
    if (!text && !textAsk.optional) {
      const error = textSheet.body.querySelector('#ask-error');
      error.hidden = false;
      error.textContent = textAsk.picks?.length ? 'Écris quelques mots, ou touche une envie.'
        : textAsk.ideas?.length ? 'Écris quelques mots, ou touche une proposition.' : 'Écris quelques mots.';
      textSheet.body.querySelector('#ask-input').focus();
      return;
    }
    const { onDone } = textAsk;
    ignoreGhostTap();
    textSheet.close();
    onDone(text);
  };
  if (!textSheet) {
    const pick = v => { const { onPick } = textAsk; ignoreGhostTap(); textSheet.close(); onPick(v); };
    textSheet = createSheet({ id: 'dialog-ask', actions: { idea: v => answer(v), answer: () => answer(), pick } });
    textSheet.dialog.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.matches('input#ask-input')) { e.preventDefault(); answer(); }
    });
  }
  textAsk = ask;
  const { title, placeholder = '', value = '', ideas = [], picks = [], submit = 'Enregistrer', long, type = 'text' } = ask;
  const field = long
    ? `<textarea id="ask-input" rows="4" maxlength="2000" placeholder="${esc(placeholder)}">${esc(value)}</textarea>`
    : `<input id="ask-input" type="${type}" maxlength="200" placeholder="${esc(placeholder)}" autocomplete="off" enterkeyhint="done" value="${esc(value)}">`;
  const picksHtml = picks.length ? `<p class="c-sub">Tes envies</p><div class="c-chips is-wrap c-picks">${picks.map(p => `<button type="button" class="c-chip" data-act="pick" data-v="${esc(p.v)}">${esc(p.label)}</button>`).join('')}</div>` : '';
  textSheet.open(`<h2 class="c-title">${esc(title)}</h2>${picksHtml}
    <label class="c-field"><span class="sr-only">${esc(title)}</span>${field}</label>
    <p class="c-error" id="ask-error" role="alert" hidden></p>
    ${ideas.length ? `<div class="c-chips is-wrap">${ideas.map(i => `<button type="button" class="c-chip" data-act="idea" data-v="${esc(i)}">${esc(i)}</button>`).join('')}</div>` : ''}
    <button type="button" class="c-btn" id="ask-submit" data-act="answer">${esc(submit)}</button>`, title);
  // Le clavier ne s'ouvre tout seul que s'il n'y a rien à toucher
  if (!ideas.length && !picks.length) textSheet.body.querySelector('#ask-input').focus();
}

let dateSheet = null;
let dateAsk = null;

function drawDate(open = false) {
  const a = dateAsk;
  const chip = a.none ? `<div class="c-chips"><button type="button" class="c-chip" data-act="day" data-v="" aria-pressed="${!a.from}">${esc(a.none)}</button></div>` : '';
  const submit = a.range ? `<button type="button" class="c-btn" id="date-submit" data-act="submit" ${a.to ? '' : 'disabled'}>${esc(a.to ? a.submit(a.from, a.to) : a.from ? 'Choisis le dernier jour' : 'Choisis le premier jour')}</button>` : '';
  dateSheet[open ? 'open' : 'draw'](`<h2 class="c-title">${esc(a.title)}</h2>${chip}${calendarHtml(a)}${a.hint ? `<p class="c-sub">${esc(a.hint)}</p>` : ''}${submit}`, a.title);
}

/**
 * @param {object} ask  { title, from, to, range, stay, min, max, today, none, hint, submit(from, to), onDone(from, to) }
 * Une date : la toucher répond. Une période : premier jour, dernier jour, puis le bouton.
 */
export function askDate(ask) {
  dateSheet ??= createSheet({
    id: 'dialog-date',
    actions: {
      month: v => { dateAsk.month = shiftMonth(dateAsk.month, Number(v)); drawDate(); },
      day: v => {
        const a = dateAsk;
        if (!a.range) { ignoreGhostTap(); dateSheet.close(); a.onDone(v || null); return; }
        if (!a.from || a.to || v < a.from) { a.from = v; a.to = null; } else a.to = v;
        drawDate();
      },
      submit: () => { const a = dateAsk; ignoreGhostTap(); dateSheet.close(); a.onDone(a.from, a.to); }
    }
  });
  dateAsk = { ...ask, month: (ask.from || ask.opensOn || ask.stay?.[0] || ask.today).slice(0, 7) };
  drawDate(true);
}

let hourSheet = null;
let hourAsk = null;

function drawHour(open = false) {
  const { text, title } = hourAsk;
  hourSheet[open ? 'open' : 'draw'](`<h2 class="c-title">${esc(title)}</h2>
    <div class="c-entry"><p class="c-amount ${text ? '' : 'is-zero'}" id="hour-value" role="status"><span class="c-mn">${HourInput.format(text) || '00:00'}</span></p></div>
    ${padHtml(false)}<button type="button" class="c-btn" id="hour-submit" data-act="submit">${text ? 'Enregistrer' : 'Sans heure'}</button>`, title);
}

/** @param {object} ask  { title, minutes, onDone('14:30' ou '') } */
export function askHour(ask) {
  if (!hourSheet) {
    const press = key => { Object.assign(hourAsk, HourInput.press(hourAsk, key)); drawHour(); };
    hourSheet = createSheet({
      id: 'dialog-hour',
      actions: { key: press, submit: () => { ignoreGhostTap(); hourSheet.close(); hourAsk.onDone(HourInput.format(hourAsk.text)); } }
    });
    hourSheet.dialog.addEventListener('keydown', e => { const k = padKey(e); if (k && k !== ',') { e.preventDefault(); press(k); } });
  }
  hourAsk = { ...ask, text: HourInput.fromMinutes(ask.minutes), fresh: true };
  drawHour(true);
}
