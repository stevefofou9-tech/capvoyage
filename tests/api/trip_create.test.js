import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TripService } from '../../src/domain/TripService.js';
import { startTestServer } from './helpers.js';

const draft = (extra = {}) => ({ ...TripService.createTripFromWizard({ country: 'Espagne', mainCity: 'Séville', startDate: '2027-03-01', endDate: '2027-03-04', type: 'city', party: 'deux' }), ...extra });

test('TC-CAP-011 : créé sur le téléphone, envoyé deux fois, un seul voyage', async () => {
  const s = await startTestServer();
  try {
    const token = await s.login('a@example.com');
    const send = (trip, baseVersion = 0, who = token) => s.api('POST', '/api/trip', { token: who, body: { trip, baseVersion } });
    const trip = draft({ userId: 'quelqu’un', version: 42, deletedAt: '2026-01-01', isDemo: true, sharing: { enabled: true, token: 'choisi-par-le-client' } });

    const first = await send(trip);
    assert.equal(first.status, 200);
    assert.deepEqual([first.data.trip.version, first.data.trip.types, first.data.trip.party], [1, ['city'], 'deux']);
    assert.notEqual(first.data.trip.sharing.token, 'choisi-par-le-client');
    assert.equal(first.data.trip.sharing.enabled, false);
    assert.deepEqual([first.data.trip.deletedAt, first.data.trip.isDemo], [undefined, undefined]);
    assert.notEqual(first.data.trip.userId, 'quelqu’un');

    // Réponse perdue, puis une modification avant le nouvel envoi
    const again = await send({ ...trip, totalBudget: 300 });
    assert.deepEqual([again.status, again.data.trip.version, again.data.trip.totalBudget], [200, 2, 300]);
    const list = (await s.api('GET', '/api/user/trips', { token })).data.trips;
    assert.equal(list.length, 1);
    assert.deepEqual([list[0].trip.id, list[0].trip.version, list[0].trip.days.length, list[0].name], [trip.id, 2, 4, 'Séville']);

    // Modifié ailleurs depuis : conflit, rien n'est écrasé
    assert.equal((await send({ ...trip, totalBudget: 1 })).status, 409);

    const other = await s.login('b@example.com');
    assert.equal((await send(trip, 0, other)).status, 403, 'identifiant d’une autre personne');
    assert.equal((await send(draft({ id: '../../x' }))).status, 400);
    assert.equal((await send(draft({ id: 'trip-cameroun-seed' }))).status, 403, 'la démo reste intacte');
    assert.equal((await send(draft(), 1)).status, 404, 'seule la version 0 crée');
    assert.equal((await s.api('POST', '/api/trip', { body: { trip: draft(), baseVersion: 0 } })).status, 401);
    assert.equal((await s.api('GET', '/api/user/trips', { token: other })).data.trips.length, 0);

    // Supprimé puis renvoyé par un téléphone en retard : il ne renaît pas
    await s.api('DELETE', '/api/trip', { token, body: { tripId: trip.id } });
    assert.equal((await send(trip)).status, 410);
  } finally {
    await s.stop();
  }
});
