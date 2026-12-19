/**
 * Development-only switches, toggled from the Developer screen (Settings, Developer tools). They always read
 * as off outside the development build, even if a value was stored (see `DEV_TOOLS_ENABLED`).
 */
import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

import { DEV_TOOLS_ENABLED } from './app-variant';

function devSwitch(key: string) {
  let enabled = DEV_TOOLS_ENABLED && Storage.getItemSync(key) === 'true';
  const listeners = new Set<() => void>();

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  const get = () => enabled;
  const set = (next: boolean) => {
    if (!DEV_TOOLS_ENABLED) return;
    Storage.setItemSync(key, String(next));
    enabled = next;
    listeners.forEach((listener) => listener());
  };
  const use = () => useSyncExternalStore(subscribe, get);

  return { get, set, use };
}

/** Short buffers and holds in workouts, see `FAST_BUFFER_SECONDS` and `FAST_STEP_SECONDS`. */
const fastWorkouts = devSwitch('dev.fastWorkouts');
export const getFastWorkouts = fastWorkouts.get;
export const setFastWorkouts = fastWorkouts.set;
export const useFastWorkouts = fastWorkouts.use;

/** Timeouts in workouts last `SHORT_TIMEOUT_SECONDS`. Adding time to one still adds the usual amount. */
const shortTimeouts = devSwitch('dev.shortTimeouts');
export const getShortTimeouts = shortTimeouts.get;
export const setShortTimeouts = shortTimeouts.set;
export const useShortTimeouts = shortTimeouts.use;

/** Next works in flexibility tests without a measurement, and the warm-up can be skipped; skipped measurements save as 0. */
const skipTestMeasurements = devSwitch('dev.skipTestMeasurements');
export const setSkipTestMeasurements = skipTestMeasurements.set;
export const useSkipTestMeasurements = skipTestMeasurements.use;
