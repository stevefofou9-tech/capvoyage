// ==========================================================================
// CAPVOYAGE - « QUI A PAYÉ », VOYAGEURS ET INVITATION (REQ-9.1 à 9.7)
// Activé voyage par voyage. Tant que ce n'est pas demandé, une seule ligne discrète le propose.
// ==========================================================================

import { BudgetView } from '../domain/BudgetView.js';
import { Split } from '../domain/Split.js';
import { TripDates } from '../domain/TripDates.js';
import { icon } from './icons.js';
import { askChoice, askText, chevron, createSheet, esc, plainDisc, plural, rowHtml } from './sheet.js';

const capital = s => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * @param {object} deps  getTrip, isReadOnly, isAuthenticated, change, undoable : voir prepare.js
 * @param {(text: string, options?: object) => void} deps.toast
 * @param {(method, url, body) => Promise<object>} deps.callApi
 * @param {() => Promise<void>} deps.sendAll  envoie ce qui attend, ou lève une erreur affichable
 * @param {(trip: object) => void} deps.takeServer  remplace le voyage par la copie du serveur
 * @param {() => void} deps.signUp
 */
export function createSplitScreen({ getTrip, isReadOnly, isAuthenticated, change, undoable, toast, callApi, sendAll, takeServer, signUp }) {
  const money = amount => BudgetView.money(amount, getTrip().baseCurrency || 'EUR');
  const today = () => BudgetView.today(getTrip());
  const isOwner = () => Split.me(getTrip()) === Split.OWNER;
  const hasAccess = id => (getTrip().members || []).includes(id);
  const isInvited = id => (getTrip().invited || []).includes(id);
  const fail = err => toast(err.message, { type: 'warning' });
  /** Prénoms déjà connus : ceux de « Avec qui », moins les voyageurs. */
  const knownNames = () => {
    const trip = getTrip();
    const taken = Split.travelers(trip).map(t => t.name.toLowerCase());
    return (trip.contacts || []).filter(c => !c.archived && !taken.includes(c.name.toLowerCase())).map(c => c.name).slice(0, 6);
  };

  // ========================================================================
  // Dans Budget, Préparer et les réglages
  // ========================================================================

  const hintHtml = (act, title, text, button) => `<div class="c-alert is-calm c-hint" id="hint-${act}"><span><b>${title}</b> ${text}</span>
    <button type="button" class="c-link" data-act="${act}">${button}</button>
    <button type="button" class="c-icon-btn" data-act="${act}-hide" aria-label="Ne plus le proposer">${icon('x', 20)}</button></div>`;

  function summary(trip) {
    const transfers = Split.transfers(trip);
    const me = Split.me(trip);
    const mine = transfers.find(t => t.from === me || t.to === me) || transfers[0];
    if (!mine) return { title: 'Vous êtes quittes', more: '' };
    return { title: Split.sentence(trip, mine, money(mine.amount)), more: transfers.length > 1 ? `et ${plural(transfers.length - 1, 'autre')}` : '' };
  }

  /** Budget : le solde si c'est actif. */
  function lineHtml(trip) {
    if (!Split.isOn(trip)) return '';
    const { title, more } = summary(trip);
    return `<ul class="c-list" id="budget-split">${rowHtml({ act: 'split', lead: plainDisc('coins'), title, small: [esc(['Qui a payé', more].filter(Boolean).join(', '))], end: chevron() })}</ul>`;
  }

  /** Budget : la proposition, dès la première dépense, si l'on ne part pas seul. */
  function budgetHintHtml(trip) {
    if (isReadOnly() || trip.split !== undefined || !trip.expenses?.length || !Split.suggests(trip, 'split')) return '';
    return hintHtml('split', 'Vous partagez les frais ?', 'Vois en un coup d’œil qui doit quoi.', 'Activer');
  }

  /** Préparer : l'invitation, avant le départ seulement. */
  function prepareHintHtml(trip) {
    if (isReadOnly() || !isOwner() || trip.members || today() >= trip.startDate || !Split.suggests(trip, 'invite')) return '';
    return hintHtml('invite', 'Préparez-le ensemble.', 'Le même voyage, chacun sur son téléphone.', 'Inviter');
  }

  const hide = hint => {
    change(t => Split.dismiss(t, hint));
    undoable('C’est noté. Tu le retrouves dans les réglages du voyage', t => { t.hints = { ...t.hints, [hint]: true }; });
  };

  const settingText = trip => (Split.isOn(trip) ? summary(trip).title : 'Désactivé');

  // ========================================================================
  // Activer, désactiver
  // ========================================================================

  function open() {
    if (Split.isOn(getTrip())) { drawPage(true); return; }
    if (Split.others(getTrip()).length) { activate(); return; }
    askTraveler('Avec qui partages-tu les frais ?', 'Continuer', activate);
  }

  function activate() {
    change(t => Split.start(t));
    const { length } = Split.undecided(getTrip());
    if (!length) { drawPage(true); return; }
    const decide = shared => () => { change(t => Split.decide(t, shared)); drawPage(true); };
    askChoice({
      title: length > 1 ? `Et les ${length} dépenses déjà notées ?` : 'Et la dépense déjà notée ?',
      text: length > 1 ? 'Tu pourras changer chacune d’elles.' : 'Tu pourras la changer.',
      choices: [
        { label: 'Partager entre tous', run: decide(true) },
        { label: isOwner() ? 'Garder pour moi' : `Laisser à ${Split.nameOf(getTrip(), Split.OWNER)}`, soft: true, run: decide(false) }
      ]
    });
  }

  function stop() {
    page.close();
    change(t => Split.stop(t));
    undoable('« Qui a payé » est désactivé, rien n’est effacé', t => Split.start(t));
  }

  /** Demande un prénom, l'ajoute au voyage, puis règle le sort des dépenses déjà communes. */
  function askTraveler(title, submit, next) {
    askText({
      title, submit, placeholder: 'Un prénom', ideas: knownNames(),
      onDone: name => {
        let traveler;
        try {
          change(t => { traveler = Split.addTraveler(t, name); });
        } catch (err) { fail(err); return; }
        const { length } = Split.isOn(getTrip()) ? Split.sharedWithout(getTrip(), traveler.id) : [];
        if (!length) { next(traveler); return; }
        askChoice({
          title: `${traveler.name} partage aussi ce qui est déjà noté ?`,
          text: `${plural(length, 'dépense')} pour tout le monde jusqu’ici.`,
          choices: [
            { label: 'Oui, tout partager', run: () => { change(t => Split.include(t, traveler.id)); next(traveler); } },
            { label: 'Non, à partir de maintenant', soft: true, run: () => next(traveler) }
          ]
        });
      }
    });
  }

  // ========================================================================
  // Page « Qui a payé »
  // ========================================================================

  const page = createSheet({
    id: 'dialog-split', page: 'Qui a payé',
    actions: {
      settle: v => {
        const [from, to, amount] = v.split('|');
        let done;
        change(t => { done = Split.settle(t, { from, to, amount: Number(amount) }, today()); });
        undoable('Remboursement noté', t => Split.unsettle(t, done.id));
      },
      unsettle: id => {
        const settlement = getTrip().settlements.find(s => s.id === id);
        askChoice({
          title: 'Retirer ce remboursement ?', text: refundText(settlement),
          choices: [{ label: 'Retirer', danger: true, run: () => {
            change(t => Split.unsettle(t, id));
            undoable('Remboursement retiré', t => { t.settlements = [...(t.settlements || []), settlement]; });
          } }]
        });
      },
      traveler: openTraveler,
      add: () => askTraveler('Qui ?', 'Ajouter', () => {}),
      stop
    }
  });

  function refundText({ from, to, amount, currency }) {
    const trip = getTrip();
    const me = Split.me(trip);
    const sum = BudgetView.money(amount, currency);
    if (from === me) return `Tu as remboursé ${sum} à ${Split.nameOf(trip, to)}`;
    if (to === me) return `${Split.nameOf(trip, from)} t’a remboursé ${sum}`;
    return `${Split.nameOf(trip, from)} a remboursé ${sum} à ${Split.nameOf(trip, to)}`;
  }

  function drawPage(opening = false) {
    const trip = getTrip();
    if (!Split.isOn(trip)) { page.close(); return; }
    const me = Split.me(trip);
    const transfers = Split.transfers(trip);
    const signed = n => `${n > 0 ? '+' : n < 0 ? '−' : ''}${money(Math.abs(n))}`;
    const refunds = [...(trip.settlements || [])].reverse();
    page[opening ? 'open' : 'draw'](`
      ${transfers.map(t => `<section class="c-card c-owed"><h3>${esc(Split.sentence(trip, t, money(t.amount)))}</h3>
        <button type="button" class="c-btn is-soft" data-act="settle" data-v="${esc(`${t.from}|${t.to}|${t.amount}`)}">C’est remboursé</button></section>`).join('')
        || `<div class="c-empty"><b>Vous êtes quittes</b>${trip.expenses?.length ? 'Personne ne doit rien à personne.' : 'Les comptes se font dès la première dépense.'}</div>`}
      <h3 class="c-h2">Chacun</h3>
      <ul class="c-list">${Split.balances(trip).map(b => rowHtml({
        act: b.left || !opens(b.id) ? null : 'traveler', v: b.id, lead: plainDisc('user'), title: capital(Split.nameOf(trip, b.id)),
        small: [b.id === me ? `Tu as payé ${money(b.paid)}, ta part ${money(b.share)}` : `A payé ${money(b.paid)}, sa part ${money(b.share)}`],
        end: `<span class="c-val">${signed(b.net)}</span>`
      })).join('')}${rowHtml({ act: 'add', lead: plainDisc('plus'), title: 'Ajouter quelqu’un' })}</ul>
      ${refunds.length ? `<h3 class="c-h2">Remboursements</h3><ul class="c-list">${refunds.map(s => rowHtml({
        act: 'unsettle', v: s.id, lead: plainDisc('check'), title: refundText(s), small: [esc(BudgetView.dayLabel(s.date, today()))], end: chevron()
      })).join('')}</ul>` : ''}
      <button type="button" class="c-link c-quiet" data-act="stop">Ne plus suivre qui a payé</button>`, 'Qui a payé');
    page.subtitle(TripDates.nameOf(trip));
  }

  // ========================================================================
  // Une dépense : qui a payé, pour qui
  // ========================================================================

  let ask = null;
  const parts = createSheet({
    id: 'dialog-parts',
    actions: {
      payer: id => {
        // Une dépense perso suit la personne qui paie
        if (ask.for.length === 1 && ask.for[0] === ask.paidBy) ask.for = [id];
        ask.paidBy = id;
        drawParts();
      },
      all: () => { ask.for = Split.travelers(getTrip()).map(t => t.id); drawParts(); },
      solo: () => { ask.for = [ask.paidBy]; drawParts(); },
      person: id => {
        const next = ask.for.includes(id) ? ask.for.filter(x => x !== id) : [...ask.for, id];
        if (next.length) ask.for = next;
        drawParts();
      },
      done: () => { const { onDone, paidBy, for: ids } = ask; parts.close(); onDone({ paidBy, for: ids }); }
    }
  });

  /** @param {{ paidBy: string, for: string[], onDone: Function }} question */
  function askParts(question) {
    ask = { ...question, for: [...question.for] };
    drawParts(true);
  }

  function drawParts(opening = false) {
    const trip = getTrip();
    // Une personne partie reste proposée si cette dépense la concerne déjà
    const people = (trip.travelers || []).filter(t => !t.left || t.id === ask.paidBy || ask.for.includes(t.id));
    const everyone = Split.travelers(trip).every(t => ask.for.includes(t.id));
    const solo = ask.for.length === 1 && ask.for[0] === ask.paidBy;
    const name = t => esc(capital(Split.nameOf(trip, t.id)));
    const chip = (act, v, label, on) => `<button type="button" class="c-chip" data-act="${act}" data-v="${esc(v)}" aria-pressed="${on}">${label}</button>`;
    parts[opening ? 'open' : 'draw'](`<h2 class="c-title">Qui a payé${'\u00a0'}?</h2>
      <div class="c-chips is-wrap" role="group" aria-label="Qui a payé">${people.map(t => chip('payer', t.id, name(t), t.id === ask.paidBy)).join('')}</div>
      <h3 class="c-h2">Pour qui${'\u00a0'}?</h3>
      <div class="c-chips is-wrap" role="group" aria-label="Raccourcis">${chip('all', '', 'Tout le monde', everyone)}${chip('solo', '', 'Perso', solo)}</div>
      <ul class="c-list">${people.map(t => rowHtml({
        act: 'person', v: t.id, attrs: `aria-pressed="${ask.for.includes(t.id)}"`, lead: `<span class="c-check">${icon('check', 20)}</span>`, title: capital(Split.nameOf(trip, t.id))
      })).join('')}</ul>
      <p class="c-sub c-center" role="status">${solo ? 'Perso : personne ne doit rien. Les autres la voient.' : `À parts égales, entre ${plural(ask.for.length, 'personne')}.`}</p>
      <button type="button" class="c-btn" data-act="done">C’est bon</button>`, 'Qui a payé, et pour qui');
  }

  // ========================================================================
  // Voyageurs, dans « Avec qui »
  // ========================================================================

  const access = (trip, id) => {
    if (id === Split.me(trip)) return hasAccess(id) && !isOwner() ? 'Dans ce voyage' : 'Tu as créé ce voyage';
    if (id === Split.OWNER) return 'A créé ce voyage';
    return hasAccess(id) ? 'Dans le voyage, sur son téléphone' : isInvited(id) ? 'Invitation envoyée' : 'Sans accès au voyage';
  };

  function peopleHtml(trip) {
    if (isReadOnly()) return '';
    const travelers = Split.travelers(trip);
    return `<ul class="c-list" id="people-travelers">${travelers.map(t => rowHtml({
      act: opens(t.id) ? 'traveler' : null, v: t.id, lead: plainDisc('user'), title: capital(Split.nameOf(trip, t.id)), small: [access(trip, t.id)], end: opens(t.id) ? chevron() : ''
    })).join('')}${isOwner() ? rowHtml({ act: 'invite', lead: plainDisc('send'), title: 'Inviter dans le voyage', small: ['Le même voyage, chacun sur son téléphone'] }) : ''}</ul>`;
  }

  /** Un membre ne règle que son propre prénom : la fiche d'une autre personne n'aurait rien à toucher. */
  const opens = id => isOwner() || id === Split.me(getTrip());

  let travelerId = null;
  const card = createSheet({
    id: 'dialog-traveler',
    actions: {
      invite: () => { card.close(); invite(travelerId); },
      rename: () => askName(travelerId, () => {}),
      access: endAccess,
      remove: () => {
        const id = travelerId;
        const before = JSON.parse(JSON.stringify(getTrip().travelers));
        const name = Split.nameOf(getTrip(), id);
        card.close();
        change(t => Split.removeTraveler(t, id));
        undoable(`${name} n’est plus du voyage`, t => { t.travelers = [...before, ...t.travelers.filter(x => !before.some(b => b.id === x.id))]; });
      }
    }
  });

  function openTraveler(id) { travelerId = id; drawCard(true); }

  function drawCard(opening = false) {
    const trip = getTrip();
    const traveler = Split.find(trip, travelerId);
    if (!traveler || traveler.left) { card.close(); return; }
    const mine = travelerId === Split.me(trip);
    const canInvite = isOwner() && !mine && !hasAccess(travelerId);
    const row = (act, name, title, value) => rowHtml({ act, lead: plainDisc(name), title, small: [esc(value)], end: chevron() });
    const danger = (act, label) => `<button type="button" class="c-btn is-danger" data-act="${act}">${label}</button>`;
    card[opening ? 'open' : 'draw'](`<h2 class="c-title">${esc(traveler.name || 'Toi')}</h2><p class="c-sub c-center">${access(trip, travelerId)}</p>
      ${canInvite ? `<button type="button" class="c-btn" data-act="invite">${icon('send', 24)}${isInvited(travelerId) ? 'Refaire une invitation' : 'Inviter'}</button>` : ''}
      ${mine || isOwner() ? `<ul class="c-list">${row('rename', 'pencil', 'Prénom', traveler.name || 'À préciser')}</ul>` : ''}
      ${isOwner() && !mine ? (hasAccess(travelerId) ? danger('access', 'Retirer son accès') : danger('remove', `${icon('trash', 24)}Retirer du voyage`)) : ''}`, traveler.name || 'Toi');
  }

  function askName(id, next) {
    const before = Split.find(getTrip(), id)?.name || '';
    askText({
      title: id === Split.me(getTrip()) ? 'Et toi, ton prénom ?' : 'Son prénom ?', placeholder: 'Un prénom', value: before, submit: 'Continuer',
      onDone: name => { if (name !== before) change(t => Split.rename(t, id, name)); next(); }
    });
  }

  function endAccess() {
    const id = travelerId;
    const name = Split.nameOf(getTrip(), id);
    askChoice({
      title: `Retirer l’accès de ${name} ?`, text: 'Le voyage disparaît de son téléphone. Ses dépenses et ses comptes restent.',
      choices: [{ label: 'Retirer son accès', danger: true, run: async () => {
        card.close();
        try {
          await sendAll();
          takeServer((await callApi('POST', '/api/trip/leave', { tripId: getTrip().id, travelerId: id })).trip);
          toast(`${name} n’a plus accès au voyage`);
        } catch (err) { fail(err); }
      } }]
    });
  }

  // ========================================================================
  // Inviter
  // ========================================================================

  let link = null; // { id, name, url }
  const inviteSheet = createSheet({ id: 'dialog-invite', actions: { send, retry: () => makeLink(link.id) } });

  function invite(id = null) {
    if (!isAuthenticated()) {
      toast('Il te faut un compte pour partager un voyage. Un code par e-mail suffit.', { duration: 8000, actions: [{ label: 'Créer mon compte', run: signUp }] });
      return;
    }
    if (!id) {
      const waiting = Split.others(getTrip()).filter(t => !hasAccess(t.id));
      const step = traveler => invite(traveler.id);
      if (!waiting.length) { askTraveler('Qui invites-tu ?', 'Continuer', step); return; }
      askChoice({
        title: 'Qui invites-tu ?',
        choices: [...waiting.map(t => ({ label: t.name, soft: true, run: () => step(t) })), { label: 'Quelqu’un d’autre', soft: true, run: () => askTraveler('Qui invites-tu ?', 'Continuer', step) }]
      });
      return;
    }
    // L'invitation porte ton prénom : sans lui, le lien ne dirait pas de qui il vient
    if (!Split.find(getTrip(), Split.OWNER)?.name) { askName(Split.OWNER, () => invite(id)); return; }
    makeLink(id);
  }

  async function makeLink(id) {
    const trip = getTrip();
    link = { id, name: Split.nameOf(trip, id), url: null, error: null };
    const mine = link;
    drawInvite(true);
    try {
      await sendAll(); // le serveur doit connaître cette personne
      const data = await callApi('POST', '/api/trip/invite', { tripId: trip.id, travelerId: id });
      mine.url = `${location.origin}/#invite=${data.token}`;
      takeServer(data.trip);
    } catch (err) { mine.error = err.message; }
    if (link === mine && inviteSheet.isOpen) drawInvite();
  }

  function drawInvite(opening = false) {
    const name = esc(link.name);
    const action = link.error
      ? `<p class="c-error" role="alert">${esc(link.error)}</p><button type="button" class="c-btn is-soft" data-act="retry">Réessayer</button>`
      : `<button type="button" class="c-btn" id="btn-send-invite" data-act="send" ${link.url ? '' : 'disabled'}>${icon('send', 24)}${link.url ? 'Envoyer le lien' : 'Un instant…'}</button>`;
    inviteSheet[opening ? 'open' : 'draw'](`<h2 class="c-title">Inviter ${name}</h2>
      <ul class="c-list">
        ${rowHtml({ lead: plainDisc('checklist'), title: 'Tout est commun', small: ['Préparatifs, programme, budget, contacts et leurs numéros'] })}
        ${rowHtml({ lead: plainDisc('pencil'), title: `${link.name} peut tout modifier`, small: ['Sauf inviter ou supprimer le voyage'] })}
        ${rowHtml({ lead: plainDisc('clock'), title: 'Un lien pour une personne', small: ['Il sert une fois, dans les 7 jours'] })}
      </ul>${action}`, `Inviter ${link.name}`);
  }

  async function send() {
    const { url, name } = link;
    const text = `On prépare ${TripDates.nameOf(getTrip())} ensemble ? Rejoins le voyage sur CapVoyage :`;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({ text, url }); inviteSheet.close(); return; } catch (err) { if (err.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      inviteSheet.close();
      toast(`Lien copié : envoie-le à ${name}`, { type: 'success' });
    } catch {
      askText({ title: 'Copie ce lien', value: url, submit: 'C’est fait', onDone: () => inviteSheet.close() });
    }
  }

  /** Le voyage a changé : ce qui est ouvert suit. */
  function render() {
    if (page.isOpen) drawPage();
    if (card.isOpen) drawCard();
  }

  return { render, open, invite, hide, lineHtml, budgetHintHtml, prepareHintHtml, settingText, peopleHtml, openTraveler, askParts };
}
