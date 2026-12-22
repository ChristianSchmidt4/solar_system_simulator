export { Vector3, frozenVec3 } from './math/Vector3.js';
export type { Vec3 } from './math/Vector3.js';
export { CompensatedSum } from './math/Summation.js';

export type { StateVector, BodyStateVector } from './models/StateVector.js';
export type { HorizonsStateVector } from './models/StateVectorResult.js';
export type { BodyRotation, CelestialBody, CelestialBodyDefinition, CelestialBodyState, GmStatus } from './models/CelestialBody.js';
export { rotationAxisEcliptic, rotationNodeEcliptic, primeMeridianAngleRad, spinAngleRad, equatorialToEcliptic } from './astronomy/BodyRotation.js';

export * from './time/Epoch.js';
export { formatJulianDateTdb } from './time/JulianDateFormat.js';

export * from './physics/PhysicalConstants.js';
export { computeAccelerations, accelerationAt, GravitySingularityError } from './physics/Gravity.js';
export type { GravityOptions } from './physics/Gravity.js';
export * from './physics/ConservationLaws.js';

export type { Integrator, IntegratorType, AccelerationFunction } from './integrators/Integrator.js';
export { IntegratorState } from './integrators/Integrator.js';
export { VelocityVerlet } from './integrators/VelocityVerlet.js';
export { RungeKutta4 } from './integrators/RungeKutta4.js';
export { createIntegrator } from './integrators/index.js';

export {
  HorizonsClient,
  HORIZONS_API_URL,
  SERIES_CHUNK_SIZE,
  interpretResponse,
  interpretSeriesResponse,
} from './astronomy/HorizonsClient.js';
export type { HorizonsClientOptions, GetStatesOptions, StateVectorSet, FetchLike } from './astronomy/HorizonsClient.js';
export { parseHorizonsVectorResult } from './astronomy/HorizonsParser.js';
export type { HorizonsVectorTable, HorizonsVectorRow } from './astronomy/HorizonsParser.js';
export * from './astronomy/HorizonsErrors.js';
export { CelestialBodyCatalog, DEFAULT_CATALOG, DEFAULT_BODY_DEFINITIONS } from './astronomy/CelestialBodyCatalog.js';

export { SolarSystemSimulation } from './simulation/SolarSystemSimulation.js';
export type { ConservationReport } from './simulation/SolarSystemSimulation.js';
export type { SimulationConfig, MissingGmPolicy, MissingEphemerisPolicy } from './simulation/SimulationConfig.js';
export type { SimulationSnapshot, SimulationTime, RelativeState, ExcludedBody } from './simulation/SimulationState.js';
export * from './simulation/SimulationErrors.js';
export { assessTimeStep } from './simulation/TimeStepAssessment.js';
export type { TimeStepAssessment, OrbitTimescale, AssessmentBody } from './simulation/TimeStepAssessment.js';

export { compareStates } from './validation/Comparison.js';
export type { BodyComparison, ComparisonSummary } from './validation/Comparison.js';
export { compareWithHorizons } from './validation/HorizonsComparison.js';
export type { HorizonsComparisonResult } from './validation/HorizonsComparison.js';
