// ==========================================================================
// CAPVOYAGE - VOYAGEURS ET « QUI A PAYÉ » (REQ-9.1 à 9.3)
// Qui est du voyage, qui paie quoi, pour qui, et qui doit combien. Sans écran.
// Une dépense sans payeur (ancienne version) : payée par qui a créé le voyage, pour tous.
// ==========================================================================

import { BudgetEngine } from './BudgetEngine.js';

const generateId = () => globalThis.crypto.randomUUID();
const touch = trip => { trip.updatedAt = new Date().toISOString(); };

export class Split {
  /** La personne qui a créé le voyage. Identifiant fixe : deux appareils hors ligne n'en créent pas deux. */
  static OWNER = 'owner';

  static me(trip) { return trip?.me || Split.OWNER; }

  /** Encore du voyage. Les autres ne servent qu'aux comptes passés. */
  static travelers(trip) { return (trip?.travelers || []).filter(t => !t.left); }

  static others(trip) { return Split.travelers(trip).filter(t => t.id !== Split.me(trip)); }

  static find(trip, id) { return (trip?.travelers || []).find(t => t.id === id) || null; }

  static nameOf(trip, id, mine = 'toi') {
    if (id === Split.me(trip)) return mine;
    return Split.find(trip, id)?.name || (id === Split.OWNER ? 'L’organisateur' : 'Quelqu’un');
  }

  /** « avec Léa » : qui tient ce voyage avec moi. Vide s'il n'est pas partagé. */
  static together(trip) {
    const names = Split.others(trip).filter(t => trip.members?.includes(t.id)).map(t => Split.nameOf(trip, t.id));
    if (!names.length) return '';
    return names.length > 2 ? `à ${names.length + 1}` : `avec ${names.join(' et ')}`;
  }

  static isOn(trip) { return trip?.split === true && (trip.travelers || []).length > 1; }

  /** Proposer « Qui a payé » ou l'invitation : jamais en solo, ni après un refus. */
  static suggests(trip, hint) {
    return ['deux', 'amis', 'famille'].includes(trip?.party) && trip.hints?.[hint] !== false;
  }

  static dismiss(trip, hint) {
    trip.hints = { ...trip.hints, [hint]: false };
    touch(trip);
  }

  // ---------- Voyageurs ----------

  static #withOwner(trip) {
    trip.travelers ||= [];
    if (!Split.find(trip, Split.OWNER)) trip.travelers.unshift({ id: Split.OWNER, name: '' });
  }

  static addTraveler(trip, name) {
    const clean = (name || '').trim();
    if (!clean) throw new Error('Écris un prénom');
    Split.#withOwner(trip);
    const same = trip.travelers.find(t => t.name.toLowerCase() === clean.toLowerCase());
    if (same && !same.left) throw new Error(`${same.name} est déjà du voyage`);
    if (same) { delete same.left; touch(trip); return same; }
    const traveler = { id: generateId(), name: clean };
    trip.travelers.push(traveler);
    touch(trip);
    return traveler;
  }

  static rename(trip, id, name) {
    const clean = (name || '').trim();
    if (!clean) throw new Error('Écris un prénom');
    Split.#withOwner(trip);
    const traveler = Split.find(trip, id);
    if (!traveler) return;
    traveler.name = clean;
    touch(trip);
  }

  /** Cité dans les comptes : gardé de côté. Sinon, retiré. */
  static removeTraveler(trip, id) {
    if (id === Split.OWNER) throw new Error('Le voyage lui appartient');
    const used = (trip.expenses || []).some(e => e.paidBy === id || e.for?.includes(id)) || (trip.settlements || []).some(s => s.from === id || s.to === id);
    if (used) Split.find(trip, id).left = true;
    else trip.travelers = trip.travelers.filter(t => t.id !== id);
    touch(trip);
  }

  // ---------- Activation ----------

  static start(trip) { Split.#withOwner(trip); trip.split = true; touch(trip); }

  static stop(trip) { trip.split = false; touch(trip); }

  /** Dépenses notées avant « Qui a payé ». */
  static undecided(trip) { return (trip.expenses || []).filter(e => !e.paidBy); }

  /** @param {boolean} shared  partagées entre tous, ou pour la seule personne qui a créé le voyage */
  static decide(trip, shared) {
    const everyone = Split.travelers(trip).map(t => t.id);
    for (const e of Split.undecided(trip)) {
      e.paidBy = Split.OWNER;
      e.for = shared ? [...everyone] : [Split.OWNER];
    }
    touch(trip);
  }

  /** Dépenses communes à tous sauf la personne qui vient de s'ajouter. */
  static sharedWithout(trip, id) {
    const before = Split.travelers(trip).map(t => t.id).filter(x => x !== id);
    return (trip.expenses || []).filter(e => e.for && !e.for.includes(id) && before.length > 1 && before.every(x => e.for.includes(x)));
  }

  static include(trip, id) {
    for (const e of Split.sharedWithout(trip, id)) e.for = [...e.for, id];
    touch(trip);
  }

  // ---------- Une dépense ----------

  static partsOf(trip, expense) {
    const known = (expense.for || []).filter(id => Split.find(trip, id));
    return { paidBy: expense.paidBy || Split.OWNER, ids: known.length ? known : Split.travelers(trip).map(t => t.id) };
  }

  static defaults(trip) { return { paidBy: Split.me(trip), for: Split.travelers(trip).map(t => t.id) }; }

  static #isAll(trip, ids) { return Split.travelers(trip).every(t => ids.includes(t.id)); }

  /** « Payé par toi, pour vous deux » */
  static describe(trip, { paidBy, for: ids }) {
    const people = Split.travelers(trip);
    const mine = ids.includes(Split.me(trip));
    const one = ids.length === 1 ? ids[0] : null;
    let target;
    if (one) target = one === paidBy && one === Split.me(trip) ? 'toi uniquement' : Split.nameOf(trip, one);
    else if (Split.#isAll(trip, ids)) target = people.length === 2 && mine ? 'vous deux' : 'tout le monde';
    else target = `${ids.length} personnes`;
    return `Payé par ${Split.nameOf(trip, paidBy)}, pour ${target}`;
  }

  /** Dans une liste : seulement ce qui sort de l'ordinaire. Vide si c'est toi, pour tous. */
  static note(trip, expense) {
    if (!Split.isOn(trip)) return '';
    const { paidBy, ids } = Split.partsOf(trip, expense);
    const me = Split.me(trip);
    const payer = paidBy === me ? '' : `${Split.nameOf(trip, paidBy)} a payé`;
    let target = '';
    if (ids.length === 1) target = ids[0] === paidBy ? 'perso' : `pour ${Split.nameOf(trip, ids[0])}`;
    else if (!Split.#isAll(trip, ids)) target = `pour ${ids.length} personnes`;
    return [payer, target].filter(Boolean).join(', ');
  }

  // ---------- Comptes ----------

  static #unit(trip) { return 10 ** BudgetEngine.decimalsOf(trip.baseCurrency || 'EUR'); }

  static #settled(trip, s) {
    try {
      return BudgetEngine.convert({ amount: s.amount, fromCode: s.currency, toCode: trip.baseCurrency || 'EUR', currencies: trip.currencies || [] });
    } catch { return 0; }
  }

  /**
   * Par personne, dans la devise du budget : payé, sa part, solde (positif : on lui doit).
   * Les soldes s'arrondissent ensemble : leur somme vaut toujours zéro.
   */
  static balances(trip) {
    const unit = Split.#unit(trip);
    const rows = new Map((trip.travelers || []).map(t => [t.id, { id: t.id, left: !!t.left, paid: 0, share: 0, exact: 0 }]));
    const row = id => {
      if (!rows.has(id)) rows.set(id, { id, left: true, paid: 0, share: 0, exact: 0 });
      return rows.get(id);
    };
    for (const e of trip.expenses || []) {
      const amount = Number(e.convertedBaseAmount) || 0;
      const { paidBy, ids } = Split.partsOf(trip, e);
      row(paidBy).paid += amount;
      for (const id of ids) row(id).share += amount / ids.length;
    }
    for (const r of rows.values()) r.exact = (r.paid - r.share) * unit;
    for (const s of trip.settlements || []) {
      const amount = Split.#settled(trip, s) * unit;
      row(s.from).exact += amount;
      row(s.to).exact -= amount;
    }
    const list = [...rows.values()].map(r => ({ ...r, cents: Math.floor(r.exact + 1e-6) }));
    // Le plus grand reste : les centimes perdus par l'arrondi vont à qui en était le plus près
    let missing = -list.reduce((n, r) => n + r.cents, 0);
    for (const r of [...list].sort((a, b) => (b.exact - b.cents) - (a.exact - a.cents))) {
      if (missing <= 0) break;
      r.cents++;
      missing--;
    }
    const round = n => Math.round(n * unit) / unit;
    return list.filter(r => !r.left || r.paid || r.share || r.cents)
      .map(r => ({ id: r.id, left: r.left, paid: round(r.paid), share: round(r.share), net: r.cents / unit }));
  }

  /** Les remboursements qui soldent tout, du plus gros au plus petit. */
  static transfers(trip) {
    const unit = Split.#unit(trip);
    const open = Split.balances(trip).map(b => ({ id: b.id, cents: Math.round(b.net * unit) })).filter(b => b.cents);
    const transfers = [];
    while (open.length > 1) {
      open.sort((a, b) => a.cents - b.cents);
      const from = open[0];
      const to = open[open.length - 1];
      const cents = Math.min(-from.cents, to.cents);
      if (cents <= 0) break;
      transfers.push({ from: from.id, to: to.id, amount: cents / unit });
      from.cents += cents;
      to.cents -= cents;
      for (let i = open.length - 1; i >= 0; i--) if (!open[i].cents) open.splice(i, 1);
    }
    return transfers.sort((a, b) => b.amount - a.amount);
  }

  static sentence(trip, { from, to }, amount) {
    const me = Split.me(trip);
    if (from === me) return `Tu dois ${amount} à ${Split.nameOf(trip, to)}`;
    if (to === me) return `${Split.nameOf(trip, from)} te doit ${amount}`;
    return `${Split.nameOf(trip, from)} doit ${amount} à ${Split.nameOf(trip, to)}`;
  }

  static settle(trip, { from, to, amount }, date) {
    const settlement = { id: generateId(), from, to, amount, currency: trip.baseCurrency || 'EUR', date };
    trip.settlements = [...(trip.settlements || []), settlement];
    touch(trip);
    return settlement;
  }

  static unsettle(trip, id) {
    trip.settlements = (trip.settlements || []).filter(s => s.id !== id);
    touch(trip);
  }

  /** Ce qu'une dépense me coûte : ma part si le voyage se partage, son montant sinon. */
  static myShare(trip, expense) {
    const amount = Number(expense.convertedBaseAmount) || 0;
    if (!Split.isOn(trip)) return amount;
    const { ids } = Split.partsOf(trip, expense);
    return ids.includes(Split.me(trip)) ? amount / ids.length : 0;
  }
}
