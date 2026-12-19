import { fireEvent, render, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import LibraryScreen from '@/app/library';
import { EXERCISES } from '@/data/exercises';
import { setExerciseRating } from '@/db/exercise-ratings';
import { stackScreens } from '@/test-utils/router';
import { createScreenTestDb } from '@/test-utils/sqlite';

// A real database, so ratings are read back.
let mockDb: Awaited<ReturnType<typeof createScreenTestDb>>;
jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => mockDb.db,
  addDatabaseChangeListener: (listener: (event: { tableName: string }) => void) => mockDb.listen(listener),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

beforeEach(async () => {
  mockDb = await createScreenTestDb();
});

describe('library screen', () => {
  it('shows which exercises are liked and disliked on the first render', async () => {
    const [liked, disliked, unrated] = EXERCISES;
    await setExerciseRating(mockDb.db, liked.id, 'like');
    await setExerciseRating(mockDb.db, disliked.id, 'dislike');
    // Fails the test if the ratings only arrived later, from the asynchronous query.
    mockDb.db.getAllAsync = () => new Promise(() => {});

    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <LibraryScreen />
      </SafeAreaProvider>
    );

    // A tile's name is the exercise's, then its tags, and some names start with others.
    const tile = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name} (Active|Passive)`) });
    expect(tile(liked.name).props.accessibilityValue).toEqual({ text: 'Liked' });
    expect(tile(disliked.name).props.accessibilityValue).toEqual({ text: 'Disliked' });
    expect(tile(unrated.name).props.accessibilityValue?.text).toBeUndefined();
  });

  it('opens an exercise once, however quickly its tile is tapped twice', async () => {
    const router = await renderRouter(
      {
        _layout: () => (
          <SafeAreaProvider initialMetrics={metrics}>
            <Stack />
          </SafeAreaProvider>
        ),
        library: LibraryScreen,
        'exercise/[id]': () => <Text>Exercise</Text>,
      },
      { initialUrl: '/library' }
    );

    const tile = screen.getByRole('button', { name: new RegExp(`^${EXERCISES[0].name} (Active|Passive)`) });
    await fireEvent.press(tile);
    await fireEvent.press(tile);

    expect(stackScreens(router)).toEqual(['library', 'exercise/[id]']);
  });
});
