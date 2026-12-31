import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { HourInput } from '../../src/domain/HourInput.js';
import { PlanView } from '../../src/domain/PlanView.js';
import { ActivityService } from '../../src/domain/ActivityService.js';

const act = (id, time = '', extra = {}) => ({ id, title: id, time, status: 'À planifier', contactIds: [], notes: '', location: '', ...extra });
const trip = () => ({
  country: 'Cameroun', startDate: '2026-11-01', endDate: '2026-11-04', contacts: [{ id: 'c1', name: 'Oncle Paul', archived: true }],
  days: [
    { id: 'day-1', dayNumber: 1, date: '2026-11-01', city: 'Douala', activities: [act('Arrivée', '20h')] },
    { id: 'day-2', dayNumber: 2, date: '2026-11-02', city: 'Douala', activities: [act('libre'), act('repas', '14:30', { contactIds: ['c1', 'inconnu'] }), act('marché', 'Matin'), act('sieste', 'Après-midi'), act('café', '9h'), act('annulée', '10:00', { status: 'Annulé' })] },
    { id: 'day-3', dayNumber: 3, date: '2026-11-03', city: 'Kribi', activities: [act('chutes', '08:00')] },
    { id: 'day-4', dayNumber: 4, date: '2026-11-04', city: 'Kribi', activities: [act('faite', '08:00', { status: 'Effectué' })] }
  ],
  ideas: [act('plage'), act('abandon', '', { status: 'Annulé' })]
});
const shown = (t, date, minutes) => { const v = PlanView.overview(t, date, minutes); return { ...v, days: PlanView.withCities(t, v.days), past: PlanView.withCities(t, v.past) }; };
const names = groups => groups.map(g => [g.date.slice(-2), g.city, g.items.map(i => i.title).join(' ')]);

describe('Programme (TC-CAP-005)', () => {
  test('heures : chiffres reconnus, textes anciens laissés tels quels', () => {
    assert.deepEqual(['14:30', '20h', '9 h 15', 'Matin', '', undefined, '25:00', '20'].map(PlanView.minutesOf), [870, 1200, 555, null, null, null, null, null]);
  });

  test('ordre du jour, ville quand elle change, annulée masquée mais conservée', () => {
    const t = trip();
    const before = JSON.stringify(t);
    const v = shown(t, '2026-10-20');
    assert.deepEqual(names(v.days), [['01', 'Douala', 'Arrivée'], ['02', '', 'marché café repas libre sieste'], ['03', 'Kribi', 'chutes']]);
    assert.deepEqual(names(v.past), [['04', 'Kribi', 'faite']]);
    assert.equal(v.next.title, 'Arrivée');
    assert.deepEqual(v.wishes.map(w => w.title), ['plage']);
    const repas = v.days[1].items[2];
    assert.deepEqual(repas.people, ['Oncle Paul']);
    assert.equal(v.days[1].items[4].time, 'Après-midi');
    assert.equal(JSON.stringify(t), before, 'lire le programme ne le modifie pas');
  });

  test('une seule ville : elle n’est pas répétée', () => {
    const t = trip();
    t.days.forEach(d => { d.city = 'Douala'; });
    assert.ok(shown(t, '2026-10-20').days.every(d => d.city === ''));
  });

  test('pendant le séjour : prochain rendez-vous, minutes restantes, passé replié', () => {
    const t = trip();
    const at = (date, h, m = 0) => shown(t, date, h * 60 + m);
    assert.deepEqual([at('2026-11-02', 7).next.title, at('2026-11-02', 7).inMinutes], ['marché', null]);
    assert.deepEqual([at('2026-11-02', 13, 50).next.title, at('2026-11-02', 13, 50).inMinutes], ['repas', 40]);
    assert.equal(at('2026-11-02', 15).next.title, 'libre');
    assert.deepEqual(names(at('2026-11-02', 15).past)[0], ['01', 'Douala', 'Arrivée']);
    assert.equal(at('2026-11-02', 23).days[0].items.length, 5, 'le jour même reste entier');
    const after = at('2026-12-31', 10);
    assert.deepEqual([after.next, after.days.length, after.past.length], [null, 0, 4]);
  });

  test('envie placée puis remise sans date : tout est conservé', () => {
    const t = trip();
    ActivityService.moveActivity(t, 'plage', 'day-3');
    ActivityService.updateActivity(t, 'plage', { time: '16:00' });
    assert.deepEqual(PlanView.overview(t, '2026-10-20').days[2].items.map(i => i.title), ['chutes', 'plage']);
    ActivityService.unplaceActivity(t, 'plage');
    const back = PlanView.find(t, 'plage');
    assert.deepEqual([back.date, back.time], [null, '16:00']);
    assert.equal(PlanView.find(t, 'absente'), null);
  });

  test('saisie d’une heure au pavé : jamais d’heure impossible', () => {
    const type = keys => HourInput.format([...keys].reduce(HourInput.press, { text: '', fresh: true }).text);
    assert.deepEqual(['9', '14', '143', '1430', '930', '0', '25', '27', '1475', '14309'].map(type), ['09:00', '14:00', '14:30', '14:30', '09:30', '00:00', '02:50', '02:00', '14:50', '14:30']);
    assert.equal(type(''), '');
    assert.equal(type('14<'), '01:00');
    assert.deepEqual(HourInput.press({ text: '1430', fresh: true }, '8'), { text: '8', fresh: false }, 'le premier chiffre remplace');
    assert.deepEqual([HourInput.fromMinutes(570), HourInput.fromMinutes(0), HourInput.fromMinutes(null)], ['0930', '0000', '']);
  });

  test('voyage vide ou incomplet : aucune erreur', () => {
    assert.deepEqual(PlanView.overview({ days: [{ date: '2026-01-01' }] }, '2026-01-01'), { next: null, inMinutes: null, days: [], past: [], wishes: [] });
  });
});
