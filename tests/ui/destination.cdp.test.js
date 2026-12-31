import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser, openFirstTrip } from './cdp.js';
import { startTestServer } from '../api/helpers.js';

const chromePath = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TABS = ['tab-planning', 'tab-todos', 'tab-budget'];

// Module 27, parcours navigateur : création en deux étapes et contenu selon la destination.
describe('Voyage selon la destination (TC-CRE, TC-PASS, Chrome headless via CDP)', { skip: chromePath ? false : 'Chrome introuvable (définir CHROME_PATH)' }, () => {
  let server, browser;
  before(async () => {
    server = await startTestServer();
    browser = await launchBrowser(chromePath);
  });
  after(async () => {
    await browser?.close();
    await server?.stop();
  });

  async function openDemo(base = server.base) {
    const page = await browser.newPage();
    await page.setViewport(390, 844, true);
    await page.goto(base + '/');
    await page.evaluate(`localStorage.clear(); true`);
    await page.goto(base + '/');
    await page.evaluate(`document.getElementById('btn-demo').click(); true`);
    await page.waitFor(`document.querySelector('#plan-view .c-next')`);
    return page;
  }

  // Les quatre questions : où, quel genre, quand (départ dans `inDays` jours, `days` jours sur place), avec qui
  const answer = async (page, selector) => { await page.tap(selector); await sleep(450); };
  async function create(page, { country, city, inDays = 5, days = 3, type = 'city', party = 'deux' }) {
    if (await page.evaluate(`document.querySelector('#view-app.active') !== null`)) await answer(page, '#btn-trips');
    await answer(page, '#btn-new-trip');
    await page.evaluate(`document.getElementById('create-search').focus(); true`);
    await page.send('Input.insertText', { text: city });
    await answer(page, '#create-results button');
    if (await page.evaluate(`!!document.getElementById('create-country')`)) {
      await page.evaluate(`document.getElementById('create-country').focus(); true`);
      await page.send('Input.insertText', { text: country });
      await answer(page, '#create-results button');
    }
    await answer(page, `[data-act="type"][data-v="${type}"]`);
    await answer(page, '#create-types');
    for (const n of [inDays, inDays + days - 1]) {
      const day = `#create-view [data-act="day"][data-v="${iso(n)}"]`;
      for (let i = 0; i < 3 && !(await page.evaluate(`!!document.querySelector('${day}')`)); i++) await answer(page, '#create-view [data-act="month"][data-v="1"]');
      await answer(page, day);
    }
    await answer(page, '#create-dates');
    await answer(page, `[data-act="party"][data-v="${party}"]`);
    await page.waitFor(`document.querySelector('#view-app.active')`);
    await sleep(200);
  }
  const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const visibleText = async page => {
    let text = '';
    for (const tab of TABS) {
      await page.evaluate(`document.querySelector('.c-tab[data-tab="${tab}"]').click(); true`);
      await sleep(80);
      text += await page.evaluate(`document.getElementById('view-app').innerText`) + '\n';
    }
    return text;
  };
  const shown = (page, sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); return !!el && el.offsetParent !== null; })()`);
  // Note une dépense avec la saisie du lot 1 : les chiffres, puis la catégorie
  const spend = async (page, keys, category) => {
    await page.evaluate(`document.getElementById('btn-add-expense').click(); true`);
    await page.waitFor(`document.getElementById('dialog-entry').open`);
    for (const k of keys) await page.evaluate(`document.querySelector('#dialog-entry [data-act="key"][data-v="${k}"]').click(); true`);
    const hint = await page.evaluate(`document.getElementById('entry-hint').textContent`);
    if (category) await page.evaluate(`document.querySelector('#dialog-entry [data-act="category"][data-v="${category}"]').click(); true`);
    return hint;
  };
  // Le dernier voyage créé sur l'appareil
  const demoTrip = page => page.evaluate(`Object.values(JSON.parse(localStorage.getItem('capvoyage_demo_trips_v1'))).filter(t => t.id !== 'trip-cameroun-seed').at(-1)`);

  test('TC-CRE-001 : Barcelone → ni visa, ni vaccin, ni FCFA, ni taux, ni choix de devise', async () => {
    const page = await openDemo();
    await create(page, { country: 'Espagne', city: 'Barcelone' });
    const text = await visibleText(page);
    assert.match(text, /Barcelone/);
    assert.doesNotMatch(text, /visa|fièvre|paludisme|FCFA|XAF/i);
    await page.evaluate(`document.querySelector('.c-tab[data-tab="tab-budget"]').click(); true`);
    assert.equal(await shown(page, '.c-rate'), false);
    await spend(page, '18,5');
    assert.equal(await shown(page, '#entry-currency'), false);
    await page.evaluate(`document.querySelector('#dialog-entry [data-act="category"][data-v="food"]').click(); true`);
    await sleep(200);
    const trip = await demoTrip(page);
    assert.equal(trip.expenses[0].currency, 'EUR');
    assert.equal(trip.expenses[0].convertedBaseAmount, 18.5);
    assert.deepEqual(trip.currencies.map(c => c.code), ['EUR']);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CRE-002 : Cameroun → alertes, deux devises et taux', async () => {
    const page = await openDemo();
    await create(page, { country: 'Cameroun', city: 'Douala', inDays: 12, days: 21, type: 'family', party: 'famille' });
    assert.match(await page.evaluate(`document.getElementById('prepare-alert').innerText`), /Visa|Fièvre Jaune/);
    const text = await visibleText(page);
    for (const word of [/Visa/, /Fièvre Jaune/, /FCFA/]) assert.match(text, word);
    await page.evaluate(`document.querySelector('.c-tab[data-tab="tab-budget"]').click(); true`);
    assert.match(await page.evaluate(`document.querySelector('.c-rate').innerText`), /1\s€ = 655,957\sFCFA/);
    // Avant le départ, la saisie propose la devise du budget ; la puce passe au franc CFA
    await spend(page, '6560');
    assert.equal(await shown(page, '#entry-currency'), true);
    await page.evaluate(`document.getElementById('entry-currency').click(); true`);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CRE-003 : ville inconnue → on demande le pays ; ses devises et sa liste suivent', async () => {
    const page = await openDemo();
    await create(page, { country: "cote d'ivoire", city: 'Grand-Bassam', type: 'sun' });
    const trip = await demoTrip(page);
    assert.equal(trip.country, 'Côte d’Ivoire');
    assert.deepEqual([trip.days.map(d => d.city), trip.types, trip.party, trip.totalBudget], [['Grand-Bassam', 'Grand-Bassam', 'Grand-Bassam'], ['sun'], 'deux', 0]);
    assert.deepEqual(trip.currencies.map(c => c.code).sort(), ['EUR', 'XOF']);
    assert.deepEqual(page.errors, []);
  });

  test('TC-PASS-001 : indiquer un passeport français retire l’alerte visa du Sénégal, pas les tâches', async () => {
    const page = await openDemo();
    await create(page, { country: 'Sénégal', city: 'Dakar', inDays: 10, days: 8 });
    const alerts = () => page.evaluate(`document.getElementById('prepare-alert')?.innerText ?? ''`);
    assert.match(await alerts(), /Visa/);
    const before = (await demoTrip(page)).todos;
    await answer(page, '#btn-trips');
    await answer(page, '#btn-account');
    await page.evaluate(`document.querySelector('input[name="passport"][value="FR"]').click(); true`);
    await sleep(150);
    assert.deepEqual((await demoTrip(page)).todos, before);
    // Au clavier aussi : la fenêtre reste ouverte (clic synthétique en 0,0)
    assert.equal(await page.evaluate(`document.getElementById('dialog-user-profile').open`), true);
    // Le choix survit au rechargement
    await page.goto(server.base + '/');
    await page.waitFor(`document.querySelector('#view-home.active')`);
    await page.evaluate(`[...document.querySelectorAll('#home-view [data-act="open"]')].find(b => b.textContent.includes('Dakar')).click(); true`);
    await sleep(500);
    assert.doesNotMatch(await alerts(), /Visa/);
    await answer(page, '#btn-trips');
    await answer(page, '#btn-account');
    assert.equal(await page.evaluate(`document.querySelector('input[name="passport"][value="FR"]').checked`), true);
    assert.deepEqual(page.errors, []);
  });

  test('TC-PASS-002 : avec un compte, le passeport suit d’un appareil à l’autre', async () => {
    const token = await server.login('denis@example.com');
    await server.createTrip(token, { country: 'Sénégal', mainCity: 'Dakar', startDate: '2027-05-01', endDate: '2027-05-08' });
    const open = async () => {
      const page = await browser.newPage();
      await page.setViewport(390, 844, true);
      await page.goto(server.base + '/');
      await page.evaluate(`localStorage.clear(); localStorage.setItem('capvoyage_session', JSON.stringify({ token: '${token}', email: 'denis@example.com', isDemo: false })); true`);
      await page.goto(server.base + '/');
      await page.waitFor(`document.querySelector('#view-home.active .c-trip')`);
      return page;
    };
    const phone = await open();
    await phone.evaluate(`(() => { document.getElementById('btn-account').click(); document.querySelector('input[name="passport"][value="FR"]').click(); return true; })()`);
    await sleep(300);
    assert.deepEqual((await server.api('GET', '/api/user/profile', { token })).data.passports, ['FR']);
    const laptop = await open(); // stockage local vidé : seul le compte connaît le choix
    await laptop.waitFor(`JSON.parse(localStorage.getItem('capvoyage_passports') || '{}').passports?.[0] === 'FR'`);
    assert.deepEqual([...phone.errors, ...laptop.errors], []);
  });

  test('TC-PASS-003 / TC-MONO-006 : budget partagé d’un voyage en Espagne, sans FCFA ni alerte', async () => {
    const token = await server.login('emma@example.com');
    const trip = await server.createTrip(token, { country: 'Sénégal', mainCity: 'Dakar', startDate: '2027-01-05', endDate: '2027-01-08' });
    const spain = await server.createTrip(token, { country: 'Espagne', mainCity: 'Barcelone', startDate: '2027-01-05', endDate: '2027-01-08' });
    const sections = { planning: true, todos: true, budget: true, contacts: true };
    for (const [t, forbidden] of [[spain, /FCFA|XAF|visa/i], [trip, null]]) {
      const { data } = await server.api('PUT', '/api/trip/sharing', { token, body: { tripId: t.id, enabled: true, sections } });
      const page = await browser.newPage();
      await page.setViewport(390, 844, true);
      await page.goto(`${server.base}/?share=${data.sharing.token}`);
      await page.waitFor(`document.querySelector('#plan-view .c-next')`);
      assert.equal(await page.evaluate(`!!document.getElementById('prepare-alert')`), false);
      if (forbidden) assert.doesNotMatch(await visibleText(page), forbidden);
      assert.deepEqual(page.errors, []);
    }
  });

  test('TC-CRE-005 : serveur coupé, un voyage se crée quand même avec la bonne liste', async () => {
    const own = await startTestServer();
    let stopped = false;
    try {
      const page = await openDemo(own.base);
      await page.evaluate(`navigator.serviceWorker.ready.then(() => true)`);
      await page.waitFor(`caches.match('/domain/DestinationRules.js').then(r => !!r)`);
      await own.stop(); stopped = true;
      await page.goto(own.base + '/');
      await page.waitFor(`document.querySelector('#plan-view .c-next')`);
      await create(page, { country: 'Italie', city: 'Rome' });
      const trip = await demoTrip(page);
      assert.equal(trip.country, 'Italie');
      assert.ok(trip.todos.length >= 5);
    } finally {
      if (!stopped) await own.stop();
    }
  });
});
