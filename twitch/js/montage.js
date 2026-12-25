// Welche Modelle ein Bewohner braucht und wo sie stehen (ja/nein-Felder zählen nur mit dem Wert true, wie in der Karte).
// Ergebnis: Liste von Platzierungen
// { url, pos: [x, y, z] in glTF-Achsen (y oben, z nach vorn), drehY (Bogenmaß), groesse }.
// Montage-Regel der Häuser (BAUTEILE.md): mit start beginnen, je Level erst "entfernt" löschen,
// dann "ersetzt", "neu", "versetzt" nach ID setzen. Positionen absolut in Blender-Achsen, glTF = (x, z, -y).
import { MODELL_ORDNER, GRUND, STUFEN_MAX, BOTS } from './konfig.js';

// Gelungene Antworten bleiben für die Sitzung gemerkt; ein gescheiterter Versuch wird vergessen, damit der nächste
// „Haus zeigen“ neu lädt.
const jsonCache = new Map();
export function ladeJson(url) {
  if (!jsonCache.has(url)) {
    const versuch = fetch(url, { cache: 'no-cache' }).then((r) => {
      if (!r.ok) throw new Error(`${url}: ${r.status}`);
      return r.json();
    });
    jsonCache.set(url, versuch);
    versuch.catch(() => { if (jsonCache.get(url) === versuch) jsonCache.delete(url); });
  }
  return jsonCache.get(url);
}

const ausBlender = (x, y, z) => [x, z, -y];
const ganz = (v, max) => Math.max(0, Math.min(max, Math.round(Number(v) || 0)));

export async function hausTeile(index, level) {
  level = Math.max(1, Math.min(100, Math.round(Number(level) || 1)));
  if (level <= index.haus_einzeln.bis) {
    return [{ url: MODELL_ORDNER + index.haus_einzeln.muster.replace('{level}', level), pos: [0, 0, 0], drehY: 0, groesse: 1 }];
  }
  const gen = [...index.generationen].reverse().find((g) => level >= g.ab);
  const ordner = MODELL_ORDNER + gen.ordner + '/';
  const [start, stufen] = await Promise.all([ladeJson(ordner + 'start.json'), ladeJson(ordner + 'stufen.json')]);
  const teile = new Map(start.map((e) => [e.id, e]));
  for (let lv = gen.ab + 1; lv <= Math.min(level, gen.bis); lv++) {
    const s = stufen[String(lv)];
    if (!s) continue;
    for (const e of s.entfernt || []) teile.delete(typeof e === 'string' ? e : e.id);
    for (const art of ['ersetzt', 'neu', 'versetzt']) for (const e of s[art] || []) teile.set(e.id, e);
  }
  return [...teile.values()].map((e) => ({
    url: ordner + 'teile/' + e.teil + '.glb',
    pos: ausBlender(e.x || 0, e.y || 0, e.z || 0),
    drehY: ((e.drehung || 0) * Math.PI) / 180,   // Drehung um Blender-Z = um glTF-Y
    groesse: e.groesse || 1,
  }));
}

export async function grundTeile(index, b) {
  const g = (name, bx = 0, by = 0, bz = 0) => ({
    url: MODELL_ORDNER + index.grund.replace('{name}', name), pos: ausBlender(bx, by, bz), drehY: 0, groesse: 1,
  });
  const liste = [g('einfahrt'), g('namensschild')];
  const garten = ganz(b.garten, STUFEN_MAX.garten);
  if (garten) liste.push(g('garten_' + garten), g('hecke'), g('gartentor'), g('gartenschild'));
  const baum = ganz(b.baum, STUFEN_MAX.baum);
  if (baum) liste.push(g('baum_' + baum));
  const kueche = ganz(b.kueche, STUFEN_MAX.kueche);
  if (kueche) liste.push(g('kueche_' + kueche));
  const laden = ganz(b.laden, STUFEN_MAX.laden);
  if (laden) liste.push(g('laden_' + laden), g('ladenschild'));
  const herz = ganz(b.herz, STUFEN_MAX.herz);
  if (herz) {
    const plan = await ladeJson(MODELL_ORDNER + index.herz_teile);
    for (const t of plan[String(herz)] || []) liste.push(g('herz_' + t.teil, 0, 0, t.z || 0));
  }
  const mine = ganz(b.mine, STUFEN_MAX.mine);
  if (mine) liste.push(g('mine_' + mine));
  if (b.pool === true) liste.push(g('pool'), g('liege'), g('sonnenschirm'), g('leuchten'));
  const rover = ganz(b.rover, STUFEN_MAX.rover);
  for (let i = 0; i < rover; i++) liste.push(g('rover', i * GRUND.rover_abstand));
  if (BOTS.includes(b.bot)) liste.push(g('haustierplatz'), g('bot_' + b.bot));
  if (b.schiff === true) liste.push(g('raumschiff'));
  const drache = b.drache === true ? 1 : ganz(b.drache, STUFEN_MAX.drache);
  if (drache) {
    liste.push(g('nest'), g('drache'));
    if (drache > 1) liste.push(g('drache', GRUND.drache2_x));
  }
  if (b.heli === true) {
    const [lx, ly] = GRUND.landeplatz;
    liste.push(g('landeplatz', lx, ly), g('heli_privat', lx, ly, GRUND.heli_hoehe));
  }
  if (b.teich === true) liste.push(g('angelteich'));
  if (b.sport === true) liste.push(g('sportecke'));
  if (b.vitrine === true) liste.push(g('vitrine'));
  const steine = ganz(b.steine, STUFEN_MAX.steine);
  for (let i = 1; i <= steine; i++) liste.push(g('mondstein_' + i));
  if (['riesenrad', 'weihnachtsbaum', 'schneemann'].includes(b.parkfigur)) liste.push(g(b.parkfigur));
  return liste;
}
