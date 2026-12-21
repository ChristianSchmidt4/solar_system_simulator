import { angleBetweenRad, spinAxisEcliptic } from '../astronomy/BodyRotation.js';
import { HorizonsClient } from '../astronomy/HorizonsClient.js';
import { HorizonsNoEphemerisError } from '../astronomy/HorizonsErrors.js';
import { createIntegrator } from '../integrators/index.js';
import { IntegratorState } from '../integrators/Integrator.js';
import type { Integrator, IntegratorType } from '../integrators/Integrator.js';
import { Vector3, frozenVec3 } from '../math/Vector3.js';
import type { Vec3 } from '../math/Vector3.js';
import type { BodyRotation, CelestialBody, CelestialBodyDefinition, CelestialBodyState } from '../models/CelestialBody.js';
import type { BodyStateVector } from '../models/StateVector.js';
import { computeAccelerations } from '../physics/Gravity.js';
import type { GravityOptions } from '../physics/Gravity.js';
import {
  computeConservedQuantities,
  relativeAngularMomentumError,
  relativeEnergyError,
  relativeMomentumError,
} from '../physics/ConservationLaws.js';
import type { ConservedQuantities, MassPoint } from '../physics/ConservationLaws.js';
import { addSeconds, epochFromTdbSeconds, toEpoch } from '../time/Epoch.js';
import type { Epoch, TimeInput } from '../time/Epoch.js';
import { compareWithHorizons } from '../validation/HorizonsComparison.js';
import type { HorizonsComparisonResult } from '../validation/HorizonsComparison.js';
import { assertValidTimeStep, resolveConfig } from './SimulationConfig.js';
import type { ExcludedBody, RelativeState, SimulationSnapshot, SimulationTime } from './SimulationState.js';
import type { ResolvedSimulationConfig, SimulationConfig } from './SimulationConfig.js';
import { MissingGmError, NonFiniteStateError, NotInitializedError, TimeStepError, UnknownBodyError } from './SimulationErrors.js';
import { assessTimeStep } from './TimeStepAssessment.js';
import type { TimeStepAssessment } from './TimeStepAssessment.js';

const ECLIPTIC_NORMAL: Vec3 = { x: 0, y: 0, z: 1 };
const EARTH_MOON_ID = '301';

/**
 * Bezugsebene der Bahnneigung: Monde gegen den Äquator ihres Planeten, außer dem Erdmond (gegen die Ekliptik).
 * Planeten und Zwergplaneten (Eltern: Sonne) beziehen sich immer auf die Ekliptik.
 */
function usesParentEquator(body: CelestialBody, parent: CelestialBody): boolean {
  return parent.parentId !== undefined && body.id !== EARTH_MOON_ID;
}

/** Erhaltungsgrößen des aktuellen Zustands zusammen mit den Abweichungen vom Anfangszustand. */
export interface ConservationReport {
  readonly current: ConservedQuantities;
  readonly initial: ConservedQuantities;
  /** (E − E₀) / |E₀| */
  readonly relativeEnergyError: number;
  /** |P − P₀| / Σ m_i·|v_i| (bezogen auf die Impulsskala, da P ≈ 0 im Baryzentrum). */
  readonly relativeMomentumError: number;
  /** |L − L₀| / |L₀| */
  readonly relativeAngularMomentumError: number;
}

interface InitialSnapshot {
  readonly epoch: Epoch;
  readonly positions: Float64Array;
  readonly velocities: Float64Array;
}

/**
 * Newtonsche N-Körper-Simulation des Sonnensystems.
 *
 * Ablauf: {@link initialize} lädt einmalig Anfangszustände von JPL Horizons; danach läuft alles
 * offline und deterministisch. Gleiche Anfangszustände, gleicher Integrator und gleiche Schrittfolge
 * ergeben bitgleiche Ergebnisse.
 *
 * Koordinaten: Ekliptik J2000 (ICRF-Achsen), Ursprung Sonnensystem-Baryzentrum, Einheiten km und km/s.
 * Modellgrenzen: reine Newtonsche Punktmassen-Gravitation. Keine Relativistik, keine Gezeiten,
 * keine Abplattung, keine nicht katalogisierten Körper (siehe {@link computeAccelerations}).
 *
 * Zeit: Zustände gelten in TDB (Ephemeridenzeit). `Date`-Eingaben werden als UTC gelesen und einmalig
 * nach TDB umgerechnet. Die Systemuhr wird nie verwendet.
 */
export class SolarSystemSimulation {
  private readonly config: ResolvedSimulationConfig;
  private readonly originalConfig: SimulationConfig;

  private bodies: CelestialBody[] = [];
  private excluded: ExcludedBody[] = [];
  private gm = new Float64Array(0);
  private state = new IntegratorState(0);
  private backupPositions = new Float64Array(0);
  private backupVelocities = new Float64Array(0);
  private initial: InitialSnapshot | null = null;
  private initialConserved: ConservedQuantities | null = null;
  private initialEpoch: Epoch | null = null;

  private elapsedSum = 0;
  private elapsedCompensation = 0;

  private integratorType: IntegratorType;
  private integrator: Integrator;
  private timeStepSeconds: number;
  private lastCheckedStep = Number.NaN;
  private accelerationFn: (positions: Float64Array, out: Float64Array) => void = () => undefined;
  private client: HorizonsClient | undefined;

  constructor(config: SimulationConfig = {}) {
    this.originalConfig = config;
    this.config = resolveConfig(config);
    this.integratorType = this.config.integrator;
    this.integrator = createIntegrator(this.integratorType);
    this.timeStepSeconds = this.config.timeStepSeconds;
    this.client = this.config.client;
  }

  // ---------------------------------------------------------------- Initialisierung

  /**
   * Lädt die Anfangszustände aller konfigurierten Körper von JPL Horizons (gemeinsamer Zeitpunkt,
   * baryzentrisch, Ekliptik J2000), prüft die GM-Werte und setzt die Simulationszeit.
   * Bei einem Fehler bleibt der bisherige Zustand der Simulation unverändert.
   */
  async initialize(timestamp: TimeInput, signal?: AbortSignal): Promise<void> {
    const epoch = toEpoch(timestamp);
    const { included, excluded } = this.partitionByGm();
    const client = this.getClient();
    const set = await client.getStateVectors(
      included.map((d) => d.id),
      epoch,
      { onMissingEphemeris: this.config.onMissingEphemeris === 'exclude' ? 'skip' : 'throw', signal },
    );
    this.commitInitialization(set.epoch, included, excluded, set.states, set.failures);
  }

  /**
   * Initialisiert aus bereits vorliegenden Zuständen (z. B. zuvor von Horizons geladen und gespeichert).
   * Die Zustände müssen baryzentrisch, in der Ekliptik J2000, in km und km/s und für denselben
   * Zeitpunkt `timestamp` gelten. Die Engine kann das nicht prüfen.
   */
  initializeFromStates(timestamp: TimeInput, states: Iterable<BodyStateVector>): void {
    const epoch = toEpoch(timestamp);
    const byId = new Map<string, BodyStateVector>();
    for (const s of states) byId.set(s.bodyId, s);
    const { included, excluded } = this.partitionByGm();
    const failures = new Map<string, HorizonsNoEphemerisError>();
    for (const d of included) {
      if (!byId.has(d.id)) {
        failures.set(d.id, new HorizonsNoEphemerisError(d.id, `Kein Anfangszustand für ${d.name} (${d.id}) übergeben.`));
      }
    }
    this.commitInitialization(epoch, included, excluded, byId, failures);
  }

  private partitionByGm(): { included: CelestialBodyDefinition[]; excluded: ExcludedBody[] } {
    const included: CelestialBodyDefinition[] = [];
    const excluded: ExcludedBody[] = [];
    for (const def of this.config.definitions) {
      if (def.gm === null) {
        switch (this.config.missingGm) {
          case 'error':
            throw new MissingGmError(def.id, def.name, def.gmSource);
          case 'exclude':
            excluded.push({ id: def.id, name: def.name, reason: 'missing-gm', detail: def.gmSource });
            continue;
          case 'test-particle':
            break;
        }
      } else if (!Number.isFinite(def.gm) || def.gm < 0) {
        throw new MissingGmError(def.id, def.name, `ungültiger GM-Wert ${def.gm}`);
      }
      included.push(def);
    }
    return { included, excluded };
  }

  private commitInitialization(
    epoch: Epoch,
    definitions: readonly CelestialBodyDefinition[],
    excluded: ExcludedBody[],
    states: ReadonlyMap<string, BodyStateVector>,
    failures: ReadonlyMap<string, HorizonsNoEphemerisError>,
  ): void {
    const bodies: CelestialBody[] = [];
    const rows: BodyStateVector[] = [];
    const allExcluded = [...excluded];

    for (const def of definitions) {
      const s = states.get(def.id);
      if (!s) {
        const failure = failures.get(def.id);
        if (this.config.onMissingEphemeris === 'exclude') {
          allExcluded.push({
            id: def.id,
            name: def.name,
            reason: 'missing-ephemeris',
            detail: failure?.message ?? 'Keine Ephemeride',
          });
          continue;
        }
        throw failure ?? new HorizonsNoEphemerisError(def.id, `Kein Zustand für ${def.id}.`);
      }
      if (!Vector3.isFinite(s.position) || !Vector3.isFinite(s.velocity)) {
        throw new NonFiniteStateError(def.id);
      }
      bodies.push(
        Object.freeze({
          id: def.id,
          name: def.name,
          gm: def.gm ?? 0,
          gmStatus: def.gm === null ? ('test-particle' as const) : ('known' as const),
          radiusKm: def.radiusKm,
          parentId: def.parentId,
        }),
      );
      rows.push(s);
    }
    if (bodies.length === 0) throw new RangeError('Keine Körper zum Simulieren übrig.');

    const n = bodies.length;
    const gm = new Float64Array(n);
    const state = new IntegratorState(n);
    for (let i = 0; i < n; i++) {
      gm[i] = bodies[i]!.gm;
      const s = rows[i]!;
      state.positions.set([s.position.x, s.position.y, s.position.z], 3 * i);
      state.velocities.set([s.velocity.x, s.velocity.y, s.velocity.z], 3 * i);
    }

    this.bodies = bodies;
    this.excluded = allExcluded;
    this.gm = gm;
    this.state = state;
    this.backupPositions = new Float64Array(3 * n);
    this.backupVelocities = new Float64Array(3 * n);
    const gravity: GravityOptions = { minDistanceSquared: this.config.minDistanceKm ** 2 };
    this.accelerationFn = (positions, out) => computeAccelerations(positions, gm, out, gravity);
    this.initial = Object.freeze({
      epoch,
      positions: Float64Array.from(state.positions),
      velocities: Float64Array.from(state.velocities),
    });
    this.initialEpoch = epoch;
    this.resetClock();
    this.initialConserved = this.hasMass() ? this.conserved() : null;
  }

  // ---------------------------------------------------------------- Zeitentwicklung

  /**
   * Führt einen Integrationsschritt von `deltaTime` Sekunden aus (negativ = rückwärts).
   * Bei einem Fehler (Singularität, nicht endliche Werte) bleibt der Zustand vor dem Schritt erhalten.
   */
  step(deltaTime: number): void {
    this.assertInitialized();
    if (!Number.isFinite(deltaTime)) throw new RangeError(`deltaTime muss endlich sein, erhalten: ${deltaTime}`);
    if (deltaTime === 0) return;
    this.enforceTimeStep(Math.abs(deltaTime));
    this.advance(deltaTime);
  }

  /**
   * Simuliert `duration` Sekunden (negativ = rückwärts) mit festem Zeitschritt `timeStep`
   * (Standard: der konfigurierte Zeitschritt) und gibt den Endzustand zurück. Ein Rest, der kleiner als
   * ein Zeitschritt ist, wird in einem letzten, entsprechend kürzeren Schritt abgearbeitet.
   * Bei einem Fehler bleibt der Zustand des letzten erfolgreichen Schritts erhalten.
   */
  simulate(duration: number, timeStep: number = this.timeStepSeconds): SimulationSnapshot {
    this.assertInitialized();
    if (!Number.isFinite(duration)) throw new RangeError(`duration muss endlich sein, erhalten: ${duration}`);
    assertValidTimeStep(timeStep);
    if (duration === 0) return this.getState();
    this.enforceTimeStep(timeStep);

    const direction = Math.sign(duration);
    const total = Math.abs(duration);
    const fullSteps = Math.floor(total / timeStep);
    const h = direction * timeStep;
    for (let i = 0; i < fullSteps; i++) this.advance(h);
    const remainder = total - fullSteps * timeStep;
    if (remainder > timeStep * 1e-9) this.advance(direction * remainder);
    return this.getState();
  }

  private advance(dt: number): void {
    const { positions, velocities } = this.state;
    this.backupPositions.set(positions);
    this.backupVelocities.set(velocities);
    try {
      this.integrator.step(this.state, dt, this.accelerationFn);
      this.assertFiniteState();
    } catch (error) {
      positions.set(this.backupPositions);
      velocities.set(this.backupVelocities);
      this.state.invalidateAccelerations();
      throw error;
    }
    this.addElapsed(dt);
  }

  private assertFiniteState(): void {
    const { positions, velocities } = this.state;
    for (let i = 0; i < this.bodies.length; i++) {
      const k = 3 * i;
      const sum =
        positions[k]! + positions[k + 1]! + positions[k + 2]! + velocities[k]! + velocities[k + 1]! + velocities[k + 2]!;
      if (!Number.isFinite(sum)) throw new NonFiniteStateError(this.bodies[i]!.id);
    }
  }

  private addElapsed(dt: number): void {
    const t = this.elapsedSum + dt;
    if (Math.abs(this.elapsedSum) >= Math.abs(dt)) this.elapsedCompensation += this.elapsedSum - t + dt;
    else this.elapsedCompensation += dt - t + this.elapsedSum;
    this.elapsedSum = t;
  }

  private resetClock(): void {
    this.elapsedSum = 0;
    this.elapsedCompensation = 0;
    this.lastCheckedStep = Number.NaN;
  }

  private enforceTimeStep(step: number): void {
    if (!this.config.strictTimeStep || step === this.lastCheckedStep) return;
    const assessment = this.assessTimeStep(step);
    if (!assessment.withinGuidelines) throw new TimeStepError(assessment);
    this.lastCheckedStep = step;
  }

  // ---------------------------------------------------------------- Abfragen

  /** Unveränderliche Momentaufnahme aller Körper. */
  getState(): SimulationSnapshot {
    this.assertInitialized();
    const bodies = this.bodies.map((_, i) => this.bodyState(i));
    return Object.freeze({ time: this.getSimulationTime(), bodies: Object.freeze(bodies) });
  }

  getBodyState(bodyId: string): CelestialBodyState {
    this.assertInitialized();
    return this.bodyState(this.indexOf(bodyId));
  }

  /** Zustand von `bodyB` relativ zu `bodyA` (r_B − r_A, v_B − v_A). */
  getRelativeState(bodyA: string, bodyB: string): RelativeState {
    this.assertInitialized();
    const a = this.indexOf(bodyA) * 3;
    const b = this.indexOf(bodyB) * 3;
    const { positions: p, velocities: v } = this.state;
    const position = frozenVec3(p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!);
    const velocity = frozenVec3(v[b]! - v[a]!, v[b + 1]! - v[a + 1]!, v[b + 2]! - v[a + 2]!);
    return Object.freeze({
      referenceId: bodyA,
      targetId: bodyB,
      position,
      velocity,
      distance: Vector3.length(position),
      relativeSpeed: Vector3.length(velocity),
    });
  }

  /**
   * Achsneigung (rad): Winkel zwischen Drehachse und Ekliptik-Normale, unabhängig vom Zeitpunkt.
   * `undefined`, wenn der Körper keine Rotationsdaten hat.
   */
  axialTiltRad(bodyId: string): number | undefined {
    this.assertInitialized();
    const rotation = this.config.definitions.find((d) => d.id === bodyId)?.rotation;
    if (!rotation) return undefined;
    return angleBetweenRad(spinAxisEcliptic(rotation), ECLIPTIC_NORMAL);
  }

  /**
   * Bahnneigung (rad) jedes Körpers mit Eltern-Körper, aus dem aktuellen Relativzustand. Bezugsebene ist der
   * Äquator des Eltern-Körpers (übliche Angabe für Monde). Planeten und Zwergplaneten sowie der Erdmond
   * beziehen sich auf die Ekliptik.
   */
  orbitInclinations(): ReadonlyMap<string, number> {
    this.assertInitialized();
    const rotations = new Map<string, BodyRotation>();
    for (const def of this.config.definitions) if (def.rotation) rotations.set(def.id, def.rotation);
    const indexById = new Map(this.bodies.map((b, i) => [b.id, i] as const));
    const result = new Map<string, number>();
    const { positions: p, velocities: v } = this.state;
    for (let i = 0; i < this.bodies.length; i++) {
      const body = this.bodies[i]!;
      const parentIndex = body.parentId === undefined ? undefined : indexById.get(body.parentId);
      if (body.parentId === undefined || parentIndex === undefined) continue;
      const k = 3 * i;
      const q = 3 * parentIndex;
      const relPosition = { x: p[k]! - p[q]!, y: p[k + 1]! - p[q + 1]!, z: p[k + 2]! - p[q + 2]! };
      const relVelocity = { x: v[k]! - v[q]!, y: v[k + 1]! - v[q + 1]!, z: v[k + 2]! - v[q + 2]! };
      const normal = Vector3.cross(relPosition, relVelocity);
      if (!(Vector3.length(normal) > 0)) continue;
      const parentRotation = usesParentEquator(body, this.bodies[parentIndex]!) ? rotations.get(body.parentId) : undefined;
      const reference = parentRotation ? spinAxisEcliptic(parentRotation) : ECLIPTIC_NORMAL;
      result.set(body.id, angleBetweenRad(normal, reference));
    }
    return result;
  }

  getSimulationTime(): SimulationTime {
    this.assertInitialized();
    const elapsed = this.elapsedSum + this.elapsedCompensation;
    return Object.freeze({ epoch: addSeconds(this.initialEpoch!, elapsed), elapsedSeconds: elapsed });
  }

  /** IDs der simulierten Körper in Berechnungsreihenfolge. */
  getBodyIds(): readonly string[] {
    return this.bodies.map((b) => b.id);
  }

  /** Körper, die bei der Initialisierung ausgeschlossen wurden (fehlender GM-Wert oder fehlende Ephemeride). */
  getExcludedBodies(): readonly ExcludedBody[] {
    return Object.freeze([...this.excluded]);
  }

  get isInitialized(): boolean {
    return this.initial !== null;
  }

  // ---------------------------------------------------------------- Konfiguration

  /** Stellt den Zustand nach der Initialisierung wieder her (Zeit, Positionen, Geschwindigkeiten). */
  reset(): void {
    this.assertInitialized();
    const initial = this.initial!;
    this.state.positions.set(initial.positions);
    this.state.velocities.set(initial.velocities);
    this.state.invalidateAccelerations();
    this.resetClock();
  }

  setIntegrator(type: IntegratorType): void {
    if (type === this.integratorType) return;
    this.integrator = createIntegrator(type);
    this.integratorType = type;
  }

  getIntegrator(): IntegratorType {
    return this.integratorType;
  }

  setTimeStep(seconds: number): void {
    assertValidTimeStep(seconds);
    this.timeStepSeconds = seconds;
  }

  getTimeStep(): number {
    return this.timeStepSeconds;
  }

  /**
   * Heuristische Bewertung eines Zeitschritts anhand der aktuellen Umlaufdauern der Körper um ihre
   * Eltern-Körper. Keine Genauigkeitsgarantie. Siehe {@link TimeStepAssessment}.
   */
  assessTimeStep(timeStepSeconds: number = this.timeStepSeconds): TimeStepAssessment {
    this.assertInitialized();
    assertValidTimeStep(timeStepSeconds);
    return assessTimeStep(
      this.bodies,
      this.state.positions,
      this.state.velocities,
      timeStepSeconds,
      this.config.minStepsPerOrbit,
    );
  }

  // ---------------------------------------------------------------- Erhaltungsgrößen

  getConservedQuantities(): ConservedQuantities {
    this.assertInitialized();
    this.assertHasMass();
    return this.conserved();
  }

  /** Erhaltungsgrößen und Abweichungen gegenüber dem Anfangszustand. */
  getConservationReport(): ConservationReport {
    this.assertInitialized();
    this.assertHasMass();
    const current = this.conserved();
    const initial = this.initialConserved!;
    const points = this.massPoints();
    return Object.freeze({
      current,
      initial,
      relativeEnergyError: relativeEnergyError(initial.energy.total, current.energy.total),
      relativeMomentumError: relativeMomentumError(initial.momentum, current.momentum, points),
      relativeAngularMomentumError: relativeAngularMomentumError(initial.angularMomentum, current.angularMomentum),
    });
  }

  // ---------------------------------------------------------------- Vergleich mit Horizons

  /**
   * Rechnet eine unabhängige Kopie des aktuellen Zustands (vorwärts oder rückwärts) bis `timestamp`,
   * lädt die Horizons-Zustände für denselben Zeitpunkt und gibt die Abweichungen je Körper zurück.
   * Die Simulation selbst bleibt unverändert. Benötigt Netzwerkzugriff.
   *
   * @param options.timeStep Zeitschritt für diesen Vergleich (Standard: konfigurierter Zeitschritt)
   */
  async compareWithHorizons(
    timestamp: TimeInput,
    options: { readonly timeStep?: number; readonly signal?: AbortSignal } = {},
  ): Promise<HorizonsComparisonResult> {
    this.assertInitialized();
    const target = toEpoch(timestamp);
    const fork = this.fork();
    const duration = target.tdbSecondsSinceJ2000 - this.getSimulationTime().epoch.tdbSecondsSinceJ2000;
    fork.simulate(duration, options.timeStep ?? this.timeStepSeconds);
    const snapshot = fork.getState();
    // Die Zielepoche exakt wie angefragt verwenden, nicht die aufsummierte Zeit mit Rundungsrest.
    return compareWithHorizons(
      { time: { epoch: epochFromTdbSeconds(target.tdbSecondsSinceJ2000), elapsedSeconds: snapshot.time.elapsedSeconds }, bodies: snapshot.bodies },
      this.getClient(),
      { signal: options.signal },
    );
  }

  /** Unabhängige Kopie mit aktuellem Zustand, derselben Konfiguration und demselben Ausgangszustand für `reset()`. */
  fork(): SolarSystemSimulation {
    this.assertInitialized();
    const copy = new SolarSystemSimulation({
      ...this.originalConfig,
      client: this.client ?? this.originalConfig.client,
      integrator: this.integratorType,
      timeStepSeconds: this.timeStepSeconds,
    });
    copy.bodies = [...this.bodies];
    copy.excluded = [...this.excluded];
    copy.gm = Float64Array.from(this.gm);
    const n = this.bodies.length;
    copy.state = new IntegratorState(n);
    copy.state.positions.set(this.state.positions);
    copy.state.velocities.set(this.state.velocities);
    copy.backupPositions = new Float64Array(3 * n);
    copy.backupVelocities = new Float64Array(3 * n);
    const gm = copy.gm;
    const gravity: GravityOptions = { minDistanceSquared: this.config.minDistanceKm ** 2 };
    copy.accelerationFn = (positions, out) => computeAccelerations(positions, gm, out, gravity);
    copy.initial = this.initial;
    copy.initialConserved = this.initialConserved;
    copy.initialEpoch = this.initialEpoch;
    copy.elapsedSum = this.elapsedSum;
    copy.elapsedCompensation = this.elapsedCompensation;
    return copy;
  }

  // ---------------------------------------------------------------- intern

  private getClient(): HorizonsClient {
    this.client ??= new HorizonsClient({ cache: true });
    return this.client;
  }

  private assertInitialized(): void {
    if (this.initial === null) throw new NotInitializedError();
  }

  private hasMass(): boolean {
    return this.gm.some((g) => g > 0);
  }

  private assertHasMass(): void {
    if (!this.hasMass()) throw new RangeError('Alle Körper haben GM = 0, Erhaltungsgrößen sind nicht definiert.');
  }

  private indexOf(bodyId: string): number {
    const index = this.bodies.findIndex((b) => b.id === bodyId);
    if (index < 0) throw new UnknownBodyError(bodyId);
    return index;
  }

  private bodyState(i: number): CelestialBodyState {
    const k = 3 * i;
    const { positions: p, velocities: v } = this.state;
    return Object.freeze({
      ...this.bodies[i]!,
      position: frozenVec3(p[k]!, p[k + 1]!, p[k + 2]!),
      velocity: frozenVec3(v[k]!, v[k + 1]!, v[k + 2]!),
    });
  }

  private massPoints(): MassPoint[] {
    const { positions: p, velocities: v } = this.state;
    return this.bodies.map((b, i) => {
      const k = 3 * i;
      return {
        gm: b.gm,
        position: { x: p[k]!, y: p[k + 1]!, z: p[k + 2]! },
        velocity: { x: v[k]!, y: v[k + 1]!, z: v[k + 2]! },
      };
    });
  }

  private conserved(): ConservedQuantities {
    return computeConservedQuantities(this.massPoints());
  }
}
