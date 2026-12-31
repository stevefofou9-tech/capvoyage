// ==========================================================================
// CAPVOYAGE - DATES, ÉTAPES ET NOM D'UN VOYAGE (REQ-8.1, REQ-8.4)
// Changer les dates ne perd ni ne double aucune activité. Remplace TripService.generateDays pour cet usage :
// elle retrouvait les jours par date OU par numéro, et confondait donc les deux dès que le départ bougeait.
// ==========================================================================

const isIso = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const noon = iso => new Date(`${iso}T12:00:00Z`);
const clone = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const cityOf = day => (day?.city || '').trim();

function format(iso, options) {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options }).format(noon(iso))
    .replace(/(^|\s)1 (?=[a-zéû])/, '$11er ').replace(/^1$/, '1er');
}

export class TripDates {
  static addDays(iso, count) {
    const d = noon(iso);
    d.setUTCDate(d.getUTCDate() + count);
    return d.toISOString().slice(0, 10);
  }

  static gap(from, to) {
    return Math.round((noon(to) - noon(from)) / 86400000);
  }

  static length(trip) {
    return TripDates.gap(trip.startDate, trip.endDate) + 1;
  }

  /**
   * Change les dates du séjour. Le programme et les échéances suivent le départ : ce qui était prévu
   * le 3e jour le reste. Ce qui sort du séjour devient une envie. Les dépenses ne bougent pas.
   * @returns {{ shift: number, freed: number }} décalage en jours, activités devenues des envies
   */
  static change(trip, startDate, endDate) {
    if (!isIso(startDate) || !isIso(endDate)) throw new Error('Choisis le départ et le retour');
    if (endDate < startDate) throw new Error('Le retour ne peut pas précéder le départ');

    const shift = TripDates.gap(trip.startDate, startDate);
    const count = TripDates.gap(startDate, endDate) + 1;
    const old = [...(trip.days || [])].sort((a, b) => (a.date < b.date ? -1 : 1));
    const ids = new Set(old.map(d => d.id));
    const days = [];
    for (let i = 0; i < count; i++) {
      const date = TripDates.addDays(startDate, i);
      if (old[i]) {
        days.push({ ...old[i], dayNumber: i + 1, date });
        continue;
      }
      let id = `day-${i + 1}`;
      while (ids.has(id)) id = `${id}-b`;
      ids.add(id);
      days.push({ id, dayNumber: i + 1, date, city: cityOf(old[old.length - 1]), notes: '', activities: [] });
    }

    const wishes = [];
    for (const day of old.slice(count)) {
      for (const activity of day.activities || []) {
        const { dayId, ...wish } = activity;
        wishes.push(wish);
      }
      // Une note écrite sur un jour retiré n'est pas perdue non plus
      if ((day.notes || '').trim()) {
        wishes.push({ id: `note-${day.id}-${day.date}`, title: `Note du ${format(day.date, { day: 'numeric', month: 'long' })}`, category: 'Autre', time: '', location: '', contactIds: [], status: 'À planifier', notes: day.notes });
      }
    }

    trip.days = days;
    trip.startDate = startDate;
    trip.endDate = endDate;
    if (wishes.length) trip.ideas = [...(trip.ideas || []), ...wishes];
    if (shift) (trip.todos || []).forEach(t => { if (isIso(t.dueDate)) t.dueDate = TripDates.addDays(t.dueDate, shift); });
    trip.updatedAt = new Date().toISOString();
    return { shift, freed: wishes.length };
  }

  /** Tout ce que `change` modifie, pour pouvoir l'annuler à l'identique. */
  static snapshot(trip) {
    return clone({ startDate: trip.startDate, endDate: trip.endDate, days: trip.days, ideas: trip.ideas, dues: (trip.todos || []).filter(t => t.dueDate).map(t => [t.id, t.dueDate]) });
  }

  static restore(trip, { dues, ...saved }) {
    for (const [key, value] of Object.entries({ ideas: undefined, ...clone(saved) })) {
      if (value === undefined) delete trip[key];
      else trip[key] = value;
    }
    const byId = new Map(dues);
    (trip.todos || []).forEach(t => { if (byId.has(t.id)) t.dueDate = byId.get(t.id); });
    trip.updatedAt = new Date().toISOString();
  }

  // ---------- Étapes ----------

  /** Suites de jours dans la même ville : [{ city, from, to, days }] */
  static stages(trip) {
    const stages = [];
    for (const day of trip.days || []) {
      const last = stages[stages.length - 1];
      if (last && last.city === cityOf(day)) { last.to = day.date; last.days++; } else stages.push({ city: cityOf(day), from: day.date, to: day.date, days: 1 });
    }
    return stages;
  }

  static setStage(trip, from, to, city) {
    const name = (city || '').trim();
    if (!name) throw new Error('Choisis une ville');
    (trip.days || []).forEach(d => { if (d.date >= from && d.date <= to) d.city = name; });
    trip.updatedAt = new Date().toISOString();
  }

  static cities(trip) {
    return [...new Set((trip.days || []).map(cityOf).filter(Boolean))];
  }

  // ---------- Ce que l'en-tête affiche ----------

  /** Une seule ville : son nom. Plusieurs étapes, ou aucune ville : le pays. */
  static nameOf(trip) {
    const cities = TripDates.cities(trip);
    return cities.length === 1 ? cities[0] : trip.country || trip.title || 'Voyage';
  }

  static progress(trip, today) {
    const total = TripDates.length(trip);
    if (today < trip.startDate) {
      const n = TripDates.gap(today, trip.startDate);
      return n === 1 ? 'Départ demain' : `Dans ${n} jours`;
    }
    if (today > trip.endDate) return `${total} jour${total > 1 ? 's' : ''}`;
    return `Jour ${TripDates.gap(trip.startDate, today) + 1} sur ${total}`;
  }

  /** « 3 au 23 novembre », « 28 nov. au 3 déc. », avec l'année si ce n'est pas celle en cours. */
  static span(from, to, today) {
    const same = from.slice(0, 7) === to.slice(0, 7);
    const year = to.slice(0, 4) === (today || to).slice(0, 4) ? {} : { year: 'numeric' };
    if (from === to) return format(from, { day: 'numeric', month: 'long', ...year });
    const start = format(from, same ? { day: 'numeric' } : { day: 'numeric', month: 'short', ...(from.slice(0, 4) === to.slice(0, 4) ? {} : { year: 'numeric' }) });
    return `${start} au ${format(to, { day: 'numeric', month: same ? 'long' : 'short', ...year })}`;
  }

  /** Couleur d'un voyage, tirée de son nom : toujours la même, sur tous les appareils. */
  static colorIndex(trip) {
    let h = 2166136261;
    for (const c of TripDates.nameOf(trip) + (trip.country || '')) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return (h >>> 9) % 7;
  }
}
