import { test } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers.js';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';
const HOME_SCREEN = 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148';
const sleep = ms => new Promise(r => setTimeout(r, ms));

test('TC-PWA-009 : le journal dit quel code un appareil charge, sans donnée personnelle', async (t) => {
  const lines = [];
  const server = await startTestServer({ webLog: line => lines.push(line) });
  t.after(() => server.stop());
  const get = async (path, headers) => {
    const res = await fetch(server.base + path, { headers });
    const body = await res.text();
    await sleep(20); // la ligne est écrite une fois la réponse partie
    return { res, body };
  };

  await get('/?share=SECRET', { 'User-Agent': IPHONE, Authorization: 'Bearer JETON' });
  const { build } = JSON.parse((await get('/api/version', { 'User-Agent': HOME_SCREEN })).body);
  const { res } = await get(`/app.js?v=${build}`, { 'User-Agent': IPHONE });
  await get('/app.js?v=perime%0Aligne-forgee', { 'If-None-Match': res.headers.get('etag'), 'User-Agent': 'Mozilla/5.0 (Linux; Android 14)' });
  await get('/style.css');

  assert.deepEqual(lines, [
    '[web] / v=- 200 en-cache=- iOS 17.5',
    '[web] /api/version v=- 200 en-cache=- iOS 16.7 sans-Safari',
    `[web] /app.js v=${build} 200 en-cache=- iOS 17.5`,
    `[web] /app.js v=- 304 en-cache=${build} Android`
  ]);
});
