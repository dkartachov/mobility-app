import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AccountCard } from '@/components/account-card';
import { BackupCard } from '@/components/backup-card';
import { PageHeader } from '@/components/page-header';
import { ScrollView } from '@/components/scroll-view';
import { SettingsSection } from '@/components/settings-list';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { isBackupConfigured, useBackupState } from '@/lib/backup';

/** Cloud backup, and the account it backs up to. Opened from Settings in builds with backups. */
export default function AccountScreen() {
  const insets = useSafeAreaInsets();
  const { offline } = useBackupState();

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <PageHeader title="Account & backup" />
        <SettingsSection title="Cloud backup">
          <BackupCard />
        </SettingsSection>
        {isBackupConfigured && !offline && (
          <SettingsSection title="Account">
            <AccountCard />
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
