import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser } from './cdp.js';
import { startTestServer } from '../api/helpers.js';

const chromePath = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const WIDTHS = [320, 360, 390, 430, 1280];

// Mise en page (ADR-011) : voyage de démo enrichi de textes et de montants
// extrêmes, chaque écran et chaque fenêtre à cinq largeurs. Ce test aurait attrapé les débordements de l'ancienne interface.
const STRESS = `(() => {
  const key = 'capvoyage_demo_trip';
  const trip = JSON.parse(localStorage.getItem(key));
  const long = 'Déjeuner de retrouvailles avec toute la famille élargie chez Tante Rose à New Bell';
  trip.contacts.push({ id: 'ct-stress', name: 'Jean-Baptiste Nkoulou-Mbarga', relationship: 'Famille', city: 'Douala', phone: '+237 6 50 00 00 09', notes: 'Une note de contact assez longue pour vérifier la coupe du texte dans la liste.', archived: false });
  const day = trip.days[0];
  day.activities.push({ id: 'act-stress', title: long, time: '15:00', location: 'Quartier New Bell, derrière le grand marché central de Douala', category: 'Famille', status: 'Confirmé', contactIds: ['ct-stress'], notes: 'Une note très longue.', createdAt: new Date().toISOString() });
  trip.expenses.push({ id: 'exp-stress', label: 'Acompte de réservation de la maison de Kribi pour trois semaines', amount: 1250000, currency: 'XAF', category: 'Hébergement', date: '2026-11-03', convertedBaseAmount: 1905.6 });
  trip.todos.push({ id: 'todo-stress', title: 'Faire traduire et légaliser tous les documents administratifs nécessaires au visa', category: 'Formalités', priority: 'Haute', status: 'À faire', notes: 'Prévoir plusieurs semaines de délai auprès de la préfecture.' });
  trip.title = 'Grand voyage en famille au Cameroun : Douala, Yaoundé et Kribi';
  localStorage.setItem(key, JSON.stringify(trip));
  return true;
})()`;

// Mesure : page plus large que l'écran, éléments hors cadre, cibles tactiles sous 44 px (hors défilements horizontaux voulus)
const MEASURE = `(() => {
  const scrollers = '.day-selector, .filter-pills-row, .filter-pills, .ribbon-items-scroll, .c-chips';
  const openDialog = [...document.querySelectorAll('dialog[open]')].pop();
  const root = openDialog ? openDialog.querySelector('.dialog-content, .c-content') : document.querySelector('.view-screen.active');
  const out = { page: document.documentElement.scrollWidth - document.documentElement.clientWidth, out: [], tap: [] };
  const vis = el => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  root.querySelectorAll('*').forEach(el => {
    if (el.closest('svg') || el.closest(scrollers) || el.classList.contains('sr-only') || !vis(el)) return;
    const r = el.getBoundingClientRect();
    // clientWidth et non innerWidth : sur mobile, innerWidth s'élargit avec la page qui déborde
    if (r.right > document.documentElement.clientWidth + 1 || r.left < -1) out.out.push((el.id || el.className || el.tagName).toString().slice(0, 40) + ' ' + Math.round(r.left) + '→' + Math.round(r.right));
    if ((el.tagName === 'BUTTON' || el.tagName === 'A') && r.height < (el.closest('.c-screen, .c-dialog') ? 47.5 : 43.5) && !el.closest('.header-menu[hidden]')) out.tap.push((el.id || el.className || el.tagName).toString().slice(0, 40) + ' ' + Math.round(r.height));
  });
  // Un champ ne dépasse pas de son cadre, même s'il reste dans l'écran
  root.querySelectorAll('.form-row > *, .form-group > *').forEach(el => {
    if (vis(el) && el.getBoundingClientRect().right > el.parentElement.getBoundingClientRect().right + 1) out.out.push('hors de son cadre : ' + (el.id || el.className || el.tagName));
  });
  // Texte coupé : montants, puces et libellés des écrans du budget
  (openDialog || document).querySelectorAll('.c-amount, .c-chip, .c-cats button, .c-main b, .c-val, .c-btn, .dest-card-name, .mobile-nav-btn span').forEach(el => {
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
    await page.evaluate(`document.getElementById('btn-hero-demo').click(); true`);
    await page.waitFor(`document.getElementById('view-app').classList.contains('active') && document.querySelector('.day-pill')`);
    await page.evaluate(STRESS);
    await page.goto(server.base + '/');
    await page.waitFor(`document.getElementById('view-app').classList.contains('active') && document.querySelector('.day-pill')`);
    await sleep(300);
    return page;
  }

  async function goTab(page, width, tab) {
    const sel = width < 769 ? `.mobile-nav-btn[data-tab="${tab}"]` : `.tab-btn[data-tab="${tab}"]`;
    await page.evaluate(`document.querySelector('${sel}').click(); true`);
    await sleep(200);
  }

  const click = (page, selector) => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click(); true`);
  const closeSheets = async page => { await page.evaluate(`[...document.querySelectorAll('dialog[open]')].reverse().forEach(d => d.close()); true`); await sleep(400); };

  // Une fois en bas de page, le « + » ne recouvre plus rien
  async function assertPlusClear(page, name) {
    await page.evaluate(`scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }); true`);
    await sleep(150);
    const covered = await page.evaluate(`(() => { const p = document.getElementById('btn-add-expense').getBoundingClientRect(); const pane = document.querySelector('.tab-pane.active, .tab-content.active') || document.getElementById('budget-view'); return [...pane.querySelectorAll('button, a, input, .c-row')].filter(b => b.id !== 'btn-add-expense').filter(b => { const r = b.getBoundingClientRect(); return r.width && r.right > p.left && r.left < p.right && r.bottom > p.top && r.top < p.bottom; }).map(b => (b.id || b.className || b.tagName) + ' ' + b.textContent.trim().slice(0, 20)); })()`);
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
  async function checkStates(page, width, check) {
    for (const [name, patch] of Object.entries(STATES)) {
      await page.evaluate(`(() => { const trip = JSON.parse(localStorage.getItem('capvoyage_demo_trip')); ${patch} localStorage.setItem('capvoyage_demo_trip', JSON.stringify(trip)); return true; })()`);
      await page.goto(page.home);
      await page.waitFor(`document.querySelector('.day-pill')`);
      await goTab(page, width, 'tab-budget');
      await check(name);
    }
    await click(page, '#budget-view [data-act="open-list"]'); await sleep(300); await check('Liste de 80 dépenses');
  }

  test('TC-LAY-200 % : budget lisible à 360 px avec un texte deux fois plus grand', async () => {
    const page = await openStressedDemo(360);
    const problems = [];
    await page.evaluate(`document.documentElement.style.fontSize = '32px'; true`);
    await goTab(page, 360, 'tab-budget');
    const check = async label => {
      const m = await page.evaluate(MEASURE);
      const inside = m.out.filter(o => !/brand|trip-|header|demo|btn-header/.test(o)); // l'en-tête sera refait au lot 4
      if (inside.length) problems.push(`${label} : ${inside.join(' | ')}`);
    };
    await checkBudget(page, check);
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

      await check('Programme');
      await assertPlusClear(page, 'Programme');
      await goTab(page, width, 'tab-todos'); await check('À faire'); await assertPlusClear(page, 'À faire');
      await goTab(page, width, 'tab-budget'); await check('Budget');
      await goTab(page, width, 'tab-contacts'); await check('Contacts'); await assertPlusClear(page, 'Contacts');

      // Fenêtres : fiche d'activité (le texte le plus long), dépense, contact
      await goTab(page, width, 'tab-planning');
      // L'activité de test est au jour 1 : on y va explicitement (l'app s'ouvre sur le jour courant)
      await page.evaluate(`[...document.querySelectorAll('.day-pill')].find(p => p.getAttribute('aria-label').startsWith('Jour 1, ')).click(); true`);
      await page.evaluate(`[...document.querySelectorAll('.activity-card')].find(c => c.textContent.includes('retrouvailles')).click(); true`);
      await page.waitFor(`document.getElementById('dialog-activity-enrich').open`);
      await sleep(250); await check('Fiche d’activité');
      await page.evaluate(`document.getElementById('dialog-activity-enrich').close(); true`);
      await goTab(page, width, 'tab-budget');
      await checkBudget(page, check);
      await goTab(page, width, 'tab-contacts');
      await page.evaluate(`document.getElementById('btn-open-add-contact').click(); true`);
      await page.waitFor(`document.getElementById('dialog-add-contact').open`);
      await sleep(250); await check('Nouveau contact');

      await page.evaluate(`document.getElementById('dialog-add-contact').close(); true`);

      await checkStates(page, width, check);
      await closeSheets(page);

      // Profil (passeports), assistant à deux étapes, budget à une seule devise (TC-LAY étendu, lot 0)
      await page.evaluate(`document.getElementById('user-display-pill').click(); true`);
      await page.waitFor(`document.getElementById('dialog-user-profile').open`);
      await sleep(250); await check('Profil');
      await page.evaluate(`document.getElementById('btn-profile-new-trip').click(); true`);
      await page.waitFor(`document.getElementById('wizard-step-1').offsetParent !== null`);
      await sleep(400); await check('Assistant, étape 1');
      await page.evaluate(`[...document.querySelectorAll('.dest-card')].find(c => c.dataset.country === 'Espagne').click(); document.querySelector('#form-wizard-step-1 button[type="submit"]').click(); true`);
      await page.waitFor(`document.getElementById('wizard-step-2').offsetParent !== null`);
      await check('Assistant, étape 2');
      await page.evaluate(`document.getElementById('btn-wiz-finish').click(); true`);
      await page.waitFor(`document.getElementById('view-app').classList.contains('active')`);
      await goTab(page, width, 'tab-budget'); await check('Budget à une devise');

      assert.deepEqual(page.errors, []);
      assert.deepEqual(problems, []);
    });
  }
});
