import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import ExerciseSetsScreen from '@/app/exercise-sets';
import { DialogHost } from '@/components/dialog';
import { EXERCISES } from '@/data/exercises';
import { getSetsPreference, isDoneInSets, resetExerciseSets } from '@/lib/sets-preference';

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

afterEach(() => resetExerciseSets());

async function open() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ExerciseSetsScreen />
      <DialogHost />
    </SafeAreaProvider>
  );
}

const search = (query: string) => act(() => fireEvent.changeText(screen.getByLabelText('Search exercises'), query));
const row = (name: string) => screen.getByRole('checkbox', { name });
const defaultInSets = EXERCISES.filter((exercise) => !exercise.setsOffByDefault).length;

describe('exercises in sets screen', () => {
  it('ticks the exercises done in sets by default', async () => {
    await open();

    expect(screen.getByText(`${defaultInSets} of ${EXERCISES.length} in sets`)).toBeTruthy();
    await search('cat cow');
    expect(row('Cat cow')).not.toBeChecked();
    await search('pancake');
    expect(row('Pancake')).toBeChecked();
    expect(screen.queryByText('Changed')).toBeNull();
  });

  it('finds exercises by name', async () => {
    await open();
    await search('pancake');

    expect(screen.getAllByRole('checkbox').map((checkbox) => checkbox.props.accessibilityLabel)).toEqual([
      'Active pancake',
      'Pancake',
      'Standing pancake',
    ]);
    await search('nothing like it');
    expect(screen.getByText('No exercises match "nothing like it".')).toBeTruthy();
  });

  it('toggles an exercise, marking it changed until it is back to its default', async () => {
    await open();
    await search('cat cow');

    await act(() => fireEvent.press(row('Cat cow')));
    expect(row('Cat cow')).toBeChecked();
    expect(screen.getByText('Changed')).toBeTruthy();
    expect(screen.getByText(`${defaultInSets + 1} of ${EXERCISES.length} in sets`)).toBeTruthy();
    expect(getSetsPreference().exerciseSets).toEqual({ 'cat-cow': true });

    await act(() => fireEvent.press(row('Cat cow')));
    expect(row('Cat cow')).not.toBeChecked();
    expect(screen.queryByText('Changed')).toBeNull();
    expect(getSetsPreference().exerciseSets).toEqual({});
  });

  it('resets every exercise to its default after confirming', async () => {
    await open();
    expect(screen.getByRole('button', { name: 'Reset to defaults' })).toBeDisabled();
    await search('pancake');
    await act(() => fireEvent.press(row('Pancake')));
    await act(() => fireEvent.press(row('Active pancake')));
    expect(screen.getAllByText('Changed')).toHaveLength(2);

    await act(() => fireEvent.press(screen.getByRole('button', { name: 'Reset to defaults' })));
    await act(() => fireEvent.press(screen.getByRole('button', { name: 'Reset' })));

    expect(getSetsPreference().exerciseSets).toEqual({});
    expect(screen.queryByText('Changed')).toBeNull();
    for (const exercise of EXERCISES) expect(isDoneInSets(exercise, getSetsPreference().exerciseSets)).toBe(!exercise.setsOffByDefault);
  });
});
