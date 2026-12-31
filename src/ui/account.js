// ==========================================================================
// CAPVOYAGE - SE CONNECTER, UNE QUESTION PAR ÉCRAN
// L'adresse, puis le code reçu. Le retour revient à l'adresse, déjà remplie.
// ==========================================================================

import { dialHtml } from './dial.js';
import { icon } from './icons.js';
import { esc, popPage, pushPage } from './sheet.js';

/**
 * @param {object} deps
 * @param {() => void} deps.show   affiche cet écran
 * @param {() => void} deps.leave  réaffiche l'écran d'où l'on vient
 * @param {(data: object, email: string) => void} deps.onSignedIn
 */
export function createLoginScreen({ show, leave, onSignedIn }) {
  const view = document.getElementById('login-view');
  let email = '';
  let devCode = null;
  let busy = false;

  function open() {
    pushPage(leave);
    show();
    drawEmail();
  }

  const page = (title, text, form) => {
    view.innerHTML = `<div class="c-cover tc-1">${dialHtml(null)}<div class="c-over">
        <header class="c-steps"><button type="button" class="c-icon-btn" data-act="back" aria-label="Retour">${icon('left', 24)}</button></header>
        <h1 class="c-big">${title}</h1><p class="c-sub">${text}</p></div></div>
      <div class="c-paper">${form}</div>`;
    scrollTo(0, 0);
    view.querySelector('input').focus();
  };

  function drawEmail() {
    page('Ton adresse e-mail ?', 'Tu y reçois un code. Pas de mot de passe.', `<form id="form-email" novalidate>
      <label class="c-field"><span class="sr-only">Adresse e-mail</span><input id="login-email" type="email" autocomplete="email" inputmode="email" maxlength="200" placeholder="prenom@exemple.fr" enterkeyhint="send" value="${esc(email)}"></label>
      <p class="c-error" role="alert" hidden></p><button type="submit" class="c-btn" data-label="Recevoir mon code">Recevoir mon code</button></form>`);
  }

  function drawCode() {
    page('Le code reçu ?', `Envoyé à ${esc(email)}`, `<form id="form-code" novalidate>
      ${devCode ? `<p class="c-alert" id="dev-code"><span>Code de test : <b>${esc(devCode)}</b></span></p>` : ''}
      <label class="c-field"><span class="sr-only">Code à 6 chiffres</span><input id="login-code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="6 chiffres" enterkeyhint="done" value="${esc(devCode || '')}"></label>
      <p class="c-error" role="alert" hidden></p><button type="submit" class="c-btn" data-label="Continuer">Continuer</button></form>
      <button type="button" class="c-link" data-act="back">Changer d’adresse</button>`);
  }

  function fail(text) {
    const error = view.querySelector('.c-error');
    if (!error) return;
    error.hidden = false;
    error.textContent = text;
    view.querySelector('input').focus();
  }

  async function send(url, payload) {
    const button = view.querySelector('.c-btn');
    busy = true;
    button.disabled = true;
    button.textContent = 'Un instant…';
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        .catch(() => { throw new Error('Pas de réseau : réessaie une fois en ligne.'); });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Ça n’a pas marché, réessaie dans un instant.');
      return data;
    } catch (err) {
      if (button.isConnected) fail(err.message);
      return null;
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = button.dataset.label;
    }
  }

  async function askCode() {
    email = view.querySelector('#login-email').value.trim();
    if (!/^\S+@\S+\.\S+$/.test(email)) { fail('Vérifie l’adresse : il manque quelque chose.'); return; }
    const form = view.querySelector('form');
    const data = await send('/api/auth/request-code', { email });
    if (!data || !form.isConnected) return; // revenu en arrière entre-temps
    devCode = data.devCode || null;
    pushPage(drawEmail);
    drawCode();
  }

  async function verify() {
    const code = view.querySelector('#login-code').value.replace(/\D/g, '');
    if (code.length !== 6) { fail('Le code a 6 chiffres.'); return; }
    const form = view.querySelector('form');
    const data = await send('/api/auth/verify-code', { email, code });
    if (data && form.isConnected) onSignedIn(data, email);
  }

  view.addEventListener('submit', event => {
    event.preventDefault();
    if (!busy) (event.target.id === 'form-email' ? askCode : verify)();
  });
  view.addEventListener('click', event => { if (event.target.closest('[data-act="back"]')) popPage(); });
  // Le sixième chiffre valide tout seul
  view.addEventListener('input', event => { if (event.target.id === 'login-code' && event.target.value.replace(/\D/g, '').length === 6 && !busy) verify(); });

  return { open };
}
