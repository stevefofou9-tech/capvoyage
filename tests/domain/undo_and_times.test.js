import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';
import { ActivityService } from '../../src/domain/ActivityService.js';
import { ContactService } from '../../src/domain/ContactService.js';
import { IcsService } from '../../src/domain/IcsService.js';
import { NowService } from '../../src/domain/NowService.js';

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

test('les heures écrites « 9h30 » ou « 20h » sont horodatées dans le calendrier et « Prochaine »', () => {
  const trip = newTrip();
  ActivityService.addActivity(trip, { dayId: 'day-1', title: 'Matinée', time: '9h30' });
  ActivityService.addActivity(trip, { dayId: 'day-2', title: 'Dîner', time: '20h' });
  const ics = IcsService.generateIcs(trip);
  assert.match(ics, /DTSTART:20270301T093000/);
  assert.match(ics, /DTSTART:20270302T200000/);
  const next = NowService.getNextActivity(trip, new Date('2027-03-02T12:00:00Z'));
  assert.equal(next.activity.title, 'Dîner');
});
