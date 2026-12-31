import { normalizeCountryName } from './GeographyData.js';

// Formalités et santé par destination (REQ-4.3). Seul fichier qui connaît ces règles.
// Une obligation n'est inscrite ici que si la page `source` l'indique, à la date `verifiedOn`.
// `fr` : entrée avec un passeport français, en tourisme, jusqu'à `maxDays` jours.

const DIPLOMATIE = 'https://www.diplomatie.gouv.fr/fr/information-par-pays/';
const VERIFIED_ON = '2026-12-31';

// Espace Schengen au 31/12/2026 (Chypre et Irlande n'en font pas partie)
export const SCHENGEN_COUNTRIES = [
  'Allemagne', 'Autriche', 'Belgique', 'Bulgarie', 'Croatie', 'Danemark', 'Espagne', 'Estonie', 'Finlande', 'France',
  'Grèce', 'Hongrie', 'Islande', 'Italie', 'Lettonie', 'Liechtenstein', 'Lituanie', 'Luxembourg', 'Malte', 'Norvège',
  'Pays-Bas', 'Pologne', 'Portugal', 'République tchèque', 'Roumanie', 'Slovaquie', 'Slovénie', 'Suède', 'Suisse'
];
const SCHENGEN = new Set([...SCHENGEN_COUNTRIES, 'Tchéquie', 'Hollande'].map(normalizeCountryName));
// Sans contrôle depuis la France, mais hors des 29 : une pièce d'identité suffit
const FREE_ACCESS = new Set(['Monaco', 'Saint-Marin', 'Vatican', 'Corse', 'Guadeloupe', 'Martinique', 'La Réunion'].map(normalizeCountryName));
// Union européenne hors Schengen : libre avec un passeport français
const EU_NOT_SCHENGEN = new Set(['Irlande', 'Chypre'].map(normalizeCountryName));

const COUNTRY_RULES = {
  cameroun: {
    fr: { kind: 'visa' }, yellowFever: 'exigee', malaria: true, cfa: true,
    visaNote: 'Demande en ligne : evisacam.cm',
    passport: 'valable 6 mois après le retour', source: `${DIPLOMATIE}cameroun/conseils-aux-voyageurs-entree-sejour`
  },
  'cote d ivoire': {
    fr: { kind: 'visa' }, yellowFever: 'exigee', malaria: true, cfa: true,
    passport: 'valable plus de 6 mois', source: `${DIPLOMATIE}cote-d-ivoire/conseils-aux-voyageurs-entree-sejour`
  },
  senegal: {
    fr: { kind: 'libre', maxDays: 90 }, yellowFever: 'conseillee', malaria: true, cfa: true,
    passport: 'valable 6 mois après le retour', source: `${DIPLOMATIE}senegal/conseils-aux-voyageurs-entree-sejour`
  },
  maroc: {
    fr: { kind: 'libre', maxDays: 90 },
    passport: 'valable pendant tout le séjour ; la carte d’identité ne suffit pas', source: `${DIPLOMATIE}maroc/conseils-aux-voyageurs-entree-sejour`
  },
  japon: {
    fr: { kind: 'libre', maxDays: 90 },
    passport: 'en cours de validité ; la carte d’identité ne suffit pas', source: `${DIPLOMATIE}japon/conseils-aux-voyageurs-entree-sejour`
  },
  chine: {
    fr: { kind: 'libre', maxDays: 30 },
    passport: 'valable 6 mois après le retour', source: `${DIPLOMATIE}chine/conseils-aux-voyageurs-entree-sejour`
  },
  'etats unis': {
    fr: { kind: 'autorisation', name: 'ESTA', maxDays: 90, note: 'Demande en ligne avant le départ : esta.cbp.dhs.gov' },
    passport: 'en cours de validité', source: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F14079'
  },
  canada: {
    fr: { kind: 'autorisation', name: 'AVE', note: 'Pour une arrivée en avion. Demande en ligne : canada.ca/ave' },
    passport: 'en cours de validité', source: 'https://www.canada.ca/fr/immigration-refugies-citoyennete/services/visiter-canada/exigences-admission-selon-pays.html'
  }
};

export const PASSPORTS = [
  { code: 'FR', label: 'Français' },
  { code: 'CM', label: 'Camerounais' }
];

// De la règle la plus favorable à la moins favorable
const PREFERENCE = ['libre', 'autorisation', 'verifier', 'visa'];

export class DestinationRules {
  /** Ne garde que les passeports connus, sans doublon. */
  static cleanPassports(list) {
    if (!Array.isArray(list)) return [];
    const wanted = new Set(list.map(code => String(code).toUpperCase()));
    return PASSPORTS.map(p => p.code).filter(code => wanted.has(code));
  }

  /**
   * Règles d'une destination.
   * zone : 'france' | 'schengen' | 'libre' | 'autre' ; entry.kind : 'libre' | 'autorisation' | 'verifier' | 'visa'.
   * Sans passeport indiqué, tout pays hors libre circulation demande de prévoir un visa.
   */
  static getRules(country, { days = 0, passports = [] } = {}) {
    const name = normalizeCountryName(country);
    if (name === 'france') return { zone: 'france', entry: { kind: 'libre' } };
    if (SCHENGEN.has(name)) return { zone: 'schengen', entry: { kind: 'libre' } };
    if (FREE_ACCESS.has(name)) return { zone: 'libre', entry: { kind: 'libre' } };

    const { fr, visaNote, ...facts } = COUNTRY_RULES[name] || {};
    const options = [{ kind: 'visa', note: visaNote }];
    for (const passport of DestinationRules.cleanPassports(passports)) {
      if (passport === 'CM' && name === 'cameroun') options.push({ kind: 'libre' });
      if (passport === 'FR') {
        if (EU_NOT_SCHENGEN.has(name)) options.push({ kind: 'libre' });
        else if (!fr || (fr.maxDays && days > fr.maxDays)) options.push({ kind: 'verifier' });
        else if (fr.kind !== 'visa') options.push(fr);
      }
    }
    options.sort((a, b) => PREFERENCE.indexOf(a.kind) - PREFERENCE.indexOf(b.kind));
    return { zone: 'autre', verifiedOn: facts.source ? VERIFIED_ON : undefined, ...facts, entry: options[0] };
  }
}
