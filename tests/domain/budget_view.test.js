import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';
import { BudgetEngine } from '../../src/domain/BudgetEngine.js';
import { BudgetView } from '../../src/domain/BudgetView.js';
import { AmountInput } from '../../src/domain/AmountInput.js';
import { tripV23 } from './fixtures/trip_v23.js';

// Module 28 : budget, saisie et lecture (REQ-5.2, 5.3, 5.7 à 5.10). Aucun navigateur ici.
const spain = (over = {}) => ({
  ...TripService.createTrip({ country: 'Espagne', startDate: '2027-05-05', endDate: '2027-05-08', baseCurrency: 'EUR', totalBudget: 900 }),
  ...over
});
const spend = (t, amount, extra = {}) => BudgetEngine.addExpense(t, { label: '', amount, currency: 'EUR', category: 'Autre', date: '2027-05-05', ...extra });

describe('Budget : règles et calculs (TC-DEP)', () => {
  test('TC-DEP-001 : voyage au Cameroun de la v2.3, mêmes chiffres, aucune dépense réécrite', () => {
    const t = tripV23();
    const before = JSON.stringify(t.expenses);
    const s = BudgetEngine.calculateSummary(t);
    const v = BudgetView.overview(t, '2026-11-10');
    // Valeurs relevées sur le moteur de la v2.3
    assert.equal(s.totalSpentBase, 2157.87);
    assert.equal(s.remainingBudgetBase, 342.13);
    assert.equal(s.totalSpentLocal, 1415470);
    assert.equal(s.remainingBudgetLocal, 224423);
    assert.deepEqual(s.breakdown.map(b => b.amountBase), [334.5, 298.56, 282.22, 262.64, 246.3, 226.69, 210.36, 174.43, 122.17]);
    assert.equal(v.kind, 'left');
    assert.equal(v.amount, 342.13);
    assert.equal(v.amountLocal, 224423);
    assert.equal(v.spent, 2157.87);
    BudgetView.days(t);
    assert.equal(JSON.stringify(t.expenses), before);
  });

  test('TC-DEP-002 : huit catégories affichées, « Autre » reçoit les frais bancaires et l’inconnu', () => {
    const t = tripV23();
    t.expenses.push({ id: 'x1', label: 'Ancienne', amount: 10, currency: 'EUR', convertedBaseAmount: 10, category: 'Restaurant', date: '2026-11-02' });
    t.expenses.push({ id: 'x2', label: 'Sans catégorie', amount: 5, currency: 'EUR', convertedBaseAmount: 5, date: '2026-11-02' });
    const groups = BudgetView.groups(t);
    assert.equal(groups.length, 8);
    const more = groups.find(g => g.key === 'more');
    assert.equal(more.amount, Number((262.64 + 226.69 + 15).toFixed(2)));
    const total = Number(groups.reduce((n, g) => n + g.amount, 0).toFixed(2));
    assert.equal(total, BudgetEngine.calculateSummary(t).totalSpentBase);
    assert.deepEqual(groups.map(g => g.amount), groups.map(g => g.amount).sort((a, b) => b - a));
    assert.equal(BudgetView.CATEGORIES.map(c => c.label).join(), 'Manger,Transport,Logement,Sorties,Achats,Santé,Internet,Autre');
    assert.equal(BudgetView.categoryOf({ category: 'toString' }).key, 'more');
  });

  test('TC-DEP-003 : reste par jour, aujourd’hui compris', () => {
    const t = spain();
    spend(t, 520.9);
    const perDay = day => BudgetView.overview(t, day).perDay;
    assert.equal(perDay('2027-05-04'), 94);
    assert.equal(perDay('2027-05-05'), 94);
    assert.equal(perDay('2027-05-06'), 126);
    assert.equal(perDay('2027-05-08'), 379);
    assert.equal(perDay('2027-05-09'), null);
  });

  test('TC-DEP-004 : reste par jour, cas limites (jamais plus que le reste)', () => {
    const over = spain({ totalBudget: 100 });
    spend(over, 120);
    const o = BudgetView.overview(over, '2027-05-06');
    assert.equal(o.kind, 'over');
    assert.equal(o.amount, 20);
    assert.equal(o.perDay, null);

    const none = spain({ totalBudget: 0 });
    spend(none, 40);
    assert.equal(BudgetView.overview(none, '2027-05-06').kind, 'spent');
    assert.equal(BudgetView.overview(none, '2027-05-06').perDay, null);
    assert.equal(BudgetView.overview(none, '2027-05-20').average, 10);

    const small = spain({ totalBudget: 9.99 });
    assert.equal(BudgetView.overview(small, '2027-05-07').perDay, 4.99);

    const oneDay = spain({ endDate: '2027-05-05', totalBudget: 57.8 });
    assert.equal(BudgetView.overview(oneDay, '2027-05-05').perDay, 57);
    assert.equal(BudgetView.overview(spain({ totalBudget: 29 }), '2027-05-08').perDay, 29);
    // Budget épuisé au centime près : ni dépassement, ni « 0 € par jour »
    const empty = spain({ totalBudget: 50 });
    spend(empty, 50);
    assert.deepEqual([BudgetView.overview(empty, '2027-05-06').kind, BudgetView.overview(empty, '2027-05-06').perDay], ['left', null]);
    // Devise sans centimes
    const cfa = { ...tripV23(), baseCurrency: 'XAF', totalBudget: 7, expenses: [] };
    assert.equal(BudgetView.overview(cfa, '2026-11-20').perDay, 3);
  });

  test('TC-DEP-005 : devise proposée selon le moment', () => {
    const cm = tripV23();
    const propose = day => BudgetView.proposedCurrency(cm, day);
    assert.equal(propose('2026-10-31'), 'EUR');
    assert.equal(propose('2026-11-01'), 'XAF');
    assert.equal(propose('2026-11-21'), 'XAF');
    assert.equal(propose('2026-11-22'), 'XAF');
    for (const day of ['2027-05-01', '2027-05-06', '2027-06-01']) assert.equal(BudgetView.proposedCurrency(spain(), day), 'EUR');
  });

  test('TC-DEP-006 : date proposée à l’heure de la destination', () => {
    const tokyo = { ...spain(), country: 'Japon' };
    const paris23h = new Date('2027-05-05T21:00:00Z');
    assert.equal(BudgetView.today(tokyo, paris23h), '2027-05-06');
    assert.equal(BudgetView.proposedDate(tokyo, '2027-05-06'), '2027-05-06');
    assert.equal(BudgetView.proposedDate(tokyo, '2027-05-01'), '2027-05-01');
    assert.equal(BudgetView.proposedDate(tokyo, '2027-06-02'), '2027-05-08');
  });

  test('TC-DEP-007 : libellé facultatif, la catégorie nomme la dépense', () => {
    const t = spain();
    const e = BudgetEngine.addExpense(t, { amount: 12, currency: 'EUR', category: 'Nourriture/Resto', date: '2027-05-05' });
    assert.equal(e.label, '');
    assert.equal(BudgetView.titleOf(e), 'Manger');
    assert.equal(BudgetEngine.addExpense(t, { label: '   ', amount: 1, currency: 'EUR' }).label, '');
    BudgetEngine.updateExpense(t, e.id, { label: ' Tapas ' });
    assert.equal(BudgetView.titleOf(e), 'Tapas');
    BudgetEngine.updateExpense(t, e.id, { label: '' });
    assert.equal(BudgetView.titleOf(e), 'Manger');
  });

  test('TC-DEP-008 : montants refusés et arrondis', () => {
    const t = spain();
    for (const amount of [0, 0.004, -5, NaN, Infinity]) assert.throws(() => spend(t, amount), /strictement positif/, String(amount));
    assert.equal(spend(t, 18.999).amount, 19);
    const cm = tripV23();
    assert.equal(BudgetEngine.addExpense(cm, { amount: 1250000, currency: 'XAF' }).amount, 1250000);
    assert.equal(BudgetEngine.addExpense(cm, { amount: 1500.4, currency: 'XAF' }).amount, 1500);
    const e = spend(t, 10);
    assert.throws(() => BudgetEngine.updateExpense(t, e.id, { amount: 0.001 }), /strictement positif/);
    assert.equal(e.amount, 10);
  });

  test('TC-DEP-009 : budget retiré, jamais « dépassé » sans budget, total toujours lisible', () => {
    const t = spain();
    BudgetEngine.setBudget(t, { amount: 0, currency: 'EUR' });
    assert.equal(t.totalBudget, 0);
    spend(t, 10);
    assert.equal(BudgetEngine.calculateSummary(t).isOverBudget, false);
    assert.throws(() => BudgetEngine.setBudget(t, { amount: -1 }), /négatif/);
    assert.throws(() => BudgetEngine.setBudget(t, { amount: 'abc' }), /négatif/);
    BudgetEngine.setBudget(t, { amount: 5 });
    assert.equal(BudgetEngine.calculateSummary(t).isOverBudget, true);

    const cm = tripV23();
    cm.expenses.push({ id: 'thb', label: 'Bangkok', amount: 100, currency: 'THB', category: 'Autre', date: '2026-11-02' });
    const s = BudgetEngine.calculateSummary(cm);
    assert.equal(s.totalSpentBase, 2157.87);
    assert.equal(s.totalSpentLocal, 1415470);
    assert.ok(BudgetView.groups(cm).every(g => Number.isFinite(g.amount)));
  });

  test('TC-DEP-010 : pavé, touche par touche', () => {
    const type = (keys, decimals = 2, start = '', fresh = false) =>
      [...keys].reduce((s, k) => AmountInput.press(s, k, decimals), { text: start, fresh }).text;
    assert.equal(type('05'), '5');
    assert.equal(type('00'), '0');
    assert.equal(type(',5'), '0,5');
    assert.equal(type('1,2,3'), '1,23');
    assert.equal(type('1,234'), '1,23');
    assert.equal(type('1234567890'), '123456789');
    assert.equal(type('123456789,12'), '123456789,12');
    assert.equal(type('12,', 0), '12');
    assert.equal(type('<'), '');
    assert.equal(type('12<'), '1');
    assert.equal(type('7', 2, '18,50', true), '7');
    assert.equal(type('78', 2, '18,50', true), '78');
    assert.equal(type('<', 2, '18,50', true), '18,5');
    assert.equal(type('x'), '');
    assert.equal(AmountInput.forDecimals('18,50', 0), '18');
    assert.equal(AmountInput.forDecimals('18,50', 2), '18,50');
    assert.equal(AmountInput.valueOf('18,5'), 18.5);
    assert.equal(AmountInput.valueOf('0,'), 0);
    assert.equal(AmountInput.valueOf(''), 0);
    assert.equal(AmountInput.fromNumber(18.5, 2), '18,50');
    assert.equal(AmountInput.fromNumber(900, 2), '900');
    assert.equal(AmountInput.fromNumber(6559.57, 0), '6560');
  });

  test('TC-DEP-019 : tri par date, futur en tête, « Sans date » à la fin', () => {
    const t = spain();
    const add = (label, date) => t.expenses.push({ id: label, label, amount: 10, currency: 'EUR', convertedBaseAmount: 10, category: 'Autre', date });
    add('a', '2027-05-05'); add('sans', undefined); add('b', '2027-05-06'); add('futur', '2027-08-01'); add('c', '2027-05-05');
    assert.deepEqual(BudgetView.sorted(t).map(e => e.id), ['futur', 'b', 'c', 'a', 'sans']);
    const days = BudgetView.days(t);
    assert.deepEqual(days.map(d => [d.date, d.total]), [['2027-08-01', 10], ['2027-05-06', 10], ['2027-05-05', 20], ['', 10]]);
    assert.deepEqual(BudgetView.days(t, 'food'), []);
  });

  test('TC-DEP-021 : montants et dates écrits en clair', () => {
    const plain = s => s.replace(/[\u00a0\u202f]/g, ' ');
    const m = (n, c) => plain(BudgetView.money(n, c));
    assert.equal(m(18.5, 'EUR'), '18,50 €');
    assert.equal(m(900, 'EUR'), '900 €');
    assert.equal(m(1905.6, 'EUR'), '1 905,60 €');
    assert.equal(m(1250000, 'XAF'), '1 250 000 FCFA');
    assert.equal(m(-20, 'EUR'), '-20 €');
    const day = d => BudgetView.dayLabel(d, '2027-05-06');
    assert.deepEqual([day('2027-05-06'), day('2027-05-05'), day('')], ["Aujourd'hui", 'Hier', 'Sans date']);
    assert.equal(BudgetView.dayLabel('2027-05-01', '2027-05-06', true), 'Samedi 1er mai');
    assert.equal(BudgetView.until('2027-05-08', '2027-05-06'), "jusqu'à samedi");
    assert.equal(BudgetView.until('2027-05-06', '2027-05-06'), "pour aujourd'hui");
    assert.equal(BudgetView.until('2027-05-07', '2027-05-06'), "jusqu'à demain");
    assert.equal(BudgetView.until('2027-05-21', '2027-05-06'), "jusqu'au 21 mai");
  });
});
