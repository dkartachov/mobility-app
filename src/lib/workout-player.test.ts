import { EXERCISES } from '@/data/exercises';

import type { WorkoutStep } from './workout';
import { COUNTDOWN_SOUND_AT_MS, createPlayerReducer, msUntilNextChange, type PlayerState } from './workout-player';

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
    const cues: { atMs: number; type: string; fromMs?: number }[] = [];
    let state = from;
    for (let elapsed = deltaMs; elapsed <= forMs; elapsed += deltaMs) {
      const next = run(state, { type: 'tick', deltaMs });
      if (next.cue && next.cue !== state.cue) cues.push({ atMs: elapsed, ...next.cue });
      state = next;
    }
    return cues;
  }

  it('starts the countdown sound once, so its ticks land on 3, 2 and 1, and starts the hold quietly', () => {
    expect(run(resting, BUFFER_MS, 50)).toEqual([
      { atMs: BUFFER_MS - COUNTDOWN_SOUND_AT_MS, type: 'countdown', fromMs: 0 },
    ]);
  });

  it('starts the sound from its beginning even when the timer wakes late, keeping its lead-in silence', () => {
    const late = reducer({ ...resting, remainingMs: COUNTDOWN_SOUND_AT_MS + 100 }, { type: 'tick', deltaMs: 120 });
    expect(late.cue).toEqual({ type: 'countdown', fromMs: 0 });
  });

  it('picks the sound up where the countdown is when resumed within it', () => {
    const paused = { ...resting, remainingMs: 2500, paused: true };
    expect(reducer(paused, { type: 'resume' }).cue).toEqual({ type: 'countdown', fromMs: COUNTDOWN_SOUND_AT_MS - 2500 });
  });

  it('stays quiet when resumed before the countdown sound or during a hold', () => {
    expect(reducer({ ...resting, remainingMs: 5000, paused: true }, { type: 'resume' }).cue).toBeUndefined();
    expect(reducer({ ...holding, remainingMs: 2500, paused: true }, { type: 'resume' }).cue).toBeUndefined();
  });

  it('stays quiet through a paused countdown', () => {
    const paused = { ...resting, remainingMs: 3500, paused: true };
    expect(reducer(paused, { type: 'tick', deltaMs: 1000 })).toBe(paused);
  });

  it("doesn't start the sound until a timeout is over", () => {
    const onTimeout = { ...resting, remainingMs: 3500, timeoutMs: 30_000 };
    expect(reducer(onTimeout, { type: 'tick', deltaMs: 1000 }).cue).toBeUndefined();
    expect(reducer({ ...onTimeout, paused: true }, { type: 'resume' }).cue).toBeUndefined();
  });

  it("doesn't tick during a hold's last seconds", () => {
    expect(run({ ...holding, remainingMs: 4000 }, 3900)).toEqual([]);
  });

  it("doesn't tick in a countdown too short to tick over the cues that start it", () => {
    const twoSided = EXERCISES.find((exercise) => exercise.twoSided)!;
    const sided: WorkoutStep[] = [
      { exercise: twoSided, durationSeconds: 30, side: 1 },
      { exercise: twoSided, durationSeconds: 30, side: 2 },
    ];
    const sidedReducer = createPlayerReducer(sided, BUFFER_MS, 3000);
    const switching: PlayerState = { index: 1, phase: 'buffer', remainingMs: 3000, paused: false, countdown: 0 };
    expect(run(switching, 3000, 250, sidedReducer)).toEqual([]);
    expect(sidedReducer({ ...switching, remainingMs: 2000, paused: true }, { type: 'resume' }).cue).toBeUndefined();
  });
});

describe('timer wake-ups', () => {
  const at = (state: Partial<PlayerState>): PlayerState => ({
    index: 0,
    phase: 'active',
    remainingMs: 10_000,
    paused: false,
    countdown: 0,
    ...state,
  });

  it('wakes when the number on screen next changes', () => {
    expect(msUntilNextChange(at({ remainingMs: 25_000 }))).toBe(1000);
    expect(msUntilNextChange(at({ remainingMs: 24_350 }))).toBe(350);
    expect(msUntilNextChange(at({ remainingMs: 400 }))).toBe(400);
  });

  it('wakes for the countdown sound between two numbers', () => {
    expect(msUntilNextChange(at({ phase: 'buffer', remainingMs: 4000 }))).toBe(4000 - COUNTDOWN_SOUND_AT_MS);
    expect(msUntilNextChange(at({ phase: 'buffer', remainingMs: COUNTDOWN_SOUND_AT_MS }))).toBe(COUNTDOWN_SOUND_AT_MS % 1000);
    // Not for a hold, which has no countdown sound.
    expect(msUntilNextChange(at({ remainingMs: 4000 }))).toBe(1000);
  });

  it("follows the timeout's clock while one runs", () => {
    expect(msUntilNextChange(at({ phase: 'buffer', remainingMs: 4000, timeoutMs: 12_700 }))).toBe(700);
  });

  it('lands every number change and the countdown sound on time through a whole rest', () => {
    const reducer = createPlayerReducer(steps, BUFFER_MS);
    let state: PlayerState = { index: 1, phase: 'buffer', remainingMs: BUFFER_MS, paused: false, countdown: 0 };
    const wakes: number[] = [];
    const soundAt: number[] = [];
    let elapsed = 0;
    while (state.phase === 'buffer') {
      const wait = msUntilNextChange(state);
      elapsed += wait;
      const next = reducer(state, { type: 'tick', deltaMs: wait });
      if (next.cue !== state.cue) soundAt.push(elapsed);
      wakes.push(elapsed);
      state = next;
    }
    expect(wakes).toEqual([1000, 2000, 3000, 4000, 5000, 6000, 6800, 7000, 8000, 9000, 10_000]);
    expect(soundAt).toEqual([BUFFER_MS - COUNTDOWN_SOUND_AT_MS]);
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
