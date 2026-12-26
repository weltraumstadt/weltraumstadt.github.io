// Zahlen, Podest-Namen, Ranglisten, Stadt und Katalog. Alle Werte sind in stand.js geprüft und gehen nur als Text ins Bild.
import { RANG_ZEILEN, WOCHE_ZEILEN } from './einstellung.js';
import { MUSTER } from './konfig.js';
import { $, el, zahl, farbeOk, satzSetzen, SATZ } from './hilfen.js';

const wer = (b) => b.name || 'Bewohner';

// Lange Namen dürfen nach einem Unterstrich umbrechen
function werUmbruch(b) {
  const span = el('span', 'wer');
  wer(b).split(/(?<=_)/).forEach((teil, i) => { if (i) span.append(el('wbr')); span.append(teil); });
  return span;
}

function balken(anteil) {
  const innen = el('div');
  innen.style.width = Math.max(0, Math.min(100, anteil * 100 || 0)) + '%';
  return el('div', 'balken', innen);
}

// Sternenkreuzer: Der Stand nennt die Prozent im laufenden Abschnitt, der Stream die vom ganzen Schiff. Hier daraus gerechnet;
// undefined, wenn der Stand den Abschnitt nicht nennt.
function kreuzerGanz(s) {
  const n = s.rakete_abschnitt;
  const alle = s.rakete_abschnitte;
  if (s.rakete_prozent === undefined || !n || !alle || n > alle) return undefined;
  return Math.floor(((n - 1) * 100 + s.rakete_prozent) / alle);
}

// ---------------------------------------------------------------- Start

export function stadtZahlen(s) {
  const kacheln = [];
  const neu = (gross, klein, wort) => kacheln.push(el('li', '', el('b', '', gross, klein ? el('small', '', klein) : ''), el('span', '', wort)));
  if (s.haeuser !== undefined) neu(zahl(s.haeuser), '', s.haeuser === 1 ? 'Haus' : 'Häuser');
  if (s.einwohner !== undefined) neu(zahl(s.einwohner), '', 'Einwohner');
  if (s.wahrzeichen !== undefined) neu(zahl(s.wahrzeichen), s.wahrzeichen_gesamt ? ` von ${zahl(s.wahrzeichen_gesamt)}` : '', 'Wahrzeichen');
  if (kreuzerGanz(s) !== undefined) neu(zahl(kreuzerGanz(s)) + ' %', '', 'Sternenkreuzer');
  $('#zahlen-stadt').replaceChildren(...kacheln);
  $('#zahlen-stadt').hidden = !kacheln.length;
}

// Jedes Haus trägt seinen echten Platz. Wer SEITE AUS geschrieben hat, fehlt im Stand, dann beginnt das Podest nicht bei 1.
export function podestNamen(drei, oeffnen) {
  // „Die drei“ nur, wenn wirklich die Plätze 1 bis 3 dastehen; eine junge Stadt hat erst ein oder zwei Häuser.
  const reihe = drei.every((b, i) => b.platz === i + 1);
  $('#podest-titel').textContent = !reihe ? 'Die größten Häuser auf dieser Seite' : (drei.length === 3 ? 'Die drei größten Häuser' : 'Die größten Häuser');
  $('#podest-namen').replaceChildren(...drei.map((b, i) => {
    const knopf = el('button', '', el('b', 'nr', zahl(b.platz)), werUmbruch(b), el('span', 'stufe', `Stufe ${b.level}`));
    knopf.type = 'button';
    knopf.dataset.platz = String(b.platz);
    knopf.addEventListener('click', () => oeffnen(b));
    return el('li', 'p' + (i + 1), knopf);
  }));
}

// ---------------------------------------------------------------- Rangliste

function rangZeile(b, platz, oeffnen) {
  const farbe = el('span', 'farbe');
  farbe.style.background = farbeOk(b.farbe);
  const knopf = el('button', '', el('span', 'platz', zahl(platz)), farbe,
    el('span', 'wer', el('b', '', wer(b)), el('small', '', b.viertel)), el('span', 'stufe', `Stufe ${b.level}`));
  knopf.type = 'button';
  knopf.addEventListener('click', () => oeffnen(b));
  const li = el('li', '', knopf);
  li.haus = b;
  return li;
}

export function ranglisteZeigen(haeuser, oeffnen) {
  $('#rang-titel').textContent = haeuser.length > RANG_ZEILEN ? `Die besten ${RANG_ZEILEN} Häuser` : 'Alle Häuser';
  $('#rang-liste').replaceChildren(...haeuser.slice(0, RANG_ZEILEN).map((b) => rangZeile(b, b.platz, oeffnen)));
  const woche = haeuser.filter((b) => b.woche).sort((a, b) => a.woche - b.woche).slice(0, WOCHE_ZEILEN);
  $('#woche-liste').replaceChildren(...woche.map((b) => rangZeile(b, b.woche, oeffnen)));
  $('#woche-bereich').hidden = !woche.length;
}

// „Wo stehe ich?“: unter den ersten 50 springt die Liste zum Platz, sonst stehen das Haus und je zwei davor und danach da.
export function platzZeigen(b, haeuser, oeffnen, springen) {
  for (const li of document.querySelectorAll('#ansicht-rangliste li.ich')) li.classList.remove('ich');
  const nachbarn = $('#rang-nachbarn');
  nachbarn.replaceChildren();
  nachbarn.hidden = true;
  const antwort = $('#rang-antwort');
  if (!b || b.fehler) {
    satzSetzen(antwort, SATZ.unbekannt, SATZ.keinHaus, SATZ.ohneNamen);
    return;
  }
  const satz = el('p', '', el('b', '', wer(b)), ` steht auf Platz ${zahl(b.platz)}.`);
  if (b.woche) satz.append(` Diese Woche ist es Platz ${zahl(b.woche)}.`);
  antwort.replaceChildren(satz);
  antwort.hidden = false;
  const i = haeuser.indexOf(b);
  let ziel = null;
  if (i < RANG_ZEILEN) {
    ziel = $('#rang-liste').children[i];
  } else {
    nachbarn.append(...haeuser.slice(i - 2, i + 3).map((x) => rangZeile(x, x.platz, oeffnen)));
    nachbarn.hidden = false;
    ziel = [...nachbarn.children].find((li) => li.haus === b);
  }
  if (!ziel) return;
  ziel.classList.add('ich');
  if (springen && i < RANG_ZEILEN) ziel.scrollIntoView({ block: 'center' });
}

// ---------------------------------------------------------------- Stadt

export function stadtZeigen(s, laeuft) {
  const zeilen = [];
  const neu = (titel, unter, text, anteil) => {
    const li = el('li', 'tafel', el('h3', '', titel));
    if (unter) li.append(el('p', 'unter', unter));
    if (anteil !== undefined) li.append(balken(anteil));
    li.append(el('p', 'wert', text));
    zeilen.push(li);
  };
  const von = (n, m) => (m ? zahl(n) + ' von ' + zahl(m) : zahl(n));
  if (s.haeuser !== undefined) neu('Häuser', '', s.plaetze ? von(s.haeuser, s.plaetze) + ' Plätzen bewohnt' : von(s.haeuser), s.plaetze ? s.haeuser / s.plaetze : undefined);
  if (s.ziel_name) {
    neu('Stadtziel', s.ziel_name + (s.ziel_schritt && s.ziel_schritte ? `, Schritt ${von(s.ziel_schritt, s.ziel_schritte)}` : ''),
      s.ziel_grenze ? von(s.ziel_punkte || 0, s.ziel_grenze) + ' Punkten' : 'im Bau', s.ziel_grenze ? (s.ziel_punkte || 0) / s.ziel_grenze : undefined);
  }
  if (s.bau_name) {
    neu('Stadtbau', s.bau_name + (s.bau_teil && s.bau_teile ? `, Teil ${von(s.bau_teil, s.bau_teile)}` : ''),
      s.bau_fehlt ? `noch ${zahl(s.bau_fehlt)} Punkte` : 'im Bau');
  }
  if (s.rakete_prozent !== undefined) {
    const ganz = kreuzerGanz(s);
    if (ganz === undefined) neu('Sternenkreuzer', '', `${s.rakete_prozent} % vom laufenden Abschnitt fertig`, s.rakete_prozent / 100);
    else {
      neu('Sternenkreuzer', `Abschnitt ${von(s.rakete_abschnitt, s.rakete_abschnitte)}, davon ${s.rakete_prozent} % fertig`,
        `insgesamt ${ganz} % fertig`, ganz / 100);
    }
  }
  if (s.wahrzeichen !== undefined) {
    neu('Wahrzeichen', '', von(s.wahrzeichen, s.wahrzeichen_gesamt) + ' gebaut', s.wahrzeichen_gesamt ? s.wahrzeichen / s.wahrzeichen_gesamt : undefined);
  }
  if (s.einwohner !== undefined) neu('Einwohner', '', zahl(s.einwohner));
  $('#stadt-werte').replaceChildren(...zeilen);
  const jetzt = $('#stadt-jetzt');
  jetzt.hidden = !(laeuft && s.ereignis);
  jetzt.replaceChildren('Gerade läuft: ', el('b', '', s.ereignis || ''));
}

// ---------------------------------------------------------------- Mitmachen

export function katalogZeigen(katalog, mit3d, ansehen) {
  $('#katalog-liste').replaceChildren(...katalog.gruppen.map((g) => {
    const liste = el('ul');
    for (const e of g.eintraege) {
      const li = el('li');
      if (e.kopf || e.zusatz) {
        const kopf = el('p', 'k-kopf');
        // Chatwörter stehen ganz in Großbuchstaben, Titel von Belohnungen nicht
        if (e.kopf) kopf.append(el('b', e.kopf === e.kopf.toUpperCase() ? 'wort' : 'titelwort', e.kopf));
        if (e.zusatz) kopf.append(el('span', 'zusatz', e.zusatz));
        li.append(kopf);
      }
      li.append(el('p', 'k-text', e.text));
      if (mit3d && e.teil && MUSTER[e.teil]) {
        const knopf = el('button', 'leise', 'In 3D ansehen');
        knopf.type = 'button';
        knopf.dataset.teil = e.teil;
        knopf.addEventListener('click', () => ansehen(e.teil));
        li.append(knopf);
      }
      liste.append(li);
    }
    return el('section', 'tafel g-' + g.id, el('h3', '', g.titel), ...g.saetze.map((s) => el('p', 'k-satz', s)), liste);
  }));
}
