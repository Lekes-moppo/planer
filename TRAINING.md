# Trainingsplaner im Zielplaner – Anleitung für Claude-Sessions

Der Trainingsplaner (geführtes Training mit Sprachansagen, Countdown-Ring und
animierten Strichmännchen) ist seit Dezember 2026 fest in den Zielplaner eingebaut.
**Diese Dateien hier sind die gültige Fassung.** Der alte Ordner `../trainingsplaner`
ist nur noch ein Archiv und wird nicht mehr gepflegt.

Zum Nutzer: Antworten auf Deutsch, ohne Fachjargon. Sparsam testen. Commit/Push nur auf Wunsch.
Nutzung vor allem am Android-Handy (installierte Web-App).

## Wo was liegt

| Datei | Inhalt |
|---|---|
| `js/training/tp-util.js` | kleine Hilfsfunktionen (`tp$`, `tpEsc`, Zeitformate) |
| `js/training/tp-store.js` | Datenformat, Umstellung alter Programme, **Beispiel-Programme** (`tpSamplePrograms`) |
| `js/training/tp-figures.js` | **Strichmännchen** (`TP_FIGS`) und Zuordnung Name → Figur (`TP_FIG_WORDS`) |
| `js/training/tp-voice.js` | Sprachausgabe, Pieptöne, Vibration, Bildschirm wach halten |
| `js/training/tp-ui.js` | Register `tpActions/tpForms/tpChanges/tpViews`, `tpRender`, Fenster von unten |
| `js/training/tp-views.js` | Programm-Übersicht, Einstellungen „Stimme & Ablauf“ |
| `js/training/tp-edit.js` | Programm-Editor und Übungs-Fenster |
| `js/training/tp-player.js` | Trainingsablauf, **Ansagen** (`tpAnnounce`), Ergebnis (`tpFinishResult`) |
| `js/training/tp-bridge.js` | Verbindung zum Zielplaner: Ebene öffnen/schließen, Zurück-Taste, Ergebnis → Termin |
| `css/training.css` | Gestaltung (alles `tp-…`, Farben `--tp-…`) |
| `js/programs.js` | Programmliste unter „Mehr“, Einplanen, Abhakliste im Termin (`snapExercises`) |

Alles Eigene beginnt mit `tp` (Funktionen, CSS-Klassen, `data-action="tp-…"`).
Die Trainingsplaner-Skripte stehen in `index.html` vor `app.js`, `tp-bridge.js` als letztes.
Bei jeder Änderung in `sw.js` die Cache-Nummer erhöhen (neue Dateien auch in `ASSETS` eintragen).

## Daten

- Programme liegen in `db.programs` (laufen über Cloud-Sync mit):
  `{ id, name, emoji, notes, createdAt, exercises:[{ id, name, type:'time'|'reps', duration, reps, sets, rest, sides, hint, icon, figure }] }`
- Im Termin steht eine **Kopie** als `{ name, sets, reps, done }` (Text, z. B. `"2"`, `"40 s je Seite"`),
  erzeugt mit `tpExerciseToZiel()`.
- Fertiges Training → `tpApplyResult()` setzt den Termin auf erledigt bzw. legt einen erledigten
  Sport-Termin an; die Notiz wird Tagesnotiz am Termin.
- Stimme, Lautstärke usw. nur lokal pro Gerät: `localStorage["trainingsplaner.v1.settings"]`.

## Neue Figur (Strichmännchen) anlegen

In `js/training/tp-figures.js` einen Eintrag in `TP_FIGS` ergänzen:

```js
meinefigur: { name:'Deutscher Übungsname', dur:2.6, sides:false, hint:'Kurzer Ausführungstipp.', poses:[
  { h:[x,y], n:[…], m:[…], p:[…], e1:[…], w1:[…], e2:[…], w2:[…], k1:[…], f1:[…], k2:[…], f2:[…] },
  { …zweite Haltung… },
  { …wieder erste Haltung, damit die Schleife rund läuft… } ] },
```

- Zeichenfläche 120 × 100, **Boden bei y = 90**, Blick nach rechts.
- Gelenke: `h` Kopf, `n` Hals/Schulter, `m` Rückenmitte (Kontrollpunkt der Rückenkurve), `p` Hüfte,
  `e1/w1` Ellbogen/Hand vorn, `e2/w2` hinten (blass), `k1/f1` Knie/Fuß vorn, `k2/f2` hinten.
- Grob-Längen: Rumpf ≈ 28, Oberarm ≈ 14, Unterarm ≈ 13, Oberschenkel ≈ 18, Unterschenkel ≈ 18.
- Vorlagen zum Abwandeln: `TP_STAND` (stehend), `TP_QUAD` (Vierfüßler), `TP_HIGHPLANK`; mit `tpP(basis, {änderungen})`.
- `dur` = Sekunden für einen Durchlauf; `linear:true` für gleichmäßige Kreisbewegungen.
- Zusätzlich in `TP_FIG_WORDS` ein Suchwort eintragen, damit die Figur automatisch zum Namen passt
  (spezielle Begriffe vor allgemeinen, z. B. „Seitstütz“ vor „Stütz“).
- Die Figuren sollen **einfache schwarze Strichmännchen** bleiben (so gewünscht; keine Farben, kein 3D).

Prüfen: alle Figuren in einem Raster rendern (headless Edge, `svg.pauseAnimations(); svg.setCurrentTime(t)`)
und zu zwei Zeitpunkten als Bild ansehen.

## Neues Beispiel- oder Nutzer-Programm

Programme legt der Nutzer normalerweise selbst im Editor an (Mehr → Trainingsprogramme → „+ Programm“).
Soll Claude eines vorbereiten: in `tpSamplePrograms()` ergänzen **reicht nicht** für bestehende Nutzer
(Beispiele werden nur einmal eingefügt, Merker `db.tpSamplesAdded`). Besser: Programm als Objekt im obigen
Format bauen und dem Nutzer zeigen, wie er es übernimmt, oder eine einmalige Ergänzung mit eigenem Merker einbauen.

## Ansagen (Stand Dez. 2026, so gewünscht)

- Vorbereitung/Pause: nur kurz die nächste Übung („Als Nächstes: Brücke, 45 Sekunden.“), kein Wort „Pause“.
- Start: „Los geht's!“, nach 2 s der Tipp (nur im ersten Satz/auf der ersten Seite).
- „Halbzeit“ ab 60 s, „Noch 10 Sekunden“ ab 25 s, Pieptöne bei 3-2-1.
- Seitenwechsel: 10 Sekunden (`TP_SIDE_SWITCH`).

## Testen

Testseite im Scratchpad bauen: `index.html` kopieren, Pfade absolut machen, vor den Skripten Testdaten in
`localStorage["zielplaner.v2"]` legen, `speechSynthesis.speak` abfangen, Prüfskript vor `</body>`.
Headless Edge mit `--dump-dom` bzw. `--screenshot` (Handy-Breite über `<iframe style="width:400px">`,
weil das Fenster nicht schmaler als ca. 500 px wird).
