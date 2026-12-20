import { fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import AreaScreen from '@/app/area/[area]';
import TodayScreen from '@/app/(tabs)/index';
import { logMobilityTest } from '@/db/mobility-tests';
import { testResults } from '@/test-utils/mobility-results';
import { createScreenTestDb } from '@/test-utils/sqlite';

let mockDb: Awaited<ReturnType<typeof createScreenTestDb>>;
jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => mockDb.db,
  addDatabaseChangeListener: (listener: (event: { tableName: string }) => void) => mockDb.listen(listener),
}));

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 0, left: 0, right: 0, bottom: 0 } };

beforeEach(async () => {
  mockDb = await createScreenTestDb();
  // Daytime, so the focus routine is the one recommended.
  jest.useFakeTimers({ now: new Date(2026, 11, 20, 10), doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
});

afterEach(() => {
  jest.useRealTimers();
});

const Params = () => <Text>Workout</Text>;

async function renderToday() {
  return renderRouter(
    {
      _layout: () => (
        <SafeAreaProvider initialMetrics={metrics}>
          <Stack />
        </SafeAreaProvider>
      ),
      index: TodayScreen,
      'area/[area]': AreaScreen,
      workout: Params,
      'mobility-test': () => <Text>Mobility test</Text>,
    },
    { initialUrl: '/' }
  );
}

describe('today screen', () => {
  it('asks for a test before there is one', async () => {
    const router = await renderToday();

    await fireEvent.press(await screen.findByRole('button', { name: 'Take the test' }));

    expect(router.getPathname()).toBe('/mobility-test');
  });

  it('recommends the focus routine, named after the weakest movement, and starts it', async () => {
    await logMobilityTest(mockDb.db, new Date(2026, 11, 19, 9), testResults(['hip-external-rotation']));
    const router = await renderToday();

    expect(await screen.findByText('Hip external rotation is your weakest movement')).toBeTruthy();
    expect(screen.getByText(/^Focus on hips & /)).toBeTruthy();

    await fireEvent.press(screen.getByRole('radio', { name: '8 minutes' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Start 8 min' }));

    expect(router.getPathname()).toBe('/workout');
    expect(router.getSearchParams()).toMatchObject({ minutes: '8', routine: 'focus', tests: expect.stringContaining('hip-external-rotation') });
  });

  it("opens the weakest movement's area", async () => {
    await logMobilityTest(mockDb.db, new Date(2026, 11, 19, 9), testResults(['hip-external-rotation']));
    const router = await renderToday();

    await fireEvent.press(await screen.findByRole('button', { name: /^Hip external rotation is your weakest movement/ }));

    expect(router.getPathname()).toBe('/area/hips');
    expect(await screen.findByText('Focus area')).toBeTruthy();
    expect(screen.getByLabelText(/^External rotation, Weakest, \d+$/)).toBeTruthy();
  });
});

describe('area screen', () => {
  it("starts a routine for the area and its weakest movement", async () => {
    await logMobilityTest(mockDb.db, new Date(2026, 11, 19, 9), testResults(['shoulder-abduction']));
    const router = await renderRouter(
      {
        _layout: () => (
          <SafeAreaProvider initialMetrics={metrics}>
            <Stack />
          </SafeAreaProvider>
        ),
        'area/[area]': AreaScreen,
        workout: Params,
      },
      { initialUrl: '/area/shoulders' }
    );

    await fireEvent.press(await screen.findByRole('button', { name: 'Start 15 min' }));

    expect(router.getSearchParams()).toMatchObject({
      minutes: '15',
      routine: 'focus',
      areas: 'shoulders',
      tests: 'shoulder-abduction',
    });
  });
});
