# Sonnensystem-Simulator

Webbasierte 3D-Simulation der Himmelskörper im Sonnensystem. Die Anwendung läuft
komplett im Browser: Es gibt keine Server-Logik. Alle Positionen berechnet die enthaltene
N-Körper-Engine (`engine/`) clientseitig. Sie ist die einzige Quelle für Physik, Körperdaten und Zeit.

## Funktionen

- Sonne, acht Planeten, Ceres, Pluto und 37 Monde (48 Körper) als 3D-Modelle (three.js)
- Newtonsche N-Körper-Simulation (Velocity-Verlet) mit Anfangszuständen von JPL Horizons
- Start aus einem mitgelieferten Snapshot (`public/data/snapshot.json`), ohne Netzwerkzugriff
- Datumsfeld oben im Panel: zeigt das laufende Simulationsdatum (UTC), bei langsamem Zeitraffer (unter 2 Std/s) zusätzlich die Uhrzeit. Eine Eingabe springt zu diesem Zeitpunkt: Die App lädt die mitgelieferten Horizons-Zustände des Monats (`public/data/months/jjjj-mm.json`, Monatserster 00:00 UTC, Februar 1972 bis Januar 2050) und rechnet ab dem Monatsersten bis zum gewählten Tag und zur gewählten Uhrzeit vor (Fortschritt in der Statuszeile). Kein Netzwerkzugriff auf Horizons zur Laufzeit.
- „Zurücksetzen“ setzt nur Ansicht und Anzeigeoptionen zurück. Datum, Zustand, Fokus und Beobachter bleiben.
- Zeitraffer von 1 Minute bis 1000 Tagen pro Sekunde (bei hoher Last begrenzt), Pause per Button oder Leertaste
- Aufklappbare Körperliste (Planeten mit ihren Monden) zum Fokussieren. Der fokussierte Körper zeigt keine Bahnspur. Körper in der 3D-Szene und im Schema lassen sich nicht anklicken; das Schema dient nur der Anzeige.
  Der Beobachter wird im Infobereich über „Als Beobachter setzen“ bzw. „Beobachter lösen“ umgeschaltet (die Kamera fliegt mit ihm mit; der Körper bleibt sichtbar, nur seine Bahnspur entfällt, Monde bleiben sichtbar). Das 👁 in der Körperliste markiert ihn.
- Für den fokussierten Körper: Infotext mit Umlaufzeit, Bahnexzentrizität, Bahnneigung und Achsneigung (Winkel zwischen Drehachse und Ekliptik-Normale, bei Körpern mit bekannter Rotation) sowie live Entfernung und Geschwindigkeit relativ zum Eltern-Körper. Die Bahnneigung ist bei Planeten und Zwergplaneten gegen die Ekliptik, bei Monden gegen den Äquator des Mutterplaneten (beim Erdmond gegen die Ekliptik)
- Checkbox „Debug-Modus“: blendet im Infotext die Position des fokussierten Körpers (Ekliptik, Ursprung Baryzentrum) sowie seine Entfernung zum Beobachter ein (ist ein Körper als Beobachter gesetzt, steht dort „Entfernung zu <Name>“); Position und Entfernung sind adaptiv formatiert: ab 1000 km mit Zehnerpotenz in 3er-Schritten (z. B. `· 10⁶ km`), die Koordinaten teilen sich eine Einheit. Darunter zeigt ein kleines Liniendiagramm die Entfernung zum Beobachter über die Zeit, ohne Zeitbegrenzung (Datum auf der Zeitachse). Beim Überfahren mit der Maus zeigt ein Tooltip Entfernung und Zeitpunkt (UTC) des nächsten Messpunkts. Es wird beim Wechsel des Fokus geleert. Außerdem zeigt jeder sichtbare Körper im Debug-Modus einen 3D-Pfeil (Zylinder und Kegel) in seiner Farbe mit 25 % Deckkraft. Er zeigt in Richtung der Geschwindigkeit relativ zum Eltern-Körper, seine Länge wächst mit dem Betrag. Ebenfalls nur im Debug-Modus zeigt jeder Körper mit bekannter Rotation seine Rotationsachse (Linie durch den Körper, Richtung des Nordpols) und eine Gitterkugel in seiner Farbe mit 25 % Deckkraft. Die Kugel hat etwas mehr Radius als der Körper und dreht sich mit der Rotationsperiode um die Achse; bei rückläufiger Rotation läuft sie rückwärts. Ihr dicker Längenkreis ist der Nullmeridian und liegt wie die Oberflächenkarte beim Meridianwinkel W = W₀ + Eigenrotation (bei der Erde ist das Greenwich).
- Checkbox „Schema-Ansicht anzeigen“ (nur sichtbar, wenn der Debug-Modus an ist; ist der Debug-Modus aus, ist sie aus): Oben mittig erscheint ein 260 × 260 px großes Fenster mit der Ekliptik von oben. Es zeigt die Körper als maßstäbliche Kreise (mit Mindestgröße in Pixeln, damit kleine Monde sichtbar bleiben; diese Mindestgröße gilt nur im Schema und ist unabhängig vom Größen-Slider), ihre Bahnspuren in der Körperfarbe, den Sichtkegel der Kamera als zwei Strahlen mit Füllung, deren Deckkraft zur Ferne hin abnimmt, einen roten Bogen quer zur Blickrichtung für die nahe Schnittebene (alles näher am Auge wird nicht gezeichnet), und eine gestrichelte Linie zwischen Fokus und Beobachter (nur wenn beide gesetzt und verschieden sind). Die 3D-Ansicht bleibt daneben unverändert. Der Schieber oben im Fenster zoomt das Schema logarithmisch: am engen Ende ist das Fenster etwa 1 Mio. km breit (Erde–Mond gut sichtbar), am weiten Ende 200 AU (alle Körper bis Pluto). Unten im Fenster steht die Breite als Entfernung in km. Die Mitte des Fensters ist der Beobachter, wenn einer gesetzt ist, sonst das Baryzentrum. Monde erscheinen im Schema immer, unabhängig von „Monde anzeigen“. Namen im Schema richten sich nach „Namen anzeigen“, wie in der 3D-Ansicht.
- Jeder Planet, Zwergplanet und Mond lässt sich in der Liste einzeln ausblenden; beim Ausblenden eines Planeten werden auch seine Monde abgehakt (ausgeschaltet). Ausnahme: Ist ein Mond Fokus oder Beobachter, bleibt er eingeschaltet, auch wenn sein Planet ausgeblendet wird. Der Sammel-Schalter für Monde wirkt auf alle Monde. Ausgeblendete Körper werden weiter berechnet.
- Beobachterposition unten links in Ekliptik-Koordinaten (km, Ursprung Baryzentrum); darüber steht, auf welchem Körper der Beobachter ist („Beobachter: Erde“, bzw. „frei“). Die Werte x, y, z sind editierbar: Eingabe mit Enter oder Verlassen des Feldes setzt die Kamera dorthin, der Fokus bleibt bestehen und der Beobachter-Modus endet. Komma und Punkt sind als Dezimaltrennzeichen erlaubt. Ungültige Eingaben werden verworfen. Ohne Linie (kein Beobachter oder kein Fokus, bzw. Beobachter = Fokus) gelten die Zoomgrenzen weiterhin und korrigieren die Position beim nächsten Frame. Der Blickwinkel (Sichtfeld, 1°–75°, Standard 50°) lässt sich im Panel über den Slider „Blickwinkel“ einstellen und wird wie die übrigen Einstellungen gespeichert. Als Mindestabstand gilt bei gesetztem Beobachter dessen Radius, sodass die Kamera nicht in ihn hineinzoomen kann. Sind Beobachter und Fokus gesetzt und verschieden, liegt die Kamera immer auf der Linie Beobachter → Fokus und schaut auf den Fokus, auch wenn sich beide bewegen. Drehen und Verschieben sind dann aus. Nur das Mausrad ändert die Position entlang der Linie: hinein bis zum Fokus, hinaus bis zum Höchstabstand; die Kamera darf dabei hinter dem Beobachter liegen und durch ihn hindurchfahren. Beim Setzen des Beobachters startet sie im Mittelpunkt des Beobachters. Die nahe Schnittebene liegt dann bei 4 × dessen Anzeige-Radius, ohne Beobachter bei 100.000 km; dadurch ist der Beobachter beim Start nicht sichtbar und erscheint erst beim Herauszoomen. Ohne Fokus oder mit Beobachter = Fokus bleibt das bisherige Verhalten.
- Ein-/ausblendbare Bahnspuren und Namensschilder
- Saturnringe
- Die Ansicht steht in der Adresse und lässt sich als Link teilen: Fokus, Beobachter, Zeitraffer, Blickwinkel, Pause, Musik, alle Anzeige-Checkboxen, Größenfaktor, eingeklapptes oder ausgeklapptes Panel, ausgeblendete Körper und der Versatz der Kamera auf der Linie Beobachter → Fokus. Die Adresse wird bei jeder Änderung aktualisiert. Fehlende Parameter gelten mit den Standardwerten, ungültige werden ignoriert. Die freie Kamera steht nicht in der Adresse und wird nach dem Neuladen nicht wiederhergestellt. Datum und Körperzustände (Positionen, Geschwindigkeiten) bleiben über den Browser-Speicher (`localStorage`) erhalten, wie bisher: Gespeichert wird alle 5 Sekunden und nach einem Sprung über das Datumsfeld. Ist der Eintrag ungültig oder unvollständig, wird der Snapshot (J2000.0) geladen.

## Technik

- TypeScript (strict)
- [three.js](https://threejs.org/) für Rendering und Steuerung
- [Vite](https://vite.dev/) als Dev-Server und Bundler
- [Vitest](https://vitest.dev/) für Tests

## Voraussetzungen

- Node.js 22 oder neuer
- npm

## Installation und Start

```bash
npm install
npm run dev
```

Danach die im Terminal angezeigte URL (standardmäßig `http://localhost:5173`) öffnen.

### Basispfad (Unterverzeichnis)

Die App läuft standardmäßig unter `/`. Liegt sie unter einem Unterpfad (z. B. GitHub Pages unter
`/solar_system_simulator/`), setzt man den Basispfad über die Umgebungsvariable `APP_BASE`:

```bash
APP_BASE=/solar_system_simulator/ npm run build
APP_BASE=/solar_system_simulator/ npm test
```

Der Wert gilt für Dev-Server, Build und Tests gleichermaßen. Ohne `APP_BASE` gilt `/`.
Die Tests prüfen den Unterpfad, daher sollten sie vor einer Veröffentlichung auch mit `APP_BASE` laufen.

## Skripte

| Befehl            | Zweck                                          |
| ----------------- | ---------------------------------------------- |
| `npm run dev`     | Entwicklungsserver mit Hot Reload              |
| `npm run build`   | Typprüfung und Produktionsbuild nach `dist/`   |
| `npm run preview` | Produktionsbuild lokal ansehen                 |
| `npm run typecheck` | Nur TypeScript-Typprüfung                    |
| `npm test`        | Unit-Tests einmal ausführen (auch mit `APP_BASE`) |
| `npm run test:live` | Engine-Tests gegen die echte Horizons-API    |
| `npm run snapshot` | Startzustand J2000.0 neu von Horizons laden     |
| `npm run months` | Monatsdateien 1972-02 bis 2050-01 von Horizons laden (fehlende ergänzen) |
| `npm run build:engine` | Engine nach `engine/dist/` übersetzen     |

## Bedienung

| Eingabe                | Aktion                          |
| ---------------------- | ------------------------------- |
| Linke Maustaste ziehen | Kamera drehen (blendet das Ekliptik-Raster ein) |
| Mausrad                | Zoomen                          |
| Rechte Maustaste ziehen| Verschieben                     |
| Klick in der Körperliste | Körper fokussieren (▸ klappt Monde auf) |
| Touch: Ein Finger ziehen | Kamera drehen                 |
| Touch: Zwei Finger zusammen/auseinander | Zoomen (auf der Beobachter-Linie: Versatz entlang der Linie) |
| Touch: Zwei Finger ziehen | Verschieben                   |
| Leertaste              | Pause umschalten                |
| Tab / Umschalt+Tab     | Zwischen Schaltern, Checkboxen und Reglern wechseln |
| Leertaste / Enter      | Fokussierten Schalter oder Checkbox betätigen |
| AltGr+B                | Bahnen anzeigen umschalten      |
| AltGr+N                | Namen anzeigen umschalten       |
| AltGr+T                | Ekliptik-Raster umschalten      |
| AltGr+M                | Monde anzeigen umschalten       |
| AltGr+R                | Oberflächentexturen umschalten  |
| AltGr+D                | Debug-Modus umschalten          |
| AltGr+S                | Schema-Ansicht umschalten (nur mit Debug-Modus) |
| AltGr+P                | Pause umschalten                |
| AltGr+Z                | Ansicht zurücksetzen            |
| AltGr+F                | Fokus lösen                     |
| AltGr+Umschalt+U       | Panel ein-/ausklappen           |

## Projektstruktur

```
index.html              HTML-Gerüst und UI-Elemente
engine/                 Eigenständige N-Körper-Engine, siehe engine/README.md
public/data/            Startzustand J2000.0 (npm run snapshot)
public/data/months/     Horizons-Zustände je Monatserster (npm run months)
scripts/                Skripte zum Erzeugen von Snapshot und Monatsdateien
src/
  main.ts               Einstiegspunkt: Renderer, Kamera, UI, Animationsschleife
  style.css             Styles für Overlay und Labels
  simulation/           Anbindung an die Engine, ohne three.js (gut testbar)
    bodyTree.ts         Eltern-Kind-Baum für die Körperliste
    format.ts           Formatierung von Entfernung und Geschwindigkeit (adaptive Zehnerpotenz)
    bodies.ts           Darstellungsdaten, Körperart (Stern, Planet, Zwergplanet, Mond); Name, Radius, Eltern-Körper stammen aus dem Engine-Katalog
    runner.ts           Zeitschritt-Wahl und Schrittbudget pro Frame
    layout.ts           Maßstab, Größenfaktor und Umrechnung zwischen km und Szenen-Einheiten
    observerLine.ts     Kameraposition auf der Linie Beobachter → Fokus
    trail.ts            Ringpuffer für Bahnspuren
    snapshot.ts         Laden und Prüfen des Snapshots
    monthlyData.ts      Monatsbereich, Dateiadressen, Datums- und Uhrzeitfeld
    persistence.ts      Speichern und Wiederherstellen des Simulationszustands im Browser
    time.ts             Zeitraffer und Schwelle für die Uhrzeitanzeige
    schematic.ts        Geometrie der Schema-Ansicht: Sichtkegel, Fensterposition, Zoom-Umrechnung
  scene/                three.js-Darstellung
    solarSystem.ts      Aufbau der Szene, Bahnspuren, Ringe, Positionsupdate
    schematic.ts        Schema-Fenster: Kreise, Bahnen, Sichtkegel und Verbindungslinie in der Ekliptik
    starfield.ts        Sternenhimmel
tests/                  Vitest-Tests für die App-Logik (Engine-Tests in engine/tests/)
```

## Hinweise zu Maßstab und Daten

- Abstände und Körpergrößen sind maßstäblich (1 AU = 100 Szenen-Einheiten). Der Slider „Größe“ (logarithmisch,
  0,1× bis 10×, Standard 1× = Originalgröße) skaliert alle Körper mit demselben Faktor, die Abstände bleiben gleich.
  So bleiben die Größenverhältnisse erhalten, z. B. für Sonnenfinsternisse bei 1×. Körper, die dabei kleiner als
  wenige Pixel wären, werden als Punkt gezeichnet.
- Das optionale Ekliptik-Raster (Checkbox „Ekliptik-Raster anzeigen“) liegt in der Ebene Z = 0 und passt sich der
  Zoomstufe an, ähnlich Millimeterpapier. Jede Zehnerpotenz in km (100 000 km bis 100 Mrd. km) ist eine Stufe, die
  eingeblendet wird, sobald ihr Linienabstand auf dem Bildschirm lesbar ist, und wieder verschwindet, wenn er zu dicht wird.
  Beim Drehen mit der linken Maustaste erscheint das Raster auch dann, wenn die Checkbox aus ist; nach dem Loslassen gilt wieder die Checkbox.
- Bahnlinien sind Spuren der berechneten Positionen und wachsen nach dem Start erst an. Jeder Punkt verblasst
  linear über eine Umlaufzeit seines Körpers: volle Deckkraft (0,35) beim Entstehen, halbe nach einem halben
  Umlauf, null nach einer Umlaufzeit. Punkte mit Deckkraft null sind unsichtbar.
- Reine Newton-Gravitation mit Punktmassen: keine Relativistik, keine Gezeiten. Jeder Körper wirkt auf jeden
  anderen, auch ausgeblendete. Die Abweichung zu Horizons wächst mit der Simulationsdauer.
- Die Lage der inneren Monde (Phobos, Mimas, Deimos, Enceladus, Miranda) ist nach etwa einem Jahr nicht mehr
  verlässlich, weil der Zeitschritt sie nur grob auflöst. Details und Messwerte: [engine/README.md](engine/README.md).
- Der Zeitschritt richtet sich nach dem kürzesten Umlauf (Phobos). Bei sehr hohem Zeitraffer läuft die
  Simulation daher langsamer als angezeigt; die App weist darauf hin.
- Ohne gespeicherten Zustand startet die App bei J2000.0 (`public/data/snapshot.json`). Andere Zeitpunkte
  zwischen 01.02.1972 und 01.01.2050 wählst du im Datumsfeld. Planeten und Erdmond liegen nach bis zu einem Monat
  Vorrechnen wenige km neben Horizons, innere Monde verlieren dabei schon die Phase (Messwerte in
  [engine/README.md](engine/README.md)).
- Die Monatsdateien (936 Stück, je etwa 8 KB) sind im Repository enthalten. Neu erzeugt werden sie nur, wenn sich der
  Katalog oder das Format ändert (`npm run months` nach dem Löschen von `public/data/months/`).
- Die Rotation der Körper ist für J2000.0 festgelegt (Polrichtung fest, ohne Präzession). Der Nullmeridian folgt
  der Zeit, ist aber nur nahe J2000.0 exakt.

## Oberflächentexturen

Die Checkbox „Oberflächentexturen anzeigen“ schaltet alle Karten und Ringtexturen zwischen Bild und Vollfarbe um.
Der Sternenhimmel ist keine Textur, sondern wird aus Katalogdaten gezeichnet: 41 410 Sterne bis Helligkeit 8 aus
dem HYG-Like-Subset von AT-HYG v3.2 (CC BY-SA 4.0, `public/data/stars.json`) sowie 88 Sternbilder mit Linien und
deutschen Namen aus d3-celestial (BSD-3-Clause, `public/data/constellations.json`). Erzeugt mit `npm run sky`.
Die Checkbox „Himmelsgewölbe anzeigen“ steht oberste Ebene der Körperliste, direkt über der Sonne. Sie blendet Sterne,
Sternbildlinien und Sternbild-Namen gemeinsam aus. „Namen anzeigen“ betrifft nur die Körpernamen. Die Sterne sind im
Äquatorsystem J2000.0 eingetragen (oben liegt der Himmelsnordpol, Achsen aus `src/simulation/sky.ts`, Umrechnung aus
der Engine). Der Schalter steht in der Adresse (`sky=1` bzw. `sky=0`) und wird wie die übrigen Anzeigeoptionen im
gespeicherten Ansichtsstand festgehalten, nicht im Simulationszustand.

Die Erdkarte liegt lokal unter `public/textures/earth_8k.jpg` (NASA Blue Marble 2002, Public Domain, 8192×4096,
Nullmeridian in der Bildmitte). Sonne, Planeten, Pluto und Mond laden ihre Oberflächenkarte zur Laufzeit von
externen Servern (URLs in `src/simulation/surfaces.ts`). Mond stammt aus den three.js-Beispieltexturen, die übrigen aus dem
Repository `threex.planets` (MIT-Lizenz für den Code). Die Herkunft der Bilder ist in beiden Fällen nicht
eindeutig dokumentiert. Vor einer Veröffentlichung sollten die Lizenzen der Karten geprüft werden.
Io, Europa, Ganymed, Kallisto, Phobos, Deimos und Titan haben Karten als eingebettete Data-URLs
(`src/simulation/surfaceMaps.ts`). Sie stammen aus NASA-Fotos (Public Domain) und sind grob zu Äquatorkarten umgerechnet.
Ganymed ist ein Ausschnitt aus einer Geologiekarte (Mosaikbereich, Zylinderprojektion). Kallisto ist ein Foto von
schoepfung.eu, dessen Lizenz nicht geklärt ist; vor einer Veröffentlichung muss sie geklärt oder die Karte ersetzt werden.
Phobos und Deimos sind nicht kugelförmig: Die Silhouette aus dem Foto dient als Umriss, die Rückseite ist aus der
Vorderseite abgeleitet. Die Rückseiten aller Karten sind nicht fotografiert. Die Rotationswerte für Ganymed, Kallisto,
Phobos und Deimos stammen aus dem Gedächtnis und sind nicht online geprüft. Ceres hat keine Karte und bleibt einfarbig.
Die Ringe von Saturn und Uranus haben Farb- und Alphastreifen
aus demselben Repository. Uranus hat jetzt einen Ring, der vorher fehlte.

## Hintergrundmusik

Die Checkbox „Hintergrundmusik“ spielt ein Stück in Endlosschleife ab. Sie ist beim ersten
Start ausgeschaltet und wird gespeichert (Format-Version 5, Stände der Versionen 3 und 4 werden übernommen). Die Wiedergabe beginnt
erst nach einer Nutzeraktion, weil der Browser Autoplay blockiert.

Das Stück liegt als statisches Asset unter `public/audio/space-ambient-background-music.mp3`
(sigmamusicart). Die Wiedergabe steht in `src/audio/hintergrundMusik.ts`.

## Lizenz

ISC
