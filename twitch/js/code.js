// Persönlicher Code und Schlüssel (MASTER_ENTSCHEIDE B.31). Der Code kommt aus der Adresse hinter # oder aus dem
// Eingabefeld, bleibt im Browser und wird nirgends gespeichert. In der Standdatei steht nur der Schlüssel:
// die ersten 32 Hex-Zeichen (klein) von SHA-256 über den UTF-8-Text "weltraumstadt-seite:<Code>".
// Gleiche Rechnung in Python: werkzeuge/schluessel.py.

export const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const CODE_LAENGE = 10;
export const VORSATZ = 'weltraumstadt-seite:';

// Großbuchstaben, nur Zeichen des Alphabets, höchstens 10. Leerzeichen und Bindestriche fallen weg, ein O wird nicht
// zu 0 geraten (beide gibt es im Alphabet nicht). Ein ganzer Link im Feld zählt ab dem letzten #.
export function codeBereinigen(eingabe) {
  let text = String(eingabe ?? '');
  const raute = text.lastIndexOf('#');
  if (raute >= 0) text = text.slice(raute + 1);
  text = text.replace(/^\s*code\s*=/i, '').toUpperCase();
  let code = '';
  for (const zeichen of text) {
    if (!ALPHABET.includes(zeichen)) continue;
    code += zeichen;
    if (code.length >= CODE_LAENGE) break;
  }
  return code;
}

// Die eingebaute Hash-Funktion gibt es nur in sicherer Umgebung (https, localhost, 127.0.0.1).
export function kannRechnen() {
  return !!(globalThis.crypto && globalThis.crypto.subtle && typeof globalThis.crypto.subtle.digest === 'function');
}

export async function schluessel(code) {
  const daten = new TextEncoder().encode(VORSATZ + code);
  const hash = await globalThis.crypto.subtle.digest('SHA-256', daten);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}
