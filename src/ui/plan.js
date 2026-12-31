// ==========================================================================
// CAPVOYAGE - ÉCRAN PROGRAMME (REQ-8.3)
// Le prochain rendez-vous en grand, puis « Calé » et « Envies ». Le jour est un filtre.
// ==========================================================================

import { ActivityService } from '../domain/ActivityService.js';
import { BudgetView } from '../domain/BudgetView.js';
import { NowService } from '../domain/NowService.js';
import { PlanView } from '../domain/PlanView.js';
import { Places } from '../domain/Places.js';
import { coverHtml } from './dial.js';
import { icon } from './icons.js';
import { askDate, askHour, askText, chevron, createSheet, esc, plainDisc, repaint, rowHtml } from './sheet.js';

const IDEAS = ['Restaurant', 'Visite', 'Plage', 'Balade'];
const lowerFirst = s => s.charAt(0).toLowerCase() + s.slice(1);

/**
 * @param {object} deps  getTrip, isReadOnly, change, undoable : voir prepare.js
 * @param {(contactId: string) => void} deps.openContact  fiche d'une personne liée à l'activité
 */
export function createPlanScreen({ getTrip, isReadOnly, change, undoable, openContact }) {
  const view = document.getElementById('plan-view');
  let filter = null;    // { tripId, date }
  let openId = null;    // activité dont la feuille est ouverte

  const now = () => NowService.getCurrentDay(getTrip(), new Date());
  const day = (iso, long = true) => BudgetView.dayLabel(iso, now().todayStr, long);
  const dayOf = (trip, iso) => trip.days.find(d => d.date === iso);
  const when = item => (item.date ? `${day(item.date)}${item.at !== null ? ` à ${item.time}` : item.time ? `, ${lowerFirst(item.time)}` : ''}` : 'Quand tu veux');

  function render() {
    const trip = getTrip();
    if (!trip) return;
    const { todayStr, minutes, phase } = now();
    const v = PlanView.overview(trip, todayStr, minutes);
    if (filter && (filter.tripId !== trip.id || !dayOf(trip, filter.date))) filter = null;
    const mine = !isReadOnly();
    const only = filter && dayOf(trip, filter.date);
    const shown = only ? [{ date: only.date, city: only.city, items: PlanView.dayItems(trip, only) }] : PlanView.withCities(trip, v.days);
    const isPast = item => item.done || item.date < todayStr || (item.date === todayStr && item.at !== null && item.at < minutes);
    const group = d => groupHtml(d, isPast);
    const known = view.dataset.trip === trip.id;
    const scroll = view.querySelector('.c-days')?.scrollLeft || 0;

    repaint(view, `
      ${coverHtml(Places.of(trip), headHtml(v, phase))}
      <div class="c-paper">
      ${daysHtml(trip, todayStr)}
      ${shown.length ? `<h2 class="sr-only" id="plan-set">Calé</h2>${shown.map(group).join('')}` : ''}
      ${filter ? `<ul class="c-list">${mine ? rowHtml({ act: 'add', v: filter.date, lead: plainDisc('plus'), title: 'Ajouter ce jour-là' }) : ''}</ul>` : `
        ${mine || v.wishes.length ? '<h2 class="c-h2">Envies</h2>' : ''}
        ${wishesHtml(v.wishes, mine)}
        ${v.past.length ? `<details class="c-fold" id="plan-past" ${shown.length || v.wishes.length ? '' : 'open'}><summary>Déjà fait<small>${v.past.reduce((n, d) => n + d.items.length, 0)}</small></summary>${PlanView.withCities(trip, [...v.past].reverse()).map(group).join('')}</details>` : ''}`}</div>`);
    const strip = view.querySelector('.c-days');
    if (strip) strip.scrollLeft = scroll;
    if (strip && !known && strip.clientWidth) { view.dataset.trip = trip.id; showToday(strip, todayStr); }
    if (sheet.isOpen) drawSheet();
  }

  /** Tout le séjour en une ligne. Un point : quelque chose est prévu. */
  function daysHtml(trip, today) {
    if (trip.days.length < 2) return '';
    const weekday = iso => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', weekday: 'short' }).format(new Date(`${iso}T12:00:00Z`));
    return `<div class="c-days" role="group" aria-label="Filtrer par jour">
      <button type="button" data-act="filter" data-v="" aria-pressed="${!filter}"><b>Tout</b></button>
      ${trip.days.map(d => `<button type="button" data-act="filter" data-v="${d.date}" aria-pressed="${filter?.date === d.date}" aria-label="${esc(day(d.date))}"
        class="${PlanView.dayItems(trip, d).length ? 'has-items' : ''} ${d.date === today ? 'is-now' : ''}">${weekday(d.date)}<b>${Number(d.date.slice(8))}</b><i></i></button>`).join('')}</div>`;
  }

  function showToday(strip, today) {
    const el = strip.querySelector(`[data-v="${today}"]`);
    if (el) strip.scrollLeft = el.offsetLeft - strip.offsetLeft - strip.clientWidth / 3;
  }

  function wishesHtml(wishes, mine) {
    // En lecture seule, rien ne s'ouvre : le lieu et la note s'écrivent donc ici
    if (!mine) return `<ul class="c-list">${wishes.map(w => rowHtml({ lead: plainDisc('bulb'), title: w.title, small: [esc(w.location), esc(w.notes)] })).join('')}</ul>`;
    return `<div class="c-chips is-wrap c-wishes">${wishes.map(w => `<button type="button" class="c-chip" data-act="open" data-v="${esc(w.id)}">${esc(w.title)}</button>`).join('')}
      <button type="button" class="c-chip is-add" data-act="add" data-v="">${icon('plus', 20)}Ajouter une envie</button></div>`;
  }

  function headHtml(v, phase) {
    if (!v.next) {
      const [title, text] = phase === 'after' ? ['Voyage terminé', 'Tout ce que tu as fait est plus bas.'] : ['Rien de calé', 'Note tes envies, tu verras sur place.'];
      return `<section class="c-next"><h2 class="c-big" id="next-plan">${title}</h2>${isReadOnly() ? '' : `<p class="c-sub">${text}</p>`}</section>`;
    }
    const n = v.next;
    const soon = v.inMinutes !== null ? `, ${v.inMinutes <= 0 ? 'maintenant' : `dans ${NowService.formatDuration(v.inMinutes)}`.replaceAll(' ', '\u00a0')}` : '';
    const details = [n.location, n.people.length ? `avec ${n.people.join(', ')}` : ''].filter(Boolean).join(', ');
    const body = `<span class="c-main"><span class="c-sub">${esc(when(n))}<b>${soon}</b></span><span class="c-big" id="next-plan">${esc(n.title)}</span>
      ${details ? `<span class="c-sub">${esc(details)}</span>` : ''}</span>`;
    return `<section class="c-next"><h2 class="sr-only">Prochain rendez-vous</h2>${isReadOnly() ? `<div class="c-row">${body}</div>`
      : `<button type="button" class="c-row" data-act="open" data-v="${esc(n.id)}">${body}${chevron()}</button>`}</section>`;
  }

  const groupHtml = (d, isPast) => `<h3 class="c-h2 c-day">${esc(day(d.date))}${d.city ? `<small>${esc(d.city)}</small>` : ''}</h3>
    ${d.items.length ? `<ul class="c-line">${d.items.map(i => itemHtml(i, isPast(i))).join('')}</ul>` : '<p class="c-sub">Rien de prévu.</p>'}`;

  /** Le fil de la journée : l'heure, le point, ce qu'on fait. */
  function itemHtml(item, past) {
    const line = [item.location, item.people.length ? `avec ${item.people.join(', ')}` : ''].filter(Boolean).join(', ');
    const body = `<span class="c-time">${esc(item.time)}</span><span class="c-dot"></span>
      <span class="c-main"><b>${esc(item.title)}</b>${[line, item.notes].filter(Boolean).map(s => `<small>${esc(s)}</small>`).join('')}</span>`;
    const cls = `c-stop ${past ? 'is-past' : ''}`;
    return isReadOnly() ? `<li><div class="${cls}">${body}</div></li>`
      : `<li><button type="button" class="${cls}" data-act="open" data-v="${esc(item.id)}">${body}</button></li>`;
  }

  // ---------- Feuille d'une activité ----------

  const sheet = createSheet({
    id: 'dialog-item',
    actions: {
      day: () => askDay(openId),
      hour: () => askTime(openId),
      place: () => edit('location', 'Où ?', 'Une adresse, un quartier'),
      note: () => edit('notes', 'Une note ?', 'Ce qu’il faut savoir', true),
      rename: () => edit('title', 'Quel nom ?', ''),
      contact: v => openContact(v),
      remove: () => remove(openId)
    }
  });

  function open(id) {
    openId = id;
    drawSheet(true);
  }

  function drawSheet(opening = false) {
    const trip = getTrip();
    const item = trip && PlanView.find(trip, openId);
    if (!item) { sheet.close(); return; }
    const people = (ActivityService.findActivity(trip, openId).activity.contactIds || []).map(id => (trip.contacts || []).find(c => c.id === id)).filter(Boolean);
    const row = (act, name, title, value, v = '') => rowHtml({ act, v, lead: plainDisc(name), title, small: [esc(value)], end: chevron() });
    sheet[opening ? 'open' : 'draw'](`
      <h2 class="c-title">${esc(item.title)}</h2>
      <ul class="c-list">
        ${row('day', 'calendar', 'Jour', item.date ? day(item.date) : 'Quand tu veux')}
        ${item.date ? row('hour', 'clock', 'Heure', item.time || 'Sans heure') : ''}
        ${row('place', 'pin', 'Lieu', item.location || 'Facultatif')}
        ${row('note', 'pencil', 'Note', item.notes || 'Facultative')}
        ${people.map(p => row('contact', 'user', p.name, p.phone || p.relationship, p.id)).join('')}
        ${row('rename', 'checklist', 'Nom', item.title)}
      </ul>
      <button type="button" class="c-btn is-danger" data-act="remove">${icon('trash', 24)}Retirer</button>`, item.title);
  }

  /** Change une activité, avec de quoi revenir exactement en arrière. */
  function update(id, text, fn, more) {
    const { activity } = ActivityService.findActivity(getTrip(), id);
    const before = JSON.parse(JSON.stringify(activity));
    const position = ActivityService.locateActivity(getTrip(), id);
    change(fn);
    undoable(text, trip => {
      if (ActivityService.findActivity(trip, id)) ActivityService.deleteActivity(trip, id);
      ActivityService.restoreActivity(trip, before, position);
    }, more);
  }

  function edit(field, title, placeholder, long = false) {
    const id = openId;
    const { activity } = ActivityService.findActivity(getTrip(), id);
    askText({
      title, placeholder, long, value: activity[field] || '', optional: field !== 'title',
      onDone: value => { if (value !== (activity[field] || '').trim()) update(id, 'Modifié', trip => ActivityService.updateActivity(trip, id, { [field]: value })); }
    });
  }

  function askDay(id) {
    const trip = getTrip();
    const { todayStr, phase } = now();
    const item = PlanView.find(trip, id);
    askDate({
      title: 'Quel jour ?', from: item.date, none: 'Quand tu veux', stay: [trip.startDate, trip.endDate], min: trip.startDate, max: trip.endDate,
      today: todayStr, opensOn: phase === 'during' ? todayStr : trip.startDate,
      onDone: date => {
        if (date === item.date) return;
        update(id, date ? day(date) : 'Quand tu veux', t => (date ? ActivityService.moveActivity(t, id, dayOf(t, date).id) : ActivityService.unplaceActivity(t, id)),
          date && !item.time ? [{ label: "Ajouter l'heure", run: () => askTime(id) }] : []);
      }
    });
  }

  function askTime(id) {
    const item = PlanView.find(getTrip(), id);
    if (!item) return;
    askHour({
      title: 'À quelle heure ?', minutes: item.at,
      onDone: time => { if (time !== item.time) update(id, time ? `${item.title} à ${time}` : 'Sans heure', trip => ActivityService.updateActivity(trip, id, { time })); }
    });
  }

  function remove(id) {
    const position = ActivityService.locateActivity(getTrip(), id);
    let deleted;
    openId = null;
    sheet.close();
    change(trip => { deleted = ActivityService.deleteActivity(trip, id); });
    undoable('Retiré du programme', trip => ActivityService.restoreActivity(trip, deleted, position));
  }

  function add(title, date) {
    let created;
    change(trip => { created = ActivityService.addActivity(trip, { title, dayId: date ? dayOf(trip, date).id : null }); });
    const { id } = created;
    undoable(date ? `Ajouté, ${lowerFirst(day(date))}` : 'Envie notée', trip => { if (ActivityService.findActivity(trip, id)) ActivityService.deleteActivity(trip, id); },
      [date ? { label: "Ajouter l'heure", run: () => askTime(id) } : { label: 'Choisir un jour', run: () => askDay(id) }]);
  }

  /** Une envie touchée dans « Ajouter ce jour-là » prend ce jour. */
  function place(id, date) {
    const item = PlanView.find(getTrip(), id);
    if (!item) return;
    update(id, `Ajouté, ${lowerFirst(day(date))}`, t => ActivityService.moveActivity(t, id, dayOf(t, date).id),
      item.time ? [] : [{ label: "Ajouter l'heure", run: () => askTime(id) }]);
  }

  function askNew(date) {
    const trip = getTrip();
    const { todayStr, minutes } = now();
    const wishes = date ? PlanView.overview(trip, todayStr, minutes).wishes : [];
    askText({
      title: date ? 'Quoi, ce jour-là ?' : 'Une envie ?', submit: 'Ajouter', onDone: title => add(title, date),
      picks: wishes.map(w => ({ v: w.id, label: w.title })), onPick: id => place(id, date),
      placeholder: wishes.length ? 'Autre chose' : 'Ex. voir le coucher du soleil', ideas: wishes.length ? [] : IDEAS
    });
  }

  const ACTIONS = {
    open,
    filter: date => {
      filter = date && date !== filter?.date ? { tripId: getTrip().id, date } : null;
      render();
    },
    add: askNew
  };
  view.addEventListener('click', event => {
    const el = event.target.closest('[data-act]');
    if (!el || !getTrip() || (isReadOnly() && el.dataset.act !== 'filter')) return;
    ACTIONS[el.dataset.act]?.(el.dataset.v);
  });

  return { render };
}
