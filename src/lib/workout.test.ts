import {
  EQUIPMENT,
  EXERCISE_TYPES,
  EXERCISES,
  POSITIONS,
  type Equipment,
  type ExerciseType,
  type Position,
} from '@/data/exercises';
import type { ScoreArea } from '@/data/mobility-score';
import { FLEXIBILITY_TESTS } from '@/data/mobility-tests';
import { isDoneInSets, SET_COUNT_OPTIONS, SET_SECONDS_OPTIONS } from '@/lib/sets-preference';

import {
  baseHoldSeconds,
  buildFocusWorkout,
  buildWindDownWorkout,
  buildWorkout,
  continuesExercise,
  DAILY_MINUTES,
  exerciseSteps,
  filterExercises,
  formatClock,
  LIKED_WEIGHT,
  ONE_HOLD_OPTIONS,
  stepsSeconds,
  WIND_DOWN_EXERCISES,
  type RoutineOptions,
  type WorkoutStep,
  withoutDisliked,
} from './workout';

/** Groups all the sets and sides of an exercise into one entry. */
function exercisesInOrder(steps: WorkoutStep[]) {
  return steps.filter((step) => !continuesExercise(step)).map((step) => step.exercise);
}

const byId = (id: string) => EXERCISES.find((exercise) => exercise.id === id)!;

const SETS_OPTIONS: RoutineOptions = { sets: true, setSeconds: 60, setCount: 2 };
const THREE_SETS: RoutineOptions = { ...SETS_OPTIONS, setCount: 3 };

/** Every exercise done in sets, or none, whatever their defaults. */
const allInSets = (inSets: boolean) => Object.fromEntries(EXERCISES.map((e) => [e.id, inSets]));

/**
 * Every way a routine can be built: sets off, and sets on with each number and length of sets, with
 * the default exercises in sets, and with all of them or none.
 */
const MODES: [string, RoutineOptions][] = [
  ['sets off', ONE_HOLD_OPTIONS],
  ...SET_COUNT_OPTIONS.flatMap((setCount) =>
    SET_SECONDS_OPTIONS.map((setSeconds): [string, RoutineOptions] => [
      `${setCount} × ${setSeconds} s sets`,
      { sets: true, setSeconds, setCount },
    ])
  ),
  ['2 × 30 s sets, every exercise in sets', { sets: true, setSeconds: 30, setCount: 2, exerciseSets: allInSets(true) }],
  ['3 × 30 s sets, no exercise in sets', { sets: true, setSeconds: 30, setCount: 3, exerciseSets: allInSets(false) }],
];

/** Every set length divides a minute, so routines come to exactly their length. */
function expectFills(steps: WorkoutStep[], minutes: number, options: RoutineOptions) {
  expect(60 % options.setSeconds).toBe(0);
  expect(stepsSeconds(steps)).toBe(minutes * 60);
}

describe.each(MODES)('buildWorkout with %s', (_, options) => {
  // Random, so check the guarantees over many runs.
  const RUNS = 200;

  it.each([...DAILY_MINUTES, 1, 2, 60])('fills %i minutes', (minutes) => {
    for (let i = 0; i < RUNS; i++) expectFills(buildWorkout(minutes, EXERCISES, options), minutes, options);
  });

  it('splits two-sided exercises into consecutive side 1 and side 2 steps', () => {
    for (let i = 0; i < RUNS; i++) {
      const steps = buildWorkout(22, EXERCISES, options);
      steps.forEach((step, index) => {
        if (!step.exercise.twoSided) {
          expect(step.side).toBeUndefined();
        } else if (step.side === 1) {
          expect(steps[index + 1]).toEqual({ ...step, side: 2 });
        } else {
          expect(steps[index - 1]).toEqual({ ...step, side: 1 });
        }
      });
    }
  });

  it('never repeats an exercise back to back', () => {
    for (let i = 0; i < RUNS; i++) {
      const exercises = exercisesInOrder(buildWorkout(60, EXERCISES, options));
      exercises.slice(1).forEach((exercise, index) => expect(exercise).not.toBe(exercises[index]));
    }
  });

  it("doesn't reuse an exercise until the whole library has been used", () => {
    for (let i = 0; i < RUNS; i++) {
      // Only the final top-up may reach back into used exercises early.
      const exercises = exercisesInOrder(buildWorkout(60, EXERCISES, options));
      const firstRound = exercises.slice(0, Math.min(EXERCISES.length, exercises.length - 1));
      expect(new Set(firstRound).size).toBe(firstRound.length);
    }
  });

  it('returns no steps for 0 minutes', () => {
    expect(buildWorkout(0, EXERCISES, options)).toEqual([]);
  });

  it('only picks from the given library', () => {
    const library = EXERCISES.slice(0, 5);
    for (let i = 0; i < RUNS; i++) {
      for (const step of buildWorkout(22, library, options)) expect(library).toContain(step.exercise);
    }
  });
});

describe('buildWorkout with sets off', () => {
  const RUNS = 200;

  it('is the default', () => {
    for (let i = 0; i < RUNS; i++) {
      for (const step of buildWorkout(22)) expect(step.set).toBeUndefined();
    }
  });

  it('uses 30 second, 1 minute, or 2 minute holds, respecting thirtySecondHold, oneMinuteOnly, and twoSided', () => {
    let twoMinutes = 0;
    let thirtySeconds = 0;
    for (let i = 0; i < RUNS; i++) {
      for (const step of buildWorkout(22)) {
        expect([30, 60, 120]).toContain(step.durationSeconds);
        if (step.durationSeconds === 120) twoMinutes++;
        if (step.durationSeconds === 30) thirtySeconds++;
        if (step.exercise.thirtySecondHold) expect(step.durationSeconds).toBe(30);
        else if (step.exercise.oneMinuteOnly || step.exercise.twoSided) expect(step.durationSeconds).toBe(60);
      }
    }
    expect(twoMinutes).toBeGreaterThan(0);
    expect(thirtySeconds).toBeGreaterThan(0);
  });

  it('does each exercise once', () => {
    for (let i = 0; i < RUNS; i++) {
      const steps = buildWorkout(22);
      expect(exercisesInOrder(steps).length).toBe(steps.filter((step) => step.side !== 2).length);
    }
  });
});

describe('buildWorkout with sets on', () => {
  const RUNS = 200;

  it.each(SET_SECONDS_OPTIONS)('holds every set for %i seconds, and exercises not in sets for their base hold', (setSeconds) => {
    for (let i = 0; i < RUNS; i++) {
      for (const step of buildWorkout(22, EXERCISES, { ...SETS_OPTIONS, setSeconds })) {
        expect(step.durationSeconds).toBe(step.exercise.setsOffByDefault ? baseHoldSeconds(step.exercise) : setSeconds);
      }
    }
  });

  it.each(SET_COUNT_OPTIONS)(
    "does all of an exercise's sets back to back, %i at most, and 1 for exercises not in sets",
    (setCount) => {
      for (let i = 0; i < RUNS; i++) {
        const steps = buildWorkout(22, EXERCISES, { ...SETS_OPTIONS, setCount });
        steps.forEach((step, index) => {
          const sets = step.sets ?? 1;
          expect(sets).toBeLessThanOrEqual(step.exercise.setsOffByDefault ? 1 : setCount);
          if (!continuesExercise(step)) {
            const group = steps.slice(index, index + sets * (step.exercise.twoSided ? 2 : 1));
            expect(group.every((s) => s.exercise === step.exercise && (s.sets ?? 1) === sets)).toBe(true);
          }
        });
      }
    }
  );

  it('fits fewer exercises in with more sets', () => {
    const average = (setCount: number) =>
      Array.from({ length: RUNS }, () => exercisesInOrder(buildWorkout(15, EXERCISES, { ...SETS_OPTIONS, setCount })).length)
        .reduce((sum, count) => sum + count, 0) / RUNS;
    expect(average(3)).toBeLessThan(average(2));
  });

  it('has fewer exercises than with sets off', () => {
    const average = (options: RoutineOptions) =>
      Array.from({ length: RUNS }, () => exercisesInOrder(buildWorkout(22, EXERCISES, options)).length)
        .reduce((sum, count) => sum + count, 0) / RUNS;
    expect(average(SETS_OPTIONS)).toBeLessThan(average(ONE_HOLD_OPTIONS));
  });

  it('fits more exercises in with shorter sets', () => {
    const average = (setSeconds: number) =>
      Array.from({ length: RUNS }, () => exercisesInOrder(buildWorkout(15, EXERCISES, { ...SETS_OPTIONS, setSeconds })).length)
        .reduce((sum, count) => sum + count, 0) / RUNS;
    expect(average(30)).toBeGreaterThan(average(60));
  });
});

describe('exerciseSteps with sets on', () => {
  it('does every set of a two-sided exercise on both sides, alternating', () => {
    const steps = exerciseSteps(byId('pigeon-stretch'), 22 * 60, SETS_OPTIONS);
    expect(steps.map(({ set, side }) => [set, side])).toEqual([
      [1, 1],
      [1, 2],
      [2, 1],
      [2, 2],
    ]);
    expect(steps.every((step) => step.sets === 2 && step.durationSeconds === 60)).toBe(true);
  });

  it('does the chosen number of sets', () => {
    const steps = exerciseSteps(byId('cossack-squat'), 22 * 60, THREE_SETS);
    expect(steps.map(({ set, sets, side }) => ({ set, sets, side }))).toEqual([
      { set: 1, sets: 3, side: undefined },
      { set: 2, sets: 3, side: undefined },
      { set: 3, sets: 3, side: undefined },
    ]);
    expect(exerciseSteps(byId('cossack-squat'), 22 * 60, SETS_OPTIONS)).toHaveLength(2);
    expect(exerciseSteps(byId('pigeon-stretch'), 22 * 60, THREE_SETS)).toHaveLength(6);
  });

  it('holds each set for the set length', () => {
    const steps = exerciseSteps(byId('cossack-squat'), 22 * 60, { ...THREE_SETS, setSeconds: 30 });
    expect(steps.map((step) => step.durationSeconds)).toEqual([30, 30, 30]);
  });

  it('does fewer sets when time is running out', () => {
    expect(exerciseSteps(byId('cossack-squat'), 120, THREE_SETS)).toHaveLength(2);
    expect(exerciseSteps(byId('cossack-squat'), 60, { ...THREE_SETS, setSeconds: 30 })).toHaveLength(2);
    expect(exerciseSteps(byId('pigeon-stretch'), 180, SETS_OPTIONS)).toEqual([
      { exercise: byId('pigeon-stretch'), durationSeconds: 60, side: 1 },
      { exercise: byId('pigeon-stretch'), durationSeconds: 60, side: 2 },
    ]);
  });

  it('does deep holds in sets rather than one long hold', () => {
    expect(exerciseSteps(byId('pancake'), 22 * 60, SETS_OPTIONS)).toEqual([
      { exercise: byId('pancake'), durationSeconds: 60, set: 1, sets: 2 },
      { exercise: byId('pancake'), durationSeconds: 60, set: 2, sets: 2 },
    ]);
  });

});

describe('exercises not done in sets', () => {
  /** The exercises asked to be one 1-minute hold with sets on. */
  const ONE_MINUTE_IDS = [
    'cat-cow',
    'downward-facing-dog',
    'three-legged-downward-facing-dog',
    'wrist-rocks',
    '90-to-90-rotations',
    'belly-down-foot-splay',
    'prayer-pose',
    'puppy-pose',
  ];

  /** Flows of the same kind, also off by default. */
  const FLOW_IDS = ['downward-facing-dog-to-cobra', 'cobra-to-prayer', 'scap-mobilization', 'elephant-walk', 'squat-to-stand'];

  it('include the one-minute flows and resting poses by default', () => {
    for (const id of [...ONE_MINUTE_IDS, ...FLOW_IDS]) expect(isDoneInSets(byId(id), {})).toBe(false);
    expect(isDoneInSets(byId('pancake'), {})).toBe(true);
  });

  it.each(MODES.filter(([, options]) => options.sets && !options.exerciseSets))(
    'are one base hold (30s or 1m) by default, with %s',
    (_, options) => {
      for (const id of ONE_MINUTE_IDS) {
        expect(exerciseSteps(byId(id), 22 * 60, options)).toEqual([
          { exercise: byId(id), durationSeconds: baseHoldSeconds(byId(id)) },
        ]);
      }
    }
  );

  it('do a two-sided 30-second exercise for 30 seconds per side, whatever the set length', () => {
    expect(exerciseSteps(byId('neck-side-stretch'), 22 * 60, { ...THREE_SETS, setSeconds: 60 })).toEqual([
      { exercise: byId('neck-side-stretch'), durationSeconds: 30, side: 1 },
      { exercise: byId('neck-side-stretch'), durationSeconds: 30, side: 2 },
    ]);
    expect(exerciseSteps(byId('neck-side-stretch'), 22 * 60, { ...THREE_SETS, setSeconds: 30 })).toEqual([
      { exercise: byId('neck-side-stretch'), durationSeconds: 30, side: 1 },
      { exercise: byId('neck-side-stretch'), durationSeconds: 30, side: 2 },
    ]);
  });

  it('follow the choice made for each exercise over its default', () => {
    const options: RoutineOptions = { ...SETS_OPTIONS, exerciseSets: { 'cat-cow': true, pancake: false } };
    expect(exerciseSteps(byId('cat-cow'), 22 * 60, options)).toEqual([
      { exercise: byId('cat-cow'), durationSeconds: 60, set: 1, sets: 2 },
      { exercise: byId('cat-cow'), durationSeconds: 60, set: 2, sets: 2 },
    ]);
    expect(exerciseSteps(byId('pancake'), 22 * 60, options)).toEqual([{ exercise: byId('pancake'), durationSeconds: 60 }]);
  });

  it('are held as usual with sets off', () => {
    const durations = (id: string) =>
      new Set(Array.from({ length: 200 }, () => exerciseSteps(byId(id), 22 * 60).map((step) => step.durationSeconds).join()));
    expect(durations('cat-cow')).toEqual(new Set(['60']));
    expect(durations('puppy-pose')).toEqual(new Set(['60', '120']));
    expect(durations('wrist-rocks')).toEqual(new Set(['30']));
    expect(durations('neck-side-stretch')).toEqual(new Set(['30,30']));
  });
});

describe('exerciseSteps with sets off', () => {
  it('does one hold of a multi-set exercise', () => {
    expect(exerciseSteps(byId('cossack-squat'), 22 * 60)).toEqual([{ exercise: byId('cossack-squat'), durationSeconds: 60 }]);
  });

  it('does a two-sided exercise for 1 minute per side', () => {
    expect(exerciseSteps(byId('pigeon-stretch'), 22 * 60)).toEqual([
      { exercise: byId('pigeon-stretch'), durationSeconds: 60, side: 1 },
      { exercise: byId('pigeon-stretch'), durationSeconds: 60, side: 2 },
    ]);
  });

  it('does active straight leg raise as 1 minute alternating with sets off, and in sets with sets on', () => {
    const exercise = byId('active-straight-leg-raise');
    const durations = new Set(Array.from({ length: 200 }, () => exerciseSteps(exercise, 22 * 60).map((step) => step.durationSeconds).join()));
    expect(durations).toEqual(new Set(['60']));
    expect(exerciseSteps(exercise, 22 * 60)).toEqual([{ exercise, durationSeconds: 60 }]);
    expect(exerciseSteps(exercise, 22 * 60, SETS_OPTIONS)).toEqual([
      { exercise, durationSeconds: 60, set: 1, sets: 2 },
      { exercise, durationSeconds: 60, set: 2, sets: 2 },
    ]);
  });

  it("doesn't hold for 2 minutes with only 1 left", () => {
    for (let i = 0; i < 100; i++) expect(exerciseSteps(byId('pancake'), 60)[0].durationSeconds).toBe(60);
  });
});

describe('filterExercises', () => {
  const ids = (positions: Position[], equipment: Equipment[], types: ExerciseType[] = [...EXERCISE_TYPES]) =>
    filterExercises({ positions, equipment, types }).map((e) => e.id);

  it('includes everything when everything is selected', () => {
    expect(filterExercises({ positions: [...POSITIONS], equipment: [...EQUIPMENT], types: [...EXERCISE_TYPES] })).toEqual(
      EXERCISES
    );
  });

  it('keeps only exercises of the selected type', () => {
    const everything = { positions: [...POSITIONS], equipment: [...EQUIPMENT] };

    const active = filterExercises({ ...everything, types: ['active'] });
    expect(active.length).toBeGreaterThan(0);
    expect(active.every((e) => e.active)).toBe(true);

    const passive = filterExercises({ ...everything, types: ['passive'] });
    expect(passive.length).toBeGreaterThan(0);
    expect(passive.every((e) => !e.active)).toBe(true);

    expect(active.length + passive.length).toBe(EXERCISES.length);
  });

  it('is empty when no type is selected', () => {
    expect(ids([...POSITIONS], [...EQUIPMENT], [])).toEqual([]);
  });

  it('keeps only exercises done without a mat, including squats and kneeling, and those that can be done either way', () => {
    const standing = ids(['standing'], [...EQUIPMENT]);

    expect(standing).toEqual(expect.arrayContaining(['standing-forward-fold', 'bottom-squat', 'knight-stretch']));
    expect(standing).toContain('neck-side-stretch');
    expect(standing).not.toContain('seated-pike-stretch');
    expect(standing).not.toContain('lying-knee-hug');
    expect(standing).not.toContain('cat-cow');
  });

  it('keeps only exercises done on a mat, and those that can be done either way', () => {
    const seated = ids(['seated'], [...EQUIPMENT]);

    expect(seated).toEqual(expect.arrayContaining(['seated-pike-stretch', 'lying-knee-hug', 'blackburn', 'cat-cow']));
    expect(seated).toContain('neck-side-stretch');
    expect(seated).not.toContain('standing-forward-fold');
    expect(seated).not.toContain('knight-stretch');
  });

  it('leaves out exercises needing equipment that is not selected', () => {
    const noWall = ids([...POSITIONS], ['band']);
    expect(noWall).not.toContain('couch-stretch');
    expect(noWall).not.toContain('leg-swings');
    expect(noWall).toContain('shoulder-pass-throughs');

    const noBand = ids([...POSITIONS], ['wall']);
    expect(noBand).not.toContain('shoulder-pass-throughs');
    expect(noBand).not.toContain('lying-hamstring-stretch');
    expect(noBand).toContain('couch-stretch');
  });

  it('is empty when no position is selected', () => {
    expect(ids([], [...EQUIPMENT])).toEqual([]);
  });

  // The narrowest selections the daily screen allows: one position, one type and no equipment.
  it.each(
    POSITIONS.flatMap((position) => EXERCISE_TYPES.map((type) => [position, type] as const))
  )('fills every daily length with only %s, %s and no equipment', (position, type) => {
    const library = filterExercises({ positions: [position], equipment: [], types: [type] });
    for (const [, options] of MODES) {
      for (const minutes of DAILY_MINUTES) {
        for (let i = 0; i < 100; i++) expectFills(buildWorkout(minutes, library, options), minutes, options);
      }
    }
  });
});

describe.each(MODES)('buildFocusWorkout with %s', (_, options) => {
  const RUNS = 100;
  const build = (minutes: number, areas: readonly ScoreArea[], tests: string[] = [], library = EXERCISES) =>
    buildFocusWorkout(minutes, areas, tests, library, options);
  const AREAS = ['hips', 'shoulders'] as const;
  const targets = (step: WorkoutStep) => step.exercise.areas.some((area) => (AREAS as readonly string[]).includes(area));

  it.each(DAILY_MINUTES)('fills exactly %i minutes', (minutes) => {
    for (let i = 0; i < RUNS; i++) expectFills(build(minutes, AREAS), minutes, options);
  });

  it.each(DAILY_MINUTES)('spends most of %i minutes on the focus areas, and some on others', (minutes) => {
    for (let i = 0; i < RUNS; i++) {
      const steps = build(minutes, AREAS);
      const focusSeconds = stepsSeconds(steps.filter(targets));
      expect(focusSeconds).toBeGreaterThanOrEqual(stepsSeconds(steps) * 0.75);
      expect(focusSeconds).toBeLessThan(stepsSeconds(steps));
    }
  });

  it('gives both areas time', () => {
    for (let i = 0; i < RUNS; i++) {
      const steps = build(15, ['ankles', 'shoulders']);
      for (const area of ['ankles', 'shoulders'] as const) {
        expect(steps.some((step) => step.exercise.areas.includes(area))).toBe(true);
      }
    }
  });

  it('keeps all the sets and sides of an exercise together', () => {
    for (let i = 0; i < RUNS; i++) {
      const steps = build(22, AREAS);
      steps.forEach((step, index) => {
        if (step.side === 1) expect(steps[index + 1]).toEqual({ ...step, side: 2 });
        if (step.side === 2) expect(steps[index - 1]).toEqual({ ...step, side: 1 });
        if (step.set && step.set > 1) {
          expect(steps[index - (step.side ? 2 : 1)]).toEqual({ ...step, set: step.set - 1 });
        }
      });
    }
  });

  it('never repeats an exercise back to back', () => {
    for (let i = 0; i < RUNS; i++) {
      const exercises = exercisesInOrder(build(22, AREAS));
      exercises.slice(1).forEach((exercise, index) => expect(exercise).not.toBe(exercises[index]));
    }
  });

  describe('with the weakest test in each area', () => {
    const TESTS = ['hip-internal-rotation', 'shoulder-external-rotation'];
    const trains = (test: string) => (step: WorkoutStep) => !!step.exercise.trains?.includes(test);

    it.each(DAILY_MINUTES)('always has exercises for each of them in %i minutes', (minutes) => {
      for (let i = 0; i < RUNS; i++) {
        const steps = build(minutes, AREAS, TESTS);
        for (const test of TESTS) expect(steps.some(trains(test))).toBe(true);
      }
    });

    it.each(DAILY_MINUTES)('still fills %i minutes, mostly on the focus areas', (minutes) => {
      for (let i = 0; i < RUNS; i++) {
        const steps = build(minutes, AREAS, TESTS);
        expectFills(steps, minutes, options);
        expect(stepsSeconds(steps.filter(targets))).toBeGreaterThanOrEqual(stepsSeconds(steps) * 0.75);
      }
    });

    it('leaves time for the rest of each area', () => {
      for (let i = 0; i < RUNS; i++) {
        const steps = build(22, AREAS, TESTS);
        expect(steps.some((step) => targets(step) && !TESTS.some((test) => trains(test)(step)))).toBe(true);
      }
    });

    it.each(FLEXIBILITY_TESTS.map((test) => [test.id, test.area] as const))(
      'fills the time when %s is the weakest',
      (test, area) => {
        for (const minutes of DAILY_MINUTES) {
          for (let i = 0; i < 25; i++) {
            const steps = build(minutes, [area], [test]);
            expectFills(steps, minutes, options);
            expect(steps.some(trains(test))).toBe(true);
          }
        }
      }
    );

    it('falls back to the area when nothing trains the test', () => {
      const library = EXERCISES.map((exercise) => ({ ...exercise, trains: undefined }));
      const steps = build(15, AREAS, TESTS, library);
      expectFills(steps, 15, options);
      expect(stepsSeconds(steps.filter(targets))).toBeGreaterThanOrEqual(stepsSeconds(steps) * 0.75);
    });
  });

  it('is a plain workout without focus areas', () => {
    expectFills(build(8, []), 8, options);
  });
});

describe.each(MODES)('buildWindDownWorkout with %s', (_, options) => {
  it.each(DAILY_MINUTES)('fills %i minutes using only wind-down exercises', (minutes) => {
    for (let run = 0; run < 20; run++) {
      const steps = buildWindDownWorkout(minutes, options);
      expectFills(steps, minutes, options);
      for (const step of steps) expect(WIND_DOWN_EXERCISES).toContain(step.exercise);
    }
  });

  it('does exercises in sets only with sets on, like the other routines', () => {
    const withSets = Array.from({ length: 20 }, () => buildWindDownWorkout(15, options)).flat().filter((step) => step.set);
    const anyInSets = options.sets && WIND_DOWN_EXERCISES.some((e) => isDoneInSets(e, options.exerciseSets ?? {}));
    if (anyInSets) expect(withSets.length).toBeGreaterThan(0);
    else expect(withSets).toEqual([]);
  });
});

describe('exercise ratings', () => {
  const RUNS = 100;
  const dislikeAll = (exercises: readonly { id: string }[]) =>
    Object.fromEntries(exercises.map((exercise) => [exercise.id, 'dislike' as const]));

  describe('withoutDisliked', () => {
    it('leaves out disliked exercises, and keeps liked and unrated ones', () => {
      const library = [byId('butterfly'), byId('pancake'), byId('puppy-pose')];

      expect(withoutDisliked(library, { butterfly: 'like', pancake: 'dislike' })).toEqual([
        byId('butterfly'),
        byId('puppy-pose'),
      ]);
    });

    it('keeps everything when every exercise is disliked, so a routine can still be built', () => {
      const library = [byId('butterfly'), byId('pancake')];

      expect(withoutDisliked(library, dislikeAll(library))).toEqual(library);
    });
  });

  it.each(MODES)('never puts a disliked exercise in a daily workout, with %s', (_, options) => {
    const disliked = dislikeAll(EXERCISES.filter((_, index) => index % 2 === 0));
    for (let i = 0; i < RUNS; i++) {
      const steps = buildWorkout(22, EXERCISES, options, disliked);
      expectFills(steps, 22, options);
      for (const step of steps) expect(disliked[step.exercise.id]).toBeUndefined();
    }
  });

  it('uses disliked exercises when every exercise that fits is disliked', () => {
    const library = filterExercises({ positions: ['standing'], equipment: [], types: ['active'] });
    const steps = buildWorkout(15, library, ONE_HOLD_OPTIONS, dislikeAll(library));

    expectFills(steps, 15, ONE_HOLD_OPTIONS);
    for (const step of steps) expect(library).toContain(step.exercise);
  });

  it('picks a liked exercise about twice as often', () => {
    const library = EXERCISES.filter((exercise) => !exercise.twoSided).slice(0, 10);
    const liked = library[3];
    const PICKS = 4000;
    let likedFirst = 0;
    for (let i = 0; i < PICKS; i++) {
      if (buildWorkout(1, library, ONE_HOLD_OPTIONS, { [liked.id]: 'like' })[0].exercise === liked) likedFirst++;
    }
    // Weighed against nine others at 1 each.
    const expected = LIKED_WEIGHT / (LIKED_WEIGHT + library.length - 1);
    expect(likedFirst / PICKS).toBeGreaterThan(expected - 0.03);
    expect(likedFirst / PICKS).toBeLessThan(expected + 0.03);
  });

  it.each(MODES)('never puts a disliked exercise in a focus workout, with %s', (_, options) => {
    const disliked = dislikeAll(EXERCISES.filter((exercise) => exercise.areas.includes('hips')).slice(0, 5));
    for (let i = 0; i < RUNS; i++) {
      const steps = buildFocusWorkout(15, ['hips'], ['hip-internal-rotation'], EXERCISES, options, disliked);
      expectFills(steps, 15, options);
      for (const step of steps) expect(disliked[step.exercise.id]).toBeUndefined();
    }
  });

  it('fills a focus area whose exercises are all disliked from the rest of the library', () => {
    const disliked = dislikeAll(EXERCISES.filter((exercise) => exercise.areas.includes('ankles')));
    for (let i = 0; i < RUNS; i++) {
      const steps = buildFocusWorkout(15, ['ankles', 'shoulders'], [], EXERCISES, ONE_HOLD_OPTIONS, disliked);
      expectFills(steps, 15, ONE_HOLD_OPTIONS);
      for (const step of steps) expect(disliked[step.exercise.id]).toBeUndefined();
    }
  });

  it.each(MODES)('never puts a disliked exercise in a wind-down workout, with %s', (_, options) => {
    const disliked = dislikeAll(WIND_DOWN_EXERCISES.filter((_, index) => index % 2 === 0));
    // One-sided ones left over let it come to exactly the time.
    expect(WIND_DOWN_EXERCISES.some((exercise) => !disliked[exercise.id] && !exercise.twoSided)).toBe(true);
    for (let i = 0; i < 20; i++) {
      const steps = buildWindDownWorkout(15, options, disliked);
      expectFills(steps, 15, options);
      for (const step of steps) expect(disliked[step.exercise.id]).toBeUndefined();
    }
  });
});

describe('formatClock', () => {
  it.each([
    [0, '0:00'],
    [5, '0:05'],
    [60, '1:00'],
    [125, '2:05'],
    [600, '10:00'],
  ])('formats %i seconds as %s', (seconds, expected) => {
    expect(formatClock(seconds)).toBe(expected);
  });
});
