// Saisie d'une heure au pavé (REQ-8.3) : « 9 » donne 09:00, « 143 » donne 14:30. Une heure impossible ne s'écrit pas.
export class HourInput {
  /** @param {{ text: string, fresh: boolean }} state  fresh : le premier chiffre remplace la valeur affichée */
  static press({ text, fresh }, key) {
    if (key === '<') return { text: text.slice(0, -1), fresh: false };
    if (!/^\d$/.test(key)) return { text, fresh };
    const next = (fresh ? '' : text) + key;
    if (next.length > 4) return { text, fresh: false };
    const fits = (next.length < 2 || Number(next.slice(0, 2)) < 24) && (next.length < 3 || Number(next[2]) < 6);
    if (fits) return { text: next, fresh: false };
    // « 9 » puis « 3 » : 09:3…
    return next.length === 2 && Number(key) < 6 ? { text: `0${next}`, fresh: false } : { text, fresh: false };
  }

  static format(text) {
    if (!text) return '';
    const digits = text.length === 1 ? `0${text}` : text;
    return `${digits.slice(0, 2)}:${digits.slice(2).padEnd(2, '0')}`;
  }

  static fromMinutes(minutes) {
    if (minutes === null || minutes === undefined) return '';
    return String(Math.floor(minutes / 60)).padStart(2, '0') + String(minutes % 60).padStart(2, '0');
  }
}
