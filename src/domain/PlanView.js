// ==========================================================================
// CAPVOYAGE - LECTURE DU PROGRAMME (REQ-8.3)
// Calé = a un jour, avec ou sans heure. Envie = sans jour. Rien n'est modifié ici.
// ==========================================================================

import { TripDates } from './TripDates.js';

const DONE = 'Effectué';
const CANCELLED = 'Annulé';
// Anciennes valeurs en toutes lettres : fin de la période, en minutes
const PERIODS = [[/matin/i, 12 * 60], [/midi/i, 18 * 60], [/soir/i, 24 * 60]];

export class PlanView {
  /** « 14:30 », « 20h », « 9 h 15 » → minutes depuis minuit ; sinon null. */
  static minutesOf(time) {
    const m = String(time || '').trim().match(/^([01]?\d|2[0-3])\s*(?::|h)\s*([0-5]\d)?$/i);
    return m ? Number(m[1]) * 60 + Number(m[2] || 0) : null;
  }

  static #item(trip, activity, day) {
    const contacts = trip.contacts || [];
    return {
      id: activity.id,
      title: activity.title,
      date: day?.date || null,
      city: day?.city || '',
      time: (activity.time || '').trim(),
      at: PlanView.minutesOf(activity.time),
      location: (activity.location || '').trim(),
      notes: (activity.notes || '').trim(),
      people: (activity.contactIds || []).map(id => contacts.find(c => c.id === id)?.name).filter(Boolean),
      done: activity.status === DONE
    };
  }

  /** « Matin » d'abord, puis par heure, puis le reste, dans l'ordre d'ajout. */
  static #rank(item) {
    if (item.at !== null) return 1;
    return /matin/i.test(item.time) ? 0 : 2;
  }

  static dayItems(trip, day) {
    return (day.activities || [])
      .filter(a => a.status !== CANCELLED)
      .map(a => PlanView.#item(trip, a, day))
      .sort((a, b) => PlanView.#rank(a) - PlanView.#rank(b) || (a.at ?? 0) - (b.at ?? 0));
  }

  static #isOver(item, today, minutes) {
    if (item.done || item.date < today) return true;
    if (item.date > today) return false;
    const end = item.at ?? PERIODS.find(([word]) => word.test(item.time))?.[1];
    return end !== undefined && end !== null && end < minutes;
  }

  /**
   * @param {string} today    date du jour à la destination
   * @param {number} minutes  heure à la destination, en minutes
   * @returns {{ next, inMinutes, days, past, wishes }}
   *   days et past : [{ date, city, items }], une entrée par jour qui contient quelque chose.
   */
  static overview(trip, today, minutes = 0) {
    const days = [];
    const past = [];
    let next = null;
    for (const day of trip.days || []) {
      const items = PlanView.dayItems(trip, day);
      if (!items.length) continue;
      next ||= items.find(i => !PlanView.#isOver(i, today, minutes)) || null;
      const { date, city = '' } = day;
      // Le jour même reste entier : on relit volontiers le matin à midi. Seul ce qui est coché part.
      const over = day.date < today ? items : items.filter(i => i.done);
      const coming = day.date < today ? [] : items.filter(i => !i.done);
      if (over.length) past.push({ date, city, items: over });
      if (coming.length) days.push({ date, city, items: coming });
    }
    return {
      next,
      inMinutes: next && next.date === today && next.at !== null ? next.at - minutes : null,
      days,
      past,
      wishes: (trip.ideas || []).filter(a => a.status !== CANCELLED).map(a => PlanView.#item(trip, a, null))
    };
  }

  /** Ville à écrire à côté de chaque jour affiché : seulement quand elle change, et si le voyage en compte plusieurs. */
  static withCities(trip, days) {
    const several = TripDates.cities(trip).length > 1;
    let shown = null;
    return days.map(d => {
      const city = several && d.city !== shown ? d.city : '';
      if (d.city) shown = d.city;
      return { ...d, city };
    });
  }

  static find(trip, id) {
    for (const day of trip.days || []) {
      const activity = (day.activities || []).find(a => a.id === id);
      if (activity) return PlanView.#item(trip, activity, day);
    }
    const idea = (trip.ideas || []).find(a => a.id === id);
    return idea ? PlanView.#item(trip, idea, null) : null;
  }
}
