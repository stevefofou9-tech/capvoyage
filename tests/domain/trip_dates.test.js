import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TripDates } from '../../src/domain/TripDates.js';
import { TripService } from '../../src/domain/TripService.js';

// Un séjour de 5 jours (à cheval sur le passage à l'heure d'été du 28 mars 2027), une activité par jour
function trip(startDate = '2027-03-26', endDate = '2027-03-30') {
  const t = TripService.createTrip({ country: 'Espagne', startDate, endDate, totalBudget: 500 });
  t.days.forEach((d, i) => {
    d.city = i < 3 ? 'Séville' : 'Grenade';
    d.activities = [{ id: `a${i + 1}`, dayId: d.id, title: `Jour ${i + 1}`, status: 'Confirmé', notes: `note ${i + 1}`, contactIds: ['c1'] }];
  });
  t.ideas = [{ id: 'w1', title: 'Plage' }];
  t.todos = [{ id: 't1', title: 'Vols', dueDate: '2027-02-09' }, { id: 't2', title: 'Ancienne tâche' }];
  t.expenses = [{ id: 'e1', amount: 10, currency: 'EUR', date: '2027-03-27', convertedBaseAmount: 10 }];
  return t;
}
const ids = t => [...t.days.flatMap(d => d.activities.map(a => a.id)), ...(t.ideas || []).map(a => a.id)].sort();
const ALL = ['a1', 'a2', 'a3', 'a4', 'a5', 'w1'];

describe('Dates d’un voyage (TC-CAP-004)', () => {
  const CASES = {
    'départ avancé d’un jour, retour inchangé': ['2027-03-25', '2027-03-30', -1, 0],
    'départ reculé d’un jour, retour inchangé': ['2027-03-27', '2027-03-30', 1, 1],
    'séjour raccourci': ['2027-03-26', '2027-03-28', 0, 2],
    'séjour allongé': ['2027-03-26', '2027-04-04', 0, 0],
    'déplacé d’un mois': ['2027-04-26', '2027-04-30', 31, 0],
    'réduit à un jour': ['2027-03-26', '2027-03-26', 0, 4]
  };
  for (const [name, [from, to, shift, freed]] of Object.entries(CASES)) {
    test(`${name} : rien de perdu ni de doublé, puis annulation à l’identique`, () => {
      const t = trip();
      const before = JSON.parse(JSON.stringify(t));
      const saved = TripDates.snapshot(t);
      assert.deepEqual(TripDates.change(t, from, to), { shift, freed });

      assert.deepEqual(ids(t), ALL);
      assert.equal(t.days.length, TripDates.gap(from, to) + 1);
      assert.deepEqual(t.days.map(d => d.date), t.days.map((_, i) => TripDates.addDays(from, i)));
      assert.deepEqual(t.days.map(d => d.dayNumber), t.days.map((_, i) => i + 1));
      assert.equal(new Set(t.days.map(d => d.id)).size, t.days.length, 'identifiants de jour uniques');
      t.days.forEach(d => d.activities.forEach(a => assert.equal(a.dayId, d.id)));
      assert.equal(t.days[0].activities[0].id, 'a1', 'le premier jour reste le premier jour');
      assert.equal(t.todos[0].dueDate, TripDates.addDays('2027-02-09', shift));
      assert.equal('dueDate' in t.todos[1], false, 'aucune échéance ajoutée');
      assert.deepEqual(t.expenses, before.expenses, 'les dépenses gardent leur date');
      assert.ok(t.ideas.every(a => !('dayId' in a)));

      TripDates.restore(t, saved);
      assert.deepEqual({ ...t, updatedAt: 0 }, { ...before, updatedAt: 0 });
    });
  }

  test('les jours ajoutés prolongent la dernière étape ; la note d’un jour retiré devient une envie', () => {
    const t = trip();
    TripDates.change(t, '2027-03-26', '2027-04-01');
    assert.deepEqual(TripDates.stages(t), [
      { city: 'Séville', from: '2027-03-26', to: '2027-03-28', days: 3 }, { city: 'Grenade', from: '2027-03-29', to: '2027-04-01', days: 4 }]);
    t.days[6].notes = 'Clés chez la voisine';
    TripDates.change(t, '2027-03-26', '2027-03-31');
    const note = t.ideas.find(i => i.title === 'Note du 1er avril');
    assert.equal(note.notes, 'Clés chez la voisine');
  });

  test('dates refusées : retour avant le départ, date absente', () => {
    const t = trip();
    const before = JSON.stringify(t);
    assert.throws(() => TripDates.change(t, '2027-03-26', '2027-03-25'), /retour/);
    assert.throws(() => TripDates.change(t, '2027-03-26', null), /Choisis/);
    assert.equal(JSON.stringify(t), before);
  });

  test('voyage sans envies ni tâches : annuler ne crée pas de champ', () => {
    const t = trip();
    delete t.ideas; delete t.todos;
    const saved = TripDates.snapshot(t);
    TripDates.change(t, '2027-03-26', '2027-03-27');
    assert.equal(t.ideas.length, 3);
    TripDates.restore(t, saved);
    assert.equal('ideas' in t, false);
    assert.equal(t.days.length, 5);
  });
});

describe('Étapes, nom et avancement (REQ-8.1, REQ-8.4)', () => {
  test('régler une étape par plage de jours', () => {
    const t = trip();
    TripDates.setStage(t, '2027-03-27', '2027-03-28', ' Cordoue ');
    assert.deepEqual(TripDates.stages(t).map(s => [s.city, s.days]), [['Séville', 1], ['Cordoue', 2], ['Grenade', 2]]);
    assert.throws(() => TripDates.setStage(t, '2027-03-27', '2027-03-28', '  '), /ville/);
  });

  test('nom : la ville quand elle est seule, sinon le pays', () => {
    const t = trip();
    assert.equal(TripDates.nameOf(t), 'Espagne');
    TripDates.setStage(t, t.startDate, t.endDate, 'Séville');
    assert.equal(TripDates.nameOf(t), 'Séville');
    assert.equal(TripDates.nameOf({ country: 'Pérou', days: [] }), 'Pérou');
    const color = TripDates.colorIndex(t);
    assert.ok(color >= 0 && color < 7 && color === TripDates.colorIndex(JSON.parse(JSON.stringify(t))));
  });

  test('avancement et période en clair', () => {
    const t = trip();
    assert.equal(TripDates.progress(t, '2027-03-14'), 'Dans 12 jours');
    assert.equal(TripDates.progress(t, '2027-03-25'), 'Départ demain');
    assert.equal(TripDates.progress(t, '2027-03-28'), 'Jour 3 sur 5');
    assert.equal(TripDates.progress(t, '2027-04-28'), '5 jours');
    assert.equal(TripDates.span('2026-11-01', '2026-11-21', '2026-01-01'), '1er au 21 novembre');
    assert.equal(TripDates.span('2027-03-26', '2027-03-30', '2026-12-31'), '26 au 30 mars 2027');
    assert.match(TripDates.span('2026-11-28', '2026-12-03', '2026-12-31'), /^28 nov\. au 3 déc\.$/);
    assert.match(TripDates.span('2026-12-28', '2027-01-03', '2026-12-31'), /^28 déc\. 2026 au 3 janv\. 2027$/);
  });
});
