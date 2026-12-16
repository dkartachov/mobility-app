import type { WorkoutCue } from '@/hooks/use-workout-cues';

import { continuesExercise, restsBeforeSet, type WorkoutStep } from './workout';

/** `buffer` is the get-ready countdown; `finished` only happens after the last exercise. */
export type Phase = 'buffer' | 'active' | 'finished';

export type PlayerState = {
  index: number;
  phase: Phase;
  remainingMs: number;
  paused: boolean;
  /** Bumped whenever a countdown (re)starts, so the timer bar knows to restart its fill. */
  countdown: number;
  /** Time left in a timeout, if one is running. The exercise timer waits at its start until it ends. */
  timeoutMs?: number;
  /** The latest sound cue. Only set by the timer itself, so skipping around stays quiet. */
  cue?: { type: WorkoutCue };
};

export type PlayerAction =
  | { type: 'tick'; deltaMs: number }
  | { type: 'pause' }
  | { type: 'resume' }
  | { type: 'reset' }
  | { type: 'goTo'; index: number }
  | { type: 'startTimeout'; seconds: number }
  | { type: 'extendTimeout'; seconds: number }
  | { type: 'endTimeout' };

/** When the "10 seconds" cue is spoken. */
const WARNING_MS = 10_000;

/** The get-ready countdown ticks at 3, 2 and 1 seconds left. */
const COUNTDOWN_MS = 3000;

/**
 * How far ahead of each second its tick is cued. The tick sound starts with this much silence:
 * after a few quiet seconds the phone's audio output goes to sleep, and waking it cuts off the
 * start of the next sound, which would otherwise be all of the first tick. Cueing it early keeps
 * the tick itself on the second.
 */
export const TICK_LEAD_MS = 200;

/**
 * The shortest get-ready countdown that gets ticks. A shorter one (the warm-up's 3 s side switch)
 * would tick over the ding and "switch sides" that start it, so it stays quiet.
 */
const MIN_TICKING_BUFFER_MS = 2 * COUNTDOWN_MS;

/**
 * The get-ready countdown before a step. Switching sides or starting another set of the same
 * exercise can take less time than getting into a new exercise, since you're already set up for it.
 * Another set of a one-sided exercise comes straight after holding it, so it gets its own rest,
 * `setRestBufferMs` (see `restsBeforeSet`).
 */
export function stepBufferMs(
  step: WorkoutStep,
  bufferMs: number,
  sideSwitchBufferMs = bufferMs,
  setRestBufferMs = sideSwitchBufferMs
) {
  if (restsBeforeSet(step)) return setRestBufferMs;
  return continuesExercise(step) ? sideSwitchBufferMs : bufferMs;
}

/** The cue for moving on to `next`: switching sides gets a voice cue after the ding, anything else just the ding. */
function nextCue(next: WorkoutStep): WorkoutCue {
  return next.side !== undefined && continuesExercise(next) ? 'switchSides' : 'done';
}

/**
 * Whether going from `beforeMs` to `afterMs` left passes a whole second from `withinMs` down to 1:
 * the moment the timer's number turns to 3, 2 or 1, since it shows the seconds rounded up.
 */
function crossedSecond(beforeMs: number, afterMs: number, withinMs: number) {
  const second = Math.ceil(afterMs / 1000) * 1000;
  return second > 0 && second <= withinMs && beforeMs > second;
}

export function createPlayerReducer(
  steps: WorkoutStep[],
  bufferMs: number,
  sideSwitchBufferMs = bufferMs,
  setRestBufferMs = sideSwitchBufferMs
) {
  function startStep(state: PlayerState, index: number): PlayerState {
    const remainingMs = stepBufferMs(steps[index], bufferMs, sideSwitchBufferMs, setRestBufferMs);
    return { ...state, index, phase: 'buffer', remainingMs, countdown: state.countdown + 1 };
  }

  return function reducer(state: PlayerState, action: PlayerAction): PlayerState {
    switch (action.type) {
      case 'tick': {
        if (state.paused || state.phase === 'finished') return state;
        if (state.timeoutMs !== undefined) {
          const timeoutMs = state.timeoutMs - action.deltaMs;
          // Only a timeout that runs out makes a sound: you may have walked away, but you know if you ended it yourself.
          return timeoutMs > 0
            ? { ...state, timeoutMs }
            : { ...state, timeoutMs: undefined, cue: { type: 'timeoutOver' } };
        }
        const remainingMs = state.remainingMs - action.deltaMs;
        if (remainingMs > 0) {
          if (state.phase === 'buffer') {
            const ticks =
              stepBufferMs(steps[state.index], bufferMs, sideSwitchBufferMs, setRestBufferMs) >= MIN_TICKING_BUFFER_MS &&
              crossedSecond(state.remainingMs - TICK_LEAD_MS, remainingMs - TICK_LEAD_MS, COUNTDOWN_MS);
            return { ...state, remainingMs, cue: ticks ? { type: 'countdownTick' } : state.cue };
          }
          // Holds too short for a real 10 s warning (dev fast mode) get it halfway, so the cue can still be heard.
          const warningMs = Math.min(WARNING_MS, (steps[state.index].durationSeconds * 1000) / 2);
          const crossedWarning = state.remainingMs > warningMs && remainingMs <= warningMs;
          return { ...state, remainingMs, cue: crossedWarning ? { type: 'tenSeconds' } : state.cue };
        }

        if (state.phase === 'buffer') {
          return {
            ...state,
            phase: 'active',
            remainingMs: steps[state.index].durationSeconds * 1000,
            countdown: state.countdown + 1,
          };
        }
        const next = steps[state.index + 1];
        if (next) {
          return { ...startStep(state, state.index + 1), cue: { type: nextCue(next) } };
        }
        return { ...state, phase: 'finished', remainingMs: 0, cue: { type: 'finished' } };
      }
      case 'pause':
        return { ...state, paused: true };
      case 'resume':
        return { ...state, paused: false };
      case 'reset':
        return startStep(state, state.index);
      case 'goTo':
        return startStep(state, Math.min(Math.max(action.index, 0), steps.length - 1));
      case 'startTimeout':
        return { ...startStep(state, state.index), timeoutMs: action.seconds * 1000 };
      case 'extendTimeout':
        // A tap can land just after the timeout ran out, which mustn't start a new one.
        if (state.timeoutMs === undefined) return state;
        return { ...state, timeoutMs: state.timeoutMs + action.seconds * 1000 };
      case 'endTimeout':
        return { ...state, timeoutMs: undefined };
    }
  };
}
