import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';
import { ActivityService } from '../../src/domain/ActivityService.js';
import { ContactService } from '../../src/domain/ContactService.js';

const newTrip = () => TripService.createTrip({ startDate: '2027-03-01', endDate: '2027-03-03' });

test('annuler la suppression d’une activité restaure identifiant, statut et position', () => {
  const trip = newTrip();
  const first = ActivityService.addActivity(trip, { dayId: 'day-1', title: 'A' });
  ActivityService.addActivity(trip, { dayId: 'day-1', title: 'B' });
  ActivityService.updateActivity(trip, first.id, { status: 'Confirmé' });
  const position = ActivityService.locateActivity(trip, first.id);
  const removed = ActivityService.deleteActivity(trip, first.id);
  ActivityService.restoreActivity(trip, removed, position);
  assert.deepEqual(trip.days[0].activities.map(a => [a.title, a.status]), [['A', 'Confirmé'], ['B', 'À planifier']]);
  assert.equal(trip.days[0].activities[0].id, first.id);
});

test('un contact lié à une idée est archivé, pas supprimé', () => {
  const trip = newTrip();
  const contact = ContactService.addContact(trip, { name: 'Alice' });
  ActivityService.addActivity(trip, { title: 'Idée', contactIds: [contact.id] });
  assert.equal(ContactService.deleteOrArchiveContact(trip, contact.id).action, 'archived');
  assert.equal(trip.contacts.length, 1);
});

