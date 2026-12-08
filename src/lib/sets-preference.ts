/**
 * The experimental sets setting: whether generated routines do exercises in several sets rather
 * than one hold each, how many, how long a set is, and how long to rest between sets of a
 * one-sided exercise. Off unless turned on, so turning
 * it off goes back to how routines were. This is about this phone rather than your data, so it lives
 * in the key-value store and isn't part of backups.
 */
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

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
 * How routines are built: `setCount` sets of `setSeconds` per side for each exercise (one for
 * `Exercise.singleSet` ones), or with `enabled` off, one hold each. `setRestSeconds` is the rest
 * between sets of a one-sided exercise.
 */
export type SetsPreference = { enabled: boolean; setSeconds: number; setCount: number; setRestSeconds: number };

const ENABLED_KEY = 'experimental.sets';
const SECONDS_KEY = 'experimental.setSeconds';
const COUNT_KEY = 'experimental.setCount';
const REST_KEY = 'experimental.setRestSeconds';

function read(): SetsPreference {
  const seconds = Number(Storage.getItemSync(SECONDS_KEY));
  const count = Number(Storage.getItemSync(COUNT_KEY));
  const rest = Number(Storage.getItemSync(REST_KEY));
  return {
    enabled: Storage.getItemSync(ENABLED_KEY) === 'true',
    setSeconds: SET_SECONDS_OPTIONS.find((option) => option === seconds) ?? DEFAULT_SET_SECONDS,
    setCount: SET_COUNT_OPTIONS.find((option) => option === count) ?? DEFAULT_SET_COUNT,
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

export function setSetRestSeconds(setRestSeconds: number) {
  Storage.setItemSync(REST_KEY, String(setRestSeconds));
  update({ ...current, setRestSeconds });
}

export function useSetsPreference() {
  return useSyncExternalStore(subscribe, getSetsPreference);
}
