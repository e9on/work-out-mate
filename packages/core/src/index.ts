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
export { isExerciseId } from './exercises/definitions';
export { EXERCISES, UNILATERAL_EXERCISES, createTracker, replay, exerciseDefFor } from './exercises/runner';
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
  ArmRepTiming,
  RoutineExercise,
  Routine,
  SetLog,
  WorkoutSession,
  SetSide,
} from './session/model';
export { normalizeWeightKg } from './session/model';
export {
  equipmentsOf,
  resolveEquipment,
  isUnilateral,
  exerciseLabel,
  weightFieldLabel,
  safetyNote,
  coachUsesLlm,
} from './exercises/equipment';
export { variantsOf, resolveVariant, isAlternatingTracker } from './exercises/variant';
export type { Variant } from './exercises/variant';
export { RoutineRunner } from './session/routineRunner';
export type { RoutineEvent, RoutineRunnerOptions, RoutinePhase, NextSet, RoutineSnapshot } from './session/routineRunner';
export { recommendNext, completedCount } from './session/recommend';
export { weeklyVolumeKg } from './session/volume';
export { HALPE } from './form/halpe';
export type { Kp2, KpFrame } from './form/halpe';
export { SQUAT_ENABLED, SQUAT_RULES, computeSquatRepMetrics, judgeSquat } from './form/squatRules';
export type { FindingKind, FormFinding, SetNote, SquatJudgement, SquatRepMetrics } from './form/squatRules';
export { registerSpec, specFor, listSpecs, validateSpec } from './form/spec';
export type {
  Joint,
  View,
  Equipment,
  Tier,
  ThresholdSource,
  RefKind,
  Segment,
  Op,
  CheckSpec,
  ExerciseSpec,
  SpecDiff,
} from './form/spec';
export {
  MIN_SCORE,
  FOOT_MIN_SCORE,
  jointIndex,
  nearSide,
  segmentLength,
  estimateReference,
  signedDistance,
} from './form/geometry';
export type { Side, Line } from './form/geometry';
export { computeRepItems, judgeSet } from './form/engine';
export type { SkipReason, RepItem, CheckResult, SetJudgement } from './form/engine';
export {
  registerBuiltinSpecs,
  SQUAT_SPEC,
  PUSHUP_SPEC,
  DUMBBELL_BENCH_SPEC,
  PULLUP_SPEC,
  NEGATIVE_SPEC,
  DEAD_HANG_SPEC,
  PLANK_SPEC,
  LUNGE_SPEC,
  DUMBBELL_FLY_SPEC,
  LATERAL_RAISE_SPEC,
  DUMBBELL_CURL_SPEC,
  HAMMER_CURL_SPEC,
  ROPE_PUSHDOWN_SPEC,
  LAT_PULLDOWN_SPEC,
  TBAR_ROW_SPEC,
  ROMANIAN_DEADLIFT_SPEC,
  DEADLIFT_SPEC,
  SHOULDER_PRESS_SPEC,
  OVERHEAD_PRESS_SPEC,
  OVERHEAD_TRICEPS_EXTENSION_SPEC,
  ONE_ARM_ROW_SPEC,
  BULGARIAN_SPLIT_SQUAT_SPEC,
  HIP_THRUST_SPEC,
} from './form/specs';
export {
  angleTrace,
  bothSidesAngleAt,
  dwellNearExtremeMs,
  bodyLineDeviation,
  thirdsTimeRatio,
  holdPseudoRep,
  windowMedianAt,
  bothSidesValueAt,
  armSpreadDiffAt,
  torsoAngle,
  torsoAngleTrace,
  upperArmTorsoTrace,
  traceRange,
  earShoulderDistance,
  shrugRatio,
  traceMax,
  angleAt,
  faceDirection,
  footCenter,
  wristAheadOfEar,
  elbowBehindTorsoLine,
  wristBelowKnee,
  wristFootDistance,
} from './form/specs/common';
export { calibrateCheck, isCalibratable } from './form/calibrate';
export type { CalibRow, CalibResult, Rates } from './form/calibrate';
export { segmentReps } from './form/segment';
export { refineRepTimings } from './form/refine';
export { analyzeAlternatingSet } from './form/alternating';
export { reviewClips } from './form/review';
export type { ReviewClip, ReviewReport, ReviewCheck, SkipCounts, LabelRate } from './form/review';
export type { SummaryCheck, ExerciseSummary, ConclusionKind, CoachFacts } from './coach/types';
export { EVIDENCE, EVIDENCE_SOURCES, EVIDENCE_BY_CHECK, EVIDENCE_BY_CHECK_EQUIPMENT, EVIDENCE_BY_CHECK_SOURCES, evidenceFor } from './coach/evidence';
export { EXERCISE_VOCAB, exerciseFromName, otherExerciseWords } from './coach/vocab';
export { COACH_EXERCISE_NAMES, coachExerciseLabel } from './coach/names';
export { coachRoute } from './coach/route';
export type { CoachRoute } from './coach/route';
export { buildCoachFacts, toSummaryCheck } from './coach/buildFacts';
export { COACH_SYSTEM, coachUserMessage, coachPrompt } from './coach/prompt';
export { factsKey } from './coach/synth';
export { renderTemplate } from './coach/template';
export { checkAnswer } from './coach/checkAnswer';
export { FORM_GUIDES } from './guide/data';
export { GUIDE_GAPS } from './guide/gaps';
export { EXERCISE_MUSCLES, MUSCLE_GAPS } from './guide/muscles';
export { GUIDE_PAPERS } from './guide/papers';
export type { PaperId } from './guide/papers';
export { formGuideFor, guideViews, lineApplies, VIEW_NAMES } from './guide/guide';
export type { FormGuide, GuideItem } from './guide/guide';
export { GUIDE_SECTIONS, GUIDE_SECTION_TITLES, MUSCLE_ROLES, MUSCLE_ROLE_TITLES } from './guide/types';
export type { GuideSection, GuideLine, GuideOnly, ExerciseGuide, GuidePaper, MuscleRole, MuscleLine, ExerciseMuscles } from './guide/types';
