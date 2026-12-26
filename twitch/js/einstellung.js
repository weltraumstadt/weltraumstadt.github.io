// Woher die Seite den Stand holt (MASTER_ENTSCHEIDE B.31, Format: STAND_FORMAT_3.md). Ändert sich die Adresse, muss sie auch
// in index.html in der Inhaltsregel (Content-Security-Policy, connect-src) geändert werden; der Paketbau setzt beides aus
// der Zuordnung ein, werkzeuge/pruefen_twitch.py prüft beides.
export const STAND_URL = 'https://raw.githubusercontent.com/weltraumstadt/weltraumstadt.github.io/stand/stand.json';

// Nur mit ?beispiel=1 in der Adresse (Prüfung am eigenen Rechner): erfundene Einträge neben index.html.
export const BEISPIEL_URL = 'stand_beispiel.json';

// Takt des Spiels (zuordnung.json, seite.takt_s = 300). So oft holt die offene, sichtbare Seite den Stand neu.
export const TAKT_MINUTEN = 5;

// Der Stream gilt nur als laufend, wenn der Stand es sagt und jünger ist als so viele Minuten. Im ruhigen Stream schickt das Spiel
// spätestens alle 10 bis 11 Minuten einen Stand, und GitHub hält ihn bis zu 5 Minuten im Zwischenspeicher: darum 20 und nicht 15.
export const LIVE_MINUTEN = 20;
// So weit darf die Zeit des Stands vor der Uhr des Zuschauers liegen (Uhren gehen verschieden), sonst gilt er nicht als frisch.
export const VORAUS_MINUTEN = 5;

// Steht der gesuchte Name noch nicht im Stand (gerade eingezogen), sieht die Seite so oft nach und nach so vielen Minuten
// wieder im gewöhnlichen Takt.
export const NACHSEHEN_SEKUNDEN = 60;
export const NACHSEHEN_MINUTEN = 15;

// Kommt nach so vielen Sekunden keine ganze Antwort (etwa Netzwechsel am Handy), bricht die Seite den Abruf ab.
export const STAND_ZEITGRENZE_SEKUNDEN = 20;

// Größere Standdateien gelten als nicht erreichbar.
export const STAND_MAX_BYTE = 5 * 1024 * 1024;

// So viele Häuser stehen in der Rangliste und in „Diese Woche“.
export const RANG_ZEILEN = 50;
export const WOCHE_ZEILEN = 10;
