import { act } from '@testing-library/react-native';
import { router, Stack } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
import { renderRouter } from 'expo-router/testing-library';
import type { NotificationBehavior, NotificationHandler } from 'expo-notifications';
import { Text } from 'react-native';

import { ReminderScheduler } from './reminder-scheduler';

const mockTapListeners = new Set<(response: object) => void>();
const mockHandler: { current?: NotificationHandler | null } = {};

jest.mock('expo-sqlite', () => ({
  useSQLiteContext: () => ({}),
  addDatabaseChangeListener: () => ({ remove: () => {} }),
}));

jest.mock('expo-notifications', () => ({
  addNotificationResponseReceivedListener: (listener: (response: object) => void) => {
    mockTapListeners.add(listener);
    return { remove: () => mockTapListeners.delete(listener) };
  },
  setNotificationHandler: (handler: NotificationHandler | null) => {
    mockHandler.current = handler;
  },
}));

jest.mock('@/lib/reminders', () => ({ syncReminderNotifications: jest.fn(), TEST_REMINDER_KIND: 'test' }));

const Screen = () => <Text>screen</Text>;

/** The app's real navigator shape, so these run against expo-router's actual behaviour. */
const routes = {
  _layout: () => (
    <>
      <ReminderScheduler />
      <Stack />
    </>
  ),
  '(tabs)/_layout': () => (
    <NativeTabs>
      <NativeTabs.Trigger name="index" />
      <NativeTabs.Trigger name="library" />
      <NativeTabs.Trigger name="progress" />
      <NativeTabs.Trigger name="profile" />
    </NativeTabs>
  ),
  '(tabs)/index': Screen,
  '(tabs)/library': Screen,
  '(tabs)/progress': Screen,
  '(tabs)/profile': Screen,
  settings: Screen,
  workout: Screen,
  'mobility-test': Screen,
  'mobility-score': Screen,
};

/** Taps a reminder, with `data` as its content's data. */
async function tapReminder(data: object = {}) {
  const response = { notification: { request: { content: { data } } } };
  await act(async () => mockTapListeners.forEach((listener) => listener(response)));
}

async function behavior() {
  const handle = mockHandler.current!.handleNotification as () => Promise<NotificationBehavior>;
  return handle();
}

describe('ReminderScheduler', () => {
  beforeEach(() => {
    mockTapListeners.clear();
  });

  it('switches to the Today tab from another tab', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/progress' });

    await tapReminder();

    expect(screen.getPathname()).toBe('/');
  });

  it('goes to the Today tab from a screen above the tabs, without stacking another copy', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/profile' });
    await act(async () => router.push('/settings'));

    await tapReminder();

    expect(screen.getPathname()).toBe('/');
    expect(router.canDismiss()).toBe(false);
  });

  it.each(['/workout', '/mobility-test'] as const)('stays on %s and keeps quiet there', async (pathname) => {
    const screen = await renderRouter(routes, { initialUrl: '/' });
    await act(async () => router.push(pathname));

    await tapReminder();

    expect(screen.getPathname()).toBe(pathname);
    expect(await behavior()).toMatchObject({ shouldShowBanner: false, shouldPlaySound: false });
  });

  it('opens the mobility score from a test reminder', async () => {
    const screen = await renderRouter(routes, { initialUrl: '/progress' });

    await tapReminder({ kind: 'test' });

    expect(screen.getPathname()).toBe('/mobility-score');
  });

  it('shows a reminder that fires while the app is open', async () => {
    await renderRouter(routes, { initialUrl: '/progress' });

    expect(await behavior()).toMatchObject({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true });
  });
});
