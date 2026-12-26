// Karte eines Hauses (Ansicht „Mein Haus“). b ist ein geprüfter Eintrag aus stand.js.
import { STUFEN_MAX, BOTS } from './konfig.js';
import { $, el, zahl, grenze, farbeOk } from './hilfen.js';

const stufeVon = (wert, max) => (grenze(wert, 0, max) ? `Stufe ${grenze(wert, 0, max)} von ${max}` : '');
const jaWenn = (wert) => (wert ? 'ja' : '');

function wert(titel, text) {
  return el('div', '', el('dt', '', titel), el('dd', '', text));
}

export function karteZeigen(b) {
  const k = $('#haus-karte');
  k.querySelector('.k-farbe').style.background = farbeOk(b.farbe);
  k.querySelector('.k-name').textContent = b.name || 'Bewohner';
  k.querySelector('.k-stufe').textContent = String(b.level);
  const ort = [`Platz ${zahl(b.platz)} in der Rangliste`];
  if (b.viertel) ort.push(/viertel/i.test(b.viertel) ? b.viertel : 'Viertel ' + b.viertel);
  if (b.woche) ort.push(`Diese Woche Platz ${zahl(b.woche)}`);
  k.querySelector('.k-ort').replaceChildren(...ort.map((t) => el('span', '', t)));

  const beruf = b.beruf ? b.beruf + (b.beruf_stufe ? `, Stufe ${zahl(b.beruf_stufe)}` : '') : 'noch keiner';
  k.querySelector('.k-werte').replaceChildren(wert('Beruf', beruf), wert('Baupunkte', zahl(b.baupunkte)));
  const ziel = k.querySelector('.k-ziel');
  ziel.hidden = !b.ziel;
  ziel.replaceChildren(el('span', '', 'Nächstes Ziel'), el('b', '', b.ziel));
  if (b.ziel_fehlt) ziel.append(el('span', 'rest', `noch ${zahl(b.ziel_fehlt)} Baupunkte`));

  const rover = grenze(b.rover, 0, STUFEN_MAX.rover);
  const teile = [
    ['Garten', stufeVon(b.garten, STUFEN_MAX.garten)], ['Großer Baum', stufeVon(b.baum, STUFEN_MAX.baum)],
    ['Küche und Grill', stufeVon(b.kueche, STUFEN_MAX.kueche)], ['Laden', stufeVon(b.laden, STUFEN_MAX.laden)],
    ['Treue-Statue', stufeVon(b.herz, STUFEN_MAX.herz)], ['Mine', stufeVon(b.mine, STUFEN_MAX.mine)],
    ['Pool', jaWenn(b.pool)], ['Rover', rover ? String(rover) : ''], ['Bot', jaWenn(BOTS.includes(b.bot))],
    ['Goldenes Raumschiff', jaWenn(b.schiff)], ['Drache', b.drache > 1 ? 'zwei' : jaWenn(b.drache)], ['Helikopter', jaWenn(b.heli)],
  ];
  k.querySelector('.k-grund').replaceChildren(...teile.map(([titel, t]) => el('li', t ? 'hat' : 'fehlt', el('span', '', titel), el('span', '', t || 'noch nicht'))));
  $('#adresse-kopieren').hidden = !b.name;
  $('#adresse-kopieren').textContent = 'Adresse kopieren';
  $('#adresse-zeile').hidden = true;
  k.hidden = false;
}

// Knopf „Adresse kopieren“: die Adresse dieser Seite mit #Name. Ohne Zwischenablage steht sie zum Kopieren in einem Feld.
export async function adresseKopieren(name) {
  const adresse = location.origin + location.pathname + '#' + name;
  try {
    await navigator.clipboard.writeText(adresse);
    $('#adresse-kopieren').textContent = 'Adresse kopiert';
  } catch (e) {
    $('#adresse-zeile').hidden = false;
    $('#adresse-feld').value = adresse;
    $('#adresse-feld').select();
  }
}
