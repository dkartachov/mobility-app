import { fireEvent, screen } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import type { ReactElement } from 'react';
import { Text } from 'react-native';

import type { PastTest } from '@/db/mobility-tests';
import { stackScreens } from '@/test-utils/router';

import { MilestoneBadges } from './milestone-badges';
import { ScoreHistory } from './score-history';

const PAST_TEST: PastTest = {
  id: 1,
  date: '2026-09-01',
  areas: { shoulders: 60, hips: 60, hamstrings: 60, ankles: 60 },
  tests: {},
  overall: 60,
  errors: { areas: { shoulders: 1, hips: 1, hamstrings: 1, ankles: 1 }, overall: 1 },
  demographics: { sex: null, age: null },
  previous: null,
  changes: null,
};

/** Shows `home` at the bottom of a real stack, with `opens` as a placeholder screen above it. */
function renderHome(home: ReactElement, opens: string) {
  return renderRouter(
    { _layout: () => <Stack />, index: () => home, [opens]: () => <Text>Opened</Text> },
    { initialUrl: '/' }
  );
}

/** Taps twice in quick succession, before the screen it opens has finished sliding in. */
async function doubleTap(element: Parameters<typeof fireEvent.press>[0]) {
  await fireEvent.press(element);
  await fireEvent.press(element);
}

// Each of these used to open its screen twice when tapped quickly.
describe('a quick double tap opens one screen', () => {
  it('on a reached milestone badge', async () => {
    const router = await renderHome(<MilestoneBadges totalSeconds={3 * 3600} />, 'milestone-badge');
    await doubleTap(screen.getByLabelText('3 hours, reached'));
    expect(stackScreens(router)).toEqual(['index', 'milestone-badge']);
  });

  it('on a past test', async () => {
    const router = await renderHome(<ScoreHistory tests={[PAST_TEST]} />, 'past-test/[id]');
    await doubleTap(screen.getAllByLabelText(/^September 1, 2026: 60$/)[0]);
    expect(stackScreens(router)).toEqual(['index', 'past-test/[id]']);
  });
});
