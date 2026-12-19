import { StyleSheet, Switch } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PageHeader } from '@/components/page-header';
import { RemindersCard } from '@/components/reminders-card';
import { ScrollView } from '@/components/scroll-view';
import { SettingsGroup, SettingsRow, SettingsSection } from '@/components/settings-list';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { RETEST_INTERVAL_DAYS } from '@/db/mobility-tests';
import { useTheme } from '@/hooks/use-theme';
import { requestNotificationPermission } from '@/lib/reminders';
import { setTestRemindersEnabled, useTestRemindersEnabled } from '@/lib/test-reminder-preference';

/** Exercise reminders and test reminders. Opened from Settings, and from the prompt to set a reminder. */
export default function RemindersScreen() {
  const insets = useSafeAreaInsets();
  const theme = useTheme();
  const testRemindersEnabled = useTestRemindersEnabled();

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <PageHeader title="Reminders" />
        <SettingsSection title="Exercise reminders">
          <RemindersCard />
        </SettingsSection>
        <SettingsSection title="Flexibility test">
          <SettingsGroup>
            <SettingsRow
              title="Test reminders"
              subtitle={`${RETEST_INTERVAL_DAYS} days after each test`}
              icon={{ ios: 'calendar', android: 'calendar_month' }}
              accessory={
                <Switch
                  value={testRemindersEnabled}
                  onValueChange={(next) => {
                    setTestRemindersEnabled(next);
                    if (next) requestNotificationPermission().catch(console.warn);
                  }}
                  trackColor={{ true: theme.tint, false: theme.backgroundSelected }}
                  accessibilityLabel="Test reminders"
                />
              }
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
