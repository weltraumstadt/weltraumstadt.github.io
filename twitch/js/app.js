// Zuschauer-Seite der Twitch-Stadt (MASTER_ENTSCHEIDE A.17 und B.47, Format 3). Fünf Ansichten auf einer Seite.
// Adressen: #/start, #/haus, #/mitmachen, #/rangliste, #/stadt und #Name (öffnet dieses Haus; ein Name hat nie einen
// Schrägstrich). Der Teil hinter # geht an keinen Server. Nichts wird im Browser gespeichert.
import { TAKT_MINUTEN, NACHSEHEN_SEKUNDEN, NACHSEHEN_MINUTEN } from './einstellung.js';
import { ADRESSEN } from './adressen.js';
import { MUSTER } from './konfig.js';
import { $, satzSetzen, SATZ } from './hilfen.js';
import { standLaden, streamLaeuft, finden, nameOk, nameAusEingabe } from './stand.js';
import { karteZeigen, adresseKopieren } from './karte.js';
import { stadtZahlen, podestNamen, ranglisteZeigen, platzZeigen, stadtZeigen, katalogZeigen } from './listen.js';
import { ladeJson } from './montage.js';
import { kannWebGL, hausZeigen, podestZeigen, musterZeigen, nachtSetzen, blickSetzen } from './raum.js';

const TEXT = {
  nichtErreichbar: 'Der Stand ist gerade nicht erreichbar. Bitte später noch einmal.',
  hausFehler: 'Das Haus konnte nicht geladen werden. Bitte später noch einmal.',
  leer: 'Gib deinen Twitch-Namen ein, dann siehst du hier dein Haus.',
  laedt: 'Stand wird geladen',
  keinName: 'Das ist kein Twitch-Name. Er hat höchstens 25 Zeichen und nur Buchstaben von a bis z, Ziffern und Unterstriche.',
  unbekannt: [
    SATZ.unbekannt,
    SATZ.keinHaus,
    'Gerade erst eingezogen? Dann erscheint dein Haus in einigen Minuten von allein.',
    SATZ.ohneNamen,
  ],
  katalogFehler: 'Die Liste konnte nicht geladen werden. Bitte später noch einmal.',
};
const ANSICHTEN = ['start', 'haus', 'mitmachen', 'rangliste', 'stadt'];
const MINUTE = 60 * 1000;
const daten = document.documentElement.dataset;

let stand = null;
let holtGerade = null;    // laufender Abruf (Promise) oder null
let zuletzt = 0;          // Date.now() nach dem letzten Abruf, auch nach einem gescheiterten
let uhr = 0;
let gesucht = '';         // Name in „Mein Haus“ (Eingabe oder Adresse)
let offen = null;         // aus einer Liste angetipptes Haus ohne Namen
let unbekanntSeit = 0;
let rangGesucht = '';
let nacht = false;
let podestSichtbar = false;
let katalogDa = false;

// ---------------------------------------------------------------- Stand holen, im Takt

// Holt den Stand neu. Gleichzeitige Aufrufe teilen sich einen Abruf. Scheitert er, gilt der alte Stand weiter.
function holen() {
  clearTimeout(uhr);
  if (!holtGerade) {
    holtGerade = standLaden().then((neu) => {
      stand = neu;
      // Ein offenes Haus ohne Namen folgt dem neuen Stand. Steht es dort nicht mehr so da (SEITE AUS, anderer Platz), geht es zu.
      if (offen) offen = neu.haeuser.find((b) => !b.name && b.platz === offen.platz && b.viertel === offen.viertel) || null;
    }, (e) => { window.__fehler_stand = String(e && e.message ? e.message : e); })
      .then(() => {
        holtGerade = null;
        zuletzt = Date.now();
        daten.zustand = stand ? 'bereit' : 'nicht_erreichbar';
        allesZeigen();
        taktPlanen();
      });
  }
  return holtGerade;
}

// Alle TAKT_MINUTEN, solange die Seite sichtbar ist. Fehlt der Stand oder steht der gesuchte Name noch nicht darin, jede
// Minute (für den Namen höchstens NACHSEHEN_MINUTEN lang).
function taktPlanen() {
  clearTimeout(uhr);
  if (document.hidden || holtGerade) return;
  const oft = !stand || (daten.haus === 'unbekannt' && Date.now() - unbekanntSeit < NACHSEHEN_MINUTEN * MINUTE);
  const abstand = oft ? NACHSEHEN_SEKUNDEN * 1000 : TAKT_MINUTEN * MINUTE;
  uhr = setTimeout(holen, Math.max(0, zuletzt + abstand - Date.now()));
}

// ---------------------------------------------------------------- Ansichten

function allesZeigen() {
  const laeuft = !!stand && streamLaeuft(stand);
  $('#stream-an').hidden = !laeuft;
  $('#stream-aus').hidden = !stand || laeuft;
  satzSetzen($('#stand-fehler'), ...(stand ? [] : [TEXT.nichtErreichbar]));
  for (const p of document.querySelectorAll('.stand-weg')) {
    p.textContent = TEXT.nichtErreichbar;
    p.hidden = !!stand;
  }
  if (stand) {
    stadtZahlen(stand.stadt);
    podestNamen(stand.haeuser.slice(0, 3), hausOeffnen);
    ranglisteZeigen(stand.haeuser, hausOeffnen);
    if (rangGesucht) platzZeigen(finden(stand, rangGesucht), stand.haeuser, hausOeffnen, false);
    stadtZeigen(stand.stadt, laeuft);
    zeitZeigen(laeuft);
  }
  const leer = !stand || !stand.haeuser.length;
  $('#podest-bereich').hidden = leer;
  $('#podest-buehne').hidden = leer || !kannWebGL();
  $('#rang-inhalt').hidden = leer;
  $('#rang-leer').hidden = !stand || !leer;
  meinHaus();
  podest();
}

function zeitZeigen(laeuft) {
  const p = $('#stadt-zeit');
  p.hidden = stand.zeit === null;
  if (p.hidden) return;
  const d = new Date(stand.zeit);
  const zwei = (n) => String(n).padStart(2, '0');
  p.textContent = `Stand: ${zwei(d.getDate())}.${zwei(d.getMonth() + 1)}., ${zwei(d.getHours())}:${zwei(d.getMinutes())} Uhr.`
    + (laeuft ? ' Im Stream kommt alle paar Minuten ein neuer Stand.' : '');
}

function podest() {
  if (daten.ansicht !== 'start' || !podestSichtbar || !stand || !stand.haeuser.length || !kannWebGL()) return;
  const drei = stand.haeuser.slice(0, 3);
  podestZeigen(drei, (i) => hausOeffnen(drei[i]));
}

function hausZustand(zustand, ...saetze) {
  if (zustand !== 'unbekannt') unbekanntSeit = 0;
  else if (!unbekanntSeit) unbekanntSeit = Date.now();
  daten.haus = zustand;
  satzSetzen($('#haus-hinweis'), ...saetze);
  if (zustand !== 'gefunden') $('#haus-karte').hidden = true;
}

function meinHaus() {
  if (!gesucht && !offen) return hausZustand('leer', TEXT.leer);
  if (!offen && !nameOk(gesucht)) return hausZustand('kein_name', TEXT.keinName);
  if (!stand) return hausZustand('wartet', daten.zustand === 'laedt' ? TEXT.laedt : TEXT.nichtErreichbar);
  const b = offen || finden(stand, gesucht);
  if (!b) return hausZustand('unbekannt', ...TEXT.unbekannt);
  if (b.fehler) return hausZustand('eintrag_fehler', TEXT.hausFehler);
  hausZustand('gefunden');
  karteZeigen(b);
  if (daten.ansicht === 'haus') hausZeigen(b, nacht);
  return undefined;
}

async function mitmachen() {
  if (katalogDa) return;
  katalogDa = true;
  try {
    katalogZeigen(await ladeJson('daten/katalog.json'), kannWebGL(), musterOeffnen);
  } catch (e) {
    katalogDa = false;
    satzSetzen($('#katalog-liste'), TEXT.katalogFehler);
  }
}

function musterOeffnen(teil) {
  const fenster = $('#muster-fenster');
  $('#muster-titel').textContent = MUSTER[teil].titel;
  if (typeof fenster.showModal === 'function') fenster.showModal();
  else fenster.setAttribute('open', '');
  musterZeigen(teil);
}

function musterSchliessen() {
  const fenster = $('#muster-fenster');
  if (typeof fenster.close === 'function') fenster.close();
  else fenster.removeAttribute('open');
}

// ---------------------------------------------------------------- Adresse und Suche

function route() {
  let h = location.hash.slice(1);
  try { h = decodeURIComponent(h); } catch (e) { /* roh lassen */ }
  let ziel = 'start';
  if (h.startsWith('/')) {
    if (ANSICHTEN.includes(h.slice(1))) ziel = h.slice(1);
  } else if (h) {
    ziel = 'haus';
    if (nameAusEingabe(h) !== gesucht) unbekanntSeit = 0;
    gesucht = nameAusEingabe(h);
    offen = null;
  }
  daten.ansicht = ziel;
  for (const a of ANSICHTEN) $('#ansicht-' + a).hidden = a !== ziel;
  for (const a of document.querySelectorAll('#reiter-leiste a')) {
    if (a.dataset.ziel === ziel) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  if ($('#muster-fenster').open) musterSchliessen();
  window.scrollTo(0, 0);
  $('#name-haus').value = nameOk(gesucht) ? gesucht : $('#name-haus').value;
  meinHaus();
  if (ziel === 'mitmachen') mitmachen();
  podest();
  taktPlanen();
}

function gehZu(adresse) {
  if (location.hash === adresse) route();
  else location.hash = adresse;
}

function hausOeffnen(b) {
  gesucht = b.name;
  offen = b.name ? null : b;
  $('#name-haus').value = b.name;
  gehZu(b.name ? '#' + b.name : '#/haus');
}

function suchen(ev) {
  ev.preventDefault();
  gesucht = nameAusEingabe(ev.target.querySelector('input').value);
  offen = null;
  unbekanntSeit = 0;
  $('#name-haus').value = gesucht;
  const gueltig = nameOk(gesucht);
  gehZu(gueltig ? '#' + gesucht : '#/haus');
  // Steht der Name noch nicht im Stand (oder fehlt der Stand), gleich neu holen
  if (gueltig && (!stand || !finden(stand, gesucht))) holen();
}

function rangSuchen(ev) {
  ev.preventDefault();
  rangGesucht = nameAusEingabe($('#name-rang').value);
  if (!rangGesucht || !stand) {
    $('#rang-antwort').hidden = true;
    return;
  }
  platzZeigen(nameOk(rangGesucht) ? finden(stand, rangGesucht) : null, stand.haeuser, hausOeffnen, true);
}

// ---------------------------------------------------------------- Start der Seite

window.addEventListener('error', (e) => window.__fehler.push(String(e.message)));
window.addEventListener('unhandledrejection', (e) => window.__fehler.push(String(e.reason)));
window.addEventListener('hashchange', route);
document.addEventListener('visibilitychange', taktPlanen);
for (const a of document.querySelectorAll('a[data-adresse]')) a.href = ADRESSEN[a.dataset.adresse];
$('#suche-start').addEventListener('submit', suchen);
$('#suche-haus').addEventListener('submit', suchen);
$('#suche-rang').addEventListener('submit', rangSuchen);
$('#blick-ganz').addEventListener('click', () => blickSetzen('ganz'));
$('#blick-garten').addEventListener('click', () => blickSetzen('garten'));
$('#tag-nacht').addEventListener('click', () => {
  nacht = !nacht;
  nachtSetzen(nacht);
  $('#tag-nacht').textContent = nacht ? 'Tag' : 'Nacht';
  $('#tag-nacht').setAttribute('aria-pressed', String(nacht));
});
$('#adresse-kopieren').addEventListener('click', () => adresseKopieren($('.k-name').textContent));
$('#muster-zu').addEventListener('click', musterSchliessen);
$('#muster-fenster').addEventListener('click', (ev) => { if (ev.target === ev.currentTarget) musterSchliessen(); });
// 3D fürs Podest erst, wenn ein Viertel der Fläche zu sehen ist. Der Rand zieht die Leiste ab (oben am PC, unten am Handy
// samt Platz für die Wischgeste), dahinter ist nichts zu sehen.
// Die Leiste steht ab 720 Pixel Breite oben (stil.css), darunter unten: Abgezogen wird nur der Rand, an dem sie wirklich steht.
// Sonst zählte am PC ein sichtbares Viertel der Fläche nicht, und unter der Überschrift blieb eine leere Fläche bis zum Schieben.
const leisteOben = window.matchMedia('(min-width: 720px)');
let podestWache = null;
function podestBeobachten() {
  if (podestWache) podestWache.disconnect();
  podestWache = new IntersectionObserver((e) => {
    podestSichtbar = e[e.length - 1].intersectionRatio >= 0.25;
    podest();
  }, { threshold: 0.25, rootMargin: leisteOben.matches ? '-62px 0px 0px 0px' : '0px 0px -96px 0px' });
  podestWache.observe($('#podest-buehne'));
}
leisteOben.addEventListener('change', podestBeobachten);
podestBeobachten();
route();
holen();
