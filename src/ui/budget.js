// ==========================================================================
// CAPVOYAGE - ÉCRAN BUDGET ET SAISIE D'UNE DÉPENSE (lot 1, design system « Cap »)
// Ce module ne connaît ni la session ni les autres onglets : app.js lui passe ce dont il a besoin.
// Placé directement dans src/ui/ : le numéro de version de l'application ne lit que ce niveau.
// ==========================================================================

import { BudgetEngine } from '../domain/BudgetEngine.js';
import { BudgetView } from '../domain/BudgetView.js';
import { AmountInput } from '../domain/AmountInput.js';
import { icon } from './icons.js';

const NB = '\u00a0';
const VISIBLE_GROUPS = 4;       // au-delà, une ligne « autres catégories »
const LAST_EXPENSES = 4;
const BUDGET_IDEAS = [300, 600, 1000, 2000]; // euros seulement
const RATE_DECIMALS = 6;
const GHOST_TAP_MS = 350;       // le second appui d'un double appui ne doit rien ouvrir dessous
const CATEGORY_ICONS = { food: 'food', train: 'train', home: 'home', ticket: 'ticket', bag: 'bag', heart: 'heart', wifi: 'wifi', more: 'dots' };
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '<'];

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (amount, code) => esc(BudgetView.money(amount, code));
const unitOf = code => BudgetEngine.symbolOf({}, code);
const lowerFirst = s => s.charAt(0).toLowerCase() + s.slice(1);
const plural = (n, word) => `${n}${NB}${word}${n > 1 ? 's' : ''}`;
const disc = key => `<span class="c-disc k-${key}">${icon(CATEGORY_ICONS[key], 24)}</span>`;
const bigAmount = (whole, small) => `<span class="c-mn">${esc(whole)}<i>${esc(small)}</i></span>`;
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const buzz = () => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(12); };

function bigMoney(amount, code) {
  const { whole, decimals, unit } = BudgetView.moneyParts(amount, code);
  return bigAmount(whole, `${decimals ? `,${decimals}` : ''}${NB}${unit}`);
}

/** Un montant ne déborde jamais : il se réduit. */
function fit(root) {
  root.querySelectorAll('.c-amount').forEach(el => {
    el.style.fontSize = '';
    const text = el.firstElementChild;
    const room = el.clientWidth;
    if (text && room > 0 && text.offsetWidth > room) {
      el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * room / text.offsetWidth) * 0.985}px`;
    }
  });
}

/**
 * @param {object} deps
 * @param {() => object|null} deps.getTrip   voyage affiché, relu à chaque action (la synchronisation peut le remplacer)
 * @param {() => boolean} deps.isReadOnly    lien de partage : lecture seule
 * @param {() => void} deps.save             enregistre sur l'appareil puis synchronise
 * @param {() => void} deps.showBudgetTab    amène à l'onglet Budget
 * @param {(message: string, options?: object) => void} deps.toast
 */
export function createBudgetScreen({ getTrip, isReadOnly, save, showBudgetTab, toast }) {
  const $ = id => document.getElementById(id);
  const view = $('budget-view');
  const entryDialog = $('dialog-entry');
  const dayDialog = $('dialog-day');
  const listDialog = $('dialog-expenses');

  let expandedTrip = null;      // voyage dont toutes les catégories sont dépliées
  let filter = null;            // catégorie affichée dans la liste
  let entry = null;             // saisie en cours : { mode, tripId, text, fresh, currency, … }
  let month = null;             // mois affiché par le calendrier
  let ignoreTapsUntil = 0;
  const drafts = new Map();     // saisies interrompues, par voyage, tant que l'application reste ouverte

  const today = () => BudgetView.today(getTrip());
  const cityOf = (trip, date = today()) => {
    const days = trip.days || [];
    return (days.find(d => d.date === date) || days[0])?.city || trip.country || 'ce voyage';
  };
  let message = null;           // un seul message du budget à la fois : « Annuler » vise toujours la dernière action
  const say = (text, options) => { message?.dismiss(); message = toast(text, options); };

  // ========================================================================
  // Écran Budget
  // ========================================================================

  function render() {
    if (!getTrip()) return;
    const focused = view.contains(document.activeElement) ? selectorOf(document.activeElement) : null;
    view.innerHTML = budgetHtml(getTrip());
    fit(view);
    if (focused) view.querySelector(focused)?.focus({ preventScroll: true });
    if (listDialog.open) renderList();
  }

  const selectorOf = el => (el.dataset?.act
    ? `[data-act="${el.dataset.act}"]${el.dataset.v ? `[data-v="${CSS.escape(el.dataset.v)}"]` : ''}` : null);

  function titleFor(v) {
    const mine = !isReadOnly();
    if (v.kind === 'spent') return mine ? 'Tu as dépensé' : 'Dépensé';
    if (v.kind === 'over') return mine ? 'Tu as dépassé de' : 'Dépassé de';
    if (v.phase === 'after') return 'Il est resté';
    return mine ? 'Il te reste' : 'Il reste';
  }

  function detailFor(v, trip) {
    const perDay = n => `<b>${money(n, v.currency)} par jour</b>`;
    if (v.kind === 'spent') return v.average ? `soit ${perDay(v.average)}` : '';
    if (v.kind === 'over') return `sur un budget de <b>${money(v.budget, v.currency)}</b>`;
    if (v.perDay === null) return `sur <b>${money(v.budget, v.currency)}</b>`;
    return `${perDay(v.perDay)} ${v.phase === 'before' ? 'sur place' : esc(BudgetView.until(trip.endDate, today()))}`;
  }

  function budgetHtml(trip) {
    const v = BudgetView.overview(trip, today());
    const groups = BudgetView.groups(trip);
    const detail = detailFor(v, trip);
    return `
      <div class="c-head">
        <p class="c-sub c-lead" id="budget-title">${titleFor(v)}</p>
        <p class="c-amount c-hero ${v.kind === 'over' ? 'is-neg' : ''}" id="budget-figure">${bigMoney(v.amount, v.currency)}</p>
        ${detail ? `<p class="c-sub c-lead" id="budget-detail">${detail}</p>` : ''}
        ${v.localCurrency ? `<p class="c-sub" id="budget-local">soit ${money(v.amountLocal, v.localCurrency)}</p>` : ''}
      </div>
      ${gaugeHtml(v, groups)}
      ${groups.length ? `${groupsHtml(trip, v, groups)}${lastHtml(trip)}`
        : `<div class="c-empty"><b>Aucune dépense</b>${isReadOnly() ? '' : 'Touche + pour noter la première.'}</div>`}
      ${rateHtml(v)}`;
  }

  function gaugeHtml(v, groups) {
    const scale = Math.max(v.budget, v.spent);
    const bar = groups.length || v.budget
      ? `<div class="c-stack" aria-hidden="true">${groups.filter(g => g.amount > 0).map(g =>
        `<i class="k-${g.key}" style="width:${(g.amount / scale) * 100}%"></i>`).join('')}</div>` : '';
    if (v.budget > 0) {
      const text = `<span>${money(v.spent, v.currency)} dépensés</span><span class="c-end">sur ${money(v.budget, v.currency)}`;
      return bar + (isReadOnly() ? `<p class="c-leg">${text}</span></p>`
        : `<button type="button" class="c-leg" data-act="budget" aria-label="Changer le budget, ${money(v.spent, v.currency)} dépensés sur ${money(v.budget, v.currency)}">${text}${icon('right', 20)}</span></button>`);
    }
    if (v.phase === 'after' || isReadOnly()) return bar;
    const ideas = v.currency === 'EUR' ? BUDGET_IDEAS : [];
    return `<h3 class="c-h2">Fixer un budget</h3>
      <div class="c-chips">${ideas.map(n => `<button type="button" class="c-chip" data-act="set-budget" data-v="${n}">${money(n, 'EUR')}</button>`).join('')}
      <button type="button" class="c-chip" data-act="budget">${ideas.length ? 'Autre' : 'Choisir un montant'}</button></div>`;
  }

  function groupsHtml(trip, v, groups) {
    // Une ligne « autres catégories » n'a de sens que si elle en remplace au moins deux
    const all = expandedTrip === trip.id || groups.length <= VISIBLE_GROUPS + 1;
    const shown = all ? groups : groups.slice(0, VISIBLE_GROUPS);
    const hidden = groups.slice(shown.length);
    return `<ul class="c-list">${shown.map(g => `<li><button type="button" class="c-row" data-act="open-list" data-v="${g.key}">
        ${disc(g.key)}<span class="c-main"><b>${g.label}</b></span><span class="c-val">${money(g.amount, v.currency)}</span></button></li>`).join('')}
      ${hidden.length ? `<li><button type="button" class="c-row" data-act="expand"><span class="c-disc c-plain">${icon('dots', 24)}</span>
        <span class="c-main"><b>${hidden.length} autres catégories</b></span>
        <span class="c-val">${money(hidden.reduce((n, g) => n + g.amount, 0), v.currency)}</span></button></li>` : ''}</ul>`;
  }

  function lastHtml(trip) {
    const count = trip.expenses.length;
    return `<h3 class="c-h2">Dernières dépenses</h3>
      <ul class="c-list">${BudgetView.sorted(trip).slice(0, LAST_EXPENSES).map(e => expenseHtml(trip, e, BudgetView.dayLabel(e.date, today()))).join('')}</ul>
      ${count > LAST_EXPENSES ? `<button type="button" class="c-link" data-act="open-list">Voir les ${count} dépenses${icon('right', 20)}</button>` : ''}`;
  }

  function expenseHtml(trip, e, day = '') {
    const category = BudgetView.categoryOf(e);
    const named = (e.label || '').trim();
    const details = named && day ? `${category.label}, ${lowerFirst(day)}` : named ? category.label : day;
    const other = e.currency !== trip.baseCurrency && Number.isFinite(e.convertedBaseAmount);
    const body = `${disc(category.key)}<span class="c-main"><b>${esc(BudgetView.titleOf(e))}</b>${details ? `<small>${esc(details)}</small>` : ''}</span>
      <span class="c-val">${money(e.amount, e.currency)}${other ? `<small>${money(e.convertedBaseAmount, trip.baseCurrency)}</small>` : ''}</span>`;
    return isReadOnly() ? `<li><div class="c-row">${body}</div></li>`
      : `<li><button type="button" class="c-row" data-act="edit" data-v="${esc(e.id)}">${body}</button></li>`;
  }

  function rateText({ from, to, value }) {
    const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: RATE_DECIMALS }).format(value);
    return `1${NB}${unitOf(from)} = ${number}${NB}${unitOf(to)}`;
  }

  function rateHtml(v) {
    if (!v.ratePair) return '';
    const text = esc(rateText(v.ratePair));
    return isReadOnly() ? `<p class="c-rate c-sub">${text}</p>`
      : `<button type="button" class="c-rate c-link" data-act="rate" aria-label="Changer le taux, ${text}">${text}${icon('right', 20)}</button>`;
  }

  // ========================================================================
  // Liste des dépenses
  // ========================================================================

  function renderList() {
    const trip = getTrip();
    const groups = BudgetView.groups(trip);
    if (filter && !groups.some(g => g.key === filter)) filter = null;
    const group = groups.find(g => g.key === filter);
    const count = group ? group.count : (trip.expenses || []).length;
    const total = group ? group.amount : BudgetEngine.calculateSummary(trip).totalSpentBase;
    const body = $('expenses-body');
    const active = body.contains(document.activeElement) ? selectorOf(document.activeElement) : null;
    const chipsScroll = body.querySelector('.c-chips')?.scrollLeft || 0;
    const chip = (key, html) => `<button type="button" class="c-chip" data-act="filter" ${key ? `data-v="${key}"` : 'data-v="all"'} aria-pressed="${(filter || 'all') === (key || 'all')}">${html}</button>`;
    body.innerHTML = `
      <div class="c-chips" role="group" aria-label="Filtrer par catégorie">${chip(null, 'Tout')}${groups.map(g => chip(g.key, icon(CATEGORY_ICONS[g.key], 20) + g.label)).join('')}</div>
      <div class="c-head"><p class="sr-only">${group ? group.label : 'Total'}</p>
        <p class="c-amount" id="list-figure">${bigMoney(total, trip.baseCurrency)}</p>
        <p class="c-sub">${plural(count, 'dépense')}${group ? `, ${group.percentage}${NB}% du voyage` : ''}</p></div>
      ${BudgetView.days(trip, filter).map(d => `<h3 class="c-h2 c-day">${esc(BudgetView.dayLabel(d.date, today(), true))}<small>${money(d.total, trip.baseCurrency)}</small></h3>
        <ul class="c-list">${d.expenses.map(e => expenseHtml(trip, e)).join('')}</ul>`).join('')
        || `<div class="c-empty"><b>Aucune dépense</b></div>`}`;
    $('expenses-place').textContent = cityOf(trip);
    body.querySelector('.c-chips').scrollLeft = chipsScroll;
    fit(body);
    if (active) body.querySelector(active)?.focus({ preventScroll: true });
  }

  function openList(key) {
    filter = key || null;
    listDialog.showModal();
    renderList();
    listDialog.querySelector('.c-content').scrollTop = 0;
    const chips = $('expenses-body').querySelector('.c-chips');
    chips.scrollLeft = chips.querySelector('[aria-pressed="true"]').offsetLeft - chips.offsetLeft - 20;
  }

  // ========================================================================
  // Feuille de saisie : dépense, modification, budget, taux
  // ========================================================================

  const decimalsOf = m => (m.mode === 'rate' ? RATE_DECIMALS : BudgetEngine.decimalsOf(m.currency));
  const findExpense = id => (getTrip().expenses || []).find(e => e.id === id);

  function openEntry() {
    const trip = getTrip();
    if (!trip || isReadOnly()) return;
    const day = today();
    const draft = drafts.get(trip.id);
    drafts.delete(trip.id);
    showEntry({
      mode: 'new', tripId: trip.id, text: '', fresh: false,
      currency: BudgetView.proposedCurrency(trip, day), date: BudgetView.proposedDate(trip, day), dateChosen: false,
      ...draft
    });
  }

  function openEdit(id) {
    const e = findExpense(id);
    if (!e || isReadOnly()) return;
    const text = AmountInput.fromNumber(e.amount, BudgetEngine.decimalsOf(e.currency));
    showEntry({
      mode: 'edit', tripId: getTrip().id, id, text, fresh: true, currency: e.currency, date: e.date || '',
      category: BudgetView.categoryOf(e).key, label: e.label || '',
      initial: { text, currency: e.currency, date: e.date || '', category: BudgetView.categoryOf(e).key, label: e.label || '' }
    });
  }

  function openBudget() {
    const trip = getTrip();
    const currency = trip.baseCurrency || 'EUR';
    showEntry({
      mode: 'budget', tripId: trip.id, currency, fresh: true,
      text: trip.totalBudget > 0 ? AmountInput.fromNumber(trip.totalBudget, BudgetEngine.decimalsOf(currency)) : ''
    });
  }

  function openRate() {
    const { ratePair } = BudgetEngine.calculateSummary(getTrip());
    if (!ratePair) return;
    showEntry({
      mode: 'rate', tripId: getTrip().id, pair: ratePair, currency: ratePair.to, fresh: true,
      text: String(Number(ratePair.value.toFixed(RATE_DECIMALS))).replace('.', ',')
    });
  }

  function currencies() {
    const trip = getTrip();
    return BudgetEngine.getSelectableCurrencies(trip, entry.initial?.currency || entry.currency).map(c => c.code);
  }

  const currencyName = code => (code === 'EUR' ? 'Euros' : unitOf(code) === '$' ? 'Dollars' : unitOf(code) === '¥' ? (code === 'JPY' ? 'Yens' : 'Yuans') : unitOf(code));

  function showEntry(state) {
    entry = state;
    renderEntry();
    if (!entryDialog.open) entryDialog.showModal();
    $('entry-sheet').scrollTop = 0;
    renderAmount();
    $('entry-sheet').focus({ preventScroll: true });
  }

  function renderEntry() {
    const m = entry;
    const isExpense = m.mode === 'new' || m.mode === 'edit';
    const titles = { new: 'Noter une dépense', edit: 'Modifier la dépense', budget: 'Budget du voyage', rate: 'Taux de change' };
    entryDialog.setAttribute('aria-label', titles[m.mode]);
    const dateChip = isExpense ? `<button type="button" class="c-chip" id="entry-day" data-act="pick-day" aria-label="Date : ${esc(BudgetView.dayLabel(m.date, today()))}">${icon('calendar', 20)}${esc(BudgetView.dayLabel(m.date, today()))}</button>` : '';
    const currencyChip = m.mode !== 'rate' && currencies().length > 1
      ? `<button type="button" class="c-chip" id="entry-currency" data-act="currency" aria-label="Devise : ${esc(currencyName(m.currency))}. Changer">${esc(currencyName(m.currency))}</button>` : '';
    const remove = m.mode === 'edit' ? `<button type="button" class="c-icon-btn is-neg" id="entry-delete" data-act="delete" aria-label="Supprimer la dépense">${icon('trash', 24)}</button>` : '';
    const cats = isExpense ? `<div class="c-cats" id="entry-cats">${BudgetView.CATEGORIES.map(c =>
      `<button type="button" data-act="category" data-v="${c.key}" ${m.mode === 'edit' ? `aria-pressed="${m.category === c.key}"` : ''}>${disc(c.key)}${c.label}</button>`).join('')}</div>` : '';
    const label = m.mode === 'edit' ? `<label class="c-field"><span class="sr-only">Précision, facultative</span>
      <input id="entry-label" type="text" maxlength="120" placeholder="Précision, si utile" autocomplete="off" enterkeyhint="done" value="${esc(m.label)}"></label>` : '';
    $('entry-body').innerHTML = `
      ${isExpense ? '' : `<h2 class="c-title">${titles[m.mode]}</h2>`}
      <div class="c-bar">${dateChip}${currencyChip}${remove}</div>
      <div class="c-entry"><p class="c-amount" id="entry-amount" role="status"></p><p class="c-sub" id="entry-hint" role="status"></p></div>
      <div class="c-pad">${KEYS.map(k => `<button type="button" data-act="key" data-v="${k}" aria-label="${k === '<' ? 'Effacer' : k === ',' ? 'Virgule' : k}">${k === '<' ? icon('backspace', 26) : k}</button>`).join('')}</div>
      ${cats}${label}
      ${m.mode === 'new' ? '' : '<button type="button" class="c-btn" id="entry-save" data-act="save">Enregistrer</button>'}
      ${m.mode === 'rate' ? '<button type="button" class="c-btn is-soft" id="entry-sync" data-act="sync-rates">Actualiser les taux</button>' : ''}`;
  }

  function hintFor(value) {
    const trip = getTrip();
    const m = entry;
    if (m.mode === 'rate') return `pour 1${NB}${unitOf(m.pair.from)}`;
    if (m.mode === 'budget') return 'pour tout le voyage, billets et logement compris';
    if (!value) return m.mode === 'new' ? `Combien, pour ${cityOf(trip, m.date)}${NB}?` : 'Tape le nouveau montant';
    if (m.currency !== trip.baseCurrency) {
      try {
        BudgetEngine.ensureCurrency(trip, m.currency);
        const converted = BudgetEngine.convert({ amount: value, fromCode: m.currency, toCode: trip.baseCurrency, currencies: trip.currencies });
        return `soit ${BudgetView.money(converted, trip.baseCurrency)}${m.mode === 'new' ? ', touche une catégorie' : ''}`;
      } catch { return ''; }
    }
    return m.mode === 'new' ? 'Touche une catégorie pour enregistrer' : '';
  }

  function renderAmount(pressed = false) {
    const m = entry;
    const value = AmountInput.valueOf(m.text);
    const [whole, cents] = (m.text || '0').split(',');
    const el = $('entry-amount');
    el.innerHTML = bigAmount(new Intl.NumberFormat('fr-FR').format(Number(whole)), `${cents === undefined ? '' : `,${cents}`}${NB}${unitOf(m.currency)}`);
    el.classList.toggle('is-zero', !value);
    $('entry-hint').textContent = hintFor(value);
    $('entry-cats')?.classList.toggle('is-idle', !value);
    const button = $('entry-save');
    if (button) {
      const removesBudget = m.mode === 'budget' && !value && getTrip().totalBudget > 0;
      button.disabled = !value && !removesBudget;
      button.textContent = removesBudget ? 'Retirer le budget' : 'Enregistrer';
    }
    fit(entryDialog);
    if (pressed && !calm()) el.animate([{ transform: 'scale(1.035)' }, { transform: 'none' }], { duration: 120, easing: 'ease-out' });
  }

  const readLabel = () => { if ($('entry-label')) entry.label = $('entry-label').value; };

  function press(key) {
    Object.assign(entry, AmountInput.press(entry, key, decimalsOf(entry)));
    renderAmount(true);
  }

  function nextCurrency() {
    readLabel();
    const list = currencies();
    entry.currency = list[(list.indexOf(entry.currency) + 1) % list.length];
    entry.text = AmountInput.forDecimals(entry.text, BudgetEngine.decimalsOf(entry.currency));
    renderEntry();
    renderAmount();
    $('entry-currency').focus({ preventScroll: true });
  }

  function touchCategory(key) {
    if (entry.mode === 'edit') {
      entry.category = key;
      $('entry-cats').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.v === key)));
      return;
    }
    if (!AmountInput.valueOf(entry.text)) {
      $('entry-hint').textContent = "Tape d'abord le montant";
      if (!calm()) $('entry-amount').animate([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], { duration: 220 });
      return;
    }
    saveNew(key);
  }

  /** La saisie ouverte vaut-elle encore ? Le voyage a pu changer, ou une autre fenêtre l'enregistrer. */
  function takeEntry() {
    const m = entry;
    entry = null;
    const trip = getTrip();
    if (!m || !trip || trip.id !== m.tripId || isReadOnly()) { entryDialog.close(); return null; }
    return m;
  }

  /** Enregistre d'abord, affiche ensuite. En cas de refus, la saisie reste ouverte. */
  function apply(m, change) {
    try {
      change(getTrip());
    } catch (err) {
      entry = m;
      $('entry-hint').textContent = err.message;
      return false;
    }
    save();
    ignoreTapsUntil = performance.now() + GHOST_TAP_MS;
    entryDialog.close();
    return true;
  }

  function saveNew(key) {
    const m = takeEntry();
    if (!m) return;
    const category = BudgetView.categoryByKey(key);
    const before = BudgetView.overview(getTrip(), today());
    const figure = $('entry-amount').firstElementChild;
    const flight = { rect: figure.getBoundingClientRect(), html: figure.outerHTML, size: getComputedStyle($('entry-amount')).fontSize };
    let created;
    const done = apply(m, trip => {
      created = BudgetEngine.addExpense(trip, {
        amount: AmountInput.valueOf(m.text), currency: m.currency, category: category.stored, date: m.date
      });
    });
    if (!done) return;
    buzz();
    const trip = getTrip();
    if (!BudgetView.groups(trip).slice(0, VISIBLE_GROUPS).some(g => g.key === key)) expandedTrip = trip.id;
    showBudgetTab();
    render();
    window.scrollTo(0, 0);
    fly(flight, view.querySelector(`[data-act="open-list"][data-v="${key}"] .c-val`));
    count(before, BudgetView.overview(trip, today()));
    const otherDay = created.date === today() ? '' : `, ${lowerFirst(BudgetView.dayLabel(created.date, today()))}`;
    const { id } = created;
    say(`${BudgetView.money(created.amount, created.currency)}, ${category.label.toLowerCase()}${otherDay}`, {
      type: 'success',
      duration: 6000,
      actions: [
        { label: 'Préciser', run: () => openEdit(id) },
        { label: 'Annuler', run: () => change(t => { t.expenses = t.expenses.filter(e => e.id !== id); }) }
      ]
    });
  }

  /** Modification directe, suivie de l'enregistrement et du rendu (annulations, montants proposés). */
  function change(fn) {
    const trip = getTrip();
    if (!trip || isReadOnly()) return;
    fn(trip);
    trip.updatedAt = new Date().toISOString();
    save();
    render();
  }

  const undoable = (text, undo) => say(text, {
    type: 'info', duration: 6000, actions: [{ label: 'Annuler', run: () => change(undo) }]
  });

  function saveEdit() {
    readLabel();
    const m = takeEntry();
    if (!m) return;
    const original = findExpense(m.id);
    const snapshot = original && { ...original };
    // Ce qui n'a pas été touché n'est pas réécrit : ancienne catégorie, ancienne devise, montant d'origine
    const updates = {};
    if (m.text !== m.initial.text || m.currency !== m.initial.currency) Object.assign(updates, { amount: AmountInput.valueOf(m.text), currency: m.currency });
    if (m.category !== m.initial.category) updates.category = BudgetView.categoryByKey(m.category).stored;
    if (m.date !== m.initial.date) updates.date = m.date;
    if (m.label.trim() !== m.initial.label.trim()) updates.label = m.label;
    if (Object.keys(updates).length === 0) { entryDialog.close(); return; }
    if (!apply(m, trip => BudgetEngine.updateExpense(trip, m.id, updates))) return;
    render();
    undoable('Dépense modifiée', trip => { trip.expenses = trip.expenses.map(e => (e.id === m.id ? snapshot : e)); BudgetEngine.normalize(trip); });
  }

  function deleteExpense() {
    const m = takeEntry();
    if (!m) return;
    const index = (getTrip().expenses || []).findIndex(e => e.id === m.id);
    let deleted;
    if (!apply(m, trip => { deleted = BudgetEngine.deleteExpense(trip, m.id); })) return;
    render();
    undoable('Dépense supprimée', trip => {
      if (!trip.expenses.some(e => e.id === deleted.id)) trip.expenses.splice(index, 0, deleted);
    });
  }

  function saveBudget() {
    const m = takeEntry();
    if (!m) return;
    const previous = { amount: getTrip().totalBudget || 0, currency: getTrip().baseCurrency };
    const amount = AmountInput.valueOf(m.text);
    if (!apply(m, trip => BudgetEngine.setBudget(trip, { amount, currency: m.currency }))) return;
    budgetSaved(amount, m.currency, previous);
  }

  function setBudget(amount) {
    const previous = { amount: getTrip().totalBudget || 0, currency: getTrip().baseCurrency };
    change(trip => BudgetEngine.setBudget(trip, { amount, currency: 'EUR' }));
    budgetSaved(amount, 'EUR', previous);
  }

  function budgetSaved(amount, currency, previous) {
    render();
    undoable(amount ? `Budget de ${BudgetView.money(amount, currency)}` : 'Budget retiré', trip => BudgetEngine.setBudget(trip, previous));
  }

  function saveRate() {
    const m = takeEntry();
    if (!m) return;
    if (!apply(m, trip => BudgetEngine.setPairRate(trip, AmountInput.valueOf(m.text)))) return;
    render();
    undoable(rateText(BudgetEngine.getRatePair(getTrip())), trip => BudgetEngine.setPairRate(trip, m.pair.value));
  }

  async function syncRates() {
    const button = $('entry-sync');
    button.disabled = true;
    button.textContent = 'Actualisation…';
    const trip = getTrip();
    const result = await BudgetEngine.syncExchangeRates(trip);
    if (getTrip() !== trip) return; // la synchronisation a remplacé le voyage entre-temps
    if (entry?.mode === 'rate') { entry = null; entryDialog.close(); }
    if (result.success && result.updatedCount > 0) {
      save();
      render();
      say(`Taux à jour : ${rateText(BudgetEngine.getRatePair(trip))}`, { type: 'success' });
    } else if (result.success) {
      const fixed = trip.currencies.some(c => ['XAF', 'XOF'].includes(c.code));
      say(fixed ? 'Le franc CFA a un taux fixe avec l’euro : rien à actualiser' : 'Pas de cours en direct pour cette devise, ton taux est conservé');
    } else {
      say('Pas de réseau : ton taux est conservé, réessaie plus tard', { type: 'warning' });
    }
  }

  // ========================================================================
  // Calendrier
  // ========================================================================

  const pad2 = n => String(n).padStart(2, '0');
  const shiftDay = (iso, n) => { const d = new Date(`${iso}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 7); };
  const longDate = (iso, options) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options }).format(new Date(`${iso}T12:00:00Z`));

  function openDay() {
    readLabel();
    month = (entry.date || today()).slice(0, 7);
    renderDay();
    dayDialog.showModal();
  }

  function renderDay() {
    const trip = getTrip();
    const max = today();
    const quick = [[max, "Aujourd'hui"], [shiftDay(max, -1), 'Hier']];
    const [y, m] = month.split('-').map(Number);
    const blanks = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    const length = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const cells = Array.from({ length }, (_, i) => {
      const iso = `${month}-${pad2(i + 1)}`;
      const classes = [iso === entry.date ? 'is-on' : iso >= trip.startDate && iso <= trip.endDate ? 'is-stay' : '', iso === max ? 'is-now' : ''].join(' ').trim();
      return `<button type="button" data-act="day" data-v="${iso}" class="${classes}" ${iso === entry.date ? 'aria-pressed="true"' : ''} ${iso > max ? 'disabled' : ''} aria-label="${longDate(iso, { weekday: 'long', day: 'numeric', month: 'long' })}">${i + 1}</button>`;
    }).join('');
    $('day-body').innerHTML = `
      <h2 class="c-title">Quel jour${NB}?</h2>
      <div class="c-chips">${quick.map(([v, l]) => `<button type="button" class="c-chip" data-act="day" data-v="${v}" aria-pressed="${entry.date === v}">${l}</button>`).join('')}</div>
      <div class="c-month"><button type="button" class="c-icon-btn" data-act="month" data-v="-1" aria-label="Mois précédent">${icon('left', 24)}</button>
        <b role="status">${longDate(`${month}-01`, { month: 'long', year: 'numeric' })}</b>
        <button type="button" class="c-icon-btn" data-act="month" data-v="1" aria-label="Mois suivant" ${month >= max.slice(0, 7) ? 'disabled' : ''}>${icon('right', 24)}</button></div>
      <div class="c-cal">${['L', 'M', 'M', 'J', 'V', 'S', 'D'].map(d => `<span aria-hidden="true">${d}</span>`).join('')}${'<i></i>'.repeat(blanks)}${cells}</div>
      <p class="c-sub">Les jours du séjour sont surlignés. Avant le départ, ça marche aussi.</p>`;
  }

  function chooseDay(iso) {
    if (entry) {
      entry.date = iso;
      entry.dateChosen = true;
    }
    dayDialog.close();
    if (!entry) return;
    renderEntry();
    renderAmount();
    $('entry-day').focus({ preventScroll: true });
  }

  // ========================================================================
  // Mouvement : le montant part vers sa catégorie, le reste se recompte
  // ========================================================================

  function fly({ rect, html, size }, target) {
    const goal = target?.getBoundingClientRect();
    if (calm() || !goal || goal.bottom > innerHeight || goal.top < 0) return;
    const el = document.createElement('div');
    el.className = 'c-fly';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = html;
    el.style.cssText = `left:${rect.left}px;top:${rect.top}px;font-size:${size}`;
    document.body.append(el);
    const scale = Math.min(0.4, goal.height / rect.height);
    const to = `translate(${goal.right - rect.left - rect.width * scale}px, ${goal.top - rect.top}px) scale(${scale})`;
    const flight = el.animate([{ transform: 'none', opacity: 1 }, { transform: to, opacity: 0.9, offset: 0.85 }, { transform: to, opacity: 0 }],
      { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    flight.onfinish = flight.oncancel = () => el.remove();
  }

  function count(before, after) {
    const el = $('budget-figure');
    if (calm() || before.kind !== after.kind || before.amount === after.amount) return;
    const start = performance.now();
    const target = el.innerHTML;
    const step = now => {
      if (!el.isConnected) return;
      const p = Math.min(1, (now - start) / 320);
      const n = before.amount + (after.amount - before.amount) * (1 - (1 - p) ** 3);
      el.innerHTML = p < 1 ? bigMoney(Math.round(n), after.currency) : target;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // ========================================================================
  // Gestes
  // ========================================================================

  const ACTIONS = {
    budget: openBudget,
    rate: openRate,
    edit: openEdit,
    'set-budget': v => setBudget(Number(v)),
    'open-list': openList,
    expand: () => { expandedTrip = getTrip().id; render(); view.querySelectorAll('[data-act="open-list"][data-v]')[VISIBLE_GROUPS]?.focus({ preventScroll: true }); },
    filter: v => { filter = v === 'all' ? null : v; renderList(); },
    key: press,
    currency: nextCurrency,
    'pick-day': openDay,
    category: touchCategory,
    delete: deleteExpense,
    save: () => ({ edit: saveEdit, budget: saveBudget, rate: saveRate })[entry?.mode]?.(),
    'sync-rates': syncRates,
    month: v => { month = shiftMonth(month, Number(v)); renderDay(); dayDialog.querySelector(`[data-act="month"][data-v="${v}"]:not(:disabled)`)?.focus({ preventScroll: true }); },
    day: chooseDay,
    close: (_, el) => el.closest('dialog').close()
  };
  const NEEDS_ENTRY = new Set(['key', 'currency', 'pick-day', 'category', 'delete', 'save', 'sync-rates', 'month', 'day']);

  function onClick(event) {
    const el = event.target.closest('[data-act]');
    if (!el || !getTrip() || (NEEDS_ENTRY.has(el.dataset.act) && !entry)) return;
    ACTIONS[el.dataset.act]?.(el.dataset.v, el);
  }

  /** Feuille basse : se ferme par le voile et en la faisant glisser. Échap et le retour Android sont natifs. */
  function setupSheet(dialog) {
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

  view.addEventListener('click', onClick);
  [entryDialog, dayDialog, listDialog].forEach(d => { d.addEventListener('click', onClick); setupSheet(d); });
  $('btn-add-expense').addEventListener('click', openEntry);
  document.addEventListener('click', event => {
    if (performance.now() < ignoreTapsUntil) { event.preventDefault(); event.stopPropagation(); }
  }, true);

  entryDialog.addEventListener('close', () => {
    // Fermée sans enregistrer : le montant est retrouvé à la réouverture
    if (entry && !entryDialog.open) {
      const { mode, tripId, text, currency, date, dateChosen } = entry;
      if (mode === 'new' && AmountInput.valueOf(text)) {
        drafts.set(tripId, { text, currency, ...(dateChosen ? { date, dateChosen } : {}) });
      }
      entry = null;
    }
  });

  entryDialog.addEventListener('keydown', event => {
    if (!entry || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.target.id === 'entry-label') {
      if (event.key === 'Enter' && !$('entry-save').disabled) { event.preventDefault(); ACTIONS.save(); }
      return;
    }
    const key = { Backspace: '<', '.': ',' }[event.key] || event.key;
    if (!KEYS.includes(key)) return;
    event.preventDefault();
    press(key);
  });

  addEventListener('resize', () => { fit(view); if (entryDialog.open) fit(entryDialog); if (listDialog.open) fit(listDialog); });
  document.fonts?.ready.then(() => fit(view));

  return { render };
}
