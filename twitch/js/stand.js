// Standdatei holen und säubern (STAND_FORMAT_3.md). Ab hier arbeitet die Seite nur mit geprüften Werten: Namen nach dem
// Muster, Zahlen als Zahl, Texte als kurzer Text. Einträge mit falschen Typen tragen fehler: true und stehen in keiner Liste.
import { STAND_URL, BEISPIEL_URL, LIVE_MINUTEN, VORAUS_MINUTEN, STAND_MAX_BYTE, STAND_ZEITGRENZE_SEKUNDEN } from './einstellung.js';

const NAME = /^[A-Za-z0-9_]{1,25}$/;
const ZAHLEN = ['platz', 'woche', 'level', 'beruf_stufe', 'baupunkte', 'garten', 'baum', 'kueche', 'laden', 'herz', 'mine', 'rover',
  'ziel_fehlt', 'steine'];
const TEXTE = ['viertel', 'farbe', 'beruf', 'bot', 'ziel', 'parkfigur'];
const JANEIN = ['pool', 'schiff', 'heli', 'teich', 'sport', 'vitrine'];
const STADT_ZAHLEN = ['haeuser', 'plaetze', 'einwohner', 'wahrzeichen', 'wahrzeichen_gesamt', 'rakete_prozent', 'rakete_abschnitt',
  'rakete_abschnitte', 'ziel_schritt', 'ziel_schritte', 'ziel_punkte', 'ziel_grenze', 'bau_teil', 'bau_teile', 'bau_fehlt'];
const STADT_NAMEN = ['ziel_name', 'bau_name', 'ereignis'];

const istZahl = (v) => typeof v === 'number' && Number.isFinite(v);

export const nameOk = (n) => typeof n === 'string' && NAME.test(n);

// Eingabe aus einem Suchfeld oder der Adresse: Leerzeichen am Rand und ein @ davor fallen weg, eine ganze Adresse zählt ab
// dem letzten #.
export function nameAusEingabe(eingabe) {
  const text = String(eingabe ?? '');
  return text.slice(text.lastIndexOf('#') + 1).trim().replace(/^@/, '');
}

function eintragSaeubern(b) {
  const da = (k) => b[k] !== undefined && b[k] !== null;
  const aus = { name: nameOk(b.name) ? b.name : '' };
  aus.fehler = !(ZAHLEN.every((k) => !da(k) || istZahl(b[k])) && TEXTE.every((k) => !da(k) || typeof b[k] === 'string')
    && JANEIN.every((k) => !da(k) || typeof b[k] === 'boolean') && (!da('drache') || typeof b.drache === 'boolean' || istZahl(b.drache))
    && istZahl(b.platz) && b.platz >= 1);
  for (const k of ZAHLEN) aus[k] = istZahl(b[k]) ? Math.max(0, Math.round(b[k])) : 0;
  for (const k of TEXTE) aus[k] = typeof b[k] === 'string' ? b[k].slice(0, 80) : '';
  for (const k of JANEIN) aus[k] = b[k] === true;
  aus.drache = b.drache === true ? 1 : istZahl(b.drache) ? Math.max(0, Math.round(b.drache)) : 0;
  aus.level = Math.max(1, Math.min(100, aus.level));
  return aus;
}

function stadtSaeubern(s) {
  const aus = {};
  if (!s || typeof s !== 'object') return aus;
  for (const k of STADT_ZAHLEN) if (istZahl(s[k]) && s[k] >= 0) aus[k] = Math.round(s[k]);
  for (const k of STADT_NAMEN) if (typeof s[k] === 'string' && s[k].trim() && s[k].length <= 40) aus[k] = s[k];
  if (aus.rakete_prozent !== undefined) aus.rakete_prozent = Math.min(100, aus.rakete_prozent);
  return aus;
}

function saeubern(d) {
  if (!d || typeof d !== 'object' || Array.isArray(d) || d.format !== 3 || !Array.isArray(d.bewohner)) throw new Error('Stand: unbekanntes Format');
  const alle = d.bewohner.filter((b) => b && typeof b === 'object' && !Array.isArray(b)).map(eintragSaeubern);
  const zeit = typeof d.stand === 'string' && /^\d{4}-\d\d-\d\dT/.test(d.stand) ? new Date(d.stand).getTime() : NaN;
  const haeuser = alle.filter((b) => !b.fehler).sort((a, b) => a.platz - b.platz || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  // Für die Suche: Name klein geschrieben, nur ganze Namen. Einträge ohne Namen stehen nicht darin.
  const suche = new Map();
  for (const b of alle) if (b.name && !suche.has(b.name.toLowerCase())) suche.set(b.name.toLowerCase(), b);
  return { zeit: Number.isNaN(zeit) ? null : zeit, live: d.live === true, stadt: stadtSaeubern(d.stadt), haeuser, suche };
}

export const finden = (stand, name) => stand.suche.get(name.toLowerCase()) || null;

// Der Stream läuft nur, wenn der Stand es sagt und jung genug ist. Eine Zeit weit in der Zukunft (Uhr am PC falsch) zählt nicht.
export function streamLaeuft(stand) {
  const alter = (Date.now() - stand.zeit) / 60000;
  return stand.live && stand.zeit !== null && alter < LIVE_MINUTEN && alter > -VORAUS_MINUTEN;
}

// Liest den Text einer Antwort, höchstens max Bytes (Längenangabe vorab, sonst beim Lesen gezählt). Größer: Fehler.
export async function textBegrenzt(antwort, max) {
  const zuGross = () => new Error('Stand: größer als ' + max + ' Byte');
  const laenge = Number(antwort.headers.get('content-length'));
  if (Number.isFinite(laenge) && laenge > max) throw zuGross();
  if (!antwort.body || typeof antwort.body.getReader !== 'function') {
    const roh = await antwort.arrayBuffer();
    if (roh.byteLength > max) throw zuGross();
    return new TextDecoder().decode(roh);
  }
  const leser = antwort.body.getReader();
  const teile = [];
  let summe = 0;
  for (;;) {
    const { done, value } = await leser.read();
    if (done) break;
    summe += value.byteLength;
    if (summe > max) {
      try { await leser.cancel(); } catch (e) { /* egal */ }
      throw zuGross();
    }
    teile.push(value);
  }
  const alles = new Uint8Array(summe);
  let pos = 0;
  for (const t of teile) {
    alles.set(t, pos);
    pos += t.byteLength;
  }
  return new TextDecoder().decode(alles);
}

// Immer genau dieselbe Adresse (die Inhaltsregel erlaubt nur STAND_URL). Die Zeitgrenze gilt für Anfrage und Lesen zusammen.
export async function standLaden() {
  const url = new URLSearchParams(location.search).get('beispiel') === '1' ? BEISPIEL_URL : STAND_URL;
  const abbruch = new AbortController();
  const grenze = setTimeout(() => abbruch.abort(), STAND_ZEITGRENZE_SEKUNDEN * 1000);
  try {
    const antwort = await fetch(url, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer', signal: abbruch.signal });
    if (!antwort.ok) throw new Error('Stand: ' + antwort.status);
    return saeubern(JSON.parse(await textBegrenzt(antwort, STAND_MAX_BYTE)));
  } finally {
    clearTimeout(grenze);
  }
}
