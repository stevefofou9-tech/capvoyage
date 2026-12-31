import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { Places } from '../../src/domain/Places.js';
import { COUNTRIES_CATALOG, GeographyData } from '../../src/domain/GeographyData.js';
import { DestinationRules, SCHENGEN_COUNTRIES } from '../../src/domain/DestinationRules.js';
import { TodoService } from '../../src/domain/TodoService.js';
import { PrepareView } from '../../src/domain/PrepareView.js';
import { TripService } from '../../src/domain/TripService.js';

// Module 29 : créer un voyage en quatre questions (REQ-8.7) et sa boussole (REQ-8.10).
describe('Villes, cap et genre de voyage (TC-CAP-009, 016)', () => {
  test('chaque ville du catalogue a une position plausible et un fuseau', () => {
    let count = 0;
    for (const { name, cities } of COUNTRIES_CATALOG) {
      assert.ok(GeographyData.getTimeZoneForCountry(name), name);
      for (const city of cities) {
        const at = Places.find(city, name);
        assert.ok(at && Math.abs(at[0]) <= 90 && Math.abs(at[1]) <= 180, `${city} sans position`);
        count++;
      }
    }
    assert.ok(count >= 60, `${count} villes`);
    assert.ok(Places.find('Athènes', 'Grèce') && Places.find('Lisbonne', 'Portugal'));
  });

  test('le cap et la distance depuis Paris sont justes', () => {
    const near = (city, country, degrees) => {
      const gap = Math.abs(Places.bearing(Places.find(city, country)) - degrees);
      assert.ok(Math.min(gap, 360 - gap) < 3, city);
    };
    near('Douala', 'Cameroun', 170);
    near('New York', 'États-Unis', 292);
    near('Tokyo', 'Japon', 33);
    assert.match(Places.far(Places.find('Douala', 'Cameroun')), /^5\s0\d\d\skm de Paris, cap sud$/);
    assert.equal(Places.far(Places.find('Paris', 'France')), '', 'pas de cap vers soi-même');
    assert.equal(Places.far(null), '');
  });

  test('chercher une ville : sans accent, par pays, et une ville absente reste possible', () => {
    assert.deepEqual(Places.search('seville').map(p => p.city), ['Séville']);
    assert.deepEqual(Places.search('port').map(p => p.city).slice(0, 1), ['Porto']);
    assert.ok(Places.search('cameroun').some(p => p.city === 'Kribi'));
    assert.deepEqual(Places.search('Cuzco'), []);
    assert.equal(Places.isKnown('ATHENES'), true);
    assert.equal(Places.isKnown('Cuzco'), false);
    assert.equal(Places.search('').length, 6);
    assert.equal(Places.search('', { visited: ['Kribi'] })[0].city, 'Kribi');
  });

  test('tous les pays se trouvent, avec les noms que les règles d’entrée connaissent', () => {
    assert.deepEqual(Places.countries('xyz'), []);
    assert.deepEqual(Places.countries('perou'), ['Pérou']);
    for (const name of SCHENGEN_COUNTRIES) {
      const [found] = Places.countries(name === 'République tchèque' ? 'Tchéquie' : name);
      assert.ok(['france', 'schengen'].includes(DestinationRules.getRules(found).zone), `${name} → ${found}`);
    }
    for (const { name } of COUNTRIES_CATALOG) assert.equal(Places.countries(name)[0], name);
  });

  test('position d’un voyage : celle choisie, sinon sa première ville connue, sinon aucune', () => {
    const trip = { country: 'Cameroun', days: [{ city: 'Village' }, { city: 'Kribi' }] };
    assert.deepEqual(Places.of(trip), [2.94, 9.91]);
    assert.deepEqual(Places.of({ ...trip, place: [1, 2] }), [1, 2]);
    assert.equal(Places.of({ country: 'Pérou', days: [{ city: 'Cuzco' }] }), null);
    assert.equal(Places.of({ ...trip, days: [], place: ['x'] }), null);
  });

  test('le genre ajuste les tâches, sans doublon, avec une échéance', () => {
    const titles = (country, type) => TodoService.createDefaultTodos(country, { types: type ? [type] : [] }).map(t => t.title);
    const plain = titles('Espagne');
    assert.deepEqual(titles('Espagne', 'city').filter(t => !plain.includes(t)), ['Réserver les visites']);
    assert.deepEqual(titles('Espagne', 'hill').filter(t => !plain.includes(t)), ['Chaussures de marche', 'Regarder la météo']);
    assert.deepEqual(titles('Espagne', 'sun').filter(t => !plain.includes(t)), ['Crème solaire et maillot']);
    const route = titles('Pérou', 'route');
    assert.ok(route.includes('Réserver le logement de chaque étape') && !route.includes('Logement réservé'));
    assert.equal(titles('Cameroun', 'family').filter(t => /cadeaux/i.test(t)).length, 1);
    for (const type of ['city', 'sun', 'hill', 'family', 'route', null]) {
      for (const country of ['France', 'Espagne', 'Cameroun', 'Pérou']) {
        const list = titles(country, type);
        assert.equal(new Set(list).size, list.length);
      }
    }
    const due = PrepareView.withDueDates(TodoService.createDefaultTodos('Espagne', { types: ['city'] }), '2027-06-30');
    assert.equal(due.find(t => t.title === 'Réserver les visites').dueDate, '2027-06-16');
    assert.equal(PrepareView.priceOf({ title: 'Réserver le logement de chaque étape' }), 'home');
  });

  test('créer sans budget ; genre, compagnie et position gardés, le reste ignoré', () => {
    const base = { country: 'Pérou', mainCity: 'Cuzco', startDate: '2027-05-01', endDate: '2027-05-03' };
    const trip = TripService.createTripFromWizard({ ...base, type: 'route', party: 'deux', place: [-13.5, -72] });
    assert.deepEqual([trip.totalBudget, trip.types, trip.party, trip.place], [0, ['route'], 'deux', [-13.5, -72]]);
    assert.deepEqual(trip.currencies.map(c => c.code), ['EUR'], 'devise inconnue : euro seul');
    const odd = TripService.createTripFromWizard({ ...base, type: 'x', party: '<b>', place: ['1', null] });
    assert.deepEqual([odd.types, odd.party, odd.place], [undefined, undefined, undefined]);
    assert.throws(() => TripService.createTripFromWizard({ ...base, totalBudget: -5 }), /négatif/);
  });
});
