import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ContactService } from '../../src/domain/ContactService.js';

test('TC-CAP-013 : numéro à appeler et numéro WhatsApp', () => {
  const both = phone => [ContactService.callNumber(phone), ContactService.whatsappNumber(phone)];
  assert.deepEqual(both('+237 6 99 12 34 56'), ['+237699123456', '237699123456']);
  assert.deepEqual(both('00 33 6 12 34 56 78'), ['0033612345678', '33612345678']);
  assert.deepEqual(both('237699123456'), ['237699123456', '237699123456']);
  assert.deepEqual(both('06.12.34.56.78'), ['0612345678', null], 'numéro local : pas de WhatsApp');
  for (const none of ['', null, undefined, 'à demander', '+']) assert.deepEqual(both(none), [null, null]);
});
