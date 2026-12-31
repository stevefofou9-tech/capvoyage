// ==========================================================================
// CAPVOYAGE - LA BOUSSOLE ET LE HAUT COLORÉ (REQ-8.10, « Direction 1 »)
// La couleur du voyage remplit le haut de l'écran, le cadran derrière, l'aiguille au cap réel.
// ==========================================================================

import { Places } from '../domain/Places.js';
import { calm } from './sheet.js';

const TICKS = Array.from({ length: 72 }, (_, i) => {
  const angle = i * 5;
  const length = angle % 90 === 0 ? 26 : angle % 30 === 0 ? 18 : 10;
  return `<path d="M200 14v${length}" transform="rotate(${angle} 200 200)" stroke-width="${angle % 30 ? 1.5 : 3}" opacity="${angle % 30 ? 0.55 : 0.95}"/>`;
}).join('');

/** Cadran. Sans position connue : pas d'aiguille, un simple centre. */
export function dialHtml(at) {
  return `<svg class="c-dial ${at ? '' : 'is-blind'}" viewBox="0 0 400 400" fill="none" stroke="currentColor" aria-hidden="true">${TICKS}
    <circle class="c-hub" cx="200" cy="200" r="7" fill="currentColor" stroke="none"/>
    <g class="c-needle" style="--cap:${at ? Places.bearing(at).toFixed(1) : 0}deg" stroke="none" fill="currentColor"><path d="M200 58 224 200h-48z"/><path d="M200 342 224 200h-48z"/></g></svg>`;
}

/** Tourne l'aiguille d'un cadran déjà affiché. */
export function turn(dial, at) {
  dial.classList.toggle('is-blind', !at);
  if (at) dial.querySelector('.c-needle').style.setProperty('--cap', `${Places.bearing(at).toFixed(1)}deg`);
}

/** Vignette d'une ligne de liste. */
export function thumbHtml(at, color) {
  const needle = at
    ? `<g transform="rotate(${Places.bearing(at).toFixed(1)} 17 17)" fill="currentColor"><path d="M17 4 21 17h-8z"/><path d="M17 30 21 17h-8z" opacity=".35"/></g>`
    : '<circle cx="17" cy="17" r="3" fill="currentColor"/>';
  return `<span class="c-thumb ${color === null ? 'is-plain' : `tc-${color}`}"><svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true"><circle cx="17" cy="17" r="15" fill="none" stroke="currentColor" opacity=".5" stroke-width="1.5"/>${needle}</svg></span>`;
}

/** Le haut d'un écran du voyage : une seule chose y domine. */
export const coverHtml = (at, lead) => `<div class="c-cover">${dialHtml(at)}<div class="c-over">${lead}</div></div>`;

/** La carte touchée devient le haut de l'écran suivant. Sans cette fonction du navigateur, l'écran change simplement. */
export function morph(card, update, target) {
  if (!card || calm() || !document.startViewTransition || document.hidden) { update(); return; }
  let cover = null;
  card.style.viewTransitionName = 'trip';
  const transition = document.startViewTransition(() => {
    card.style.viewTransitionName = '';
    update();
    cover = target();
    if (cover) cover.style.viewTransitionName = 'trip';
  });
  transition.ready.catch(() => {});
  transition.finished.catch(() => {}).finally(() => { if (cover) cover.style.viewTransitionName = ''; });
}
