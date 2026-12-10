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

  it('fills the first render from the synchronous query, and only runs the other on a change', async () => {
    const { result } = await renderHook(() => useDbQuery(countGoals, ['goals'], countGoalsSync));

    expect(result.current).toBe('sync');
    expect(countGoals).not.toHaveBeenCalled();

    await act(() => mockDb.db.runAsync("INSERT INTO goals (title, target_minutes, start_date, created_at) VALUES ('a', 1, '', '')"));

    await waitFor(() => expect(result.current).toBe('async'));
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
