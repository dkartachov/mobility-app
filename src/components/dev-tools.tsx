import { useSQLiteContext, type SQLiteDatabase } from 'expo-sqlite';
import { Switch } from 'react-native';

import { showDialog } from '@/components/dialog';
import { SettingsGroup, SettingsRow, SettingsSection } from '@/components/settings-list';
import {
  addDevMobilityTest,
  addDevMobilityTestResults,
  addDevSession,
  addDevTrainingDays,
  clearDevMobilityTests,
  clearDevSessions,
  clearDevTodaySessions,
  jumpToNextMilestone,
  makeDevTestDue,
  reachAllMilestones,
} from '@/db/dev';
import { RETEST_INTERVAL_DAYS } from '@/db/mobility-tests';
import { resetAllData } from '@/db/reset';
import { useStats } from '@/db/sessions';
import { useTheme } from '@/hooks/use-theme';
import { formatDuration } from '@/lib/dates';
import {
  setFastWorkouts,
  setShortTimeouts,
  setSkipTestMeasurements,
  useFastWorkouts,
  useShortTimeouts,
  useSkipTestMeasurements,
} from '@/lib/dev-settings';
import { milestoneProgress } from '@/lib/milestones';
import { resetCelebration } from '@/lib/training-celebration';
import { FAST_BUFFER_SECONDS, FAST_STEP_SECONDS, SHORT_TIMEOUT_SECONDS } from '@/lib/workout';

/**
 * The Developer screen's switches and shortcuts for faking data. Render it behind
 * `DEV_TOOLS_ENABLED` only.
 */
export function DevTools() {
  const db = useSQLiteContext();
  const theme = useTheme();
  const stats = useStats();
  const fastWorkouts = useFastWorkouts();
  const shortTimeouts = useShortTimeouts();
  const skipTestMeasurements = useSkipTestMeasurements();
  const nextHours = stats ? milestoneProgress(stats.totalSeconds).nextHours : null;

  // Today's session replays the Dashboard's celebration, even if it already played.
  const addTodaySession = (seconds: number) => {
    resetCelebration();
    addDevSession(db, seconds);
  };

  const confirm = (title: string, message: string, action: (db: SQLiteDatabase) => Promise<void>) => {
    showDialog({ title, message, confirm: { label: 'Delete', onPress: () => action(db) } });
  };

  const devSwitch = (label: string, value: boolean, onValueChange: (value: boolean) => void) => (
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ true: theme.tint, false: theme.backgroundSelected }}
      accessibilityLabel={label}
    />
  );

  return (
    <>
      <SettingsGroup>
        <SettingsRow title="Mobility time" value={formatDuration(stats?.totalSeconds ?? 0)} />
        <SettingsRow title="Next milestone" value={nextHours === null ? 'None' : `${nextHours} h`} />
      </SettingsGroup>

      <SettingsSection title="Switches">
        <SettingsGroup>
          <SettingsRow
            title="Fast workouts"
            subtitle={`${FAST_BUFFER_SECONDS} s get-ready, ${FAST_STEP_SECONDS} s per step. Logs the planned time.`}
            accessory={devSwitch('Fast workouts', fastWorkouts, setFastWorkouts)}
          />
          <SettingsRow
            title="Short timeouts"
            subtitle={`Timeouts last ${SHORT_TIMEOUT_SECONDS} s`}
            accessory={devSwitch('Short timeouts', shortTimeouts, setShortTimeouts)}
          />
          <SettingsRow
            title="Skip test measurements"
            subtitle="Next works without measuring, saving 0"
            accessory={devSwitch('Skip test measurements', skipTestMeasurements, setSkipTestMeasurements)}
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title="Sessions">
        <SettingsGroup>
          <SettingsRow title="Add 10 min session" tone="tint" onPress={() => addTodaySession(10 * 60)} />
          <SettingsRow title="Add 1 h session" tone="tint" onPress={() => addTodaySession(3600)} />
          <SettingsRow title="Add 7 training days" tone="tint" onPress={() => addDevTrainingDays(db, 7)} />
          <SettingsRow
            title="Jump to 2 min before next milestone"
            tone="tint"
            disabled={nextHours === null}
            onPress={() => jumpToNextMilestone(db, 2 * 60)}
          />
          <SettingsRow
            title="Reach every milestone"
            tone="tint"
            disabled={nextHours === null}
            onPress={() => reachAllMilestones(db)}
          />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title="Flexibility tests">
        <SettingsGroup>
          <SettingsRow title="Log a test today" tone="tint" onPress={() => addDevMobilityTest(db)} />
          <SettingsRow
            title="Make up test results"
            subtitle={`Earlier tests move back ${RETEST_INTERVAL_DAYS} days`}
            tone="tint"
            onPress={() => addDevMobilityTestResults(db)}
          />
          <SettingsRow title="Make today test day" tone="tint" onPress={() => makeDevTestDue(db)} />
        </SettingsGroup>
      </SettingsSection>

      <SettingsSection title="Clear data">
        <SettingsGroup>
          <SettingsRow
            title="Clear flexibility tests"
            tone="danger"
            onPress={() =>
              confirm(
                'Clear flexibility tests?',
                'Deletes every flexibility test and its results, so a test is due right away.',
                clearDevMobilityTests
              )
            }
          />
          <SettingsRow
            title="Clear today's training"
            tone="danger"
            onPress={() =>
              confirm("Clear today's training?", "Deletes today's sessions, so today isn't trained yet.", async (db) => {
                resetCelebration();
                await clearDevTodaySessions(db);
              })
            }
          />
          <SettingsRow
            title="Clear sessions"
            tone="danger"
            onPress={() =>
              confirm('Clear sessions?', 'Deletes every logged session, including milestones.', clearDevSessions)
            }
          />
          <SettingsRow
            title="Reset all data"
            tone="danger"
            onPress={() =>
              confirm('Reset all data?', 'Deletes sessions and flexibility tests and clears your profile.', resetAllData)
            }
          />
        </SettingsGroup>
      </SettingsSection>
    </>
  );
}
