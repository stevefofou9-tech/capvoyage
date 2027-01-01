import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Split } from '../../src/domain/Split.js';
import { BudgetEngine } from '../../src/domain/BudgetEngine.js';
import { TripService } from '../../src/domain/TripService.js';
import { YearView } from '../../src/domain/YearView.js';

function newTrip(...names) {
  const trip = TripService.createTrip({ country: 'Espagne', title: 'Barcelone', startDate: '2026-12-01', endDate: '2026-12-04', totalBudget: 900 });
  const ids = names.map(n => Split.addTraveler(trip, n).id);
  if (names.length) Split.start(trip);
  return { trip, ids };
}
const spend = (trip, amount, paidBy, ids, extra = {}) => BudgetEngine.addExpense(trip, { amount, currency: 'EUR', date: '2026-12-02', paidBy, for: ids, ...extra });
const net = trip => Object.fromEntries(Split.balances(trip).map(b => [b.id, b.net]));

describe('Qui a payé (TC-PLU, module 31)', () => {
  test('TC-PLU-001 : un voyage ordinaire n\'en montre rien', () => {
    const { trip } = newTrip();
    spend(trip, 20);
    assert.equal(Split.isOn(trip), false);
    assert.equal(Split.note(trip, trip.expenses[0]), '');
    assert.equal('paidBy' in trip.expenses[0], false);
    assert.equal(Split.suggests(trip, 'split'), false, 'avec qui non précisé');
    assert.equal(Split.suggests({ ...trip, party: 'seul' }, 'split'), false);
    trip.party = 'deux';
    assert.equal(Split.suggests(trip, 'split'), true);
    Split.dismiss(trip, 'split');
    assert.equal(Split.suggests(trip, 'split'), false);
    assert.equal(Split.suggests(trip, 'invite'), true, 'l\'autre proposition reste');
  });

  test('TC-PLU-002 : à deux, chacun sa moitié, puis remboursé', () => {
    const { trip, ids: [lea] } = newTrip('Léa');
    spend(trip, 100, 'owner', ['owner', lea]);
    spend(trip, 30, lea, ['owner', lea]);
    assert.deepEqual(net(trip), { owner: 35, [lea]: -35 });
    const [transfer] = Split.transfers(trip);
    assert.deepEqual(transfer, { from: lea, to: 'owner', amount: 35 });
    assert.equal(Split.sentence(trip, transfer, '35 €'), 'Léa te doit 35 €');
    assert.equal(Split.sentence({ ...trip, me: lea }, transfer, '35 €').startsWith('Tu dois 35 € à '), true);
    const spent = BudgetEngine.calculateSummary(trip).totalSpentBase;
    const done = Split.settle(trip, transfer, '2026-12-04');
    assert.deepEqual(Split.transfers(trip), []);
    assert.equal(BudgetEngine.calculateSummary(trip).totalSpentBase, spent, 'un remboursement n\'est pas une dépense');
    Split.unsettle(trip, done.id);
    assert.equal(Split.transfers(trip).length, 1);
  });

  test('TC-PLU-003 : les soldes s\'annulent au centime, même avec des parts qui ne tombent pas juste', () => {
    const { trip, ids } = newTrip('Léa', 'Tom');
    const all = ['owner', ...ids];
    let seed = 7;
    for (let i = 0; i < 200; i++) {
      seed = (seed * 16807) % 2147483647;
      spend(trip, (seed % 9999 + 1) / 100, all[seed % 3], all.slice(0, 1 + (seed % 3)));
    }
    const cents = Split.balances(trip).reduce((n, b) => n + Math.round(b.net * 100), 0);
    assert.equal(cents, 0);
    assert.ok(Split.transfers(trip).length <= 2, 'au plus une personne de moins que de voyageurs');
    Split.transfers(trip).forEach(t => Split.settle(trip, t, '2026-12-04'));
    assert.deepEqual(Split.transfers(trip), []);
  });

  test('TC-PLU-004 : une dépense perso compte dans le budget et ne crée pas de dette', () => {
    const { trip, ids: [lea] } = newTrip('Léa');
    const e = spend(trip, 50, lea, [lea]);
    assert.deepEqual(Split.transfers(trip), []);
    assert.equal(BudgetEngine.calculateSummary(trip).totalSpentBase, 50);
    assert.equal(Split.note(trip, e), 'Léa a payé, perso');
  });

  test('TC-PLU-005 : ce qui était déjà noté se partage ou reste à qui a créé le voyage', () => {
    for (const shared of [true, false]) {
      const { trip } = newTrip();
      spend(trip, 80);
      const lea = Split.addTraveler(trip, 'Léa').id;
      Split.start(trip);
      assert.equal(Split.undecided(trip).length, 1);
      Split.decide(trip, shared);
      assert.equal(Split.undecided(trip).length, 0);
      assert.equal(net(trip)[lea], shared ? -40 : 0);
    }
  });

  test('TC-PLU-006 : une personne ajoutée après coup ne change les comptes que si on le demande', () => {
    const { trip, ids: [lea] } = newTrip('Léa');
    spend(trip, 90, 'owner', ['owner', lea]);
    spend(trip, 10, lea, [lea]);
    const tom = Split.addTraveler(trip, 'Tom').id;
    assert.equal(net(trip)[tom], 0);
    assert.equal(Split.sharedWithout(trip, tom).length, 1, 'la dépense perso n\'est pas concernée');
    Split.include(trip, tom);
    assert.equal(net(trip)[tom], -30);
  });

  test('TC-PLU-007 : retirer quelqu\'un garde ses comptes ; sans compte, il disparaît', () => {
    const { trip, ids: [lea, tom] } = newTrip('Léa', 'Tom');
    spend(trip, 90, lea, ['owner', lea]);
    Split.removeTraveler(trip, lea);
    Split.removeTraveler(trip, tom);
    assert.deepEqual(trip.travelers.map(t => t.id), ['owner', lea]);
    assert.deepEqual(Split.travelers(trip).map(t => t.id), ['owner']);
    assert.equal(Split.transfers(trip)[0].amount, 45);
    assert.equal(Split.addTraveler(trip, 'léa').id, lea, 'de retour : la même personne');
    assert.throws(() => Split.addTraveler(trip, 'Léa'), /déjà/);
    assert.throws(() => Split.removeTraveler(trip, 'owner'));
  });

  test('TC-PLU-008 : désactiver ne perd rien, et une ancienne dépense sans payeur reste lisible', () => {
    const { trip, ids: [lea] } = newTrip('Léa');
    spend(trip, 40);
    assert.equal(net(trip)[lea], -20, 'payée par qui a créé le voyage, pour tous');
    Split.stop(trip);
    assert.equal(Split.isOn(trip), false);
    Split.start(trip);
    assert.equal(net(trip)[lea], -20);
  });

  test('TC-PLU-009 : franc CFA, soldes sans centimes', () => {
    const trip = TripService.createTrip({ country: 'Cameroun', startDate: '2026-12-01', endDate: '2026-12-04', baseCurrency: 'XAF', totalBudget: 500000 });
    Split.addTraveler(trip, 'Léa'); Split.addTraveler(trip, 'Tom'); Split.start(trip);
    spend(trip, 10000, 'owner', trip.travelers.map(t => t.id), { currency: 'XAF' });
    assert.ok(Split.balances(trip).every(b => Number.isInteger(b.net)));
    assert.equal(Split.balances(trip).reduce((n, b) => n + b.net, 0), 0);
  });

  test('TC-PLU-010 : la phrase de la saisie', () => {
    const { trip, ids: [lea] } = newTrip('Léa');
    assert.equal(Split.describe(trip, Split.defaults(trip)), 'Payé par toi, pour vous deux');
    assert.equal(Split.describe(trip, { paidBy: lea, for: ['owner'] }), 'Payé par Léa, pour toi');
    const tom = Split.addTraveler(trip, 'Tom').id;
    assert.equal(Split.describe(trip, Split.defaults(trip)), 'Payé par toi, pour tout le monde');
    assert.equal(Split.describe(trip, { paidBy: tom, for: [lea, tom] }), 'Payé par Tom, pour 2 personnes');
  });

  test('TC-PLU-011 : « Mon année » compte ma part', () => {
    const { trip, ids: [lea] } = newTrip('Léa');
    spend(trip, 100, 'owner', ['owner', lea]);
    spend(trip, 30, lea, [lea]);
    assert.equal(YearView.summary([trip], '2026', '2026-12-31').spent, 50);
    assert.equal(YearView.summary([{ ...trip, me: lea }], '2026', '2026-12-31').spent, 80);
    assert.equal(YearView.summary([{ ...trip, split: false }], '2026', '2026-12-31').spent, 130);
  });

  test('TC-PLU-012 : payeur et parts se modifient ; une personne inconnue est refusée', () => {
    const { trip, ids: [lea] } = newTrip('Léa');
    const e = spend(trip, 10, 'owner', ['owner', lea]);
    BudgetEngine.updateExpense(trip, e.id, { paidBy: lea, for: [lea] });
    assert.deepEqual([e.paidBy, e.for], [lea, [lea]]);
    assert.throws(() => spend(trip, 10, 'inconnu', ['owner']));
    assert.equal(trip.expenses.length, 1);
  });

  test('TC-PLU-013 : le lien en lecture seule ne montre ni payeur, ni voyageurs', () => {
    const { trip, ids: [lea] } = newTrip('Léa');
    spend(trip, 10, lea, ['owner', lea]);
    TripService.updateSharing(trip, { enabled: true, sections: { budget: true, contacts: true, todos: true } });
    const view = JSON.stringify(TripService.buildSharedView(trip));
    assert.equal(/paidBy|"for"|travelers|settlements|Léa/.test(view), false);
  });
});
