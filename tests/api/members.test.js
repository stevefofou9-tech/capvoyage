import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';
import { BudgetEngine } from '../../src/domain/BudgetEngine.js';
import { Split } from '../../src/domain/Split.js';

describe('Voyager à plusieurs, API (TC-PLU, module 31)', () => {
  let s; let steve; let lea; let eve;
  before(async () => {
    s = await startTestServer();
    [steve, lea, eve] = [await s.login('steve@example.com'), await s.login('lea@example.com'), await s.login('eve@example.com')];
  });
  after(() => s.stop());

  const clone = v => JSON.parse(JSON.stringify(v));
  const save = (token, trip, extra = {}) => s.api('POST', '/api/trip', { token, body: { trip, baseVersion: trip.version, merge: true, ...extra } });
  const invite = (token, trip, travelerId) => s.api('POST', '/api/trip/invite', { token, body: { tripId: trip.id, travelerId } });
  const join = (token, link) => s.api('POST', '/api/invite/join', { token, body: { token: link } });
  const spend = (trip, amount) => { BudgetEngine.addExpense(trip, { amount, currency: 'EUR' }); return trip; };
  const amounts = trip => trip.expenses.map(e => e.amount).sort((a, b) => a - b);

  async function prepared() {
    const trip = await s.createTrip(steve);
    const traveler = Split.addTraveler(trip, 'Léa');
    Split.rename(trip, 'owner', 'Steve');
    return { trip: (await save(steve, trip)).data.trip, id: traveler.id };
  }
  async function shared() {
    const { trip, id } = await prepared();
    const link = (await invite(steve, trip, id)).data.token;
    const joined = await join(lea, link);
    assert.equal(joined.status, 200);
    return { trip, id, link, hers: joined.data.trip };
  }

  test('TC-PLU-030 : le lien montre le strict nécessaire, puis fait entrer', async () => {
    const { trip, id } = await prepared();
    const { data } = await invite(steve, trip, id);
    assert.deepEqual(data.trip.invited, [id]);
    const read = await s.api('POST', '/api/invite/read', { body: { token: data.token } });
    assert.deepEqual(Object.keys(read.data).sort(), ['country', 'endDate', 'from', 'name', 'startDate', 'to']);
    assert.deepEqual([read.data.from, read.data.to], ['Steve', 'Léa']);
    assert.equal((await s.api('POST', '/api/invite/join', { body: { token: data.token } })).status, 401, 'sans compte, on n\'entre pas');

    const joined = (await join(lea, data.token)).data.trip;
    assert.deepEqual([joined.me, joined.members], [id, ['owner', id]]);
    assert.equal('userId' in joined || 'sharing' in joined, false);
    assert.equal(JSON.stringify(joined).includes('steve@example.com'), false, 'aucune adresse');
    const list = (await s.api('GET', '/api/user/trips', { token: lea })).data.trips;
    assert.ok(list.some(t => t.id === trip.id));
    assert.equal((await s.api('POST', '/api/trip/history')).status !== 200, true);
  });

  test('TC-PLU-031 : usage unique, 7 jours, un nouveau lien annule l\'ancien', async () => {
    const { link } = await shared();
    assert.equal((await join(eve, link)).status, 404);
    const { trip, id } = await prepared();
    const first = (await invite(steve, trip, id)).data.token;
    const second = (await invite(steve, trip, id)).data.token;
    assert.equal((await join(lea, first)).status, 404);
    assert.equal((await join(steve, second)).status, 400, 'pas dans son propre voyage');
    s.clock.value += 7 * 86400000 + 1000;
    assert.equal((await join(lea, second)).status, 404);
    s.clock.value -= 7 * 86400000 + 1000;
    const stored = s.dbService.db.prepare('SELECT * FROM trip_invites').all();
    assert.equal(JSON.stringify(stored).includes(second), false, 'le jeton n\'est pas en base');
  });

  test('TC-PLU-032 : un membre modifie tout, sans devenir propriétaire', async () => {
    const { trip, hers, id } = await shared();
    const res = await save(lea, { ...spend(clone(hers), 24), userId: 'pirate', me: 'owner', members: [], sharing: { enabled: true, token: 'pirate' } });
    assert.equal(res.status, 200);
    const stored = s.dbService.getTripById(trip.id);
    assert.equal(stored.userId, trip.userId);
    assert.equal(stored.sharing.enabled, false);
    assert.equal('me' in stored || 'members' in stored || 'invited' in stored, false);
    assert.equal(res.data.trip.me, id);
    for (const [method, path, body] of [
      ['DELETE', '/api/trip', { tripId: trip.id }],
      ['PUT', '/api/trip/sharing', { tripId: trip.id, enabled: true }],
      ['POST', '/api/trip/invite', { tripId: trip.id, travelerId: id }],
      ['POST', '/api/trip/leave', { tripId: trip.id, travelerId: 'owner' }],
      ['POST', '/api/trip/undelete', { tripId: trip.id }]
    ]) assert.equal((await s.api(method, path, { token: lea, body })).status, 403, `${method} ${path}`);
  });

  test('TC-PLU-033 : une personne extérieure n\'a accès à rien', async () => {
    const { trip } = await shared();
    assert.equal((await save(eve, trip)).status, 403);
    assert.equal((await s.api('GET', `/api/trip/news?tripId=${trip.id}`, { token: eve })).status, 403);
    assert.equal((await s.api('GET', `/api/trip/history?tripId=${trip.id}`, { token: eve })).status, 403);
    assert.equal((await s.api('POST', '/api/trip/leave', { token: eve, body: { tripId: trip.id } })).status, 403);
  });

  test('TC-PLU-034 : deux dépenses notées hors ligne sont gardées, sans fenêtre de choix', async () => {
    const { trip, hers } = await shared();
    assert.equal((await save(steve, spend(clone(trip), 20))).status, 200);
    const res = await save(lea, spend(clone(hers), 30));
    assert.deepEqual([res.status, res.data.merged], [200, true]);
    assert.deepEqual(amounts(res.data.trip), [20, 30]);
    const kinds = (await s.api('GET', `/api/trip/history?tripId=${trip.id}`, { token: steve })).data.versions.map(v => v.kind);
    assert.ok(kinds.includes('refusee'), 'la copie reçue reste récupérable');
  });

  test('TC-PLU-035 : un téléphone resté en v3.0, ou une base inconnue, reçoit un conflit', async () => {
    const { trip, hers } = await shared();
    await save(steve, spend(clone(trip), 20));
    assert.equal((await save(lea, spend(clone(hers), 30), { merge: undefined })).status, 409);
    assert.equal((await save(lea, spend(clone(hers), 30), { baseVersion: 999 })).status, 409);
    assert.deepEqual(amounts(s.dbService.getTripById(trip.id)), [20]);
  });

  test('TC-PLU-036 : un voyage sans membre garde la règle du conflit', async () => {
    const trip = await s.createTrip(steve);
    await save(steve, spend(clone(trip), 20));
    const res = await save(steve, spend(clone(trip), 30));
    assert.equal(res.status, 409);
    assert.equal('members' in res.data.trip, false);
  });

  test('TC-PLU-037 : du nouveau seulement s\'il y en a', async () => {
    const { trip, hers, id } = await shared();
    const news = (version, members = `owner,${id}`) => s.api('GET', `/api/trip/news?tripId=${trip.id}&version=${version}&members=${members}`, { token: steve });
    assert.deepEqual((await news(trip.version)).data, { fresh: true });
    assert.ok((await news(trip.version, 'owner')).data.trip, 'quelqu\'un vient de rejoindre');
    await save(lea, spend(clone(hers), 12));
    assert.deepEqual(amounts((await news(trip.version)).data.trip), [12]);
  });

  test('TC-PLU-038 : retirer un accès, quitter, revenir', async () => {
    const { trip, hers, id } = await shared();
    await save(lea, spend(clone(hers), 12));
    const removed = await s.api('POST', '/api/trip/leave', { token: steve, body: { tripId: trip.id, travelerId: id } });
    assert.equal(removed.status, 200);
    const refused = await save(lea, spend(clone(hers), 99));
    assert.deepEqual([refused.status, refused.data.left], [403, true]);
    assert.deepEqual(amounts(s.dbService.getTripById(trip.id)), [12], 'ses dépenses restent');
    assert.equal((await s.api('GET', '/api/user/trips', { token: lea })).data.trips.some(t => t.id === trip.id), false);

    const again = (await invite(steve, trip, id)).data.token;
    assert.equal((await join(lea, again)).status, 200);
    assert.equal((await s.api('POST', '/api/trip/leave', { token: lea, body: { tripId: trip.id } })).status, 200);
    assert.equal((await s.api('POST', '/api/trip/leave', { token: steve, body: { tripId: trip.id } })).status, 400);
  });

  test('TC-PLU-039 : voyage supprimé : plus visible pour personne, puis de retour pour tous', async () => {
    const { trip, hers } = await shared();
    const sees = async () => (await s.api('GET', '/api/user/trips', { token: lea })).data.trips.some(t => t.id === trip.id);
    await s.api('DELETE', '/api/trip', { token: steve, body: { tripId: trip.id } });
    assert.equal(await sees(), false);
    assert.equal((await save(lea, hers)).status, 410);
    await s.api('POST', '/api/trip/undelete', { token: steve, body: { tripId: trip.id } });
    assert.equal(await sees(), true);
  });

  test('TC-PLU-040 : revenir à une copie d\'avant l\'invitation garde les membres nommés', async () => {
    const { trip, id } = await shared();
    const { versions } = (await s.api('GET', `/api/trip/history?tripId=${trip.id}`, { token: lea })).data;
    const res = await s.api('POST', '/api/trip/restore', { token: lea, body: { tripId: trip.id, historyId: versions.at(-1).id } });
    assert.equal(res.status, 200);
    assert.deepEqual(res.data.trip.travelers.map(t => [t.id, t.name]), [['owner', 'Steve'], [id, 'Léa']]);
    assert.equal(s.dbService.getTripById(trip.id).userId, trip.userId);
  });
});
