import { EXERCISES, getExercises, WIND_DOWN_EXERCISE_IDS, type Exercise } from '@/data/exercises';
import type { ScoreArea } from '@/data/mobility-score';
import { FLEXIBILITY_TESTS } from '@/data/mobility-tests';
import type { ExerciseRatings } from '@/db/exercise-ratings';
import { isDoneInSets, type ExerciseSets } from '@/lib/sets-preference';

import type { WorkoutFilters } from './workout-filters';

/**
 * One timed hold. An exercise done in several sets, or on both sides, becomes consecutive steps:
 * one per set and side, with both sides done in each set before the next (left, right, left, right).
 */
export type WorkoutStep = {
  exercise: Exercise;
  durationSeconds: number;
  /** Set for two-sided exercises. */
  side?: 1 | 2;
  /** Which set this is, 1-based, for exercises done in more than one set. */
  set?: number;
  /** How many sets the exercise has, alongside `set`. */
  sets?: number;
};

/** Whether `step` carries on the exercise before it (another side or set), rather than starting a new one. */
export function continuesExercise(step: WorkoutStep) {
  return step.side === 2 || (step.set ?? 1) > 1;
}

/**
 * Whether `step` is another set of a one-sided exercise. The countdown before it is a rest straight
 * after a hold, unlike a two-sided exercise, whose other side rests while you hold this one.
 */
export function restsBeforeSet(step: WorkoutStep) {
  return step.side === undefined && (step.set ?? 1) > 1;
}

/** The index of the first step of each exercise in `steps`. */
export function exerciseStarts(steps: readonly WorkoutStep[]) {
  return steps.flatMap((step, index) => (continuesExercise(step) ? [] : [index]));
}

export const DAILY_MINUTES = [8, 15, 22] as const;

/** Countdown before each exercise (and before switching sides or starting another set), so you have time to get into position. */
export const BUFFER_SECONDS = 10;

/** Dev-only fast mode, so a whole workout can be clicked through in seconds. */
export const FAST_BUFFER_SECONDS = 1;
export const FAST_STEP_SECONDS = 5;
/** How long a timeout lasts with the short timeouts dev switch on, whatever length is set in Settings. */
export const SHORT_TIMEOUT_SECONDS = 5;

export function pickRandom<T>(items: readonly T[]) {
  return items[Math.floor(Math.random() * items.length)];
}

/** How many times likelier a liked exercise is to be picked than one that isn't. */
export const LIKED_WEIGHT = 2;

/** A random exercise from `candidates`, liked ones `LIKED_WEIGHT` times as likely as the rest. */
function pickExercise(candidates: readonly Exercise[], ratings: ExerciseRatings) {
  const weight = (exercise: Exercise) => (ratings[exercise.id] === 'like' ? LIKED_WEIGHT : 1);
  let target = Math.random() * candidates.reduce((sum, exercise) => sum + weight(exercise), 0);
  for (const exercise of candidates) {
    target -= weight(exercise);
    if (target < 0) return exercise;
  }
  return candidates[candidates.length - 1];
}

/**
 * `library` without the exercises you disliked. If you disliked every one of them, it's all of
 * `library` instead, so a routine can still be built.
 */
export function withoutDisliked(library: readonly Exercise[], ratings: ExerciseRatings) {
  const kept = library.filter((exercise) => ratings[exercise.id] !== 'dislike');
  return kept.length > 0 ? kept : [...library];
}

/** The exercises that fit the selected positions and types, and can be done with the selected equipment. */
export function filterExercises({ positions, equipment, types }: WorkoutFilters) {
  return EXERCISES.filter((exercise) => {
    const positionFits =
      exercise.position === 'either' ? positions.length > 0 : positions.includes(exercise.position);
    const typeFits = types.includes(exercise.active ? 'active' : 'passive');
    return positionFits && typeFits && (exercise.equipment ?? []).every((needed) => equipment.includes(needed));
  });
}

/**
 * How routines are built. With `sets` off (the default), each exercise is one hold: 30 seconds for
 * `thirtySecondHold` exercises, 1 minute for `oneMinuteOnly` and two-sided ones, or 1 or 2 minutes
 * otherwise. With `sets` on, each exercise done in sets (see `isDoneInSets` and `exerciseSets`) is
 * done in `setCount` sets of `setSeconds` per side, and the rest in one hold (30 seconds or 1 minute)
 * per side.
 */
export type RoutineOptions = { sets: boolean; setSeconds: number; setCount: number; exerciseSets?: ExerciseSets };

export const ONE_HOLD_OPTIONS: RoutineOptions = { sets: false, setSeconds: 60, setCount: 2 };

/** With sets off, 2-minute holds are rarer than 1-minute ones. */
const TWO_MINUTE_CHANCE = 0.25;

/** The base single-hold duration for `exercise` when it isn't done in sets. */
export function baseHoldSeconds(exercise: Exercise) {
  return exercise.thirtySecondHold ? 30 : 60;
}

/**
 * The shortest step a routine from `library` is built from: the smallest set or base hold across
 * the library.
 */
function stepUnit(options: RoutineOptions, library: readonly Exercise[]) {
  if (library.length === 0) return 60;
  return Math.min(...library.map((e) => (inSets(e, options) ? options.setSeconds : baseHoldSeconds(e))));
}

/** Whether `exercise` is done in sets in routines built with `options`. */
function inSets(exercise: Exercise, options: RoutineOptions) {
  return options.sets && isDoneInSets(exercise, options.exerciseSets ?? {});
}

/** The shortest `exerciseSteps` can come to for `exercise`: one set or one hold, per side. */
function shortestSeconds(exercise: Exercise, options: RoutineOptions) {
  return (exercise.twoSided ? 2 : 1) * (inSets(exercise, options) ? options.setSeconds : baseHoldSeconds(exercise));
}

/** Total length of `steps`, in seconds. */
export function stepsSeconds(steps: readonly WorkoutStep[]) {
  return steps.reduce((sum, step) => sum + step.durationSeconds, 0);
}

/**
 * The steps for one exercise, given `secondsLeft` in the routine. Done in sets: as many of its sets
 * as fit (at least one), both sides in each set. Otherwise one hold, see `RoutineOptions`.
 */
export function exerciseSteps(
  exercise: Exercise,
  secondsLeft: number,
  options: RoutineOptions = ONE_HOLD_OPTIONS
): WorkoutStep[] {
  if (!inSets(exercise, options)) {
    const holdSeconds = baseHoldSeconds(exercise);
    if (exercise.twoSided) {
      return [
        { exercise, durationSeconds: holdSeconds, side: 1 },
        { exercise, durationSeconds: holdSeconds, side: 2 },
      ];
    }
    // With sets on, an exercise not done in sets keeps its base hold (30s or 60s).
    const twoMinutes =
      !options.sets &&
      secondsLeft >= 120 &&
      !exercise.oneMinuteOnly &&
      !exercise.thirtySecondHold &&
      Math.random() < TWO_MINUTE_CHANCE;
    return [{ exercise, durationSeconds: twoMinutes ? 120 : holdSeconds }];
  }

  const sides = exercise.twoSided ? 2 : 1;
  const fit = Math.floor(secondsLeft / (options.setSeconds * sides));
  const sets = Math.max(1, Math.min(options.setCount, fit));
  const steps: WorkoutStep[] = [];
  for (let set = 1; set <= sets; set++) {
    for (let side = 1; side <= sides; side++) {
      steps.push({
        exercise,
        durationSeconds: options.setSeconds,
        ...(exercise.twoSided && { side: side as 1 | 2 }),
        ...(sets > 1 && { set, sets }),
      });
    }
  }
  return steps;
}

/**
 * Fills `minutes` with random exercises from `library` (see `exerciseSteps`). No exercise repeats
 * until the whole library has been used, and the same exercise never appears twice in a row (unless
 * the library only has one). It comes to exactly `minutes` whenever whole steps can add up to it.
 *
 * Disliked exercises in `ratings` are left out (see `withoutDisliked`), and liked ones are
 * `LIKED_WEIGHT` times as likely to be picked.
 */
export function buildWorkout(
  minutes: number,
  library: readonly Exercise[] = EXERCISES,
  options: RoutineOptions = ONE_HOLD_OPTIONS,
  ratings: ExerciseRatings = {}
): WorkoutStep[] {
  return buildSeconds(minutes * 60, withoutDisliked(library, ratings), options, ratings);
}

function buildSeconds(
  seconds: number,
  library: readonly Exercise[],
  options: RoutineOptions,
  ratings: ExerciseRatings
): WorkoutStep[] {
  const unit = stepUnit(options, library);
  const steps: WorkoutStep[] = [];
  let unused = [...library];
  let remaining = seconds;

  // Another step goes in while it gets closer to the time than stopping would.
  while (remaining * 2 > unit) {
    const previous = steps.at(-1)?.exercise;
    if (unused.length === 0) unused = [...library];
    const notPrevious = (pool: readonly Exercise[]) => (pool.length > 1 ? pool.filter((e) => e !== previous) : [...pool]);
    let candidates = notPrevious(unused);
    // Prefer an unused exercise that fits in the time left, then a reused one, rather than overshooting it.
    const fits = (e: Exercise) => shortestSeconds(e, options) <= remaining;
    // If picking a 30s one-sided exercise would leave a 30s remainder (mod 60) with no other 30s
    // one-sided exercise available to close it, avoid stranding the tail.
    const canFillTail = (e: Exercise) => {
      const after = remaining - shortestSeconds(e, options);
      if (after <= 0 || after % 60 === 0) return true;
      return library.some((other) => other !== e && shortestSeconds(other, options) % 60 !== 0);
    };
    const fitsAndSafe = (e: Exercise) => fits(e) && canFillTail(e);
    if (!candidates.every(fitsAndSafe)) {
      const safeUnused = candidates.filter(fitsAndSafe);
      const safeAny = notPrevious(library).filter(fitsAndSafe);
      const fittingUnused = candidates.filter(fits);
      const fittingAny = notPrevious(library).filter(fits);
      if (safeUnused.length > 0) candidates = safeUnused;
      else if (safeAny.length > 0) candidates = safeAny;
      else if (fittingUnused.length > 0) candidates = fittingUnused;
      else if (fittingAny.length > 0) candidates = fittingAny;
    }
    const exercise = pickExercise(candidates, ratings);
    unused = unused.filter((e) => e !== exercise);

    const added = exerciseSteps(exercise, remaining, options);
    steps.push(...added);
    remaining -= stepsSeconds(added);
  }

  return steps;
}

/** The exercises wind-down workouts pick from: only easy passive stretches and gentle mobility drills. */
export const WIND_DOWN_EXERCISES = getExercises(WIND_DOWN_EXERCISE_IDS);

/** A low intensity workout for after training, from `WIND_DOWN_EXERCISES`, rated as in `buildWorkout`. */
export function buildWindDownWorkout(
  minutes: number,
  options: RoutineOptions = ONE_HOLD_OPTIONS,
  ratings: ExerciseRatings = {}
): WorkoutStep[] {
  return buildWorkout(minutes, WIND_DOWN_EXERCISES, options, ratings);
}

/** Share of a focus workout's minutes given to exercises for other areas, for variety. */
export const FOCUS_VARIETY_SHARE = 0.2;

/** Share of each focus area's minutes given to exercises for its weakest movement. */
export const FOCUS_MOVEMENT_SHARE = 0.5;

/**
 * A workout mostly made of exercises for `areas`: each area gets an even share of the time (the
 * first, lowest scoring, any minute left over), avoiding exercises another area already picked.
 * Within an area, about `FOCUS_MOVEMENT_SHARE` of its time, and always at least one exercise, goes
 * to exercises that train its test in `tests` (its weakest movement), when there are any.
 * About `FOCUS_VARIETY_SHARE` of the workout goes to exercises for none of the areas. Then it's all
 * shuffled together. Exercises are rated as in `buildWorkout`: an area whose exercises you all
 * disliked gets ones from the rest of the library instead.
 */
export function buildFocusWorkout(
  minutes: number,
  areas: readonly ScoreArea[],
  tests: readonly string[] = [],
  allExercises: readonly Exercise[] = EXERCISES,
  options: RoutineOptions = ONE_HOLD_OPTIONS,
  ratings: ExerciseRatings = {}
): WorkoutStep[] {
  if (areas.length === 0) return buildWorkout(minutes, allExercises, options, ratings);
  const library = withoutDisliked(allExercises, ratings);
  // Shares are worked out in whole steps (minutes, or sets when exercises are done in sets), so the parts add up.
  const unit = options.sets && library.some((e) => inSets(e, options)) ? options.setSeconds : 60;
  const roundTo = (seconds: number) => Math.round(seconds / unit) * unit;
  const ceilTo = (seconds: number) => Math.ceil(seconds / unit) * unit;
  const total = minutes * 60;
  let focusSeconds = total - roundTo(total * FOCUS_VARIETY_SHARE);
  const used = new Set<Exercise>();
  const parts: WorkoutStep[][] = [];
  /** Adds a part of about `partSeconds` and returns how long it came to: a step over when only two-sided exercises were left for an odd step. */
  const build = (partSeconds: number, pool: readonly Exercise[]) => {
    const steps = buildSeconds(partSeconds, pool, options, ratings);
    steps.forEach((step) => used.add(step.exercise));
    parts.push(steps);
    return stepsSeconds(steps);
  };
  let builtSeconds = 0;
  areas.forEach((area, i) => {
    const share = ceilTo(focusSeconds / (areas.length - i));
    const forArea = library.filter((e) => e.areas.includes(area));
    const unused = () => forArea.filter((e) => !used.has(e));

    const areaTests = FLEXIBILITY_TESTS.filter((test) => test.area === area && tests.includes(test.id));
    const trainsMovement = (e: Exercise) => areaTests.some((test) => e.trains?.includes(test.id));
    const forMovement = unused().filter(trainsMovement);
    let areaSeconds = 0;
    if (forMovement.length && share > 0) areaSeconds += build(ceilTo(share * FOCUS_MOVEMENT_SHARE), forMovement);
    if (share > areaSeconds) {
      // The rest of the area's time goes to its other movements, when it has any left.
      const otherMovements = unused().filter((e) => !trainsMovement(e));
      const rest = otherMovements.length ? otherMovements : unused();
      areaSeconds += build(share - areaSeconds, rest.length ? rest : forArea.length ? forArea : library);
    }
    // A part that ran over takes its extra time from the parts after it, keeping the total exact.
    focusSeconds -= areaSeconds;
    builtSeconds += areaSeconds;
  });
  const others = library.filter((e) => !e.areas.some((area) => areas.includes(area)));
  if (total > builtSeconds) {
    parts.push(buildSeconds(total - builtSeconds, others.length ? others : library, options, ratings));
  }
  return shuffleExercises(parts.flat());
}

/**
 * Shuffles the exercises in `steps`, keeping all of an exercise's sets and sides together and, where
 * a few tries find a way, the same exercise from appearing twice in a row.
 */
function shuffleExercises(steps: WorkoutStep[]) {
  const groups = steps.reduce<WorkoutStep[][]>((all, step) => {
    if (continuesExercise(step)) all.at(-1)!.push(step);
    else all.push([step]);
    return all;
  }, []);
  let shuffled = groups;
  for (let attempt = 0; attempt < 20; attempt++) {
    shuffled = [...groups];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    if (shuffled.every((group, i) => i === 0 || group[0].exercise !== shuffled[i - 1][0].exercise)) break;
  }
  return shuffled.flat();
}

/** Formats seconds as `m:ss`. */
export function formatClock(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, '0')}`;
}
