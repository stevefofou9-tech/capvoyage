import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';
import { NowService } from '../../src/domain/NowService.js';

const trip = () => TripService.createTrip({ country: 'Cameroun', startDate: '2026-11-01', endDate: '2026-11-21' });

describe('Suite 24 : Jour courant et rappel (TC-NOW)', () => {
  test('TC-NOW-001 : pendant le séjour -> Jour 8', () => {
    const r = NowService.getCurrentDay(trip(), new Date('2026-11-08T10:00:00Z'));
    assert.deepEqual([r.phase, r.dayNumber], ['during', 8]);
  });
  test('TC-NOW-002 : avant le départ -> Jour 1 + J-7', () => {
    const r = NowService.getCurrentDay(trip(), new Date('2026-10-25T10:00:00Z'));
    assert.deepEqual([r.phase, r.dayNumber, r.daysUntilStart], ['before', 1, 7]);
  });
  test('TC-NOW-003 : après le retour -> dernier jour', () => {
    const r = NowService.getCurrentDay(trip(), new Date('2026-11-30T10:00:00Z'));
    assert.deepEqual([r.phase, r.dayNumber], ['after', 21]);
  });
  test('TC-NOW-004 : fuseau du lieu (Douala UTC+1)', () => {
    const r = NowService.getCurrentDay(trip(), new Date('2026-11-07T23:30:00Z'));
    assert.equal(r.dayNumber, 8);
  });
});
