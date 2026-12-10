import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { getExerciseRatings } from '@/db/exercise-ratings';
import { resetInstructions } from '@/lib/instructions';
import { createScreenTestDb } from '@/test-utils/sqlite';

import { DialogHost } from './dialog';
import { ExerciseRatingButtons } from './exercise-rating-buttons';

// A real database, so likes and dislikes are saved and read back.
let mockDb: Awaited<ReturnType<typeof createScreenTestDb>>;
jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => mockDb.db,
  addDatabaseChangeListener: (listener: (event: { tableName: string }) => void) => mockDb.listen(listener),
}));

beforeEach(async () => {
  mockDb = await createScreenTestDb();
  resetInstructions();
});

async function renderButtons(exerciseId = 'butterfly') {
  await render(
    <>
      <ExerciseRatingButtons exerciseId={exerciseId} />
      <DialogHost />
    </>
  );
}

const like = () => screen.getByRole('button', { name: 'Like this exercise' });
const dislike = () => screen.getByRole('button', { name: 'Dislike this exercise' });
const gotIt = () => fireEvent.press(screen.getByRole('button', { name: 'Got it' }));

describe('ExerciseRatingButtons', () => {
  it('explains what a like does the first time only', async () => {
    await renderButtons();

    await fireEvent.press(like());
    expect(screen.getByText("It'll come up more often in workouts.")).toBeTruthy();
    await waitFor(() => expect(like()).toBeSelected());
    expect(await getExerciseRatings(mockDb.db)).toEqual({ butterfly: 'like' });
    await gotIt();
    expect(screen.queryByText('Liked')).toBeNull();

    // Clearing explains nothing, and liking again has already been explained.
    await fireEvent.press(like());
    await waitFor(() => expect(like()).not.toBeSelected());
    await fireEvent.press(like());
    await waitFor(() => expect(like()).toBeSelected());
    expect(screen.queryByText('Liked')).toBeNull();
  });

  it('explains a dislike separately from a like', async () => {
    await renderButtons();
    await fireEvent.press(like());
    await gotIt();

    await fireEvent.press(dislike());

    expect(screen.getByText("It won't come up in workouts. Undo it anytime from the Library.")).toBeTruthy();
    await gotIt();
    await waitFor(() => expect(dislike()).toBeSelected());
    expect(await getExerciseRatings(mockDb.db)).toEqual({ butterfly: 'dislike' });
  });

  it('explains again once instructions are reset in Settings', async () => {
    await renderButtons();
    await fireEvent.press(dislike());
    await gotIt();
    await fireEvent.press(dislike());
    await waitFor(() => expect(dislike()).not.toBeSelected());

    resetInstructions();
    await fireEvent.press(dislike());

    expect(screen.getByText('Disliked')).toBeTruthy();
  });

  it('says what each button does to screen readers', async () => {
    await renderButtons();

    expect(like().props.accessibilityHint).toBe('Shows it more often in workouts');
    expect(dislike().props.accessibilityHint).toBe('Leaves it out of workouts');
  });
});
