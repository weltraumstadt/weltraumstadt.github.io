// Woher die Seite den Stand holt (MASTER_ENTSCHEIDE B.31). Das Spiel lädt die Standdatei als einzige Datei in den
// Zweig "stand" der Ablage weltraumstadt/weltraumstadt.github.io. Ändert sich die Adresse, muss sie auch in index.html
// in der Inhaltsregel (Content-Security-Policy, connect-src) geändert werden; werkzeuge/pruefen_twitch.py prüft beides.
export const STAND_URL = 'https://raw.githubusercontent.com/weltraumstadt/weltraumstadt.github.io/stand/stand.json';

// Nur mit ?beispiel=1 in der Adresse (Prüfung am eigenen Rechner): erfundene Einträge neben index.html.
export const BEISPIEL_URL = 'stand_beispiel.json';

// Takt des Spiels (zuordnung.json, seite.takt_s = 300), nur für den Satz unter dem Stand.
export const TAKT_MINUTEN = 5;

// Bleibt die Seite offen: ein Stand, der länger als so viele Minuten im Browser liegt, wird beim nächsten
// „Haus zeigen“ oder neuen #Code neu geholt (GitHub hält die Datei selbst etwa 5 Minuten zwischen).
// Gilt nicht, solange der Code noch nicht im Stand steht (Nachsehen unten): dann holt „Haus zeigen“ immer neu.
export const NEU_HOLEN_MINUTEN = 5;

// Steht der Code noch nicht im Stand (Link ganz neu, MASTER_ENTSCHEIDE B.33): die Seite holt den Stand so oft neu
// (immer dieselbe Adresse, nur solange die Seite sichtbar ist) und hört nach so vielen Minuten ohne Treffer auf.
export const NACHSEHEN_SEKUNDEN = 60;
export const NACHSEHEN_MINUTEN = 15;

// Kommt auf eine Anfrage nach so vielen Sekunden keine ganze Antwort (etwa Netzwechsel am Handy), bricht die Seite sie
// ab; das zählt wie ein gescheiterter Versuch.
export const STAND_ZEITGRENZE_SEKUNDEN = 20;

// Größere Standdateien gelten als nicht erreichbar (das Spiel schreibt bei 2.000 Häusern etwa 0,7 MB).
export const STAND_MAX_BYTE = 5 * 1024 * 1024;

// Ist der Stand älter, steht dabei: Gerade läuft kein Stream.
export const ALT_STUNDEN = 24;
