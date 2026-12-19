import { act, fireEvent, screen } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';

import WorkoutScreen from '@/app/workout';
import { createScreenTestDb } from '@/test-utils/sqlite';

// A real database, so the session the workout logs can be read back.
let mockDb: Awaited<ReturnType<typeof createScreenTestDb>>;
jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => mockDb.db,
  addDatabaseChangeListener: (listener: (event: { tableName: string }) => void) => mockDb.listen(listener),
}));
// The real prep screen and player animate and run timers; here they only show the title and finish.
jest.mock('@/components/routine-prep', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    RoutinePrep: ({ title, built, onStart }: { title: string; built: boolean; onStart: () => void }) => (
      <>
        <Text>{title}</Text>
        {built && (
          <Pressable accessibilityRole="button" onPress={onStart}>
            <Text>Start</Text>
          </Pressable>
        )}
      </>
    ),
  };
});
jest.mock('@/components/workout-player', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    WorkoutPlayer: ({ onComplete }: { onComplete: () => void }) => (
      <Pressable accessibilityRole="button" onPress={onComplete}>
        <Text>Complete workout</Text>
      </Pressable>
    ),
  };
});

beforeEach(async () => {
  mockDb = await createScreenTestDb();
});

describe('workout screen', () => {
  it('keeps the routine it opened with when a second Start is tapped before it has slid in', async () => {
    await renderRouter(
      {
        _layout: () => <Stack />,
        index: () => <Text>Home</Text>,
        workout: WorkoutScreen,
      },
      { initialUrl: '/' }
    );
    await act(async () => router.navigate({ pathname: '/workout', params: { minutes: 8, routine: 'wind-down' } }));
    await act(async () => router.navigate({ pathname: '/workout', params: { minutes: 15, routine: 'focus' } }));

    expect(await screen.findByText('Wind down · 8 min')).toBeTruthy();
    await fireEvent.press(await screen.findByRole('button', { name: 'Start' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Complete workout' }));

    // Logged as the 8-minute wind-down that played, not the 15-minute focus tapped second.
    const sessions = await mockDb.db.getAllAsync<{ duration_seconds: number; routine_id: string }>(
      'SELECT duration_seconds, routine_id FROM sessions'
    );
    expect(sessions).toEqual([{ duration_seconds: 480, routine_id: 'wind-down' }]);
  });
});
