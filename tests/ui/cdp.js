// Client CDP minimal (Chrome DevTools Protocol) sans dépendance :
// lance Chrome headless et le pilote via le WebSocket natif de Node (>= 22).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ANSWER_MS = 30000;

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
].filter(Boolean);

export function findChrome() {
  if (typeof WebSocket !== 'function') return null;
  return CANDIDATES.find(p => existsSync(p)) || null;
}

export async function launchBrowser(chromePath) {
  const userDataDir = mkdtempSync(path.join(os.tmpdir(), 'capvoyage-cdp-'));
  const proc = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    ...(process.platform === 'linux' ? ['--no-sandbox'] : []),
    'about:blank'
  ], { stdio: ['ignore', 'ignore', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let buffer = '';
    // Un Chrome resté ouvert retiendrait le processus : la suite ne finirait jamais
    const fail = error => { proc.kill(); reject(error); };
    const timer = setTimeout(() => fail(new Error('Chrome ne répond pas (DevTools)')), 45000);
    proc.stderr.on('data', chunk => {
      buffer += chunk.toString();
      const match = buffer.match(/DevTools listening on (ws:\/\/\S+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.on('exit', code => { clearTimeout(timer); reject(new Error(`Chrome s'est arrêté (code ${code})`)); });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  const listeners = [];
  ws.addEventListener('message', (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result);
    } else if (msg.method) {
      listeners.forEach(fn => fn(msg));
    }
  });

  // Chrome arrêté ou réponse perdue : le test échoue en le disant, au lieu d'attendre sans fin
  const failAll = () => { pending.forEach(p => p.reject(new Error('Chrome a coupé la connexion'))); pending.clear(); };
  ws.addEventListener('close', failAll);

  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Chrome n'a pas répondu en ${ANSWER_MS / 1000} s : ${method} ${String(params.expression || params.url || '').slice(0, 200)}`));
    }, ANSWER_MS);
    const settle = fn => value => { clearTimeout(timer); fn(value); };
    pending.set(id, { resolve: settle(resolve), reject: settle(reject) });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });

  async function newPage() {
    // Une fenêtre par page : dans un onglet caché, les animations se figent et les feuilles ne finissent pas de s'ouvrir
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', newWindow: true });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const errors = [];
    listeners.push((msg) => {
      if (msg.sessionId !== sessionId) return;
      if (msg.method === 'Runtime.exceptionThrown') {
        errors.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        errors.push(msg.params.args.map(a => a.value ?? a.description).join(' '));
      }
    });
    await send('Runtime.enable', {}, sessionId);
    await send('Page.enable', {}, sessionId);
    // Thème clair par défaut : sinon le navigateur suit celui de la machine, et le même test varie de l'une à l'autre
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] }, sessionId);

    const page = {
      errors,
      async evaluate(expression) {
        const res = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessionId);
        if (res.exceptionDetails) {
          throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
        }
        return res.result.value;
      },
      async waitFor(expression, timeoutMs = 10000) {
        const start = Date.now();
        for (;;) {
          // Une évaluation lancée pendant une navigation peut ne jamais répondre : on abandonne après 3 s et on réessaie
          const ok = await Promise.race([
            page.evaluate(`Boolean(${expression})`).catch(() => false),
            new Promise(r => setTimeout(() => r(false), 3000))
          ]);
          if (ok) return true;
          if (Date.now() - start > timeoutMs) throw new Error(`Délai dépassé en attendant : ${expression}`);
          await new Promise(r => setTimeout(r, 100));
        }
      },
      async goto(url) {
        await send('Page.navigate', { url }, sessionId);
        await page.waitFor(`document.readyState === 'complete' && location.href.startsWith(${JSON.stringify(url.split('?')[0])})`);
      },
      // Attend qu'une expression ASYNCHRONE (promesse) devienne vraie
      async until(asyncExpression, timeoutMs = 10000) {
        const start = Date.now();
        for (;;) {
          const ok = await Promise.race([
            page.evaluate(`(async () => Boolean(await (${asyncExpression})))()`).catch(() => false),
            new Promise(r => setTimeout(() => r(false), 3000))
          ]);
          if (ok) return true;
          if (Date.now() - start > timeoutMs) throw new Error(`Délai dépassé en attendant : ${asyncExpression}`);
          await new Promise(r => setTimeout(r, 100));
        }
      },
      async addInitScript(source) {
        await send('Page.addScriptToEvaluateOnNewDocument', { source }, sessionId);
      },
      send: (method, params = {}) => send(method, params, sessionId),
      // Vrai appui au centre de l'élément : le navigateur y voit un geste, contrairement à element.click()
      async tap(selector) {
        // Attend que l'élément soit immobile et au premier plan (feuille qui s'ouvre, message qui passe)
        const point = await page.evaluate(`(async () => {
          let last = '';
          for (const end = performance.now() + 4000; performance.now() < end; await new Promise(r => setTimeout(r, 40))) {
            const el = document.querySelector(${JSON.stringify(selector)});
            if (!el) continue;
            el.scrollIntoView({ block: 'center', behavior: 'instant' });
            const r = el.getBoundingClientRect();
            const p = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            const still = last === JSON.stringify(p);
            last = JSON.stringify(p);
            if (still && el.contains(document.elementFromPoint(p.x, p.y))) return p;
          }
          return null;
        })()`);
        if (!point) throw new Error(`Élément absent ou recouvert : ${selector}`);
        for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 }, sessionId);
      },
      async key(key, code = 0) {
        for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent', { type, key, windowsVirtualKeyCode: code, ...(type === 'keyDown' && key.length === 1 ? { text: key } : {}) }, sessionId);
      },
      async setViewport(width, height, mobile = false) {
        await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile }, sessionId);
      }
    };
    return page;
  }

  async function close() {
    try { await send('Browser.close'); } catch (e) { /* déjà fermé */ }
    ws.close();
    await new Promise(r => setTimeout(r, 300));
    proc.kill();
    try { rmSync(userDataDir, { recursive: true, force: true }); } catch (e) { /* fichiers verrouillés sous Windows */ }
  }

  return { newPage, close };
}

/** Depuis « Mes voyages », ouvre le premier voyage. */
export async function openFirstTrip(page) {
  await page.waitFor(`document.querySelector('#view-app.active') || document.querySelector('#home-view [data-act="open"]')?.offsetParent`);
  await page.evaluate(`document.querySelector('#view-home.active [data-act="open"]')?.click(); true`);
  await page.waitFor(`document.querySelector('#view-app.active') && document.querySelector('#plan-view .c-cover')`);
}
