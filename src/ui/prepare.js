// ==========================================================================
// CAPVOYAGE - ÉCRAN PRÉPARER (REQ-8.2)
// La prochaine chose à faire en grand, puis la liste. Toucher coche.
// ==========================================================================

import { NowService } from '../domain/NowService.js';
import { PrepareView } from '../domain/PrepareView.js';
import { ReminderService } from '../domain/ReminderService.js';
import { TodoService } from '../domain/TodoService.js';
import { Places } from '../domain/Places.js';
import { coverHtml } from './dial.js';
import { icon } from './icons.js';
import { askText, buzz, esc, plainDisc, repaint, rowHtml } from './sheet.js';

const SEGMENTS = 24; // au-delà, un trait par tâche deviendrait illisible
const IDEAS = ['Adaptateur', 'Billets imprimés', 'Clés au voisin'];

/**
 * @param {object} deps
 * @param {(fn: (trip: object) => void) => void} deps.change  modifie le voyage, enregistre et redessine
 * @param {(text: string, undo: Function, more?: object[]) => void} deps.undoable  message avec « Annuler »
 * @param {(entry: { label: string, category: string }) => void} deps.notePrice  ouvre la saisie d'une dépense, déjà nommée
 * @param {() => string[]} deps.getPassports
 */
export function createPrepareScreen({ getTrip, isReadOnly, change, undoable, notePrice, getPassports }) {
  const view = document.getElementById('prepare-view');
  let removing = null; // voyage dont on retire des tâches

  const now = () => NowService.getCurrentDay(getTrip(), new Date());

  function render() {
    const trip = getTrip();
    if (!trip) return;
    const { todayStr: today, phase } = now();
    const { next, rest, done, total } = PrepareView.overview(trip, today);
    const mine = !isReadOnly();
    const editing = mine && removing === trip.id && total > 0;
    const row = t => rowFor(trip, t, today, editing);
    const waiting = editing ? [next, ...rest].filter(Boolean) : rest;

    repaint(view, `
      ${coverHtml(Places.of(trip), headHtml(trip, next, today, phase, total) + meterHtml(done.length, total))}
      <div class="c-paper">
      ${mine ? alertHtml(trip, today) : ''}
      ${waiting.length ? `<h2 class="c-h2">${editing ? 'Retirer des tâches' : 'Ensuite'}</h2>` : ''}
      <ul class="c-list">${waiting.map(row).join('')}
        ${mine && !editing ? rowHtml({ act: 'add', lead: plainDisc('plus'), title: 'Ajouter une tâche' }) : ''}</ul>
      ${done.length ? `<h2 class="c-h2">Fait</h2><ul class="c-list">${done.map(row).join('')}</ul>` : ''}
      ${mine && total ? `<button type="button" class="c-link" data-act="toggle-remove">${editing ? 'Terminé' : 'Retirer des tâches'}</button>` : ''}</div>`);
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
      <h2 class="c-big" id="next-todo">${esc(next.title)}</h2>
      ${next.notes ? `<p class="c-sub">${esc(next.notes)}</p>` : ''}
      ${isReadOnly() ? '' : `<button type="button" class="c-btn is-white" id="btn-next-done" data-act="done" data-v="${esc(next.id)}">${icon('check', 24)}C'est fait</button>`}</section>`;
  }

  function rowFor(trip, todo, today, editing) {
    const done = todo.status === 'Fait';
    const due = done ? null : PrepareView.due(trip, todo, today);
    const small = [due ? `<span class="${due.late ? 'is-late' : ''}">${due.text}</span>` : '', esc(todo.notes || '')];
    if (editing) return rowHtml({ act: 'remove', v: todo.id, lead: plainDisc('trash'), title: todo.title, attrs: `aria-label="Retirer : ${esc(todo.title)}"` });
    const check = `<span class="c-check">${icon('check', 20)}</span>`;
    if (isReadOnly()) return rowHtml({ lead: `<span class="c-check ${done ? 'is-on' : ''}">${icon('check', 20)}</span>`, title: todo.title, small });
    return rowHtml({ act: 'toggle', v: todo.id, lead: check, title: todo.title, small, attrs: `aria-pressed="${done}"` });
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
    remove,
    add: () => askText({ title: 'Quoi de plus ?', placeholder: 'Ex. garder le chat', ideas: IDEAS, submit: 'Ajouter', onDone: add }),
    'toggle-remove': () => { removing = removing ? null : getTrip().id; render(); }
  };
  view.addEventListener('click', event => {
    const el = event.target.closest('[data-act]');
    if (el && getTrip() && !isReadOnly()) ACTIONS[el.dataset.act]?.(el.dataset.v);
  });

  return { render };
}
