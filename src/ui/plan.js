// ==========================================================================
// CAPVOYAGE - ÉCRAN PROGRAMME (REQ-8.3)
// Le prochain rendez-vous en grand, puis « Calé » et « Envies ». Le jour est un filtre.
// ==========================================================================

import { ActivityService } from '../domain/ActivityService.js';
import { BudgetView } from '../domain/BudgetView.js';
import { NowService } from '../domain/NowService.js';
import { PlanView } from '../domain/PlanView.js';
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
    if (filter && (filter.tripId !== trip.id || !v.days.some(d => d.date === filter.date))) filter = null;
    const mine = !isReadOnly();
    const shown = PlanView.withCities(trip, v.days
      .filter(d => !filter || d.date === filter.date)
      .map(d => ({ ...d, items: d.items.filter(i => filter || i.id !== v.next?.id) }))
      .filter(d => d.items.length));
    const chips = view.querySelector('.c-chips')?.scrollLeft || 0;

    repaint(view, `
      ${filter ? '' : headHtml(v, phase)}
      ${v.days.length > 1 ? `<div class="c-chips c-days" role="group" aria-label="Filtrer par jour">
        <button type="button" class="c-chip" data-act="filter" data-v="" aria-pressed="${!filter}">Tout le séjour</button>
        ${v.days.map(d => `<button type="button" class="c-chip" data-act="filter" data-v="${d.date}" aria-pressed="${filter?.date === d.date}">${esc(day(d.date, false))}</button>`).join('')}</div>` : ''}
      ${shown.length ? `<h2 class="c-h2" id="plan-set">Calé</h2>${shown.map(groupHtml).join('')}` : ''}
      ${filter ? `<ul class="c-list">${mine ? rowHtml({ act: 'add', v: filter.date, lead: plainDisc('plus'), title: 'Ajouter ce jour-là' }) : ''}</ul>` : `
        ${mine || v.wishes.length ? '<h2 class="c-h2">Envies</h2>' : ''}
        <ul class="c-list">${v.wishes.map(itemHtml).join('')}${mine ? rowHtml({ act: 'add', lead: plainDisc('plus'), title: 'Ajouter une envie' }) : ''}</ul>
        ${v.past.length ? `<details class="c-fold" id="plan-past" ${shown.length || v.wishes.length ? '' : 'open'}><summary>Déjà fait<small>${v.past.reduce((n, d) => n + d.items.length, 0)}</small></summary>${PlanView.withCities(trip, [...v.past].reverse()).map(groupHtml).join('')}</details>` : ''}`}`);
    const row = view.querySelector('.c-chips');
    if (row) row.scrollLeft = chips;
    if (sheet.isOpen) drawSheet();
  }

  function headHtml(v, phase) {
    if (!v.next) {
      const [title, text] = phase === 'after' ? ['Voyage terminé', 'Tout ce que tu as fait est plus bas.'] : ['Rien de calé', 'Note tes envies, tu verras sur place.'];
      return `<section class="c-next"><h2 class="c-h1" id="next-plan">${title}</h2>${isReadOnly() ? '' : `<p class="c-sub">${text}</p>`}</section>`;
    }
    const n = v.next;
    const soon = v.inMinutes !== null ? `, ${v.inMinutes <= 0 ? 'maintenant' : `dans ${NowService.formatDuration(v.inMinutes)}`}` : '';
    const details = [n.location, n.people.length ? `avec ${n.people.join(', ')}` : ''].filter(Boolean).join(', ');
    const body = `<span class="c-main"><span class="c-sub">${esc(when(n))}<b>${soon}</b></span><span class="c-h1" id="next-plan">${esc(n.title)}</span>
      ${details ? `<span class="c-sub">${esc(details)}</span>` : ''}</span>`;
    return `<section class="c-next"><h2 class="sr-only">Prochain rendez-vous</h2>${isReadOnly() ? `<div class="c-row">${body}</div>`
      : `<button type="button" class="c-row" data-act="open" data-v="${esc(n.id)}">${body}${chevron()}</button>`}</section>`;
  }

  const groupHtml = d => `<h3 class="c-h2 c-day">${esc(day(d.date))}${d.city ? `<small>${esc(d.city)}</small>` : ''}</h3><ul class="c-list">${d.items.map(itemHtml).join('')}</ul>`;

  function itemHtml(item) {
    const line = [item.time, item.location, item.people.length ? `avec ${item.people.join(', ')}` : ''].filter(Boolean).join(', ');
    return rowHtml({
      act: isReadOnly() ? null : 'open', v: item.id, lead: plainDisc(item.date ? 'pin' : 'bulb'), title: item.title,
      small: [esc(line || (item.date ? '' : 'Quand tu veux')), esc(item.notes)], end: isReadOnly() ? '' : chevron()
    });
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

  const ACTIONS = {
    open,
    filter: date => {
      filter = date ? { tripId: getTrip().id, date } : null;
      render();
    },
    add: date => askText({ title: date ? 'Quoi, ce jour-là ?' : 'Une envie ?', placeholder: 'Ex. voir le coucher du soleil', ideas: IDEAS, submit: 'Ajouter', onDone: title => add(title, date) })
  };
  view.addEventListener('click', event => {
    const el = event.target.closest('[data-act]');
    if (!el || !getTrip() || (isReadOnly() && el.dataset.act !== 'filter')) return;
    ACTIONS[el.dataset.act]?.(el.dataset.v);
  });

  return { render };
}
