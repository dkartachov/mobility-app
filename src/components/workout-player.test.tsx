import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { WorkoutPlayer } from '@/components/workout-player';
import { getExercise } from '@/data/exercises';

// The figure runs its own animation loop, and the cues play sounds and speech.
jest.mock('@/components/exercise-video', () => ({ ExerciseVideo: () => null }));
jest.mock('@/hooks/use-workout-cues', () => ({ useWorkoutCues: () => undefined }));
jest.mock('expo-keep-awake', () => ({ useKeepAwake: () => undefined }));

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
