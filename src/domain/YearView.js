// ==========================================================================
// CAPVOYAGE - ACCUEIL ET MON ANNÉE (REQ-8.5, REQ-8.6)
// L'ordre des voyages et ce que coûte une année, sans écran ni horloge cachée.
// ==========================================================================

import { BudgetView } from './BudgetView.js';
import { Split } from './Split.js';
import { TripDates } from './TripDates.js';

const COLORS = 7;
const cents = n => Number(n.toFixed(2));
const byStart = (a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0);

/** Unités de la devise du budget pour 1 €. */
function rateOf(trip) {
  if ((trip.baseCurrency || 'EUR') === 'EUR') return 1;
  return Number((trip.currencies || []).find(c => c.code === trip.baseCurrency)?.rateToBase) || 0;
}

export class YearView {
  /** @returns {{ first, next, past }} le voyage en cours ou le prochain, les suivants, puis les passés du plus récent au plus ancien */
  static home(trips, today) {
    const live = trips.filter(t => t.startDate <= today && t.endDate >= today).sort(byStart);
    const next = trips.filter(t => t.startDate > today).sort(byStart);
    const [first = null, ...rest] = [...live, ...next];
    return { first, next: rest, past: trips.filter(t => t.endDate < today).sort(byStart).reverse() };
  }

  /** Deux voyages ne partagent pas la même couleur tant qu'il en reste. Le premier créé garde la sienne. */
  static colors(trips) {
    const colors = new Map();
    const created = [...trips].sort((a, b) => (String(a.createdAt) < String(b.createdAt) ? -1 : 1));
    for (const trip of created) {
      const taken = new Set(colors.values());
      let color = TripDates.colorIndex(trip);
      for (let i = 0; i < COLORS && taken.has(color); i++) color = (color + 1) % COLORS;
      colors.set(trip.id, color);
    }
    return colors;
  }

  /** Jours comptés : tout le séjour, ou les jours écoulés s'il est en cours. */
  static #days(trip, today) {
    return TripDates.gap(trip.startDate, today < trip.endDate ? today : trip.endDate) + 1;
  }

  static #counted(trips, today) {
    return trips.filter(t => t.startDate <= today && (t.expenses || []).length);
  }

  static years(trips, today) {
    return [...new Set(YearView.#counted(trips, today).map(t => t.startDate.slice(0, 4)))].sort().reverse();
  }

  /**
   * Une année en euros. « Qui a payé » actif : seule ma part compte (REQ-9.3). Un voyage compte dans l'année de son départ, au taux qu'il porte.
   * skipped : dépenses dont la devise n'a pas pu être convertie, comptées 0.
   */
  static summary(trips, year, today) {
    const list = YearView.#counted(trips, today).filter(t => t.startDate.slice(0, 4) === year).sort(byStart).reverse();
    const groups = new Map();
    let skipped = 0;
    const rows = list.map(trip => {
      const rate = rateOf(trip);
      let spent = 0;
      for (const e of trip.expenses) {
        const amount = rate ? Split.myShare(trip, e) / rate : 0;
        if (!(rate && Number(e.convertedBaseAmount)) && Number(e.amount)) skipped++;
        if (!amount) continue;
        spent += amount;
        const { key, label } = BudgetView.categoryOf(e);
        groups.set(key, { key, label, amount: (groups.get(key)?.amount || 0) + amount });
      }
      const days = YearView.#days(trip, today);
      return { trip, days, spent: cents(spent), perDay: Math.round(spent / days) };
    });
    const spent = cents(rows.reduce((n, r) => n + r.spent, 0));
    const days = rows.reduce((n, r) => n + r.days, 0);
    return {
      year, rows, days, spent, skipped,
      perDay: days ? Math.round(spent / days) : 0,
      groups: [...groups.values()].filter(g => g.amount > 0).sort((a, b) => b.amount - a.amount)
        .map(g => ({ ...g, amount: cents(g.amount), percentage: spent ? Math.round((g.amount / spent) * 100) : 0 }))
    };
  }
}
