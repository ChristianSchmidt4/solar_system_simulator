import type { TimeStepAssessment } from './TimeStepAssessment.js';

export class SimulationError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = new.target.name;
  }
}

export class NotInitializedError extends SimulationError {
  constructor() {
    super('Die Simulation ist nicht initialisiert. Zuerst initialize() oder initializeFromStates() aufrufen.');
  }
}

export class UnknownBodyError extends SimulationError {
  constructor(readonly bodyId: string) {
    super(`Körper ${bodyId} ist nicht Teil der Simulation.`);
  }
}

/** Für einen Körper existiert kein zuverlässiger GM-Wert und die Richtlinie lautet `error`. */
export class MissingGmError extends SimulationError {
  constructor(
    readonly bodyId: string,
    readonly bodyName: string,
    detail: string,
  ) {
    super(
      `Für ${bodyName} (${bodyId}) ist kein zuverlässiger GM-Wert verfügbar (${detail}). ` +
        `Richtlinie missingGm: 'test-particle' (GM = 0) oder 'exclude' verwenden.`,
    );
  }
}

export class NonFiniteStateError extends SimulationError {
  constructor(readonly bodyId: string) {
    super(`Zustand von Körper ${bodyId} ist nicht endlich (NaN/Infinity). Der letzte gültige Zustand bleibt erhalten.`);
  }
}

export class TimeStepError extends SimulationError {
  constructor(readonly assessment: TimeStepAssessment) {
    super(`Zeitschritt ${assessment.timeStepSeconds} s ist zu groß: ${assessment.warnings.join(' ')}`);
  }
}
