// Zuschauer-Seite der Twitch-Stadt: Code aus der Adresse oder dem Feld, Schlüssel im Browser rechnen, genau diesen
// einen Eintrag der Standdatei zeigen (MASTER_ENTSCHEIDE B.31, B.33). Kein Name: die Standdatei hat kein Feld dafür, und
// die Seite liest auch keines. Werte aus der Standdatei kommen nur als Text ins Bild (textContent), nie als HTML.
// W2 (B.33): Steht der Code noch nicht im Stand, schaut die Seite jede Minute neu nach (höchstens 15 Minuten, nur
// sichtbar); ohne WebGL bleibt die Karte mit eigenem Satz; Standdateien über 5 MB und Einträge mit falschen Typen werden
// abgelehnt.
import { STAND_URL, BEISPIEL_URL, TAKT_MINUTEN, ALT_STUNDEN, NEU_HOLEN_MINUTEN, NACHSEHEN_SEKUNDEN, NACHSEHEN_MINUTEN,
  STAND_MAX_BYTE, STAND_ZEITGRENZE_SEKUNDEN } from './einstellung.js';
import { MODELL_ORDNER as MODELLE, STUFEN_MAX, BOTS } from './konfig.js';
import { codeBereinigen, kannRechnen, schluessel } from './code.js';
import { ladeJson, hausTeile, grundTeile } from './montage.js';

const TEXT = {
  laedt: 'Stand wird geladen',
  ohneCode: 'Schreib im Stream SEITE in den Chat. Kapitän Bruno antwortet dir mit deinem Link.',
  unbekannt: 'Diesen Code kennt die Seite noch nicht oder nicht mehr. Ist dein Link ganz neu, erscheint dein Haus in einigen Minuten. Die Seite schaut jede Minute neu nach.',
  nachsehenEnde: 'Noch nichts gefunden. Schreib im Stream SEITE, dann antwortet Bruno mit deinem Link.',
  nichtErreichbar: 'Der Stand ist gerade nicht erreichbar. Bitte später noch einmal.',
  keinRechnen: 'Dein Browser kann den Code hier nicht prüfen. Öffne den Link aus dem Chat bitte in einem aktuellen Browser.',
  hausLaedt: 'Haus wird geladen',
  hausFehler: 'Das Haus konnte nicht geladen werden. Bitte später noch einmal.',
  ohne3d: 'Dein Browser kann das Haus nicht in 3D zeigen. Die Werte stehen unten.',
};
// Felder eines Eintrags und ihr Typ (STAND_FORMAT_TWITCH.md). Fehlt ein Feld oder ist es null, gilt es als 0, nein, leer.
const ZAHL_FELDER = ['platz', 'level', 'beruf_stufe', 'baupunkte', 'garten', 'baum', 'kueche', 'laden', 'herz', 'mine',
  'rover', 'ziel_fehlt', 'steine'];
const TEXT_FELDER = ['viertel', 'farbe', 'beruf', 'bot', 'ziel', 'parkfigur'];
const JANEIN_FELDER = ['pool', 'schiff', 'heli', 'teich', 'sport', 'vitrine'];
// Chatwörter in den eigenen Sätzen fett (nur für die festen Sätze oben, nie für Werte aus der Standdatei)
const CHATWORT = /(SEITE|HAUS)/;

window.__fehler = window.__fehler || [];
const $ = (s) => document.querySelector(s);

let stand = null;
let standGeholt = 0;      // Date.now() beim letzten erfolgreichen Laden
let standLaeuft = null;   // laufende Anfrage (Promise) oder null
let ansicht = null;
let ansichtLaedt = null;
let lauf = 0;
let nachsehen = null;     // läuft: { lauf, key, opt, start, timer, holt }
let nachsehenRest = null; // nach 15 Minuten ohne Treffer: { lauf, key, opt } für den Knopf „Jetzt neu nachsehen“
let webgl = null;         // kann der Browser WebGL (einmal geprüft)

function zahl(wert) {
  const n = Number(wert);
  return Number.isFinite(n) ? Math.round(n).toLocaleString('de-DE') : '0';
}
const ganz = (wert) => (Number.isFinite(Number(wert)) ? Math.round(Number(wert)) : 0);
const farbeOk = (f) => (typeof f === 'string' && /^#[0-9a-f]{6}$/i.test(f) ? f : '#c9a24a');

function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text !== undefined) e.textContent = String(text);
  return e;
}

function satzSetzen(knoten, text) {
  knoten.replaceChildren();
  String(text).split(CHATWORT).forEach((teil, i) => {
    if (!teil) return;
    knoten.append(i % 2 ? el('b', '', teil) : document.createTextNode(teil));
  });
}

function zustandSetzen(zustand, satz) {
  const hinweis = $('#hinweis');
  if (satz) satzSetzen(hinweis, satz);
  else hinweis.replaceChildren();
  hinweis.hidden = !satz;
  document.documentElement.dataset.zustand = zustand;
}

function hausAusblenden() {
  $('#karte').hidden = true;
  $('#bereich-3d').hidden = true;
}

// ---------------------------------------------------------------- Standdatei

function istBeispiel() {
  return new URLSearchParams(location.search).get('beispiel') === '1';
}

function gueltig(d) {
  return !!d && typeof d === 'object' && !Array.isArray(d) && d.format === 2 && Array.isArray(d.bewohner);
}

// Liest den Text einer Antwort, höchstens max Bytes (Längenangabe vorab, sonst beim Lesen gezählt). Größer: Fehler.
export async function textBegrenzt(antwort, max) {
  const zuGross = () => new Error('Stand: größer als ' + max + ' Byte');
  const laenge = Number(antwort.headers.get('content-length'));
  if (Number.isFinite(laenge) && laenge > max) {
    try { if (antwort.body) await antwort.body.cancel(); } catch (e) { /* egal */ }
    throw zuGross();
  }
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

// Immer genau dieselbe Adresse (die Inhaltsregel erlaubt nur STAND_URL; nichts wird angehängt). Die Zeitgrenze gilt für
// Anfrage und Lesen zusammen: eine hängende Anfrage hielte sonst alle weiteren auf (standHolen teilt sie).
async function standLaden() {
  const url = istBeispiel() ? BEISPIEL_URL : STAND_URL;
  const abbruch = new AbortController();
  const grenze = setTimeout(() => abbruch.abort(), STAND_ZEITGRENZE_SEKUNDEN * 1000);
  try {
    const antwort = await fetch(url, { cache: 'no-cache', credentials: 'omit', referrerPolicy: 'no-referrer',
      signal: abbruch.signal });
    if (!antwort.ok) throw new Error('Stand: ' + antwort.status);
    const daten = JSON.parse(await textBegrenzt(antwort, STAND_MAX_BYTE));
    if (!gueltig(daten)) throw new Error('Stand: unbekanntes Format');
    return daten;
  } finally {
    clearTimeout(grenze);
  }
}

const standVeraltet = () => !stand || Date.now() - standGeholt > NEU_HOLEN_MINUTEN * 60 * 1000;

// Holt den Stand, wenn noch keiner da ist oder er länger als NEU_HOLEN_MINUTEN im Browser liegt (erzwingen: immer,
// solange der Code noch nicht im Stand steht). Scheitert das Neuholen, gilt der alte Stand weiter (dann wird beim nächsten Mal
// wieder versucht). Gleichzeitige Aufrufe teilen sich eine Anfrage.
function standHolen(erzwingen = false) {
  if (!erzwingen && !standVeraltet()) return Promise.resolve(stand);
  if (!standLaeuft) {
    standLaeuft = standLaden().then((daten) => {
      stand = daten;
      standGeholt = Date.now();
      standZeigen();
    }, (e) => {
      window.__fehler_stand = String(e && e.message ? e.message : e);
    }).then(() => {
      standLaeuft = null;
      return stand;
    });
  }
  return standLaeuft;
}

function standZeigen() {
  const s = stand.stadt && typeof stand.stadt === 'object' ? stand.stadt : {};
  const stadt = $('#stadt');
  stadt.replaceChildren();
  if (s.einwohner !== undefined) {
    const chip = el('span');
    chip.append(el('b', '', zahl(s.einwohner)), document.createTextNode(' Einwohner'));
    stadt.append(chip);
  }
  if (s.wahrzeichen !== undefined) {
    const chip = el('span');
    chip.append(document.createTextNode('Wahrzeichen '), el('b', '', zahl(s.wahrzeichen)),
      document.createTextNode(' von ' + zahl(s.wahrzeichen_gesamt !== undefined ? s.wahrzeichen_gesamt : 20)));
    stadt.append(chip);
  }
  stadt.hidden = !stadt.childElementCount;
  if (s.rakete_prozent !== undefined) {
    const p = Math.max(0, Math.min(100, ganz(s.rakete_prozent)));
    $('#rakete-wert').textContent = p + ' %';
    $('#rakete-balken').style.width = p + '%';
    $('#rakete').hidden = false;
  } else {
    $('#rakete').hidden = true;
  }
  const zeit = $('#zeit');
  const kein = $('#kein-stream');
  const d = typeof stand.stand === 'string' ? new Date(stand.stand) : null;
  if (d && !Number.isNaN(d.getTime())) {
    const zwei = (n) => String(n).padStart(2, '0');
    zeit.textContent = `Stand: ${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}., ${zwei(d.getHours())}:${zwei(d.getMinutes())} Uhr. `
      + `Im Stream kommt alle ${TAKT_MINUTEN} Minuten ein neuer Stand.`;
    zeit.hidden = false;
    kein.hidden = !(Date.now() - d.getTime() > ALT_STUNDEN * 3600 * 1000);
  } else {
    zeit.hidden = true;
    kein.hidden = true;
  }
}

function standVerbergen() {
  $('#stadt').hidden = true;
  $('#rakete').hidden = true;
  $('#zeit').hidden = true;
  $('#kein-stream').hidden = true;
}

// ---------------------------------------------------------------- Code

function codeAusAdresse() {
  let h = location.hash.slice(1);
  try { h = decodeURIComponent(h); } catch (e) { /* roh lassen */ }
  if (!h.includes('=')) return { code: h, nacht: false, blick: '' };
  const w = new URLSearchParams(h);
  return { code: w.get('code') || '', nacht: w.get('nacht') === '1', blick: w.get('blick') === 'garten' ? 'garten' : '' };
}

function eintragSuchen(key) {
  return stand.bewohner.find((x) => x && typeof x === 'object' && !Array.isArray(x) && x.schluessel === key);
}

// Stimmen die Typen der Felder (Format 2)? Sonst zeigt die Seite den Satz „Haus konnte nicht geladen werden“.
function eintragOk(b) {
  const da = (k) => b[k] !== undefined && b[k] !== null;
  const zahl = (v) => typeof v === 'number' && Number.isFinite(v);
  return ZAHL_FELDER.every((k) => !da(k) || zahl(b[k]))
    && TEXT_FELDER.every((k) => !da(k) || typeof b[k] === 'string')
    && JANEIN_FELDER.every((k) => !da(k) || typeof b[k] === 'boolean')
    && (!da('drache') || typeof b.drache === 'boolean' || zahl(b.drache));
}

function eintragZeigen(b, opt, meinLauf) {
  if (!eintragOk(b)) {
    hausAusblenden();
    zustandSetzen('eintrag_fehler', TEXT.hausFehler);
    return;
  }
  zustandSetzen('gefunden', '');
  karteZeigen(b);
  hausZeigen(b, opt, meinLauf);
}

// ---------------------------------------------------------------- Nachsehen (Code noch nicht im Stand, B.33)

function nachsehenStoppen() {
  if (nachsehen) clearTimeout(nachsehen.timer);
  nachsehen = null;
  nachsehenRest = null;
  $('#neu-nachsehen').hidden = true;
}

function nachsehenStarten(key, opt, meinLauf) {
  nachsehenStoppen();
  nachsehen = { lauf: meinLauf, key, opt, start: Date.now(), timer: 0, holt: false };
  nachsehenPlanen();
}

// Nächster Blick in NACHSEHEN_SEKUNDEN; im Hintergrund keiner (beim Zurückkommen sofort, siehe start()).
function nachsehenPlanen() {
  const n = nachsehen;
  if (!n) return;
  clearTimeout(n.timer);
  n.timer = document.hidden ? 0 : setTimeout(nachsehenJetzt, NACHSEHEN_SEKUNDEN * 1000);
}

async function nachsehenJetzt() {
  const n = nachsehen;
  if (!n || n.holt) return;
  clearTimeout(n.timer);
  n.timer = 0;
  if (n.lauf !== lauf) {
    nachsehen = null;
    return;
  }
  if (document.hidden) return;
  n.holt = true;
  await standHolen(true);
  n.holt = false;
  if (nachsehen !== n || n.lauf !== lauf) return;
  const b = stand ? eintragSuchen(n.key) : null;
  if (b) {
    nachsehen = null;
    eintragZeigen(b, n.opt, n.lauf);
    return;
  }
  if (Date.now() - n.start >= NACHSEHEN_MINUTEN * 60 * 1000) {
    nachsehen = null;
    nachsehenRest = { lauf: n.lauf, key: n.key, opt: n.opt };
    zustandSetzen('nachsehen_ende', TEXT.nachsehenEnde);
    $('#neu-nachsehen').hidden = false;
    return;
  }
  nachsehenPlanen();
}

// Knopf „Jetzt neu nachsehen“: sofort einmal, dann weitere NACHSEHEN_MINUTEN im Takt.
function nachsehenNeu() {
  const r = nachsehenRest;
  if (!r || r.lauf !== lauf) return;
  zustandSetzen('unbekannt', TEXT.unbekannt);
  nachsehenStarten(r.key, r.opt, r.lauf);
  nachsehenJetzt();
}

async function codeZeigen(roh, opt = {}) {
  const meinLauf = ++lauf;
  // Stand der letzte Code noch nicht im Stand (Nachsehen läuft oder ist zu Ende), gilt die Sperre NEU_HOLEN_MINUTEN
  // nicht. Läuft gerade eine Anfrage (Doppelklick), wartet auch dieser Aufruf auf sie.
  const neuHolen = !!(nachsehen || nachsehenRest || standLaeuft);
  nachsehenStoppen();
  const code = codeBereinigen(roh);
  $('#code').value = code;
  if (neuHolen || standVeraltet()) {
    if (!stand) zustandSetzen('laedt', TEXT.laedt);
    await standHolen(neuHolen);
    if (meinLauf !== lauf) return;
  }
  if (!stand) {
    hausAusblenden();
    standVerbergen();
    zustandSetzen('nicht_erreichbar', TEXT.nichtErreichbar);
    return;
  }
  if (!code) {
    hausAusblenden();
    zustandSetzen('ohne_code', TEXT.ohneCode);
    return;
  }
  if (!kannRechnen()) {
    hausAusblenden();
    zustandSetzen('kein_rechnen', TEXT.keinRechnen);
    return;
  }
  let key = '';
  try {
    key = await schluessel(code);
  } catch (e) {
    window.__fehler.push(String(e));
    hausAusblenden();
    zustandSetzen('kein_rechnen', TEXT.keinRechnen);
    return;
  }
  if (meinLauf !== lauf) return;
  const b = eintragSuchen(key);
  if (!b) {
    hausAusblenden();
    zustandSetzen('unbekannt', TEXT.unbekannt);
    nachsehenStarten(key, opt, meinLauf);
    return;
  }
  eintragZeigen(b, opt, meinLauf);
}

// ---------------------------------------------------------------- Karte

function zeile(titel, wert) {
  const li = el('li', wert ? 'hat' : 'fehlt');
  li.append(el('span', '', titel), el('span', '', wert || 'noch nicht'));
  return li;
}
const stufeVon = (wert, max) => {
  const n = Math.max(0, Math.min(max, ganz(wert)));
  return n > 0 ? `Stufe ${n} von ${max}` : '';
};
const jaWenn = (wert) => (wert === true ? 'ja' : '');

function karteZeigen(b) {
  const k = $('#karte');
  k.querySelector('.farbe').style.background = farbeOk(b.farbe);
  k.querySelector('.kstufe').textContent = String(Math.max(1, Math.min(100, ganz(b.level) || 1)));
  const ort = [];
  if (ganz(b.platz) > 0) ort.push(`Rang ${zahl(b.platz)} in der Bestenliste`);
  if (typeof b.viertel === 'string' && b.viertel) ort.push(b.viertel);
  k.querySelector('.kort').replaceChildren(...ort.flatMap((text, i) => (i ? [el('br'), text] : [text])));   // je Angabe eine Zeile

  const werte = k.querySelector('.kwerte');
  werte.replaceChildren();
  const wert = (titel, text) => {
    const div = el('div');
    div.append(el('dt', '', titel), el('dd', '', text));
    werte.append(div);
  };
  const beruf = typeof b.beruf === 'string' && b.beruf ? b.beruf + (ganz(b.beruf_stufe) > 0 ? `, Stufe ${zahl(b.beruf_stufe)}` : '') : 'noch keiner';
  wert('Beruf', beruf);
  wert('Baupunkte', zahl(b.baupunkte));

  const ziel = k.querySelector('.kziel');
  ziel.replaceChildren();
  if (typeof b.ziel === 'string' && b.ziel) {
    ziel.append(el('span', '', 'Nächstes Ziel'), el('b', '', b.ziel));
    if (ganz(b.ziel_fehlt) > 0) ziel.append(el('small', '', `noch ${zahl(b.ziel_fehlt)} Baupunkte`));
    ziel.hidden = false;
  } else {
    ziel.hidden = true;
  }

  const rover = Math.max(0, Math.min(STUFEN_MAX.rover, ganz(b.rover)));
  const drache = b.drache === true ? 1 : Math.max(0, Math.min(STUFEN_MAX.drache, ganz(b.drache)));
  const liste = k.querySelector('.kgrund');
  liste.replaceChildren(
    zeile('Garten', stufeVon(b.garten, STUFEN_MAX.garten)),
    zeile('Großer Baum', stufeVon(b.baum, STUFEN_MAX.baum)),
    zeile('Küche und Grill', stufeVon(b.kueche, STUFEN_MAX.kueche)),
    zeile('Laden', stufeVon(b.laden, STUFEN_MAX.laden)),
    zeile('Treue-Statue', stufeVon(b.herz, STUFEN_MAX.herz)),
    zeile('Mine', stufeVon(b.mine, STUFEN_MAX.mine)),
    zeile('Pool', jaWenn(b.pool)),
    zeile('Rover', rover ? zahl(rover) : ''),
    zeile('Begleitbot', BOTS.includes(b.bot) ? 'ja' : ''),
    zeile('Goldenes Raumschiff', jaWenn(b.schiff)),
    zeile('Drache', drache > 1 ? 'zwei' : drache ? 'ja' : ''),
    zeile('Helikopter', jaWenn(b.heli)),
  );
  k.hidden = false;
}

// ---------------------------------------------------------------- 3D

async function ansichtHolen() {
  if (!ansichtLaedt) {
    ansichtLaedt = import('./ansicht.js').then(({ Ansicht }) => {
      ansicht = new Ansicht($('#leinwand'));
      window.__ansicht = ansicht;   // nur für Prüfungen
      return ansicht;
    });
    ansichtLaedt.catch(() => { ansichtLaedt = null; });
  }
  return ansichtLaedt;
}

function tagNachtKnopf(nacht) {
  $('#tagnacht').setAttribute('aria-pressed', nacht ? 'true' : 'false');
  $('#tagnacht').textContent = nacht ? 'Tag' : 'Nacht';
}

// Kann der Browser WebGL? Ohne WebGL lädt die Seite die 3D-Ansicht gar nicht erst (three.js würfe sonst einen Fehler).
function kannWebGL() {
  if (webgl === null) {
    try {
      const probe = document.createElement('canvas');
      const kontext = probe.getContext('webgl2') || probe.getContext('webgl');
      webgl = !!kontext;
      const weg = kontext && kontext.getExtension('WEBGL_lose_context');
      if (weg) weg.loseContext();
    } catch (e) {
      webgl = false;
    }
  }
  return webgl;
}

async function hausZeigen(b, opt, meinLauf) {
  $('#bereich-3d').hidden = false;
  const laden = $('#laden');
  laden.hidden = false;
  laden.textContent = TEXT.hausLaedt;
  window.__fertig = false;
  const gl = kannWebGL();
  $('#leinwand').classList.toggle('ohne-3d', !gl);
  $('#leinwand .knoepfe').hidden = !gl;
  $('#leinwand .bedienung').hidden = !gl;
  if (!gl) {
    // Die Karte mit den Werten steht unter der 3D-Fläche; später probieren hilft hier nicht.
    laden.textContent = TEXT.ohne3d;
    return;
  }
  try {
    const index = await ladeJson(MODELLE + 'index.json');
    const [a, haus, grund] = await Promise.all([ansichtHolen(), hausTeile(index, b.level), grundTeile(index, b)]);
    if (meinLauf !== lauf) return;
    a.setNacht(!!opt.nacht);
    tagNachtKnopf(!!opt.nacht);
    const ms = await a.zeige([...haus, ...grund], farbeOk(b.farbe));
    if (meinLauf !== lauf) return;
    if (opt.blick) a.ansicht(opt.blick, true);
    laden.hidden = true;
    window.__ladezeit = Math.round(ms);
    window.__zahlen = a.zahlen();
    const urls = new Set([...haus, ...grund].map((p) => p.url.slice(MODELLE.length)));
    window.__zahlen.modell_bytes = [...urls].reduce((s, u) => s + (index.dateien[u] || 0), 0);
    requestAnimationFrame(() => requestAnimationFrame(() => { window.__fertig = true; }));
  } catch (e) {
    if (meinLauf !== lauf) return;
    laden.textContent = TEXT.hausFehler;
    window.__fehler.push(String(e && e.stack ? e.stack : e));
  }
  if (meinLauf === lauf) $('#bereich-3d').scrollIntoView({ behavior: opt.sofort ? 'auto' : 'smooth', block: 'start' });
}

// ---------------------------------------------------------------- Start

function start() {
  $('#codeform').addEventListener('submit', (ev) => {
    ev.preventDefault();
    // Der Code aus dem Feld kommt nicht in die Adresse (nichts gespeichert); ein alter Code dort fällt weg.
    if (location.hash) history.replaceState(null, '', location.pathname + location.search);
    codeZeigen($('#code').value, {});
  });
  $('#tagnacht').addEventListener('click', () => {
    if (!ansicht) return;
    const n = !ansicht.nacht;
    ansicht.setNacht(n);
    tagNachtKnopf(n);
  });
  $('#blick-ganz').addEventListener('click', () => ansicht && ansicht.ansicht('ganz'));
  $('#blick-garten').addEventListener('click', () => ansicht && ansicht.ansicht('garten'));
  $('#neu-nachsehen').addEventListener('click', nachsehenNeu);
  // Im Hintergrund schaut die Seite nicht nach; kommt sie zurück, sofort einmal.
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && nachsehen) nachsehenJetzt();
  });
  window.addEventListener('hashchange', () => {
    const h = codeAusAdresse();
    codeZeigen(h.code, { nacht: h.nacht, blick: h.blick, sofort: true });
  });
  const h = codeAusAdresse();
  codeZeigen(h.code, { nacht: h.nacht, blick: h.blick, sofort: true });
}

window.addEventListener('error', (e) => window.__fehler.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__fehler.push(String(e.reason)));
start();
