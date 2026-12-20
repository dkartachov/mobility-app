import { fireEvent, screen, within } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import LibraryScreen from '@/app/(tabs)/library';
import { EXERCISES } from '@/data/exercises';
import { setExerciseRating } from '@/db/exercise-ratings';
import { logMobilityTest } from '@/db/mobility-tests';
import { stackScreens } from '@/test-utils/router';
import { testResults } from '@/test-utils/mobility-results';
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

    await renderRouter(
      {
        _layout: () => (
          <SafeAreaProvider initialMetrics={metrics}>
            <Stack />
          </SafeAreaProvider>
        ),
        library: LibraryScreen,
      },
      { initialUrl: '/library' }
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

  it("opens on an area, with exercises for its weakest movement first", async () => {
    await logMobilityTest(mockDb.db, new Date(), testResults(['hip-internal-rotation']));
    await renderRouter(
      {
        _layout: () => (
          <SafeAreaProvider initialMetrics={metrics}>
            <Stack />
          </SafeAreaProvider>
        ),
        library: LibraryScreen,
      },
      { initialUrl: '/library?area=hips' }
    );

    const forHips = EXERCISES.filter((exercise) => exercise.areas.includes('hips'));
    expect(await screen.findByText(`${forHips.length} for hips`)).toBeTruthy();
    expect(screen.getByText('Weakest movement first')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Hips' })).toBeChecked();

    const tiles = screen.getAllByRole('button', { name: / (Active|Passive)/ });
    // Badged with the movement it trains.
    expect(within(tiles[0]).getByText('Internal rotation')).toBeTruthy();
  });
});
