import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { Stack, router } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Dimensions, Text } from 'react-native';

import ExerciseScreen from '@/app/exercise/[id]';
import { EXERCISES } from '@/data/exercises';
import { getExerciseRatings, setExerciseRating } from '@/db/exercise-ratings';
import { getSetsPreference, setExerciseInSets, setSetSeconds, setSetsEnabled } from '@/lib/sets-preference';
import { createScreenTestDb } from '@/test-utils/sqlite';

// The figure runs its own animation loop; here it only needs to say whether it's playing.
jest.mock('@/components/exercise-video', () => {
  const { Text } = jest.requireActual('react-native');
  return { ExerciseVideo: ({ playing }: { playing: boolean }) => <Text>{playing ? 'Playing' : 'Waiting'}</Text> };
});

// A real database, so likes and dislikes are saved and read back.
let mockDb: Awaited<ReturnType<typeof createScreenTestDb>>;
jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => mockDb.db,
  addDatabaseChangeListener: (listener: (event: { tableName: string }) => void) => mockDb.listen(listener),
}));

beforeEach(async () => {
  mockDb = await createScreenTestDb();
});

const routes = {
  _layout: () => <Stack />,
  index: () => <Text>Home</Text>,
  'exercise/[id]': ExerciseScreen,
};

async function open(params: { id: string; list?: string }) {
  await renderRouter(routes, { initialUrl: '/' });
  await screen.findByText('Home');
  await act(() => router.push({ pathname: '/exercise/[id]', params }));
}

describe('exercise screen', () => {
  it('opens on the tapped exercise, placed in the list it came from', async () => {
    await open({ id: 'butterfly', list: 'pancake,butterfly,puppy-pose' });

    expect(await screen.findByText(/2 of 3/)).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Butterfly' })).toBeTruthy();
  });

  it('plays only the exercise on screen, switching over on a swipe', async () => {
    await open({ id: 'butterfly', list: 'pancake,butterfly,puppy-pose' });
    expect(await screen.findAllByText('Playing')).toHaveLength(1);
    expect(screen.getByRole('header', { name: 'Butterfly' })).toBeTruthy();

    const pages = screen.getByLabelText('Exercises, swipe to change');
    const { width } = Dimensions.get('window');
    await act(() => fireEvent(pages, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: width * 2, y: 0 } } }));

    // Without layout, the test renderer only ever draws the first page, so this checks it stopped.
    expect(await screen.findByText('Waiting')).toBeTruthy();
    expect(screen.queryByText('Playing')).toBeNull();
  });

  it('swipes through the whole library without a list', async () => {
    const index = EXERCISES.findIndex((exercise) => exercise.id === 'butterfly');
    await open({ id: 'butterfly' });

    expect(await screen.findByText(new RegExp(`${index + 1} of ${EXERCISES.length}`))).toBeTruthy();
  });

  it('shows only the exercise when it is missing from the list', async () => {
    await open({ id: 'butterfly', list: 'pancake' });

    expect(await screen.findByRole('header', { name: 'Butterfly' })).toBeTruthy();
    expect(screen.queryByText(/\d+ of \d+/)).toBeNull();
  });

  describe('rating', () => {
    const like = () => screen.getByRole('button', { name: 'Like this exercise' });
    const dislike = () => screen.getByRole('button', { name: 'Dislike this exercise' });

    it('likes the exercise on screen, and clears it when pressed again', async () => {
      await open({ id: 'butterfly' });

      await fireEvent.press(await screen.findByRole('button', { name: 'Like this exercise' }));
      await waitFor(() => expect(like()).toBeSelected());
      expect(await getExerciseRatings(mockDb.db)).toEqual({ butterfly: 'like' });

      await fireEvent.press(like());
      await waitFor(() => expect(like()).not.toBeSelected());
      expect(await getExerciseRatings(mockDb.db)).toEqual({});
    });

    it('swaps a like for a dislike', async () => {
      await setExerciseRating(mockDb.db, 'butterfly', 'like');
      await open({ id: 'butterfly' });
      await waitFor(() => expect(like()).toBeSelected());

      await fireEvent.press(dislike());

      await waitFor(() => expect(dislike()).toBeSelected());
      expect(like()).not.toBeSelected();
      expect(await getExerciseRatings(mockDb.db)).toEqual({ butterfly: 'dislike' });
    });

    it('rates the exercise swiped to', async () => {
      await open({ id: 'butterfly', list: 'pancake,butterfly,puppy-pose' });
      await screen.findByRole('button', { name: 'Like this exercise' });
      const pages = screen.getByLabelText('Exercises, swipe to change');
      const { width } = Dimensions.get('window');
      await act(() => fireEvent(pages, 'momentumScrollEnd', { nativeEvent: { contentOffset: { x: width * 2, y: 0 } } }));

      await fireEvent.press(dislike());

      await waitFor(async () => expect(await getExerciseRatings(mockDb.db)).toEqual({ 'puppy-pose': 'dislike' }));
    });
  });

  describe('sets', () => {
    afterEach(() => {
      setSetsEnabled(false);
      setSetSeconds(60);
      for (const exercise of EXERCISES) setExerciseInSets(exercise, !exercise.setsOffByDefault);
    });

    const toggle = () => screen.getByRole('switch', { name: 'Do Cat cow in sets' });

    it("doesn't show the sets switch with the sets setting off", async () => {
      await open({ id: 'cat-cow', list: 'cat-cow' });
      await screen.findByRole('header', { name: 'Cat cow' });

      expect(screen.queryByText('Do in sets')).toBeNull();
    });

    it('turns sets on for an exercise that is off by default, and back off', async () => {
      setSetsEnabled(true);
      await open({ id: 'cat-cow', list: 'cat-cow' });
      expect(await screen.findByText('One 1-minute hold in routines')).toBeTruthy();
      expect(toggle()).toHaveProp('value', false);

      await act(() => fireEvent(toggle(), 'valueChange', true));
      expect(toggle()).toHaveProp('value', true);
      expect(screen.getByText('2 sets of 1 min in routines')).toBeTruthy();
      expect(getSetsPreference().exerciseSets).toEqual({ 'cat-cow': true });

      await act(() => fireEvent(toggle(), 'valueChange', false));
      expect(toggle()).toHaveProp('value', false);
      expect(getSetsPreference().exerciseSets).toEqual({});
    });

    it('describes the sets per side for two-sided exercises', async () => {
      setSetsEnabled(true);
      setSetSeconds(30);
      await open({ id: 'pigeon-stretch', list: 'pigeon-stretch' });

      expect(await screen.findByText('2 sets of 30 s per side in routines')).toBeTruthy();
    });
  });
});
