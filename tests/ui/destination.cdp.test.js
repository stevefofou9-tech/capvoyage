import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser } from './cdp.js';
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
    await page.evaluate(`document.getElementById('btn-hero-demo').click(); true`);
    await page.waitFor(`document.querySelector('#plan-view .c-next')`);
    return page;
  }

  // Remplit l'étape 1 : pays, départ dans `inDays` jours, `days` jours sur place
  async function fillStep1(page, { country, city, inDays = 5, days = 3, budget = 600, typed = false }) {
    await page.evaluate(`document.getElementById('btn-trips').click(); document.getElementById('btn-profile-new-trip').click(); true`);
    await page.waitFor(`document.getElementById('wizard-step-1').offsetParent !== null`);
    await page.evaluate(`(() => {
      const set = (id, v) => { const el = document.getElementById(id); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
      const iso = n => { const d = new Date(); d.setDate(d.getDate() + n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
      if (${typed}) {
        document.getElementById('tab-btn-custom').click();
        set('wiz-country-input', ${JSON.stringify(country)}); set('wiz-city-input', ${JSON.stringify(city)});
      } else {
        [...document.querySelectorAll('.dest-card')].find(c => c.dataset.country === ${JSON.stringify(country)}).click();
        [...document.querySelectorAll('.cascading-city-chip')].find(c => c.dataset.city === ${JSON.stringify(city)}).click();
      }
      set('wiz-start-date', iso(${inDays})); set('wiz-end-date', iso(${inDays + days - 1})); set('wiz-budget', '${budget}');
      return true;
    })()`);
  }
  const next = async page => {
    await page.evaluate(`document.querySelector('#form-wizard-step-1 button[type="submit"]').click(); true`);
    await page.waitFor(`document.getElementById('wizard-step-2').offsetParent !== null`);
  };
  const finish = async page => {
    await page.evaluate(`document.getElementById('btn-wiz-finish').click(); true`);
    await page.waitFor(`document.getElementById('view-app').classList.contains('active')`);
    await sleep(200);
  };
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
  const demoTrip = page => page.evaluate(`JSON.parse(localStorage.getItem('capvoyage_demo_trip'))`);

  test('TC-CRE-001 : Barcelone → ni visa, ni vaccin, ni FCFA, ni taux, ni choix de devise', async () => {
    const page = await openDemo();
    await fillStep1(page, { country: 'Espagne', city: 'Barcelone' });
    assert.equal(await shown(page, '#wiz-currency'), false);
    assert.equal(await page.evaluate(`document.querySelectorAll('.step-dot').length`), 2);
    await next(page);
    await finish(page);
    const text = await visibleText(page);
    assert.match(text, /Barcelone/);
    assert.match(text, /600\s€/);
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
    await fillStep1(page, { country: 'Cameroun', city: 'Douala', inDays: 12, days: 21, budget: 2500 });
    assert.equal(await shown(page, '#wiz-currency'), true);
    assert.deepEqual(await page.evaluate(`[...document.getElementById('wiz-currency').options].map(o => o.value)`), ['XAF', 'EUR']);
    await next(page);
    await finish(page);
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

  test('TC-CRE-003 : un seul bouton final, contacts gardés, retour sans perte', async () => {
    const page = await openDemo();
    await fillStep1(page, { country: "cote d'ivoire", city: 'Abidjan', budget: 900, typed: true });
    assert.deepEqual(await page.evaluate(`[...document.getElementById('wiz-currency').options].map(o => o.value)`), ['XOF', 'EUR']);
    await next(page);
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('#wizard-step-2 .btn-primary')].map(b => b.textContent.trim())`), ['Créer mon voyage']);
    await page.evaluate(`document.getElementById('btn-wiz-back-1').click(); true`);
    assert.equal(await page.evaluate(`document.getElementById('wiz-budget').value`), '900');
    await next(page);
    // Le second nom est tapé sans toucher « Ajouter »
    await page.evaluate(`(() => { const n = document.getElementById('wiz-contact-name'); n.value = 'Awa'; document.getElementById('btn-wiz-add-contact').click(); n.value = 'Koffi'; return true; })()`);
    await finish(page);
    const trip = await demoTrip(page);
    assert.equal(trip.country, 'Côte d’Ivoire');
    assert.deepEqual(trip.contacts.map(c => c.name), ['Awa', 'Koffi']);
    assert.deepEqual(page.errors, []);
  });

  test('TC-PASS-001 : indiquer un passeport français retire l’alerte visa du Sénégal, pas les tâches', async () => {
    const page = await openDemo();
    await fillStep1(page, { country: 'Sénégal', city: 'Dakar', inDays: 10, days: 8 });
    await next(page);
    await finish(page);
    const alerts = () => page.evaluate(`document.getElementById('prepare-alert')?.innerText ?? ''`);
    assert.match(await alerts(), /Visa/);
    const before = (await demoTrip(page)).todos;
    await page.evaluate(`(() => { document.getElementById('btn-trips').click(); document.querySelector('input[name="passport"][value="FR"]').click(); return true; })()`);
    await sleep(150);
    assert.doesNotMatch(await alerts(), /Visa/);
    assert.deepEqual((await demoTrip(page)).todos, before);
    // Au clavier aussi : la fenêtre reste ouverte (clic synthétique en 0,0)
    assert.equal(await page.evaluate(`document.getElementById('dialog-user-profile').open`), true);
    // Le choix survit au rechargement
    await page.goto(server.base + '/');
    await page.waitFor(`document.querySelector('#plan-view .c-next')`);
    assert.doesNotMatch(await alerts(), /Visa/);
    assert.equal(await page.evaluate(`document.getElementById('btn-trips').click(); document.querySelector('input[name="passport"][value="FR"]').checked`), true);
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
      await page.waitFor(`document.querySelector('#plan-view .c-next')`);
      return page;
    };
    const phone = await open();
    await phone.evaluate(`(() => { document.getElementById('btn-trips').click(); document.querySelector('input[name="passport"][value="FR"]').click(); return true; })()`);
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
      await fillStep1(page, { country: 'Italie', city: 'Rome' });
      await next(page);
      await finish(page);
      const trip = await demoTrip(page);
      assert.equal(trip.country, 'Italie');
      assert.equal(trip.todos.length, 5);
    } finally {
      if (!stopped) await own.stop();
    }
  });
});
