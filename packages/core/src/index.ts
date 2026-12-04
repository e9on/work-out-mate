export type { Landmark, PoseFrame } from './types';
export { LM } from './types';
export { jointAngle } from './pose/angles';
export { Ema, visibleEnough } from './pose/signal';
export { RepCounter } from './counter/repCounter';
export type { RepConfig, RepPhase, RepEvent } from './counter/repCounter';
export { AdaptiveRepCounter } from './counter/adaptiveRepCounter';
export type { AdaptiveConfig, AdaptivePhase } from './counter/adaptiveRepCounter';
export { HoldTimer } from './counter/holdTimer';
export type { HoldConfig } from './counter/holdTimer';
export { EXERCISES, createTracker, replay } from './exercises/runner';
export type {
  ExerciseId,
  StartMode,
  ExerciseDef,
  RepExerciseDef,
  FixedRepExerciseDef,
  AdaptiveRepExerciseDef,
  HoldExerciseDef,
  TrackerState,
  RepTrackerState,
  HoldTrackerState,
  Diagnosis,
  Tracker,
  ReplayResult,
  StateFor,
} from './exercises/runner';
export type { RecordingFile } from './recording';
export { SetRunner } from './session/setRunner';
export type { SetConfig, SetPhase, SetEvent } from './session/setRunner';
export type {
  Target,
  EndReason,
  SetResult,
  RepTiming,
  RoutineExercise,
  Routine,
  SetLog,
  WorkoutSession,
} from './session/model';
export { normalizeWeightKg } from './session/model';
export { RoutineRunner } from './session/routineRunner';
export type { RoutineEvent, RoutineRunnerOptions, RoutinePhase, NextSet, RoutineSnapshot } from './session/routineRunner';
export { recommendNext, completedCount } from './session/recommend';
export { weeklyVolumeKg } from './session/volume';
export { HALPE } from './form/halpe';
export type { Kp2, KpFrame } from './form/halpe';
export { SQUAT_ENABLED, SQUAT_RULES, computeSquatRepMetrics, judgeSquat } from './form/squatRules';
export type { FindingKind, FormFinding, SetNote, SquatJudgement, SquatRepMetrics } from './form/squatRules';
export type { MetricKey, ExerciseSummary, ConclusionKind, CoachFacts } from './coach/types';
export { EVIDENCE, EVIDENCE_SOURCES, evidenceFor } from './coach/evidence';
export { buildCoachFacts } from './coach/buildFacts';
export { COACH_SYSTEM, coachUserMessage } from './coach/prompt';
