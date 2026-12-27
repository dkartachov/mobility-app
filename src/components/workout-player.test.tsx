import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { WorkoutPlayer } from '@/components/workout-player';
import { getExercise } from '@/data/exercises';
import { getExerciseRatings } from '@/db/exercise-ratings';
import { createScreenTestDb } from '@/test-utils/sqlite';

// The figure runs its own animation loop, and the cues play sounds and speech.
jest.mock('@/components/exercise-video', () => ({ ExerciseVideo: () => null }));
jest.mock('@/hooks/use-workout-cues', () => ({ useWorkoutCues: () => undefined }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));

// A real database, so likes and dislikes are saved and read back.
let mockDb: Awaited<ReturnType<typeof createScreenTestDb>>;
jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => mockDb.db,
  addDatabaseChangeListener: (listener: (event: { tableName: string }) => void) => mockDb.listen(listener),
}));

beforeEach(async () => {
  mockDb = await createScreenTestDb();
});

const butterfly = getExercise('butterfly')!;
const steps = [{ exercise: butterfly, durationSeconds: 60 }];

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

async function renderPlayer(onReport?: jest.Mock) {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <WorkoutPlayer
        steps={steps}
        bufferMs={5000}
        completeLabel="Complete workout"
        onComplete={jest.fn()}
        onBack={jest.fn()}
        onReport={onReport}
      />
    </SafeAreaProvider>
  );
}

describe('workout player report button', () => {
  it('pauses the workout and reports the exercise on screen', async () => {
    const onReport = jest.fn();
    await renderPlayer(onReport);

    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Report a problem with this exercise' }));

    expect(onReport).toHaveBeenCalledWith(butterfly);
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy();
  });

  it("isn't shown where feedback can't be sent", async () => {
    await renderPlayer();

    expect(screen.queryByRole('button', { name: 'Report a problem with this exercise' })).toBeNull();
  });
});

describe('workout player rating buttons', () => {
  async function renderRating(canRate?: boolean) {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <WorkoutPlayer
          steps={steps}
          bufferMs={5000}
          completeLabel="Complete workout"
          onComplete={jest.fn()}
          onBack={jest.fn()}
          canRate={canRate}
        />
      </SafeAreaProvider>
    );
  }

  it('likes and dislikes the exercise on screen without pausing the workout', async () => {
    await renderRating(true);
    const like = () => screen.getByRole('button', { name: 'Like this exercise' });
    const dislike = () => screen.getByRole('button', { name: 'Dislike this exercise' });

    await fireEvent.press(like());
    await waitFor(() => expect(like()).toBeSelected());
    expect(await getExerciseRatings(mockDb.db)).toEqual({ butterfly: 'like' });

    await fireEvent.press(dislike());
    await waitFor(() => expect(dislike()).toBeSelected());
    expect(like()).not.toBeSelected();
    expect(await getExerciseRatings(mockDb.db)).toEqual({ butterfly: 'dislike' });

    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy();
  });

  it("aren't shown where the exercises are fixed, like the test warm-up", async () => {
    await renderRating();

    expect(screen.queryByRole('button', { name: 'Like this exercise' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dislike this exercise' })).toBeNull();
  });
});

describe('workout player sets', () => {
  const cossack = getExercise('cossack-squat')!;
  const pigeon = getExercise('pigeon-stretch')!;
  const setSteps = [
    { exercise: cossack, durationSeconds: 60, set: 1, sets: 2 },
    { exercise: cossack, durationSeconds: 60, set: 2, sets: 2 },
    { exercise: pigeon, durationSeconds: 60, side: 1 as const, set: 1, sets: 2 },
    { exercise: pigeon, durationSeconds: 60, side: 2 as const, set: 1, sets: 2 },
    { exercise: pigeon, durationSeconds: 60, side: 1 as const, set: 2, sets: 2 },
    { exercise: pigeon, durationSeconds: 60, side: 2 as const, set: 2, sets: 2 },
    { exercise: butterfly, durationSeconds: 60 },
  ];

  async function renderSets() {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <WorkoutPlayer
          steps={setSteps}
          bufferMs={5000}
          completeLabel="Complete workout"
          onComplete={jest.fn()}
          onBack={jest.fn()}
        />
      </SafeAreaProvider>
    );
  }

  it('counts exercises rather than sets, shows the set and side, and steps through each one', async () => {
    await renderSets();
    const next = () => fireEvent.press(screen.getByRole('button', { name: 'Next exercise' }));
    expect(screen.getByText('Exercise 1 of 3')).toBeTruthy();
    expect(screen.getByText('Set 1 of 2')).toBeTruthy();

    await next();
    expect(screen.getByText('Exercise 1 of 3')).toBeTruthy();
    expect(screen.getByText('Set 2 of 2')).toBeTruthy();

    await next();
    expect(screen.getByText('Exercise 2 of 3')).toBeTruthy();
    expect(screen.getByText(pigeon.name)).toBeTruthy();
    expect(screen.getByText('Set 1 of 2')).toBeTruthy();
    expect(screen.getByText('Side 1 of 2')).toBeTruthy();

    await next();
    expect(screen.getByText('Set 1 of 2')).toBeTruthy();
    expect(screen.getByText('Side 2 of 2')).toBeTruthy();

    await next();
    expect(screen.getByText('Set 2 of 2')).toBeTruthy();
    expect(screen.getByText('Side 1 of 2')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Previous exercise' }));
    expect(screen.getByText('Set 1 of 2')).toBeTruthy();
    expect(screen.getByText('Side 2 of 2')).toBeTruthy();
  });
});

describe('workout player timer', () => {
  beforeEach(() => jest.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => jest.useRealTimers());

  /** The workout's clock: the first one on screen, under a timeout's if one is open. */
  const clock = () => screen.getAllByText(/^\d+:\d\d$/)[0].props.children as string;

  /** Runs time on in 10 ms steps for `forMs`, noting when the clock changes, from when this started. */
  async function watchClock(forMs: number) {
    const changes: [number, string][] = [];
    let shown = clock();
    for (let elapsed = 10; elapsed <= forMs; elapsed += 10) {
      await act(async () => {
        jest.advanceTimersByTime(10);
      });
      if (clock() !== shown) changes.push([elapsed, (shown = clock())]);
    }
    return changes;
  }

  it('changes the number on each second, so the countdown ticks land with it', async () => {
    await renderPlayer();

    expect(clock()).toBe('0:05');
    expect(await watchClock(6000)).toEqual([
      [1000, '0:04'],
      [2000, '0:03'],
      [3000, '0:02'],
      [4000, '0:01'],
      [5000, '1:00'],
      [6000, '0:59'],
    ]);
  });

  it('gives a countdown started over between two seconds its full first second', async () => {
    await renderPlayer();
    await watchClock(2600);

    await fireEvent.press(screen.getByRole('button', { name: 'Reset timer' }));
    expect(clock()).toBe('0:05');
    expect((await watchClock(2000)).map(([elapsed]) => elapsed)).toEqual([1000, 2000]);
  });

  it('gives the countdown its full first second after a timeout ended early', async () => {
    await renderPlayer();
    await fireEvent.press(screen.getByText('Timeout'));
    await watchClock(1900);

    await fireEvent.press(screen.getByRole('button', { name: 'Resume workout' }));
    expect(clock()).toBe('0:05');
    expect((await watchClock(2000)).map(([elapsed]) => elapsed)).toEqual([1000, 2000]);
  });
});

describe('workout player finished screen', () => {
  beforeEach(() => jest.useFakeTimers({ now: 1_000_000 }));
  afterEach(() => jest.useRealTimers());

  async function finishStep(bufferMs: number, durationSeconds: number) {
    for (let elapsed = 0; elapsed < bufferMs + durationSeconds * 1000; elapsed += 1000) {
      await act(async () => {
        jest.advanceTimersByTime(1000);
      });
    }
  }

  it('shows the finished screen with disabled controls, hidden rating/report, and Previous returning to the last exercise', async () => {
    const onComplete = jest.fn();
    const onReport = jest.fn();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <WorkoutPlayer
          steps={[{ exercise: butterfly, durationSeconds: 2 }]}
          bufferMs={1000}
          completeLabel="Complete workout"
          finishedTitle="All done"
          finishedMessage="Tap the checkmark to save your workout."
          canRate
          onComplete={onComplete}
          onBack={jest.fn()}
          onReport={onReport}
        />
      </SafeAreaProvider>
    );

    expect(screen.getByText(butterfly.name)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Like this exercise' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Report a problem with this exercise' })).toBeTruthy();

    await finishStep(1000, 2);

    // Finished content replaces the last exercise's title, tags, and top-bar actions.
    expect(screen.getByText('All done')).toBeTruthy();
    expect(screen.getByText('Tap the checkmark to save your workout.')).toBeTruthy();
    expect(screen.getByText('1 exercise done')).toBeTruthy();
    expect(screen.queryByText(butterfly.name)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Like this exercise' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Dislike this exercise' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Report a problem with this exercise' })).toBeNull();

    // Pause, Reset and Timeout are disabled; Previous and Complete remain active.
    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Reset timer' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Timeout' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Previous exercise' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Complete workout' })).toBeEnabled();

    // Previous returns to the last exercise even on a single-exercise session.
    await fireEvent.press(screen.getByRole('button', { name: 'Previous exercise' }));
    expect(screen.getByText(butterfly.name)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Like this exercise' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Reset timer' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Pause' })).toBeEnabled();

    // Finishing again lets the checkmark complete the workout.
    await finishStep(1000, 2);
    await fireEvent.press(screen.getByRole('button', { name: 'Complete workout' }));
    expect(onComplete).toHaveBeenCalledTimes(1);
  });
});
