import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';
import { BudgetEngine } from '../../src/domain/BudgetEngine.js';

// Module 27 : l'euro et la devise du pays, rien d'autre (REQ-5.4, REQ-5.6).
const trip = (country, baseCurrency = 'EUR', totalBudget = 600) =>
  TripService.createTrip({ country, startDate: '2027-03-01', endDate: '2027-03-04', baseCurrency, totalBudget });
const LOCAL_FIELDS = ['localCurrency', 'localSymbol', 'localRate', 'ratePair', 'totalBudgetLocal', 'totalSpentLocal', 'remainingBudgetLocal'];

describe('Devises du pays seulement (TC-MONO)', () => {
  test('TC-MONO-001 : Espagne en euros → aucune seconde devise, calculs exacts', () => {
    const t = trip('Espagne');
    assert.deepEqual(t.currencies.map(c => c.code), ['EUR']);
    BudgetEngine.addExpense(t, { label: 'Tapas', amount: 18.5, currency: 'EUR', category: 'Nourriture/Resto' });
    BudgetEngine.addExpense(t, { label: 'Métro', amount: 11.5, currency: 'EUR', category: 'Transport' });
    const s = BudgetEngine.calculateSummary(t);
    for (const field of LOCAL_FIELDS) assert.equal(s[field], null, field);
    assert.equal(s.totalSpentBase, 30);
    assert.equal(s.remainingBudgetBase, 570);
    assert.equal(s.breakdown[0].amountLocal, null);
    assert.equal(s.breakdown.reduce((n, b) => n + b.amountBase, 0), 30);
    assert.deepEqual(t.currencies.map(c => c.code), ['EUR']);
  });

  test('TC-MONO-002 : seconde devise quand elle existe', () => {
    const local = (...a) => BudgetEngine.calculateSummary(trip(...a)).localCurrency;
    assert.equal(local('Cameroun'), 'XAF');
    assert.equal(local('Cameroun', 'XAF'), 'EUR');
    assert.equal(local('France', 'XAF'), 'EUR');
    assert.equal(local('Canada'), 'CAD');
    assert.equal(local('Maroc'), 'MAD');
    assert.equal(local('Japon'), 'JPY');
  });

  test('TC-MONO-003 : ancien voyage en Espagne avec FCFA → XAF ignoré, pas effacé', () => {
    const t = trip('Espagne');
    BudgetEngine.ensureCurrency(t, 'XAF');
    BudgetEngine.addExpense(t, { label: 'Ancienne', amount: 6560, currency: 'XAF' });
    const s = BudgetEngine.calculateSummary(t);
    assert.equal(s.localCurrency, null);
    assert.equal(s.totalSpentBase, 10);
    assert.ok(t.currencies.some(c => c.code === 'XAF'));
  });

  test('TC-MONO-004 : une dépense étrangère est convertie sans créer de seconde devise', () => {
    const t = trip('Espagne');
    const e = BudgetEngine.addExpense(t, { label: 'Achat', amount: 20, currency: 'USD' });
    assert.ok(BudgetEngine.calculateSummary(t).totalSpentBase > 0);
    assert.equal(BudgetEngine.calculateSummary(t).localCurrency, null);
    BudgetEngine.deleteExpense(t, e.id);
    assert.equal(BudgetEngine.calculateSummary(t).localCurrency, null);
    assert.equal(BudgetEngine.calculateSummary(t).totalSpentBase, 0);
  });

  test('TC-MONO-005 : taux sans seconde devise', async () => {
    const t = trip('Espagne');
    assert.equal(BudgetEngine.getRatePair(t), null);
    assert.throws(() => BudgetEngine.setPairRate(t, 600), /une seule devise/);
    const r = await BudgetEngine.syncExchangeRates(t, { fetchFn: async () => ({ ok: true, json: async () => ({ rates: { USD: 1.1 } }) }) });
    assert.equal(r.success, true);
    assert.equal(r.updatedCount, 0);
  });

  test('TC-MONO-007 : devises proposées dans les écrans', () => {
    const codes = (country, base) => BudgetEngine.getSelectableCurrencies(trip(country, base)).map(c => c.code);
    assert.deepEqual(codes('Espagne'), ['EUR']);
    assert.deepEqual(codes('Grèce'), ['EUR']);
    assert.deepEqual(codes('États-Unis'), ['USD', 'EUR']);
    assert.deepEqual(codes('Canada'), ['CAD', 'EUR']);
    assert.deepEqual(codes('Cameroun'), ['XAF', 'EUR']);
    assert.deepEqual(codes("Côte d'Ivoire"), ['XOF', 'EUR']);
    assert.deepEqual(codes('Maroc'), ['MAD', 'EUR']);
    assert.deepEqual(codes('Japon'), ['JPY', 'EUR']);
    assert.deepEqual(codes('Thaïlande'), ['EUR']);
    // Ancien voyage dont le budget ou une dépense est dans une autre devise : elle reste proposée
    assert.deepEqual(codes('Espagne', 'XAF'), ['EUR', 'XAF']);
    assert.deepEqual(BudgetEngine.getSelectableCurrencies(trip('Espagne'), 'USD').map(c => c.code), ['EUR', 'USD']);
    assert.equal(BudgetEngine.roundFor('JPY', 171.6), 172);
  });
});
