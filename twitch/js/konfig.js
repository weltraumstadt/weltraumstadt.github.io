// Feste Werte der 3D-Ansicht. Lieferordner stehen nur in werkzeuge/modelle_kopieren.py, die Seite liest modelle/index.json.
// Woher der Stand kommt, steht in einstellung.js.

export const MODELL_ORDNER = 'modelle/';

// Grundstück Entwurf 3 (vorlagen/grundstueck.json), Blender-Achsen: x rechts, y nach hinten, z hoch, Meter, Ursprung Hausmitte.
export const GRUND = {
  bereich: [-9.6, 9.6, -16.75, 5.0],     // x0, x1, y0 (Straße), y1
  weg: [-1.2, 1.2, -16.75, -4.95],
  hausplatte: 4.95,
  landeplatz: [7.3, -10.95],             // Mitte des Feldes "Helikopter-Landeplatz"
  heli_hoehe: 0.12,                      // Helikopter steht auf der Platte (lieferung_23/BERICHT.md)
  rover_abstand: 1.27,                   // Platz 2 bis 4 je 1,27 m nach rechts (lieferung_27/BERICHT.md)
  drache2_x: 1.954,                      // zweiter Drache (lieferung_26/BERICHT.md)
};

// Grenzen der Stufen (Format STAND_FORMAT_3.md)
export const STUFEN_MAX = { garten: 5, baum: 10, kueche: 10, laden: 5, herz: 20, mine: 6, rover: 4, steine: 7, drache: 2 };
export const BOTS = ['antenne', 'tuch', 'giesskanne'];

// Muster für „In 3D ansehen“ (Ansicht Mitmachen): ein kleines Haus mit genau diesem Teil. felder wie im Stand,
// nah: Modelle, auf die der Blick geht (leer = ganzes Grundstück).
export const MUSTER_HAUS = { level: 12, farbe: '#ffab3d' };
export const MUSTER = {
  farbe: { titel: 'Neue Hausfarbe', felder: { farbe: '#8a4fc8' }, nah: [] },
  bot: { titel: 'Bot am Haus', felder: { bot: 'antenne' }, nah: ['bot_antenne'] },
  rover: { titel: 'Rover vor dem Haus', felder: { rover: 4 }, nah: ['rover'] },
  laden: { titel: 'Eigener Laden', felder: { laden: 5 }, nah: ['laden_5', 'ladenschild'] },
  garten: { titel: 'Garten am Haus', felder: { garten: 5 }, nah: ['garten_5', 'gartentor'] },
  drache: { titel: 'Kleiner Drache', felder: { drache: 1 }, nah: ['nest', 'drache'] },
  statue: { titel: 'Treue-Statue', felder: { herz: 20 }, nah: ['herz_'] },
  baum: { titel: 'Großer Baum', felder: { baum: 10 }, nah: ['baum_10'] },
  teich: { titel: 'Angelteich', felder: { teich: true }, nah: ['angelteich'] },
  kueche: { titel: 'Küche und Grill', felder: { kueche: 10 }, nah: ['kueche_10'] },
  pool: { titel: 'Pool', felder: { pool: true }, nah: ['pool', 'liege', 'sonnenschirm'] },
  sport: { titel: 'Sportecke', felder: { sport: true }, nah: ['sportecke'] },
  steine: { titel: 'Mondsteine', felder: { steine: 7 }, nah: ['mondstein_'] },
};
