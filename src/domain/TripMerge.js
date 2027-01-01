// ==========================================================================
// CAPVOYAGE - FUSION DE DEUX COPIES D'UN VOYAGE (ADR-014, REQ-9.8)
// Fusion à trois voies : la dernière copie commune, celle du serveur, celle qui arrive.
// Module pur, partagé : le serveur fusionne, le téléphone rebase ce qu'il a modifié entre-temps.
// ==========================================================================

import { BudgetEngine } from './BudgetEngine.js';

const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
// Recalculés ou posés par la machine : leur différence n'est pas une modification de quelqu'un
const DERIVED = new Set(['updatedAt', 'convertedBaseAmount', 'version']);
const PLACE = '@jour';
const IDEAS = '@envies';

function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => same(v, b[i]));
  if (!isObject(a) || !isObject(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every(k => DERIVED.has(k) || same(a[k], b[k]));
}

const keyOf = item => (isObject(item) ? item.id ?? item.code : undefined);
const isKeyed = list => list === undefined || (Array.isArray(list) && list.every(i => keyOf(i) !== undefined));

function mergeValue(base, theirs, mine) {
  if (same(mine, base)) return clone(theirs);
  if (same(theirs, base) || same(theirs, mine)) return clone(mine);
  if (isKeyed(base) && isKeyed(theirs) && isKeyed(mine)) return mergeList(base || [], theirs || [], mine || []);
  if (isObject(theirs) && isObject(mine)) return mergeObject(isObject(base) ? base : {}, theirs, mine);
  return clone(mine); // même valeur modifiée des deux côtés : la dernière reçue
}

function mergeObject(base, theirs, mine) {
  const out = {};
  for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
    const value = mergeValue(base[key], theirs[key], mine[key]);
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/** Supprimé d'un côté, modifié de l'autre : la modification gagne. */
function mergeList(base, theirs, mine) {
  const index = list => new Map(list.map(i => [keyOf(i), i]));
  const [b, t, m] = [base, theirs, mine].map(index);
  const out = [];
  for (const [key, item] of t) {
    if (m.has(key)) out.push(mergeObject(b.get(key) || {}, item, m.get(key)));
    else if (!b.has(key) || !same(item, b.get(key))) out.push(clone(item));
  }
  for (const [key, item] of m) if (!t.has(key) && (!b.has(key) || !same(item, b.get(key)))) out.push(clone(item));
  return out;
}

/** Les activités sortent de leur jour : en déplacer une change son étiquette, au lieu de la supprimer puis la recréer. */
function flatten(trip) {
  const { days = [], ideas, ...rest } = clone(trip);
  const activities = [
    ...days.flatMap(d => (d.activities || []).map(a => ({ ...a, [PLACE]: d.id }))),
    ...(ideas || []).map(a => ({ ...a, [PLACE]: IDEAS }))
  ];
  return { rest, days: days.map(({ activities: _, ...day }) => day), activities };
}

export class TripMerge {
  /**
   * @param {object} base    dernière copie commune
   * @param {object} theirs  copie du serveur
   * @param {object} mine    copie qui arrive
   * @returns {object} un nouveau voyage ; les trois copies ne changent pas
   */
  static merge(base, theirs, mine) {
    const [b, t, m] = [base, theirs, mine].map(flatten);
    const trip = mergeObject(b.rest, t.rest, m.rest);

    // Dates du séjour et suite des jours : un seul bloc, celui de la personne qui les a changées
    const moved = m.rest.startDate !== b.rest.startDate || m.rest.endDate !== b.rest.endDate;
    const frame = moved ? m : t;
    trip.startDate = frame.rest.startDate;
    trip.endDate = frame.rest.endDate;
    const find = (list, id) => list.find(d => d.id === id);
    const words = day => (day ? { city: day.city, notes: day.notes } : {});
    const days = frame.days.map(day => ({
      ...clone(day), ...mergeObject(words(find(b.days, day.id)), words(find(t.days, day.id) || day), words(find(m.days, day.id) || day)), activities: []
    }));

    const ideas = [];
    for (const { [PLACE]: place, ...activity } of mergeList(b.activities, t.activities, m.activities)) {
      const day = find(days, place);
      if (day) {
        if (activity.dayId) activity.dayId = day.id;
        day.activities.push(activity);
      } else {
        delete activity.dayId; // envie, ou jour retiré entre-temps
        ideas.push(activity);
      }
    }
    trip.days = days;
    if (ideas.length || theirs.ideas || mine.ideas) trip.ideas = ideas;
    return BudgetEngine.normalize(trip); // un taux changé d'un côté vaut pour les dépenses ajoutées de l'autre
  }
}
