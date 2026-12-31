import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser, openFirstTrip } from './cdp.js';
import { startTestServer } from '../api/helpers.js';

const chromePath = findChrome();

test('TC-SYNC-UI : conflit explicite, choix de la version en ligne, puis restauration depuis l\'historique', { skip: !chromePath }, async () => {
  const server = await startTestServer();
  const browser = await launchBrowser(chromePath);
  try {
    const token = await server.login('conflit@example.com');
    const trip = await server.createTrip(token);
    const page = await browser.newPage();
    await page.setViewport(360, 740, true);
    await page.goto(server.base + '/');
    await page.evaluate(`localStorage.clear(); localStorage.setItem('capvoyage_session', JSON.stringify({ token: ${JSON.stringify(token)}, email: 'conflit@example.com', user: { email: 'conflit@example.com' } })); true`);
    // Copie locale périmée en attente, alors que le serveur a avancé
    const budget = (b) => ({ ...trip, totalBudget: b, updatedAt: new Date().toISOString() });
    await server.api('POST', '/api/trip', { token, body: { trip: budget(5000), baseVersion: trip.version } });
    await page.evaluate(`localStorage.setItem('capvoyage_sync_v1', JSON.stringify({ pending: { ${JSON.stringify(trip.id)}: { trip: ${JSON.stringify(budget(100))}, baseVersion: ${trip.version} } }, conflicts: {} })); true`);
    await page.goto(server.base + '/');

    // L'accueil le signale ; le choix se fait dans le voyage
    await page.waitFor(`document.getElementById('home-view').textContent.includes('Modifié sur un autre appareil')`);
    await openFirstTrip(page);
    await page.waitFor(`document.getElementById('dialog-sync-conflict').open`);
    const overflow = await page.evaluate(`document.querySelector('#dialog-sync-conflict .dialog-content').scrollWidth > document.querySelector('#dialog-sync-conflict .dialog-content').clientWidth + 1`);
    assert.equal(overflow, false);
    await page.evaluate(`document.getElementById('btn-keep-server').click(); true`);
    assert.equal(server.dbService.getTripById(trip.id).totalBudget, 5000);

    // La copie écartée reste restaurable
    await page.evaluate(`document.getElementById('btn-trip-settings').click(); document.querySelector('#dialog-trip [data-act="history"]').click(); true`);
    await page.waitFor(`document.getElementById('dialog-history').open`);
    await page.evaluate(`[...document.querySelectorAll('#history-list .version-card')].find(c => c.textContent.includes('Copie non retenue')).querySelector('button').click(); true`);
    await page.waitFor(`!document.getElementById('dialog-history').open`);
    assert.equal(server.dbService.getTripById(trip.id).totalBudget, 100);
    assert.deepEqual(page.errors.filter(e => !e.includes('409')), []);
  } finally {
    await browser.close();
    await server.stop();
  }
});
