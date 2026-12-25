import { router } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showDialog } from '@/components/dialog';
import { PageHeader } from '@/components/page-header';
import { ScrollView } from '@/components/scroll-view';
import { SegmentedControl, SettingsGroup, SettingsRow, SettingsSection } from '@/components/settings-list';
import { Switch } from '@/components/switch';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useReminders } from '@/db/reminders';
import { DEV_TOOLS_ENABLED } from '@/lib/app-variant';
import { isBackupConfigured, useBackupState } from '@/lib/backup';
import { useCanSendFeedback } from '@/lib/feedback';
import { resetInstructions } from '@/lib/instructions';
import { useSetsPreference } from '@/lib/sets-preference';
import { summarizeBackup, summarizeReminders, summarizeSets } from '@/lib/settings-summary';
import { setSoundEffectsEnabled, useSoundEffectsEnabled } from '@/lib/sound-preference';
import {
  THEME_PREFERENCES,
  THEME_PREFERENCE_LABELS,
  setThemePreference,
  useThemePreference,
} from '@/lib/theme-preference';
import {
  TIMEOUT_SECONDS_OPTIONS,
  formatTimeoutLength,
  setTimeoutSeconds,
  useTimeoutSeconds,
} from '@/lib/timeout-preference';
import { setExperimentalUiEnabled, useExperimentalUi } from '@/lib/ui-style-preference';

const THEME_OPTIONS = THEME_PREFERENCES.map((preference) => ({
  value: preference,
  label: THEME_PREFERENCE_LABELS[preference],
}));
const TIMEOUT_OPTIONS = TIMEOUT_SECONDS_OPTIONS.map((seconds) => ({ value: seconds, label: formatTimeoutLength(seconds) }));

/**
 * One list of rows in a few groups. Settings with a few choices are changed right here; ones with
 * more to them (reminders, account and backup, sets) are a row that opens their own screen and
 * says where they stand.
 */
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const themePreference = useThemePreference();
  const experimentalUi = useExperimentalUi();
  const timeoutSeconds = useTimeoutSeconds();
  const soundEffectsEnabled = useSoundEffectsEnabled();
  const reminders = useReminders();
  const setsPreference = useSetsPreference();
  const backupState = useBackupState();
  const canSendFeedback = useCanSendFeedback();

  const showInstructionsAgain = () => {
    resetInstructions();
    showDialog({ title: 'Instructions reset', message: "They'll show again the next time they come up." });
  };

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <PageHeader title="Settings" />

        {isBackupConfigured && (
          <SettingsGroup>
            <SettingsRow
              title="Account & backup"
              subtitle={summarizeBackup(backupState)}
              icon={{ ios: 'person.fill', android: 'person' }}
              opens
              onPress={() => router.navigate('/account')}
            />
          </SettingsGroup>
        )}

        <SettingsSection title="Workouts">
          <SettingsGroup>
            <SettingsRow
              title="Timeout length"
              icon={{ ios: 'timer', android: 'timer' }}
              accessory={
                <SegmentedControl
                  options={TIMEOUT_OPTIONS}
                  value={timeoutSeconds}
                  onChange={setTimeoutSeconds}
                  accessibilityLabel="Timeout length"
                />
              }
            />
            <SettingsRow
              title="Sound effects"
              subtitle="Workout and test cues always play"
              icon={{ ios: 'speaker.wave.2.fill', android: 'volume_up' }}
              accessory={
                <Switch
                  value={soundEffectsEnabled}
                  onValueChange={setSoundEffectsEnabled}
                  accessibilityLabel="Sound effects"
                />
              }
            />
            <SettingsRow
              title="Reminders"
              subtitle={reminders && summarizeReminders(reminders)}
              icon={{ ios: 'bell.fill', android: 'notifications' }}
              opens
              onPress={() => router.navigate('/reminders')}
            />
          </SettingsGroup>
        </SettingsSection>

        <SettingsSection title="Appearance">
          <SettingsGroup>
            <SettingsRow
              title="Theme"
              icon={{ ios: 'circle.lefthalf.filled', android: 'contrast' }}
              accessory={
                <SegmentedControl
                  options={THEME_OPTIONS}
                  value={themePreference}
                  onChange={setThemePreference}
                  accessibilityLabel="Theme"
                />
              }
            />
            <SettingsRow
              title="Studio UI"
              subtitle="Experimental editorial theme and layout"
              icon={{ ios: 'sparkles', android: 'auto_awesome' }}
              accessory={
                <Switch
                  value={experimentalUi}
                  onValueChange={setExperimentalUiEnabled}
                  accessibilityLabel="Studio UI"
                />
              }
            />
          </SettingsGroup>
        </SettingsSection>

        <SettingsSection title="Help & about">
          <SettingsGroup>
            <SettingsRow
              title="Show instructions again"
              icon={{ ios: 'lightbulb.fill', android: 'lightbulb' }}
              onPress={showInstructionsAgain}
            />
            {canSendFeedback && (
              <SettingsRow
                title="Send feedback"
                icon={{ ios: 'bubble.left.fill', android: 'chat_bubble' }}
                opens
                onPress={() => router.navigate('/feedback')}
              />
            )}
            <SettingsRow
              title="Privacy policy"
              icon={{ ios: 'hand.raised.fill', android: 'shield' }}
              opens
              onPress={() => router.navigate('/privacy-policy')}
            />
          </SettingsGroup>
        </SettingsSection>

        <SettingsSection title="Advanced">
          <SettingsGroup>
            <SettingsRow
              title="Sets"
              icon={{ ios: 'repeat', android: 'repeat' }}
              value={summarizeSets(setsPreference)}
              opens
              onPress={() => router.navigate('/sets')}
            />
          </SettingsGroup>
        </SettingsSection>

        {DEV_TOOLS_ENABLED && (
          <SettingsSection title="Developer">
            <SettingsGroup>
              <SettingsRow
                title="Developer tools"
                icon={{ ios: 'hammer.fill', android: 'build' }}
                opens
                onPress={() => router.navigate('/developer')}
              />
            </SettingsGroup>
          </SettingsSection>
        )}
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
