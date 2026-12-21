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

## Rotation und Nullmeridian

- Die Engine liefert Polrichtung (`rotationAxisEcliptic`), Knoten (`rotationNodeEcliptic`) und Meridianwinkel
  `W = W₀ + Eigenrotation` (`primeMeridianAngleRad`, Zeit-Delta zu J2000.0 über die Periode). Die Polrichtung ist
  fest für J2000.0, Präzession und Nutation gibt es nicht. Nur der Winkel um die Achse hängt von der Zeit ab.
- Die Szene richtet Karte und Debug-Gitter über dieselbe Funktion `poleBasisQuaternion` (`src/scene/surface.ts`) aus:
  lokal +Y zeigt zum Pol, +X zum aufsteigenden Knoten (W = 0). Das Mesh bzw. das Gitter wird danach um +Y um
  `primeMeridianAngleRad` gedreht. Kein zusätzlicher Offset: `SphereGeometry` legt die Kartenmitte (u = 0,5) auf +X,
  und äquirektangulare Erdkarten haben Greenwich in der Bildmitte. Neue Karten müssen dieser Konvention folgen
  (Nullmeridian in der Bildmitte), sonst die Karte verschieben, nicht den Winkel.
- Kein Gitter oder keine Karte darf eigene Drehwinkel (z. B. nur `spinAngleRad` ohne W₀) berechnen.
- Prüfung: `tests/primeMeridian.test.ts` (Szene) und `engine/tests/astronomy/PrimeMeridianSun.test.ts` (Engine)
  stellen sicher, dass Greenwich bei J2000.0 (UT ≈ 12 h) zur Sonne zeigt und zwölf Stunden später von ihr weg.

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

Vor jeder Übergabe müssen `npm run typecheck` und `npm test` fehlerfrei sein. Das gilt sowohl ohne als auch mit
Basispfad: `APP_BASE=/solar_system_simulator/ npm run typecheck && APP_BASE=/solar_system_simulator/ npm test`.

## Basispfad

- Der Basispfad kommt ausschließlich aus `APP_BASE` (`src/simulation/basePath.ts`, Standard `/`). Vite (`base`),
  Vitest (`base`) und die App (`import.meta.env.BASE_URL`) lesen denselben Wert. `--base` an der CLI wird nicht
  verwendet, weil Vitest es nicht kennt.
- Keine festen Pfade mit führendem `/` in `src/`, `tests/` oder Konfigurationen. Stattdessen `import.meta.env.BASE_URL`
  bzw. `horizonsProxyPath(base)` verwenden.
- Der Horizons-Proxy-Schlüssel in `vite.config.ts` enthält den Basispfad, da der Proxy vor Vites Basispfad-Middleware
  greift.

## Tests

- App-Tests liegen in `tests/`, Engine-Tests in `engine/tests/`; beide heißen `*.test.ts`.
- Neue Logik in `src/simulation/` bekommt Tests. Physikalische Invarianten bevorzugen
  (z. B. Umlauf schließt sich, Erhaltungsgrößen).
- Rendering und DOM werden nicht unit-getestet.

## Bekannte Eigenheiten

- Bahnlinien sind Spuren der tatsächlich berechneten Positionen (Länge etwa ein Umlauf), keine Ellipsen.
  Nach dem Start oder einem Neuladen wachsen sie erst an.
- Alles ist maßstäblich: Abstände aus der Engine, Radien aus `radiusKm`. Ein gemeinsamer Faktor (Slider „Größe“,
  logarithmisch 0,1 bis 10, Standard 1 = Originalgröße) skaliert alle Körper gleich (`displayRadius`). Abstände
  bleiben unverändert, damit Verhältnisse wie bei Sonnenfinsternissen stimmen. Die Stellung 1 ist Originalgröße.
- Körper, deren Kugel unter `POINT_MARKER_MAX_RADIUS_RAD` erschiene, werden als Pixelpunkt gezeichnet (`point` in
  `SolarSystem`). Die Kugel selbst bleibt maßstäblich.
- Sind Beobachter und Fokus gesetzt und verschieden, liegt die Kamera immer auf der Linie Beobachter → Fokus
  (`src/simulation/observerLine.ts`) und schaut auf den Fokus. Drehen und Verschieben sind dann aus. Nur das
  Mausrad ändert den Versatz entlang der Linie (`lineOffset` in `src/main.ts`); die Kamera bewegt sich sonst nur
  mit den Körpern mit. Zwischen Beobachter und Fokus und darüber hinaus ist alles erlaubt, bis zum Fokus.
  Start: Beobachter-Radius + 1 km vor dem Beobachter, zum Fokus hin (`startLineOffset`).
- Der fokussierte Körper zeigt keine Bahnspur (`setFocused` in `SolarSystem`).
- Die Schema-Ansicht (Checkbox nur mit Debug-Modus) ist ein eigenes Fenster oben mittig. Es rendert mit einer
  orthografischen Kamera von oben und nur Layer `SCHEMATIC_LAYER` (1), die 3D-Ansicht bleibt unverändert. Sichtkegel,
  Fensterposition und Zoom-Umrechnung stehen in `src/simulation/schematic.ts` (mit Tests). Der Zoom wird nicht gespeichert.
  Die Mitte des Fensters ist der Beobachter (x/z der Gruppe), ohne Beobachter der Ursprung (Baryzentrum).
  Das Schema zeigt genau die Körper, die im Baum eingeschaltet und simuliert sind (`SolarSystem.isShown`), unabhängig
  von Vorfahren und Sammel-Schalter.
- Sichtbarkeit (`BodyVisibility`, `src/simulation/visibility.ts`): Die Checkbox eines Körpers wirkt auf ihn und seine
  Nachkommen. Beim Ausschalten eines Vorfahren bleiben Nachkommen eingeschaltet, die Fokus oder Beobachter sind (`keep`,
  gesetzt von `SolarSystem.setBodyVisible` und beim Laden der Adresse). Die Gruppe eines Körpers folgt nur der
  Anwesenheit, die Gestalt (`shape`) der eigenen Einstellung. Ein Mond bleibt so auch bei ausgeblendetem Planeten
  anklickbar und zeigt seine Bahnspur, wenn er eingeschaltet ist.
- Die Zoom-Anzeige oben rechts ist nur im aufgeklappten Panel sichtbar (`body.ui-collapsed`). Im eingeklappten
  Zustand bleibt die Szene frei von Anzeigen, damit sie vollständig beobachtet werden kann.
- Der Zeitraffer ist durch ein Schrittbudget pro Frame begrenzt (`MAX_STEPS_PER_ADVANCE`). Der Zeitschritt
  richtet sich nach dem kürzesten Umlauf (Phobos, ca. 7,6 h), daher ist die Simulation langsamer als Kepler-Bahnen.
- Der Horizons-Abruf zur Laufzeit läuft nur im Dev-Server über den Vite-Proxy `<Basispfad>/horizons-api`
  (Horizons sendet keine CORS-Header). Im statischen Build schlägt er ohne eigenen Proxy fehl.
  Der Proxy nutzt einen `https.Agent` mit `keepAlive` und `maxSockets` = 2 × Anzahl Katalogkörper
  (`vite.config.ts`, wächst mit dem Katalog). Ein eigener Proxy sollte mindestens so viele Verbindungen erlauben.
- `HorizonsClient` fragt alle Körper parallel ab (`getStateVectors`, `Promise.all`, begrenzt durch `maxConcurrency`,
  Standard 4). Der Semaphor umschließt nur einen einzelnen HTTP-Versuch, nicht die Wartezeit zwischen Wiederholungen:
  Ein Körper mit HTTP 503 wird einzeln bis zu 3-mal mit exponentieller Wartezeit (500, 1000, 2000 ms) wiederholt,
  die übrigen laufen weiter. Der Aufruf wartet auf alle.
- Die optionale Client-Option `log(message, details)` gibt je Abfrage einmal den Kopf (Körperliste, TDB-Sekunden,
  JD und Datum UTC) und danach den Ergebnisblock als Array aus (Schlüssel in snake_case, z. B. `position_km`,
  `date_utc`). Das Snapshot-Skript und der Horizons-Button in `main.ts` schalten sie ein, sonst ist sie aus.
  `scripts/fetch-snapshot.mjs` importiert `engine/dist`: vor `npm run snapshot` die Engine bauen.
- Licht: Punktlicht in der Gruppe der Sonne (also in ihrem Mittelpunkt) und ein schwaches Umgebungslicht, damit
  Nachtseiten nicht schwarz sind.
  Die Körper streuen rein diffus (Lambert, `roughness` 1, `specularIntensity` 0).
- Die Erdkarte liegt lokal unter `public/textures/earth_8k.jpg` (Blue Marble, Nullmeridian in der Bildmitte).
- Der Simulationszustand wird im `localStorage` unter `sonnensystem-simulator:zustand` gespeichert
  (`src/simulation/persistence.ts`, Format-Version `FORMAT_VERSION`): Simulationszeitpunkt (TDB) sowie Positionen und
  Geschwindigkeiten je Körper. Beim Start wird er nur verwendet, wenn das JSON gültig ist, die Version passt und alle
  Körper des Katalogs enthalten sind. Sonst wird der Snapshot (`public/data/snapshot.json`, J2000.0) geladen.
  Gespeichert wird alle 5 s (`SYNC_INTERVAL_MS`), nach einem Horizons-Abruf und nach dem Zurücksetzen.
  Schreibfehler werden ignoriert.
- Die Adresse ist die einzige Persistenz der Ansicht (`src/simulation/viewQuery.ts`): `focus`, `observer`, `speed`,
  `fov`, `paused`, `music`, `orbits`, `labels`, `grid`, `textures`, `debug`, `schematic`, `scale`, `collapsed`,
  `hidden` (ausgeblendete Körper-Slugs) und `offset` (Kameraversatz auf der Linie Beobachter → Fokus). Die freie Kamera
  steht nicht in der Adresse. Ungültige Werte werden verworfen. Geschrieben wird per `replaceState` bei jeder
  Änderung und alle 5 s (`SYNC_INTERVAL_MS` in `src/main.ts`).
  Zeitpunkt und Körperzustände stehen nicht in der Adresse. Ansichtsstand: Standardwerte `DEFAULT_VIEW`,
  überschrieben durch die Adressparameter.
