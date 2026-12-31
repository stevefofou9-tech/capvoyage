// ==========================================================================
// CAPVOYAGE - CATALOGUE GÉOGRAPHIQUE & VILLES DE RÉFÉRENCE
// Support des formulaires intelligents et cascade dynamique Pays -> Villes
// ==========================================================================

export const COUNTRIES_CATALOG = [
  {
    code: 'CM',
    name: 'Cameroun',
    defaultCurrency: 'XAF',
    cities: ['Douala', 'Yaoundé', 'Kribi', 'Bafoussam', 'Garoua', 'Limbe', 'Buea', 'Maroua']
  },
  {
    code: 'SN',
    name: 'Sénégal',
    defaultCurrency: 'XOF',
    cities: ['Dakar', 'Saint-Louis', 'Saly', 'Thiès', 'Ziguinchor', 'Cap Skirring', 'Touba']
  },
  {
    code: 'CI',
    name: 'Côte d’Ivoire',
    defaultCurrency: 'XOF',
    cities: ['Abidjan', 'Yamoussoukro', 'San-Pédro', 'Grand-Bassam', 'Bouaké', 'Assinie']
  },
  {
    code: 'CA',
    name: 'Canada',
    defaultCurrency: 'CAD',
    cities: ['Montréal', 'Québec', 'Toronto', 'Vancouver', 'Ottawa', 'Calgary']
  },
  {
    code: 'CN',
    name: 'Chine',
    defaultCurrency: 'CNY',
    cities: ['Pékin (Beijing)', 'Shanghai', 'Shenzhen', 'Canton (Guangzhou)', 'Chengdu', 'Hangzhou']
  },
  {
    code: 'JP',
    name: 'Japon',
    defaultCurrency: 'JPY',
    cities: ['Tokyo', 'Kyoto', 'Osaka', 'Hiroshima', 'Sapporo', 'Fukuoka', 'Nara']
  },
  {
    code: 'FR',
    name: 'France',
    defaultCurrency: 'EUR',
    cities: ['Paris', 'Lyon', 'Marseille', 'Nice', 'Bordeaux', 'Toulouse', 'Strasbourg', 'Nantes', 'Annecy', 'Biarritz', 'Saint-Jean-Pied-de-Port', 'Lille', 'Montpellier', 'Ajaccio']
  },
  {
    code: 'IT',
    name: 'Italie',
    defaultCurrency: 'EUR',
    cities: ['Rome', 'Florence', 'Venise', 'Milan', 'Naples', 'Bologne', 'Palerme']
  },
  {
    code: 'ES',
    name: 'Espagne',
    defaultCurrency: 'EUR',
    cities: ['Barcelone', 'Madrid', 'Séville', 'Valence', 'Malaga', 'Grenade', 'Majorque', 'Bilbao']
  },
  {
    code: 'US',
    name: 'États-Unis',
    defaultCurrency: 'USD',
    cities: ['New York', 'Los Angeles', 'Miami', 'San Francisco', 'Chicago', 'Las Vegas', 'Washington']
  },
  {
    code: 'MA',
    name: 'Maroc',
    defaultCurrency: 'MAD',
    cities: ['Marrakech', 'Casablanca', 'Rabat', 'Fès', 'Tanger', 'Agadir', 'Chefchaouen']
  },
  { code: 'GR', name: 'Grèce', defaultCurrency: 'EUR', cities: ['Athènes', 'Santorin', 'Thessalonique', 'Héraklion', 'Corfou'] },
  { code: 'PT', name: 'Portugal', defaultCurrency: 'EUR', cities: ['Lisbonne', 'Porto', 'Faro', 'Funchal'] },
  { code: 'BE', name: 'Belgique', defaultCurrency: 'EUR', cities: ['Bruxelles', 'Bruges'] },
  { code: 'NL', name: 'Pays-Bas', defaultCurrency: 'EUR', cities: ['Amsterdam', 'Rotterdam'] },
  { code: 'DE', name: 'Allemagne', defaultCurrency: 'EUR', cities: ['Berlin', 'Munich', 'Hambourg'] },
  { code: 'AT', name: 'Autriche', defaultCurrency: 'EUR', cities: ['Vienne', 'Salzbourg'] },
  { code: 'HR', name: 'Croatie', defaultCurrency: 'EUR', cities: ['Dubrovnik', 'Split'] }
];

/**
 * Forme comparable d'un nom de pays : sans casse, accents, ponctuation ni article (« L'Espagne » → « espagne »).
 */
export function normalizeCountryName(name) {
  return String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^(?:le|la|les|l) /, '');
}

const ALIASES = { cameroon: 'cameroun', usa: 'etats unis' };

export class GeographyData {
  /**
   * Recherche un pays par nom ou code. Correspondance exacte après normalisation :
   * un nom partiel n'est jamais pris pour un autre pays (REQ-1.4).
   */
  static findCountry(query) {
    if (typeof query !== 'string') return null;
    const typed = normalizeCountryName(query);
    if (!typed) return null;
    const clean = ALIASES[typed] || typed;
    return COUNTRIES_CATALOG.find(c => normalizeCountryName(c.name) === clean || c.code.toLowerCase() === clean) || null;
  }

  /**
   * Retourne la devise locale par défaut pour un pays donné (euro si le pays n'est pas au catalogue)
   */
  static getDefaultCurrencyForCountry(countryName) {
    const found = GeographyData.findCountry(countryName);
    return found ? found.defaultCurrency : 'EUR';
  }

  /**
   * Fuseau horaire IANA du pays de destination (null si inconnu)
   */
  static getTimeZoneForCountry(countryName) {
    const found = GeographyData.findCountry(countryName);
    return found ? (TIME_ZONES_BY_CODE[found.code] || null) : null;
  }
}

const TIME_ZONES_BY_CODE = {
  CM: 'Africa/Douala', SN: 'Africa/Dakar', CI: 'Africa/Abidjan', CA: 'America/Toronto',
  CN: 'Asia/Shanghai', JP: 'Asia/Tokyo', FR: 'Europe/Paris', IT: 'Europe/Rome',
  ES: 'Europe/Madrid', US: 'America/New_York', MA: 'Africa/Casablanca',
  GR: 'Europe/Athens', PT: 'Europe/Lisbon', BE: 'Europe/Brussels', NL: 'Europe/Amsterdam',
  DE: 'Europe/Berlin', AT: 'Europe/Vienna', HR: 'Europe/Zagreb'
};
