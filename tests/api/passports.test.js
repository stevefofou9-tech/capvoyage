import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startTestServer } from './helpers.js';
import { DbService } from '../../src/services/DbService.js';

// Module 27 : passeports du profil, assistant et partage côté serveur (REQ-7.2, REQ-7.8).
describe('Passeports et création de voyage (TC-PASS, TC-CRE-004)', () => {
  let s, alice, bob;
  before(async () => {
    s = await startTestServer();
    alice = await s.login('alice@example.com');
    bob = await s.login('bob@example.com');
  });
  after(() => s.stop());

  test('TC-PASS-002 : lecture et écriture propres au compte, valeurs inconnues ignorées', async () => {
    assert.deepEqual((await s.api('GET', '/api/user/profile', { token: alice })).data.passports, []);
    const put = await s.api('PUT', '/api/user/profile', { token: alice, body: { passports: ['FR', 'XX', 'FR'] } });
    assert.equal(put.status, 200);
    assert.deepEqual(put.data.passports, ['FR']);
    assert.deepEqual((await s.api('GET', '/api/user/profile', { token: alice })).data.passports, ['FR']);
    assert.deepEqual((await s.api('GET', '/api/user/profile', { token: bob })).data.passports, []);
    assert.equal((await s.api('PUT', '/api/user/profile', { token: alice, body: { passports: 'FR' } })).status, 400);
    assert.equal((await s.api('GET', '/api/user/profile')).status, 401);
    assert.equal((await s.api('PUT', '/api/user/profile', { body: { passports: ['CM'] } })).status, 401);
  });

  test('TC-PASS-002 : les tâches d’un nouveau voyage suivent le profil', async () => {
    const fr = await s.createTrip(alice, { country: 'Sénégal', mainCity: 'Dakar' });
    assert.equal(fr.todos.some(t => t.key === 'entree'), false);
    const none = await s.createTrip(bob, { country: 'Sénégal', mainCity: 'Dakar' });
    assert.equal(none.todos.some(t => t.key === 'entree'), true);
  });

  test('TC-PASS-002 : une base créée par la version précédente reçoit la colonne sans perte', () => {
    const dir = mkdtempSync(path.join(os.tmpdir(), 'capvoyage-db-'));
    const file = path.join(dir, 'old.db');
    try {
      const old = new DatabaseSync(file);
      old.exec(`CREATE TABLE users (id TEXT PRIMARY KEY, email TEXT UNIQUE NOT NULL, created_at TEXT NOT NULL, last_login_at TEXT,
        session_token TEXT, verification_code TEXT, code_expires_at TEXT, failed_attempts INTEGER DEFAULT 0,
        current_trip_id TEXT, trips_json TEXT DEFAULT '[]', global_contacts TEXT DEFAULT '[]');
        INSERT INTO users (id, email, created_at, trips_json) VALUES ('u1', 'old@example.com', '2026-10-20', '["t1"]');`);
      old.close();
      for (let i = 0; i < 2; i++) { // la migration est rejouable
        const db = new DbService(file);
        const user = db.getUserByEmail('old@example.com');
        assert.deepEqual(user.trips, ['t1']);
        assert.deepEqual(user.passports, i === 0 ? [] : ['CM']);
        db.saveUser({ ...user, passports: ['CM'] });
        db.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('TC-PASS-003 : un lien de partage ne dit rien des passeports', async () => {
    const token = await s.login('carole@example.com');
    await s.api('PUT', '/api/user/profile', { token, body: { passports: ['FR', 'CM'] } });
    const trip = await s.createTrip(token);
    const sharing = await s.api('PUT', '/api/trip/sharing', {
      token, body: { tripId: trip.id, enabled: true, sections: { planning: true, todos: true, budget: true, contacts: true } }
    });
    const view = await s.api('GET', `/api/trip?share=${sharing.data.sharing.token}`);
    assert.equal(view.status, 200);
    assert.doesNotMatch(JSON.stringify(view.data), /passports/);
  });

  test('TC-CRE-004 : une ancienne version envoie encore activityPurposes : champ ignoré', async () => {
    const trip = await s.createTrip(alice, { country: 'Espagne', mainCity: 'Barcelone', activityPurposes: ['Famille'] });
    assert.equal(trip.activityPurposes, undefined);
    assert.deepEqual(trip.currencies.map(c => c.code), ['EUR']);
    assert.equal(trip.todos.length, 5);
  });
});
