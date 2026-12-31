import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { TodoService } from '../../src/domain/TodoService.js';
import { TripService } from '../../src/domain/TripService.js';

// Module 30 : les retours sur la v2.6.
describe('Retours sur la v2.6, domaine (TC-RET)', () => {
  const base = { country: 'Espagne', mainCity: 'Barcelone', startDate: '2027-05-01', endDate: '2027-05-03' };

  test('TC-RET-002 : genres en liste, dans l’ordre des tuiles ; `type` seul encore accepté', () => {
    assert.deepEqual(TripService.createTripFromWizard({ ...base, types: ['sun', 'x', 'city', 'sun'] }).types, ['city', 'sun']);
    assert.deepEqual(TripService.createTripFromWizard({ ...base, type: 'hill' }).types, ['hill']);
    assert.equal(TripService.createTripFromWizard({ ...base, types: [] }).types, undefined);
  });

  test('TC-RET-001 : les cinq genres ensemble, sans doublon, logement par étape', () => {
    const titles = TodoService.createDefaultTodos('Espagne', { types: ['city', 'sun', 'hill', 'family', 'route'] }).map(t => t.title);
    assert.equal(new Set(titles).size, titles.length);
    for (const title of ['Réserver les visites', 'Crème solaire et maillot', 'Chaussures de marche', 'Regarder la météo', 'Cadeaux pour la famille et les proches', 'Réserver le logement de chaque étape']) assert.ok(titles.includes(title), title);
  });

  test('TC-RET-008 : modifier une tâche ; un nom vide est refusé', () => {
    const todos = [{ id: 't', title: 'Billets', notes: 'PDF', dueDate: '2027-04-01', status: 'À faire' }];
    TodoService.updateTodo(todos, 't', { notes: '  ', dueDate: null });
    assert.deepEqual([todos[0].title, todos[0].notes, todos[0].dueDate], ['Billets', '', null]);
    assert.throws(() => TodoService.updateTodo(todos, 't', { title: ' ' }), /obligatoire/);
    assert.throws(() => TodoService.updateTodo(todos, 'absent', { notes: 'x' }), /introuvable/);
  });
});
