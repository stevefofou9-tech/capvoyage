import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { findChrome, launchBrowser, openFirstTrip } from './cdp.js';
import { startTestServer } from '../api/helpers.js';

const chromePath = findChrome();
// Dossier où garder des captures à regarder. Sans lui, aucune capture.
const SHOTS = process.env.CAPVOYAGE_SHOTS;
const sleep = ms => new Promise(r => setTimeout(r, ms)); // fin de la garde contre le double appui
const day = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };

describe('« Qui a payé » et voyage à plusieurs, dans le navigateur (TC-PLU, module 31)', { skip: !chromePath }, () => {
  let server; let browser;
  before(async () => { server = await startTestServer(); browser = await launchBrowser(chromePath); });
  after(async () => { await browser?.close(); await server?.stop(); });

  /** Le serveur limite les codes par adresse IP, et tous ces téléphones ont la même. */
  const forgetLimits = () => server.dbService.db.exec('DELETE FROM rate_limits');
  const login = email => { forgetLimits(); return server.login(email); };

  /** Un téléphone par adresse : 127.0.0.1 et localhost ne partagent pas leur stockage. */
  async function phone(host, email) {
    const page = await browser.newPage();
    await page.setViewport(390, 844, true);
    page.base = server.base.replace('127.0.0.1', host);
    await page.goto(page.base + '/');
    const session = email ? JSON.stringify({ token: await login(email), email, user: { email } }) : null;
    page.token = session && JSON.parse(session).token;
    await page.evaluate(`localStorage.clear(); ${session ? `localStorage.setItem('capvoyage_session', ${JSON.stringify(session)});` : ''} true`);
    page.text = sel => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.innerText.replace(/[\\u00a0\\u202f]/g, ' ') || ''`);
    page.sees = (sel, text) => page.waitFor(`(document.querySelector(${JSON.stringify(sel)})?.innerText || '').replace(/[\\u00a0\\u202f]/g, ' ').includes(${JSON.stringify(text)})`);
    page.choose = async label => {
      await page.waitFor(`document.querySelector('#dialog-choice[open]') && [...document.querySelectorAll('#dialog-choice button')].some(b => b.textContent === ${JSON.stringify(label)})`);
      await sleep(500);
      const v = await page.evaluate(`[...document.querySelectorAll('#dialog-choice [data-act="choose"]')].find(b => b.textContent === ${JSON.stringify(label)}).dataset.v`);
      await page.tap(`#dialog-choice [data-v="${v}"]`);
    };
    page.write = async (title, value) => {
      await page.waitFor(`document.querySelector('#dialog-ask[open] .c-title')?.textContent.replace(/\\u00a0/g, ' ').includes(${JSON.stringify(title)})`);
      await page.evaluate(`document.getElementById('ask-input').value = ${JSON.stringify(value)}; true`);
      await sleep(500);
      await page.tap('#ask-submit');
    };
    page.shot = async name => {
      await sleep(500); // la feuille finit de s'ouvrir, avec ou sans capture
      if (!SHOTS) return;
      writeFileSync(`${SHOTS}/${name}.png`, Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    };
    return page;
  }
  const open = async page => { await page.goto(page.base + '/'); await openFirstTrip(page); };
  const budget = async page => { await page.tap('[data-tab="tab-budget"]'); await page.waitFor(`document.querySelector('#budget-view')?.offsetParent`); };
  const spend = (trip, id, amount, extra = {}) => trip.expenses.push({ id, label: id, amount, currency: 'EUR', category: 'Repas', date: day(0), convertedBaseAmount: amount, createdAt: new Date().toISOString(), ...extra });
  const store = (trip, token) => server.api('POST', '/api/trip', { token, body: { trip, baseVersion: trip.version, merge: true } });

  test('TC-PLU-050 : en solo, rien d\'autre que les réglages ; à deux, une ligne qui se retire', async () => {
    const page = await phone('127.0.0.1', 'solo@example.com');
    const trip = await server.createTrip(page.token, { country: 'Espagne', mainCity: 'Barcelone', startDate: day(-1), endDate: day(3) });
    spend(trip, 'Tapas', 30);
    const saved = (await store({ ...trip, party: 'seul' }, page.token)).data.trip;
    await open(page);
    await budget(page);
    await page.sees('#budget-view', 'Tapas');
    assert.equal(await page.evaluate(`!!document.querySelector('.c-hint, #budget-split')`), false);

    await store({ ...saved, party: 'deux' }, page.token);
    await open(page);
    await budget(page);
    await page.waitFor(`document.querySelector('#hint-split')`);
    await page.shot('01-budget-proposition');
    await page.tap('#hint-split [data-act="split-hide"]');
    await page.waitFor(`!document.querySelector('#hint-split')`);
    await page.waitFor(`JSON.parse(localStorage.getItem('capvoyage_sync_v1') || '{"pending":{}}').pending && !Object.keys(JSON.parse(localStorage.getItem('capvoyage_sync_v1') || '{"pending":{}}').pending).length`);
    await open(page);
    await budget(page);
    assert.equal(await page.evaluate(`!!document.querySelector('#hint-split')`), false, 'le refus est gardé');
    await page.tap('#btn-trip-settings');
    await page.sees('#dialog-trip', 'Qui a payé\nDésactivé');
    assert.deepEqual(page.errors, []);
  });

  test('TC-PLU-051 : activer, noter pour l\'autre, rembourser, désactiver, sans compte', async () => {
    const page = await phone('localhost', null);
    const trip = await server.createTrip(await login('modele@example.com'), { country: 'Espagne', mainCity: 'Barcelone', startDate: day(-1), endDate: day(3) });
    spend(trip, 'Hôtel', 100);
    const { userId, version, sharing, ...local } = { ...trip, party: 'deux', isDemo: true };
    await page.evaluate(`localStorage.setItem('capvoyage_demo_trips_v1', ${JSON.stringify(JSON.stringify({ [trip.id]: local }))}); true`);
    await page.goto(page.base + '/');
    await page.tap('#btn-demo');
    await page.waitFor(`document.querySelector('#view-app.active')`);
    await page.evaluate(`history.back(); true`);
    await page.waitFor(`document.querySelector('#view-home.active')`);
    await page.evaluate(`[...document.querySelectorAll('#home-view [data-act="open"]')].find(b => b.textContent.includes('Barcelone')).click(); true`);
    await page.waitFor(`document.querySelector('#view-app.active')`);
    await budget(page);
    await page.tap('#hint-split [data-act="split"]');
    await page.shot('02-prenom');
    await page.write('Avec qui partages-tu', 'Léa');
    await page.shot('03-deja-notee');
    await page.choose('Partager entre tous');
    await page.sees('#dialog-split', 'Léa te doit 50 €');
    await page.shot('04-qui-a-paye');
    await page.evaluate(`document.querySelector('#dialog-split').close(); true`);
    await page.sees('#budget-split', 'Léa te doit 50 €');
    await page.shot('05-budget-actif');

    // Même nombre de touches qu'avant : la phrase est déjà juste
    await page.tap('#btn-add-expense');
    await page.sees('#entry-parts', 'Payé par toi, pour vous deux');
    for (const k of ['4', '0']) await page.key(k, k.charCodeAt(0));
    await page.shot('06-saisie');
    await page.tap('#entry-parts');
    await page.waitFor(`document.querySelector('#dialog-parts[open]')`);
    await page.evaluate(`[...document.querySelectorAll('#dialog-parts [data-act="payer"]')].find(b => b.textContent === 'Léa').click(); true`);
    await page.shot('07-payeur');
    await page.tap('#dialog-parts [data-act="done"]');
    await page.sees('#entry-parts', 'Payé par Léa, pour vous deux');
    assert.match(await page.text('#entry-amount'), /40/, 'le montant tapé est gardé');
    await page.tap('#entry-cats [data-v="food"]');
    await page.sees('#budget-split', 'Léa te doit 30 €');
    await page.sees('#budget-view', 'Léa a payé');
    await page.shot('08-budget-lea-a-paye');

    await page.tap('#budget-split [data-act="split"]');
    await page.tap('#dialog-split [data-act="settle"]');
    await page.sees('#dialog-split', 'Vous êtes quittes');
    await page.sees('#dialog-split', 'Léa t’a remboursé 30 €');
    await page.shot('09-quittes');
    await page.tap('#dialog-split [data-act="stop"]');
    await page.waitFor(`!document.querySelector('#budget-split')`);
    assert.deepEqual(page.errors, []);
  });

  test('TC-PLU-052 : inviter, rejoindre, tenir le voyage à deux, puis quitter', async () => {
    const steve = await phone('127.0.0.1', 'steve@example.com');
    const lea = await phone('localhost', 'lea@example.com');
    const trip = await server.createTrip(steve.token, { country: 'Espagne', mainCity: 'Barcelone', startDate: day(20), endDate: day(24) });
    await store({ ...trip, party: 'deux' }, steve.token);
    await steve.evaluate(`Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); true`);
    await steve.addInitScript(`Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: async t => { window.copied = t; } }, configurable: true });`);
    await open(steve);
    await steve.shot('10-preparer-proposition');
    await steve.tap('#hint-invite [data-act="invite"]');
    await steve.write('Qui invites-tu', 'Léa');
    await steve.write('Et toi, ton prénom', 'Steve');
    await steve.waitFor(`document.querySelector('#btn-send-invite') && !document.querySelector('#btn-send-invite').disabled`);
    await steve.shot('11-inviter');
    await steve.tap('#btn-send-invite');
    await steve.waitFor('window.copied');
    const link = (await steve.evaluate('window.copied')).replace('127.0.0.1', 'localhost');

    await lea.goto('about:blank');
    await lea.send('Page.navigate', { url: link }); // l'adresse change aussitôt : goto attendrait en vain
    await lea.sees('#invite-view', 'avec Steve');
    assert.equal(await lea.evaluate('location.hash'), '', 'le jeton ne reste pas dans l\'adresse');
    await lea.shot('12-invitation');
    await lea.tap('#invite-view [data-act="join"]');
    await lea.waitFor(`document.querySelector('#view-app.active')`);
    await lea.shot('13-rejoint');

    // Chacun note de son côté, sans réseau commun : les deux restent
    const mine = server.dbService.getTripById(trip.id);
    spend(mine, 'Vol', 200);
    assert.equal((await store(mine, steve.token)).status, 200);
    await lea.tap('[data-tab="tab-todos"]');
    await lea.tap('#view-app.active [data-act="add"]');
    await lea.waitFor(`document.querySelector('#dialog-ask[open]')`);
    await lea.write('', 'Réserver le musée');
    await lea.until(`fetch('/api/user/trips', { headers: { Authorization: 'Bearer ${lea.token}' } }).then(r => r.json()).then(d => d.trips.find(t => t.id === '${trip.id}').trip).then(t => t.expenses.length === 1 && t.todos.some(x => x.title === 'Réserver le musée'))`);

    // Steve le voit sans rien faire d'autre que revenir sur l'app
    await steve.evaluate(`document.dispatchEvent(new Event('visibilitychange')); true`);
    await steve.sees('#view-app', 'Réserver le musée');
    await steve.evaluate(`document.querySelectorAll('dialog[open]').forEach(d => d.close()); true`);
    await steve.shot('14-steve-voit');
    await steve.tap('#btn-trip-settings');
    await steve.shot('15-reglages');
    await steve.tap('#dialog-trip [data-act="people"]');
    await steve.sees('#people-travelers', 'Dans le voyage, sur son téléphone');
    await steve.shot('16-avec-qui');

    await lea.evaluate(`document.querySelectorAll('dialog[open]').forEach(d => d.close()); true`);
    await lea.tap('#btn-trip-settings');
    assert.equal(await lea.evaluate(`!!document.querySelector('#btn-delete-trip')`), false);
    await lea.tap('#btn-quit-trip');
    await lea.shot('17-quitter');
    await lea.choose('Quitter le voyage');
    await lea.waitFor(`document.querySelector('#view-home.active') && !document.querySelector('#home-view').textContent.includes('Barcelone')`);
    assert.equal(server.dbService.listMembers(trip.id).length, 0);
    assert.deepEqual([...steve.errors, ...lea.errors], []);
  });

  async function invited(email) {
    const token = await login(email);
    const trip = await server.createTrip(token, { country: 'Portugal', mainCity: 'Lisbonne', startDate: day(20), endDate: day(24) });
    trip.travelers = [{ id: 'owner', name: 'Steve' }, { id: 'lea-1', name: 'Léa' }];
    const saved = (await store(trip, token)).data.trip;
    const link = (await server.api('POST', '/api/trip/invite', { token, body: { tripId: trip.id, travelerId: 'lea-1' } })).data.token;
    return { token, trip: saved, link };
  }

  test('TC-PLU-053 : sans compte, le lien passe par la connexion et y revient', async () => {
    const { trip, link } = await invited('hote@example.com');
    const page = await phone('localhost', null);
    await page.goto('about:blank');
    await page.send('Page.navigate', { url: `${page.base}/#invite=${link}` });
    await page.sees('#invite-view', 'Lisbonne');
    for (const width of [320, 430]) {
      await page.setViewport(width, 640, true);
      const over = await page.evaluate(`[document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('#invite-view h1, #invite-view .c-btn')].map(e => e.scrollWidth - e.clientWidth)]`);
      assert.ok(over.every(n => n <= 1), `${width} px : ${over}`);
    }
    await page.setViewport(390, 844, true);
    await page.sees('#invite-view', 'Rejoindre avec mon e-mail');
    await page.tap('#invite-view [data-act="join"]');
    await page.waitFor(`document.getElementById('login-email')?.offsetParent`);
    await page.evaluate(`document.getElementById('login-email').value = 'nouvelle.venue@example.com'; true`);
    await sleep(500);
    forgetLimits();
    await page.tap('#form-email .c-btn');
    await page.waitFor(`document.getElementById('login-code')?.value.length === 6`);
    await sleep(500);
    await page.evaluate(`document.getElementById('login-code').form.requestSubmit(); true`);
    await page.sees('#invite-view', 'Rejoindre le voyage');
    assert.equal(server.dbService.listMembers(trip.id).length, 0, 'rien n\'est rejoint sans un appui');
    await page.tap('#invite-view [data-act="join"]');
    await page.waitFor(`document.querySelector('#view-app.active')`);
    assert.equal(server.dbService.listMembers(trip.id).length, 1);
    assert.deepEqual(page.errors, []);

    // Un lien déjà servi le dit, et laisse continuer
    await page.goto('about:blank');
    await page.send('Page.navigate', { url: `${page.base}/#invite=${link}` });
    await page.sees('#invite-view', 'Invitation expirée');
    await page.tap('#invite-view [data-act="later"]');
    await page.waitFor(`document.querySelector('#view-home.active')`);
    await page.sees('#home-view', 'Lisbonne');
  });

  test('TC-PLU-054 : accès retiré : le voyage se ferme sur l\'autre téléphone, et le dit', async () => {
    const { token, trip, link } = await invited('hote2@example.com');
    const page = await phone('localhost', 'partie@example.com');
    await server.api('POST', '/api/invite/join', { token: page.token, body: { token: link } });
    await open(page);
    await page.sees('#view-app', 'avec Steve');
    await server.api('POST', '/api/trip/leave', { token, body: { tripId: trip.id, travelerId: 'lea-1' } });
    await page.evaluate(`document.dispatchEvent(new Event('visibilitychange')); true`);
    await page.waitFor(`document.querySelector('#view-home.active')`);
    await page.sees('body', 'Ce voyage n’est plus partagé avec toi.');
    assert.equal(await page.evaluate(`document.querySelector('#home-view').textContent.includes('Lisbonne')`), false);
  });
});
