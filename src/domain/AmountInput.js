// ==========================================================================
// CAPVOYAGE - SAISIE D'UN MONTANT AU PAVÉ (REQ-5.7)
// Ce que devient le montant à chaque touche. Aucun écran ici.
// Le texte garde la virgule française ; `fresh` : le prochain chiffre remplace l'ancien montant.
// ==========================================================================

const MAX_WHOLE_DIGITS = 9;

export class AmountInput {
  /** Touche : '0' à '9', ',' ou '<' (effacer). Toute autre touche est ignorée. */
  static press({ text = '', fresh = false }, key, decimals = 2) {
    if (key === '<') return { text: text.slice(0, -1), fresh: false };
    if (key === ',') {
      if (decimals === 0) return { text, fresh };
      const base = fresh ? '' : text;
      return { text: base.includes(',') ? base : `${base || '0'},`, fresh: false };
    }
    if (!/^\d$/.test(key)) return { text, fresh };

    const base = fresh ? '' : text;
    const [whole, cents] = base.split(',');
    if (cents !== undefined) return { text: cents.length < decimals ? base + key : base, fresh: false };
    if (whole.length >= MAX_WHOLE_DIGITS) return { text: base, fresh: false };
    return { text: (whole === '0' ? '' : whole) + key, fresh: false };
  }

  /** Changement de devise : les chiffres restent, les centimes disparaissent si la devise n'en a pas. */
  static forDecimals(text, decimals) {
    return decimals === 0 ? text.split(',')[0] : text;
  }

  static valueOf(text) {
    return Number(String(text).replace(',', '.')) || 0;
  }

  static fromNumber(value, decimals) {
    const n = Number(value) || 0;
    if (decimals === 0) return String(Math.round(n));
    return Number.isInteger(n) ? String(n) : n.toFixed(decimals).replace('.', ',');
  }
}
