import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

const DAY = 86400000;

test('TC-CAP-007 : supprimer, annuler, récupérer pendant 30 jours, lien coupé aussitôt', async () => {
  const s = await startTestServer();
  try {
    const token = await s.login('a@example.com');
    const other = await s.login('b@example.com');
    const first = await s.createTrip(token);
    const second = await s.createTrip(token, { country: 'Espagne', mainCity: 'Séville', startDate: '2027-03-01', endDate: '2027-03-04' });
    const { data: { sharing } } = await s.api('PUT', '/api/trip/sharing', { token, body: { tripId: second.id, enabled: true } });
    const share = () => s.api('GET', `/api/trip?share=${sharing.token}`).then(r => r.status);
    const content = trip => { const { version, updatedAt, ...rest } = trip; return rest; };
    const before = content((await s.api('GET', '/api/trip', { token })).data);
    assert.equal(await share(), 200);

    // Un autre compte et un visiteur ne peuvent rien supprimer
    assert.equal((await s.api('DELETE', '/api/trip', { token: other, body: { tripId: second.id } })).status, 403);
    assert.equal((await s.api('DELETE', '/api/trip', { body: { tripId: second.id } })).status, 401);
    assert.equal((await s.api('DELETE', '/api/trip', { token, body: { tripId: 'inconnu' } })).status, 404);

    const del = await s.api('DELETE', '/api/trip', { token, body: { tripId: second.id } });
    assert.deepEqual([del.status, del.data.currentTripId], [200, first.id]);
    assert.equal(await share(), 404);
    let list = (await s.api('GET', '/api/user/trips', { token })).data;
    assert.deepEqual([list.trips.map(t => t.id), list.deleted.map(t => [t.id, t.daysLeft])], [[first.id], [[second.id, 30]]]);
    assert.equal((await s.api('GET', '/api/trip', { token })).data.id, first.id);

    // Plus aucune modification possible ; la copie d'un autre appareil est gardée
    const late = await s.api('POST', '/api/trip', { token, body: { trip: { ...second, totalBudget: 77 }, baseVersion: second.version } });
    assert.equal(late.status, 410);
    assert.ok(s.dbService.listTripHistory(second.id).some(v => v.kind === 'refusee' && v.trip.totalBudget === 77));
    for (const [method, url, body] of [['POST', '/api/user/trips/switch', {}], ['PUT', '/api/trip/sharing', { enabled: true }]]) {
      assert.equal((await s.api(method, url, { token, body: { tripId: second.id, ...body } })).status, 410, url);
    }

    // Annuler : identique, lien compris
    assert.equal((await s.api('POST', '/api/trip/undelete', { token: other, body: { tripId: second.id } })).status, 403);
    assert.equal((await s.api('POST', '/api/trip/undelete', { token, body: { tripId: second.id } })).status, 200);
    assert.deepEqual(content((await s.api('GET', '/api/trip', { token })).data), before);
    assert.equal(await share(), 200);

    // 29 jours : récupérable ; 30 jours : non
    await s.api('DELETE', '/api/trip', { token, body: { tripId: second.id } });
    await s.api('DELETE', '/api/trip', { token, body: { tripId: first.id } });
    assert.equal((await s.api('GET', '/api/trip', { token })).data.hasTrip, false);
    s.clock.value += 29 * DAY;
    list = (await s.api('GET', '/api/user/trips', { token })).data;
    assert.deepEqual([list.trips, list.deleted.map(t => t.daysLeft)], [[], [1, 1]]);
    assert.equal((await s.api('POST', '/api/trip/undelete', { token, body: { tripId: first.id } })).status, 200);
    s.clock.value += DAY;
    const tooLate = await s.api('POST', '/api/trip/undelete', { token, body: { tripId: second.id } });
    assert.equal(tooLate.status, 410);
  } finally { await s.stop(); }
});

test('TC-CAP-007 : un client ne peut pas supprimer par une simple sauvegarde, ni récupérer un ancien état supprimé', async () => {
  const s = await startTestServer();
  try {
    const token = await s.login('c@example.com');
    const trip = await s.createTrip(token);
    assert.ok(trip.todos.every(t => t.dueDate), 'échéances calculées à la création');
    const saved = await s.api('POST', '/api/trip', { token, body: { trip: { ...trip, deletedAt: '2026-01-01T00:00:00Z', party: 'deux', type: 'ville' }, baseVersion: trip.version } });
    assert.equal('deletedAt' in saved.data.trip, false);
    // TC-CAP-002 : les champs facultatifs survivent à un aller-retour
    assert.deepEqual([saved.data.trip.party, saved.data.trip.type], ['deux', 'ville']);
  } finally { await s.stop(); }
});
