import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, appendFileSync } from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findChrome, launchBrowser, openFirstTrip } from './cdp.js';
import { startTestServer } from '../api/helpers.js';

const chromePath = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const plain = s => s.replace(/[\u00a0\u202f]/g, ' ');
const srcDir = fileURLToPath(new URL('../../src/', import.meta.url));
// Date à Barcelone, comme dans l'application : le test passe aussi vers minuit
const iso = n => { const d = new Date(`${new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(new Date())}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

// Module 28, parcours navigateur : appuis et touches réels.
describe('Budget dans le navigateur (TC-DEP, Chrome headless via CDP)', { skip: chromePath ? false : 'Chrome introuvable (définir CHROME_PATH)' }, () => {
  let browser;
  const servers = [];
  before(async () => { browser = await launchBrowser(chromePath); });
  after(async () => {
    await browser?.close();
    for (const s of servers) await s.stop();
  });

  // Un « réseau » que l'on peut couper devant le serveur, Service Worker compris
  async function network(target) {
    const sockets = new Set();
    const state = { down: false };
    const gate = net.createServer(client => {
      if (state.down) { client.destroy(); return; }
      const upstream = net.connect(Number(new URL(target).port), '127.0.0.1');
      for (const s of [client, upstream]) { sockets.add(s); s.on('error', () => {}); s.on('close', () => { sockets.delete(s); client.destroy(); upstream.destroy(); }); }
      client.pipe(upstream).pipe(client);
    });
    await new Promise(r => gate.listen(0, '127.0.0.1', r));
    const cut = down => { state.down = down; if (down) sockets.forEach(s => s.destroy()); };
    servers.push({ stop: () => new Promise(r => { cut(true); gate.close(r); }) });
    return { base: `http://127.0.0.1:${gate.address().port}`, cut };
  }

  // Compte connecté, voyage en cours commencé la veille. `expenses` et `patch` complètent le voyage.
  async function openTrip({ country = 'Espagne', mainCity = 'Barcelone', totalBudget = 900, expenses = [], start = -1, end = 2 } = {}) {
    // Un serveur par scénario : la limite de demandes de code n'est pas le sujet ici
    const server = await startTestServer();
    servers.push(server);
    const web = await network(server.base);
    const email = 'budget@example.com';
    const token = await server.login(email);
    const trip = await server.createTrip(token, { country, mainCity, startDate: iso(start), endDate: iso(end), totalBudget, baseCurrency: 'EUR' });
    if (expenses.length) {
      trip.expenses = expenses;
      const saved = await server.api('POST', '/api/trip', { token, body: { trip, baseVersion: trip.version } });
      assert.equal(saved.status, 200);
    }
    const page = await browser.newPage();
    await page.setViewport(390, 844, true);
    await page.goto(web.base + '/');
    await page.evaluate(`localStorage.clear(); localStorage.setItem('capvoyage_session', JSON.stringify({ token: ${JSON.stringify(token)}, email: '${email}', user: { email: '${email}' } })); true`);
    await page.goto(web.base + '/');
    await openFirstTrip(page);
    await sleep(300);
    return { page, trip, token, server, web };
  }

  const text = async (page, sel) => plain(await page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`)).trim();
  const isOpen = (page, id) => page.evaluate(`document.getElementById('${id}').open`);
  const localTrip = page => page.evaluate(`Object.values(JSON.parse(localStorage.getItem('capvoyage_trips_v1')))[0]`);
  const typeKeys = async (page, keys) => { for (const k of keys) await page.tap(`#dialog-entry [data-act="key"][data-v="${k}"]`); };
  const openEntry = async page => { await page.tap('#btn-add-expense'); await page.waitFor(`document.getElementById('dialog-entry').open`); await sleep(400); };
  const category = (page, key) => page.tap(`#dialog-entry [data-act="category"][data-v="${key}"]`);
  const goBudget = async page => { await page.tap('.c-tab[data-tab="tab-budget"]'); await sleep(100); };
  const settle = () => sleep(500); // fermeture animée, puis fin de la garde contre le double appui
  const toastButton = (page, label) => page.evaluate(`(() => { const b = [...document.querySelectorAll('.toast-undo-btn')].find(x => x.textContent === '${label}'); if (!b) return false; b.click(); return true; })()`);
  const expense = (id, amount, extra = {}) => ({ id, label: '', amount, currency: 'EUR', category: 'Autre', convertedBaseAmount: amount, date: iso(0), createdAt: new Date().toISOString(), ...extra });

  test('TC-DEP-011 : depuis Programme, deux touches et les chiffres ; « Modifier » puis « Annuler »', async () => {
    const { page } = await openTrip();
    await openEntry(page);
    assert.match(await text(page, '#entry-hint'), /Barcelone/);
    assert.equal(await text(page, '#entry-day'), "Aujourd'hui");
    await typeKeys(page, '18,50');
    assert.equal(await text(page, '#entry-amount'), '18,50 €');
    await category(page, 'food'); // « + » puis « Manger » : les deux seules touches hors chiffres
    await settle();
    assert.equal(await isOpen(page, 'dialog-entry'), false);
    assert.equal(await page.evaluate(`document.getElementById('tab-budget').classList.contains('active')`), true);
    assert.equal(await text(page, '#budget-figure'), '881,50 €');
    assert.equal(await text(page, '#budget-detail'), `${Math.floor(881.5 / 3)} € par jour ${(await text(page, '#budget-detail')).split('par jour ')[1]}`);
    let [e] = (await localTrip(page)).expenses;
    assert.deepEqual([e.amount, e.currency, e.category, e.label, e.date], [18.5, 'EUR', 'Nourriture/Resto', '', iso(0)]);
    assert.match(await text(page, '#toast-container'), /18,50 €, manger/);

    assert.equal(await toastButton(page, 'Modifier'), true);
    await sleep(400);
    await page.evaluate(`document.getElementById('entry-label').focus(); true`);
    for (const c of 'Tapas') await page.key(c);
    await page.tap('#entry-save');
    await settle();
    [e] = (await localTrip(page)).expenses;
    assert.equal(e.label, 'Tapas');
    assert.equal(e.amount, 18.5);

    await openEntry(page);
    await typeKeys(page, '7');
    await category(page, 'train');
    await settle();
    assert.equal((await localTrip(page)).expenses.length, 2);
    assert.equal(await toastButton(page, 'Annuler'), true);
    await sleep(100);
    assert.deepEqual((await localTrip(page)).expenses.map(x => x.label), ['Tapas']);
    assert.equal(await text(page, '#budget-figure'), '881,50 €');
    assert.deepEqual(page.errors, []);
  });

  test('TC-DEP-012 : double appui, une seule dépense ; sans montant, rien', async () => {
    const { page } = await openTrip();
    await openEntry(page);
    await category(page, 'food');
    assert.equal(await text(page, '#entry-hint'), "Tape d'abord le montant");
    assert.equal((await localTrip(page))?.expenses?.length || 0, 0);
    await typeKeys(page, '12');
    // Deux vrais appuis au même endroit, sans attendre : le second tombe sur ce qui se trouve dessous
    const at = await page.evaluate(`(() => { const r = document.querySelector('#dialog-entry [data-act="category"][data-v="food"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    for (let i = 0; i < 2; i++) for (const type of ['mousePressed', 'mouseReleased']) await page.send('Input.dispatchMouseEvent', { type, ...at, button: 'left', clickCount: 1 });
    await settle();
    assert.equal((await localTrip(page)).expenses.length, 1);
    assert.equal(await page.evaluate(`document.querySelectorAll('dialog[open]').length`), 0);
    assert.deepEqual(page.errors, []);
  });

  test('TC-DEP-013 : réseau coupé, la dépense survit au rechargement puis part une seule fois', async () => {
    const { page, trip, server, web } = await openTrip();
    await page.evaluate(`navigator.serviceWorker.ready.then(() => true)`);
    await page.waitFor(`caches.match('/domain/BudgetView.js').then(r => !!r)`);
    web.cut(true);
    await openEntry(page);
    await typeKeys(page, '23');
    await category(page, 'bag');
    await settle();
    await page.goto(web.base + '/');
    await openFirstTrip(page);
    assert.equal((await localTrip(page)).expenses.length, 1);
    await goBudget(page);
    assert.equal(await text(page, '#budget-figure'), '877 €');
    assert.equal((server.dbService.getTripById(trip.id).expenses || []).length, 0);
    web.cut(false);
    await page.evaluate(`window.dispatchEvent(new Event('online')); true`);
    for (let i = 0; i < 50 && !(server.dbService.getTripById(trip.id).expenses || []).length; i++) await sleep(100);
    await sleep(300);
    assert.deepEqual(server.dbService.getTripById(trip.id).expenses.map(e => e.amount), [23]);
  });

  test('TC-DEP-014 : au Cameroun, équivalent pendant la saisie, changement de devise, taux modifiable', async () => {
    const { page } = await openTrip({ country: 'Cameroun', mainCity: 'Douala', totalBudget: 1000 });
    await openEntry(page);
    await typeKeys(page, '5000');
    assert.equal(await text(page, '#entry-amount'), '5 000 FCFA');
    assert.match(await text(page, '#entry-hint'), /^soit 7,62 €/);
    await page.tap('#entry-currency');
    assert.equal(await text(page, '#entry-amount'), '5 000 €');
    await page.tap('#entry-currency');
    assert.equal(await text(page, '#entry-amount'), '5 000 FCFA');
    await category(page, 'food');
    await settle();
    assert.equal((await localTrip(page)).expenses[0].currency, 'XAF');
    assert.equal(await page.evaluate(`document.querySelectorAll('#budget-view input').length`), 0);
    assert.equal(await text(page, '.c-rate'), '1 € = 655,957 FCFA');
    await page.tap('.c-rate');
    await sleep(400);
    await typeKeys(page, '650');
    await page.tap('#entry-save');
    await settle();
    assert.equal(await text(page, '.c-rate'), '1 € = 650 FCFA');
    assert.equal(await toastButton(page, 'Annuler'), true);
    assert.equal(await text(page, '.c-rate'), '1 € = 655,957 FCFA');
    assert.deepEqual(page.errors, []);
  });

  test('TC-RET-003, 005 : note et devise ensemble ; « OK » rend le pavé ; montant et note retrouvés', async () => {
    const { page } = await openTrip({ country: 'Cameroun', mainCity: 'Douala', totalBudget: 1000 });
    const pad = () => page.evaluate(`!!document.querySelector('#dialog-entry .c-pad')`);
    await openEntry(page);
    await typeKeys(page, '5000');
    await page.tap('#entry-note');
    assert.equal(await page.evaluate(`document.activeElement.id`), 'entry-label');
    assert.equal(await pad(), false, 'la note prend la place du pavé');
    await page.send('Input.insertText', { text: 'Taxi aéroport' });
    // Changer de devise pendant la note : la note reste, le pavé revient
    await page.tap('#entry-currency');
    assert.equal(await text(page, '#entry-amount'), '5 000 €');
    assert.equal(await pad(), true);
    assert.equal(await text(page, '#entry-note'), 'Taxi aéroport');
    await page.tap('#entry-currency');
    assert.equal(await text(page, '#entry-amount'), '5 000 FCFA');
    assert.match(await text(page, '#entry-hint'), /^soit 7,62 €/);
    // « OK » du clavier rend le pavé, sans enregistrer
    await page.tap('#entry-note');
    await page.key('Enter', 13);
    assert.equal(await pad(), true);
    assert.equal(await isOpen(page, 'dialog-entry'), true);
    // Fermer puis rouvrir : montant, devise et note sont là
    await page.evaluate(`document.getElementById('dialog-entry').close(); true`);
    await settle();
    await openEntry(page);
    assert.equal(await text(page, '#entry-amount'), '5 000 FCFA');
    assert.equal(await text(page, '#entry-note'), 'Taxi aéroport');
    // Date, devise et note sur une seule rangée, même avec une note remplie
    for (const width of [390, 360]) {
      await page.setViewport(width, 800, true);
      await sleep(200);
      assert.equal(await page.evaluate(`new Set([...document.querySelectorAll('#dialog-entry .c-bar .c-chip')].map(c => Math.round(c.getBoundingClientRect().top))).size`), 1, `${width} px`);
    }
    // La catégorie enregistre, clavier encore ouvert
    await page.tap('#entry-note');
    await category(page, 'train');
    await settle();
    const [e] = (await localTrip(page)).expenses;
    assert.deepEqual([e.label, e.amount, e.currency], ['Taxi aéroport', 5000, 'XAF']);
    await goBudget(page);
    await openEntry(page);
    assert.equal(await text(page, '#entry-note'), 'Note', 'la saisie suivante repart vide');
    assert.deepEqual(page.errors, []);
  });

  test('TC-RET-004 : note ouverte à 320 et 360 px, clavier ouvert : champ et catégories visibles', async () => {
    const { page } = await openTrip({ country: 'Cameroun', mainCity: 'Douala', totalBudget: 1000 });
    for (const [width, height] of [[360, 340], [320, 340]]) { // 340 : ce qui reste au-dessus d'un clavier
      await page.setViewport(width, 640, true);
      await openEntry(page);
      if (width === 360) await typeKeys(page, '5000');
      await page.tap('#entry-note');
      if (width === 360) await page.send('Input.insertText', { text: 'Une note vraiment très longue pour voir' });
      await page.setViewport(width, height, true);
      await sleep(300);
      const m = await page.evaluate(`(() => { const d = document.getElementById('dialog-entry'); const box = s => d.querySelector(s).getBoundingClientRect();
        d.querySelector('#entry-label').scrollIntoView({ block: 'nearest' });
        const content = d.querySelector('.c-content');
        return { field: box('#entry-label').bottom <= innerHeight && box('#entry-label').top >= 0, first: box('.c-cats button').top < innerHeight,
          wide: content.scrollWidth - content.clientWidth, chips: [...d.querySelectorAll('.c-bar .c-chip')].every(c => { const r = c.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }) }; })()`);
      assert.deepEqual(m, { field: true, first: true, wide: 0, chips: true }, `${width} px`);
      await page.evaluate(`document.getElementById('dialog-entry').close(); true`);
      await settle();
    }
    assert.deepEqual(page.errors, []);
  });

  test('TC-DEP-015 : liste par catégorie, modification sans toucher au reste, suppression annulée', async () => {
    const old = expense('old', 17.35, { label: 'Commission', category: 'Frais bancaires & Change', currency: 'USD', convertedBaseAmount: 16.06 });
    const { page } = await openTrip({ expenses: [old, expense('t1', 30, { category: 'Transport' }), expense('t2', 10, { category: 'Transport', date: iso(-1) }), expense('f1', 20, { category: 'Nourriture/Resto' })] });
    await goBudget(page);
    await page.tap('[data-act="open-list"][data-v="train"]');
    await sleep(300);
    assert.equal(await text(page, '#list-figure'), '40 €');
    assert.match(await text(page, '#expenses-body'), /2 dépenses, 53 % du voyage/);
    assert.equal(await page.evaluate(`document.querySelectorAll('#expenses-body [data-act="edit"]').length`), 2);
    await page.tap('#expenses-body [data-act="filter"][data-v="more"]');
    assert.equal(await page.evaluate(`document.querySelectorAll('#expenses-body [data-act="edit"]').length`), 1);

    // Seul le libellé change : la catégorie et la devise d'origine restent
    await page.tap('#expenses-body [data-act="edit"][data-v="old"]');
    await sleep(400);
    await page.evaluate(`document.getElementById('entry-label').value = 'Commission de change'; true`);
    await page.tap('#entry-save');
    await settle();
    let e = (await localTrip(page)).expenses.find(x => x.id === 'old');
    assert.deepEqual([e.label, e.category, e.currency, e.amount], ['Commission de change', old.category, 'USD', 17.35]);
    assert.equal(await isOpen(page, 'dialog-expenses'), true);

    await page.tap('#expenses-body [data-act="edit"][data-v="old"]');
    await sleep(400);
    const before = (await localTrip(page)).expenses;
    await page.tap('#entry-delete');
    await settle();
    assert.equal((await localTrip(page)).expenses.length, 3);
    // Le message vit dans la liste ouverte : un vrai appui doit l'atteindre
    await page.tap('.toast-undo-btn');
    await sleep(100);
    assert.deepEqual((await localTrip(page)).expenses, before);
    assert.deepEqual(page.errors, []);
  });

  test('TC-DEP-016 : la demande de fermeture ferme une fenêtre à la fois ; montant et focus retrouvés', async () => {
    const { page } = await openTrip({ expenses: [expense('a', 10)] });
    const escape = async () => { await page.key('Escape', 27); await settle(); };
    await openEntry(page);
    for (const k of ['4', '2', '.', '5']) await page.key(k); // clavier physique
    assert.equal(await text(page, '#entry-amount'), '42,5 €');
    await page.tap('#entry-day');
    await sleep(400);
    await escape();
    assert.deepEqual([await isOpen(page, 'dialog-day'), await isOpen(page, 'dialog-entry')], [false, true]);
    await escape();
    assert.equal(await isOpen(page, 'dialog-entry'), false);
    assert.equal(await page.evaluate(`document.activeElement.id`), 'btn-add-expense');
    await openEntry(page);
    assert.equal(await text(page, '#entry-amount'), '42,5 €');
    await page.tap('#entry-day');
    await sleep(400);
    assert.equal(await page.evaluate(`[...document.querySelectorAll('.c-cal button')].filter(b => b.dataset.v > '${iso(0)}').every(b => b.disabled)`), true);
    await page.tap(`#day-body .c-chip[data-v="${iso(-1)}"]`);
    await settle();
    assert.equal(await text(page, '#entry-day'), 'Hier');
    await category(page, 'home');
    await settle();
    assert.match(await text(page, '#toast-container'), /42,50 €, logement, hier/);
    assert.equal((await localTrip(page)).expenses[1].date, iso(-1));
    // La liste, puis la dépense par-dessus : deux fermetures, dans l'ordre
    await page.tap('[data-act="open-list"][data-v="home"]');
    await sleep(300);
    await page.tap('#expenses-body [data-act="edit"]');
    await sleep(400);
    await escape();
    assert.deepEqual([await isOpen(page, 'dialog-entry'), await isOpen(page, 'dialog-expenses')], [false, true]);
    await escape();
    assert.equal(await isOpen(page, 'dialog-expenses'), false);
    assert.deepEqual(page.errors, []);
  });

  test('TC-DEP-017 : noter une dépense ne reconstruit ni Programme ni À faire', async () => {
    const { page } = await openTrip();
    await page.evaluate(`window.rebuilt = 0; for (const id of ['tab-planning', 'tab-todos']) new MutationObserver(l => { window.rebuilt += l.filter(m => m.type === 'childList').length; }).observe(document.getElementById(id), { childList: true, subtree: true }); true`);
    await openEntry(page);
    await typeKeys(page, '9');
    await category(page, 'wifi');
    await settle();
    assert.equal(await text(page, '#budget-figure'), '891 €');
    assert.equal(await page.evaluate(`window.rebuilt`), 0);
  });

  test('TC-DEP-018 : corriger budget.js change le numéro de version', async () => {
    const copy = mkdtempSync(path.join(os.tmpdir(), 'capvoyage-build-'));
    cpSync(path.join(srcDir, 'ui'), path.join(copy, 'ui'), { recursive: true });
    const own = await startTestServer({ uiDir: path.join(copy, 'ui') });
    try {
      const { build } = (await own.api('GET', '/api/version')).data;
      appendFileSync(path.join(copy, 'ui', 'budget.js'), '\n// correction\n');
      assert.notEqual((await own.api('GET', '/api/version')).data.build, build);
    } finally {
      await own.stop();
      rmSync(copy, { recursive: true, force: true });
    }
  });

  test('TC-DEP-020 : lien de partage, même lecture, aucune action', async () => {
    const { trip, token, server } = await openTrip({ country: 'Cameroun', mainCity: 'Douala', totalBudget: 1000, expenses: [expense('a', 40, { category: 'Transport' }), expense('b', 60, { label: 'Hôtel', category: 'Hébergement' })] });
    const { data } = await server.api('PUT', '/api/trip/sharing', { token, body: { tripId: trip.id, enabled: true, sections: { planning: true, todos: false, budget: true, contacts: false } } });
    const page = await browser.newPage();
    await page.setViewport(390, 844, true);
    await page.goto(`${server.base}/?share=${data.sharing.token}`);
    await openFirstTrip(page);
    await goBudget(page);
    assert.equal(await text(page, '#budget-title'), 'Il reste');
    assert.equal(await text(page, '#budget-figure'), '900 €');
    assert.equal(await page.evaluate(`getComputedStyle(document.getElementById('btn-add-expense')).display`), 'none');
    assert.deepEqual(await page.evaluate(`[...new Set([...document.querySelectorAll('#budget-view [data-act]')].map(b => b.dataset.act))]`), ['open-list']);
    await page.tap('[data-act="open-list"][data-v="home"]');
    await sleep(300);
    assert.match(await text(page, '#expenses-body'), /Hôtel/);
    assert.equal(await page.evaluate(`document.querySelectorAll('#expenses-body [data-act="edit"]').length`), 0);
    await page.evaluate(`document.getElementById('btn-add-expense').click(); true`);
    assert.equal(await isOpen(page, 'dialog-entry'), false);
    assert.deepEqual(page.errors, []);
  });

  test('TC-DEP-022 : fixer un budget proposé, le changer, le retirer, revenir en arrière', async () => {
    const { page, trip, server } = await openTrip({ expenses: [expense('a', 40)] });
    await goBudget(page);
    await page.tap('[data-act="budget"]');
    await sleep(400);
    await typeKeys(page, '0');
    assert.equal(await text(page, '#entry-save'), 'Retirer le budget');
    await page.tap('#entry-save');
    await settle();
    assert.equal(await text(page, '#budget-title'), 'Tu as dépensé');
    assert.equal(await text(page, '#budget-figure'), '40 €');
    await page.tap('[data-act="set-budget"][data-v="600"]');
    await sleep(400);
    assert.equal(await text(page, '#budget-figure'), '560 €');
    assert.equal(await toastButton(page, 'Annuler'), true);
    assert.equal(await text(page, '#budget-title'), 'Tu as dépensé');
    await sleep(500);
    assert.equal(server.dbService.getTripById(trip.id).totalBudget, 0);
    assert.deepEqual(page.errors, []);
  });
});
