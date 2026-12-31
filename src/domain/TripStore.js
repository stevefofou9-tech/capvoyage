// ==========================================================================
// CAPVOYAGE - VOYAGES GARDÉS SUR L'APPAREIL (REQ-8.5)
// Un voyage par identifiant : tous se lisent et se modifient sans réseau.
// Module pur : le stockage est injecté (testable sous Node).
// ==========================================================================

export class TripStore {
  /**
   * @param {object} deps
   * @param {{ getItem, setItem, removeItem }} deps.storage
   * @param {string} deps.key        où ranger la collection
   * @param {string} deps.legacyKey  ancien rangement à un seul voyage, repris une fois puis retiré
   */
  constructor({ storage, key, legacyKey }) {
    this.storage = storage;
    this.key = key;
    const saved = this.#read(key);
    this.trips = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    const old = this.#read(legacyKey);
    if (old?.id && !this.trips[old.id]) this.trips[old.id] = old;
    // L'ancien rangement n'est retiré qu'une fois le nouveau écrit
    if (storage.getItem(legacyKey) !== null && this.#write()) storage.removeItem(legacyKey);
  }

  #read(key) {
    try { return JSON.parse(this.storage.getItem(key)); } catch { return null; }
  }

  /** false : stockage plein ou refusé. Le voyage reste en mémoire. */
  #write() {
    try {
      this.storage.setItem(this.key, JSON.stringify(this.trips));
      return true;
    } catch { return false; }
  }

  list() { return Object.values(this.trips); }

  get(id) { return this.trips[id] || null; }

  put(trip) {
    this.trips[trip.id] = trip;
    return this.#write();
  }

  remove(id) {
    delete this.trips[id];
    return this.#write();
  }

  /**
   * Remplace tout par la liste du serveur, sauf les voyages modifiés ici et pas encore envoyés.
   * @param {object[]} trips
   * @param {(id: string) => boolean} isWaiting
   */
  replace(trips, isWaiting) {
    const next = {};
    for (const trip of trips) next[trip.id] = isWaiting(trip.id) && this.trips[trip.id] ? this.trips[trip.id] : trip;
    for (const trip of this.list()) if (!next[trip.id] && isWaiting(trip.id)) next[trip.id] = trip;
    this.trips = next;
    return this.#write();
  }

  clear() {
    this.trips = {};
    this.storage.removeItem(this.key);
  }
}
