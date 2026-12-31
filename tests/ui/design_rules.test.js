import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// TC-UX-008 : garde-fou des tokens de design (REQ-UX-4, DESIGN.md « Règles de composition »).
// Plus aucune couleur en dur hors du :root depuis « Cap » (ADR-011).
const css = readFileSync(new URL('../../src/ui/style.css', import.meta.url), 'utf-8');
const HEX = /#[0-9a-fA-F]{3,8}\b/g;
const RGB = /\brgba?\(/g;

describe('Règles de design (TC-UX-008)', () => {
  test('aucune couleur en dur hors du :root', () => {
    const outside = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/:root\s*\{[^}]*\}/, '');
    assert.deepEqual([...(outside.match(HEX) || []), ...(outside.match(RGB) || [])], [], 'utiliser les variables du :root');
  });

  test('DESIGN.md documente les règles de composition REQ-UX-1 à 5', () => {
    const design = readFileSync(new URL('../../DESIGN.md', import.meta.url), 'utf-8');
    for (const rule of ['REQ-UX-1', 'REQ-UX-2', 'REQ-UX-3', 'REQ-UX-4', 'REQ-UX-5']) {
      assert.ok(design.includes(rule), `${rule} absent de DESIGN.md`);
    }
  });
});

// Design system « Cap » (ADR-011) : jetons obligatoires, contrastes et valeurs en dur.
describe('Design system « Cap » : jetons et cliquets (TC-UX-009)', () => {
  const stripped = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const rootBlock = stripped.match(/:root\s*\{([\s\S]*?)\n\}/)[1];
  const outsideRoot = stripped.replace(/:root\s*\{[\s\S]*?\n\}/, '').replace(/@font-face\s*\{[^}]*\}/g, '');

  test('le :root définit tous les jetons « Cap »', () => {
    const required = [
      '--bg', '--surface', '--raised', '--line', '--edge', '--ink', '--ink-2', '--action', '--action-press', '--on-action', '--focus',
      '--ok', '--ok-soft', '--warn', '--warn-soft', '--neg', '--neg-soft', '--bar', '--on-bar', '--scrim', '--on-cat', '--e-toast',
      '--c-food', '--c-train', '--c-home', '--c-ticket', '--c-bag', '--c-heart', '--c-wifi', '--c-more',
      '--font', '--t-caption', '--t-small', '--t-body', '--t-lead', '--t-title', '--t-key', '--t-headline', '--t-large', '--t-amount', '--t-hero',
      '--s1', '--s2', '--s3', '--s4', '--s5', '--s6', '--s8', '--s10', '--s16', '--h-md', '--h-lg', '--h-key', '--h-row', '--fab',
      '--r-pill', '--r-md', '--r-thumb', '--r-lg', '--r-sheet', '--r-fab', '--m-fast', '--m-base', '--m-slow', '--ease'
    ];
    const missing = required.filter(token => !new RegExp(`\\s${token}\\s*:`).test(rootBlock));
    assert.deepEqual(missing, [], `jetons absents du :root : ${missing.join(', ')}`);
  });

  test('chaque variable utilisée est définie (aucun var() orphelin)', () => {
    const defined = new Set([...rootBlock.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]));
    for (const m of outsideRoot.matchAll(/(--[a-z0-9-]+)\s*:/g)) defined.add(m[1]);
    const used = [...new Set([...stripped.matchAll(/var\((--[a-z0-9-]+)/g)].map(m => m[1]))];
    const orphans = used.filter(v => !defined.has(v));
    assert.deepEqual(orphans, [], `variables non définies : ${orphans.join(', ')}`);
  });

  // Thème sombre : mêmes rôles, d'autres valeurs. TC-CAP-015.
  const darkRoot = stripped.match(/@media \(prefers-color-scheme: dark\) \{\s*:root \{([\s\S]*?)\}/)[1];
  const roles = block => Object.fromEntries([...block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)].map(m => [m[1], m[2].trim()]));
  const themes = { clair: roles(rootBlock), sombre: { ...roles(rootBlock), ...roles(darkRoot) } };

  for (const [theme, tokens] of Object.entries(themes)) {
    test(`les contrastes des couleurs de texte tiennent sur leur fond, thème ${theme}`, () => {
      const val = name => {
        const raw = tokens[name];
        const ref = raw.match(/^var\((--[a-z0-9-]+)\)$/);
        if (ref) return val(ref[1]);
        return raw.length === 4 ? '#' + [...raw.slice(1)].map(c => c + c).join('') : raw;
      };
      const lum = hex => {
        const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      // Texte et montants clés : 7:1. Le reste : 4,5:1. Icônes de catégorie : 3:1 (non textuel).
      const check = (pairs, min) => pairs.map(([fg, bg]) => [fg, bg, ratio(val(fg), val(bg))]).filter(([, , r]) => r < min)
        .map(([fg, bg, r]) => `${fg} sur ${bg} : ${r.toFixed(2)} (minimum ${min})`);
      const cats = ['food', 'train', 'home', 'ticket', 'bag', 'heart', 'wifi', 'more'].map(c => ['--on-cat', `--c-${c}`]);
      assert.deepEqual([
        ...check([['--ink', '--bg'], ['--ink', '--surface'], ['--ink', '--raised'], ['--ink-2', '--bg'], ['--neg', '--bg'], ['--on-bar', '--bar']], 7),
        ...check([['--ink-2', '--surface'], ['--ink-2', '--line'], ['--action', '--bg'], ['--action', '--raised'], ['--on-action', '--action'], ['--on-action', '--action-press'],
          ['--ok', '--ok-soft'], ['--warn', '--warn-soft'], ['--neg', '--neg-soft'], ['--on-action', '--neg'], ['--on-action', '--ok']], 4.5),
        ...check([...cats, ['--edge', '--bg'], ['--edge', '--surface']], 3)
      ], []);
    });
  }

  test('plus aucun nom de jeton « Soleil »', () => {
    assert.deepEqual(stripped.match(/var\(--(paper|sunken|accent|line-strong|ink-3|pos|primary|bg-main|bg-card|text-main|text-muted|radius|shadow|font-body|font-display|f-body|f-head)[a-z-]*\)/g) || [], []);
  });

  test('aucun border-radius en valeur fixe hors :root (toujours un jeton)', () => {
    const raw = [...outsideRoot.matchAll(/border-radius\s*:\s*([^;}]+)/g)].map(m => m[1].trim())
      .filter(v => /\d(px|rem|em)\b/.test(v) && !/var\(/.test(v));
    assert.deepEqual(raw, [], 'utiliser --r-md, --r-lg ou --r-pill');
  });

  test('le bloc « Cap » ne contient que des jetons (couleur, rayon, taille de texte, durée)', () => {
    const start = css.indexOf('Cap (DÉBUT)');
    const end = css.indexOf('/* Cap (FIN) */');
    assert.ok(start > 0 && end > start, 'bloc Cap introuvable');
    const block = css.slice(start, end).replace(/\/\*[\s\S]*?\*\//g, '');
    assert.deepEqual([...(block.match(HEX) || []), ...(block.match(RGB) || [])], []);
    const values = prop => [...block.matchAll(new RegExp(`(?:^|[\\s;{])${prop}\\s*:\\s*([^;}]+)`, 'g'))].map(m => m[1].trim());
    assert.deepEqual(values('border-radius').filter(v => /\d(px|rem|em)/.test(v)), []);
    assert.deepEqual(values('font-size').filter(v => /\d(px|rem)/.test(v)), []);
    assert.deepEqual(values('transition').filter(v => /\dm?s\b/.test(v)), []);
  });

  const SMALL_TEXT_BASELINE = 23; // à ne jamais augmenter ; objectif 0 (plancher de 13 px)
  test('le texte sous 13 px ne progresse pas (cliquet)', () => {
    const small = [...outsideRoot.matchAll(/font-size\s*:\s*([\d.]+)(rem|px|em)/g)]
      .filter(m => (m[2] === 'px' ? Number(m[1]) : Number(m[1]) * 16) < 12.99);
    assert.ok(small.length <= SMALL_TEXT_BASELINE, `${small.length} tailles de texte sous 13 px (plafond ${SMALL_TEXT_BASELINE})`);
  });
});
