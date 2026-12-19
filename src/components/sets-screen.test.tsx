import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import SetsScreen from '@/app/sets';
import { EXERCISES } from '@/data/exercises';
import { DEFAULT_SET_COUNT, getSetsPreference, setSetCount, setSetsEnabled } from '@/lib/sets-preference';

jest.mock('expo-router', () => ({ ...jest.requireActual('expo-router'), router: { navigate: jest.fn() } }));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

afterEach(() => {
  setSetsEnabled(false);
  setSetCount(DEFAULT_SET_COUNT);
  jest.mocked(router.navigate).mockClear();
});

async function open() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <SetsScreen />
    </SafeAreaProvider>
  );
}

const exercisesRow = () => screen.getByRole('button', { name: new RegExp(`^Exercises in sets, \\d+ of ${EXERCISES.length}$`) });

describe('sets screen', () => {
  it("doesn't change how sets go while they're off", async () => {
    await open();

    expect(screen.getByRole('switch', { name: 'Do exercises in sets' }).props.value).toBe(false);
    await act(() => fireEvent.press(screen.getByRole('radio', { name: '3' })));
    expect(getSetsPreference().setCount).toBe(DEFAULT_SET_COUNT);
    await act(() => fireEvent.press(exercisesRow()));
    expect(router.navigate).not.toHaveBeenCalled();
  });

  it('chooses how sets go, and which exercises are in them, once on', async () => {
    await open();
    await act(() => fireEvent(screen.getByRole('switch', { name: 'Do exercises in sets' }), 'valueChange', true));

    await act(() => fireEvent.press(screen.getByRole('radio', { name: '3' })));
    expect(getSetsPreference()).toMatchObject({ enabled: true, setCount: 3 });
    expect(screen.getByRole('radio', { name: '3' })).toBeSelected();
    await act(() => fireEvent.press(exercisesRow()));
    expect(router.navigate).toHaveBeenCalledWith('/exercise-sets');
  });
});
