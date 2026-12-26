import Storage from 'expo-sqlite/kv-store';
import { useSyncExternalStore } from 'react';

const STORAGE_KEY = 'experimentalStudioUi';

function readStored(): boolean {
  return Storage.getItemSync(STORAGE_KEY) === 'true';
}

let current = readStored();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getExperimentalUiEnabled(): boolean {
  return current;
}

export function setExperimentalUiEnabled(enabled: boolean) {
  Storage.setItemSync(STORAGE_KEY, enabled ? 'true' : 'false');
  current = enabled;
  listeners.forEach((listener) => listener());
}

/** Whether the experimental Warm Studio / Nocturnal Calm UI is active. */
export function useExperimentalUi(): boolean {
  return useSyncExternalStore(subscribe, getExperimentalUiEnabled);
}
