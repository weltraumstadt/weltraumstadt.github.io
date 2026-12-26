// Kleine Helfer für alle Ansichten. Werte aus dem Stand kommen nur über textContent ins Bild, nie als HTML.
export const $ = (s) => document.querySelector(s);

export function el(tag, klasse, ...inhalt) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  for (const x of inhalt) e.append(typeof x === 'object' ? x : document.createTextNode(String(x)));
  return e;
}

export const zahl = (n) => Math.round(n).toLocaleString('de-DE');
export const grenze = (n, von, bis) => Math.max(von, Math.min(bis, Math.round(Number(n) || 0)));
export const farbeOk = (f) => (typeof f === 'string' && /^#[0-9a-f]{6}$/i.test(f) ? f : '#ffab3d');

// Sätze, die in mehreren Ansichten stehen
export const SATZ = {
  unbekannt: 'Diesen Namen findet die Seite nicht. Ist er richtig geschrieben?',
  keinHaus: 'Noch kein Haus? Schreib im Stream HAUS in den Chat.',
  ohneNamen: 'Nach SEITE AUS oder STUMM steht dein Haus nicht mit Namen hier. SEITE und LAUT holen es zurück.',
};

// Setzt eigene feste Sätze; Chatwörter in Großbuchstaben bekommen die Form eines Chatworts. Nie für Werte aus dem Stand.
export function satzSetzen(knoten, ...saetze) {
  knoten.replaceChildren(...saetze.map((satz) => {
    const p = el('p');
    satz.split(/\b(HAUS|SEITE AUS|SEITE|STUMM|LAUT)\b/).forEach((teil, i) => { if (teil) p.append(i % 2 ? el('b', 'wort', teil) : teil); });
    return p;
  }));
  knoten.hidden = !saetze.length;
}
