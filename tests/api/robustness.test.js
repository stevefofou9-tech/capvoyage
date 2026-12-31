import { test } from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { createServer } from '../../src/server.js';

async function start(options = {}) {
  const { server, dbService } = createServer({ isProduction: false, ...options });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  return { dbService, port: server.address().port, close: () => new Promise(resolve => server.close(resolve)) };
}

// Requête brute, envoyée en plusieurs paquets
function raw(port, parts) {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1');
    const received = [];
    socket.on('data', chunk => received.push(chunk));
    socket.on('end', () => resolve(Buffer.concat(received).toString('utf-8')));
    socket.on('error', reject);
    parts.forEach((part, i) => setTimeout(() => socket.write(part), i * 50));
  });
}

test('un accent coupé entre deux paquets reste intact', async () => {
  const app = await start();
  app.dbService.saveUser({ id: 'u1', email: 'a@example.test', trips: [], createdAt: new Date().toISOString() });
  app.dbService.createSession('u1', 'tok');
  const body = Buffer.from(JSON.stringify({ name: 'Éléonore' }));
  const cut = body.indexOf(0xc3) + 1;
  const head = `POST /api/user/contacts HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer tok\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n`;
  const reply = await raw(app.port, [head, body.subarray(0, cut), body.subarray(cut)]);
  assert.match(reply, /"name":"Éléonore"/);
  await app.close();
});

test('un en-tête Host invalide n’arrête pas le serveur', async () => {
  const app = await start();
  const reply = await raw(app.port, ['GET /health HTTP/1.1\r\nHost: a b\r\nConnection: close\r\n\r\n']);
  assert.match(reply, /^HTTP\/1\.1 200/);
  await app.close();
});

test('un e-mail non envoyé est signalé à l’utilisateur', async () => {
  const app = await start({ emailService: { sendLoginCode: async () => { throw new Error('panne'); } } });
  const res = await fetch(`http://127.0.0.1:${app.port}/api/auth/request-code`, {
    method: 'POST', body: JSON.stringify({ email: 'a@example.test' })
  });
  assert.equal(res.status, 502);
  await app.close();
});
