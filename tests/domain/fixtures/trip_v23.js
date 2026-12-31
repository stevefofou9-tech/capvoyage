// Voyage au Cameroun de 21 jours, tel qu'enregistré par la v2.3 (données fictives) : les neuf catégories,
// en francs CFA et en euros. Sert à prouver que la v2.4 affiche les mêmes chiffres (TC-DEP-001).
const CATEGORIES = ['Transport', 'Hébergement', 'Nourriture/Resto', 'Activités/Sorties', 'Achats/Cadeaux',
  'Santé/Formalités', 'Connexion internet', 'Frais bancaires & Change', 'Autre'];
const RATE = 655.957;

export function tripV23() {
  const expenses = Array.from({ length: 36 }, (_, i) => {
    const local = i % 4 !== 0;
    const amount = local ? 1500 + i * 1250 : Number((12.4 + i * 7.35).toFixed(2));
    return {
      id: `exp-${i}`, label: `Dépense ${i}`, amount, currency: local ? 'XAF' : 'EUR',
      convertedBaseAmount: local ? Number((amount / RATE).toFixed(2)) : amount,
      category: CATEGORIES[i % 9], date: `2026-11-${String(1 + (i * 5) % 21).padStart(2, '0')}`,
      activityId: null, createdAt: `2026-11-01T10:${String(i).padStart(2, '0')}:00.000Z`
    };
  });
  return {
    id: 'trip-v23', title: 'Voyage au Cameroun', country: 'Cameroun', cities: ['Douala', 'Kribi'],
    startDate: '2026-11-01', endDate: '2026-11-21', baseCurrency: 'EUR', totalBudget: 2500,
    currencies: [
      { code: 'EUR', name: 'Euro', symbol: '€', rateToBase: 1, flag: '🇪🇺' },
      { code: 'XAF', name: 'Franc CFA (BEAC)', symbol: 'FCFA', rateToBase: RATE, flag: '🇨🇲' }
    ],
    days: [], contacts: [], todos: [], expenses
  };
}
