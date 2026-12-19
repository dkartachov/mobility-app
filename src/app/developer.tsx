import { Redirect } from 'expo-router';
import { StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DevTools } from '@/components/dev-tools';
import { PageHeader } from '@/components/page-header';
import { ScrollView } from '@/components/scroll-view';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { DEV_TOOLS_ENABLED } from '@/lib/app-variant';

/** Switches and fake data for development. Opened from Settings in the development build only. */
export default function DeveloperScreen() {
  const insets = useSafeAreaInsets();

  if (!DEV_TOOLS_ENABLED) return <Redirect href="/settings" />;

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <PageHeader title="Developer" />
        <DevTools />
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
