# Agenten-Anweisungen

Dieses Projekt ist eine rein clientseitige TypeScript-Anwendung mit three.js und Vite.

## Grundregeln

- **Keine Server-Logik.** Alles läuft im Browser. Keine Backend-Dienste. Die App startet aus dem
  statischen Asset `public/data/snapshot.json`. Zur Laufzeit gibt es nur einen vom Nutzer ausgelösten
  Abruf von JPL Horizons (Button „Von JPL Horizons laden“). Neue Abhängigkeiten nur, wenn sie clientseitig sinnvoll sind.
- **Die Engine ist die einzige Quelle für Physik, Körperdaten und Zeit.** `src/` rechnet nichts nach,
  sondern stellt nur dar.
- Sprache: Texte in der UI und in der README sind Deutsch. Code-Bezeichner und Kommentare sind Deutsch
  oder Englisch, bleib innerhalb einer Datei konsistent (aktuell: Kommentare auf Deutsch).
- TypeScript im `strict`-Modus. Keine `any`-Typen ohne Not.
- Kein Kommentar, der nur wiederholt, was der Code sagt.

## Architektur

- `engine/` ist die eigenständige N-Körper-Engine (Katalog, Integratoren, Horizons-Client, Zeit). Berechnung,
  Modellgrenzen und Messwerte stehen in `engine/README.md`; bei Änderungen an der Physik dort nachführen.
  `src/` importiert sie direkt aus `engine/src/index.js`. Die Engine importiert nie etwas aus `src/`.
- `src/simulation/` enthält Anbindung und reine Logik ohne three.js oder DOM (Runner, Layout, Bahnspur,
  Snapshot). Diese Module müssen mit Vitest testbar bleiben.
- `src/scene/` enthält alles, was three.js-Objekte erzeugt.
- `src/main.ts` verbindet Szene, Kamera, UI-Elemente und die Animationsschleife. Keine Simulationsformeln hier.
- Neue Himmelskörper werden im Engine-Katalog (`engine/src/astronomy/CelestialBodyCatalog.ts`) ergänzt,
  Eltern-Körper vor ihren Kindern. Ihr Aussehen steht in `src/simulation/bodies.ts` (`PLANET_APPEARANCE`
  bzw. `MOON_APPEARANCE`). Danach `npm run snapshot` ausführen.
- Das Snapshot-Asset wird mit `npm run snapshot` erzeugt. Die Anfangszustände gelten immer für J2000.0
  (01.01.2000, JD 2451545.0 TDB). Ein anderes Datum ist nicht vorgesehen.

## Einheiten

- Engine: km, km/s, Sekunden, Ekliptik J2000, Ursprung Baryzentrum. Zeit als `Epoch` (TDB).
- Szene: 1 AU = `AU_SCALE` (100) Szenen-Einheiten. Änderungen nur über diese Konstante (`src/simulation/layout.ts`).
- Koordinaten: Die Ekliptik-Z-Achse wird auf three.js-Y abgebildet (`displayOffset`).
- Positionen sind in der Szene relativ zum Eltern-Körper gesetzt (Gruppen-Hierarchie).

## Befehle

```bash
npm install          # Abhängigkeiten
npm run dev          # Entwicklungsserver
npm run typecheck    # tsc --noEmit
npm test             # Vitest
npm run build        # typecheck + Produktionsbuild
npm run snapshot     # Anfangszustände von Horizons nach public/data/snapshot.json
npm run test:live    # Engine-Tests gegen die echte Horizons-API
```

Vor jeder Übergabe müssen `npm run typecheck` und `npm test` fehlerfrei sein.

## Tests

- App-Tests liegen in `tests/`, Engine-Tests in `engine/tests/`; beide heißen `*.test.ts`.
- Neue Logik in `src/simulation/` bekommt Tests. Physikalische Invarianten bevorzugen
  (z. B. Umlauf schließt sich, Erhaltungsgrößen).
- Rendering und DOM werden nicht unit-getestet.

## Bekannte Eigenheiten

- Bahnlinien sind Spuren der tatsächlich berechneten Positionen (Länge etwa ein Umlauf), keine Ellipsen.
  Nach dem Start oder einem Neuladen wachsen sie erst an.
- Monde werden relativ zu ihrem Planeten mit gestrecktem Abstand dargestellt (`displayOffset`). Das ist gewollt.
- Körpergrößen sind nicht maßstabsgetreu (`visualRadius`).
- Die Zoom-Anzeige oben rechts ist nur im aufgeklappten Panel sichtbar (`body.ui-collapsed`). Im eingeklappten
  Zustand bleibt die Szene frei von Anzeigen, damit sie vollständig beobachtet werden kann.
- Der Zeitraffer ist durch ein Schrittbudget pro Frame begrenzt (`MAX_STEPS_PER_ADVANCE`). Der Zeitschritt
  richtet sich nach dem kürzesten Umlauf (Phobos, ca. 7,6 h), daher ist die Simulation langsamer als Kepler-Bahnen.
- Der Horizons-Abruf zur Laufzeit läuft nur im Dev-Server über den Vite-Proxy `/horizons-api`
  (Horizons sendet keine CORS-Header). Im statischen Build schlägt er ohne eigenen Proxy fehl.
- Der Zustand wird im `localStorage` unter dem Schlüssel `sonnensystem-simulator:zustand` gespeichert
  (`src/simulation/persistence.ts`, Format-Version `FORMAT_VERSION`). Gespeichert werden nur Zustände,
  die nicht aus Konstanten folgen: Simulationszeitpunkt (TDB), Positionen und Geschwindigkeiten je Körper,
  Zeitraffer-Regler, Pause, Anzeige-Checkboxen, ausgeblendete Körper, Fokus, Beobachter und Kamera.
  Masse, Farbe und Größe der Körper werden nicht gespeichert. Bahnspuren und Entfernungsdiagramm werden nicht gespeichert.
  Gespeichert wird bei jedem Zustandswechsel und alle 5 s (`SAVE_INTERVAL_MS` in `src/main.ts`).
  Beim Start werden die gespeicherten Zustände nur verwendet, wenn das JSON gültig ist, die Version passt
  und alle Körper des Katalogs enthalten sind. Sonst wird der Snapshot geladen. Ein Horizons-Abruf überschreibt den Stand.
  Schreibfehler (z. B. voller Speicher) werden ignoriert.
