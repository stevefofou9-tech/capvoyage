import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

// Assets du design system « Cap » (ADR-011) : police et icônes hébergées, précachées pour le hors-ligne (REQ-6.4).
const ui = new URL('../../src/ui/', import.meta.url);
const read = name => readFileSync(new URL(name, ui), 'utf-8');
const sw = read('sw.js');
const cached = new Set([...sw.matchAll(/'(\/[^']*)'/g)].map(m => m[1]));

describe('Assets UI hébergés et précachés (TC-UI-011 à 014)', () => {
  test('TC-UI-011 : chaque police référencée par style.css existe, est un woff2 valide et est précachée', () => {
    const css = read('style.css');
    const urls = [...new Set([...css.matchAll(/url\('(fonts\/[^']+)'\)/g)].map(m => m[1]))];
    assert.deepEqual(urls, ['fonts/onest-v11-latin.woff2'], 'une seule police (ADR-011)');
    for (const rel of urls) {
      assert.ok(existsSync(new URL(rel, ui)), `${rel} introuvable`);
      assert.equal(readFileSync(new URL(rel, ui)).subarray(0, 4).toString(), 'wOF2', `${rel} n'est pas un woff2`);
      assert.ok(cached.has('/' + rel), `${rel} absent du précache du Service Worker`);
    }
  });

  test('TC-UI-012 : aucune police ni feuille de style n\'est chargée depuis un service tiers', () => {
    for (const file of ['index.html', 'style.css', 'reset.html']) {
      assert.doesNotMatch(read(file), /fonts\.googleapis|fonts\.gstatic/, `${file} dépend encore de Google Fonts`);
    }
  });

  test('TC-UI-013 / TC-DEP-018 : tout module importé, de proche en proche, existe et est précaché', () => {
    const seen = new Set();
    const visit = url => {
      if (seen.has(url.href)) return;
      seen.add(url.href);
      const served = url.href.slice(url.href.lastIndexOf('/src/') + 4).replace(/^\/ui\//, '/');
      assert.ok(existsSync(url), `${served} importé mais introuvable`);
      assert.ok(cached.has(served), `${served} absent du précache du Service Worker`);
      for (const m of readFileSync(url, 'utf-8').matchAll(/^(?:import|export)\s[^;]*?from\s+'([^']+)'/gm)) visit(new URL(m[1], url));
    };
    visit(new URL('app.js', ui));
    assert.ok([...seen].some(f => f.endsWith('/ui/budget.js')) && [...seen].some(f => f.endsWith('/domain/BudgetView.js')));
  });

  test('TC-UI-015 : chaque icône du manifeste existe et a les dimensions annoncées', () => {
    const { icons } = JSON.parse(read('manifest.webmanifest'));
    assert.ok(icons.some(i => i.purpose === 'maskable'));
    for (const { src, sizes, type } of icons) {
      const file = readFileSync(new URL(src, ui));
      if (type === 'image/png') assert.equal(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, sizes, src);
    }
  });

  test('TC-UI-014 : le module d\'icônes est précaché et ne casse jamais sur un nom inconnu', async () => {
    assert.ok(cached.has('/icons.js'));
    const { icon, ICONS } = await import('../../src/ui/icons.js');
    assert.ok(Object.keys(ICONS).length >= 40);
    assert.match(icon('check', 18), /^<svg class="ic" width="18" height="18"[^>]*aria-hidden="true"/);
    assert.doesNotMatch(icon('inexistante'), /<path|<circle|<rect/);
    for (const [name, body] of Object.entries(ICONS)) assert.doesNotMatch(body, /<script|on\w+=/i, `icône ${name} suspecte`);
  });
});
