import { DestinationRules } from './DestinationRules.js';

// Titres donnés à toutes les destinations avant la v2.3 : ces tâches n'ont pas de `key`
const LEGACY_TITLES = {
  entree: 'Demande et obtention du Visa',
  'fievre-jaune': 'Vaccin Fièvre Jaune (carnet jaune obligatoire)'
};
const isProposed = (todo, key) => todo.key === key || (!todo.key && todo.title === LEGACY_TITLES[key]);
const BANK_CARD = /\b(carte|cb)\b.*visa|visa (premier|gold|platinum|infinite)/i;

export class ReminderService {
  /**
   * Calcule le nombre de jours restants avant une date cible
   */
  static getDaysDifference(targetDateStr, fromDateStr = null) {
    const from = fromDateStr ? new Date(fromDateStr) : new Date();
    const target = new Date(targetDateStr);

    // Normalisation aux minuits
    const fromMidnight = new Date(from.getFullYear(), from.getMonth(), from.getDate());
    const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate());

    const diffMs = targetMidnight.getTime() - fromMidnight.getTime();
    return Math.round(diffMs / (1000 * 60 * 60 * 24));
  }

  /**
   * Génère les rappels d'échéances pré-voyage (REQ-4.4).
   * Une tâche proposée par l'application n'alerte que si la destination l'exige ; une tâche écrite
   * par l'utilisateur alerte toujours.
   */
  static getPreTripReminders(trip, referenceDateStr = null, { passports = [] } = {}) {
    const alerts = [];
    if (!trip || !trip.startDate || !trip.todos) return alerts;

    const daysUntilDeparture = ReminderService.getDaysDifference(trip.startDate, referenceDateStr);

    // 1. Alertes d'échéances avant le départ
    if (daysUntilDeparture > 0) {
      const days = trip.endDate ? ReminderService.getDaysDifference(trip.endDate, trip.startDate) + 1 : 0;
      const rules = DestinationRules.getRules(trip.country, { days, passports });
      const undone = trip.todos.filter(t => t.status !== 'Fait');
      const departure = `(Départ dans ${daysUntilDeparture} j)`;

      // Formalité d'entrée : visa, autorisation ou conditions à vérifier
      const kind = rules.entry.kind;
      const entryTodo = (kind !== 'libre' && undone.find(t => isProposed(t, 'entree'))) || null;
      const ownVisaTodo = undone.find(t => !isProposed(t, 'entree') && !t.key && /visa/i.test(t.title) && !BANK_CARD.test(t.title));
      if ((entryTodo || ownVisaTodo) && daysUntilDeparture <= 20) {
        let title = `Démarche Visa en attente ${departure}`;
        let message = 'La demande de visa est à finaliser au plus vite.';
        if (entryTodo && kind === 'autorisation') {
          title = `Autorisation ${rules.entry.name} à demander ${departure}`;
          message = 'Elle est à obtenir avant le départ.';
        } else if (entryTodo && kind === 'verifier') {
          title = `Conditions d’entrée à vérifier ${departure}`;
          message = 'Passeport, visa, vaccins : voir diplomatie.gouv.fr.';
        }
        alerts.push({
          id: 'rem-visa',
          type: 'todo',
          priority: daysUntilDeparture <= 7 ? 'urgent' : 'warning',
          level: daysUntilDeparture <= 7 ? 'URGENT' : 'WARNING',
          title,
          message,
          todoId: (entryTodo || ownVisaTodo).id
        });
      }

      // Vaccin contre la fièvre jaune
      const vaccineTodo = (rules.yellowFever === 'exigee' && undone.find(t => isProposed(t, 'fievre-jaune'))) || null;
      const ownVaccineTodo = undone.find(t => !isProposed(t, 'fievre-jaune') && !t.key && t.title.toLowerCase().includes('fièvre jaune'));
      if ((vaccineTodo || ownVaccineTodo) && daysUntilDeparture <= 15) {
        alerts.push({
          id: 'rem-vaccin',
          type: 'todo',
          priority: 'urgent',
          level: 'URGENT',
          title: `Vaccin Fièvre Jaune ${vaccineTodo ? 'obligatoire' : 'en attente'} ${departure}`,
          message: 'À faire au plus tard 10 jours avant l’arrivée : le certificat ne compte qu’après ce délai.',
          todoId: (vaccineTodo || ownVaccineTodo).id
        });
      }

      // Alerte Valise / Pharmacie à l'approche du départ
      if (daysUntilDeparture <= 3) {
        const undoneTodos = trip.todos.filter(t => t.status !== 'Fait');
        if (undoneTodos.length > 0) {
          alerts.push({
            id: 'rem-last-days',
            type: 'todo',
            priority: 'warning',
            level: 'WARNING',
            title: `Départ dans ${daysUntilDeparture} jour(s) !`,
            message: `Il vous reste ${undoneTodos.length} préparatif(s) à finaliser avant de boucler les valises.`,
            todoId: null
          });
        }
      }
    }

    return alerts;
  }
}
