// ==========================================================================
// CAPVOYAGE - EN-TÊTE ET RÉGLAGES D'UN VOYAGE (REQ-8.1, REQ-8.4)
// Dates, étapes, avec qui, budget, partage, suppression.
// ==========================================================================

import { BudgetView } from '../domain/BudgetView.js';
import { ContactService } from '../domain/ContactService.js';
import { GeographyData } from '../domain/GeographyData.js';
import { Split } from '../domain/Split.js';
import { NowService } from '../domain/NowService.js';
import { TripDates } from '../domain/TripDates.js';
import { icon } from './icons.js';
import { askDate, askText, chevron, createSheet, esc, plainDisc, plural, rowHtml } from './sheet.js';

export const PARTY = { seul: 'En solo', deux: 'À deux', amis: 'Entre amis', famille: 'En famille' };

/** « , avec Léa » si le voyage est partagé, sinon « , à deux ». */
export function companyOf(trip) {
  const text = Split.together(trip) || PARTY[trip.party]?.toLowerCase();
  return text ? `, ${text}` : '';
}

/**
 * @param {object} deps  getTrip, isReadOnly, change, undoable : voir prepare.js
 * @param {(trip: object) => number} deps.colorOf  couleur du voyage, la même que sur l'accueil
 * @param {() => boolean} deps.isAuthenticated
 * @param {() => string[]|null} deps.sharedSections  sections visibles par un lien de partage
 * @param {object} deps.split  « Qui a payé », voyageurs, invitation : voir split.js
 * @param {{ leave, openBudget, openShare, openHistory, deleteTrip, quitTrip }} deps.go  ce que d'autres écrans savent faire
 */
export function createTripScreen({ getTrip, colorOf, isReadOnly, isAuthenticated, sharedSections, change, undoable, split, go }) {
  const header = document.getElementById('trip-header');
  const today = () => NowService.getCurrentDay(getTrip(), new Date()).todayStr;

  function render() {
    const trip = getTrip();
    if (!trip) return;
    const name = TripDates.nameOf(trip);
    document.getElementById('trip-name').textContent = name;
    document.getElementById('trip-progress').textContent = TripDates.progress(trip, today());
    document.getElementById('trip-party').textContent = companyOf(trip);
    const app = document.getElementById('view-app');
    app.className = `${app.className.replace(/\s*\btc-\d\b/g, '')} tc-${colorOf(trip)}`;
    const button = document.getElementById('btn-trip-settings');
    button.disabled = isReadOnly();
    if (settings.isOpen) drawSettings();
    if (stages.isOpen) drawStages();
    if (people.isOpen) drawPeople();
    if (contact.isOpen) drawContact();
    split.render();
  }

  // ---------- Réglages ----------

  const settings = createSheet({
    id: 'dialog-trip',
    actions: {
      dates: askDates,
      stages: () => drawStages(true),
      people: openPeople,
      budget: () => { settings.close(); go.openBudget(); },
      split: () => { settings.close(); split.open(); },
      quit: () => { settings.close(); go.quitTrip(); },
      share: () => { settings.close(); go.openShare(); },
      history: () => { settings.close(); go.openHistory(); },
      delete: () => { settings.close(); go.deleteTrip(); }
    }
  });

  function drawSettings(opening = false) {
    const trip = getTrip();
    const cities = TripDates.cities(trip);
    const persons = (trip.contacts || []).filter(c => !c.archived).length;
    const mine = Split.me(trip) === Split.OWNER;
    const party = Split.together(trip) || PARTY[trip.party];
    const row = (act, name, title, value) => rowHtml({ act, lead: plainDisc(name), title, small: [esc(value)], end: chevron() });
    settings[opening ? 'open' : 'draw'](`
      <h2 class="c-title">${esc(TripDates.nameOf(trip))}</h2>
      <ul class="c-list">
        ${row('dates', 'calendar', 'Dates', TripDates.span(trip.startDate, trip.endDate, today()))}
        ${row('stages', 'route', 'Étapes', cities.length ? cities.join(', ') : 'Aucune ville')}
        ${row('people', 'users', 'Avec qui', [party, persons ? plural(persons, 'contact') : ''].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase()) || 'À préciser')}
        ${row('budget', 'wallet', 'Budget', trip.totalBudget > 0 ? BudgetView.money(trip.totalBudget, trip.baseCurrency) : 'Pas fixé')}
        ${row('split', 'coins', 'Qui a payé', split.settingText(trip))}
        ${isAuthenticated() && mine ? row('share', 'link', 'Partager', trip.sharing?.enabled ? 'Lien actif, en lecture seule' : 'Lien désactivé') : ''}
        ${isAuthenticated() ? row('history', 'undo', 'Versions précédentes', 'Revenir à une copie enregistrée') : ''}
      </ul>
      ${mine ? `<button type="button" class="c-btn is-danger" id="btn-delete-trip" data-act="delete">${icon('trash', 24)}Supprimer le voyage</button>`
    : `<button type="button" class="c-btn is-danger" id="btn-quit-trip" data-act="quit">${icon('logout', 24)}Quitter le voyage</button>`}`, 'Réglages du voyage');
  }

  function askDates() {
    const trip = getTrip();
    askDate({
      title: 'Dates du voyage', range: true, from: trip.startDate, to: trip.endDate, today: today(),
      hint: 'Le programme suit le départ. Les dépenses gardent leur date.',
      submit: (from, to) => `Enregistrer, ${plural(TripDates.gap(from, to) + 1, 'jour')}`,
      onDone: (from, to) => {
        if (from === trip.startDate && to === trip.endDate) return;
        const before = TripDates.snapshot(getTrip());
        let result;
        change(t => { result = TripDates.change(t, from, to); });
        const { shift, freed } = result;
        const text = [
          shift ? `Programme décalé de ${plural(Math.abs(shift), 'jour')}` : 'Dates modifiées',
          freed ? `${plural(freed, 'activité')} en envie${freed > 1 ? 's' : ''}` : ''
        ].filter(Boolean).join(', ');
        undoable(text, t => TripDates.restore(t, before));
      }
    });
  }

  // ---------- Étapes ----------

  const stages = createSheet({
    id: 'dialog-stages', page: 'Étapes',
    actions: { edit: from => askStage(TripDates.stages(getTrip()).find(s => s.from === from)), add: () => askStage(null) }
  });

  function drawStages(opening = false) {
    const list = TripDates.stages(getTrip());
    stages[opening ? 'open' : 'draw'](`<ul class="c-list">
      ${list.map(s => rowHtml({
        act: 'edit', v: s.from, lead: plainDisc('pin'), title: s.city || 'Ville à préciser',
        small: [`${esc(TripDates.span(s.from, s.to, today()))}, ${plural(s.days, 'jour')}`], end: chevron()
      })).join('')}
      ${rowHtml({ act: 'add', lead: plainDisc('plus'), title: 'Ajouter une étape' })}</ul>`, 'Étapes du voyage');
    stages.subtitle(TripDates.nameOf(getTrip()));
  }

  function askStage(stage) {
    const trip = getTrip();
    const known = GeographyData.findCountry(trip.country)?.cities || [];
    askText({
      title: stage ? 'Quelle ville ?' : 'Où, ensuite ?', placeholder: 'Une ville', value: stage?.city, submit: 'Continuer',
      ideas: [...new Set([...TripDates.cities(trip), ...known])].slice(0, 8),
      onDone: city => askDate({
        title: `Quand à ${city} ?`, range: true, from: stage?.from, to: stage?.to, min: trip.startDate, max: trip.endDate, stay: [trip.startDate, trip.endDate], today: today(),
        submit: (from, to) => `Enregistrer, ${plural(TripDates.gap(from, to) + 1, 'jour')}`,
        onDone: (from, to) => {
          const before = getTrip().days.map(d => [d.id, d.city]);
          change(t => TripDates.setStage(t, from, to, city));
          undoable(`${city}, ${TripDates.span(from, to, today())}`, t => { const old = new Map(before); t.days.forEach(d => { if (old.has(d.id)) d.city = old.get(d.id); }); });
        }
      })
    });
  }

  // ---------- Avec qui ----------

  const people = createSheet({
    id: 'dialog-people', page: 'Avec qui',
    actions: {
      open: openContact,
      traveler: split.openTraveler,
      invite: () => split.invite(),
      party: value => {
        const before = getTrip().party;
        change(t => { if (t.party === value) delete t.party; else t.party = value; });
        undoable(getTrip().party ? PARTY[value] : 'À préciser', t => { if (before) t.party = before; else delete t.party; });
      },
      add: () => askText({
        title: 'Qui ?', placeholder: 'Un prénom', submit: 'Ajouter',
        onDone: name => {
          let created;
          change(t => { created = ContactService.addContact(t, { name }); });
          undoable(`${name} est dans la liste`, t => { t.contacts = t.contacts.filter(c => c.id !== created.id); }, [{ label: 'Ajouter un numéro', run: () => { openContact(created.id); editContact('phone'); } }]);
        }
      })
    }
  });

  function openPeople() { drawPeople(true); }

  function drawPeople(opening = false) {
    const trip = getTrip();
    const mine = !isReadOnly();
    const all = trip.contacts || [];
    const active = all.filter(c => !c.archived);
    const archived = all.filter(c => c.archived);
    const row = c => rowHtml({
      act: 'open', v: c.id, lead: plainDisc('user'), title: c.name,
      small: [esc([c.relationship === 'Autre' ? '' : c.relationship, c.city].filter(Boolean).join(', ')), esc(c.notes)], end: chevron()
    });
    people[opening ? 'open' : 'draw'](`
      ${mine ? `<div class="c-chips is-wrap" role="group" aria-label="Avec qui">${Object.entries(PARTY).map(([k, l]) => `<button type="button" class="c-chip" data-act="party" data-v="${k}" aria-pressed="${trip.party === k}">${l}</button>`).join('')}</div>${split.peopleHtml(trip)}<h3 class="c-h2">Contacts</h3>` : ''}
      <ul class="c-list">${active.map(row).join('')}${mine ? rowHtml({ act: 'add', lead: plainDisc('plus'), title: 'Ajouter un contact' }) : ''}</ul>
      ${!all.length && !mine ? '<div class="c-empty"><b>Personne pour le moment</b></div>' : ''}
      ${archived.length ? `<details class="c-fold"><summary>Archivés<small>${archived.length}</small></summary><ul class="c-list">${archived.map(row).join('')}</ul></details>` : ''}`, 'Avec qui');
    people.subtitle(TripDates.nameOf(trip));
  }

  let contactId = null;
  const contact = createSheet({ id: 'dialog-contact', actions: { phone: () => editContact('phone'), notes: () => editContact('notes'), remove: removeContact, unarchive: () => archive(false) } });
  const current = () => (getTrip().contacts || []).find(c => c.id === contactId);

  function openContact(id) {
    contactId = id;
    drawContact(true);
  }

  function drawContact(opening = false) {
    const c = current();
    if (!c) { contact.close(); return; }
    const call = ContactService.callNumber(c.phone);
    const whatsapp = ContactService.whatsappNumber(c.phone);
    const about = [c.relationship === 'Autre' ? '' : c.relationship, c.city].filter(Boolean).join(', ');
    const row = (act, name, title, value) => rowHtml({ act: isReadOnly() ? null : act, lead: plainDisc(name), title, small: [esc(value)], end: isReadOnly() ? '' : chevron() });
    contact[opening ? 'open' : 'draw'](`
      <h2 class="c-title">${esc(c.name)}</h2>${about ? `<p class="c-sub c-center">${esc(about)}</p>` : ''}
      ${call ? `<a class="c-btn" href="tel:${call}">${icon('phone', 24)}Appeler</a>` : ''}
      ${whatsapp ? `<a class="c-btn is-soft" href="https://wa.me/${whatsapp}" target="_blank" rel="noopener">${icon('message', 24)}WhatsApp</a>` : ''}
      <ul class="c-list">
        ${c.phone || !isReadOnly() ? row('phone', 'phone', 'Numéro', c.phone || 'À ajouter') : ''}
        ${c.notes || !isReadOnly() ? row('notes', 'pencil', 'Note', c.notes || 'Facultative') : ''}
        ${c.archived && !isReadOnly() ? row('unarchive', 'undo', 'Archivé', 'Remettre dans la liste') : ''}
      </ul>
      ${isReadOnly() || c.archived ? '' : `<button type="button" class="c-btn is-danger" data-act="remove">${icon('trash', 24)}Retirer</button>`}`, c.name);
  }

  function editContact(field) {
    const c = current();
    const id = contactId;
    const before = c[field] || '';
    askText({
      ...(field === 'phone' ? { title: 'Son numéro ?', placeholder: '+33 6 12 34 56 78', type: 'tel' } : { title: 'Une note ?', placeholder: 'Ce qu’il faut savoir', long: true }),
      value: before, optional: true,
      onDone: value => {
        if (value === before.trim()) return;
        change(t => ContactService.updateContact(t, id, { [field]: value }));
        undoable('Modifié', t => ContactService.updateContact(t, id, { [field]: before }));
      }
    });
  }

  function archive(archived) {
    const id = contactId;
    change(t => ContactService.updateContact(t, id, { archived }));
    undoable(archived ? 'Archivé' : 'Remis dans la liste', t => ContactService.updateContact(t, id, { archived: !archived }));
  }

  /** Une personne citée dans le programme est archivée, pas effacée. */
  function removeContact() {
    const c = current();
    const index = getTrip().contacts.indexOf(c);
    contact.close();
    if (ContactService.getContactActivities(getTrip(), c.id).length) { archive(true); return; }
    change(t => ContactService.deleteOrArchiveContact(t, c.id));
    undoable(`${c.name} n'est plus dans la liste`, t => { if (!t.contacts.some(x => x.id === c.id)) t.contacts.splice(index, 0, c); });
  }

  header.addEventListener('click', event => {
    if (event.target.closest('#btn-trips')) go.leave();
    else if (event.target.closest('#btn-trip-settings') && getTrip() && !isReadOnly()) drawSettings(true);
  });
  document.getElementById('btn-shared-people').addEventListener('click', openPeople);

  /** Lien de partage avec « Contacts » : un bouton dans la barre, faute de réglages. */
  const showsSharedPeople = () => isReadOnly() && (sharedSections() || []).includes('contacts');

  return { render, openPeople, openContact, showsSharedPeople };
}
