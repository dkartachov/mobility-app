/**
 * The experimental sets setting: whether generated routines do exercises in several sets (see
 * `Exercise.sets`) rather than one hold each, and how long a set is. Off unless turned on, so turning
 * it off goes back to how routines were. This is about this phone rather than your data, so it lives
 * in the key-value store and isn't part of backups.
 */
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

export const SET_SECONDS_OPTIONS = [30, 45, 60] as const;
export const DEFAULT_SET_SECONDS = 60;

/** How routines are built: in sets of `setSeconds` per side, or with `sets` off, one hold each. */
export type SetsPreference = { enabled: boolean; setSeconds: number };

const ENABLED_KEY = 'experimental.sets';
const SECONDS_KEY = 'experimental.setSeconds';

function read(): SetsPreference {
  const seconds = Number(Storage.getItemSync(SECONDS_KEY));
  return {
    enabled: Storage.getItemSync(ENABLED_KEY) === 'true',
    setSeconds: SET_SECONDS_OPTIONS.find((option) => option === seconds) ?? DEFAULT_SET_SECONDS,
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

export function useSetsPreference() {
  return useSyncExternalStore(subscribe, getSetsPreference);
}
