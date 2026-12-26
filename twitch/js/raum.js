// Alles Dreidimensionale: Haus, Podest und Muster teilen sich eine Zeichenfläche (nur ein WebGL-Kontext, wichtig am Handy).
// Die 3D-Bibliothek lädt erst beim ersten Bild. window.__dreid und window.__ansicht sind nur für die Prüfung da.
import { MODELL_ORDNER, MUSTER, MUSTER_HAUS } from './konfig.js';
import { $, farbeOk } from './hilfen.js';
import { ladeJson, hausTeile, grundTeile } from './montage.js';

const OHNE_3D = 'Dein Browser kann das Haus nicht in 3D zeigen. Die Werte stehen hier trotzdem.';
const HAUS_LAEDT = 'Haus wird geladen';
const HAUS_FEHLER = 'Das Haus konnte nicht geladen werden. Bitte später noch einmal.';

let webgl = null;      // kann der Browser WebGL (einmal geprüft)
let ansicht = null;
let ansichtLaedt = null;
let lauf = 0;          // der jüngste Auftrag gewinnt
let gezeigt = '';      // was gerade auf der Zeichenfläche steht
window.__fehler = window.__fehler || [];

export function kannWebGL() {
  if (webgl === null) {
    try {
      const kontext = document.createElement('canvas').getContext('webgl2') || document.createElement('canvas').getContext('webgl');
      webgl = !!kontext;
      const weg = kontext && kontext.getExtension('WEBGL_lose_context');
      if (weg) weg.loseContext();
    } catch (e) {
      webgl = false;
    }
  }
  return webgl;
}

function ansichtHolen(huelle) {
  if (!ansichtLaedt) {
    ansichtLaedt = import('./ansicht.js').then(({ Ansicht }) => {
      ansicht = new Ansicht(huelle);
      window.__ansicht = ansicht;
      return ansicht;
    });
    ansichtLaedt.catch(() => { ansichtLaedt = null; });
  }
  return ansichtLaedt;
}

// Gemeinsamer Ablauf: teile() liefert, was zu sehen ist, malen(ansicht, teile) stellt es auf die Zeichenfläche.
async function zeichnen(art, huelle, laden, schluessel, teile, malen, mehr = {}) {
  const mein = ++lauf;
  const stand = { art, fertig: false, fehler: false, ...mehr };
  window.__dreid = stand;
  if (gezeigt === schluessel && ansicht && ansicht.huelle === huelle) {
    laden.hidden = true;
    stand.fertig = true;
    return;
  }
  laden.hidden = false;
  laden.textContent = art === 'podest' ? 'Häuser werden geladen' : HAUS_LAEDT;
  try {
    const index = await ladeJson(MODELL_ORDNER + 'index.json');
    const [a, t] = await Promise.all([ansichtHolen(huelle), teile(index)]);
    if (mein !== lauf) return;
    gezeigt = '';
    a.umziehen(huelle);
    if (!(await malen(a, t, () => mein === lauf))) return;
    gezeigt = schluessel;
    laden.hidden = true;
    stand.zahlen = a.zahlen();
    requestAnimationFrame(() => requestAnimationFrame(() => { stand.fertig = true; }));
  } catch (e) {
    if (mein !== lauf) return;
    laden.textContent = HAUS_FEHLER;
    stand.fehler = true;
    window.__fehler.push(String(e && e.stack ? e.stack : e));
  }
}

const TEILE_FELDER = ['level', 'farbe', 'garten', 'baum', 'kueche', 'laden', 'herz', 'mine', 'rover', 'drache', 'bot', 'pool', 'schiff', 'heli',
  'teich', 'sport', 'vitrine', 'steine', 'parkfigur'];
const alsText = (b) => JSON.stringify(TEILE_FELDER.map((k) => b[k]));

export function hausZeigen(b, nacht) {
  const gl = kannWebGL();
  const laden = $('#haus-laden');
  $('#haus-buehne').classList.toggle('ohne-3d', !gl);
  $('#haus-knoepfe').hidden = !gl;
  $('#haus-bedienung').hidden = !gl;
  if (!gl) {
    laden.hidden = false;
    laden.textContent = OHNE_3D;
    return;
  }
  zeichnen('haus', $('#haus-buehne'), laden, 'haus' + b.name + b.platz * !b.name + alsText(b),
    async (index) => (await Promise.all([hausTeile(index, b.level), grundTeile(index, b)])).flat(),
    (a, teile, gilt) => {
      a.setNacht(nacht);
      return a.zeige(teile, farbeOk(b.farbe), gilt);
    });
}

let podestOeffnen = null;
export function podestZeigen(drei, oeffnen) {
  podestOeffnen = oeffnen;
  // Lauter niedrige Häuser: flachere Fläche, sonst bliebe oben viel leerer Himmel
  $('#podest-buehne').classList.toggle('flach', drei.every((b) => b.level <= 12));
  zeichnen('podest', $('#podest-buehne'), $('#podest-laden'), 'podest' + drei.map((b) => b.platz + b.farbe + b.level).join(),
    (index) => Promise.all(drei.map((b) => hausTeile(index, b.level))),
    (a, teile, gilt) => {
      a.beiTipp = (i) => podestOeffnen(i);
      return a.zeigePodest(teile.map((t, i) => ({ teile: t, farbe: farbeOk(drei[i].farbe), platz: drei[i].platz })), gilt);
    });
}

export function musterZeigen(teil) {
  const m = MUSTER[teil];
  const b = { ...MUSTER_HAUS, ...m.felder };
  zeichnen('muster', $('#muster-buehne'), $('#muster-laden'), 'muster' + teil,
    async (index) => {
      const [haus, grund] = await Promise.all([hausTeile(index, b.level), grundTeile(index, b)]);
      for (const p of grund) p.nah = m.nah.some((n) => p.url.split('/').pop().replace('.glb', '').startsWith(n));
      return [...haus, ...grund];
    },
    (a, teile, gilt) => {
      a.setNacht(false);
      return a.zeige(teile, farbeOk(b.farbe), gilt);
    }, { teil });
}

export const nachtSetzen = (nacht) => ansicht && ansicht.setNacht(nacht);
export const blickSetzen = (art) => ansicht && ansicht.ansicht(art);
