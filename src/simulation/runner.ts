import { SolarSystemSimulation, differenceSeconds } from '../../engine/src/index.js';
import type {
  BodyStateVector,
  CelestialBodyState,
  Epoch,
  OrbitTimescale,
  SimulationSnapshot,
  Vec3,
} from '../../engine/src/index.js';

/** Obergrenze an Integrationsschritten pro Aufruf von {@link SimulationRunner.advance}. */
export const MAX_STEPS_PER_ADVANCE = 1000;

/** Obergrenze an Zwischenständen (für Bahnspuren) pro Aufruf. */
export const MAX_SAMPLES_PER_ADVANCE = 120;

export interface Motion {
  readonly distanceKm: number;
  readonly speedKmPerSecond: number;
  /** km/s, Ekliptik J2000. */
  readonly velocityKmPerSecond: Vec3;
}

export interface AdvanceResult {
  /** Tatsächlich simulierte Sekunden (kleiner als angefragt, wenn das Schrittbudget nicht reicht). */
  readonly simulatedSeconds: number;
  readonly limited: boolean;
}

/**
 * Treibt die Engine mit einem festen, aus der kürzesten Umlaufdauer abgeleiteten Zeitschritt an und
 * begrenzt den Rechenaufwand pro Aufruf. Enthält keine Physik, die Berechnung liegt vollständig in der Engine.
 */
export class SimulationRunner {
  private readonly sim: SolarSystemSimulation;
  private stepSeconds: number;

  constructor(sim: SolarSystemSimulation = new SolarSystemSimulation({ missingGm: 'test-particle' })) {
    this.sim = sim;
    this.stepSeconds = sim.getTimeStep();
  }

  initializeFromStates(epoch: Epoch, states: Iterable<BodyStateVector>): void {
    this.sim.initializeFromStates(epoch, states);
    this.stepSeconds = this.chooseStep();
    this.sim.setTimeStep(this.stepSeconds);
  }

  get timeStepSeconds(): number {
    return this.stepSeconds;
  }

  get epoch(): Epoch {
    return this.sim.getSimulationTime().epoch;
  }

  get elapsedSeconds(): number {
    return this.sim.getSimulationTime().elapsedSeconds;
  }

  getState(): SimulationSnapshot {
    return this.sim.getState();
  }

  getBodyState(id: string): CelestialBodyState {
    return this.sim.getBodyState(id);
  }

  getBodyIds(): readonly string[] {
    return this.sim.getBodyIds();
  }

  hasBody(id: string): boolean {
    return this.sim.getBodyIds().includes(id);
  }

  /**
   * Entfernung (km) und Geschwindigkeit (km/s) eines Körpers relativ zu seinem Eltern-Körper.
   * Ohne Eltern-Körper (Sonne) gelten die Werte gegenüber dem Baryzentrum des Sonnensystems.
   */
  getMotion(id: string, parentId?: string): Motion {
    if (parentId !== undefined) {
      const relative = this.sim.getRelativeState(parentId, id);
      return {
        distanceKm: relative.distance,
        speedKmPerSecond: relative.relativeSpeed,
        velocityKmPerSecond: relative.velocity,
      };
    }
    const { position, velocity } = this.sim.getBodyState(id);
    return {
      distanceKm: Math.hypot(position.x, position.y, position.z),
      speedKmPerSecond: Math.hypot(velocity.x, velocity.y, velocity.z),
      velocityKmPerSecond: velocity,
    };
  }

  /** Umlaufdauer jedes gebundenen Körpers um seinen Eltern-Körper in Sekunden (aktueller Zustand). */
  orbitPeriods(): ReadonlyMap<string, number> {
    return new Map(this.orbitTimescales().map((t) => [t.bodyId, t.periodSeconds]));
  }

  /** Bahnexzentrizität jedes Körpers um seinen Eltern-Körper (aktueller Zustand, dimensionslos). */
  orbitEccentricities(): ReadonlyMap<string, number> {
    return new Map(this.orbitTimescales().map((t) => [t.bodyId, t.eccentricity]));
  }

  /** Bahnneigung jedes Körpers mit Eltern-Körper in Radiant (aktueller Zustand, siehe Engine). */
  orbitInclinations(): ReadonlyMap<string, number> {
    return this.sim.orbitInclinations();
  }

  /** Achsneigung eines Körpers in Radiant, `undefined` ohne Rotationsdaten. */
  axialTiltRad(id: string): number | undefined {
    return this.sim.axialTiltRad(id);
  }

  private orbitTimescales(): readonly OrbitTimescale[] {
    // Mit einem riesigen Zeitschritt verletzt jeder gebundene Körper die Richtlinie und wird gelistet.
    return this.sim.assessTimeStep(Number.MAX_VALUE).violations;
  }

  /**
   * Simuliert bis zu `seconds` Sekunden (nur vorwärts) und ruft nach jedem Teilabschnitt `onSample` auf.
   * Die Teilabschnitte sind keine Vielfachen des Zeitschritts und enden je in einem kürzeren Restschritt.
   * Die Phase der schnellsten Monde hängt daher von der Frame-Folge ab (siehe engine/README.md).
   */
  advance(seconds: number, sampleSeconds: number, onSample?: (snapshot: SimulationSnapshot) => void): AdvanceResult {
    if (!(seconds > 0)) return { simulatedSeconds: 0, limited: false };
    const budget = MAX_STEPS_PER_ADVANCE * this.stepSeconds;
    const target = Math.min(seconds, budget);
    const chunk = Math.max(sampleSeconds, target / MAX_SAMPLES_PER_ADVANCE, this.stepSeconds);

    let done = 0;
    while (done < target) {
      const part = Math.min(chunk, target - done);
      this.sim.simulate(part, this.stepSeconds);
      done += part;
      if (onSample) onSample(this.sim.getState());
    }
    return { simulatedSeconds: target, limited: target < seconds };
  }

  /**
   * Simuliert vorwärts bis `target`, höchstens `maxSteps` Integrationsschritte pro Aufruf.
   * Liefert die danach noch fehlenden Sekunden (0 = Ziel erreicht). Liegt `target` nicht in der Zukunft,
   * geschieht nichts.
   */
  advanceTo(target: Epoch, maxSteps: number = MAX_STEPS_PER_ADVANCE): number {
    const remaining = differenceSeconds(target, this.epoch);
    if (!(remaining > 0)) return 0;
    const part = Math.min(remaining, Math.max(1, Math.floor(maxSteps)) * this.stepSeconds);
    this.sim.simulate(part, this.stepSeconds);
    return Math.max(0, remaining - part);
  }

  /**
   * Ein Hundertstel der kürzesten Umlaufdauer (Phobos, ca. 276 s), höchstens der Engine-Standard.
   * Gemessene Folgen für schnelle Monde siehe engine/README.md.
   */
  private chooseStep(): number {
    const shortest = this.sim.assessTimeStep().shortestPeriod;
    const fallback = this.sim.getTimeStep();
    if (!shortest) return fallback;
    return Math.min(fallback, shortest.periodSeconds / 100);
  }
}
