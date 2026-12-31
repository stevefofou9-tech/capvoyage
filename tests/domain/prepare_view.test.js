import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { PrepareView } from '../../src/domain/PrepareView.js';
import { TodoService } from '../../src/domain/TodoService.js';
import { ReminderService } from '../../src/domain/ReminderService.js';
import { TripDates } from '../../src/domain/TripDates.js';

const TODAY = '2026-12-31';
function newTrip(country, inDays) {
  const startDate = TripDates.addDays(TODAY, inDays);
  return { country, startDate, endDate: TripDates.addDays(startDate, 6), createdAt: `${TODAY}T09:00:00.000Z`, todos: PrepareView.withDueDates(TodoService.createDefaultTodos(country, { days: 7 }), startDate) };
}
const lead = (trip, word) => { const t = trip.todos.find(x => x.title.includes(word)); return TripDates.gap(t.dueDate, trip.startDate); };

describe('Préparer (TC-CAP-003)', () => {
  test('échéances d’un nouveau voyage : transport 45 j, logement et formalités 30, santé 21, bagages 2', () => {
    const t = newTrip('Espagne', 60);
    assert.deepEqual(['Billets', 'Logement', 'Pièce', 'assurance maladie', 'Chargeur'].map(w => lead(t, w)), [45, 30, 30, 21, 2]);
    const cm = newTrip('Cameroun', 60);
    assert.deepEqual(['Billets d’avion', 'Fièvre', 'carte SIM', 'banque'].map(w => lead(cm, w)), [45, 21, 0, 7]);
    assert.ok(cm.todos.every(x => x.dueDate));
  });

  test('voyage créé 60, 10 et 0 jours avant : jamais « En retard » à la création, ni le lendemain', () => {
    for (const days of [60, 10, 0]) {
      const t = newTrip('Cameroun', days);
      for (const now of [TODAY, TripDates.addDays(TODAY, 1)]) {
        const late = t.todos.filter(x => PrepareView.due(t, x, now).late && x.dueDate < t.createdAt.slice(0, 10));
        assert.deepEqual(late, [], `départ dans ${days} jours`);
      }
      assert.equal(t.todos.some(x => PrepareView.due(t, x, TODAY).late), false);
    }
    const t = newTrip('Espagne', 10);
    assert.equal(PrepareView.due(t, t.todos.find(x => x.title.includes('Billets')), TODAY).text, 'Dès que possible');
  });

  test('une vraie échéance dépassée est en retard', () => {
    const t = newTrip('Espagne', 60);
    const tickets = t.todos.find(x => x.title.includes('Billets'));
    assert.equal(PrepareView.due(t, tickets, TODAY).text, 'Avant le 15 janvier 2027');
    assert.equal(PrepareView.due(t, tickets, '2027-01-14').text, 'Pour demain');
    assert.equal(PrepareView.due(t, tickets, '2027-01-15').text, "Aujourd'hui");
    assert.deepEqual(PrepareView.due(t, tickets, '2027-01-16'), { text: 'En retard', late: true });
  });

  test('voyage existant sans échéance : aucune ajoutée, priorité haute d’abord, « En cours » à faire', () => {
    const t = { startDate: '2026-11-01', createdAt: '2026-09-01T00:00:00Z', todos: [
      { id: 'a', title: 'Basse', priority: 'Basse', status: 'À faire' }, { id: 'b', title: 'Visa', priority: 'Haute', status: 'En cours', notes: 'evisacam' },
      { id: 'c', title: 'Faite', priority: 'Haute', status: 'Fait' }, { id: 'd', title: 'Sans priorité', status: 'À faire' }] };
    const before = JSON.stringify(t);
    const v = PrepareView.overview(t, TODAY);
    assert.deepEqual([v.next.id, v.rest.map(x => x.id), v.done.map(x => x.id), v.total], ['b', ['d', 'a'], ['c'], 4]);
    assert.ok(t.todos.every(x => PrepareView.due(t, x, TODAY) === null));
    assert.equal(JSON.stringify(t), before);
  });

  test('ordre : en retard, puis par échéance, puis sans échéance', () => {
    const t = { createdAt: '2026-01-01', todos: [
      { id: 'libre', priority: 'Haute' }, { id: 'loin', dueDate: '2027-02-01' }, { id: 'retard', dueDate: '2026-12-20' }, { id: 'proche', dueDate: '2027-01-02' }, { id: 'vite', dueDate: '2025-12-20' }] };
    const v = PrepareView.overview(t, TODAY);
    assert.deepEqual([v.next, ...v.rest].map(x => x.id), ['retard', 'vite', 'proche', 'loin', 'libre']);
    assert.deepEqual(PrepareView.overview({}, TODAY), { next: null, rest: [], done: [], total: 0 });
  });

  test('« Noter le prix » : transport et logement seulement (TC-CAP-014)', () => {
    const price = title => PrepareView.priceOf({ title });
    assert.deepEqual(['Billets de transport', 'Billets d’avion aller-retour', 'Réserver le transport', 'Vol retour'].map(price), Array(4).fill('train'));
    assert.deepEqual(['Logement réservé', 'Hôtel à Kribi', "Réserver l'hôtel"].map(price), Array(3).fill('home'));
    assert.deepEqual(['Prévoir espèces de réserve (Euros à changer en FCFA)', 'Billets de banque propres', 'Assurance voyage', 'Vaccin Fièvre Jaune', 'Volets à fermer'].map(price), Array(5).fill(null));
  });

  test('une seule alerte, la plus urgente ; les règles du lot 0 ne changent pas', () => {
    const t = newTrip('Cameroun', 5);
    const all = ReminderService.getPreTripReminders(t, TODAY);
    assert.ok(all.length >= 2);
    assert.equal(PrepareView.alert(all).priority, 'urgent');
    assert.equal(PrepareView.alert(ReminderService.getPreTripReminders(newTrip('Espagne', 2), TODAY)), null);
  });
});
