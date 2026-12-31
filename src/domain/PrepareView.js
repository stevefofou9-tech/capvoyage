// ==========================================================================
// CAPVOYAGE - LECTURE DES PRÉPARATIFS (REQ-8.2)
// L'ordre, les échéances et l'alerte. « En cours » et la priorité restent dans les données.
// ==========================================================================

import { TripDates } from './TripDates.js';

const isIso = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const isDone = t => t.status === 'Fait';
const PRIORITY = { Haute: 0, Moyenne: 1, Basse: 2 };
const LEAD_DAYS = { Formalités: 30, Santé: 21, Bagages: 2, Finances: 7 };

const TRANSPORT = /^billets? (de |d.)?(transport|avion|train|bus|bateau)|\btransport\b|\bvols?\b|\bferry\b/i;
const LODGING = /\blogements?\b|\bh[oô]tels?\b|\bappartement\b|\bairbnb\b|\bg[iî]te\b/i;

export class PrepareView {
  /** Le transport et le logement ont un prix : cocher l'un des deux propose de le noter. */
  static priceOf(todo) {
    const title = todo.title || '';
    if (TRANSPORT.test(title)) return 'train';
    return LODGING.test(title) ? 'home' : null;
  }

  /** Échéances d'un voyage qui vient d'être créé. Jamais appelée sur un voyage existant. */
  static withDueDates(todos, startDate) {
    if (!isIso(startDate)) return todos;
    const lead = t => {
      const price = PrepareView.priceOf(t);
      if (price) return price === 'train' ? 45 : 30;
      if (/^réserver les visites/i.test(t.title)) return 14;
      if (/à l.arrivée/i.test(t.title)) return 0;
      return LEAD_DAYS[t.category];
    };
    todos.forEach(t => {
      const days = lead(t);
      if (days !== undefined && !t.dueDate) t.dueDate = TripDates.addDays(startDate, -days);
    });
    return todos;
  }

  /**
   * Échéance à afficher : { text, late } ou null.
   * Une échéance déjà passée à la création du voyage n'est pas un retard : c'est « Dès que possible ».
   */
  static due(trip, todo, today) {
    if (!isIso(todo.dueDate)) return null;
    const created = String(trip.createdAt || '').slice(0, 10);
    if (isIso(created) && todo.dueDate <= created && todo.dueDate < today) return { text: 'Dès que possible', late: false };
    const left = TripDates.gap(today, todo.dueDate);
    if (left < 0) return { text: 'En retard', late: true };
    if (left === 0) return { text: "Aujourd'hui", late: false };
    if (left === 1) return { text: 'Pour demain', late: false };
    const year = todo.dueDate.slice(0, 4) === today.slice(0, 4) ? undefined : 'numeric';
    const date = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long', year }).format(new Date(`${todo.dueDate}T12:00:00Z`));
    return { text: `Avant le ${date.replace(/^1 /, '1er ')}`, late: false };
  }

  /** En retard, puis par échéance, puis sans échéance (priorité haute d'abord). */
  static overview(trip, today) {
    const todos = trip.todos || [];
    const rank = t => {
      const due = PrepareView.due(trip, t, today);
      return due ? (due.late ? '0' : '1') + t.dueDate : `2${PRIORITY[t.priority] ?? 1}`;
    };
    const rest = todos.filter(t => !isDone(t)).map((t, i) => [rank(t), i, t])
      .sort((a, b) => (a[0] === b[0] ? a[1] - b[1] : a[0] < b[0] ? -1 : 1)).map(x => x[2]);
    return { next: rest[0] || null, rest: rest.slice(1), done: todos.filter(isDone), total: todos.length };
  }

  /** Une seule alerte à la fois : la plus urgente des formalités (règles du lot 0). */
  static alert(reminders) {
    const own = reminders.filter(r => r.todoId);
    return own.find(r => r.priority === 'urgent') || own[0] || null;
  }
}
