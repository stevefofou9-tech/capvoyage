import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { YearView } from '../../src/domain/YearView.js';
import { TripStore } from '../../src/domain/TripStore.js';

const TODAY = '2026-12-31';
const expense = (amount, category = 'Transport', extra = {}) => ({ id: `e${Math.random()}`, amount, currency: 'EUR', category, convertedBaseAmount: amount, date: TODAY, ...extra });
const trip = (id, startDate, endDate, expenses = [], extra = {}) => ({ id, country: 'Espagne', days: [{ city: id }], startDate, endDate, baseCurrency: 'EUR', currencies: [{ code: 'EUR', rateToBase: 1 }], expenses, createdAt: `2026-01-0${id.length}T00:00:00Z`, ...extra });

describe('Accueil et Mon année (TC-CAP-006)', () => {
  test('année du départ, voyages à venir exclus, jours écoulés, taux de chaque voyage', () => {
    const trips = [
      trip('over', '2025-12-28', '2026-01-03', [expense(70)]),          // à cheval : compte en 2025
      trip('live', '2026-12-30', '2027-01-08', [expense(40, 'Nourriture/Resto')]), // en cours : 2 jours
      trip('soon', '2027-02-01', '2027-02-05', [expense(500)]),         // à venir
      trip('cfa', '2026-03-01', '2026-03-10', [expense(65595.7, 'Hébergement', { currency: 'XAF' })], { baseCurrency: 'XAF', currencies: [{ code: 'EUR', rateToBase: 1 }, { code: 'XAF', rateToBase: 655.957 }] }),
      trip('free', '2026-05-01', '2026-05-02')                          // rien dépensé : ne compte pas
    ];
    assert.deepEqual(YearView.years(trips, TODAY), ['2026', '2025']);
    const y = YearView.summary(trips, '2026', TODAY);
    assert.deepEqual(y.rows.map(r => [r.trip.id, r.days, r.spent, r.perDay]), [['live', 2, 40, 20], ['cfa', 10, 100, 10]]);
    assert.deepEqual([y.spent, y.days, y.perDay, y.skipped], [140, 12, 12, 0]);
    assert.deepEqual(y.groups.map(g => [g.key, g.amount, g.percentage]), [['home', 100, 71], ['food', 40, 29]]);
    assert.deepEqual(YearView.summary(trips, '2025', TODAY).rows.map(r => r.days), [7]);
  });

  test('dépense non convertible signalée ; aucun voyage, aucune division par zéro', () => {
    const odd = trip('odd', '2026-04-01', '2026-04-02', [expense(10), expense(900, 'Autre', { currency: 'THB', convertedBaseAmount: undefined })]);
    const y = YearView.summary([odd], '2026', TODAY);
    assert.deepEqual([y.spent, y.skipped], [10, 1]);
    assert.deepEqual(YearView.years([], TODAY), []);
    const none = YearView.summary([], '2026', TODAY);
    assert.deepEqual([none.spent, none.days, none.perDay, none.groups], [0, 0, 0, []]);
  });

  test('l’accueil montre le voyage en cours, sinon le prochain', () => {
    const [a, b, c, d] = [trip('a', '2026-12-30', '2027-01-01'), trip('b', '2027-01-10', '2027-01-12'), trip('c', '2027-02-10', '2027-02-12'), trip('d', '2026-02-10', '2026-02-12')];
    const ids = v => [v.first?.id, v.next.map(t => t.id), v.past.map(t => t.id)];
    assert.deepEqual(ids(YearView.home([d, c, b, a], TODAY)), ['a', ['b', 'c'], ['d']]);
    assert.deepEqual(ids(YearView.home([d, c, b], TODAY)), ['b', ['c'], ['d']]);
    assert.deepEqual(ids(YearView.home([d], TODAY)), [undefined, [], ['d']]);
  });

  test('sept voyages, sept couleurs ; ajouter un voyage ne change pas celles des autres', () => {
    const list = Array.from({ length: 7 }, (_, i) => trip(`v${i}`, '2027-01-01', '2027-01-02', [], { createdAt: `2026-01-0${i + 1}` }));
    const colors = YearView.colors(list);
    assert.equal(new Set(colors.values()).size, 7);
    const more = YearView.colors([trip('neuf', '2027-01-01', '2027-01-02', [], { createdAt: '2026-06-01' }), ...list]);
    for (const [id, color] of colors) assert.equal(more.get(id), color);
    assert.ok(more.get('neuf') >= 0 && more.get('neuf') < 7);
  });
});

describe('Voyages gardés sur l’appareil (TC-CAP-010)', () => {
  const memory = (initial = {}) => {
    const map = new Map(Object.entries(initial));
    return { map, full: false, getItem: k => map.get(k) ?? null, removeItem: k => map.delete(k), setItem(k, v) { if (this.full) throw new Error('QuotaExceededError'); map.set(k, v); } };
  };
  const open = storage => new TripStore({ storage, key: 'new', legacyKey: 'old' });

  test('l’ancien rangement à un seul voyage est repris une fois, sans écraser une copie plus récente', () => {
    const storage = memory({ old: JSON.stringify({ id: 'x', totalBudget: 1 }) });
    assert.equal(open(storage).get('x').totalBudget, 1);
    assert.equal(storage.getItem('old'), null);
    storage.setItem('old', JSON.stringify({ id: 'x', totalBudget: 99 }));
    assert.equal(open(storage).get('x').totalBudget, 1);
  });

  test('ancien rangement illisible, collection abîmée : on repart de vide sans erreur', () => {
    assert.deepEqual(open(memory({ old: '{oups' })).list(), []);
    assert.deepEqual(open(memory({ new: '[1]' })).list(), []);
  });

  test('stockage plein : l’ancien rangement n’est pas retiré, le voyage reste lisible', () => {
    const storage = memory({ old: JSON.stringify({ id: 'x' }) });
    storage.full = true;
    const store = open(storage);
    assert.ok(store.get('x'));
    assert.ok(storage.getItem('old'));
    assert.equal(store.put({ id: 'y' }), false);
  });

  test('la liste du serveur remplace tout, sauf ce qui n’est pas encore envoyé', () => {
    const store = open(memory());
    store.put({ id: 'a', v: 'ici' }); store.put({ id: 'b', v: 'ici' }); store.put({ id: 'neuf', v: 'ici' }); store.put({ id: 'parti', v: 'ici' });
    store.replace([{ id: 'a', v: 'serveur' }, { id: 'b', v: 'serveur' }], id => ['b', 'neuf'].includes(id));
    assert.deepEqual(store.list().map(t => [t.id, t.v]), [['a', 'serveur'], ['b', 'ici'], ['neuf', 'ici']]);
  });
});
