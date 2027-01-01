import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { findChrome, launchBrowser } from './cdp.js';
import { startTestServer } from '../api/helpers.js';

const chromePath = findChrome();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Sur l'écran affiché : chaque texte tient 4,5:1 (3:1 en grand), et en sombre aucune surface n'est restée claire.
const SWEEP = `(() => {
  const parse = color => {
    const rgb = color.match(/^rgba?\\(([^)]+)\\)/);
    if (rgb) { const p = rgb[1].split(/[ ,/]+/).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; }
    const srgb = color.match(/^color\\(srgb ([^)]+)\\)/);
    if (srgb) { const p = srgb[1].split(/[ /]+/).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; }
    return null;
  };
  const over = (top, bottom) => [0, 1, 2].map(i => top[i] * top[3] + bottom[i] * (1 - top[3])).concat(1);
  const lum = c => { const [r, g, b] = c.map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const fill = el => parse(getComputedStyle(el).backgroundColor);
  const behind = el => {
    const layers = [];
    for (let n = el; n; n = n.parentElement) {
      // L'en-tête d'un voyage est posé sur la couleur de l'onglet affiché, sans en être un enfant
      const c = n.id === 'trip-header' && !fill(n)?.[3] ? fill(document.querySelector('.tab-pane.active .c-cover')) : fill(n);
      if (c && c[3] > 0) { layers.push(c); if (c[3] >= 1) break; }
    }
    return layers.reverse().reduce((acc, layer) => over(layer, acc), fill(document.body));
  };
  const root = [...document.querySelectorAll('dialog[open]')].pop() || document.querySelector('.view-screen.active, .c-reset');
  const dark = matchMedia('(prefers-color-scheme: dark)').matches;
  const inverted = '.c-btn.is-white, #update-banner, #update-banner *, .toast-undo-btn, .c-check, .c-switch, [aria-pressed="true"], label.c-chip';
  const out = [];
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (el.closest('svg, .sr-only, :disabled') || !el.getClientRects().length) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden') continue;
    const name = (el.id || el.getAttribute('class') || el.tagName).toString().slice(0, 40);
    const own = parse(style.backgroundColor);
    const box = el.getBoundingClientRect();
    if (dark && own && own[3] > 0.9 && box.width * box.height > 3000 && lum(own) > 0.6 && !el.matches(inverted) && !el.matches('.c-btn, .c-plus')) out.push('resté clair : ' + name);
    const text = [...el.childNodes].filter(n => n.nodeType === 3).map(n => n.data.trim()).join('');
    const color = parse(style.color);
    if (!text || !color || !color[3]) continue;
    const bg = behind(el);
    const size = parseFloat(style.fontSize);
    const min = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
    const got = ratio(over(color, bg), bg);
    if (got < min) out.push(name + ' « ' + text.slice(0, 24) + ' » ' + got.toFixed(2) + ' < ' + min);
  }
  return [...new Set(out)].slice(0, 8);
})()`;

describe('Thème sombre et feuilles de la publication C (TC-CAP, Chrome headless via CDP)', { skip: chromePath ? false : 'Chrome introuvable (définir CHROME_PATH)' }, () => {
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

  async function openPage() {
    const page = await browser.newPage();
    await page.setViewport(390, 844, true);
    const theme = scheme => page.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: scheme }, { name: 'prefers-reduced-motion', value: 'reduce' }] });
    await theme('light');
    await page.goto(server.base + '/health');
    await page.evaluate('localStorage.clear(); sessionStorage.clear(); true');
    const click = async selector => { await page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click(); true`); await sleep(300); };
    const closeAll = async () => { await page.evaluate(`[...document.querySelectorAll('dialog[open]')].reverse().forEach(d => d.close()); true`); await sleep(400); };
    const faults = [];
    const check = async screen => {
      await sleep(350);
      for (const scheme of ['dark', 'light']) {
        await theme(scheme);
        await sleep(350);
        faults.push(...(await page.evaluate(SWEEP)).map(f => `${screen}, ${scheme} : ${f}`));
      }
    };
    return { page, theme, click, closeAll, check, faults };
  }

  async function signIn(page, email) {
    const token = await server.login(email);
    const trip = await server.createTrip(token);
    await page.evaluate(`localStorage.setItem('capvoyage_session', JSON.stringify({ token: ${JSON.stringify(token)}, email: '${email}', isDemo: false })); true`);
    await page.goto(server.base + '/');
    await page.waitFor(`document.querySelector('#view-home.active .c-trip')`);
    return { token, trip };
  }

  test('TC-CAP-015 : chaque écran reste lisible en clair et en sombre', async () => {
    const { page, click, closeAll, check, faults } = await openPage();
    await page.goto(server.base + '/');
    await check('visiteur');
    await click('#btn-login');
    await check('connexion');
    await page.goto(server.base + '/');
    await click('#btn-demo');
    await page.waitFor(`document.querySelector('#view-app.active')`);
    for (const tab of ['tab-todos', 'tab-planning', 'tab-budget']) {
      await click(`.c-tab[data-tab="${tab}"]`);
      await check(tab);
    }
    await click('.c-tab[data-tab="tab-todos"]');
    await click('#prepare-view [data-act="open"]');
    await check('tâche');
    await closeAll();
    await click('#btn-add-expense');
    await check('saisie');
    await closeAll();
    await click('#btn-trip-settings');
    await check('réglages');
    await click('#dialog-trip [data-act="dates"]');
    await check('calendrier');
    await closeAll();
    await click('#btn-trip-settings');
    await click('#dialog-trip [data-act="people"]');
    await check('avec qui');
    await closeAll();
    // « Qui a payé » (REQ-9.1)
    await click('#btn-trip-settings');
    await click('#dialog-trip [data-act="split"]');
    await page.evaluate(`document.getElementById('ask-input').value = 'Léa'; true`);
    await sleep(500);
    await click('#ask-submit');
    await sleep(500);
    await check('dépenses déjà notées');
    await click('#dialog-choice [data-v="0"]');
    await check('qui a payé');
    await closeAll();
    await click('#btn-add-expense');
    await click('#entry-parts');
    await check('payeur et parts');
    await closeAll();
    await click('#btn-trips');
    await check('accueil');
    await click('#home-view [data-act="year"]');
    await check('année');
    await page.evaluate('history.back(); true');
    await sleep(400);
    await click('#btn-account');
    await check('compte');
    await closeAll();
    await click('#btn-new-trip');
    await check('créer, où');
    await page.evaluate(`document.getElementById('create-search').focus(); true`);
    await page.send('Input.insertText', { text: 'Barcelone' });
    await click('#create-results button');
    await click('#create-view [data-act="type"][data-v="city"]');
    await check('créer, genre choisi');
    await click('#create-types');
    await check('créer, quand');
    await page.goto(server.base + '/reset.html?noredirect=1');
    await page.waitFor(`document.getElementById('reset-status').textContent.startsWith('Terminé')`);
    await check('actualisation');
    await page.goto(server.base + '/');
    await page.waitFor(`document.querySelector('.view-screen.active')`);
    await page.evaluate(`document.getElementById('update-banner').hidden = false; true`);
    await check('mise à jour');
    assert.deepEqual(faults, []);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-015 : le téléphone passe en sombre pendant une saisie, rien n’est perdu', async () => {
    const { page, theme, click } = await openPage();
    await page.goto(server.base + '/');
    await click('#btn-demo');
    await page.waitFor(`document.querySelector('#view-app.active')`);
    await click('#btn-add-expense');
    await click('#dialog-entry [data-act="key"][data-v="7"]');
    const read = () => page.evaluate(`({ montant: document.querySelector('#dialog-entry .c-amount').textContent, fond: getComputedStyle(document.body).backgroundColor, barre: document.querySelector('meta[name="theme-color"]').content, ouverte: document.getElementById('dialog-entry').open })`);
    const light = await read();
    await theme('dark');
    await sleep(300);
    const dark = await read();
    assert.equal(dark.montant, light.montant);
    assert.equal(dark.ouverte, true);
    assert.deepEqual([light.fond, dark.fond], ['rgb(255, 255, 255)', 'rgb(12, 14, 19)']);
    await theme('light');
    await sleep(300);
    assert.equal((await read()).fond, light.fond);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-017 : la feuille de partage active le lien, choisit les sections, le renouvelle et le coupe', async () => {
    const { page, click, check, faults } = await openPage();
    const { trip } = await signIn(page, 'partage.c@example.com');
    const sharing = () => server.dbService.getTripById(trip.id).sharing;
    const link = () => page.evaluate(`document.getElementById('share-link-input').value`);
    await click('#home-view [data-act="open"]');
    await click('#btn-trip-settings');
    await click('#dialog-trip [data-act="share"]');
    await page.waitFor(`document.getElementById('dialog-share').open`);
    assert.equal(await page.evaluate(`document.getElementById('share-link-group').hidden && document.getElementById('btn-regenerate-share-link').hidden`), true);

    await click('#share-enabled-toggle');
    await page.waitFor(`document.getElementById('share-link-input').value.includes('?share=')`);
    const first = await link();
    await click('input[name="share-section"][value="budget"]');
    await sleep(500);
    assert.equal(sharing().sections.budget, true);
    await check('partage');

    await page.evaluate('window.confirm = () => true; true');
    await click('#btn-regenerate-share-link');
    await page.waitFor(`document.getElementById('share-link-input').value !== ${JSON.stringify(first)}`);
    await click('#share-enabled-toggle');
    await page.waitFor(`document.getElementById('share-link-group').hidden`);
    assert.equal(sharing().enabled, false);
    assert.deepEqual(faults, []);
    assert.deepEqual(page.errors, []);
  });

  test('TC-CAP-015 : le conflit et les versions précédentes sont lisibles dans les deux thèmes', async () => {
    const { page, click, check, faults } = await openPage();
    const { token, trip } = await signIn(page, 'versions.c@example.com');
    await server.api('POST', '/api/trip', { token, body: { trip: { ...trip, totalBudget: 5000 }, baseVersion: trip.version } });
    await page.goto(server.base + '/health');
    await page.evaluate(`sessionStorage.clear(); localStorage.setItem('capvoyage_sync_v1', JSON.stringify({ pending: { ${JSON.stringify(trip.id)}: { trip: ${JSON.stringify({ ...trip, totalBudget: 100 })}, baseVersion: ${trip.version} } }, conflicts: {} })); true`);
    await page.goto(server.base + '/');
    await page.waitFor(`document.getElementById('home-view').textContent.includes('Modifié sur un autre appareil')`);
    await click('#home-view [data-act="open"]');
    await page.waitFor(`document.getElementById('dialog-sync-conflict').open`);
    await check('conflit');
    await click('#btn-keep-server');
    await click('#btn-trip-settings');
    await click('#dialog-trip [data-act="history"]');
    await page.waitFor(`document.getElementById('dialog-history').open`);
    await check('versions');
    assert.deepEqual(faults, []);
    assert.deepEqual(page.errors.filter(e => !e.includes('409')), []);
  });
});
