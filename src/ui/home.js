// ==========================================================================
// CAPVOYAGE - MES VOYAGES ET MON ANNÉE (REQ-8.5, REQ-8.6)
// Le voyage en cours ou le prochain en grand, puis les suivants, l'année, les passés.
// ==========================================================================

import { BudgetView } from '../domain/BudgetView.js';
import { getLocalDateTime } from '../domain/NowService.js';
import { Places } from '../domain/Places.js';
import { PrepareView } from '../domain/PrepareView.js';
import { TripDates } from '../domain/TripDates.js';
import { Split } from '../domain/Split.js';
import { YearView } from '../domain/YearView.js';
import { dialHtml, thumbHtml } from './dial.js';
import { icon } from './icons.js';
import { NB, chevron, esc, fit, plainDisc, plural, repaint, rowHtml } from './sheet.js';
import { companyOf } from './trip.js';

const CATEGORY_ICONS = { food: 'food', train: 'train', home: 'home', ticket: 'ticket', bag: 'bag', heart: 'heart', wifi: 'wifi', more: 'dots' };
const euros = n => esc(BudgetView.money(n, 'EUR'));
const LOGO = '<svg class="c-logo" width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.5" fill="none" stroke="currentColor" stroke-width="2.6"/><path d="M19.8 8.2 16 16l-7.8 3.8L12 12z" fill="currentColor"/></svg>';

const bigEuros = n => {
  const { whole, unit } = BudgetView.moneyParts(Math.round(n), 'EUR');
  return `<span class="c-mn">${esc(whole)}<i>${NB}${esc(unit)}</i></span>`;
};
const stackHtml = (groups, total) => `<div class="c-stack" aria-hidden="true">${groups.map(g => `<i class="k-${g.key}" style="width:${(g.amount / total) * 100}%"></i>`).join('')}</div>`;

/**
 * @param {object} deps
 * @param {() => object[]} deps.getTrips     voyages gardés sur l'appareil
 * @param {() => object[]} deps.getDeleted   supprimés depuis moins de 30 jours
 * @param {() => { loading, failed, demo }} deps.getState
 * @param {(id: string) => boolean} deps.hasConflict
 * @param {{ open, create, expense, year, back, account, signUp, undelete, retry }} deps.go
 */
export function createHomeScreen({ getTrips, getDeleted, getState, hasConflict, go }) {
  const home = document.getElementById('home-view');
  const yearView = document.getElementById('year-view');
  let year = null;
  const today = () => getLocalDateTime().date;

  // ---------- Mes voyages ----------

  function render() {
    const now = today();
    const trips = getTrips();
    const { loading, failed, demo } = getState();
    const { first, next, past } = YearView.home(trips, now);
    const colors = YearView.colors(trips);
    const waiting = loading && !trips.length;
    const deleted = getDeleted();

    repaint(home, `
      <header class="c-brand">${LOGO}<h1>CapVoyage</h1>
        ${trips.length ? `<button type="button" class="c-link" id="btn-new-trip" data-act="create" aria-label="Nouveau voyage">${icon('newtrip', 24)}<span>Nouveau</span></button>` : ''}
        <button type="button" class="c-icon-btn" id="btn-account" data-act="account" aria-label="Mon compte">${icon('user', 24)}</button></header>
      ${waiting ? '<div class="c-trip is-loading" aria-busy="true"><span class="sr-only">Chargement de tes voyages</span></div>'
        : failed && !trips.length ? `<div class="c-empty" id="home-failed"><b>Pas de réseau</b>Tes voyages s’afficheront dès la connexion revenue.<button type="button" class="c-btn is-soft" data-act="retry">Réessayer</button></div>`
          : first ? cardHtml(first, colors.get(first.id), now) : emptyHtml(past.length)}
      ${demo && trips.length ? `<div class="c-alert is-calm" id="home-demo"><span>Tes voyages restent sur cet appareil</span><button type="button" class="c-link" data-act="sign-up">Créer mon compte</button></div>` : ''}
      ${next.length ? `<h2 class="c-h2">Ensuite</h2><ul class="c-list">${next.map(t => tripRow(t, colors, now, lowerFirst(TripDates.progress(t, now)))).join('')}</ul>` : ''}
      ${yearHtml(trips, now)}
      ${past.length ? `<h2 class="c-h2">Déjà partis</h2><ul class="c-list">${past.map(t => tripRow(t, colors, now)).join('')}</ul>` : ''}
      ${deleted.length ? `<details class="c-fold" id="home-deleted"><summary>Voyages supprimés<small>${deleted.length}</small></summary><ul class="c-list">${deleted.map(t => rowHtml({
        act: 'undelete', v: t.id, lead: plainDisc('undo'), title: `Récupérer ${t.name}`, small: [`encore ${plural(t.daysLeft, 'jour')}`]
      })).join('')}</ul></details>` : ''}`);

    const foot = document.getElementById('home-foot');
    foot.hidden = waiting;
    foot.innerHTML = first
      ? `<button type="button" class="c-btn" id="btn-home-expense" data-act="expense" data-v="${esc(first.id)}">${icon('plus', 24)}Noter une dépense</button>`
      : `<button type="button" class="c-btn" id="btn-home-create" data-act="create">${icon('newtrip', 24)}Préparer un voyage</button>`;
  }

  const lowerFirst = s => s.charAt(0).toLowerCase() + s.slice(1);

  function cardHtml(trip, color, now) {
    const name = TripDates.nameOf(trip);
    return `<button type="button" class="c-trip tc-${color}" data-act="open" data-v="${esc(trip.id)}">${dialHtml(Places.of(trip))}
      <span class="c-when">${TripDates.progress(trip, now)}</span>
      <span class="c-where ${name.length > 12 ? 'is-long' : ''}">${esc(name)}</span>
      <span class="c-dates">${TripDates.span(trip.startDate, trip.endDate, now)}${esc(companyOf(trip))}</span>
      <span class="c-facts">${hasConflict(trip.id) ? '<span>Modifié sur un autre appareil<b>À choisir</b></span>' : factsHtml(trip, now)}</span></button>`;
  }

  /** En cours : l'argent. Avant le départ : l'avancement. */
  function factsHtml(trip, now) {
    if (trip.startDate > now) {
      const { done, total } = PrepareView.overview(trip, now);
      return total ? `<span>Préparation<b>${done.length} sur ${total}</b></span>` : '<span>Départ<b>Rien à préparer</b></span>';
    }
    const v = BudgetView.overview(trip, now);
    const money = n => esc(BudgetView.money(n, v.currency));
    const label = { left: Split.isOn(trip) || Split.together(trip) ? 'Il vous reste' : 'Il te reste', over: 'Dépassé de', spent: 'Dépensé' }[v.kind];
    const side = v.kind === 'over' ? `sur ${money(v.budget)}` : v.perDay ? `${money(v.perDay)} par jour` : '';
    return `<span>${label}<b>${money(v.amount)}</b></span>${side ? `<span>${side}</span>` : ''}`;
  }

  const emptyHtml = again => `<button type="button" class="c-trip tc-1" data-act="create">${dialHtml(null)}
      <span class="c-where is-long">${again ? 'Où vas-tu ensuite ?' : 'Où pars-tu ?'}</span>
      <span class="c-dates">Quatre questions, et ton voyage est prêt.</span></button>`;

  function tripRow(trip, colors, now, when = '') {
    const spent = when ? 0 : BudgetView.overview(trip, now).spent;
    return rowHtml({
      act: 'open', v: trip.id, lead: thumbHtml(Places.of(trip), colors.get(trip.id)), title: TripDates.nameOf(trip),
      small: [hasConflict(trip.id) ? 'Modifié sur un autre appareil : à choisir' : `${TripDates.span(trip.startDate, trip.endDate, now)}${when ? `, ${when}` : ''}${Split.together(trip) ? `, ${esc(Split.together(trip))}` : ''}`],
      end: spent ? `<span class="c-val">${esc(BudgetView.money(Math.round(spent), trip.baseCurrency))}</span>` : chevron()
    });
  }

  function yearHtml(trips, now) {
    const [latest] = YearView.years(trips, now);
    if (!latest) return '';
    const y = YearView.summary(trips, latest, now);
    return `<h2 class="c-h2">Mon année ${latest}</h2>
      <button type="button" class="c-year" id="btn-year" data-act="year"><span class="c-amount">${bigEuros(y.spent)}</span>
        ${stackHtml(y.groups, y.spent)}<span class="c-leg"><span>${factLine(y)}</span>${icon('right', 20)}</span></button>`;
  }

  const factLine = y => `${plural(y.rows.length, 'voyage')}, ${plural(y.days, 'jour')}, ${euros(y.perDay)} par jour`;

  // ---------- Mon année ----------

  function renderYear() {
    const now = today();
    const trips = getTrips();
    const years = YearView.years(trips, now);
    if (!years.includes(year)) [year] = years;
    if (!year) { go.back(); return; }
    const y = YearView.summary(trips, year, now);
    const colors = YearView.colors(trips);
    repaint(yearView, `
      <header class="c-brand"><button type="button" class="c-icon-btn" data-act="back" aria-label="Mes voyages">${icon('left', 24)}</button><h1>Mon année</h1></header>
      ${years.length > 1 ? `<div class="c-chips" role="group" aria-label="Année">${years.map(n => `<button type="button" class="c-chip" data-act="pick" data-v="${n}" aria-pressed="${n === year}">${n}</button>`).join('')}</div>` : ''}
      <section class="c-head"><h2 class="c-sub c-lead">Dépensé en ${year}</h2><p class="c-amount c-hero" id="year-figure">${bigEuros(y.spent)}</p>
        <p class="c-sub c-lead" id="year-detail">${factLine(y)}</p></section>
      ${stackHtml(y.groups, y.spent)}
      ${y.skipped ? `<p class="c-sub" id="year-skipped">${y.skipped > 1 ? `${y.skipped} dépenses sans taux connu ne sont pas comptées.` : 'Une dépense sans taux connu n’est pas comptée.'}</p>` : ''}
      <ul class="c-list">${y.groups.map(g => rowHtml({
        lead: `<span class="c-disc k-${g.key}">${icon(CATEGORY_ICONS[g.key], 24)}</span>`, title: g.label, small: [`${g.percentage}${NB}%`],
        end: `<span class="c-val">${euros(Math.round(g.amount))}</span>`
      })).join('')}</ul>
      <h2 class="c-h2">Voyages</h2>
      <ul class="c-list">${y.rows.map(r => rowHtml({
        act: 'open', v: r.trip.id, lead: thumbHtml(Places.of(r.trip), colors.get(r.trip.id)), title: TripDates.nameOf(r.trip),
        small: [`${plural(r.days, 'jour')}, ${euros(r.perDay)} par jour${Split.isOn(r.trip) ? ', ta part' : ''}`], end: `<span class="c-val">${euros(Math.round(r.spent))}</span>`
      })).join('')}</ul>`);
    fit(yearView);
  }

  const ACTIONS = {
    open: (id, el) => go.open(id, el.classList.contains('c-trip') ? el : null),
    create: go.create,
    expense: go.expense,
    account: go.account,
    'sign-up': go.signUp,
    undelete: go.undelete,
    retry: go.retry,
    year: () => { year = null; go.year(); },
    pick: v => { year = v; renderYear(); },
    back: go.back
  };
  const onClick = event => { const el = event.target.closest('[data-act]'); if (el) ACTIONS[el.dataset.act]?.(el.dataset.v, el); };
  home.addEventListener('click', onClick);
  yearView.addEventListener('click', onClick);
  document.getElementById('home-foot').addEventListener('click', onClick);

  return { render: () => { render(); fit(home); }, renderYear };
}
