import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TripMerge } from '../../src/domain/TripMerge.js';
import { TripDates } from '../../src/domain/TripDates.js';
import { TripService } from '../../src/domain/TripService.js';
import { ActivityService } from '../../src/domain/ActivityService.js';
import { BudgetEngine } from '../../src/domain/BudgetEngine.js';
import { SyncQueue } from '../../src/domain/SyncQueue.js';

const clone = v => JSON.parse(JSON.stringify(v));
function trio() {
  const base = TripService.createTripFromWizard({ country: 'Espagne', mainCity: 'Barcelone', startDate: '2026-12-01', endDate: '2026-12-04', totalBudget: 900 });
  base.version = 1;
  base.ideas = [];
  base.todos = [{ id: 't1', title: 'Billets', status: 'À faire' }, { id: 't2', title: 'Valise', status: 'À faire' }];
  BudgetEngine.addExpense(base, { amount: 10, currency: 'EUR' });
  base.days[0].activities.push({ id: 'a1', title: 'Musée', dayId: base.days[0].id, time: '10:00' });
  return { base, theirs: clone(base), mine: clone(base) };
}
const titles = trip => [...trip.days.flatMap(d => d.activities.map(a => `${d.date} ${a.title}`)), ...(trip.ideas || []).map(a => `envie ${a.title}`)].sort();
const spend = (trip, amount) => BudgetEngine.addExpense(trip, { amount, currency: 'EUR' });

describe('Fusion de deux copies (TC-PLU, module 31)', () => {
  test('TC-PLU-020 : deux dépenses notées en même temps sont gardées toutes les deux', () => {
    const { base, theirs, mine } = trio();
    spend(theirs, 20); spend(mine, 30);
    const before = [base, theirs, mine].map(clone);
    const merged = TripMerge.merge(base, theirs, mine);
    assert.deepEqual(merged.expenses.map(e => e.amount), [10, 20, 30]);
    assert.deepEqual([base, theirs, mine], before, 'les copies ne changent pas');
  });

  test('TC-PLU-021 : le même envoi répété ne double rien', () => {
    const { base, mine } = trio();
    spend(mine, 30);
    assert.deepEqual(TripMerge.merge(base, mine, mine).expenses, mine.expenses);
  });

  test('TC-PLU-022 : supprimer d\'un côté supprime ; modifié de l\'autre, l\'élément reste', () => {
    const { base, theirs, mine } = trio();
    mine.todos.shift();
    assert.deepEqual(TripMerge.merge(base, theirs, mine).todos.map(t => t.id), ['t2']);
    assert.deepEqual(TripMerge.merge(base, mine, theirs).todos.map(t => t.id), ['t2']);
    theirs.todos[0].status = 'Fait';
    assert.deepEqual(TripMerge.merge(base, theirs, mine).todos.map(t => [t.id, t.status]), [['t1', 'Fait'], ['t2', 'À faire']]);
  });

  test('TC-PLU-023 : deux champs d\'une même dépense se combinent ; le même champ : la dernière reçue', () => {
    const { base, theirs, mine } = trio();
    theirs.expenses[0].label = 'Tapas';
    mine.expenses[0].category = 'Transport';
    let [e] = TripMerge.merge(base, theirs, mine).expenses;
    assert.deepEqual([e.label, e.category], ['Tapas', 'Transport']);
    mine.expenses[0].label = 'Métro';
    [e] = TripMerge.merge(base, theirs, mine).expenses;
    assert.equal(e.label, 'Métro');
  });

  test('TC-PLU-024 : une activité déplacée par l\'un et modifiée par l\'autre n\'est jamais en double', () => {
    const { base, theirs, mine } = trio();
    const [moved] = theirs.days[0].activities.splice(0);
    theirs.days[2].activities.push({ ...moved, dayId: theirs.days[2].id });
    mine.days[0].activities[0].title = 'Musée Picasso';
    assert.deepEqual(titles(TripMerge.merge(base, theirs, mine)), ['2026-12-03 Musée Picasso']);
    assert.deepEqual(titles(TripMerge.merge(base, mine, theirs)), ['2026-12-03 Musée Picasso']);
  });

  test('TC-PLU-025 : l\'un change les dates, l\'autre ajoute une activité', () => {
    for (const swap of [false, true]) {
      const { base, theirs, mine } = trio();
      TripDates.change(theirs, '2026-12-10', '2026-12-11');
      mine.days[1].activities.push({ id: 'a2', title: 'Plage', dayId: mine.days[1].id });
      mine.days[3].activities.push({ id: 'a3', title: 'Tapas', dayId: mine.days[3].id });
      const merged = swap ? TripMerge.merge(base, mine, theirs) : TripMerge.merge(base, theirs, mine);
      assert.deepEqual([merged.startDate, merged.endDate, merged.days.length], ['2026-12-10', '2026-12-11', 2]);
      assert.deepEqual(titles(merged), ['2026-12-10 Musée', '2026-12-11 Plage', 'envie Tapas'], 'le jour retiré rend une envie');
    }
  });

  test('TC-PLU-026 : les deux changent les dates : un seul séjour, cohérent', () => {
    const { base, theirs, mine } = trio();
    TripDates.change(theirs, '2026-12-01', '2026-12-08');
    TripDates.change(mine, '2026-11-30', '2026-12-04');
    const merged = TripMerge.merge(base, theirs, mine);
    assert.equal(merged.days.length, TripDates.length(merged));
    assert.equal(merged.days[0].date, merged.startDate);
    assert.equal(merged.days.at(-1).date, merged.endDate);
    assert.equal(merged.startDate, '2026-11-30');
  });

  test('TC-PLU-027 : un taux changé par l\'un vaut pour la dépense ajoutée par l\'autre, sans ressusciter une dépense', () => {
    const base = TripService.createTrip({ country: 'Maroc', startDate: '2026-12-01', endDate: '2026-12-04', totalBudget: 900 });
    BudgetEngine.addExpense(base, { amount: 100, currency: 'MAD' });
    const theirs = clone(base); const mine = clone(base);
    BudgetEngine.setCurrencyRate(theirs, 'MAD', 10);
    mine.expenses = [];
    BudgetEngine.addExpense(mine, { amount: 200, currency: 'MAD' });
    const merged = TripMerge.merge(base, theirs, mine);
    assert.deepEqual(merged.expenses.map(e => [e.amount, e.convertedBaseAmount]), [[200, 20]]);
  });

  test('TC-PLU-028 : une modification faite pendant l\'envoi est reposée sur la copie fusionnée', async () => {
    const { base, theirs, mine } = trio();
    spend(theirs, 20); spend(mine, 30);
    const store = new Map();
    const sent = [];
    const saved = [];
    let queue;
    const later = clone(mine);
    spend(later, 40);
    queue = new SyncQueue({
      storage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) },
      transport: async (trip, baseVersion) => {
        sent.push({ amounts: trip.expenses.map(e => e.amount), baseVersion });
        if (sent.length > 1) return { status: 'ok', trip: { ...trip, version: 4 } };
        queue.enqueue(later, 1); // notée pendant l'envoi
        return { status: 'ok', merged: true, trip: { ...TripMerge.merge(base, theirs, trip), version: 3 } };
      },
      onSaved: (trip, local) => saved.push(local?.expenses.map(e => e.amount))
    });
    queue.enqueue(mine, 1);
    await queue.flush();
    assert.deepEqual(sent, [{ amounts: [10, 30], baseVersion: 1 }, { amounts: [10, 20, 30, 40], baseVersion: 3 }]);
    assert.deepEqual(saved[0], [10, 20, 30, 40], 'le téléphone montre la copie rebasée');
  });
});
