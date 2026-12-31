import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser } from './cdp.js';
import { startTestServer } from '../api/helpers.js';
import { TripDates } from '../../src/domain/TripDates.js';
import { getLocalDateTime } from '../../src/domain/NowService.js';

const chromePath = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const plain = s => s.replace(/[\u00a0\u202f]/g, ' ');
const iso = n => TripDates.addDays(getLocalDateTime().date, n);

// Réseau simulé, conservé au rechargement : « off » coupe tout, « lost » perd la réponse d'un enregistrement
const NETWORK = `(() => { const real = window.fetch; window.fetch = async (url, o = {}) => {
  const mode = localStorage.getItem('test_network');
  if (mode === 'off' && String(url).startsWith('/api/')) throw new TypeError('Failed to fetch');
  const res = await real(url, o);
  if (mode === 'lost' && o.method === 'POST' && String(url) === '/api/trip') throw new TypeError('Failed to fetch');
  return res; }; })()`;

// Module 29, publication B : accueil, année, création, page des visiteurs.
describe('Mes voyages (TC-CAP publication B, Chrome headless via CDP)', { skip: chromePath ? false : 'Chrome introuvable (définir CHROME_PATH)', concurrency: 3 }, () => {
  let browser;
  const servers = [];
  before(async () => { browser = await launchBrowser(chromePath); });
  after(async () => {
    await browser?.close();
    for (const s of servers) await s.stop();
  });

  async function visit({ signedIn = false, storage = {}, trips = [] } = {}) {
    const server = await startTestServer();
    servers.push(server);
    const page = await browser.newPage();
    await page.setViewport(390, 844, true);
    await page.addInitScript(NETWORK);
    const local = { ...storage };
    let token = null;
    const created = [];
    if (signedIn) {
      token = await server.login('voyages@example.com');
      for (const t of trips) created.push(await server.createTrip(token, { totalBudget: 900, baseCurrency: 'EUR', ...t }));
      local.capvoyage_session = JSON.stringify({ token, email: 'voyages@example.com' });
    }
    await page.goto(server.base + '/');
    await page.evaluate(`localStorage.clear(); Object.entries(${JSON.stringify(local)}).forEach(([k, v]) => localStorage.setItem(k, v)); true`);
    await page.goto(server.base + '/');
    await page.waitFor(signedIn || local.capvoyage_session ? `document.querySelector('#view-home.active') && !document.querySelector('.is-loading')` : `document.querySelector('#view-visitor.active')`);
    await sleep(300);
    const onServer = async () => (await server.api('GET', '/api/user/trips', { token })).data.trips.map(t => t.trip);
    return { page, server, token, created, onServer };
  }

  const text = async (page, sel) => plain(await page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`)).trim();
  const tap = async (page, sel) => { await page.tap(sel); await sleep(450); };
  const tapWith = async (page, root, words) => { await page.evaluate(`(() => { const b = [...document.querySelectorAll('${root} button')].find(x => x.textContent.includes(${JSON.stringify(words)})); if (!b) throw new Error('absent : ' + ${JSON.stringify(words)}); b.click(); return true; })()`); await sleep(500); };
  const screen = page => page.evaluate(`document.querySelector('.view-screen.active').id`);
  const back = async page => { await page.evaluate(`history.back(); true`); await sleep(500); };
  const network = (page, mode) => page.evaluate(`localStorage.setItem('test_network', '${mode}'); true`);
  const device = (page, key = 'capvoyage_trips_v1') => page.evaluate(`Object.values(JSON.parse(localStorage.getItem('${key}') || '{}'))`);
  const spend = async (page, amount, category = 'food') => {
    await page.waitFor(`document.getElementById('dialog-entry').open`);
    await sleep(400);
    for (const k of amount) await page.tap(`#dialog-entry [data-act="key"][data-v="${k}"]`);
    await tap(page, `#dialog-entry [data-act="category"][data-v="${category}"]`);
  };
  const type = async (page, id, words) => { await page.evaluate(`document.getElementById('${id}').focus(); true`); await page.send('Input.insertText', { text: words }); await sleep(100); };

  test('TC-CAP-009 : visiteur, Barcelone en sept touches au plus, sans clavier, et rien n’est envoyé', async () => {
    const { page, server } = await visit();
    const touches = ['#btn-start', '#create-results button', '[data-act="type"][data-v="city"]', '#create-types', '#create-view [data-act="range"]', '#create-dates', '[data-act="party"][data-v="deux"]'];
    for (const sel of touches) await tap(page, sel);
    assert.ok(touches.length <= 7);
    assert.equal(await screen(page), 'view-app');
    assert.equal(await text(page, '#trip-name'), 'Barcelone');
    assert.match(await text(page, '#trip-party'), /à deux/);
    const [trip] = await device(page, 'capvoyage_demo_trips_v1');
    assert.deepEqual([trip.country, trip.types, trip.party, trip.totalBudget, trip.version], ['Espagne', ['city'], 'deux', 0, 0]);
    assert.ok(trip.days.length <= 3);
    const titles = trip.todos.map(t => t.title);
    assert.equal(new Set(titles).size, titles.length);
    assert.equal(server.dbService.getTripById(trip.id), null);
    await back(page);
    assert.equal(await screen(page), 'view-home', 'les questions ne reviennent pas');
    assert.equal(await page.evaluate(`history.state?.depth || 0`), 0);
    assert.deepEqual(page.errors, []);
  });

  test('TC-RET-001 : ville et plage, les tâches des deux ; « Continuer » attend un choix', async () => {
    const { page } = await visit();
    await tap(page, '#btn-start');
    await tap(page, '#create-results button');
    assert.equal(await page.evaluate(`document.getElementById('create-types').disabled`), true);
    const chosen = () => page.evaluate(`[...document.querySelectorAll('[data-act="type"][aria-pressed="true"]')].map(b => b.dataset.v)`);
    for (const key of ['sun', 'city', 'hill', 'hill']) await tap(page, `[data-act="type"][data-v="${key}"]`);
    assert.deepEqual(await chosen(), ['city', 'sun'], 'toucher deux fois retire');
    await tap(page, '#create-types');
    assert.match(await text(page, '#create-choice'), /ville et plage/);
    await back(page);
    assert.deepEqual(await chosen(), ['city', 'sun'], 'choix retrouvés');
    await tap(page, '#create-types');
    await tap(page, '#create-view [data-act="range"]');
    await tap(page, '#create-dates');
    await tap(page, '[data-act="party"][data-v="deux"]');
    const [trip] = await device(page, 'capvoyage_demo_trips_v1');
    assert.deepEqual(trip.types, ['city', 'sun']);
    const titles = trip.todos.map(t => t.title);
    for (const title of ['Réserver les visites', 'Crème solaire et maillot']) assert.equal(titles.filter(t => t === title).length, 1, title);
    assert.ok(!titles.includes('Chaussures de marche'));
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-009 : ville absente au Pérou, le pays est demandé ; visa à prévoir, euro seul, pas d’aiguille', async () => {
    const { page } = await visit();
    await tap(page, '#btn-start');
    await type(page, 'create-search', 'Huaraz');
    await tapWith(page, '#create-results', 'Huaraz');
    assert.equal(await text(page, '#create-title'), 'Huaraz, dans quel pays ?');
    await type(page, 'create-country', 'pero');
    if (!(await text(page, '#create-results')).includes('Pérou')) assert.fail('« pero » trouve le Pérou');
    await tapWith(page, '#create-results', 'Pérou');
    assert.equal(await page.evaluate(`document.querySelector('#create-view .c-dial').classList.contains('is-blind')`), true);
    await tap(page, '[data-act="type"][data-v="hill"]');
    await tap(page, '#create-types');
    await tap(page, '#create-view [data-act="range"]');
    await tap(page, '#create-dates');
    await tap(page, '#create-view .c-link');
    const [trip] = await device(page, 'capvoyage_demo_trips_v1');
    assert.deepEqual([trip.country, trip.party ?? null, trip.currencies.map(c => c.code)], ['Pérou', null, ['EUR']]);
    assert.ok(trip.todos.some(t => /visa/i.test(t.title)), 'visa à prévoir');
    assert.equal(await page.evaluate(`document.querySelector('#prepare-view .c-dial').classList.contains('is-blind')`), true);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-008 : retour pendant la création, chaque question est retrouvée remplie ; année, voyage, année, accueil', async () => {
    const { page } = await visit({ signedIn: true, trips: [{ country: 'Italie', mainCity: 'Rome', startDate: iso(-3), endDate: iso(1) }, { country: 'Grèce', mainCity: 'Athènes', startDate: iso(-40), endDate: iso(-35) }] });
    await tap(page, '#btn-new-trip');
    await type(page, 'create-search', 'lisb');
    await tap(page, '#create-results button');
    await tap(page, '[data-act="type"][data-v="sun"]');
    await tap(page, '#create-types');
    await tap(page, '#create-view [data-act="range"]');
    await tap(page, '#create-dates');
    await back(page);
    assert.match(await text(page, '#create-dates'), /Continuer, \d jours?/);
    await back(page);
    assert.equal(await page.evaluate(`document.querySelector('[data-act="type"][aria-pressed="true"]').dataset.v`), 'sun');
    await back(page);
    assert.equal(await page.evaluate(`document.getElementById('create-search').value`), 'lisb');
    await tap(page, '#create-view [data-act="back"]');
    assert.equal(await screen(page), 'view-home');
    assert.equal((await device(page)).length, 2, 'rien n’a été créé');

    // Une dépense pour que l'année existe
    await tap(page, '#btn-home-expense');
    await spend(page, '42');
    assert.equal(await screen(page), 'view-app');
    assert.equal(await page.evaluate(`document.querySelector('.tab-pane.active').id`), 'tab-budget');
    await back(page);
    await tap(page, '#btn-year');
    assert.equal(await screen(page), 'view-year');
    await tapWith(page, '#year-view', 'Rome');
    assert.equal(await screen(page), 'view-app');
    await back(page);
    assert.equal(await screen(page), 'view-year');
    await back(page);
    assert.equal(await screen(page), 'view-home');
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-010 : deux voyages, réseau coupé, une dépense dans chacun, rechargement, réseau rétabli', async () => {
    const { page, onServer } = await visit({ signedIn: true, trips: [{ country: 'Italie', mainCity: 'Rome', startDate: iso(-1), endDate: iso(3) }, { country: 'Espagne', mainCity: 'Séville', startDate: iso(-30), endDate: iso(-26) }] });
    await network(page, 'off');
    for (const [city, amount] of [['Rome', '11'], ['Séville', '22']]) {
      await tapWith(page, '#home-view', city);
      await tap(page, '#btn-add-expense');
      await spend(page, amount);
      await tap(page, '#btn-trips');
    }
    await page.goto(await page.evaluate(`location.href`));
    await page.waitFor(`document.querySelector('#view-home.active .c-trip')`);
    assert.equal((await onServer()).flatMap(t => t.expenses).length, 0);
    await page.evaluate(`localStorage.removeItem('test_network'); window.dispatchEvent(new Event('online')); true`);
    await sleep(900);
    const saved = Object.fromEntries((await onServer()).map(t => [t.days[0].city, t.expenses.map(e => e.amount)]));
    assert.deepEqual(saved, { Rome: [11], 'Séville': [22] });
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-010 : l’ancien rangement à un seul voyage est repris, compte et démo', async () => {
    const { page, created, onServer } = await visit({ signedIn: true, trips: [{ country: 'Italie', mainCity: 'Rome', startDate: iso(5), endDate: iso(8) }] });
    const edited = { ...created[0], ideas: [{ id: 'w1', title: 'Ostie', status: 'À planifier', contactIds: [] }] };
    await page.evaluate(`localStorage.removeItem('capvoyage_trips_v1'); localStorage.setItem('capvoyage_trip_cache', ${JSON.stringify(JSON.stringify(edited))});
      localStorage.setItem('capvoyage_sync_v1', ${JSON.stringify(JSON.stringify({ pending: { [edited.id]: { trip: edited, baseVersion: edited.version } }, conflicts: {} }))}); true`);
    await page.goto(await page.evaluate(`location.href`));
    await page.waitFor(`document.querySelector('#view-home.active .c-trip')`);
    await sleep(700);
    assert.deepEqual((await onServer())[0].ideas.map(i => i.title), ['Ostie']);
    assert.equal(await page.evaluate(`localStorage.getItem('capvoyage_trip_cache')`), null);

    const demo = { ...created[0], id: 'trip-demo-1', isDemo: true };
    const old = await visit({ storage: { capvoyage_demo_trip: JSON.stringify(demo), capvoyage_session: JSON.stringify({ isDemo: true, email: 'demo' }) } });
    assert.match(await text(old.page, '#home-view'), /Rome/);
    assert.deepEqual([...page.errors, ...old.page.errors], []);
  });

  test('TC-CAP-011 : création hors ligne, réponse perdue puis envoi répété : un seul voyage sur le serveur', async () => {
    const { page, onServer } = await visit({ signedIn: true });
    await network(page, 'off');
    await tap(page, '#btn-home-create');
    await tapWith(page, '#create-results', 'Douala');
    await tap(page, '[data-act="type"][data-v="family"]');
    await tap(page, '#create-types');
    await tap(page, '#create-view [data-act="range"]');
    await tap(page, '#create-dates');
    await tap(page, '[data-act="party"][data-v="famille"]');
    assert.equal(await text(page, '#trip-name'), 'Douala');
    assert.equal(await page.evaluate(`document.getElementById('sync-indicator').dataset.status`), 'pending');
    assert.deepEqual(await onServer(), []);
    await network(page, 'lost');
    await page.evaluate(`window.dispatchEvent(new Event('online')); true`);
    await sleep(600);
    assert.equal((await onServer()).length, 1);
    await page.evaluate(`localStorage.removeItem('test_network'); window.dispatchEvent(new Event('online')); true`);
    await page.waitFor(`document.getElementById('sync-indicator').dataset.status === 'saved'`);
    await tap(page, '#btn-next-done'); // la suite s'enregistre normalement
    const trips = await onServer();
    assert.equal(trips.length, 1);
    assert.equal(trips[0].todos.filter(t => t.status === 'Fait').length, 1);
    assert.deepEqual(page.errors, []);
  });

  test('Un visiteur crée un voyage puis son compte : le voyage le suit, l’exemple non', async () => {
    const { page, server } = await visit();
    await tap(page, '#btn-demo');
    await tap(page, '#btn-trips');
    await tap(page, '#btn-new-trip');
    await tapWith(page, '#create-results', 'Rome');
    await tap(page, '[data-act="type"][data-v="city"]');
    await tap(page, '#create-types');
    await tap(page, '#create-view [data-act="range"]');
    await tap(page, '#create-dates');
    await tap(page, '[data-act="party"][data-v="amis"]');
    await tap(page, '#btn-trips');
    await tap(page, '#home-demo .c-link');
    await type(page, 'login-email', 'nouvelle@example.com');
    await tap(page, '#form-email .c-btn');
    await page.waitFor(`document.getElementById('login-code')`);
    await sleep(300);
    await tap(page, '#form-code .c-btn');
    await page.waitFor(`document.querySelector('#view-home.active') && !document.getElementById('home-demo')`);
    await sleep(700);
    assert.match(await text(page, '#toast-container'), /1 voyage de ce téléphone est maintenant dans ton compte/);
    const trips = await device(page);
    assert.deepEqual(trips.map(t => t.days[0].city), ['Rome']);
    assert.ok(server.dbService.getTripById(trips[0].id));
    assert.deepEqual(await device(page, 'capvoyage_demo_trips_v1'), []);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-007 : sans compte, supprimer un voyage puis annuler', async () => {
    const { page } = await visit();
    await tap(page, '#btn-demo');
    await page.waitFor(`document.querySelector('#view-app.active')`); // l'exemple vient du serveur
    const [before] = await device(page, 'capvoyage_demo_trips_v1');
    await tap(page, '#btn-trip-settings');
    await tap(page, '#btn-delete-trip');
    assert.equal(await screen(page), 'view-home');
    assert.match(await text(page, '#home-view'), /Où pars-tu/);
    await tapWith(page, '#toast-container', 'Annuler');
    assert.deepEqual((await device(page, 'capvoyage_demo_trips_v1'))[0], before);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-006 : Mon année, le voyage à venir ne compte pas', async () => {
    const { page, created, server, token } = await visit({ signedIn: true, trips: [{ country: 'Italie', mainCity: 'Rome', startDate: iso(-2), endDate: iso(3) }, { country: 'Grèce', mainCity: 'Athènes', startDate: iso(20), endDate: iso(25) }] });
    const [rome] = created;
    const e = (id, amount, category) => ({ id, label: '', amount, currency: 'EUR', category, convertedBaseAmount: amount, date: iso(-1), createdAt: '2026-01-01T00:00:00Z' });
    await server.api('POST', '/api/trip', { token, body: { baseVersion: rome.version, trip: { ...rome, expenses: [e('a', 90, 'Transport'), e('b', 210, 'Hébergement')] } } });
    await page.goto(await page.evaluate(`location.href`));
    await page.waitFor(`document.getElementById('btn-year')`);
    assert.match(await text(page, '#btn-year'), /300 €[\s\S]*1 voyage, 3 jours, 100 € par jour/);
    await tap(page, '#btn-year');
    const year = await text(page, '#year-view');
    assert.match(year, /Logement\s*70 %\s*210 €[\s\S]*Transport\s*30 %\s*90 €[\s\S]*Rome/);
    assert.doesNotMatch(year, /Athènes/);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-016 : sept couleurs à 7:1, boussole au cap réel, immobile si les animations sont réduites', async () => {
    const { page } = await visit();
    await page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await tap(page, '#btn-demo');
    const seen = await page.evaluate(`(() => {
      const app = document.getElementById('view-app'); const cover = document.querySelector('#prepare-view .c-cover');
      const lum = c => { const [r, g, b] = c.match(/[\\d.]+/g).map(Number).map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
      cover.style.transition = 'none';
      const ratios = [0, 1, 2, 3, 4, 5, 6].map(i => { app.className = app.className.replace(/tc-\\d/, 'tc-' + i); return 1.05 / (lum(getComputedStyle(cover).backgroundColor) + .05); });
      app.classList.add('is-opening');
      const needle = getComputedStyle(document.querySelector('.tab-pane.active .c-needle'));
      return { ratios, moves: needle.animationName !== 'none' && parseFloat(needle.animationDuration) > .01, cap: document.querySelector('#prepare-view .c-needle').style.getPropertyValue('--cap') };
    })()`);
    assert.ok(seen.ratios.every(r => r >= 7), seen.ratios.map(r => r.toFixed(1)).join(', '));
    assert.equal(seen.moves, false);
    assert.ok(parseFloat(seen.cap) > 160 && parseFloat(seen.cap) < 190, `le Cameroun est au sud : ${seen.cap}`);
    assert.deepEqual(page.errors, []);
  });
});
