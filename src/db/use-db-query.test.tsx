import { act, renderHook, waitFor } from '@testing-library/react-native';

import { createScreenTestDb } from '@/test-utils/sqlite';

import { useDbQuery } from './use-db-query';

let mockDb: Awaited<ReturnType<typeof createScreenTestDb>>;
jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => mockDb.db,
  addDatabaseChangeListener: (listener: (event: { tableName: string }) => void) => mockDb.listen(listener),
}));

const countGoals = jest.fn(async () => 'async');
const countGoalsSync = jest.fn(() => 'sync');

beforeEach(async () => {
  mockDb = await createScreenTestDb();
  jest.clearAllMocks();
});

describe('useDbQuery', () => {
  it('runs the query when it opens', async () => {
    const { result } = await renderHook(() => useDbQuery(countGoals, ['goals']));

    await waitFor(() => expect(result.current).toBe('async'));
  });

  it('fills the first render from the synchronous query', async () => {
    // Stalled, so only the synchronous query can have filled it in.
    const stalled = () => new Promise<string>(() => {});
    const { result } = await renderHook(() => useDbQuery(stalled, ['goals'], countGoalsSync));

    expect(result.current).toBe('sync');
  });

  it("keeps the synchronous result when the other query finds the same, so it doesn't re-render", async () => {
    const sync = { goals: 1 };
    const same = jest.fn(async () => ({ goals: 1 }));
    const { result } = await renderHook(() => useDbQuery(same, ['goals'], () => sync));

    await waitFor(() => expect(same).toHaveBeenCalled());
    await act(async () => {});

    expect(result.current).toBe(sync);
  });

  it('catches a change made between the synchronous read and listening for changes', async () => {
    // The asynchronous query finds something newer than the synchronous one did.
    const { result } = await renderHook(() => useDbQuery(countGoals, ['goals'], countGoalsSync));

    await waitFor(() => expect(result.current).toBe('async'));
  });

  it('runs the query again on a change', async () => {
    const reads = jest.fn().mockResolvedValueOnce('sync').mockResolvedValue('changed');
    const { result } = await renderHook(() => useDbQuery(reads, ['goals'], countGoalsSync));
    await waitFor(() => expect(reads).toHaveBeenCalledTimes(1));

    await act(() => mockDb.db.runAsync("INSERT INTO goals (title, target_minutes, start_date, created_at) VALUES ('a', 1, '', '')"));

    await waitFor(() => expect(result.current).toBe('changed'));
  });

  it('runs the query when it opens if the synchronous one fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const failing = () => {
      throw new Error('busy');
    };

    const { result } = await renderHook(() => useDbQuery(countGoals, ['goals'], failing));

    await waitFor(() => expect(result.current).toBe('async'));
  });
});
