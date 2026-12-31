// ==========================================================================
// CAPVOYAGE - VILLES, POSITIONS ET CAP (REQ-8.7, REQ-8.10)
// De quoi proposer une ville sans clavier et faire tourner la boussole. Aucun appel à un service.
// ==========================================================================

import { COUNTRIES_CATALOG, GeographyData, normalizeCountryName as normalize } from './GeographyData.js';
import { TripDates } from './TripDates.js';

// Latitude et longitude, au centième de degré : bien assez pour une aiguille
const AT = {
  CM: { Douala: [4.05, 9.7], 'Yaoundé': [3.87, 11.52], Kribi: [2.94, 9.91], Bafoussam: [5.48, 10.42], Garoua: [9.3, 13.4], Limbe: [4.02, 9.21], Buea: [4.16, 9.24], Maroua: [10.59, 14.32] },
  SN: { Dakar: [14.72, -17.47], 'Saint-Louis': [16.03, -16.5], Saly: [14.44, -17.01], 'Thiès': [14.79, -16.93], Ziguinchor: [12.58, -16.27], 'Cap Skirring': [12.39, -16.75], Touba: [14.87, -15.88] },
  CI: { Abidjan: [5.35, -4.02], Yamoussoukro: [6.82, -5.28], 'San-Pédro': [4.75, -6.64], 'Grand-Bassam': [5.21, -3.74], 'Bouaké': [7.69, -5.03], Assinie: [5.13, -3.28] },
  CA: { 'Montréal': [45.5, -73.57], 'Québec': [46.81, -71.21], Toronto: [43.65, -79.38], Vancouver: [49.28, -123.12], Ottawa: [45.42, -75.7], Calgary: [51.05, -114.07] },
  CN: { 'Pékin (Beijing)': [39.9, 116.4], Shanghai: [31.23, 121.47], Shenzhen: [22.54, 114.06], 'Canton (Guangzhou)': [23.13, 113.26], Chengdu: [30.57, 104.07], Hangzhou: [30.27, 120.15] },
  JP: { Tokyo: [35.68, 139.69], Kyoto: [35.01, 135.77], Osaka: [34.69, 135.5], Hiroshima: [34.39, 132.46], Sapporo: [43.06, 141.35], Fukuoka: [33.59, 130.4], Nara: [34.69, 135.8] },
  FR: { Paris: [48.86, 2.35], Lyon: [45.76, 4.84], Marseille: [43.3, 5.37], Nice: [43.7, 7.27], Bordeaux: [44.84, -0.58], Toulouse: [43.6, 1.44], Strasbourg: [48.57, 7.75], Nantes: [47.22, -1.55], Annecy: [45.9, 6.13], Biarritz: [43.48, -1.56], 'Saint-Jean-Pied-de-Port': [43.16, -1.24], Lille: [50.63, 3.06], Montpellier: [43.61, 3.88], Ajaccio: [41.92, 8.74] },
  IT: { Rome: [41.9, 12.5], Florence: [43.77, 11.26], Venise: [45.44, 12.32], Milan: [45.46, 9.19], Naples: [40.85, 14.27], Bologne: [44.49, 11.34], Palerme: [38.12, 13.36] },
  ES: { Barcelone: [41.38, 2.17], Madrid: [40.42, -3.7], 'Séville': [37.39, -5.98], Valence: [39.47, -0.38], Malaga: [36.72, -4.42], Grenade: [37.18, -3.6], Majorque: [39.57, 2.65], Bilbao: [43.26, -2.93] },
  US: { 'New York': [40.71, -74.01], 'Los Angeles': [34.05, -118.24], Miami: [25.76, -80.19], 'San Francisco': [37.77, -122.42], Chicago: [41.88, -87.63], 'Las Vegas': [36.17, -115.14], Washington: [38.91, -77.04] },
  MA: { Marrakech: [31.63, -8], Casablanca: [33.57, -7.59], Rabat: [34.02, -6.84], 'Fès': [34.03, -5], Tanger: [35.77, -5.8], Agadir: [30.42, -9.6], Chefchaouen: [35.17, -5.27] },
  GR: { 'Athènes': [37.98, 23.73], Santorin: [36.39, 25.46], Thessalonique: [40.64, 22.94], 'Héraklion': [35.34, 25.13], Corfou: [39.62, 19.92] },
  PT: { Lisbonne: [38.72, -9.14], Porto: [41.15, -8.61], Faro: [37.02, -7.93], Funchal: [32.65, -16.91] },
  BE: { Bruxelles: [50.85, 4.35], Bruges: [51.21, 3.22] },
  NL: { Amsterdam: [52.37, 4.9], Rotterdam: [51.92, 4.48] },
  DE: { Berlin: [52.52, 13.4], Munich: [48.14, 11.58], Hambourg: [53.55, 9.99] },
  AT: { Vienne: [48.21, 16.37], Salzbourg: [47.8, 13.04] },
  HR: { Dubrovnik: [42.65, 18.09], Split: [43.51, 16.44] }
};
const FIRST = ['Barcelone', 'Rome', 'Lisbonne', 'Athènes', 'Douala', 'Marrakech'];
const WINDS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest'];
const PARIS = [48.86, 2.35];
const HERE_KM = 30; // en deçà, un cap n'a pas de sens
const rad = d => d * Math.PI / 180;

const PLACES = COUNTRIES_CATALOG.flatMap(({ code, name, cities }) => cities.map(city => ({ city, country: name, at: AT[code]?.[city] || null })));

// Tous les pays, nommés par le téléphone lui-même. Le nom d'usage remplace les libellés trop administratifs.
const CODES = 'AF AL DZ AD AO AG AR AM AU AT AZ BS BH BD BB BE BZ BJ BT BO BA BW BR BN BG BF BI KH CM CA CV CF TD CL CN CO KM CG CD CR CI HR CU CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GA GM GE DE GH GR GD GP GT GN GW GY HT HN HU IS IN ID IR IQ IE IL IT JM JP JO KZ KE KI KW KG LA LV LB LS LR LY LI LT LU MG MW MY MV ML MT MQ MR MU MX FM MD MC MN ME MA MZ MM NA NR NP NL NZ NI NE NG KP MK NO OM PK PW PS PA PG PY PE PH PL PT QA RE RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SK SI SB SO ZA KR SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TV UG UA AE GB US UY UZ VU VA VE VN YE ZM ZW'.split(' ');
const USUAL = { VA: 'Vatican', PS: 'Palestine', MM: 'Myanmar', CI: 'Côte d’Ivoire' };
let countries = null;

const matches = (name, query) => {
  const n = normalize(name);
  return n.startsWith(query) ? 0 : n.includes(` ${query}`) ? 1 : -1;
};

/** Le nom commence par ce qui est tapé, puis un de ses mots. Sans accents ni casse. */
function lookFor(list, query, texts) {
  return list
    .map((item, i) => [Math.min(...texts(item).map((t, k) => { const m = matches(t, query); return m < 0 ? 9 : m + k * 2; })), i, item])
    .filter(([rank]) => rank < 9)
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .map(x => x[2]);
}

export class Places {
  /** Villes proposées. Sans recherche : quelques destinations, dont celles déjà visitées par le voyageur. */
  static search(text = '', { limit = 6, visited = [] } = {}) {
    const query = normalize(text);
    if (query) return lookFor(PLACES, query, p => [p.city, p.country]).slice(0, limit);
    const names = [...new Set([...visited, ...FIRST])];
    return names.map(n => PLACES.find(p => p.city === n)).filter(Boolean).slice(0, limit);
  }

  static isKnown(text) {
    const query = normalize(text);
    return PLACES.some(p => normalize(p.city) === query);
  }

  /** Position d'une ville du catalogue, ou null. */
  static find(city, country) {
    const name = normalize(city);
    const code = GeographyData.findCountry(country)?.name;
    return PLACES.find(p => normalize(p.city) === name && (!country || p.country === code))?.at || null;
  }

  static countries(text = '', limit = 8) {
    if (!countries) {
      const names = new Intl.DisplayNames(['fr'], { type: 'region' });
      countries = CODES.map(code => COUNTRIES_CATALOG.find(c => c.code === code)?.name || USUAL[code] || names.of(code)).sort((a, b) => a.localeCompare(b, 'fr'));
    }
    const query = normalize(text);
    return (query ? lookFor(countries, query, c => [c]) : COUNTRIES_CATALOG.map(c => c.name)).slice(0, limit);
  }

  /** Position d'un voyage : celle choisie à la création, sinon sa première ville connue. */
  static of(trip) {
    if (!trip) return null;
    const { place } = trip;
    if (Array.isArray(place) && place.length === 2 && place.every(Number.isFinite)) return place;
    for (const city of TripDates.cities(trip)) {
      const at = Places.find(city, trip.country);
      if (at) return at;
    }
    return null;
  }

  /** Cap depuis Paris, en degrés : 0 au nord, 90 à l'est. */
  static bearing([lat, lon]) {
    const [a, b, d] = [rad(PARIS[0]), rad(lat), rad(lon - PARIS[1])];
    const y = Math.sin(d) * Math.cos(b);
    const x = Math.cos(a) * Math.sin(b) - Math.sin(a) * Math.cos(b) * Math.cos(d);
    return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
  }

  static km([lat, lon]) {
    const [a, b] = [rad(PARIS[0]), rad(lat)];
    const c = Math.sin(a) * Math.sin(b) + Math.cos(a) * Math.cos(b) * Math.cos(rad(lon - PARIS[1]));
    return Math.round(6371 * Math.acos(Math.min(1, c)));
  }

  /** « 4 986 km de Paris, cap sud » */
  static far(at) {
    if (!at) return '';
    const km = Places.km(at);
    if (km < HERE_KM) return '';
    return `${new Intl.NumberFormat('fr-FR').format(km)}\u00a0km de Paris, cap ${WINDS[Math.round(Places.bearing(at) / 45) % 8]}`;
  }
}
