import { GeographyData } from './GeographyData.js';
import { ContactService } from './ContactService.js';
import { BudgetEngine } from './BudgetEngine.js';

const generateId = () => globalThis.crypto.randomUUID();

export const TRIP_TYPES = ['city', 'sun', 'hill', 'family', 'route'];
export const TRIP_PARTIES = ['seul', 'deux', 'amis', 'famille'];

export class TripService {
  /**
   * Crée un nouveau voyage et génère automatiquement le calendrier des journées
   */
  static createTrip({
    country = 'Cameroun',
    title = 'Mon Voyage au Cameroun',
    startDate,
    endDate,
    baseCurrency = 'EUR',
    totalBudget = 2000
  }) {
    if (!country || !country.trim()) {
      throw new Error('Le pays de destination est obligatoire');
    }
    if (!startDate || !endDate) {
      throw new Error('Les dates de début et de fin sont obligatoires');
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
      throw new Error('Format de date invalide (attendu : YYYY-MM-DD)');
    }

    if (end < start) {
      throw new Error('La date de fin ne peut pas être antérieure à la date de début');
    }

    const days = TripService.generateDays(startDate, endDate);

    // Devises du voyage : EUR (pivot, taux = 1), la devise du budget et celle de la destination.
    // Tous les taux sont exprimés pour 1 EUR.
    const currencies = [];
    const countryName = GeographyData.findCountry(country)?.name || country.trim();
    const targetLocalCode = GeographyData.getDefaultCurrencyForCountry(country);
    const trip = { country: countryName, baseCurrency, currencies };
    for (const code of ['EUR', baseCurrency, targetLocalCode]) {
      try { BudgetEngine.ensureCurrency(trip, code); } catch { /* devise non supportée : ignorée */ }
    }

    return {
      id: generateId(),
      country: countryName,
      title: title ? title.trim() : `Voyage ${countryName}`,
      startDate,
      endDate,
      baseCurrency,
      totalBudget: Number(totalBudget) || 0,
      days,
      contacts: [],
      expenses: [],
      todos: [],
      currencies,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
  }

  /**
   * Génère la liste des objets Day ordonnés
   */
  static generateDays(startDateStr, endDateStr, existingDays = []) {
    const days = [];
    const [y1, m1, d1] = startDateStr.split('-').map(Number);
    const [y2, m2, d2] = endDateStr.split('-').map(Number);
    const current = new Date(Date.UTC(y1, m1 - 1, d1));
    const end = new Date(Date.UTC(y2, m2 - 1, d2));

    let dayNumber = 1;

    while (current <= end) {
      const dateStr = current.toISOString().split('T')[0];
      const existing = existingDays.find(d => d.date === dateStr || d.dayNumber === dayNumber);

      days.push({
        id: existing ? existing.id : `day-${dayNumber}`,
        dayNumber,
        date: dateStr,
        city: existing ? existing.city : '',
        notes: existing ? existing.notes : '',
        activities: existing ? existing.activities : []
      });

      current.setUTCDate(current.getUTCDate() + 1);
      dayNumber++;
    }

    return days;
  }

  /**
   * Assigne une ville étape à une journée spécifique
   */
  static assignCityToDay(trip, dayNumber, city) {
    const day = trip.days.find(d => d.dayNumber === dayNumber);
    if (!day) {
      throw new Error(`Journée introuvable pour le jour numéro : ${dayNumber}`);
    }
    day.city = city ? city.trim() : '';
    trip.updatedAt = new Date().toISOString();
    return day;
  }

  /**
   * Assigne une ville étape à une plage de journées (ex: jours 1 à 7)
   */
  static assignCityToRange(trip, startDayNumber, endDayNumber, city) {
    if (startDayNumber > endDayNumber) {
      throw new Error('Le jour de début doit être inférieur ou égal au jour de fin');
    }
    trip.days.forEach(day => {
      if (day.dayNumber >= startDayNumber && day.dayNumber <= endDayNumber) {
        day.city = city ? city.trim() : '';
      }
    });
    trip.updatedAt = new Date().toISOString();
    return trip.days;
  }

  /**
   * Initialisation express via le Wizard Onboarding (< 3 min)
   * Valide les 4 immanquables et ajoute les contacts initiaux
   */
  static createTripFromWizard({
    country,
    mainCity,
    startDate,
    endDate,
    totalBudget,
    baseCurrency = 'EUR',
    initialContacts = [],
    types,
    type,
    party,
    place
  }) {
    if (!country || !country.trim()) {
      throw new Error('Le pays de destination est obligatoire');
    }
    if (!mainCity || !mainCity.trim()) {
      throw new Error('La ville principale est obligatoire');
    }
    if (!startDate || !endDate) {
      throw new Error('Les dates de séjour sont obligatoires');
    }
    // Facultatif depuis la v2.6 : il se fixe plus tard, dans Budget (REQ-8.7)
    const numBudget = Number(totalBudget || 0);
    if (!Number.isFinite(numBudget) || numBudget < 0) {
      throw new Error('Le budget ne peut pas être négatif');
    }

    const trip = TripService.createTrip({
      country: country.trim(),
      title: `Voyage ${GeographyData.findCountry(country)?.name || country.trim()} (${mainCity.trim()})`,
      startDate,
      endDate,
      baseCurrency,
      totalBudget: numBudget
    });

    // `type` seul : ce qu'envoient encore les v2.5 ouvertes
    const chosen = [].concat(types ?? type ?? []);
    const kinds = TRIP_TYPES.filter(t => chosen.includes(t));
    if (kinds.length) trip.types = kinds;
    if (TRIP_PARTIES.includes(party)) trip.party = party;
    if (Array.isArray(place) && place.length === 2 && place.every(Number.isFinite)) trip.place = place;

    // Assigner la ville principale à toutes les journées par défaut
    trip.days.forEach(d => {
      d.city = mainCity.trim();
    });

    // Ajout effectif des contacts initiaux
    if (Array.isArray(initialContacts) && initialContacts.length > 0) {
      initialContacts.forEach(contact => {
        if (contact && contact.name && contact.name.trim()) {
          ContactService.addContact(trip, contact);
        }
      });
    }

    return trip;
  }

  /**
   * Normalise la configuration de partage (ADR-006) et migre l'ancien `shareToken`.
   * Un ancien lien reste actif mais ne partage plus que le Programme.
   */
  static normalizeSharing(trip) {
    if (!trip.sharing || typeof trip.sharing !== 'object') {
      trip.sharing = {
        enabled: !!trip.shareToken,
        token: trip.shareToken || null,
        sections: { ...DEFAULT_SHARE_SECTIONS },
        updatedAt: null
      };
    } else {
      trip.sharing.sections = { ...DEFAULT_SHARE_SECTIONS, ...pickShareSections(trip.sharing.sections) };
      trip.sharing.enabled = !!trip.sharing.enabled;
      trip.sharing.token = trip.sharing.token || null;
    }
    delete trip.shareToken;
    return trip.sharing;
  }

  /**
   * Met à jour le partage : activation, sections partagées, régénération du lien.
   */
  static updateSharing(trip, { enabled, sections, regenerate = false } = {}) {
    const sharing = TripService.normalizeSharing(trip);
    if (sections && typeof sections === 'object') {
      sharing.sections = { ...sharing.sections, ...pickShareSections(sections) };
    }
    if (enabled !== undefined) {
      sharing.enabled = !!enabled;
    }
    if (regenerate || (sharing.enabled && !sharing.token)) {
      sharing.token = 'share-' + globalThis.crypto.randomUUID();
    }
    sharing.updatedAt = new Date().toISOString();
    return sharing;
  }

  /**
   * Projection en lecture seule d'un voyage partagé : uniquement les sections choisies,
   * sans aucun identifiant interne (id, userId, sharing, version).
   */
  static buildSharedView(trip) {
    const sharing = TripService.normalizeSharing(JSON.parse(JSON.stringify(trip)));
    const { sections } = sharing;
    const view = {
      title: trip.title,
      country: trip.country,
      startDate: trip.startDate,
      endDate: trip.endDate,
      isReadOnly: true,
      sharedSections: Object.keys(sections).filter(key => sections[key])
    };

    if (sections.planning) {
      view.days = (trip.days || []).map(day => ({
        ...day,
        activities: (day.activities || []).map(act => ({
          ...act,
          contactIds: sections.contacts ? [...(act.contactIds || [])] : []
        }))
      }));
    }
    if (sections.todos) {
      view.todos = JSON.parse(JSON.stringify(trip.todos || []));
    }
    if (sections.budget) {
      view.totalBudget = trip.totalBudget;
      view.baseCurrency = trip.baseCurrency;
      view.currencies = JSON.parse(JSON.stringify(trip.currencies || []));
      // Qui a payé et pour qui reste entre voyageurs (REQ-9.2)
      view.expenses = JSON.parse(JSON.stringify(trip.expenses || [])).map(({ paidBy, for: ids, ...expense }) => expense);
    }
    if (sections.contacts) {
      view.contacts = JSON.parse(JSON.stringify(trip.contacts || []));
    }
    return view;
  }
}

export const DEFAULT_SHARE_SECTIONS = Object.freeze({ planning: true, todos: false, budget: false, contacts: false });

function pickShareSections(sections = {}) {
  const picked = {};
  for (const key of Object.keys(DEFAULT_SHARE_SECTIONS)) {
    if (sections[key] !== undefined) picked[key] = !!sections[key];
  }
  return picked;
}
