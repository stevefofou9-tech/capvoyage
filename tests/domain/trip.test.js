import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';

describe('Suite 2 : Configuration du Voyage & Calendrier (TC-TRIP)', () => {

  test('TC-TRIP-001 : Génération automatique des 21 journées', () => {
    const trip = TripService.createTrip({
      country: 'Cameroun',
      title: 'Séjour Cameroun 2026',
      startDate: '2026-11-01',
      endDate: '2026-11-21',
      baseCurrency: 'EUR',
      totalBudget: 2500
    });

    assert.equal(trip.country, 'Cameroun');
    assert.equal(trip.days.length, 21, 'Doit générer exactement 21 journées');
    assert.equal(trip.days[0].dayNumber, 1);
    assert.equal(trip.days[0].date, '2026-11-01');
    assert.equal(trip.days[20].dayNumber, 21);
    assert.equal(trip.days[20].date, '2026-11-21');

    // Vérification de la configuration des devises (EUR + XAF)
    assert.equal(trip.baseCurrency, 'EUR');
    const xaf = trip.currencies.find(c => c.code === 'XAF');
    assert.ok(xaf, 'Devise XAF présente');
    assert.equal(xaf.rateToBase, 655.957);
  });

  test('TC-TRIP-002 : Rejet des plages de dates invalides', () => {
    assert.throws(() => {
      TripService.createTrip({
        country: 'Cameroun',
        startDate: '2026-11-21',
        endDate: '2026-11-01'
      });
    }, /La date de fin ne peut pas être antérieure/);
  });

  test('TC-TRIP-003 : Affectation et mise à jour des villes étapes par jour', () => {
    const trip = TripService.createTrip({
      country: 'Cameroun',
      startDate: '2026-11-01',
      endDate: '2026-11-21'
    });

    // Affectation par plage
    TripService.assignCityToRange(trip, 1, 7, 'Douala');
    TripService.assignCityToRange(trip, 8, 14, 'Yaoundé');
    TripService.assignCityToRange(trip, 15, 20, 'Kribi');
    TripService.assignCityToDay(trip, 21, 'Douala');

    assert.equal(trip.days[0].city, 'Douala');
    assert.equal(trip.days[6].city, 'Douala');
    assert.equal(trip.days[7].city, 'Yaoundé');
    assert.equal(trip.days[14].city, 'Kribi');
    assert.equal(trip.days[20].city, 'Douala');
  });
});

