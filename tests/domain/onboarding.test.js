import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';

describe('Suite Onboarding Express & Configuration Dynamique (Onboarding & Wizard)', () => {

  test('ONB-01 : Validation des 4 immanquables lors du Wizard (< 3 min)', () => {
    // Cas nominal
    const trip = TripService.createTripFromWizard({
      country: 'Sénégal',
      mainCity: 'Dakar',
      startDate: '2026-12-01',
      endDate: '2026-12-10',
      totalBudget: 1800,
      baseCurrency: 'EUR'
    });

    assert.equal(trip.country, 'Sénégal');
    assert.equal(trip.days.length, 10);
    assert.equal(trip.totalBudget, 1800);
    assert.equal(trip.days[0].city, 'Dakar');
    assert.equal(trip.days[9].city, 'Dakar');
  });

  test('ONB-02 : Rejet si l\'un des 4 immanquables est manquant', () => {
    // Manque pays
    assert.throws(() => {
      TripService.createTripFromWizard({
        country: '',
        mainCity: 'Dakar',
        startDate: '2026-12-01',
        endDate: '2026-12-10',
        totalBudget: 1500
      });
    }, /Le pays de destination est obligatoire/);

    // Manque ville
    assert.throws(() => {
      TripService.createTripFromWizard({
        country: 'Sénégal',
        mainCity: '',
        startDate: '2026-12-01',
        endDate: '2026-12-10',
        totalBudget: 1500
      });
    }, /La ville principale est obligatoire/);

    // Budget négatif (sans budget, le voyage se crée : TC-CAP-009)
    assert.throws(() => {
      TripService.createTripFromWizard({
        country: 'Sénégal',
        mainCity: 'Dakar',
        startDate: '2026-12-01',
        endDate: '2026-12-10',
        totalBudget: -1
      });
    }, /Le budget ne peut pas être négatif/);
  });
});

