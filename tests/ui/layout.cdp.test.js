import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser, openFirstTrip } from './cdp.js';
import { startTestServer } from '../api/helpers.js';

const chromePath = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const WIDTHS = [320, 360, 390, 430, 1280];

// Mise en page (ADR-011) : voyage de démo enrichi de textes et de montants
// extrêmes, chaque écran et chaque fenêtre à cinq largeurs. Ce test aurait attrapé les débordements de l'ancienne interface.
const STRESS = `(() => {
  const key = 'capvoyage_demo_trips_v1';
  const trips = JSON.parse(localStorage.getItem(key));
  const trip = trips['trip-cameroun-seed'];
  const long = 'Déjeuner de retrouvailles avec toute la famille élargie chez Tante Rose à New Bell';
  trip.contacts.push({ id: 'ct-stress', name: 'Jean-Baptiste Nkoulou-Mbarga', relationship: 'Famille', city: 'Douala', phone: '+237 6 50 00 00 09', notes: 'Une note de contact assez longue pour vérifier la coupe du texte dans la liste.', archived: false });
  const day = trip.days[0];
  day.activities.push({ id: 'act-stress', title: long, time: '15:00', location: 'Quartier New Bell, derrière le grand marché central de Douala', category: 'Famille', status: 'Confirmé', contactIds: ['ct-stress'], notes: 'Une note très longue.', createdAt: new Date().toISOString() });
  trip.expenses.push({ id: 'exp-stress', label: 'Acompte de réservation de la maison de Kribi pour trois semaines', amount: 1250000, currency: 'XAF', category: 'Hébergement', date: '2026-11-03', convertedBaseAmount: 1905.6 });
  trip.todos.push({ id: 'todo-stress', title: 'Faire traduire et légaliser tous les documents administratifs nécessaires au visa', category: 'Formalités', priority: 'Haute', status: 'À faire', notes: 'Prévoir plusieurs semaines de délai auprès de la préfecture.' });
  trip.title = 'Grand voyage en famille au Cameroun : Douala, Yaoundé et Kribi';
  // Une année bien remplie : voyages à venir et passés, noms longs, ville inconnue
  const day2 = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.toLocaleDateString('en-CA'); };
  [['Saint-Jean-Cap-Ferrat', 40], ['Llanfairpwllgwyngyll', 90], ['Rome', -60], ['Séville', -400], ['Villefranche-de-Rouergue', -90]].forEach(([city, start], i) => {
    const id = 'trip-' + i;
    trips[id] = { ...trip, id, title: '', country: 'France', party: 'famille', startDate: day2(start), endDate: day2(start + 3), contacts: [], todos: [], ideas: [], createdAt: String(i),
      days: [0, 1, 2, 3].map(n => ({ id: id + n, date: day2(start + n), city, activities: [] })),
      expenses: start < 0 ? [{ id: id + 'e', label: 'Hôtel', amount: 12345.67, currency: 'EUR', category: 'Hébergement', date: day2(start), convertedBaseAmount: 12345.67 }] : [] };
  });
  localStorage.setItem(key, JSON.stringify(trips));
  return true;
})()`;

// Mesure : page plus large que l'écran, éléments hors cadre, cibles tactiles sous 44 px (hors défilements horizontaux voulus)
const MEASURE = `(() => {
  const scrollers = '.c-chips:not(.is-wrap), .c-days';
  const openDialog = [...document.querySelectorAll('dialog[open]')].pop();
  const root = openDialog ? openDialog.querySelector('.c-content') : document.querySelector('.view-screen.active');
  const out = { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, out: [], tap: [] };
  const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  root.querySelectorAll('*').forEach(el => {
    if (el.closest('svg') || el.closest(scrollers) || el.classList.contains('sr-only') || !vis(el)) return;
    const r = el.getBoundingClientRect();
    // clientWidth et non innerWidth : sur mobile, innerWidth s'élargit avec la page qui déborde
    if (r.right > document.documentElement.clientWidth + 1 || r.left < -1) out.out.push((el.id || el.className || el.tagName).toString().slice(0, 40) + ' ' + Math.round(r.left) + '→' + Math.round(r.right));
    if ((el.tagName === 'BUTTON' || el.tagName === 'A') && r.height < (el.closest('.view-screen, .c-dialog') ? 47.5 : 43.5)) out.tap.push((el.id || el.className || el.tagName).toString().slice(0, 40) + ' ' + Math.round(r.height));
  });
  // Un champ ne dépasse pas de son cadre, même s'il reste dans l'écran
  root.querySelectorAll('.c-field > *').forEach(el => {
    if (vis(el) && el.getBoundingClientRect().right > el.parentElement.getBoundingClientRect().right + 1) out.out.push('hors de son cadre : ' + (el.id || el.className || el.tagName));
  });
  // Texte coupé : montants, puces et libellés des écrans du budget
  (openDialog || document).querySelectorAll('.c-amount, .c-chip, .c-cats button, .c-main b, .c-val, .c-btn, .c-tab, .c-big, .c-where, .c-facts b, .c-tile b').forEach(el => {
    if (vis(el) && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline') out.out.push('coupé : ' + el.textContent.trim().slice(0, 30));
  });
  // Un titre ne se coupe jamais au milieu d'un mot
  root.querySelectorAll('h1, h2').forEach(el => {
    const node = el.firstChild;
    if (!vis(el) || node?.nodeType !== 3) return;
    for (const m of node.data.matchAll(/\\S+/g)) {
      const range = document.createRange(); range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
      if (new Set([...range.getClientRects()].filter(r => r.width > 0).map(r => Math.round(r.top))).size > 1 && !m[0].includes('-')) out.out.push('mot coupé : ' + m[0]);
    }
  });
  out.out = [...new Set(out.out)].slice(0, 6);
  out.tap = [...new Set(out.tap)].slice(0, 6);
  return out;
})()`;

describe('Suite Mise en page (TC-LAY, Chrome headless via CDP)', { skip: chromePath ? false : 'Chrome introuvable (définir CHROME_PATH)', concurrency: 3 }, () => {
  const servers = []; // un serveur par largeur : les pages tournent ensemble sans partager leur stockage
  let browser;

  before(async () => {
    browser = await launchBrowser(chromePath);
  });

  after(async () => {
    await browser?.close();
    for (const s of servers) await s.stop();
  });

  async function openStressedDemo(width) {
    const server = await startTestServer();
    servers.push(server);
    const page = await browser.newPage();
    page.home = server.base + '/';
    await page.setViewport(width, 800, width < 768);
    await page.goto(server.base + '/');
    await page.evaluate(`localStorage.clear(); true`);
    await page.goto(server.base + '/');
    await page.evaluate(`document.getElementById('btn-demo').click(); true`);
    await openFirstTrip(page);
    await page.evaluate(STRESS);
    await page.goto(server.base + '/');
    await openFirstTrip(page);
    await sleep(300);
    return page;
  }

  async function goTab(page, tab) {
    await click(page, `.c-tab[data-tab="${tab}"]`);
    await sleep(200);
  }

  const click = (page, selector) => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
  const closeSheets = async page => { await page.evaluate(`[...document.querySelectorAll('dialog[open]')].reverse().forEach(d => d.close()); true`); await sleep(400); };

  // Une fois en bas de page, le « + » ne recouvre plus rien
  async function assertPlusClear(page, name) {
    await page.evaluate(`scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); true`);
    await sleep(150);
    const covered = await page.evaluate(`(() => { const p = document.getElementById('btn-add-expense').getBoundingClientRect(); const pane = document.querySelector('.tab-pane.active'); return [...pane.querySelectorAll('button, a, input, .c-row')].filter(b => b.id !== 'btn-add-expense' && b.checkVisibility()).filter(b => { const r = b.getBoundingClientRect(); return r.width && r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom; }).map(b => (b.id || b.className || b.tagName) + ' ' + b.textContent.trim().slice(0, 20)); })()`);
    assert.deepEqual(covered, [], `${name} : le « + » recouvre une action en bas de page`);
    await page.evaluate(`scrollTo(0, 0); true`);
  }

  // Chaque feuille du budget, avec les montants les plus longs
  async function checkBudget(page, check) {
    await click(page, '#btn-add-expense');
    for (let i = 0; i < 9; i++) await click(page, '#dialog-entry [data-act="key"][data-v="9"]');
    await sleep(400); await check('Nouvelle dépense');
    await click(page, '#entry-day'); await sleep(400); await check('Calendrier');
    await closeSheets(page);
    await click(page, '#budget-view [data-act="budget"]'); await sleep(400); await check('Changer le budget');
    await closeSheets(page);
    await click(page, '#budget-view [data-act="rate"]'); await sleep(400); await check('Taux');
    await closeSheets(page);
    await click(page, '#budget-view [data-act="open-list"]'); await sleep(300); await check('Liste des dépenses');
    await click(page, '#dialog-expenses [data-act="edit"]'); await sleep(400); await check('Modifier une dépense');
    await closeSheets(page);
    await assertPlusClear(page, 'Budget');
  }

  // Le même voyage dans tous ses états : dépassé, sans budget, 80 dépenses dans les huit catégories
  const STATES = {
    'Budget dépassé': 'trip.totalBudget = 10;',
    'Sans budget': 'trip.totalBudget = 0;',
    '80 dépenses, huit catégories': `trip.totalBudget = 2500;
      const cats = ['Nourriture/Resto', 'Transport', 'Hébergement', 'Activités/Sorties', 'Achats/Cadeaux', 'Santé/Formalités', 'Connexion internet', 'Autre'];
      for (let i = 0; i < 80; i++) trip.expenses.push({ id: 'many-' + i, label: i % 3 ? '' : 'Dépense numéro ' + i, amount: 1000 + i * 250, currency: 'XAF', category: cats[i % 8], date: '2026-11-' + String(1 + i % 20).padStart(2, '0') });`
  };
  async function checkStates(page, check) {
    for (const [name, patch] of Object.entries(STATES)) {
      await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('capvoyage_demo_trips_v1')); const trip = all['trip-cameroun-seed']; ${patch} localStorage.setItem('capvoyage_demo_trips_v1', JSON.stringify(all)); return true; })()`);
      await page.goto(page.home);
      await openFirstTrip(page);
      await goTab(page, 'tab-budget');
      await check(name);
    }
    await click(page, '#budget-view [data-act="open-list"]'); await sleep(300); await check('Liste de 80 dépenses');
  }

  // Préparer, Programme, puis chaque feuille du voyage
  async function checkTrip(page, check) {
    const open = async (selector, label) => { await click(page, selector); await sleep(400); await check(label); };
    await goTab(page, 'tab-todos'); await check('Préparer'); await assertPlusClear(page, 'Préparer');
    await open('#prepare-view [data-act="add"]', 'Ajouter une tâche'); await closeSheets(page);
    await open('#prepare-view .c-task [data-act="open"]', 'Feuille d’une tâche'); await closeSheets(page);
    await goTab(page, 'tab-planning'); await check('Programme'); await assertPlusClear(page, 'Programme');
    await click(page, '#plan-past summary').catch(() => {}); await check('Déjà fait');
    await page.evaluate(`[...document.querySelectorAll('#plan-view [data-act="open"]')].find(b => b.textContent.includes('retrouvailles')).click(); true`);
    await sleep(400); await check('Activité');
    await open('#dialog-item [data-act="day"]', 'Jour'); await click(page, '#dialog-date [data-act="close"]'); await sleep(400);
    await open('#dialog-item [data-act="hour"]', 'Heure'); await click(page, '#dialog-hour [data-act="close"]'); await sleep(400);
    await open('#dialog-item [data-act="note"]', 'Note'); await closeSheets(page);
    await open('#btn-trip-settings', 'Réglages');
    await open('#dialog-trip [data-act="dates"]', 'Dates'); await click(page, '#dialog-date [data-act="close"]'); await sleep(400);
    await open('#dialog-trip [data-act="stages"]', 'Étapes');
    await open('#dialog-stages [data-act="edit"]', 'Ville'); await click(page, '#dialog-ask [data-act="close"]'); await sleep(400);
    await click(page, '#dialog-stages [data-act="close"]'); await sleep(400);
    await open('#dialog-trip [data-act="people"]', 'Avec qui');
    await page.evaluate(`[...document.querySelectorAll('#dialog-people [data-act="open"]')].find(b => b.textContent.includes('Nkoulou')).click(); true`);
    await sleep(400); await check('Contact');
    await closeSheets(page);
  }

  // « Qui a payé » (REQ-9.1 à 9.3) : prénoms et montants longs, cinq personnes, un remboursement
  async function checkSplit(page, check) {
    await page.evaluate(`(() => { const all = JSON.parse(localStorage.getItem('capvoyage_demo_trips_v1')); const trip = all['trip-cameroun-seed'];
      trip.split = true; trip.party = 'famille';
      trip.travelers = [{ id: 'owner', name: 'Steve' }, ...['Marie-Bernadette Nkoulou-Mbarga', 'Léa', 'Tom', 'Jean-Baptiste'].map((name, i) => ({ id: 't' + i, name }))];
      trip.expenses.forEach((e, i) => { e.paidBy = i % 2 ? 't0' : 'owner'; e.for = i % 3 ? ['owner', 't0', 't1'] : trip.travelers.map(t => t.id); });
      trip.settlements = [{ id: 's1', from: 't0', to: 't3', amount: 12345.67, currency: 'EUR', date: '2026-11-03' }];
      localStorage.setItem('capvoyage_demo_trips_v1', JSON.stringify(all)); return true; })()`);
    await page.goto(page.home);
    await openFirstTrip(page);
    await goTab(page, 'tab-budget'); await check('Budget partagé');
    const open = async (selector, label) => { await click(page, selector); await sleep(400); await check(label); };
    await open('#budget-split [data-act="split"]', 'Qui a payé');
    await open('#dialog-split [data-act="traveler"][data-v="t0"]', 'Voyageur'); await click(page, '#dialog-traveler [data-act="close"]'); await sleep(400);
    await open('#dialog-split [data-act="unsettle"]', 'Choix'); await closeSheets(page);
    await click(page, '#btn-add-expense'); await sleep(400);
    await page.evaluate(`document.querySelector('#entry-parts').click(); true`); await sleep(400);
    await click(page, '#dialog-parts [data-act="payer"][data-v="t0"]'); await click(page, '#dialog-parts [data-act="person"][data-v="t2"]'); await check('Payeur et parts');
    await click(page, '#dialog-parts [data-act="done"]'); await sleep(400); await check('Nouvelle dépense partagée');
    await closeSheets(page);
    await click(page, '#btn-trip-settings'); await sleep(400); await check('Réglages, voyage partagé');
    await open('#dialog-trip [data-act="people"]', 'Avec qui, cinq voyageurs'); await closeSheets(page);
  }

  // Hors d'un voyage : accueil, année, création, page des visiteurs, connexion
  async function checkOutside(page, check, { patient = 700 } = {}) {
    const go = async (selector, label) => { await click(page, selector); await sleep(patient); await check(label); };
    await go('#btn-trips', 'Mes voyages');
    await page.evaluate(`scrollTo(0, document.documentElement.scrollHeight); true`);
    await sleep(100);
    const hidden = await page.evaluate(`(() => { const last = [...document.querySelectorAll('#home-view button')].at(-1).getBoundingClientRect(); return Math.round(last.bottom - document.getElementById('home-foot').getBoundingClientRect().top); })()`);
    assert.ok(hidden <= 0, `le bas de l'accueil passe sous le bouton de ${hidden} px`);
    await go('#btn-year', 'Mon année');
    await go('#year-view [data-act="back"]', 'Retour à l’accueil');
    await go('#btn-account', 'Mon compte'); await closeSheets(page);
    await go('#btn-new-trip', 'Création, où');
    const search = async (id, value) => { await page.evaluate(`(() => { const i = document.getElementById('${id}'); i.value = '${value}'; i.dispatchEvent(new Event('input', { bubbles: true })); return true; })()`); };
    await search('create-search', 'Saint-Rémy-lès-Chevreuse'); await check('Création, ville inconnue');
    await go('#create-results button', 'Création, pays');
    await search('create-country', 'République'); await check('Création, pays aux noms longs');
    await go('#create-results button', 'Création, genre');
    await click(page, '[data-act="type"]'); await click(page, '[data-act="type"][data-v="sun"]');
    await go('#create-types', 'Création, quand');
    await go('#create-view [data-act="range"]', 'Création, dates choisies');
    await go('#create-dates', 'Création, avec qui');
    await go('[data-act="party"]', 'Voyage créé');
    await page.evaluate(`localStorage.clear(); sessionStorage.clear(); true`);
    const size = await page.evaluate(`document.documentElement.style.fontSize`);
    await page.goto(page.home);
    await page.evaluate(`document.documentElement.style.fontSize = '${size}'; true`);
    await sleep(patient); await check('Page des visiteurs');
    await go('#btn-login', 'Connexion, adresse');
    await page.evaluate(`document.getElementById('login-email').value = 'jean-baptiste.nkoulou-mbarga@exemple-de-domaine-tres-long.fr'; true`);
    await click(page, '#form-email .c-btn');
    await page.waitFor(`document.getElementById('login-code')`);
    await sleep(patient); await check('Connexion, code');
  }

  test('TC-LAY-200 % : voyage lisible à 360 px avec un texte deux fois plus grand', async () => {
    const page = await openStressedDemo(360);
    const problems = [];
    await page.evaluate(`document.documentElement.style.fontSize = '32px'; true`);
    await goTab(page, 'tab-budget');
    const check = async label => {
      const m = await page.evaluate(MEASURE);
      if (m.out.length) problems.push(`${label} : ${m.out.join(' | ')}`);
    };
    await checkBudget(page, check);
    await checkTrip(page, check);
    await checkSplit(page, check);
    await page.evaluate(`document.documentElement.style.fontSize = '32px'; true`);
    await checkOutside(page, check);
    assert.deepEqual(problems, []);
  });

  for (const width of WIDTHS) {
    test(`TC-LAY-${width} : aucun débordement ni cible trop petite à ${width} px (écrans et fenêtres, textes extrêmes)`, async () => {
      const page = await openStressedDemo(width);
      const problems = [];
      const check = async (label) => {
        const m = await page.evaluate(MEASURE);
        if (m.page > 0) problems.push(`${label} : page plus large que l'écran de ${m.page} px`);
        if (m.out.length) problems.push(`${label} : hors cadre ${m.out.join(' | ')}`);
        if (m.tap.length) problems.push(`${label} : cibles trop petites ${m.tap.join(' | ')}`);
      };

      await goTab(page, 'tab-budget'); await check('Budget');
      await checkBudget(page, check);
      await checkTrip(page, check);
      await checkStates(page, check);
      await closeSheets(page);
      await checkSplit(page, check);

      await checkOutside(page, check);

      assert.deepEqual(page.errors, []);
      assert.deepEqual(problems, []);
    });
  }
});
