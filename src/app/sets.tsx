import { router } from 'expo-router';
import { StyleSheet, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PageHeader } from '@/components/page-header';
import { ScrollView } from '@/components/scroll-view';
import { SegmentedControl, SettingsGroup, SettingsRow, SettingsSection } from '@/components/settings-list';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { EXERCISES } from '@/data/exercises';
import { useTheme } from '@/hooks/use-theme';
import {
  isDoneInSets,
  SET_COUNT_OPTIONS,
  SET_REST_SECONDS_OPTIONS,
  SET_SECONDS_OPTIONS,
  setSetCount,
  setSetRestSeconds,
  setSetSeconds,
  setSetsEnabled,
  useSetsPreference,
} from '@/lib/sets-preference';
import { formatTimeoutLength } from '@/lib/timeout-preference';

const COUNT_OPTIONS = SET_COUNT_OPTIONS.map((count) => ({ value: count, label: String(count) }));
const SECONDS_OPTIONS = SET_SECONDS_OPTIONS.map((seconds) => ({ value: seconds, label: formatTimeoutLength(seconds) }));
const REST_OPTIONS = SET_REST_SECONDS_OPTIONS.map((seconds) => ({ value: seconds, label: formatTimeoutLength(seconds) }));

/**
 * The sets setting, from Advanced in Settings: the switch, how sets go, and which exercises are done
 * in them. With sets off the choices stay in place, dimmed, so nothing moves when they're turned on.
 */
export default function SetsScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const { enabled, setCount, setSeconds, setRestSeconds, exerciseSets } = useSetsPreference();
  const inSets = EXERCISES.filter((exercise) => isDoneInSets(exercise, exerciseSets)).length;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <PageHeader title="Sets" />
        <SettingsGroup>
          <SettingsRow
            title="Do exercises in sets"
            accessory={
              <Switch
                value={enabled}
                onValueChange={setSetsEnabled}
                trackColor={{ true: theme.tint, false: theme.backgroundSelected }}
                accessibilityLabel="Do exercises in sets"
              />
            }
          />
        </SettingsGroup>
        <SettingsSection title="Each set">
          <SettingsGroup>
            <SettingsRow
              title="Sets per exercise"
              disabled={!enabled}
              accessory={
                <SegmentedControl
                  options={COUNT_OPTIONS}
                  value={setCount}
                  onChange={setSetCount}
                  accessibilityLabel="Sets per exercise"
                />
              }
            />
            <SettingsRow
              title="Set length"
              disabled={!enabled}
              accessory={
                <SegmentedControl
                  options={SECONDS_OPTIONS}
                  value={setSeconds}
                  onChange={setSetSeconds}
                  accessibilityLabel="Set length"
                />
              }
            />
            <SettingsRow
              title="Rest between sets"
              subtitle="One-sided exercises only"
              disabled={!enabled}
              below={
                <SegmentedControl
                  options={REST_OPTIONS}
                  value={setRestSeconds}
                  onChange={setSetRestSeconds}
                  accessibilityLabel="Rest between sets of one-sided exercises"
                  stretch
                />
              }
            />
          </SettingsGroup>
        </SettingsSection>
        <SettingsSection title="Exercises">
          <SettingsGroup>
            <SettingsRow
              title="Exercises in sets"
              icon={{ ios: 'list.bullet', android: 'list' }}
              value={`${inSets} of ${EXERCISES.length}`}
              disabled={!enabled}
              opens
              onPress={() => router.navigate('/exercise-sets')}
            />
          </SettingsGroup>
        </SettingsSection>
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.three,
    gap: Spacing.four,
  },
});
