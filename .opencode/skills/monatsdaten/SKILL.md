---
name: Monatsdaten neu erzeugen
description: Snapshot und Monatsdateien (public/data/months/) neu von JPL Horizons erzeugen. Verwenden, wenn sich der Körperkatalog (engine/src/astronomy/CelestialBodyCatalog.ts), der Monatsbereich (MONTH_FIRST/MONTH_LAST) oder das Dateiformat ändert, oder wenn tests/monthlyData.test.ts wegen der Monatsdateien fehlschlägt.
---

# Monatsdaten neu erzeugen

Die Monatsdateien `public/data/months/jjjj-mm.json` enthalten die Horizons-Zustände aller Katalogkörper für jeden
Monatsersten 00:00 UTC von Februar 1972 bis Januar 2050 (936 Dateien, etwa 7 MB). Sie sind committet und ändern sich
normalerweise nicht. Neu erzeugt werden sie nur aus einem der folgenden Gründe:

- Ein Körper wurde im Katalog ergänzt, entfernt oder hat eine andere Horizons-ID.
- Der Bereich wurde geändert: `MONTH_FIRST`/`MONTH_LAST` in `src/simulation/monthlyData.ts` **und** in
  `scripts/fetch-months.mjs` (beide Stellen gleich halten).
- Das Dateiformat oder die Abfrage (Bezugssystem, Einheiten, Zeitpunkt) wurde geändert.

Fehlt nur ein Teil der Dateien, reicht Schritt 3 ohne Löschen: Das Skript ergänzt fehlende Monate.

## Ablauf

1. **Anlass prüfen.** `git diff` bzw. die Aufgabe ansehen. Ohne einen der Gründe oben nichts neu erzeugen.
2. **Alte Dateien löschen.** Das Skript überspringt vorhandene Dateien, sonst blieben veraltete Daten liegen:
   ```bash
   rm -rf public/data/months
   ```
3. **Abrufen** (baut die Engine, etwa 48 × 19 Anfragen an Horizons, einige Minuten; im Hintergrund starten und das
   Log nach `/tmp/opencode/` schreiben):
   ```bash
   npm run months > /tmp/opencode/months.log 2>&1
   ```
   Am Ende stehen „936 Monatsdateien geschrieben“ und gegebenenfalls „N Monate verworfen“ mit den fehlenden Körpern.
   Ein Exit-Code ungleich 0 bedeutet verworfene Monate.
4. **Verworfene Monate behandeln.** Wurden Monate verworfen (ein Körper ohne Ephemeride), den Nutzer informieren
   und die Monatsnamen (`jjjj-mm`) in `DROPPED_MONTHS` in `src/simulation/monthlyData.ts` eintragen. Für diese Monate
   meldet die App „keine Daten“. Bei Netzwerkfehlern einfach Schritt 3 wiederholen (ohne Löschen).
5. **Snapshot erneuern**, wenn sich der Katalog geändert hat:
   ```bash
   npm run snapshot
   ```
6. **Prüfen.** `tests/monthlyData.test.ts` kontrolliert jede Datei (alle Katalogkörper in Katalogreihenfolge,
   Zeitpunkt = Monatserster 00:00 UTC) und die Genauigkeit des Vorrechnens über einen Monat:
   ```bash
   npm run typecheck && npm test
   APP_BASE=/solar_system_simulator/ npm run typecheck && APP_BASE=/solar_system_simulator/ npm test
   ```
   Ändern sich die gemessenen Abweichungen deutlich, die Tabelle „Vorrechnen ab einem Monatsersten“ in
   `engine/README.md` nachführen.
7. **Committen.** Monatsdateien, Snapshot und Code-Änderung gemeinsam in einem Commit.
