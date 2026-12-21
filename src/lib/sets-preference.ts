/**
 * The sets setting, on the Sets screen (Settings, Advanced): whether generated routines do exercises in several
 * sets rather than one hold each, how many, how long a set is, which exercises are done in sets, and
 * how long to rest between sets of a one-sided exercise. Off unless turned on, so with it off routines
 * are one hold per exercise. This is about this phone rather than your data, so it lives in the
 * key-value store and isn't part of backups.
 */
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import type { Exercise } from '@/data/exercises';

export const SET_SECONDS_OPTIONS = [30, 60] as const;
export const DEFAULT_SET_SECONDS = 60;

export const SET_COUNT_OPTIONS = [2, 3] as const;
export const DEFAULT_SET_COUNT = 2;

/**
 * Rest before another set of a one-sided exercise. A two-sided exercise rests each side while you
 * hold the other, so it keeps the usual get-ready countdown between sets; a one-sided one would
 * otherwise go straight from one hold into the next with only that countdown.
 */
export const SET_REST_SECONDS_OPTIONS = [10, 20, 30, 45, 60] as const;
export const DEFAULT_SET_REST_SECONDS = 20;

/**
 * Exercises done in sets, or not, other than by default (see `Exercise.setsOffByDefault`), by id.
 * Chosen on the exercises in sets screen.
 */
export type ExerciseSets = Readonly<Record<string, boolean>>;

/**
 * How routines are built: `setCount` sets of `setSeconds` per side for each exercise done in sets
 * (see `isDoneInSets`), and one hold (30 seconds or 1 minute) per side for the rest; or with `enabled` off, one hold each.
 * `setRestSeconds` is the rest between sets of a one-sided exercise.
 */
export type SetsPreference = {
  enabled: boolean;
  setSeconds: number;
  setCount: number;
  exerciseSets: ExerciseSets;
  setRestSeconds: number;
};

// The keys still say "experimental", from when this was an experiment, so choices made then are kept.
const ENABLED_KEY = 'experimental.sets';
const SECONDS_KEY = 'experimental.setSeconds';
const COUNT_KEY = 'experimental.setCount';
const EXERCISE_SETS_KEY = 'experimental.exerciseSets';
const REST_KEY = 'experimental.setRestSeconds';

/** Whether `exercise` is done in sets with the sets setting on: as chosen in `exerciseSets`, or by default. */
export function isDoneInSets(exercise: Exercise, exerciseSets: ExerciseSets) {
  return exerciseSets[exercise.id] ?? !exercise.setsOffByDefault;
}

function readExerciseSets(): ExerciseSets {
  try {
    const stored = JSON.parse(Storage.getItemSync(EXERCISE_SETS_KEY) ?? '{}');
    return Object.fromEntries(Object.entries(stored).filter(([, inSets]) => typeof inSets === 'boolean')) as ExerciseSets;
  } catch {
    return {};
  }
}

function read(): SetsPreference {
  const seconds = Number(Storage.getItemSync(SECONDS_KEY));
  const count = Number(Storage.getItemSync(COUNT_KEY));
  const rest = Number(Storage.getItemSync(REST_KEY));
  return {
    enabled: Storage.getItemSync(ENABLED_KEY) === 'true',
    setSeconds: SET_SECONDS_OPTIONS.find((option) => option === seconds) ?? DEFAULT_SET_SECONDS,
    setCount: SET_COUNT_OPTIONS.find((option) => option === count) ?? DEFAULT_SET_COUNT,
    exerciseSets: readExerciseSets(),
    setRestSeconds: SET_REST_SECONDS_OPTIONS.find((option) => option === rest) ?? DEFAULT_SET_REST_SECONDS,
  };
}

let current = read();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function update(next: SetsPreference) {
  current = next;
  listeners.forEach((listener) => listener());
}

export function getSetsPreference() {
  return current;
}

export function setSetsEnabled(enabled: boolean) {
  Storage.setItemSync(ENABLED_KEY, String(enabled));
  update({ ...current, enabled });
}

export function setSetSeconds(setSeconds: number) {
  Storage.setItemSync(SECONDS_KEY, String(setSeconds));
  update({ ...current, setSeconds });
}

export function setSetCount(setCount: number) {
  Storage.setItemSync(COUNT_KEY, String(setCount));
  update({ ...current, setCount });
}

/**
 * Chooses whether `exercise` is done in sets. Choosing its default forgets the choice, so it follows
 * the default if that changes.
 */
export function setExerciseInSets(exercise: Exercise, inSets: boolean) {
  const { [exercise.id]: _, ...exerciseSets } = current.exerciseSets;
  const next: ExerciseSets = inSets === !exercise.setsOffByDefault ? exerciseSets : { ...exerciseSets, [exercise.id]: inSets };
  Storage.setItemSync(EXERCISE_SETS_KEY, JSON.stringify(next));
  update({ ...current, exerciseSets: next });
}

/** Puts every exercise back to its default, forgetting the choices made. */
export function resetExerciseSets() {
  Storage.setItemSync(EXERCISE_SETS_KEY, JSON.stringify({}));
  update({ ...current, exerciseSets: {} });
}

export function setSetRestSeconds(setRestSeconds: number) {
  Storage.setItemSync(REST_KEY, String(setRestSeconds));
  update({ ...current, setRestSeconds });
}

export function useSetsPreference() {
  return useSyncExternalStore(subscribe, getSetsPreference);
}
