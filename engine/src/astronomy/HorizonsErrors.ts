/** Basisklasse aller Fehler des Horizons-Clients. */
export class HorizonsError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

/** Netzwerkfehler, Zeitüberschreitung oder temporärer HTTP-Fehler, nachdem alle Wiederholungen erschöpft sind. */
export class HorizonsNetworkError extends HorizonsError {
  constructor(
    message: string,
    readonly attempts: number,
    readonly httpStatus?: number,
    options?: { cause?: unknown },
  ) {
    super(message, options);
  }
}

/** Horizons hat die Anfrage mit einer Fehlermeldung beantwortet (HTTP-Status oder `error`-Feld). */
export class HorizonsApiError extends HorizonsError {
  constructor(
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
  }
}

/** Für den Körper existiert zum angefragten Zeitpunkt keine Ephemeride. */
export class HorizonsNoEphemerisError extends HorizonsApiError {
  constructor(
    readonly bodyId: string,
    message: string,
  ) {
    super(message);
  }
}

/** Der Zielbezeichner ist nicht eindeutig oder unbekannt. */
export class HorizonsTargetError extends HorizonsApiError {
  constructor(
    readonly bodyId: string,
    message: string,
  ) {
    super(message);
  }
}

/** Die Antwort ließ sich nicht auswerten oder enthielt ungültige Werte. */
export class HorizonsParseError extends HorizonsError {}

/** Die zurückgegebenen Zeitpunkte passen nicht zum angefragten oder untereinander nicht zusammen. */
export class HorizonsTimeMismatchError extends HorizonsError {}
