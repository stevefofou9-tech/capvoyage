// ==========================================================================
// CAPVOYAGE - CRÉER UN VOYAGE EN QUATRE QUESTIONS (REQ-8.7)
// Où, quel genre, quand, avec qui. La boussole tourne vers la ville touchée.
// Chaque question est un écran de l'historique : le geste retour revient à la précédente, déjà remplie.
// ==========================================================================

import { GeographyData } from '../domain/GeographyData.js';
import { getLocalDateTime } from '../domain/NowService.js';
import { Places } from '../domain/Places.js';
import { TripDates } from '../domain/TripDates.js';
import { TripService } from '../domain/TripService.js';
import { YearView } from '../domain/YearView.js';
import { dialHtml, thumbHtml, turn } from './dial.js';
import { icon } from './icons.js';
import { calendarHtml, chevron, esc, ignoreGhostTap, plainDisc, plural, popPage, pushPage, repaint, rowHtml, shiftMonth } from './sheet.js';

const TYPES = [
  ['city', 'city', 'Ville', 'Musées, quartiers, tables'], ['sun', 'sun', 'Plage', 'Se poser, se baigner'], ['hill', 'hill', 'Nature', 'Marcher, respirer'],
  ['family', 'family', 'Au pays', 'Famille et proches'], ['route', 'route', 'Itinérant', 'Plusieurs étapes']
];
const PARTIES = [['seul', 'user', 'En solo'], ['deux', 'duo', 'À deux'], ['amis', 'crew', 'Entre amis'], ['famille', 'family', 'En famille']];
const QUESTIONS = ['where', 'type', 'when', 'who'];

/**
 * @param {object} deps
 * @param {() => object[]} deps.getTrips
 * @param {() => void} deps.show           affiche cet écran
 * @param {() => void} deps.leave          réaffiche l'écran d'où l'on vient
 * @param {(trip: object) => void} deps.onCreated  range, envoie et ouvre le voyage
 * @param {(text: string, options?: object) => void} deps.toast
 */
export function createCreateScreen({ getTrips, show, leave, onCreated, toast }) {
  const view = document.getElementById('create-view');
  view.innerHTML = `<div class="c-cover">${dialHtml(null)}<div class="c-over">
      <header class="c-steps"><button type="button" class="c-icon-btn" data-act="back" aria-label="Retour">${icon('left', 24)}</button>
        <span class="c-track" role="img"><i></i><i></i><i></i><i></i></span></header>
      <h1 class="c-big" id="create-title"></h1><p class="c-sub" id="create-choice"></p></div></div>
    <div class="c-paper" id="create-body"></div>`;
  const cover = view.querySelector('.c-cover');
  const body = view.querySelector('#create-body');
  let draft = {};
  let step = 'where';

  const today = () => getLocalDateTime().date;

  function open() {
    draft = { query: '', month: today().slice(0, 7) };
    go('where', leave);
  }

  /** Affiche une question. `back` : ce que fait le retour. */
  function go(next, back) {
    const from = step;
    pushPage(back || (() => { step = from; draw(); }));
    step = next;
    show();
    draw(true);
  }

  function draw(entering = false) {
    const titles = { where: 'Tu pars où ?', country: `${draft.city}, dans quel pays ?`, type: 'Quel genre de voyage ?', when: 'Quand ?', who: 'Avec qui ?' };
    const index = Math.max(0, QUESTIONS.indexOf(step));
    view.querySelector('#create-title').textContent = titles[step];
    const track = view.querySelector('.c-track');
    track.setAttribute('aria-label', `Question ${index + 1} sur 4`);
    track.querySelectorAll('i').forEach((el, i) => el.classList.toggle('is-on', i <= index));
    const kinds = new Intl.ListFormat('fr-FR').format(TYPES.filter(t => draft.types?.includes(t[0])).map(t => t[2].toLowerCase()));
    const chosen = step === 'where' || step === 'country' ? '' : [draft.city, step === 'type' ? Places.far(draft.at) : kinds,
      step === 'who' ? TripDates.span(draft.from, draft.to, today()) : ''].filter(Boolean).join(', ');
    view.querySelector('#create-choice').textContent = chosen;
    // La couleur et le cap sont déjà ceux du futur voyage
    const color = draft.city && step !== 'where' ? YearView.colors([...getTrips(), preview()]).get('draft') : 1;
    cover.className = `c-cover tc-${color}`;
    turn(cover.querySelector('.c-dial'), step === 'where' ? null : draft.at);
    repaint(body, { where: whereHtml, country: countryHtml, type: typeHtml, when: whenHtml, who: whoHtml }[step](), entering);
    if (entering) scrollTo(0, 0);
  }

  const preview = () => ({ id: 'draft', country: draft.country || '', days: [{ city: draft.city }], createdAt: '9999' });

  // ---------- Où ----------

  const fieldHtml = (id, label, value) => `<label class="c-field">${icon('search', 24)}<span class="sr-only">${label}</span>
    <input id="${id}" type="search" maxlength="60" placeholder="${label}" autocomplete="off" enterkeyhint="search" value="${esc(value)}"></label>`;

  const whereHtml = () => `${fieldHtml('create-search', 'Une ville ou un pays', draft.query)}<ul class="c-list" id="create-results">${cityRows()}</ul>`;

  function cityRows() {
    const text = draft.query.trim();
    const visited = [...new Set(getTrips().flatMap(t => TripDates.cities(t)))].slice(-2);
    const found = Places.search(text, { visited });
    // Un pays sans ville connue se choisit aussi
    const countries = text.length > 1 ? Places.countries(text, 3).filter(c => !GeographyData.findCountry(c)?.cities?.length) : [];
    return found.map(p => rowHtml({ act: 'city', v: `${p.city}|${p.country}`, lead: thumbHtml(p.at, null), title: p.city, small: [esc(p.country)], end: chevron() })).join('')
      + countries.map(c => rowHtml({ act: 'city', v: `${c}|${c}`, lead: plainDisc('globe'), title: c, small: ['Pays'], end: chevron() })).join('')
      + (text && !Places.isKnown(text) && !countries.includes(text) ? rowHtml({ act: 'free', lead: plainDisc('plus'), title: text, small: ['Une autre ville'], end: chevron() }) : '');
  }

  const countryHtml = () => `${fieldHtml('create-country', 'Un pays', draft.countryQuery || '')}<ul class="c-list" id="create-results">${countryRows()}</ul>`;
  const countryRows = () => Places.countries(draft.countryQuery || '').map(c => rowHtml({ act: 'country', v: c, lead: plainDisc('globe'), title: c, end: chevron() })).join('')
    || '<li class="c-empty"><b>Aucun pays trouvé</b>Vérifie l’orthographe.</li>';

  function chooseCity(city, country) {
    Object.assign(draft, { city, country, at: Places.find(city, country) });
    go('type');
  }

  // ---------- Quel genre, avec qui ----------

  const tile = (act, isChosen) => ([key, name, label, more]) => `<button type="button" class="c-tile" data-act="${act}" data-v="${key}" aria-pressed="${isChosen(key)}">${icon(name, 32)}<span><b>${label}</b>${more ? `<small>${more}</small>` : ''}</span></button>`;
  // Plusieurs genres se cumulent : ville et plage (REQ-8.11)
  const typeHtml = () => `<div class="c-tiles">${TYPES.map(tile('type', key => !!draft.types?.includes(key))).join('')}</div>
    <button type="button" class="c-btn" id="create-types" data-act="types" ${draft.types?.length ? '' : 'disabled'}>${draft.types?.length ? 'Continuer' : 'Choisis un genre ou plusieurs'}</button>`;
  const whoHtml = () => `<div class="c-tiles">${PARTIES.map(tile('party', key => draft.party === key)).join('')}</div>
    <button type="button" class="c-link" data-act="party" data-v="">Je verrai plus tard</button>
    <p class="c-sub">Le budget se fixe quand tu veux, dans le voyage.</p>`;

  // ---------- Quand ----------

  function whenHtml() {
    const now = today();
    const weekday = new Date(`${now}T12:00:00Z`).getUTCDay();
    const sunday = TripDates.addDays(now, (7 - weekday) % 7);
    const friday = [0, 6].includes(weekday) ? now : TripDates.addDays(sunday, -2); // le week-end déjà commencé compte encore
    const next = TripDates.addDays(sunday, 5);
    const chip = (from, to, label) => `<button type="button" class="c-chip" data-act="range" data-v="${from},${to}" aria-pressed="${draft.from === from && draft.to === to}">${label}</button>`;
    return `<div class="c-chips">${chip(friday, sunday, 'Ce week-end')}${chip(next, TripDates.addDays(next, 2), 'Le suivant')}</div>
      ${calendarHtml({ month: draft.month, from: draft.from, to: draft.to, min: now, today: now })}
      <button type="button" class="c-btn" id="create-dates" data-act="dates" ${draft.to ? '' : 'disabled'}>${draft.to ? `Continuer, ${plural(TripDates.gap(draft.from, draft.to) + 1, 'jour')}` : draft.from ? 'Choisis le retour' : 'Choisis le départ'}</button>`;
  }

  function finish(party) {
    ignoreGhostTap(); // un double appui ne crée pas deux voyages
    try {
      onCreated(TripService.createTripFromWizard({
        country: draft.country, mainCity: draft.city, startDate: draft.from, endDate: draft.to, types: draft.types, party: party || undefined, place: draft.at || undefined
      }));
    } catch (err) {
      toast(err.message, { type: 'warning' });
    }
  }

  const ACTIONS = {
    back: popPage,
    city: v => chooseCity(...v.split('|')),
    free: () => { draft.city = draft.query.trim().replace(/^./, c => c.toUpperCase()); draft.countryQuery = ''; go('country'); },
    country: v => chooseCity(draft.city, v),
    type: v => {
      draft.types = draft.types?.includes(v) ? draft.types.filter(t => t !== v) : [...(draft.types || []), v];
      draw();
      body.querySelector(`[data-act="type"][data-v="${v}"]`)?.focus({ preventScroll: true });
    },
    types: () => go('when'),
    month: v => { draft.month = shiftMonth(draft.month, Number(v)); draw(); },
    day: v => {
      if (!draft.from || draft.to || v < draft.from) { draft.from = v; draft.to = null; } else draft.to = v;
      draw();
    },
    range: v => { [draft.from, draft.to] = v.split(','); draft.month = draft.from.slice(0, 7); draw(); },
    dates: () => go('who'),
    party: finish
  };
  view.addEventListener('click', event => {
    const el = event.target.closest('[data-act]');
    if (el) ACTIONS[el.dataset.act]?.(el.dataset.v);
  });
  // Seule la liste se redessine : le champ garde son curseur
  view.addEventListener('input', event => {
    const country = event.target.id === 'create-country';
    draft[country ? 'countryQuery' : 'query'] = event.target.value;
    body.querySelector('#create-results').innerHTML = country ? countryRows() : cityRows();
  });
  view.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.target.tagName !== 'INPUT') return;
    event.preventDefault();
    body.querySelector('#create-results button')?.click();
  });

  return { open };
}
