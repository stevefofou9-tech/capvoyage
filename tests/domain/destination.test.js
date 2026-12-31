import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { DestinationRules, SCHENGEN_COUNTRIES } from '../../src/domain/DestinationRules.js';
import { TodoService } from '../../src/domain/TodoService.js';
import { TripService } from '../../src/domain/TripService.js';
import { ReminderService } from '../../src/domain/ReminderService.js';
import { GeographyData, COUNTRIES_CATALOG } from '../../src/domain/GeographyData.js';

// Module 27 : tâches, alertes et pays selon la destination (REQ-1.4, 4.1, 4.3, 4.4, 7.8).
const DEPARTURE = '2027-03-31';
const addDays = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const before = n => addDays(DEPARTURE, -n);

function makeTrip(country, { days = 5, passports = [], todos } = {}) {
  const trip = TripService.createTrip({ country, startDate: DEPARTURE, endDate: addDays(DEPARTURE, days - 1), totalBudget: 800 });
  trip.todos = todos || TodoService.createDefaultTodos(country, { days, passports });
  return trip;
}
const alertsAt = (trip, daysBefore, passports = []) => ReminderService.getPreTripReminders(trip, before(daysBefore), { passports });
const entryAlert = (...a) => alertsAt(...a).find(x => x.id === 'rem-visa');
const vaccineAlert = (...a) => alertsAt(...a).find(x => x.id === 'rem-vaccin');
const textOf = todos => todos.map(t => `${t.title} ${t.notes}`).join(' | ');
const FORBIDDEN = /visa|fièvre|paludisme|moustique|fcfa|cameroun|orange|mtn|trousse/i;

const CAMEROON_TITLES = [
  'Vérifier la validité du passeport (> 6 mois après retour)',
  'Demande et obtention du Visa',
  'Billets d’avion aller-retour',
  'Assurance voyage & assistance rapatriement',
  'Vaccin Fièvre Jaune (carnet jaune obligatoire)',
  'Traitement préventif Paludisme (Malarone/Doxycycline)',
  'Répulsif moustiques zone tropicale 50% DEET',
  'Vêtements légers en coton / lin & tenue de pluie',
  'Adaptateur prises universel & batterie externe (Powerbank)',
  'Cadeaux pour la famille et les amis sur place',
  'Prévoir espèces de réserve (Euros à changer en FCFA)',
  'Informer sa banque du voyage au Cameroun',
  'Acheter carte SIM locale à l’arrivée (Orange ou MTN)'
];
// Liste que l'ancienne version donnait à TOUTES les destinations (sans `key`)
const legacyTodos = () => [...CAMEROON_TITLES, 'Trousse de premiers secours & désinfectant']
  .map((title, i) => ({ id: `old-${i}`, title, category: 'Autre', priority: 'Haute', status: 'À faire', notes: '' }));

describe('Tâches et alertes selon la destination (TC-DEST)', () => {
  test('TC-DEST-001 : le Cameroun garde ses 13 titres et ses alertes', () => {
    const trip = makeTrip('Cameroun', { days: 21 });
    assert.deepEqual(trip.todos.map(t => t.title), CAMEROON_TITLES);
    assert.ok(entryAlert(trip, 12));
    assert.ok(vaccineAlert(trip, 12));
    assert.match(vaccineAlert(trip, 12).title, /obligatoire/);
  });

  test('TC-DEST-002 : pays Schengen → 5 tâches, aucune formalité ni mention étrangère', () => {
    for (const country of ['Espagne', 'Italie', 'Grèce', 'le Portugal', 'Suisse', 'PAYS-BAS']) {
      const trip = makeTrip(country);
      assert.equal(trip.todos.length, 5, country);
      assert.doesNotMatch(textOf(trip.todos), FORBIDDEN, country);
      for (let j = 1; j <= 20; j++) {
        assert.deepEqual(alertsAt(trip, j).filter(a => a.id !== 'rem-last-days'), [], `${country} J-${j}`);
      }
    }
  });

  test('TC-DEST-003 : France → 3 tâches, sans papiers, assurance ni banque', () => {
    const todos = makeTrip('France').todos;
    assert.equal(todos.length, 3);
    assert.doesNotMatch(textOf(todos), /passeport|identité|assurance|banque/i);
    assert.doesNotMatch(textOf(todos), FORBIDDEN);
  });

  test('TC-DEST-004 : États-Unis et Canada → ESTA / AVE avec un passeport français, visa sinon', () => {
    for (const [country, name] of [['États-Unis', 'ESTA'], ['Canada', 'AVE']]) {
      const passports = ['FR'];
      const trip = makeTrip(country, { passports });
      const task = trip.todos.find(t => t.key === 'entree');
      assert.match(task.title, new RegExp(name));
      assert.doesNotMatch(task.title, /visa/i);
      const alert = entryAlert(trip, 12, passports);
      assert.match(alert.title, new RegExp(name));
      assert.doesNotMatch(alert.title + alert.message, /visa/i);

      assert.match(makeTrip(country).todos.find(t => t.key === 'entree').title, /Visa/);
      assert.match(entryAlert(makeTrip(country), 12).title, /Visa/);
    }
  });

  test('TC-DEST-005 : Côte d’Ivoire exige visa et vaccin ; Sénégal conseille le vaccin, sans visa', () => {
    const passports = ['FR'];
    const ci = makeTrip('Côte d’Ivoire', { passports });
    assert.ok(entryAlert(ci, 12, passports));
    assert.ok(vaccineAlert(ci, 12, passports));
    assert.doesNotMatch(textOf(ci.todos), /cameroun|orange|mtn/i);

    const sn = makeTrip('Sénégal', { passports });
    const vaccine = sn.todos.find(t => t.key === 'fievre-jaune');
    assert.equal(vaccine.priority, 'Moyenne');
    assert.doesNotMatch(vaccine.title, /obligatoire/);
    assert.equal(sn.todos.some(t => t.key === 'entree'), false);
    assert.equal(entryAlert(sn, 12, passports), undefined);
    assert.equal(vaccineAlert(sn, 12, passports), undefined);
  });

  test('TC-DEST-006 : au-delà de la durée sans visa, les conditions sont à vérifier', () => {
    const passports = ['FR'];
    for (const [country, max] of [['Japon', 90], ['Sénégal', 90], ['Maroc', 90], ['Chine', 30]]) {
      const ok = makeTrip(country, { days: max, passports });
      assert.equal(ok.todos.some(t => t.key === 'entree'), false, `${country} ${max} j`);
      assert.equal(entryAlert(ok, 10, passports), undefined);
      const over = makeTrip(country, { days: max + 1, passports });
      assert.match(over.todos.find(t => t.key === 'entree').title, /^Vérifier les conditions d’entrée/);
      assert.match(entryAlert(over, 10, passports).title, /Conditions d’entrée/);
    }
    assert.match(makeTrip('États-Unis', { days: 91, passports }).todos.find(t => t.key === 'entree').title, /^Vérifier/);
  });

  test('TC-DEST-007 : pays sans fiche ou absent → visa à prévoir, ou à vérifier avec un passeport français', () => {
    for (const country of ['Thaïlande', '', null, undefined]) {
      const todos = TodoService.createDefaultTodos(country, {});
      assert.match(todos.find(t => t.key === 'entree').title, /Visa/);
      assert.doesNotMatch(textOf(todos), /fièvre jaune|paludisme|fcfa|cameroun/i);
      const fr = TodoService.createDefaultTodos(country, { passports: ['FR'] });
      assert.match(fr.find(t => t.key === 'entree').title, /^Vérifier les conditions d’entrée/);
    }
    assert.doesNotThrow(() => ReminderService.getPreTripReminders({ startDate: DEPARTURE, todos: [] }, before(3)));
    assert.match(TodoService.createDefaultTodos('Irlande', {}).find(t => t.key === 'entree').title, /Visa/);
    assert.equal(TodoService.createDefaultTodos('Irlande', { passports: ['FR'] }).some(t => t.key === 'entree'), false);
  });

  test('TC-DEST-008 : chaque pays du catalogue est couvert, chaque fiche est sourcée et datée', () => {
    assert.equal(SCHENGEN_COUNTRIES.length, 29);
    for (const { name } of COUNTRIES_CATALOG) {
      const rules = DestinationRules.getRules(name, { passports: ['FR'] });
      if (['france', 'schengen'].includes(rules.zone)) continue;
      assert.match(rules.source || '', /^https:\/\/(www\.)?(diplomatie\.gouv\.fr|service-public\.gouv\.fr|canada\.ca)\//, name);
      assert.match(rules.verifiedOn || '', /^\d{4}-\d{2}-\d{2}$/, name);
      assert.ok(!Number.isNaN(Date.parse(rules.verifiedOn)));
    }
  });

  test('TC-DEST-009 : un pays est reconnu quelle que soit la frappe, jamais à partir d’un bout de nom', () => {
    for (const typed of ["Côte d'Ivoire", 'cote d’ivoire', "CÔTE D'IVOIRE", "  Côte  d'Ivoire "]) {
      assert.equal(GeographyData.findCountry(typed)?.code, 'CI', typed);
      assert.equal(GeographyData.getDefaultCurrencyForCountry(typed), 'XOF', typed);
      assert.equal(GeographyData.getTimeZoneForCountry(typed), 'Africa/Abidjan', typed);
      assert.equal(TripService.createTrip({ country: typed, startDate: DEPARTURE, endDate: DEPARTURE }).country, 'Côte d’Ivoire');
    }
    assert.equal(GeographyData.findCountry('Cameroon')?.code, 'CM');
    assert.equal(GeographyData.findCountry("l'Espagne")?.code, 'ES');
    for (const typed of ['Cam', 'Niger', 'a', '', null]) assert.equal(GeographyData.findCountry(typed), null, String(typed));
  });

  test('TC-DEST-010 : ancien voyage en Espagne → plus de fausse alerte, tâches intactes ; Cameroun inchangé', () => {
    const spain = makeTrip('Espagne', { todos: legacyTodos() });
    const snapshot = JSON.stringify(spain.todos);
    assert.equal(entryAlert(spain, 5), undefined);
    assert.equal(vaccineAlert(spain, 5), undefined);
    assert.equal(JSON.stringify(spain.todos), snapshot);
    TodoService.deleteTodo(spain.todos, 'old-4');
    assert.equal(spain.todos.length, 13);

    const cameroon = makeTrip('Cameroun', { todos: legacyTodos() });
    assert.equal(entryAlert(cameroon, 5).todoId, 'old-1');
    assert.equal(vaccineAlert(cameroon, 5).todoId, 'old-4');
  });

  test('TC-DEST-011 : une tâche écrite par l’utilisateur garde son alerte ; une carte bancaire Visa n’en crée pas', () => {
    const trip = makeTrip('Espagne');
    const own = TodoService.addTodo(trip.todos, { title: 'Visa de Marie' });
    const alert = entryAlert(trip, 10);
    assert.equal(alert.todoId, own.id);
    assert.doesNotMatch(alert.title + alert.message, /obligatoire/i);
    TodoService.updateTodoStatus(trip.todos, own.id, 'Fait');
    assert.equal(entryAlert(trip, 10), undefined);

    const vaccine = TodoService.addTodo(trip.todos, { title: 'Rappel fièvre jaune de Paul' });
    assert.equal(vaccineAlert(trip, 10).todoId, vaccine.id);
    assert.doesNotMatch(vaccineAlert(trip, 10).title, /obligatoire/i);

    const other = makeTrip('Espagne');
    TodoService.addTodo(other.todos, { title: 'Activer ma carte Visa' });
    assert.equal(entryAlert(other, 10), undefined);
  });

  test('TC-DEST-012 : seuils des alertes', () => {
    const trip = makeTrip('Cameroun');
    assert.equal(entryAlert(trip, 21), undefined);
    assert.equal(entryAlert(trip, 20).priority, 'warning');
    assert.equal(entryAlert(trip, 8).priority, 'warning');
    assert.equal(entryAlert(trip, 7).priority, 'urgent');
    assert.equal(vaccineAlert(trip, 16), undefined);
    assert.equal(vaccineAlert(trip, 15).priority, 'urgent');
    assert.deepEqual(alertsAt(trip, 0), []);
  });
});

describe('Passeports du profil (TC-PASS-001)', () => {
  test('TC-PASS-001 : la règle la plus favorable s’applique et la liste ne bouge pas', () => {
    const sn = makeTrip('Sénégal');
    const cm = makeTrip('Cameroun');
    const snapshot = JSON.stringify([sn.todos, cm.todos]);
    const need = passports => [!!entryAlert(sn, 10, passports), !!entryAlert(cm, 10, passports)];
    assert.deepEqual(need([]), [true, true]);
    assert.deepEqual(need(['FR']), [false, true]);
    assert.deepEqual(need(['CM']), [true, false]);
    assert.deepEqual(need(['FR', 'CM']), [false, false]);
    assert.equal(JSON.stringify([sn.todos, cm.todos]), snapshot);
    assert.equal(TodoService.createDefaultTodos('Cameroun', { passports: ['CM'] }).length, 12);
    assert.deepEqual(DestinationRules.cleanPassports(['FR', 'XX', 'FR', 4, 'cm']), ['FR', 'CM']);
    assert.deepEqual(DestinationRules.cleanPassports('FR'), []);
  });
});
