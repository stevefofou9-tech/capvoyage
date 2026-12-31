import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser, openFirstTrip } from './cdp.js';
import { startTestServer } from '../api/helpers.js';
import { TripDates } from '../../src/domain/TripDates.js';
import { getLocalDateTime } from '../../src/domain/NowService.js';

const chromePath = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const plain = s => s.replace(/[\u00a0\u202f]/g, ' ');
const iso = (n, zone = 'Africa/Douala') => TripDates.addDays(getLocalDateTime(new Date(), zone).date, n);

// Voyage tel que la v2.4 l'a laissé : contact archivé, activités dans tous les états, idées, notes, étapes
function filled(trip) {
  const person = (id, name, phone, extra = {}) => ({ id, name, relationship: 'Famille', city: 'Douala', phone, notes: '', archived: false, ...extra });
  const act = (id, title, time = '', extra = {}) => ({ id, dayId: 'day-1', title, category: 'Famille', status: 'Confirmé', time, location: '', contactIds: [], notes: '', createdAt: '2026-01-01T00:00:00Z', ...extra });
  trip.contacts = [person('c1', 'Oncle Paul', '+237 6 99 12 34 56', { notes: 'Joignable le soir' }), person('c2', 'Awa', '06 12 34 56 78'), person('c3', 'Koffi', ''), person('c4', 'Ancien guide', '+237 6 50 00 00 00', { archived: true })];
  trip.days.forEach((d, i) => { d.city = i < 3 ? 'Douala' : 'Kribi'; });
  const put = (i, ...list) => { trip.days[i].activities = list.map(a => ({ ...a, dayId: trip.days[i].id })); };
  put(0, act('a1', 'Atterrissage', '20h', { status: 'Effectué' }));
  put(2, act('a2', 'Déjeuner', '13:00', { contactIds: ['c1'], location: 'Bonapriso', notes: 'Apporter le gâteau' }), act('a3', 'Marché', 'Matin', { status: 'À planifier' }), act('a4', 'Concert annulé', '21:00', { status: 'Annulé' }));
  put(5, act('a5', 'Chutes de la Lobé', 'Après-midi'));
  trip.ideas = [act('i1', 'Plage de Limbé', '', { dayId: undefined })];
  trip.todos = [
    { id: 't1', title: 'Demande de Visa', category: 'Formalités', priority: 'Haute', status: 'Fait', notes: 'evisacam' },
    { id: 't2', title: 'Billets d’avion aller-retour', category: 'Autre', priority: 'Haute', status: 'En cours', notes: 'Garder le PDF' },
    { id: 't3', title: 'Ordonnance', category: 'Santé', priority: 'Basse', status: 'À faire', notes: '' }];
  return trip;
}

// Module 29 : le voyage en trois onglets, ses réglages, la suppression et le partage.
describe('Voyage dans le navigateur (TC-CAP, Chrome headless via CDP)', { skip: chromePath ? false : 'Chrome introuvable (définir CHROME_PATH)', concurrency: 3 }, () => {
  let browser;
  const servers = [];
  before(async () => { browser = await launchBrowser(chromePath); });
  after(async () => {
    await browser?.close();
    for (const s of servers) await s.stop();
  });

  // Compte connecté, voyage au Cameroun de 8 jours qui part dans `start` jours
  async function openTrip({ start = 20, fill = true, clock = null, country = 'Cameroun', mainCity = 'Douala' } = {}) {
    const server = await startTestServer();
    servers.push(server);
    const token = await server.login('voyage@example.com');
    let trip = await server.createTrip(token, { country, mainCity, startDate: iso(start), endDate: iso(start + 7), totalBudget: 900, baseCurrency: 'EUR' });
    if (fill) trip = (await server.api('POST', '/api/trip', { token, body: { trip: filled(trip), baseVersion: trip.version } })).data.trip;
    const page = await browser.newPage();
    await page.setViewport(390, 844, true);
    if (clock) await page.addInitScript(clock);
    await page.goto(server.base + '/');
    await page.evaluate(`localStorage.clear(); localStorage.setItem('capvoyage_session', JSON.stringify({ token: ${JSON.stringify(token)}, email: 'voyage@example.com' })); true`);
    await page.goto(server.base + '/');
    await openFirstTrip(page);
    await sleep(300);
    const stored = () => server.dbService.getTripById(trip.id);
    return { page, server, token, trip, stored };
  }

  const text = async (page, sel) => plain(await page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.innerText ?? ''`)).trim();
  const tap = async (page, sel) => { await page.tap(sel); await sleep(400); };
  const tapRow = (page, root, words) => page.evaluate(`(() => { const b = [...document.querySelectorAll('${root} button')].find(x => x.textContent.includes(${JSON.stringify(words)})); if (!b) throw new Error('ligne absente : ' + ${JSON.stringify(words)}); b.click(); return true; })()`).then(() => sleep(400));
  const tab = (page, name) => tap(page, `.c-tab[data-tab="tab-${name}"]`);
  const toast = (page, label) => tapRow(page, '#toast-container', label);
  const opened = page => page.evaluate(`[...document.querySelectorAll('dialog[open]')].map(d => d.id)`);
  const type = async (page, words) => { await page.evaluate(`document.getElementById('ask-input').focus(); document.getElementById('ask-input').select(); true`); await page.send('Input.insertText', { text: words }); await tap(page, '#ask-submit'); };
  const activity = (trip, id) => [...trip.days.flatMap(d => d.activities.map(a => ({ ...a, date: d.date }))), ...(trip.ideas || [])].find(a => a.id === id);

  test('TC-CAP-001 : le voyage au Cameroun s’affiche en entier, et l’ouvrir n’écrit rien', async () => {
    const { page, stored } = await openTrip();
    const before = JSON.stringify(stored());
    assert.equal(await page.evaluate(`document.querySelector('.tab-pane.active').id`), 'tab-todos', 'avant le départ : Préparer');
    assert.equal(await text(page, '#trip-name'), 'Cameroun');
    assert.equal(await text(page, '#trip-progress'), 'Dans 20 jours');
    const todos = await text(page, '#prepare-view');
    for (const word of ['Billets d’avion aller-retour', 'Garder le PDF', 'Ordonnance', 'Demande de Visa', 'evisacam', '1 sur 3 prêt']) assert.ok(todos.includes(word), word);
    assert.doesNotMatch(todos, /En retard|Dès que possible/);
    await tab(page, 'planning');
    await page.evaluate(`document.getElementById('plan-past').open = true; true`);
    const plan = await text(page, '#plan-view');
    for (const word of ['Marché', 'matin', 'Déjeuner', '13:00', 'Bonapriso, avec Oncle Paul', 'Apporter le gâteau', 'Chutes de la Lobé', 'Après-midi', 'Kribi', 'Plage de Limbé', 'Atterrissage', '20h']) assert.ok(plan.includes(word), word);
    assert.doesNotMatch(plan, /Concert annulé/);
    await tab(page, 'budget');
    await tap(page, '#btn-trip-settings');
    assert.match(await text(page, '#dialog-trip'), /Douala, Kribi[\s\S]*3 personnes[\s\S]*900 €/);
    await tap(page, '#dialog-trip [data-act="stages"]');
    assert.match(await text(page, '#dialog-stages'), /Douala[\s\S]*3 jours[\s\S]*Kribi[\s\S]*5 jours/);
    await tap(page, '#dialog-stages [data-act="close"]');
    await tap(page, '#dialog-trip [data-act="people"]');
    await page.evaluate(`document.querySelector('#dialog-people details').open = true; true`);
    const people = await text(page, '#dialog-people');
    for (const word of ['Oncle Paul', 'Joignable le soir', 'Awa', 'Koffi', 'Archivés', 'Ancien guide']) assert.ok(people.includes(word), word);
    assert.equal(JSON.stringify(stored()), before);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-013 : appeler ou WhatsApp selon le numéro, aucune action morte ; ajouter, archiver', async () => {
    const { page, stored } = await openTrip();
    await tap(page, '#btn-trip-settings');
    await tap(page, '#dialog-trip [data-act="people"]');
    const links = async name => {
      await tapRow(page, '#dialog-people', name);
      const found = await page.evaluate(`[...document.querySelectorAll('#dialog-contact a')].map(a => a.getAttribute('href'))`);
      await tap(page, '#dialog-contact [data-act="close"]');
      return found;
    };
    assert.deepEqual(await links('Oncle Paul'), ['tel:+237699123456', 'https://wa.me/237699123456']);
    assert.deepEqual(await links('Awa'), ['tel:0612345678'], 'numéro local : pas de lien WhatsApp cassé');
    assert.deepEqual(await links('Koffi'), []);

    await tap(page, '#dialog-people [data-act="add"]');
    await type(page, 'Tante Rose');
    await toast(page, 'Ajouter un numéro');
    await type(page, '+33 6 12 34 56 78');
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('#dialog-contact a')].map(a => a.textContent)`), ['Appeler', 'WhatsApp']);
    assert.equal(stored().contacts.at(-1).phone, '+33 6 12 34 56 78');
    await tap(page, '#dialog-contact [data-act="remove"]');
    assert.equal(stored().contacts.length, 4);
    await toast(page, 'Annuler');
    assert.equal(stored().contacts.at(-1).name, 'Tante Rose');
    // Cité dans le programme : archivé, pas effacé
    await tapRow(page, '#dialog-people', 'Oncle Paul');
    await tap(page, '#dialog-contact [data-act="remove"]');
    assert.equal(stored().contacts.find(c => c.id === 'c1').archived, true);
    await page.evaluate(`document.querySelector('#dialog-people [data-act="party"][data-v="famille"]').click(); true`);
    await sleep(300);
    assert.equal(stored().party, 'famille');
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-014 : « C’est fait » puis « Noter le prix » : dépense nommée, en Transport', async () => {
    const { page, stored } = await openTrip();
    assert.equal(await text(page, '#next-todo'), 'Billets d’avion aller-retour');
    await tap(page, '#btn-next-done');
    assert.equal(stored().todos[1].status, 'Fait');
    await toast(page, 'Noter le prix');
    assert.equal(await text(page, '#entry-hint'), 'Billets d’avion aller-retour');
    assert.equal(await page.evaluate(`document.querySelector('#dialog-entry [data-act="category"][aria-pressed="true"]').dataset.v`), 'train');
    for (const k of '148') await page.tap(`#dialog-entry [data-act="key"][data-v="${k}"]`);
    await tap(page, '#dialog-entry [data-act="category"][data-v="train"]');
    const [e] = stored().expenses;
    assert.deepEqual([e.label, e.amount, e.currency, e.category], ['Billets d’avion aller-retour', 148, 'EUR', 'Transport']);
    await sleep(200);
    await tab(page, 'todos');
    await tap(page, '#prepare-view [data-act="toggle"][data-v="t2"]');
    assert.equal(stored().todos[1].status, 'À faire');
    assert.equal(stored().expenses.length, 1, 'décocher ne supprime pas la dépense');
    // Annuler rend « En cours », pas « À faire »
    await tap(page, '#prepare-view [data-act="toggle"][data-v="t3"]');
    assert.equal(await page.evaluate(`document.querySelectorAll('#toast-container button').length`), 1, 'pas de prix à noter pour une ordonnance');
    await toast(page, 'Annuler');
    assert.equal(stored().todos[2].status, 'À faire');
    assert.deepEqual(page.errors, []);
  });

  test('TC-QS : ajouter une tâche d’une touche, retirer, annuler', async () => {
    const { page, stored } = await openTrip();
    await tap(page, '#prepare-view [data-act="open"][data-v="t3"]');
    await tap(page, '#dialog-todo [data-act="remove"]');
    assert.equal(stored().todos.some(t => t.id === 't3'), false);
    assert.deepEqual(await opened(page), []);
    await toast(page, 'Annuler');
    assert.deepEqual(stored().todos.map(t => t.id), ['t1', 't2', 't3']);
    await tap(page, '#prepare-view [data-act="add"]');
    await tapRow(page, '#dialog-ask', 'Adaptateur');
    assert.equal(stored().todos.at(-1).title, 'Adaptateur');
    assert.equal(stored().todos.at(-1).dueDate ?? null, null);
    assert.deepEqual(page.errors, []);
  });

  test('TC-RET-007, 008 : le rond coche, le texte ouvre ; échéance, note et nom s’annulent', async () => {
    const { page, stored, trip } = await openTrip();
    const task = () => stored().todos.find(t => t.id === 't3');
    const version = stored().version;
    await tap(page, '#prepare-view [data-act="open"][data-v="t3"]');
    assert.match(await text(page, '#dialog-todo'), /Ordonnance[\s\S]*Sans échéance[\s\S]*Facultative/);
    await tap(page, '#dialog-todo [data-act="close"]');
    assert.equal(stored().version, version, 'consulter n’écrit rien');

    await tap(page, '#prepare-view .c-next [data-act="open"]');
    assert.match(await text(page, '#dialog-todo'), /Billets d’avion aller-retour[\s\S]*Garder le PDF/, 'le titre en grand ouvre sa feuille');
    await tap(page, '#dialog-todo [data-act="close"]');

    await tap(page, '#prepare-view [data-act="open"][data-v="t3"]');
    await tap(page, '#dialog-todo [data-act="note"]');
    await type(page, 'Chez le médecin');
    assert.equal(task().notes, 'Chez le médecin');
    await toast(page, 'Annuler');
    assert.equal(task().notes, '');
    await tap(page, '#dialog-todo [data-act="rename"]');
    await type(page, 'Ordonnance Malarone');
    assert.equal(task().title, 'Ordonnance Malarone');
    assert.match(await text(page, '#dialog-todo'), /Ordonnance Malarone/);
    await toast(page, 'Annuler');
    assert.equal(task().title, 'Ordonnance');
    await tap(page, '#dialog-todo [data-act="due"]');
    const due = iso(3);
    if (!(await page.evaluate(`!!document.querySelector('#dialog-date [data-v="${due}"]')`))) await tap(page, '#dialog-date [data-act="month"][data-v="1"]');
    await tap(page, `#dialog-date [data-act="day"][data-v="${due}"]`);
    assert.equal(task().dueDate, due);
    assert.match(await text(page, '#dialog-todo'), /Avant le/);
    await toast(page, 'Annuler');
    assert.equal(task().dueDate, null);
    await tap(page, '#dialog-todo [data-act="close"]');

    // Une tâche faite s'ouvre aussi, sans « En retard »
    await tap(page, '#prepare-view [data-act="open"][data-v="t1"]');
    assert.match(await text(page, '#dialog-todo'), /Demande de Visa[\s\S]*evisacam/);
    assert.deepEqual(page.errors, []);
  });

  test('TC-RET-009 : « Ajouter ce jour-là » propose les envies ; en toucher une la place', async () => {
    const { page, stored, trip } = await openTrip();
    const date = trip.days[1].date;
    await tab(page, 'planning');
    await tap(page, `#plan-view [data-act="filter"][data-v="${date}"]`);
    await tap(page, '#plan-view [data-act="add"]');
    assert.match(await text(page, '#dialog-ask'), /Tes envies[\s\S]*Plage de Limbé/);
    assert.doesNotMatch(await text(page, '#dialog-ask'), /Restaurant/);
    assert.notEqual(await page.evaluate(`document.activeElement.id`), 'ask-input', 'pas de clavier par-dessus les envies');
    await tap(page, '#dialog-ask [data-act="pick"][data-v="i1"]');
    assert.equal(activity(stored(), 'i1').date, date);
    assert.equal(stored().ideas.length, 0);
    assert.match(await text(page, '#plan-view'), /Plage de Limbé/);
    await toast(page, 'Annuler');
    assert.deepEqual(stored().ideas.map(a => a.id), ['i1']);
    assert.equal(stored().days[1].activities.length, 0);

    await tap(page, '#plan-view [data-act="add"]');
    await type(page, 'Autre chose');
    assert.equal(stored().days[1].activities[0].title, 'Autre chose');
    assert.deepEqual(stored().ideas.map(a => a.id), ['i1'], 'la saisie libre ne touche pas aux envies');
    assert.deepEqual(page.errors, []);
  });

  test('TC-RET-006 : message blanc ; action principale à la couleur du voyage ; une erreur ne ressemble pas à une réussite', async () => {
    const { page } = await openTrip();
    await tap(page, '#btn-next-done');
    const look = await page.evaluate(`(() => { const t = document.querySelector('.toast-item'); const main = t.querySelector('.is-main'); const color = el => getComputedStyle(el).backgroundColor;
      return { card: color(t), main: color(main), trip: color(document.querySelector('#prepare-view .c-cover')), label: main.textContent, height: Math.round(main.getBoundingClientRect().height), mark: t.querySelector('.toast-mark').innerHTML.includes('m5 12.5') }; })()`);
    assert.deepEqual([look.card, look.label, look.mark], ['rgb(255, 255, 255)', 'Noter le prix', true]);
    assert.equal(look.main, look.trip);
    assert.ok(look.height >= 44, `${look.height} px`);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-005 : une envie, un jour, une heure ; lieu et note ; retirer et annuler', async () => {
    const { page, stored, trip } = await openTrip();
    await tab(page, 'planning');
    await tap(page, '#plan-view [data-act="add"]');
    await tap(page, '#ask-submit');
    assert.equal(await page.evaluate(`document.getElementById('ask-error').hidden`), false, 'vide : on le dit');
    await type(page, 'Voir <b>Limbé</b>');
    const id = stored().ideas.at(-1).id;
    await toast(page, 'Choisir un jour');
    assert.equal(await page.evaluate(`[...document.querySelectorAll('#dialog-date .c-cal button:not(:disabled)')].every(b => b.dataset.v >= '${trip.startDate}' && b.dataset.v <= '${trip.endDate}')`), true);
    await tap(page, `#dialog-date [data-act="day"][data-v="${trip.startDate}"]`);
    assert.equal(activity(stored(), id).date, trip.startDate);
    await toast(page, "Ajouter l'heure");
    for (const k of '930') await page.tap(`#dialog-hour [data-act="key"][data-v="${k}"]`);
    await tap(page, '#hour-submit');
    assert.equal(activity(stored(), id).time, '09:30');
    assert.equal(await text(page, '#next-plan'), 'Voir <b>Limbé</b>');

    await tap(page, '#plan-view .c-next [data-act="open"]');
    await tap(page, '#dialog-item [data-act="place"]');
    await type(page, 'Down Beach');
    await tap(page, '#dialog-item [data-act="note"]');
    await type(page, 'Marée basse');
    assert.match(await text(page, '#dialog-item'), /Down Beach[\s\S]*Marée basse/);
    assert.deepEqual([activity(stored(), id).location, activity(stored(), id).notes], ['Down Beach', 'Marée basse']);
    // Quand tu veux : redevient une envie, garde le reste ; annuler la remet à sa place
    await tap(page, '#dialog-item [data-act="day"]');
    await tap(page, '#dialog-date .c-chip');
    assert.ok(stored().ideas.some(a => a.id === id && a.location === 'Down Beach'));
    await toast(page, 'Annuler');
    assert.equal(activity(stored(), id).date, trip.startDate);
    const before = JSON.stringify(stored().days);
    await tap(page, '#dialog-item [data-act="remove"]');
    assert.equal(activity(stored(), id), undefined);
    assert.deepEqual(await opened(page), []);
    await toast(page, 'Annuler');
    assert.equal(JSON.stringify(stored().days), before);
    // Filtrer par jour
    await tap(page, `#plan-view [data-act="filter"][data-v="${trip.days[2].date}"]`);
    assert.match(await text(page, '#plan-view'), /Marché[\s\S]*Déjeuner/);
    assert.doesNotMatch(await text(page, '#plan-view'), /Lobé|Envies/);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-004 : déplacer le voyage depuis les réglages, puis annuler', async () => {
    const { page, stored, trip } = await openTrip();
    const before = JSON.stringify(stored().days);
    await tap(page, '#btn-trip-settings');
    await tap(page, '#dialog-trip [data-act="dates"]');
    const pick = async date => {
      for (let i = 0; i < 3 && !(await page.evaluate(`!!document.querySelector('#dialog-date [data-act="day"][data-v="${date}"]')`)); i++) await tap(page, '#dialog-date [data-act="month"][data-v="1"]');
      await tap(page, `#dialog-date [data-act="day"][data-v="${date}"]`);
    };
    await pick(TripDates.addDays(trip.startDate, 1));
    assert.equal(await page.evaluate(`document.getElementById('date-submit').disabled`), true);
    await pick(TripDates.addDays(trip.startDate, 4));
    assert.equal(await text(page, '#date-submit'), 'Enregistrer, 4 jours');
    await tap(page, '#date-submit');
    assert.match(await text(page, '#toast-container'), /Programme décalé de 1 jour, 1 activité en envie/);
    assert.equal(stored().days.length, 4);
    assert.ok(stored().ideas.some(a => a.id === 'a5'));
    assert.equal(activity(stored(), 'a2').date, TripDates.addDays(trip.startDate, 3));
    await toast(page, 'Annuler');
    assert.equal(JSON.stringify(stored().days), before);
    assert.deepEqual(stored().ideas.map(a => a.id), ['i1']);
    // Étapes
    await tap(page, '#dialog-trip [data-act="stages"]');
    await tap(page, '#dialog-stages [data-act="add"]');
    await tapRow(page, '#dialog-ask', 'Yaoundé');
    await pick(trip.days[6].date);
    await pick(trip.days[7].date);
    await tap(page, '#date-submit');
    assert.deepEqual(TripDates.stages(stored()).map(s => [s.city, s.days]), [['Douala', 3], ['Kribi', 3], ['Yaoundé', 2]]);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-008 : le geste retour remonte d’un écran à la fois', async () => {
    const { page, server } = await openTrip();
    const back = async () => { await page.evaluate(`history.back(); true`); await sleep(500); };
    await tap(page, '#btn-trip-settings');
    await tap(page, '#dialog-trip [data-act="stages"]');
    await tap(page, '#dialog-stages [data-act="add"]');
    assert.equal((await opened(page)).length, 3);
    await back();
    assert.deepEqual((await opened(page)).sort(), ['dialog-stages', 'dialog-trip']);
    // Une feuille en remplace une autre : toujours un seul retour par écran visible
    await tap(page, '#dialog-stages [data-act="add"]');
    await tapRow(page, '#dialog-ask', 'Yaoundé');
    assert.equal((await opened(page)).includes('dialog-date'), true);
    await back();
    assert.deepEqual((await opened(page)).sort(), ['dialog-stages', 'dialog-trip']);
    // Fermée au bouton : l'historique suit
    await tap(page, '#dialog-stages [data-act="close"]');
    await back();
    assert.deepEqual(await opened(page), []);
    assert.equal(await page.evaluate(`history.state?.depth`), 1, 'le voyage est à un pas de l’accueil');
    // La saisie du budget suit la même règle
    await tap(page, '#btn-add-expense');
    await tap(page, '#entry-day');
    await back();
    assert.deepEqual(await opened(page), ['dialog-entry']);
    await back();
    assert.deepEqual(await opened(page), []);
    assert.equal(await page.evaluate(`document.querySelector('.view-screen.active').id`), 'view-app');
    await back();
    assert.equal(await page.evaluate(`document.querySelector('.view-screen.active').id`), 'view-home');
    assert.ok((await page.evaluate(`location.href`)).startsWith(server.base), 'toujours dans l’application');
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-007 : supprimer, annuler ; supprimer le seul voyage puis le récupérer', async () => {
    const { page, stored, trip, token, server } = await openTrip();
    const content = t => { const { version, updatedAt, ...rest } = t; return JSON.stringify(rest); };
    const before = content(stored());
    const remove = async () => { await tap(page, '#btn-trip-settings'); await tap(page, '#btn-delete-trip'); await page.waitFor(`document.querySelector('#view-home.active')`); await sleep(300); };
    await remove();
    assert.ok(stored().deletedAt);
    await toast(page, 'Annuler');
    await page.waitFor(`document.getElementById('view-app').classList.contains('active')`);
    assert.equal(content(stored()), before);
    await sleep(400);

    // Message disparu, application relancée : « Voyages supprimés », en bas de l'accueil
    await remove();
    await page.goto(server.base + '/');
    await page.waitFor(`document.getElementById('home-deleted')`);
    await tap(page, '#home-deleted summary');
    assert.match(await text(page, '#home-deleted'), /Récupérer Cameroun[\s\S]*encore 30 jours/);
    await tap(page, '[data-act="undelete"]');
    await page.waitFor(`document.getElementById('view-app').classList.contains('active') && !document.querySelector('dialog[open]')`);
    assert.equal(content(stored()), before);

    // Supprimé depuis un autre appareil pendant une modification ici
    await server.api('DELETE', '/api/trip', { token, body: { tripId: trip.id } });
    await tab(page, 'todos');
    await tap(page, '#btn-next-done');
    await page.waitFor(`document.querySelector('#view-home.active')`);
    assert.match(await text(page, '#toast-container'), /supprimé sur un autre appareil/);
    assert.equal(await page.evaluate(`localStorage.getItem('capvoyage_trips_v1')`), '{}');
    assert.deepEqual(page.errors.filter(e => !/410/.test(e)), []);
  });

  test('TC-CAP-007 : sans réseau, la suppression est refusée et rien ne change', async () => {
    const { page, stored } = await openTrip();
    await page.evaluate(`window.fetch = () => Promise.reject(new TypeError('Failed to fetch')); true`);
    await tap(page, '#btn-trip-settings');
    await tap(page, '#btn-delete-trip');
    assert.match(await text(page, '#toast-container'), /Pas de réseau/);
    assert.equal(await text(page, '#trip-name'), 'Cameroun');
    assert.equal(stored().deletedAt, undefined);
  });

  test('TC-CAP-012 : lien de partage, chaque section seule puis ensemble, sans action ni numéro en trop', async () => {
    const { trip, token, server } = await openTrip();
    const open = async sections => {
      const all = { planning: false, todos: false, budget: false, contacts: false, ...sections };
      const { data } = await server.api('PUT', '/api/trip/sharing', { token, body: { tripId: trip.id, enabled: true, sections: all } });
      const page = await browser.newPage();
      await page.setViewport(390, 844, true);
      await page.goto(`${server.base}/?share=${data.sharing.token}`);
      await page.waitFor(`document.querySelector('#plan-view .c-next')`);
      await sleep(300);
      const view = await page.evaluate(`(() => ({
        tabs: [...document.querySelectorAll('.c-tab')].filter(b => !b.hidden).map(b => b.textContent.trim()),
        active: document.querySelector('.tab-pane.active')?.id ?? null,
        acts: [...new Set([...document.querySelectorAll('#view-app [data-act], dialog[open] [data-act]')].filter(b => b.offsetParent).map(b => b.dataset.act))],
        open: [...document.querySelectorAll('dialog[open]')].map(d => d.id),
        settings: document.getElementById('btn-trip-settings').disabled,
        raw: document.body.textContent }))()`);
      const sent = JSON.stringify((await server.api('GET', `/api/trip?share=${data.sharing.token}`)).data);
      view.raw += sent;
      return { page, view };
    };
    const only = async (section, expected) => { const { page, view } = await open({ [section]: true }); const { raw, ...rest } = view; assert.deepEqual(rest, { settings: true, ...expected }, section); assert.deepEqual(page.errors, []); return { page, raw }; };
    const plan = await only('planning', { tabs: ['Programme'], active: 'tab-planning', acts: [...(trip.days.length > 1 ? ['filter'] : [])], open: [] });
    assert.doesNotMatch(plan.raw, /699|Oncle Paul|Limbé|Billets d/, 'ni numéro, ni prénom, ni envie, ni tâche');
    await only('todos', { tabs: ['Préparer'], active: 'tab-todos', acts: [], open: [] });
    await only('budget', { tabs: ['Budget'], active: 'tab-budget', acts: [], open: [] });
    const people = await only('contacts', { tabs: ['Avec qui'], active: null, acts: ['close', 'open'], open: ['dialog-people'] });
    await tapRow(people.page, '#dialog-people', 'Oncle Paul');
    assert.deepEqual(await people.page.evaluate(`[...document.querySelectorAll('#dialog-contact .c-content button:not(.c-grab)')].length`), 0);
    const { view } = await open({ planning: true, todos: true, budget: true, contacts: true });
    assert.deepEqual([view.tabs, view.active, view.open], [['Préparer', 'Programme', 'Budget', 'Avec qui'], 'tab-todos', []]);
  });

  test('TC-NOW : le jour même, prochain rendez-vous dans 30 min, à l’heure du pays', async () => {
    const start = -2;
    const today = iso(0);
    // 11 h 30 UTC = 12 h 30 à Douala : le marché du matin est passé
    const clock = `(() => { const FIXED = Date.parse('${today}T11:30:00Z'); const Real = Date; window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(FIXED); } static now() { return FIXED; } }; })()`;
    const { page } = await openTrip({ start, clock });
    assert.equal(await page.evaluate(`document.querySelector('.tab-pane.active').id`), 'tab-budget', 'pendant le séjour : Budget');
    assert.equal(await text(page, '#trip-progress'), 'Jour 3 sur 8');
    await tab(page, 'planning');
    assert.match(await text(page, '#plan-view .c-next'), /Aujourd'hui à 13:00, dans 30 min\s*Déjeuner/);
    assert.equal(await page.evaluate(`document.getElementById('plan-past').open`), false);
    assert.match(await text(page, '#plan-view'), /Aujourd'hui[\s\S]*Marché/);
    assert.deepEqual(page.errors, []);
  });
});
