import http from 'http';
import { promises as fs } from 'fs';
import path from 'path';
import { createHash, randomUUID } from 'crypto';
import { fileURLToPath, pathToFileURL } from 'url';
import { AuthService } from './domain/AuthService.js';
import { TripService } from './domain/TripService.js';
import { DestinationRules } from './domain/DestinationRules.js';
import { summarizeVersion } from './domain/VersionSummary.js';
import { TodoService } from './domain/TodoService.js';
import { TripDates } from './domain/TripDates.js';
import { TripMerge } from './domain/TripMerge.js';
import { Split } from './domain/Split.js';
import { PrepareView } from './domain/PrepareView.js';
import { StorageService } from './domain/StorageService.js';
import { createInitialSeedTrip, DEMO_TRIP_ID } from './seed.js';
import { DbService } from './services/DbService.js';
import { EmailService } from './services/EmailService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');
const UI_DIR = path.join(__dirname, 'ui');
const DOMAIN_DIR = path.join(__dirname, 'domain');

const RATES_URL = 'https://api.frankfurter.dev/v1/latest?base=EUR';
const RATES_CACHE_MS = 6 * 60 * 60 * 1000;
// Époque de purge du cache HTTP des navigateurs (ADR-009) : tant qu'un navigateur n'a pas le cookie
// correspondant, la première page HTML reçue demande la purge de SON cache HTTP (Clear-Site-Data: "cache").
// Cela rattrape les JS/CSS mis en cache par l'ancienne politique `max-age=86400, stale-while-revalidate=604800`.
// À incrémenter seulement en cas de nouvel incident de cache. « cache » ne touche ni localStorage ni cookies.
const CACHE_EPOCH = '2026-10-23';
const CACHE_EPOCH_COOKIE = 'cv_cache';
// Un voyage supprimé se récupère pendant 30 jours (REQ-8.4)
const TRASH_MS = 30 * 24 * 60 * 60 * 1000;
const TRIP_ID = /^[\w-]{8,64}$/;
const INVITE_MS = 7 * 24 * 60 * 60 * 1000;
const INVITE_GONE_MESSAGE = 'Cette invitation n\'est plus valable. Demande un nouveau lien.';
const hashToken = token => createHash('sha256').update(String(token)).digest('hex');
const TRIP_DELETED_MESSAGE = 'Ce voyage a été supprimé';
const SHARE_INACTIVE_MESSAGE = "Ce lien de partage n'est plus actif";

// Types MIME supportés
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};

// Politique de sécurité de contenu (ADR-002) : 'unsafe-inline' requis par les attributs style="" de l'UI
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

// En-têtes de sécurité HTTP de niveau production
function getSecurityHeaders() {
  return {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy': 'geolocation=(), camera=(), microphone=()',
    'Content-Security-Policy': CONTENT_SECURITY_POLICY
  };
}

// Erreur métier portant un code HTTP
class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

// Récupère le body JSON d'une requête avec limitation de taille (protection DoS)
function parseRequestBody(req, maxBytes = 5 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    // Les paquets sont assemblés avant décodage : un caractère accentué peut être coupé entre deux
    const chunks = [];
    let bytes = 0;
    req.on('data', chunk => {
      bytes += chunk.length;
      if (bytes > maxBytes) {
        req.destroy();
        return reject(new HttpError(413, 'Charge utile trop volumineuse (limite : 5 Mo)'));
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf-8');
      if (!body) return resolve({});
      try {
        resolve(JSON.parse(body));
      } catch (err) {
        reject(new HttpError(400, 'Corps de requête JSON invalide : ' + err.message));
      }
    });
    req.on('error', reject);
  });
}

function getBearerToken(req) {
  const authHeader = req.headers.authorization || '';
  return authHeader.replace(/^Bearer\s+/i, '').trim();
}

// Journal des chargements (ADR-009) : quel code un appareil demande, pour diagnostiquer une version bloquée.
// Jamais d'adresse IP, d'e-mail, de jeton ni de paramètre autre que le build.
const LOGGED_PATHS = new Set(['/', '/index.html', '/reset', '/app.js', '/api/version']);
const asBuild = value => (/^[0-9a-f]{10}$/.test(value || '') ? value : '-');

function describeDevice(userAgent = '') {
  const ios = /(?:iPhone|iPad|iPod).*? OS (\d+)[_.](\d+)/.exec(userAgent);
  // Sans « Safari » : appli posée sur l'écran d'accueil, ou navigateur intégré à une autre appli
  if (ios) return `iOS ${ios[1]}.${ios[2]}${/Safari\//.test(userAgent) ? '' : ' sans-Safari'}`;
  return /Android/.test(userAgent) ? 'Android' : 'autre';
}

function describeWebRequest(req, url, status) {
  const cached = /-([0-9a-f]{10})"$/.exec(req.headers['if-none-match'] || '')?.[1];
  return `[web] ${url.pathname} v=${asBuild(url.searchParams.get('v'))} ${status} en-cache=${cached || '-'} ${describeDevice(req.headers['user-agent'])}`;
}

/**
 * Crée le serveur HTTP CapVoyage sans l'écouter (ADR-005).
 * @returns {{ server: http.Server, dbService: DbService }}
 */
export function createServer({
  dbPath = ':memory:',
  isProduction = process.env.NODE_ENV === 'production',
  emailService = new EmailService({ isProduction }),
  dataDir = null,
  allowedOrigin = process.env.ALLOWED_ORIGIN || '*',
  trustFlyClientIp = !!process.env.FLY_APP_NAME,
  ratesFetch = globalThis.fetch,
  now = () => Date.now(),
  uiDir = UI_DIR,
  domainDir = DOMAIN_DIR,
  webLog = isProduction ? line => console.log(line) : null,
  legacyStaticCaching = () => false // tests : rejoue l'ancienne politique de cache pour reproduire l'incident
} = {}) {
  const dbService = new DbService(dbPath);

  // Identifiant de build (ADR-009) : empreinte du contenu des fichiers servis au navigateur.
  // Recalculée seulement si la taille ou la date d'un fichier change.
  let buildCache = { signature: '', build: '' };
  // Les modules d'une page sont demandés ensemble : les appels simultanés partagent le même calcul
  let buildInFlight = null;
  function getBuildId() {
    buildInFlight ||= computeBuildId().finally(() => { buildInFlight = null; });
    return buildInFlight;
  }
  async function computeBuildId() {
    const files = [];
    for (const dir of [uiDir, domainDir]) {
      for (const name of (await fs.readdir(dir)).sort()) {
        const full = path.join(dir, name);
        const st = await fs.stat(full);
        if (st.isFile()) files.push({ full, key: `${path.basename(dir)}/${name}:${st.size}:${Math.floor(st.mtimeMs)}` });
      }
    }
    const signature = files.map(f => f.key).join('|');
    if (signature !== buildCache.signature) {
      const hash = createHash('sha1');
      for (const f of files) hash.update(f.key.split(':')[0]).update(await fs.readFile(f.full));
      buildCache = { signature, build: hash.digest('hex').slice(0, 10) };
    }
    return buildCache.build;
  }

  // Migrations idempotentes au démarrage
  if (dataDir) {
    const stats = dbService.autoMigrateFromJson(dataDir);
    if (stats.migratedUsers > 0 || stats.migratedTrips > 0) {
      console.log(`[CapVoyage DbService] Migration SQLite : ${stats.migratedUsers} utilisateurs, ${stats.migratedTrips} voyages.`);
    }
  }
  dbService.migrateLegacySessions(now());
  dbService.purgeExpiredSessions(now());
  if (!dbService.getTripById(DEMO_TRIP_ID)) {
    const seed = createInitialSeedTrip();
    seed.version = 1;
    TripService.normalizeSharing(seed);
    dbService.saveTrip(seed, null);
  }

  let ratesCache = null;

  function sendJson(res, statusCode, data) {
    res.writeHead(statusCode, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': allowedOrigin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      ...getSecurityHeaders()
    });
    res.end(JSON.stringify(data));
  }

  // IP réelle : Fly-Client-IP sur Fly (non falsifiable par le client), sinon l'adresse du socket.
  // X-Forwarded-For est volontairement ignoré (ADR-002, S4).
  function getClientIp(req) {
    if (trustFlyClientIp && req.headers['fly-client-ip']) {
      return String(req.headers['fly-client-ip']).trim();
    }
    return req.socket.remoteAddress || 'unknown';
  }

  function enforceRateLimit(key, maxAttempts, message) {
    const rl = dbService.checkRateLimit(key, maxAttempts, 15 * 60 * 1000, 15 * 60 * 1000);
    if (!rl.allowed) {
      throw new HttpError(429, `${message} Veuillez patienter ${rl.retryAfterSeconds} secondes.`, { retryAfterSeconds: rl.retryAfterSeconds });
    }
  }

  // Utilisateur de la session courante, ou null (session absente, inconnue ou expirée)
  function getSessionUser(req) {
    return dbService.getSessionUser(getBearerToken(req), now());
  }

  function requireUser(req) {
    const user = getSessionUser(req);
    if (!user) throw new HttpError(401, 'Session invalide ou expirée');
    return user;
  }

  // Charge un voyage depuis la base et vérifie l'accès : son propriétaire (ADR-002), ou un membre invité (ADR-014)
  function loadTrip(user, tripId, { deleted = false, owner = false } = {}) {
    const trip = tripId ? dbService.getTripById(tripId) : null;
    if (!trip) throw new HttpError(404, 'Voyage introuvable');
    if (trip.userId !== user.id) {
      const member = dbService.getMember(trip.id, user.id);
      if (!member) throw new HttpError(403, 'Accès refusé à ce voyage');
      if (member.leftAt) throw new HttpError(403, 'Ce voyage n\'est plus partagé avec toi', { left: true });
      if (owner) throw new HttpError(403, 'Seule la personne qui a créé ce voyage peut faire ça');
    }
    if (trip.deletedAt && !deleted) throw new HttpError(410, TRIP_DELETED_MESSAGE);
    trip.version = trip.version || 1;
    TripService.normalizeSharing(trip);
    return trip;
  }

  const loadOwnedTrip = (user, tripId, options) => loadTrip(user, tripId, { ...options, owner: true });

  /** Le voyage tel que cette personne le reçoit : qui elle est, qui y a accès. Un voyage sans membre reste tel quel. */
  function present(trip, user) {
    const members = dbService.listMembers(trip.id);
    const isOwner = trip.userId === user.id;
    const invited = isOwner ? dbService.listInvited(trip.id, now()) : [];
    if (!members.length && !invited.length) return trip;
    const seen = { ...trip, me: isOwner ? Split.OWNER : members.find(m => m.userId === user.id)?.travelerId, members: [Split.OWNER, ...members.map(m => m.travelerId)], invited };
    if (!isOwner) {
      delete seen.userId;
      delete seen.sharing;
    }
    return seen;
  }

  /** Ce que seul le serveur décide ne vient jamais du téléphone, ni d'une ancienne copie (ADR-002, ADR-014). */
  function saveContent(current, content) {
    const { deletedAt, shareToken, isReadOnly, isDemo, me, members, invited, ...kept } = content;
    const saved = {
      ...kept,
      id: current.id,
      userId: current.userId,
      sharing: current.sharing,
      createdAt: current.createdAt,
      version: current.version + 1,
      updatedAt: new Date(now()).toISOString()
    };
    // Un membre reste toujours nommé, même si une ancienne copie l'ignore
    for (const { travelerId } of dbService.listMembers(current.id)) {
      if (Split.find(saved, travelerId)) continue;
      const known = [Split.OWNER, travelerId].map(id => Split.find(current, id)).filter(t => t && !Split.find(saved, t.id));
      saved.travelers = [...(saved.travelers || []), ...known];
    }
    dbService.archiveTrip(current, 'remplacee');
    dbService.saveTrip(saved, current.userId);
    return saved;
  }

  const inviterName = trip => Split.find(trip, Split.OWNER)?.name || 'Quelqu\'un';

  /** L'invitation d'un lien, si elle vaut encore. */
  function loadInvite(token) {
    const invite = token ? dbService.getInvite(hashToken(token), now()) : null;
    const trip = invite && dbService.getTripById(invite.tripId);
    const traveler = trip && !trip.deletedAt && Split.find(trip, invite.travelerId);
    if (!traveler || traveler.left) throw new HttpError(404, INVITE_GONE_MESSAGE);
    trip.version = trip.version || 1;
    return { trip, traveler };
  }

  function summarizeTrip(t, user) {
    return {
      id: t.id,
      title: t.title,
      name: TripDates.nameOf(t),
      country: t.country,
      startDate: t.startDate,
      endDate: t.endDate,
      totalBudget: t.totalBudget,
      baseCurrency: t.baseCurrency,
      daysCount: (t.days || []).length,
      activitiesCount: (t.days || []).reduce((acc, d) => acc + (d.activities || []).length, 0),
      isActive: t.id === user.currentTripId
    };
  }

  /** Enregistre un voyage neuf pour cette personne. Rien de ce que seul le serveur décide ne vient du téléphone (ADR-002). */
  function createOwnedTrip(user, content) {
    const { sharing, shareToken, deletedAt, isReadOnly, isDemo, me, members, invited, ...kept } = content;
    const created = Date.parse(content.createdAt);
    const trip = {
      ...kept,
      userId: user.id,
      version: 1,
      createdAt: new Date(created <= now() ? created : now()).toISOString(),
      updatedAt: new Date(now()).toISOString()
    };
    TripService.normalizeSharing(trip);
    dbService.saveTrip(trip, user.id);
    AuthService.addTripToUser([user], user.sessionToken, trip.id);
    return trip;
  }

  const ownedTrips = user => (user.trips || []).map(id => dbService.getTripById(id)).filter(t => t && t.userId === user.id);
  const joinedTrips = user => dbService.getSharedTripIds(user.id).map(id => dbService.getTripById(id)).filter(t => t && !t.deletedAt);
  const isRecoverable = trip => now() - Date.parse(trip.deletedAt) < TRASH_MS;

  // Supprimer et récupérer passent par l'historique et par une nouvelle version, comme toute modification
  function saveDeletion(user, trip, deletedAt) {
    const saved = { ...trip, version: trip.version + 1, updatedAt: new Date(now()).toISOString() };
    if (deletedAt) saved.deletedAt = deletedAt;
    else delete saved.deletedAt;
    dbService.archiveTrip(trip, 'remplacee');
    dbService.saveTrip(saved, user.id);
    return saved;
  }

  async function handleApi(req, res, url) {
    const { pathname } = url;

    // --- HEALTH CHECK / PROBES ---
    if ((pathname === '/health' || pathname === '/api/health') && req.method === 'GET') {
      return sendJson(res, 200, {
        status: 'ok',
        uptime: Math.round(process.uptime()),
        environment: isProduction ? 'production' : 'development',
        database: 'sqlite-wal',
        timestamp: new Date().toISOString()
      });
    }

    // --- VERSION DU FRONT (détection de mise à jour, ADR-009) ---
    if (pathname === '/api/version' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...getSecurityHeaders()
      });
      return res.end(JSON.stringify({ build: await getBuildId() }));
    }

    // --- AUTH ---
    if (pathname === '/api/auth/request-code' && req.method === 'POST') {
      enforceRateLimit(`req_code:${getClientIp(req)}`, 5, 'Trop de demandes de code.');
      const { email } = await parseRequestBody(req);
      if (!AuthService.isValidEmail(email)) throw new HttpError(400, 'Adresse email invalide');
      const normEmail = AuthService.normalizeEmail(email);
      enforceRateLimit(`req_code_email:${normEmail}`, 5, 'Trop de demandes de code pour cette adresse.');

      const existing = dbService.getUserByEmail(normEmail);
      const users = existing ? [existing] : [];
      const result = AuthService.requestLoginCode(users, normEmail, { isProduction });
      const user = users[0];
      dbService.saveUser(user);

      try {
        await emailService.sendLoginCode(user.email, user.verificationCode);
      } catch (err) {
        console.error('[EmailService] Erreur transmission e-mail:', err.message);
        throw new HttpError(502, "L'e-mail contenant le code n'a pas pu être envoyé. Réessaie dans quelques minutes.");
      }
      return sendJson(res, 200, result);
    }

    if (pathname === '/api/auth/verify-code' && req.method === 'POST') {
      enforceRateLimit(`verify_code:${getClientIp(req)}`, 10, 'Trop de tentatives de validation.');
      const { email, code } = await parseRequestBody(req);
      const normEmail = AuthService.normalizeEmail(email);
      enforceRateLimit(`verify_email:${normEmail}`, 10, 'Trop de tentatives de validation pour cette adresse.');

      const user = dbService.getUserByEmail(normEmail);
      if (!user) throw new HttpError(400, 'Utilisateur introuvable pour cette adresse email');
      try {
        const result = AuthService.verifyCode([user], normEmail, code);
        dbService.saveUser(user);
        dbService.createSession(user.id, result.token, now());
        return sendJson(res, 200, result);
      } catch (err) {
        dbService.saveUser(user);
        throw new HttpError(400, err.message);
      }
    }

    if (pathname === '/api/auth/me' && req.method === 'GET') {
      const user = requireUser(req);
      return sendJson(res, 200, { success: true, user: { id: user.id, email: user.email, trips: user.trips } });
    }

    if (pathname === '/api/auth/logout' && req.method === 'POST') {
      dbService.deleteSession(getBearerToken(req));
      return sendJson(res, 200, { success: true, message: 'Déconnecté avec succès' });
    }

    // --- MULTI-VOYAGES & CONTACTS ---
    if (pathname === '/api/user/trips' && req.method === 'GET') {
      const user = requireUser(req);
      const owned = ownedTrips(user);
      // `trip` : le voyage entier, pour qu'il s'ouvre sans réseau (REQ-8.5)
      const trips = [...owned.filter(t => !t.deletedAt), ...joinedTrips(user)].map(t => {
        t.version = t.version || 1;
        TripService.normalizeSharing(t);
        return { ...summarizeTrip(t, user), trip: present(t, user) };
      });
      const deleted = owned.filter(t => t.deletedAt && isRecoverable(t)).map(t => ({
        ...summarizeTrip(t, user),
        deletedAt: t.deletedAt,
        daysLeft: Math.ceil((TRASH_MS - (now() - Date.parse(t.deletedAt))) / 86400000)
      }));
      return sendJson(res, 200, { success: true, trips, deleted, currentTripId: user.currentTripId, userEmail: user.email });
    }

    if (pathname === '/api/user/trips/switch' && req.method === 'POST') {
      const user = requireUser(req);
      const { tripId } = await parseRequestBody(req);
      const trip = loadTrip(user, tripId);
      user.currentTripId = trip.id;
      dbService.saveUser(user);
      return sendJson(res, 200, { success: true, trip: present(trip, user), currentTripId: tripId });
    }

    if (pathname === '/api/user/profile' && ['GET', 'PUT'].includes(req.method)) {
      const user = requireUser(req);
      if (req.method === 'PUT') {
        const { passports } = await parseRequestBody(req);
        if (!Array.isArray(passports)) throw new HttpError(400, 'La liste des passeports est attendue');
        user.passports = DestinationRules.cleanPassports(passports);
        dbService.saveUser(user);
      }
      return sendJson(res, 200, { success: true, passports: user.passports || [] });
    }

    if (pathname === '/api/user/contacts') {
      const user = requireUser(req);
      if (req.method === 'GET') {
        return sendJson(res, 200, { success: true, contacts: user.globalContacts || [] });
      }
      if (req.method === 'POST') {
        const contact = await parseRequestBody(req);
        if (!contact || !contact.name || !String(contact.name).trim()) {
          throw new HttpError(400, 'Le nom du contact est obligatoire');
        }
        AuthService.addGlobalContact([user], user.sessionToken, contact);
        dbService.saveUser(user);
        return sendJson(res, 200, { success: true, contacts: user.globalContacts });
      }
    }

    // --- VOYAGES ---
    // Depuis la v2.6, le téléphone crée le voyage et l'envoie par POST /api/trip. Route gardée pour les v2.5 encore ouvertes.
    if (pathname === '/api/wizard/trip' && req.method === 'POST') {
      const user = requireUser(req);
      const payload = await parseRequestBody(req);
      let newTrip;
      try {
        newTrip = TripService.createTripFromWizard(payload);
      } catch (err) {
        throw new HttpError(400, err.message);
      }
      newTrip.todos = PrepareView.withDueDates(
        TodoService.createDefaultTodos(newTrip.country, { days: newTrip.days.length, passports: user.passports, types: newTrip.types }), newTrip.startDate);
      newTrip = createOwnedTrip(user, newTrip);
      if (Array.isArray(payload.initialContacts)) {
        payload.initialContacts
          .filter(c => c && c.name && String(c.name).trim())
          .forEach(c => AuthService.addGlobalContact([user], user.sessionToken, c));
      }
      dbService.saveUser(user);
      return sendJson(res, 200, { success: true, trip: newTrip });
    }

    if (pathname === '/api/trip/sharing' && req.method === 'PUT') {
      const user = requireUser(req);
      const { tripId, enabled, sections, regenerate } = await parseRequestBody(req);
      const trip = loadOwnedTrip(user, tripId || user.currentTripId);
      const sharing = TripService.updateSharing(trip, { enabled, sections, regenerate: !!regenerate });
      dbService.saveTrip(trip, user.id);
      return sendJson(res, 200, { success: true, sharing });
    }

    if (pathname === '/api/trip' && req.method === 'GET') {
      // 1. Lien de partage : vue filtrée en lecture seule (ADR-006)
      const shareToken = url.searchParams.get('share');
      if (shareToken) {
        const trip = dbService.getTripByShareToken(shareToken);
        const sharing = trip ? TripService.normalizeSharing(trip) : null;
        if (!sharing || trip.deletedAt || !sharing.enabled || sharing.token !== shareToken) {
          throw new HttpError(404, SHARE_INACTIVE_MESSAGE);
        }
        return sendJson(res, 200, TripService.buildSharedView(trip));
      }

      // 2. Utilisateur authentifié : voyage courant
      if (getBearerToken(req)) {
        const user = requireUser(req);
        const trip = user.currentTripId ? dbService.getTripById(user.currentTripId) : null;
        const member = trip && dbService.getMember(trip.id, user.id);
        if (!trip || trip.deletedAt || (trip.userId !== user.id && (!member || member.leftAt))) {
          return sendJson(res, 200, { hasTrip: false, message: 'Aucun voyage configuré pour ce compte' });
        }
        trip.version = trip.version || 1;
        TripService.normalizeSharing(trip);
        return sendJson(res, 200, present(trip, user));
      }

      // 3. Visiteur : voyage démo, jamais modifié par l'API (ADR-001, ADR-003)
      const demo = dbService.getTripById(DEMO_TRIP_ID);
      delete demo.sharing;
      delete demo.userId;
      return sendJson(res, 200, { ...demo, isDemo: true });
    }

    // --- SUPPRESSION, RÉCUPÉRABLE PENDANT 30 JOURS (REQ-8.4) ---
    if (pathname === '/api/trip' && req.method === 'DELETE') {
      const user = requireUser(req);
      const { tripId } = (await parseRequestBody(req)) || {};
      const trip = loadOwnedTrip(user, tripId);
      saveDeletion(user, trip, new Date(now()).toISOString());
      if (user.currentTripId === trip.id) {
        const next = ownedTrips(user).filter(t => !t.deletedAt).sort((a, b) => (a.startDate < b.startDate ? 1 : -1))[0];
        user.currentTripId = next ? next.id : null;
        dbService.saveUser(user);
      }
      return sendJson(res, 200, { success: true, currentTripId: user.currentTripId });
    }

    if (pathname === '/api/trip/undelete' && req.method === 'POST') {
      const user = requireUser(req);
      const { tripId } = (await parseRequestBody(req)) || {};
      let trip = loadOwnedTrip(user, tripId, { deleted: true });
      if (trip.deletedAt) {
        if (!isRecoverable(trip)) throw new HttpError(410, 'Ce voyage a été supprimé il y a plus de 30 jours');
        trip = saveDeletion(user, trip, null);
      }
      user.currentTripId = trip.id;
      dbService.saveUser(user);
      return sendJson(res, 200, { success: true, trip: present(trip, user) });
    }

    // --- VOYAGER À PLUSIEURS (ADR-014) ---
    // Du nouveau ? Demandé toutes les 20 s par un voyage partagé ouvert : la réponse courante est minuscule
    if (pathname === '/api/trip/news' && req.method === 'GET') {
      const user = requireUser(req);
      const trip = present(loadTrip(user, url.searchParams.get('tripId')), user);
      const fresh = trip.version === Number(url.searchParams.get('version')) && (trip.members || []).join() === (url.searchParams.get('members') || '');
      return sendJson(res, 200, fresh ? { fresh } : { trip });
    }

    if (pathname === '/api/trip/invite' && req.method === 'POST') {
      const user = requireUser(req);
      enforceRateLimit(`invite:${user.id}`, 30, 'Trop d\'invitations.');
      const { tripId, travelerId } = (await parseRequestBody(req)) || {};
      const trip = loadOwnedTrip(user, tripId);
      const traveler = Split.find(trip, travelerId);
      if (!traveler || traveler.left || travelerId === Split.OWNER) throw new HttpError(400, 'Choisis qui inviter');
      if (dbService.listMembers(trip.id).some(m => m.travelerId === travelerId)) throw new HttpError(400, `${traveler.name} a déjà rejoint le voyage`);
      const token = randomUUID();
      dbService.createInvite({ tokenHash: hashToken(token), tripId: trip.id, travelerId, expiresAt: now() + INVITE_MS });
      return sendJson(res, 200, { success: true, token, trip: present(trip, user) });
    }

    // Ce que montre un lien d'invitation, avant de se connecter : de quoi reconnaître le voyage, rien de plus
    if (pathname === '/api/invite/read' && req.method === 'POST') {
      enforceRateLimit(`invite_read:${getClientIp(req)}`, 40, 'Trop d\'essais.');
      const { token } = (await parseRequestBody(req)) || {};
      const { trip, traveler } = loadInvite(token);
      return sendJson(res, 200, { from: inviterName(trip), to: traveler.name, name: TripDates.nameOf(trip), country: trip.country, startDate: trip.startDate, endDate: trip.endDate });
    }

    if (pathname === '/api/invite/join' && req.method === 'POST') {
      const user = requireUser(req);
      enforceRateLimit(`invite_join:${user.id}`, 40, 'Trop d\'essais.');
      const { token } = (await parseRequestBody(req)) || {};
      const { trip, traveler } = loadInvite(token);
      const member = dbService.getMember(trip.id, user.id);
      if (trip.userId === user.id) throw new HttpError(400, 'C\'est ton voyage : envoie ce lien à la personne invitée.');
      if (!member || member.leftAt) {
        dbService.addMember(trip.id, user.id, traveler.id, now());
        dbService.deleteInvites(trip.id, traveler.id);
      }
      user.currentTripId = trip.id;
      dbService.saveUser(user);
      return sendJson(res, 200, { success: true, trip: present(trip, user) });
    }

    // Quitter un voyage, ou en retirer l'accès à quelqu'un. Ses dépenses restent (REQ-9.7).
    if (pathname === '/api/trip/leave' && req.method === 'POST') {
      const user = requireUser(req);
      const { tripId, travelerId } = (await parseRequestBody(req)) || {};
      if (travelerId) {
        const trip = loadOwnedTrip(user, tripId);
        const member = dbService.listMembers(trip.id).find(m => m.travelerId === travelerId);
        if (member) dbService.endMembership(trip.id, member.userId, now());
        dbService.deleteInvites(trip.id, travelerId);
        return sendJson(res, 200, { success: true, trip: present(trip, user) });
      }
      const trip = loadTrip(user, tripId);
      if (trip.userId === user.id) throw new HttpError(400, 'Ce voyage est le tien : tu peux le supprimer.');
      dbService.endMembership(trip.id, user.id, now());
      if (user.currentTripId === trip.id) {
        user.currentTripId = null;
        dbService.saveUser(user);
      }
      return sendJson(res, 200, { success: true });
    }

    if (pathname === '/api/trip' && req.method === 'POST') {
      const user = requireUser(req);
      const body = await parseRequestBody(req);
      const incoming = body && body.trip;
      if (!incoming) throw new HttpError(400, 'Corps attendu : { trip, baseVersion }');
      try {
        StorageService.validateTripSchema(incoming);
      } catch (err) {
        throw new HttpError(400, err.message);
      }

      // Voyage créé sur le téléphone, parfois sans réseau (REQ-8.7). Version de base 0 : jamais enregistré ici.
      if (body.baseVersion === 0 && !dbService.getTripById(incoming.id)) {
        if (!TRIP_ID.test(incoming.id)) throw new HttpError(400, 'Identifiant de voyage invalide');
        const trip = createOwnedTrip(user, incoming);
        dbService.saveUser(user);
        return sendJson(res, 200, { success: true, trip });
      }

      const current = loadTrip(user, incoming.id, { deleted: true });
      if (current.deletedAt) {
        // Un autre appareil modifiait encore ce voyage : sa copie est gardée avec les versions précédentes
        dbService.archiveTrip({ ...incoming, id: current.id, userId: current.userId }, 'refusee');
        throw new HttpError(410, TRIP_DELETED_MESSAGE);
      }
      // Même envoi répété après une réponse perdue : ce téléphone est le seul à avoir écrit la version 1
      const baseVersion = body.baseVersion === 0 ? 1 : body.baseVersion;
      if (baseVersion !== current.version) {
        // La copie reçue est conservée : ni un mauvais choix sur l'appareil, ni une fusion ne la détruit
        dbService.archiveTrip({ ...incoming, id: current.id, userId: current.userId }, 'refusee');
        // Voyage partagé : les deux copies se fusionnent. Un ancien client ne saurait pas reprendre le résultat (ADR-014)
        const base = body.merge && dbService.listMembers(current.id).length ? dbService.getTripVersion(current.id, baseVersion) : null;
        if (base) {
          const saved = saveContent(current, TripMerge.merge(base, current, incoming));
          return sendJson(res, 200, { success: true, merged: true, trip: present(saved, user) });
        }
        throw new HttpError(409, 'Le voyage a été modifié ailleurs (conflit de version)', { trip: present(current, user) });
      }

      return sendJson(res, 200, { success: true, trip: present(saveContent(current, incoming), user) });
    }

    // --- VERSIONS PRÉCÉDENTES (propriétaire et membres) ---
    if (pathname === '/api/trip/history' && req.method === 'GET') {
      const user = requireUser(req);
      const trip = loadTrip(user, url.searchParams.get('tripId') || user.currentTripId);
      const versions = dbService.listTripHistory(trip.id)
        .map(v => ({ id: v.id, kind: v.kind, savedAt: v.savedAt, summary: summarizeVersion(v.trip) }));
      return sendJson(res, 200, { versions });
    }

    if (pathname === '/api/trip/restore' && req.method === 'POST') {
      const user = requireUser(req);
      const { tripId, historyId } = (await parseRequestBody(req)) || {};
      const current = loadTrip(user, tripId);
      const old = dbService.getTripHistoryEntry(current.id, Number(historyId));
      if (!old) throw new HttpError(404, 'Version introuvable');
      return sendJson(res, 200, { success: true, trip: present(saveContent(current, old), user) });
    }

    // --- TAUX DE CHANGE (proxy serveur, cache 6 h) ---
    if (pathname === '/api/rates' && req.method === 'GET') {
      if (!ratesCache || now() - ratesCache.fetchedAt > RATES_CACHE_MS) {
        try {
          const upstream = await ratesFetch(RATES_URL);
          if (!upstream.ok) throw new Error(`HTTP ${upstream.status}`);
          const data = await upstream.json();
          ratesCache = { fetchedAt: now(), data: { base: data.base || 'EUR', date: data.date, rates: data.rates || {} } };
        } catch (err) {
          throw new HttpError(503, `Taux de change indisponibles : ${err.message}`);
        }
      }
      return sendJson(res, 200, ratesCache.data);
    }

    return null;
  }

  async function serveStatic(req, res, pathname) {
    let filePath;
    if (pathname.startsWith('/domain/')) {
      filePath = path.join(domainDir, pathname.replace('/domain/', ''));
      if (!filePath.startsWith(domainDir)) throw new HttpError(403, 'Accès refusé');
    } else {
      // /reset : page de secours « Actualiser CapVoyage » (ADR-009)
      const target = pathname === '/' ? 'index.html' : (pathname === '/reset' ? 'reset.html' : pathname);
      filePath = path.join(uiDir, target);
      if (!filePath.startsWith(uiDir)) throw new HttpError(403, 'Accès refusé');
    }

    try {
      let fileStat = await fs.stat(filePath);
      if (fileStat.isDirectory()) {
        filePath = path.join(filePath, 'index.html');
        fileStat = await fs.stat(filePath);
      }
      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      // Les fichiers ne sont pas fingerprintés (app.js, style.css...) : un max-age
      // figerait une version cassée chez l'utilisateur. On impose la revalidation
      // à chaque requête, rendue peu coûteuse par l'ETag (réponse 304 sans corps).
      // Les pages HTML référencent app.js, style.css et reset.js avec l'identifiant de build (?v=...) :
      // une version publiée a toujours une URL neuve, que le navigateur ne peut pas avoir en cache.
      const versionAssets = ext === '.html' && !legacyStaticCaching();
      // Les modules importés portent eux aussi le build : sans cela, un nouvel app.js pouvait
      // tourner avec d'anciens modules restés en cache (iOS restaure un onglet sans revalider).
      const versionImports = ext === '.js' && !legacyStaticCaching();
      const build = versionAssets || versionImports ? await getBuildId() : null;
      const etag = `W/"${fileStat.size.toString(16)}-${Math.floor(fileStat.mtimeMs).toString(16)}${build ? `-${build}` : ''}"`;
      const cacheHeaders = {
        // La page n'est jamais stockée : c'est elle qui désigne la version à charger
        'Cache-Control': versionAssets ? 'no-store' : 'no-cache',
        'ETag': etag,
        ...getSecurityHeaders()
      };

      // Purge du cache HTTP du navigateur (ADR-009) : une fois par navigateur (cookie d'époque),
      // et à chaque visite de /reset. Jamais de directive « storage » : le localStorage est conservé.
      let clearCache = false;
      // Polices : le nom du fichier porte la version (fonts/LICENCES.md), un cache long est donc sans risque.
      if (ext === '.woff2') cacheHeaders['Cache-Control'] = 'public, max-age=31536000, immutable';
      if (legacyStaticCaching()) {
        if (ext === '.js' || ext === '.css') cacheHeaders['Cache-Control'] = 'public, max-age=86400, stale-while-revalidate=604800';
      } else if (ext === '.html') {
        const cookies = req.headers.cookie || '';
        const hasEpoch = cookies.split(/;\s*/).includes(`${CACHE_EPOCH_COOKIE}=${CACHE_EPOCH}`);
        if (pathname === '/reset' || !hasEpoch) {
          clearCache = true;
          cacheHeaders['Clear-Site-Data'] = '"cache"';
          cacheHeaders['Set-Cookie'] = `${CACHE_EPOCH_COOKIE}=${CACHE_EPOCH}; Max-Age=31536000; Path=/; SameSite=Lax; HttpOnly${isProduction ? '; Secure' : ''}`;
        }
      }

      if (!clearCache && req.headers['if-none-match'] === etag) {
        res.writeHead(304, cacheHeaders);
        return res.end();
      }

      let content = await fs.readFile(filePath);
      if (versionAssets) {
        content = Buffer.from(content.toString('utf-8').replace(/(href|src)="(style\.css|app\.js|reset\.js)"/g, `$1="$2?v=${build}"`), 'utf-8');
      }
      if (versionImports) {
        content = Buffer.from(content.toString('utf-8').replace(/(\bfrom\s*|\bimport\s*\(?\s*)(['"])(\.{1,2}\/[^'"?]+\.js)\2/g, `$1$2$3?v=${build}$2`), 'utf-8');
      }
      res.writeHead(200, { 'Content-Type': contentType, ...cacheHeaders });
      return res.end(content);
    } catch (err) {
      if (err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...getSecurityHeaders() });
        return res.end('Page ou fichier introuvable');
      }
      throw err;
    }
  }

  const server = http.createServer(async (req, res) => {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': allowedOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        ...getSecurityHeaders()
      });
      return res.end();
    }

    try {
      // Seuls le chemin et la requête servent : l'en-tête Host, fourni par le client, n'est pas utilisé
      let url;
      try {
        url = new URL(`http://localhost${req.url}`);
      } catch (err) {
        throw new HttpError(400, 'Adresse de requête invalide');
      }
      if (webLog && req.method === 'GET' && LOGGED_PATHS.has(url.pathname)) {
        res.on('finish', () => webLog(describeWebRequest(req, url, res.statusCode)));
      }
      if (url.pathname === '/health' || url.pathname.startsWith('/api/')) {
        const handled = await handleApi(req, res, url);
        if (handled === null) sendJson(res, 404, { error: 'Route introuvable' });
        return;
      }
      await serveStatic(req, res, url.pathname);
    } catch (error) {
      if (error instanceof HttpError) {
        return sendJson(res, error.status, { error: error.message, ...error.extra });
      }
      console.error('[CapVoyage Serveur] Erreur non gérée :', error);
      return sendJson(res, 500, { error: 'Erreur interne du serveur' });
    }
  });

  server.on('close', () => {
    try { dbService.close(); } catch (err) {}
  });

  return { server, dbService };
}

// Démarrage uniquement si le fichier est exécuté directement (`node src/server.js`)
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const PORT = process.env.PORT || 3000;
  const DB_PATH = process.env.DATABASE_PATH || path.join(DEFAULT_DATA_DIR, 'capvoyage.db');
  const { server } = createServer({ dbPath: DB_PATH, dataDir: DEFAULT_DATA_DIR });

  server.listen(PORT, () => {
    console.log(`=======================================================`);
    console.log(`🧭 CapVoyage démarré sur : http://localhost:${PORT}`);
    console.log(`📦 Base de données : SQLite WAL (${DB_PATH})`);
    console.log(`=======================================================`);
  });

  // Arrêt propre du serveur (Graceful Shutdown)
  const gracefulShutdown = (signal) => {
    console.log(`\n[CapVoyage] Signal ${signal} reçu, arrêt propre du serveur...`);
    server.close(() => process.exit(0));
  };
  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));
}
