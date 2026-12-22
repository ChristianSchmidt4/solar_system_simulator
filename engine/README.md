# Solar-System-Engine

Newtonsche N-Körper-Simulation des Sonnensystems ohne Rendering und ohne DOM. Die Anfangszustände
stammen von JPL Horizons, danach läuft alles offline und deterministisch. Die Engine ist die einzige
Quelle für Physik, Körperdaten und Zeit; die App in `src/` stellt nur dar.

## Schnellstart

```ts
import { SolarSystemSimulation } from './engine/src/index.js';

const sim = new SolarSystemSimulation({ bodyIds: ['10', '399', '301'], timeStepSeconds: 300 });
await sim.initialize(new Date('2026-01-01T00:00:00Z')); // lädt einmalig von Horizons
sim.simulate(30 * 86400); // 30 Tage vorwärts
const earth = sim.getBodyState('399'); // km, km/s, Ekliptik J2000, Baryzentrum
```

Ohne Netzwerk: `sim.initializeFromStates(epoch, states)` mit gespeicherten Zuständen
(so startet die App aus `public/data/snapshot.json`).

## Berechnung der Gravitation

Gerechnet wird direkt, jeder Körper gegen jeden anderen (`physics/Gravity.ts`):

```
a_i = Σ_{j≠i} GM_j · (r_j − r_i) / |r_j − r_i|³
```

- **Alle Paare.** Bei 34 Körpern sind das 34·33/2 = 561 Paare pro Kraftauswertung (O(N²)). Es gibt keine
  Näherung wie Baumverfahren und keine Abstandsgrenze.
- **Die Hierarchie spielt in der Physik keine Rolle.** `parentId` dient nur der Darstellung und der
  Zeitschrittbewertung. Der Mond wird also auch von Jupiter und der Sonne angezogen, Mars auch von Neptun.
- **Sichtbarkeit ändert nichts.** Ausgeblendete Körper der App werden weiter berechnet und wirken weiter.
- **Nur GM, keine Massen.** GM (km³/s²) ist aus Bahnbeobachtungen genauer bekannt als G und m einzeln.
  Jedes Paar wird einmal ausgewertet (`a_i += GM_j·d/r³`, `a_j −= GM_i·d/r³`).
- **Planeten ohne ihre Monde.** Die GM-Werte im Katalog gelten für den Planeten allein; die Monde stehen
  einzeln darin. So wird keine Masse doppelt gezählt.
- **Fehlender GM-Wert** (Nereid): Der Körper ist ein Testteilchen mit GM = 0. Er spürt die Anziehung der
  anderen, zieht aber selbst nicht. Steuerbar über `missingGm` (`error`, `test-particle`, `exclude`).
- **Singularität.** Unterschreitet ein Abstand `minDistanceKm` (Standard 1 mm), gibt es einen
  `GravitySingularityError`. Die Kraft wird nie stillschweigend abgeschwächt (kein Softening).

### Modellgrenzen

Reine Newtonsche Punktmassen. Nicht enthalten sind Relativistik (z. B. Merkur-Periheldrehung),
Abplattung der Planeten (J2 und höher), Gezeiten, Strahlungsdruck und nicht katalogisierte Körper
(Asteroiden, kleine Monde). Die Horizons-Anfangszustände enthalten diese Effekte, die Simulation nicht.
Die Abweichung zu Horizons wächst deshalb mit der Simulationsdauer. Das trifft besonders Körper, deren
Bahn stark von der Abplattung abhängt, etwa Phobos und Deimos.

## Zeitintegration

| Integrator        | Ordnung | Kraftauswertungen je Schritt | Eigenschaft                                         |
| ----------------- | ------- | ---------------------------- | --------------------------------------------------- |
| `velocity-verlet` | 2       | 1                            | Standard. Symplektisch, zeitumkehrbar               |
| `rk4`             | 4       | 4                            | Genauer je Schritt, aber die Energie driftet im Langlauf |

Schritte dürfen negativ sein (Rückwärtsrechnung). `simulate(duration, timeStep)` nutzt feste Schritte und
arbeitet einen Rest, der kleiner als ein Schritt ist, in einem letzten, kürzeren Schritt ab. Schlägt ein
Schritt fehl (Singularität, nicht endliche Werte), bleibt der Zustand vor dem Schritt erhalten.

### Zeitschritt wählen

Der Standardschritt ist 600 s. `assessTimeStep()` schätzt aus dem aktuellen Zustand die Umlaufdauer jedes
Körpers um seinen Eltern-Körper und zählt die Schritte pro Umlauf. Der Richtwert ist `minStepsPerOrbit`
(Standard 100). Das ist eine Heuristik, keine Genauigkeitsgarantie: Exzentrizität, enge Begegnungen und
die Dauer des Laufs gehen nicht ein. Mit `strictTimeStep: true` löst eine Verletzung einen `TimeStepError` aus.

Der kürzeste Umlauf im Katalog gehört Phobos mit etwa 7,66 h. Die App wählt
`min(600 s, kürzeste Umlaufdauer / 100)`, das sind etwa 276 s.

## Gemessenes Verhalten

Messung mit dem Snapshot vom 16.12.2026, 34 Körper, Velocity Verlet, Schritt 275,7 s, gerechnet in Node 22.
Das sind Einzelmessungen auf einer Maschine, keine Garantien.

**Erhaltungsgrößen** (relativ zum Anfangszustand):

| Dauer   | Energie  | Impuls  | Drehimpuls |
| ------- | -------- | ------- | ---------- |
| 1 Jahr  | −3,4e−11 | 2,2e−14 | 1,2e−14    |
| 5 Jahre | −1,0e−11 | 1,6e−14 | 8,7e−15    |

Der Energiefehler oszilliert und wächst nicht. Mit Schritt/8 sinkt er nach einem Jahr auf −4,8e−13.

**Empfindlichkeit der Bahnen gegen den Zeitschritt.** Dieselben 365,25 Tage mit Schritt 275,7 s gegen
Schritt/8, Position relativ zum Eltern-Körper. Das misst die Konvergenz der Rechnung, nicht den Fehler
gegenüber Horizons:

| Körper    | Abweichung | Anteil am Bahnradius |
| --------- | ---------- | -------------------- |
| Phobos    | 18 625 km  | ≈ 200 % (Phase vollständig verloren) |
| Mimas     | 61 360 km  | 33 %                 |
| Deimos    | 3 522 km   | 15 %                 |
| Enceladus | 28 179 km  | 12 %                 |
| Miranda   | 13 932 km  | 11 %                 |
| Io        | 21 409 km  | 5,1 %                |
| Tethys    | 13 366 km  | 4,5 %                |
| Ariel     | 3 610 km   | 1,9 %                |

Alle übrigen Körper liegen unter 1,9 %, darunter alle Planeten und der Erdmond. Bei den inneren Monden
ist die Phase nach etwa einem Jahr nicht mehr verlässlich, obwohl Energie und Impuls erhalten bleiben.
Für Aussagen über die Lage innerer Monde muss der Schritt deutlich kleiner sein.

**Schrittfolge und Reproduzierbarkeit.** Gleiche Anfangszustände, gleicher Integrator und gleiche
Schrittfolge geben bitgleiche Ergebnisse. Zerlegt man dieselbe Dauer in Stücke, die keine Vielfachen des
Schritts sind (ein Restschritt je Stück), bleiben die Erhaltungsgrößen unverändert (Energiefehler −3,25e−11
statt −3,42e−11). Die Phase der schnellsten Monde ändert sich aber: nach einem Jahr 3 913 km bei Phobos
(≈ 41 % des Bahnradius). Wer reproduzierbare Positionen braucht, wählt die Dauer als Vielfaches des Schritts.

**Vorrechnen ab einem Monatsersten.** Die App startet einen gewählten Tag ab der Horizons-Monatsdatei des
Monats und rechnet bis dahin vor. Messung: Zustände vom 01.03.1985 bis 01.04.1985 (31 Tage, 48 Körper, Schritt
≈ 276 s) gerechnet und mit den Horizons-Zuständen vom 01.04.1985 verglichen (`tests/monthlyData.test.ts`):

| Körper                                   | Abweichung nach 31 Tagen |
| ---------------------------------------- | ------------------------ |
| Sonne, Erde, Mars, Saturn, Pluto, Ceres  | unter 1 km               |
| Mond, Venus, Jupiter, Charon, Nix, Hydra | 1,5 bis 3,5 km           |
| Merkur, Uranus, Neptun                   | 8 bis 14 km              |
| Titan, Iapetus, Oberon, Titania, Triton  | 80 bis 1 800 km          |
| Phobos, Io, Europa, Ganymed, Enceladus   | 5 600 bis 109 000 km     |
| Amalthea, Thebe, Metis, Mimas, Janus, Pan und weitere innere Saturnmonde | 190 000 bis 360 000 km (Phase verloren) |

Für Planeten, Zwergplaneten und den Erdmond ist das Vorrechnen über höchstens einen Monat genau. Innere Monde
verlieren wegen der fehlenden Abplattung (J2) und des groben Schritts schon innerhalb eines Monats die Phase.

**Rechenzeit.** Etwa 0,007 ms pro Schritt bei 34 Körpern in Node (1000 Schritte ≈ 7 ms). Im Browser und
auf anderer Hardware kann das abweichen.

## Koordinaten, Einheiten, Zeit

- **System:** Ekliptik J2000 mit ICRF-Achsen, Ursprung im Baryzentrum des Sonnensystems (Horizons
  `CENTER=500@0`, `REF_PLANE=ECLIPTIC`, `REF_SYSTEM=ICRF`). Einheiten: km, km/s, s.
- **Drei getrennte Zeitbegriffe:** Ephemeridenzeit `Epoch` (TDB, Sekunden seit J2000.0), Simulationszeit
  (`elapsedSeconds`, nur aus Integrationsschritten aufsummiert) und Realzeit. Die Systemuhr liest die
  Engine nie.
- **UTC-Eingaben** (`Date`) werden einmalig nach TDB umgerechnet (Schaltsekundentabelle bis 2017, danach gilt
  der letzte Wert; vor 1972 gibt es einen Fehler, dort eine `Epoch` verwenden). `epochToUtc` ist die Umkehrung.
- **Horizons-Zeitpunkte** werden als TDB-Julianisches Datum über `TLIST` angefragt. Ein abweichendes
  zurückgegebenes JD (Toleranz 2e−9 d) führt zu einem `HorizonsTimeMismatchError`.
- Die Sonne bewegt sich leicht um das Baryzentrum. Entfernungen zu Eltern-Körpern bildet man über
  `getRelativeState(parent, body)`.

## Katalog

`DEFAULT_CATALOG` enthält die Sonne, acht Planeten, die Zwergplaneten Ceres und Pluto sowie 37 Monde (48 Körper, Horizons-IDs). Eltern
stehen vor ihren Kindern. Jeder Eintrag nennt GM, Quelle des GM (`gmSource`) und Radius. Eigene Körper
ergänzt man über `CelestialBodyCatalog.add()`. Für die Anzeige in der App kommt das Aussehen aus
`src/simulation/bodies.ts`.

**Eigenrotation** (`rotation`, sofern bekannt): siderische Periode in Stunden (negativ bei rückläufiger
Rotation), Polrichtung als RA/Dec in ICRF (J2000.0) und Quelle. Perioden stammen aus den Horizons-Datenblättern,
Polrichtungen aus IAU WGCCRE 2015. `rotationAxisEcliptic()` rechnet den Pol in Ekliptik J2000 um,
`rotationNodeEcliptic()` liefert den Knoten des Äquators (Nullrichtung für W₀), `spinAxisEcliptic()` die Drehachse
(bei rückläufiger Rotation entgegen der Polrichtung), `axialTiltRad()` die Achsneigung zur Ekliptik, `spinAngleRad()`
den Drehwinkel und `primeMeridianAngleRad()` den Meridianwinkel W = W₀ + Eigenrotation. W₀ (`w0Deg`) ist für Sonne, Planeten, Pluto und Mond
gesetzt (IAU WGCCRE 2015), bei Ceres fehlt der Wert. Die Phase ist bei J2000.0 null. Die Rotation hat keinen Einfluss auf die Dynamik.

**Neigungen.** `axialTiltRad(id)` liefert den Winkel zwischen Drehachse und Ekliptik-Normale (Erde ≈ 23,44°,
Venus und Uranus über 90°, da rückläufig). `orbitInclinations()` liefert die Bahnneigung aus dem aktuellen
Relativzustand (Drehimpuls des Relativorbits gegen die Bezugsebene). Bezugsebene: Planeten, Zwergplaneten und der
Erdmond gegen die Ekliptik, andere Monde gegen den Äquator ihres Eltern-Körpers (übliche Angabe). Das ist eine
Momentaufnahme: Bei Monden mit Bahnstörungen (z. B. Mond) schwankt der Wert, und Präzession ist nicht enthalten.

Modellgrenze: Die Polrichtung gilt fest für J2000.0. Präzession und Nutation sind nicht modelliert (bei der Erde
etwa 1,4° je Jahrhundert), und die Periode ist konstant. Nur der Winkel um die Achse folgt der Zeit seit J2000.0.
Bei Zeitpunkten nahe J2000.0 stimmt der Nullmeridian: Greenwich zeigt bei J2000.0 (UT ≈ 12 h) zur Sonne und zwölf
Stunden später von ihr weg (`engine/tests/astronomy/PrimeMeridianSun.test.ts`).

## Horizons-Client

`HorizonsClient` holt Vektortabellen mit begrenzter Parallelität (Standard 4), Wiederholungen mit
exponentieller Wartezeit, Zeitlimit und optionalem In-Memory-Cache. Alle Körper werden parallel angefragt
(`getStateVectors` wartet auf alle). Der Semaphor begrenzt nur einen einzelnen HTTP-Versuch. Bei einem
temporären Fehler (z. B. HTTP 503) wird nur diese Anfrage bis zu `maxRetries` (Standard 3) mal wiederholt,
mit Wartezeit 500, 1000, 2000 ms (`retryBaseDelayMs`, Verdopplung, Obergrenze `retryMaxDelayMs`). Die Wartezeit
belegt keinen Slot, die anderen Körper laufen weiter. Optional gibt `log(message, details)` den Kopf der Abfrage
(Körper, TDB, JD, Datum UTC) und den Ergebnisblock als Array aus. Fehler sind typisiert
(`HorizonsApiError`, `HorizonsNetworkError`, `HorizonsNoEphemerisError`, `HorizonsParseError`,
`HorizonsTimeMismatchError`). Mit `onMissingEphemeris: 'exclude'` werden Körper ohne Ephemeride
ausgelassen, statt abzubrechen.

`getStateVectorSeries(bodyId, epochs)` lädt einen Körper zu vielen Zeitpunkten mit mehreren `TLIST`-Einträgen je
Anfrage, in Blöcken zu höchstens `SERIES_CHUNK_SIZE` (50). Horizons beantwortet längere Listen ohne Fehlermeldung
nur teilweise (gemessen: 80 von 100 Zeilen), daher muss die Zeilenzahl genau der Zahl der Zeitpunkte entsprechen
und jeder zurückgegebene Zeitpunkt wird geprüft. Das Skript `npm run months` nutzt das für die Monatsdateien der App.

Im Browser sendet Horizons keine CORS-Header. Die App fragt Horizons deshalb zur Laufzeit nicht ab, sondern lädt
die vorab erzeugten Monatsdateien.

## Validierung

- `compareWithHorizons()` rechnet eine Kopie (`fork()`) bis zu einem Zeitpunkt und vergleicht mit den
  Horizons-Zuständen für denselben Zeitpunkt. Das braucht Netzwerkzugriff.
- `getConservationReport()` liefert Energie, Impuls und Drehimpuls samt Abweichung vom Anfangszustand.

## Tests und Build

```bash
npm test                 # Engine- und App-Tests ohne Netzwerk
npm run test:live        # Tests gegen die echte Horizons-API
npm run build:engine     # nach engine/dist/ übersetzen
APP_BASE=/solar_system_simulator/ npm test   # wie CI: Tests unter einem Unterpfad
```

`APP_BASE` betrifft nur die App und ihre Tests. Die Engine kennt keinen Basispfad.

Die Tests liegen in `engine/tests/`, gegliedert wie `engine/src/`. Die Fixtures unter
`engine/tests/fixtures/` sind aufgezeichnete Horizons-Antworten für J2000.

## Aufbau

```
src/
  astronomy/    Katalog, Horizons-Client, Parser, Fehlertypen
  integrators/  Velocity Verlet, RK4
  math/         Vector3, kompensierte Summation
  models/       Körper- und Zustandstypen
  physics/      Gravitation, Erhaltungsgrößen, Konstanten
  simulation/   SolarSystemSimulation, Konfiguration, Zeitschrittbewertung, Fehler
  time/         Epoch (TDB, UTC, Julianisches Datum)
  validation/   Vergleich mit Horizons
  util/         Semaphore
```
