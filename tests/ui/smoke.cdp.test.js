import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser, openFirstTrip } from './cdp.js';
import { startTestServer } from '../api/helpers.js';

const chromePath = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Parcours navigateur réels (TC-UI-004 à 009). Ignorés si aucun Chrome n'est disponible ;
// la CI installe Chrome et définit CHROME_PATH.
describe('Suite Parcours Navigateur (TC-UI, Chrome headless via CDP)', { skip: chromePath ? false : 'Chrome introuvable (définir CHROME_PATH)' }, () => {
  let server;
  let browser;

  before(async () => {
    server = await startTestServer();
    browser = await launchBrowser(chromePath);
  });

  after(async () => {
    await browser?.close();
    await server?.stop();
  });

  async function addWish(page, title) {
    await page.evaluate(`document.querySelector('#plan-view [data-act="add"]').click(); document.getElementById('ask-input').value = ${JSON.stringify(title)}; document.getElementById('ask-submit').click(); true`);
  }

  test('TC-UI-004 : page des visiteurs → « Se connecter » → adresse, code, « Mes voyages » ; retour à l’adresse remplie', async () => {
    const page = await browser.newPage();
    await page.setViewport(390, 844, true);
    await page.goto(server.base + '/');
    await page.tap('#btn-login');
    await page.waitFor(`document.activeElement.id === 'login-email'`);
    await page.send('Input.insertText', { text: 'pas une adresse' });
    await page.tap('#form-email .c-btn');
    await page.waitFor(`!document.querySelector('#login-view .c-error').hidden`);
    await page.evaluate(`document.getElementById('login-email').select(); true`);
    await page.send('Input.insertText', { text: 'visiteur@example.com' });
    await page.tap('#form-email .c-btn');
    await page.waitFor(`document.getElementById('login-code')`);
    await sleep(300);
    await page.evaluate(`history.back(); true`);
    await page.waitFor(`document.getElementById('login-email')?.value === 'visiteur@example.com'`);
    await sleep(300);
    await page.tap('#form-email .c-btn');
    await page.waitFor(`document.getElementById('login-code')`);
    const code = await page.evaluate(`document.getElementById('login-code').value`);
    await page.evaluate(`document.getElementById('login-code').value = ''; document.getElementById('login-code').focus(); true`);
    await page.send('Input.insertText', { text: code }); // le sixième chiffre valide seul
    await page.waitFor(`document.querySelector('#view-home.active #btn-home-create')`);
    assert.equal(await page.evaluate(`history.state?.depth || 0`), 0);
    assert.deepEqual(page.errors, []);
  });

  test('TC-UI-005 : démo → ajout d\'activité local, aucune écriture serveur', async () => {
    const page = await browser.newPage();
    await page.goto(server.base + '/');
    await page.evaluate(`localStorage.clear(); true`);
    await page.goto(server.base + '/');
    await page.evaluate(`(() => {
      window.__writes = [];
      const original = window.fetch;
      window.fetch = (url, opts = {}) => {
        if ((opts.method || 'GET') !== 'GET') window.__writes.push(String(url));
        return original(url, opts);
      };
      document.getElementById('btn-demo').click();
      return true;
    })()`);
    await page.waitFor(`document.getElementById('view-app').classList.contains('active') && document.querySelector('#plan-view .c-next')`);
    await addWish(page, 'Marché de Mboppi');
    await page.waitFor(`(localStorage.getItem('capvoyage_demo_trips_v1') || '').includes('Marché de Mboppi')`);
    assert.deepEqual(await page.evaluate(`window.__writes`), []);
    assert.equal((await server.api('GET', '/api/trip')).data.days.some(d => d.activities.some(a => a.title === 'Marché de Mboppi')), false);
    assert.deepEqual(page.errors, []);
  });

  test('TC-UI-006 & 007 : 375 px → pas de débordement, en-tête ≤ 15 %, cibles ≥ 48 px', async () => {
    const page = await browser.newPage();
    await page.setViewport(375, 812, true);
    await page.goto(server.base + '/');
    await page.evaluate(`document.getElementById('btn-demo').click(); true`);
    await page.waitFor(`document.getElementById('view-app').classList.contains('active') && document.querySelector('#plan-view .c-next')`);
    await sleep(300);

    const metrics = await page.evaluate(`(() => {
      const de = document.documentElement;
      const widths = {};
      for (const tab of ['tab-planning', 'tab-todos', 'tab-budget']) {
        document.querySelector('.c-tab[data-tab="' + tab + '"]').click();
        widths[tab] = de.scrollWidth;
      }
      document.querySelector('.c-tab[data-tab="tab-planning"]').click();
      const small = [...document.querySelectorAll('#view-app button, #view-app a[href], #view-app input, #view-app select')]
        .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 47.5 && !el.closest('dialog'); })
        .map(el => (el.id || el.className || el.tagName) + ':' + Math.round(el.getBoundingClientRect().height));
      return {
        clientWidth: de.clientWidth,
        widths,
        headerRatio: document.querySelector('.c-header').getBoundingClientRect().height / window.innerHeight,
        bottomNav: getComputedStyle(document.querySelector('.c-nav')).display,
        small
      };
    })()`);

    for (const [tab, width] of Object.entries(metrics.widths)) {
      assert.ok(width <= metrics.clientWidth, `${tab} déborde : ${width}px > ${metrics.clientWidth}px`);
    }
    assert.ok(metrics.headerRatio <= 0.15, `en-tête trop haut : ${Math.round(metrics.headerRatio * 100)} %`);
    assert.equal(metrics.bottomNav, 'flex');
    assert.deepEqual(metrics.small, []);
  });

  test('TC-UI-008 : lien partagé « Programme seul » → lecture seule, onglets masqués', async () => {
    const token = await server.login('lecteur.ui@example.com');
    await server.createTrip(token);
    const { data } = await server.api('PUT', '/api/trip/sharing', { token, body: { enabled: true } });

    const page = await browser.newPage();
    await page.goto(`${server.base}/?share=${data.sharing.token}`);
    await page.waitFor(`document.querySelector('#plan-view .c-next')`);
    const view = await page.evaluate(`(() => ({
      banner: getComputedStyle(document.getElementById('readonly-banner')).display,
      tabs: [...document.querySelectorAll('.c-tab')].filter(b => !b.hidden).map(b => b.dataset.tab),
      active: document.querySelector('.tab-pane.active')?.id,
      actions: [...document.querySelectorAll('#view-app [data-act]:not([data-act="filter"])')].filter(b => b.offsetParent).map(b => b.dataset.act),
      plus: getComputedStyle(document.getElementById('btn-add-expense')).display
    }))()`);
    assert.equal(view.banner, 'flex');
    assert.deepEqual(view.tabs, ['tab-planning']);
    assert.deepEqual([view.active, view.actions, view.plus], ['tab-planning', [], 'none']);
  });

  test('TC-UX-004 : 1280 px → barre latérale à gauche, « Noter une dépense » en toutes lettres', async () => {
    const page = await browser.newPage();
    await page.setViewport(1280, 800);
    await page.goto(server.base + '/');
    await page.waitFor(`document.getElementById('btn-demo')`);
    await page.evaluate(`document.getElementById('btn-demo').click(); true`);
    await page.waitFor(`document.querySelector('#plan-view .c-next')`);
    const m = await page.evaluate(`(() => { const nav = document.querySelector('.c-nav').getBoundingClientRect(); const main = document.querySelector('.app-content').getBoundingClientRect(); return { left: nav.left, width: nav.width, height: nav.height, main: main.left, label: document.querySelector('.c-plus-label').offsetWidth }; })()`);
    assert.deepEqual([m.left, m.width, m.height], [0, 264, 800]);
    assert.ok(m.main >= 264 && m.label > 0);
    // Un formulaire = un écran : au plus un bouton principal (TC-UX-007)
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('dialog, dialog form')].filter(el => [...el.querySelectorAll('.c-btn:not(.is-soft, .is-danger, .is-white, .is-clear)')].filter(b => (b.closest('form') || b.closest('dialog')) === el).length > 1).map(el => el.id)`), []);
  });

  test('TC-UI-009 : hors-ligne → « En attente de synchro » puis « Enregistré » au retour du réseau', async () => {
    const token = await server.login('nomade.ui@example.com');
    await server.createTrip(token);

    const page = await browser.newPage();
    await page.goto(server.base + '/');
    await page.evaluate(`localStorage.clear(); localStorage.setItem('capvoyage_session', JSON.stringify({ token: ${JSON.stringify(token)}, email: 'nomade.ui@example.com', isDemo: false })); true`);
    await page.goto(server.base + '/');
    await openFirstTrip(page);
    await page.waitFor(`!document.getElementById('sync-indicator').hidden`);

    await page.evaluate(`(() => {
      window.__realFetch = window.fetch;
      window.fetch = (url, opts = {}) => (String(url).startsWith('/api/trip') && opts.method === 'POST')
        ? Promise.reject(new TypeError('Failed to fetch'))
        : window.__realFetch(url, opts);
      return true;
    })()`);
    await addWish(page, 'Taxi-moto hors-ligne');
    await page.waitFor(`document.getElementById('sync-indicator').dataset.status === 'pending'`);

    await page.evaluate(`window.fetch = window.__realFetch; window.dispatchEvent(new Event('online')); true`);
    await page.waitFor(`document.getElementById('sync-indicator').dataset.status === 'saved'`);

    const serverTrip = (await server.api('GET', '/api/trip', { token })).data;
    assert.ok(JSON.stringify(serverTrip).includes('Taxi-moto hors-ligne'));
  });
});
