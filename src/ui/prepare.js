// ==========================================================================
// CAPVOYAGE - ÉCRAN PRÉPARER (REQ-8.2)
// La prochaine chose à faire en grand, puis la liste. Le rond coche, le texte ouvre la tâche.
// ==========================================================================

import { BudgetView } from '../domain/BudgetView.js';
import { NowService } from '../domain/NowService.js';
import { PrepareView } from '../domain/PrepareView.js';
import { ReminderService } from '../domain/ReminderService.js';
import { TodoService } from '../domain/TodoService.js';
import { Places } from '../domain/Places.js';
import { coverHtml } from './dial.js';
import { icon } from './icons.js';
import { askDate, askText, buzz, chevron, createSheet, esc, plainDisc, repaint, rowHtml } from './sheet.js';

const SEGMENTS = 24; // au-delà, un trait par tâche deviendrait illisible
const IDEAS = ['Adaptateur', 'Billets imprimés', 'Clés au voisin'];

/**
 * @param {object} deps
 * @param {(fn: (trip: object) => void) => void} deps.change  modifie le voyage, enregistre et redessine
 * @param {(text: string, undo: Function, more?: object[]) => void} deps.undoable  message avec « Annuler »
 * @param {(entry: { label: string, category: string }) => void} deps.notePrice  ouvre la saisie d'une dépense, déjà nommée
 * @param {() => string[]} deps.getPassports
 * @param {object} deps.split  invitation : voir split.js
 */
export function createPrepareScreen({ getTrip, isReadOnly, change, undoable, notePrice, getPassports, split }) {
  const view = document.getElementById('prepare-view');
  let openId = null;   // tâche dont la feuille est ouverte

  const now = () => NowService.getCurrentDay(getTrip(), new Date());

  function render() {
    const trip = getTrip();
    if (!trip) return;
    const { todayStr: today, phase } = now();
    const { next, rest, done, total } = PrepareView.overview(trip, today);
    const mine = !isReadOnly();
    const row = t => rowFor(trip, t, today);

    repaint(view, `
      ${coverHtml(Places.of(trip), headHtml(trip, next, today, phase, total) + meterHtml(done.length, total))}
      <div class="c-paper">
      ${mine ? alertHtml(trip, today) : ''}
      ${rest.length ? '<h2 class="c-h2">Ensuite</h2>' : ''}
      <ul class="c-list">${rest.map(row).join('')}
        ${mine ? rowHtml({ act: 'add', lead: plainDisc('plus'), title: 'Ajouter une tâche' }) : ''}</ul>
      ${done.length ? `<h2 class="c-h2">Fait</h2><ul class="c-list">${done.map(row).join('')}</ul>` : ''}${split.prepareHintHtml(trip)}</div>`);
    if (sheet.isOpen) drawSheet();
  }

  function meterHtml(done, total) {
    if (!total) return '';
    const cells = Math.min(total, SEGMENTS);
    const on = Math.floor((done / total) * cells);
    return `<div class="c-meter" aria-hidden="true">${Array.from({ length: cells }, (_, i) => `<i ${i < on ? 'class="is-on"' : ''}></i>`).join('')}</div>
      <p class="c-sub" id="prepare-count">${done} sur ${total} prêt${done > 1 ? 's' : ''}</p>`;
  }

  /** Une seule alerte, sans action à deviner : la tâche concernée est dans la liste. */
  function alertHtml(trip, today) {
    const alert = PrepareView.alert(ReminderService.getPreTripReminders(trip, today, { passports: getPassports() }));
    if (!alert) return '';
    return `<div class="c-alert ${alert.priority === 'urgent' ? 'is-neg' : ''}" id="prepare-alert" role="status">${icon('alert', 24)}
      <span><b>${esc(alert.title)}</b> ${esc(alert.message)}</span></div>`;
  }

  function headHtml(trip, next, today, phase, total) {
    if (!next) {
      const text = !total ? 'Aucune tâche pour ce voyage.' : phase === 'before' ? 'Rien à faire avant le départ.' : 'Il ne reste rien à faire.';
      return `<section class="c-next"><h2 class="c-big" id="next-todo">${total ? 'Tout est prêt' : 'Rien à préparer'}</h2><p class="c-sub">${text}</p></section>`;
    }
    const due = PrepareView.due(trip, next, today);
    return `<section class="c-next"><p class="c-sub ${due?.late ? 'is-strong' : ''}">${due ? due.text : 'À faire'}</p>
      <h2 class="c-big" id="next-todo">${isReadOnly() ? esc(next.title) : `<button type="button" data-act="open" data-v="${esc(next.id)}"><span class="c-main">${esc(next.title)}</span>${chevron()}</button>`}</h2>
      ${next.notes ? `<p class="c-sub">${esc(next.notes)}</p>` : ''}
      ${isReadOnly() ? '' : `<button type="button" class="c-btn is-white" id="btn-next-done" data-act="done" data-v="${esc(next.id)}">${icon('check', 24)}C'est fait</button>`}</section>`;
  }

  function rowFor(trip, todo, today) {
    const done = todo.status === 'Fait';
    const due = done ? null : PrepareView.due(trip, todo, today);
    const small = [due ? `<span class="${due.late ? 'is-late' : ''}">${due.text}</span>` : '', esc(todo.notes || '')];
    const check = `<span class="c-check ${done ? 'is-on' : ''}">${icon('check', 20)}</span>`;
    if (isReadOnly()) return rowHtml({ lead: check, title: todo.title, small });
    // Deux zones : le rond coche, le texte ouvre la tâche
    return `<li class="c-task ${done ? 'is-done' : ''}"><button type="button" class="c-tick" data-act="toggle" data-v="${esc(todo.id)}" aria-pressed="${done}" aria-label="Fait : ${esc(todo.title)}">${check}</button>
      <button type="button" class="c-row" data-act="open" data-v="${esc(todo.id)}"><span class="c-main"><b>${esc(todo.title)}</b>${small.filter(Boolean).map(t => `<small>${t}</small>`).join('')}</span>${chevron()}</button></li>`;
  }

  // ---------- Feuille d'une tâche (REQ-8.14) ----------

  const findTodo = (trip, id) => (trip?.todos || []).find(t => t.id === id);

  const sheet = createSheet({ id: 'dialog-todo', actions: { due: () => askDue(openId), note: () => edit('notes'), rename: () => edit('title'), remove: () => remove(openId) } });

  function open(id) {
    openId = id;
    drawSheet(true);
  }

  function drawSheet(opening = false) {
    const trip = getTrip();
    const todo = findTodo(trip, openId);
    if (!todo) { sheet.close(); return; }
    const { todayStr: today } = now();
    const due = todo.status === 'Fait' ? null : PrepareView.due(trip, todo, today);
    const when = due?.text || (todo.dueDate ? BudgetView.dayLabel(todo.dueDate, today, true) : 'Sans échéance');
    const row = (act, name, title, value) => rowHtml({ act, lead: plainDisc(name), title, small: [esc(value)], end: chevron() });
    sheet[opening ? 'open' : 'draw'](`
      <h2 class="c-title">${esc(todo.title)}</h2>
      <ul class="c-list">
        ${row('due', 'calendar', 'Échéance', when)}
        ${row('note', 'pencil', 'Note', todo.notes || 'Facultative')}
        ${row('rename', 'checklist', 'Nom', todo.title)}
      </ul>
      <button type="button" class="c-btn is-danger" data-act="remove">${icon('trash', 24)}Retirer</button>`, todo.title);
  }

  /** Change une tâche ; « Annuler » rend les valeurs d'avant. */
  function update(id, values) {
    const { title, notes, dueDate } = findTodo(getTrip(), id);
    const before = { title, notes: notes || '', dueDate: dueDate || null };
    change(trip => TodoService.updateTodo(trip.todos, id, values));
    undoable('Modifié', trip => { if (findTodo(trip, id)) TodoService.updateTodo(trip.todos, id, before); });
  }

  function edit(field) {
    const id = openId;
    const value = findTodo(getTrip(), id)[field] || '';
    const long = field === 'notes';
    askText({
      title: long ? 'Une note ?' : 'Quel nom ?', placeholder: long ? 'Ce qu’il faut savoir' : '', long, value, optional: long,
      onDone: text => { if (text !== value.trim()) update(id, { [field]: text }); }
    });
  }

  function askDue(id) {
    const trip = getTrip();
    const { todayStr: today } = now();
    const from = findTodo(trip, id).dueDate || null;
    askDate({
      title: 'Pour quand ?', from, none: 'Sans échéance', stay: [trip.startDate, trip.endDate],
      min: today, max: trip.endDate >= today ? trip.endDate : undefined, today, opensOn: today,
      onDone: date => { if (date !== from) update(id, { dueDate: date }); }
    });
  }

  function toggle(id) {
    const todo = getTrip().todos.find(t => t.id === id);
    if (!todo) return;
    const before = todo.status; // « En cours » revient tel quel si on annule
    const back = trip => { const t = trip.todos.find(x => x.id === id); if (t) t.status = before; };
    buzz();
    change(trip => TodoService.toggleDone(trip.todos, id));
    if (todo.status !== 'Fait') return undoable('À refaire', back);
    const category = PrepareView.priceOf(todo);
    undoable('Fait', back, category ? [{ label: 'Noter le prix', run: () => notePrice({ label: todo.title, category }) }] : []);
  }

  function remove(id) {
    const index = getTrip().todos.findIndex(t => t.id === id);
    if (index === -1) return;
    const todo = getTrip().todos[index];
    openId = null;
    sheet.close();
    change(trip => TodoService.deleteTodo(trip.todos, id));
    undoable('Tâche retirée', trip => { if (!trip.todos.some(t => t.id === id)) trip.todos.splice(index, 0, todo); });
  }

  function add(title) {
    let created;
    change(trip => { trip.todos ||= []; created = TodoService.addTodo(trip.todos, { title }); });
    undoable('Tâche ajoutée', trip => { trip.todos = trip.todos.filter(t => t.id !== created.id); });
  }

  const ACTIONS = {
    done: toggle,
    toggle,
    open,
    invite: () => split.invite(),
    'invite-hide': () => split.hide('invite'),
    add: () => askText({ title: 'Quoi de plus ?', placeholder: 'Ex. garder le chat', ideas: IDEAS, submit: 'Ajouter', onDone: add })
  };
  view.addEventListener('click', event => {
    const el = event.target.closest('[data-act]');
    if (el && getTrip() && !isReadOnly()) ACTIONS[el.dataset.act]?.(el.dataset.v);
  });

  return { render };
}
