import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

test('TC-SYNC-HIST : une copie remplacée ou refusée reste récupérable', async () => {
  const t = await startTestServer();
  try {
    const alice = await t.login('alice@example.com');
    const bob = await t.login('bob@example.com');
    const v1 = await t.createTrip(alice);

    // Appareil A enregistre ses données fraîches
    const fresh = await t.api('POST', '/api/trip', { token: alice, body: { trip: { ...v1, title: 'Frais' }, baseVersion: v1.version } });
    // Appareil B, périmé, est refusé puis force sa copie
    const stale = { ...v1, title: 'Vieux' };
    const refused = await t.api('POST', '/api/trip', { token: alice, body: { trip: stale, baseVersion: v1.version } });
    assert.equal(refused.status, 409);
    await t.api('POST', '/api/trip', { token: alice, body: { trip: stale, baseVersion: fresh.data.trip.version } });

    const { data } = await t.api('GET', `/api/trip/history?tripId=${v1.id}`, { token: alice });
    assert.ok(data.versions.some(v => v.kind === 'refusee' && v.summary.title === 'Vieux'));
    const lost = data.versions.find(v => v.summary.title === 'Frais');
    assert.ok(lost);

    assert.equal((await t.api('GET', `/api/trip/history?tripId=${v1.id}`, { token: bob })).status, 403);
    assert.equal((await t.api('POST', '/api/trip/restore', { token: bob, body: { tripId: v1.id, historyId: lost.id } })).status, 403);

    const restored = await t.api('POST', '/api/trip/restore', { token: alice, body: { tripId: v1.id, historyId: lost.id } });
    assert.equal(restored.data.trip.title, 'Frais');
    assert.ok(restored.data.trip.version > fresh.data.trip.version);
  } finally {
    await t.stop();
  }
});
