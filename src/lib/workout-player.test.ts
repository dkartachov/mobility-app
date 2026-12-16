import { EXERCISES } from '@/data/exercises';

import type { WorkoutStep } from './workout';
import { createPlayerReducer, type PlayerState } from './workout-player';

const BUFFER_MS = 10_000;
const steps: WorkoutStep[] = [
  { exercise: EXERCISES[0], durationSeconds: 60 },
  { exercise: EXERCISES[1], durationSeconds: 60 },
];
const reducer = createPlayerReducer(steps, BUFFER_MS);

const holding: PlayerState = { index: 1, phase: 'active', remainingMs: 25_000, paused: false, countdown: 3 };

describe('timeouts', () => {
  it('resets the current exercise to its get-ready countdown and starts the timeout', () => {
    const state = reducer(holding, { type: 'startTimeout', seconds: 30 });

    expect(state).toMatchObject({ index: 1, phase: 'buffer', remainingMs: BUFFER_MS, timeoutMs: 30_000 });
    expect(state.countdown).toBe(holding.countdown + 1);
  });

  it('counts down the timeout while the exercise timer waits', () => {
    const started = reducer(holding, { type: 'startTimeout', seconds: 30 });
    const state = reducer(started, { type: 'tick', deltaMs: 1000 });

    expect(state.timeoutMs).toBe(29_000);
    expect(state.remainingMs).toBe(BUFFER_MS);
  });

  it('calls you back when the timeout runs out, then the exercise timer continues', () => {
    const started = reducer(holding, { type: 'startTimeout', seconds: 30 });
    const ended = reducer(started, { type: 'tick', deltaMs: 30_000 });

    expect(ended.timeoutMs).toBeUndefined();
    expect(ended.cue).toEqual({ type: 'timeoutOver' });
    expect(ended.remainingMs).toBe(BUFFER_MS);

    expect(reducer(ended, { type: 'tick', deltaMs: 1000 }).remainingMs).toBe(BUFFER_MS - 1000);
  });

  it('adds time to a running timeout, leaving the exercise timer alone', () => {
    const started = reducer(holding, { type: 'startTimeout', seconds: 30 });
    const ticked = reducer(started, { type: 'tick', deltaMs: 10_000 });
    const state = reducer(ticked, { type: 'extendTimeout', seconds: 30 });

    expect(state.timeoutMs).toBe(50_000);
    expect(state.remainingMs).toBe(BUFFER_MS);
    expect(state.countdown).toBe(started.countdown);
  });

  it('ignores adding time once the timeout is over', () => {
    expect(reducer(holding, { type: 'extendTimeout', seconds: 30 })).toBe(holding);
  });

  it('ends early without a sound when resumed by hand', () => {
    const started = reducer(holding, { type: 'startTimeout', seconds: 30 });
    const ended = reducer(started, { type: 'endTimeout' });

    expect(ended.timeoutMs).toBeUndefined();
    expect(ended.cue).toBeUndefined();
    expect(ended).toMatchObject({ index: 1, phase: 'buffer', remainingMs: BUFFER_MS });
  });
});

describe('cues', () => {
  it('dings when a hold ends with more exercises to come', () => {
    const first: PlayerState = { ...holding, index: 0 };
    expect(reducer(first, { type: 'tick', deltaMs: 25_000 })).toMatchObject({ index: 1, cue: { type: 'done' } });
  });

  it('marks the end of the last hold as finishing, not just another ding', () => {
    const ended = reducer(holding, { type: 'tick', deltaMs: 25_000 });
    expect(ended).toMatchObject({ phase: 'finished', cue: { type: 'finished' } });
  });
});

describe('get-ready countdown cues', () => {
  const resting: PlayerState = { index: 1, phase: 'buffer', remainingMs: BUFFER_MS, paused: false, countdown: 3 };

  /** Runs the timer in steps of `deltaMs` for `forMs`, collecting each new cue and when it came. */
  function run(from: PlayerState, forMs: number, deltaMs = 250, run = reducer) {
    const cues: { atMs: number; type: string }[] = [];
    let state = from;
    for (let elapsed = deltaMs; elapsed <= forMs; elapsed += deltaMs) {
      const next = run(state, { type: 'tick', deltaMs });
      if (next.cue && next.cue !== state.cue) cues.push({ atMs: elapsed, type: next.cue.type });
      state = next;
    }
    return cues;
  }

  it('ticks as the timer turns to 3, 2 and 1, then starts the hold with the go tone', () => {
    expect(run(resting, BUFFER_MS)).toEqual([
      { atMs: 7000, type: 'countdownTick' },
      { atMs: 8000, type: 'countdownTick' },
      { atMs: 9000, type: 'countdownTick' },
      { atMs: 10_000, type: 'go' },
    ]);
  });

  it('ticks once per second even when the timer ticks unevenly', () => {
    const cues = run(resting, BUFFER_MS, 400).map((cue) => cue.type);
    expect(cues).toEqual(['countdownTick', 'countdownTick', 'countdownTick', 'go']);
  });

  it('lets the go tone start the hold, leaving the ding for its end', () => {
    const started = reducer({ ...resting, remainingMs: 100 }, { type: 'tick', deltaMs: 100 });
    expect(started).toMatchObject({ phase: 'active', cue: { type: 'go' } });
  });

  it('stays quiet through a paused countdown', () => {
    const paused = { ...resting, remainingMs: 3500, paused: true };
    expect(reducer(paused, { type: 'tick', deltaMs: 1000 })).toBe(paused);
  });

  it("doesn't tick until a timeout is over", () => {
    const onTimeout = { ...resting, remainingMs: 3500, timeoutMs: 30_000 };
    expect(reducer(onTimeout, { type: 'tick', deltaMs: 1000 }).cue).toBeUndefined();
  });

  it("doesn't tick during a hold's last seconds", () => {
    expect(run({ ...holding, remainingMs: 4000 }, 3900)).toEqual([]);
  });

  it('only plays the go tone after a countdown too short to tick over the cues that start it', () => {
    const twoSided = EXERCISES.find((exercise) => exercise.twoSided)!;
    const sided: WorkoutStep[] = [
      { exercise: twoSided, durationSeconds: 30, side: 1 },
      { exercise: twoSided, durationSeconds: 30, side: 2 },
    ];
    const switching: PlayerState = { index: 1, phase: 'buffer', remainingMs: 3000, paused: false, countdown: 0 };
    expect(run(switching, 3000, 250, createPlayerReducer(sided, BUFFER_MS, 3000))).toEqual([
      { atMs: 3000, type: 'go' },
    ]);
  });
});

describe('side switch countdown', () => {
  const SWITCH_MS = 3000;
  const twoSided = EXERCISES.find((exercise) => exercise.twoSided)!;
  const oneSided = EXERCISES.find((exercise) => !exercise.twoSided)!;
  const sided: WorkoutStep[] = [
    { exercise: oneSided, durationSeconds: 60 },
    { exercise: twoSided, durationSeconds: 30, side: 1 },
    { exercise: twoSided, durationSeconds: 30, side: 2 },
  ];
  const sidedReducer = createPlayerReducer(sided, BUFFER_MS, SWITCH_MS);
  const at = (index: number): PlayerState => ({ index, phase: 'active', remainingMs: 1000, paused: false, countdown: 0 });

  it('uses the shorter countdown before the second side', () => {
    expect(sidedReducer(at(1), { type: 'tick', deltaMs: 1000 })).toMatchObject({ index: 2, remainingMs: SWITCH_MS });
  });

  it('uses the full countdown before a new exercise', () => {
    expect(sidedReducer(at(0), { type: 'tick', deltaMs: 1000 })).toMatchObject({ index: 1, remainingMs: BUFFER_MS });
  });

  it('applies to skipping and resetting too', () => {
    expect(sidedReducer(at(0), { type: 'goTo', index: 2 }).remainingMs).toBe(SWITCH_MS);
    expect(sidedReducer(at(2), { type: 'reset' }).remainingMs).toBe(SWITCH_MS);
  });

  it('defaults to the full countdown', () => {
    expect(createPlayerReducer(sided, BUFFER_MS)(at(1), { type: 'tick', deltaMs: 1000 }).remainingMs).toBe(BUFFER_MS);
  });
});

describe('sets', () => {
  const SWITCH_MS = 3000;
  const oneSided = EXERCISES.find((exercise) => !exercise.twoSided)!;
  const twoSided = EXERCISES.find((exercise) => exercise.twoSided)!;
  const steps: WorkoutStep[] = [
    { exercise: oneSided, durationSeconds: 60, set: 1, sets: 2 },
    { exercise: oneSided, durationSeconds: 60, set: 2, sets: 2 },
    { exercise: twoSided, durationSeconds: 60, side: 1, set: 1, sets: 2 },
    { exercise: twoSided, durationSeconds: 60, side: 2, set: 1, sets: 2 },
    { exercise: twoSided, durationSeconds: 60, side: 1, set: 2, sets: 2 },
    { exercise: twoSided, durationSeconds: 60, side: 2, set: 2, sets: 2 },
  ];
  const setReducer = createPlayerReducer(steps, BUFFER_MS, SWITCH_MS);
  const at = (index: number): PlayerState => ({ index, phase: 'active', remainingMs: 1000, paused: false, countdown: 0 });

  it('dings and uses the shorter countdown before the next set', () => {
    expect(setReducer(at(0), { type: 'tick', deltaMs: 1000 })).toMatchObject({
      index: 1,
      remainingMs: SWITCH_MS,
      cue: { type: 'done' },
    });
  });

  it('uses the full countdown before a new exercise', () => {
    expect(setReducer(at(1), { type: 'tick', deltaMs: 1000 })).toMatchObject({ index: 2, remainingMs: BUFFER_MS });
  });

  it('says to switch sides between every side, including going back to the first for the next set', () => {
    for (const index of [2, 3, 4]) {
      expect(setReducer(at(index), { type: 'tick', deltaMs: 1000 })).toMatchObject({
        index: index + 1,
        remainingMs: SWITCH_MS,
        cue: { type: 'switchSides' },
      });
    }
  });
});

describe('rest between sets of a one-sided exercise', () => {
  const SWITCH_MS = 3000;
  const REST_MS = 30_000;
  const oneSided = EXERCISES.find((exercise) => !exercise.twoSided)!;
  const twoSided = EXERCISES.find((exercise) => exercise.twoSided)!;
  const steps: WorkoutStep[] = [
    { exercise: oneSided, durationSeconds: 60, set: 1, sets: 2 },
    { exercise: oneSided, durationSeconds: 60, set: 2, sets: 2 },
    { exercise: twoSided, durationSeconds: 60, side: 1, set: 1, sets: 2 },
    { exercise: twoSided, durationSeconds: 60, side: 2, set: 1, sets: 2 },
    { exercise: twoSided, durationSeconds: 60, side: 1, set: 2, sets: 2 },
  ];
  const restReducer = createPlayerReducer(steps, BUFFER_MS, SWITCH_MS, REST_MS);
  const at = (index: number): PlayerState => ({ index, phase: 'active', remainingMs: 1000, paused: false, countdown: 0 });

  it('rests for its own length before the next set', () => {
    expect(restReducer(at(0), { type: 'tick', deltaMs: 1000 })).toMatchObject({ index: 1, remainingMs: REST_MS });
  });

  it('applies to skipping and resetting too', () => {
    expect(restReducer(at(0), { type: 'goTo', index: 1 }).remainingMs).toBe(REST_MS);
    expect(restReducer(at(1), { type: 'reset' }).remainingMs).toBe(REST_MS);
  });

  it("leaves new exercises and a two-sided exercise's sides and sets alone", () => {
    expect(restReducer(at(1), { type: 'tick', deltaMs: 1000 }).remainingMs).toBe(BUFFER_MS);
    expect(restReducer(at(2), { type: 'tick', deltaMs: 1000 }).remainingMs).toBe(SWITCH_MS);
    expect(restReducer(at(3), { type: 'tick', deltaMs: 1000 }).remainingMs).toBe(SWITCH_MS);
  });

  it('defaults to the side switch countdown', () => {
    const reducer = createPlayerReducer(steps, BUFFER_MS, SWITCH_MS);
    expect(reducer(at(0), { type: 'tick', deltaMs: 1000 }).remainingMs).toBe(SWITCH_MS);
  });
});
