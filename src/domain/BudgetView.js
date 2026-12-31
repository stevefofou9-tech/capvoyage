// ==========================================================================
// CAPVOYAGE - LECTURE DU BUDGET (REQ-5.2, 5.3, 5.8, 5.9)
// Ce que l'écran Budget affiche et ce que la saisie propose, sans écran ni horloge cachée.
// Aucune dépense n'est modifiée ici : seul l'affichage regroupe les catégories enregistrées.
// ==========================================================================

import { BudgetEngine } from './BudgetEngine.js';
import { NowService, getLocalDateTime } from './NowService.js';

// L'ordre ne change jamais : la main l'apprend.
const CATEGORIES = [
  { key: 'food', label: 'Manger', stored: 'Nourriture/Resto' },
  { key: 'train', label: 'Transport', stored: 'Transport' },
  { key: 'home', label: 'Logement', stored: 'Hébergement' },
  { key: 'ticket', label: 'Sorties', stored: 'Activités/Sorties' },
  { key: 'bag', label: 'Achats', stored: 'Achats/Cadeaux' },
  { key: 'heart', label: 'Santé', stored: 'Santé/Formalités' },
  { key: 'wifi', label: 'Internet', stored: 'Connexion internet' },
  { key: 'more', label: 'Autre', stored: 'Autre' }
];
const OTHER = CATEGORIES[CATEGORIES.length - 1];

const noon = iso => new Date(`${iso}T12:00:00Z`);
const isIso = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '');
const gap = (from, to) => Math.round((noon(to) - noon(from)) / 86400000);
const inBase = e => Number(e.convertedBaseAmount) || 0;
const cents = n => Number(n.toFixed(2));
const sum = list => cents(list.reduce((n, e) => n + inBase(e), 0));
const capital = s => s.charAt(0).toUpperCase() + s.slice(1);

function format(iso, options) {
  return new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options }).format(noon(iso))
    .replace(/(^|\s)1 (?=[a-zéû])/, '$11er ');
}

/** Vers le bas, jamais plus que le reste. Sous 10, les centimes comptent. */
function floorPerDay(left, days, code) {
  if (BudgetEngine.decimalsOf(code) === 0) return Math.floor(left / days);
  const exact = Math.floor(Math.round(left * 100) / days);
  return exact >= 1000 ? Math.floor(exact / 100) : exact / 100;
}

export class BudgetView {
  static CATEGORIES = CATEGORIES;

  static categoryOf(expense) {
    return CATEGORIES.find(c => c.stored === expense?.category) || OTHER;
  }

  static categoryByKey(key) {
    return CATEGORIES.find(c => c.key === key) || OTHER;
  }

  static titleOf(expense) {
    return (expense.label || '').trim() || BudgetView.categoryOf(expense).label;
  }

  /** Date du jour à la destination. */
  static today(trip, now = new Date()) {
    return getLocalDateTime(now, NowService.getTripTimeZone(trip)).date;
  }

  static phase(trip, today) {
    if (today < trip.startDate) return 'before';
    return today > trip.endDate ? 'after' : 'during';
  }

  static proposedDate(trip, today) {
    return BudgetView.phase(trip, today) === 'after' ? trip.endDate : today;
  }

  static proposedCurrency(trip, today) {
    return BudgetView.phase(trip, today) === 'before' ? (trip.baseCurrency || 'EUR') : BudgetEngine.getDestinationCurrency(trip);
  }

  /**
   * Le chiffre principal et ce qui l'accompagne.
   * kind : 'left' (reste), 'over' (dépassé), 'spent' (aucun budget fixé). amount est toujours positif.
   */
  static overview(trip, today) {
    const s = BudgetEngine.calculateSummary(trip);
    const phase = BudgetView.phase(trip, today);
    const kind = s.totalBudgetBase <= 0 ? 'spent' : s.isOverBudget ? 'over' : 'left';
    const tripDays = gap(trip.startDate, trip.endDate) + 1;
    const daysLeft = phase === 'before' ? tripDays : phase === 'during' ? gap(today, trip.endDate) + 1 : 0;
    const local = kind === 'spent' ? s.totalSpentLocal : s.remainingBudgetLocal;
    return {
      kind,
      phase,
      currency: s.baseCurrency,
      budget: s.totalBudgetBase,
      spent: s.totalSpentBase,
      amount: Math.abs(kind === 'spent' ? s.totalSpentBase : s.remainingBudgetBase),
      localCurrency: s.localCurrency,
      amountLocal: local === null ? null : Math.abs(local),
      ratePair: s.ratePair,
      perDay: kind === 'left' && daysLeft > 0 && s.remainingBudgetBase > 0
        ? floorPerDay(s.remainingBudgetBase, daysLeft, s.baseCurrency) : null,
      average: kind === 'spent' && phase === 'after' ? floorPerDay(s.totalSpentBase, tripDays, s.baseCurrency) : null
    };
  }

  /** Dépenses par catégorie affichée, de la plus grosse à la plus petite. */
  static groups(trip) {
    const expenses = trip.expenses || [];
    const total = sum(expenses);
    return CATEGORIES.map(category => {
      const list = expenses.filter(e => BudgetView.categoryOf(e) === category);
      const amount = sum(list);
      return { ...category, amount, count: list.length, percentage: total > 0 ? Math.round((amount / total) * 100) : 0 };
    }).filter(g => g.count > 0).sort((a, b) => b.amount - a.amount);
  }

  /** De la plus récente à la plus ancienne ; même jour : la dernière saisie d'abord ; sans date à la fin. */
  static sorted(trip, key = null) {
    const day = e => (isIso(e.date) ? e.date : '');
    return (trip.expenses || [])
      .map((e, i) => [e, i])
      .filter(([e]) => !key || BudgetView.categoryOf(e).key === key)
      .sort(([a, i], [b, j]) => (day(a) === day(b) ? j - i : day(a) < day(b) ? 1 : -1))
      .map(([e]) => e);
  }

  static days(trip, key = null) {
    const days = new Map();
    for (const e of BudgetView.sorted(trip, key)) {
      const date = isIso(e.date) ? e.date : '';
      if (!days.has(date)) days.set(date, []);
      days.get(date).push(e);
    }
    return [...days].map(([date, expenses]) => ({ date, expenses, total: sum(expenses) }));
  }

  // ---------- Écriture en clair ----------

  static money(amount, code) {
    const { whole, decimals, unit } = BudgetView.moneyParts(amount, code);
    return `${whole}${decimals ? `,${decimals}` : ''}\u00a0${unit}`;
  }

  /** Les centimes et l'unité s'écrivent plus petit que le montant : l'écran a besoin des trois morceaux. */
  static moneyParts(amount, code) {
    const digits = BudgetEngine.roundFor(code, Number(amount) || 0) % 1 ? 2 : 0;
    const [whole, decimals = ''] = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
      .format(BudgetEngine.roundFor(code, Number(amount) || 0)).split(',');
    return { whole, decimals, unit: BudgetEngine.symbolOf({}, code) };
  }

  static dayLabel(iso, today, long = false) {
    if (!isIso(iso)) return 'Sans date';
    const distance = gap(iso, today);
    if (distance === 0) return "Aujourd'hui";
    if (distance === 1) return 'Hier';
    if (distance === -1) return 'Demain';
    const year = iso.slice(0, 4) === today.slice(0, 4) ? {} : { year: 'numeric' };
    const label = format(iso, long
      ? { weekday: 'long', day: 'numeric', month: 'long', ...year }
      : { ...(Math.abs(distance) < 300 ? { weekday: 'short' } : {}), day: 'numeric', month: 'short', ...year });
    return capital(label);
  }

  /** « jusqu'à samedi » : le nom du jour dans la semaine qui vient, la date au-delà. */
  static until(endDate, today) {
    const distance = gap(today, endDate);
    if (distance <= 0) return "pour aujourd'hui";
    if (distance === 1) return "jusqu'à demain";
    if (distance < 7) return `jusqu'à ${format(endDate, { weekday: 'long' })}`;
    return `jusqu'au ${format(endDate, { day: 'numeric', month: 'long' })}`;
  }
}
