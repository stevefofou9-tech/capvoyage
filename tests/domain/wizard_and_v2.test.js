import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';
import { ReminderService } from '../../src/domain/ReminderService.js';
import { TodoService } from '../../src/domain/TodoService.js';

describe('Suite 8 : Wizard Express, Alertes & Cercles Relationnels V2 (TC-V2)', () => {

  test('TC-WIZ-001 : Initialisation express via les 4 immanquables (< 3 min)', () => {
    const trip = TripService.createTripFromWizard({
      country: 'Cameroun',
      mainCity: 'Douala',
      startDate: '2026-11-01',
      endDate: '2026-11-21',
      totalBudget: 2500,
      baseCurrency: 'EUR'
    });

    assert.equal(trip.country, 'Cameroun');
    assert.equal(trip.days.length, 21);
    assert.equal(trip.days[0].city, 'Douala');
    assert.equal(trip.totalBudget, 2500);
  });

  test('TC-WIZ-002 : Rejet si l\'un des 4 immanquables est manquant', () => {
    // Manque pays
    assert.throws(() => {
      TripService.createTripFromWizard({
        country: '',
        mainCity: 'Douala',
        startDate: '2026-11-01',
        endDate: '2026-11-21',
        totalBudget: 2000
      });
    }, /Le pays de destination est obligatoire/);

    // Manque ville principale
    assert.throws(() => {
      TripService.createTripFromWizard({
        country: 'Cameroun',
        mainCity: '',
        startDate: '2026-11-01',
        endDate: '2026-11-21',
        totalBudget: 2000
      });
    }, /La ville principale est obligatoire/);

    // Budget négatif (sans budget, le voyage se crée : TC-CAP-009)
    assert.throws(() => {
      TripService.createTripFromWizard({
        country: 'Cameroun',
        mainCity: 'Douala',
        startDate: '2026-11-01',
        endDate: '2026-11-21',
        totalBudget: -1
      });
    }, /Le budget ne peut pas être négatif/);
  });

  test('TC-REM-001 : Détection automatique des alertes d\'urgence sanitaires (Fièvre Jaune, Visa)', () => {
    const trip = TripService.createTrip({
      country: 'Cameroun',
      startDate: '2026-11-01',
      endDate: '2026-11-21'
    });
    trip.todos = TodoService.createDefaultTodos('Cameroun');

    // Référence à 8 jours avant départ
    const alerts = ReminderService.getPreTripReminders(trip, '2026-10-24');
    assert.ok(alerts.length >= 2, 'Doit détecter au moins 2 alertes critiques');

    const yellowFeverAlert = alerts.find(a => a.title.includes('Fièvre Jaune'));
    assert.ok(yellowFeverAlert);
    assert.equal(yellowFeverAlert.level, 'URGENT');

    const visaAlert = alerts.find(a => a.title.includes('Visa'));
    assert.ok(visaAlert);
  });
});

