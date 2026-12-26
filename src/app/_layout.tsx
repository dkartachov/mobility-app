import { useFonts } from 'expo-font';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { SQLiteProvider, type SQLiteDatabase } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';

import { AutoBackup } from '@/components/auto-backup';
import { DevVariantLabel } from '@/components/dev-variant-label';
import { DialogHost } from '@/components/dialog';
import { ReminderScheduler } from '@/components/reminder-scheduler';
import { StackHeader } from '@/components/stack-header';
import { UpdatePrompt } from '@/components/update-prompt';
import { WelcomeOverlay } from '@/components/welcome-overlay';
import { DISPLAY_FONT_FACES } from '@/constants/theme';
import { DATABASE_NAME, migrateDbIfNeeded } from '@/db/schema';
import { useTheme } from '@/hooks/use-theme';
import { useAuthState } from '@/lib/auth';
import { eraseIfPending, isBackupConfigured, useBackupState } from '@/lib/backup';
import { useGreeting } from '@/lib/greeting';
import { applySavedThemePreference, useColorScheme } from '@/lib/theme-preference';

applySavedThemePreference();

// Kept up until the saved session is read, so the login screen doesn't flash on every launch.
SplashScreen.preventAutoHideAsync();

async function initDatabase(db: SQLiteDatabase) {
  await migrateDbIfNeeded(db);
  await eraseIfPending(db);
}

export default function RootLayout() {
  const { signedIn } = useAuthState();
  // On error the text falls back to the system font rather than blocking the app.
  const [fontsLoaded, fontError] = useFonts(DISPLAY_FONT_FACES);

  // Builds without backups (Expo Go, no Supabase settings) have nothing to sign in to.
  const sessionKnown = !isBackupConfigured || signedIn !== undefined;
  const ready = sessionKnown && (fontsLoaded || fontError !== null);

  useEffect(() => {
    if (ready) SplashScreen.hide();
  }, [ready]);

  if (!ready) return null;

  return (
    <SQLiteProvider
      databaseName={DATABASE_NAME}
      onInit={initDatabase}
      options={{ enableChangeListener: true }}>
      <RootNavigator />
    </SQLiteProvider>
  );
}

/**
 * Apart from the provider because `SQLiteProvider` ignores new `children` when re-rendered, so
 * anything that can change after launch has to be read in here, below it.
 */
function RootNavigator() {
  const scheme = useColorScheme();
  const colors = useTheme();
  const baseTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const { signedIn } = useAuthState();
  const { linked, offline } = useBackupState();
  const greeting = useGreeting();

  // Linked means restored or backing up, so nothing recorded from here on can be lost to a restore.
  // Offline phones record without that, so signing in later has to ask before restoring over them.
  const unlocked = !isBackupConfigured || offline || (signedIn === true && linked);

  const navigationTheme = {
    ...baseTheme,
    colors: {
      ...baseTheme.colors,
      primary: colors.tint,
      background: colors.background,
      card: colors.background,
      text: colors.text,
      border: colors.border,
    },
  };

  return (
    <>
      <AutoBackup />
      <ReminderScheduler />
      {/* Not while locked, where a restart could cut off signing in or restoring a backup. */}
      {unlocked && <UpdatePrompt />}
      <ThemeProvider value={navigationTheme}>
        <StatusBar style="auto" />
        <Stack screenOptions={{ header: (props) => <StackHeader {...props} /> }}>
          <Stack.Protected guard={!unlocked}>
            <Stack.Screen name="login" options={{ headerShown: false }} />
          </Stack.Protected>
          {/* Routes not listed here are reachable while locked, so every new screen goes in. */}
          <Stack.Protected guard={unlocked}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="daily" />
            <Stack.Screen name="developer" />
            <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
            <Stack.Screen name="exercise/[id]" />
            <Stack.Screen name="exercise-sets" />
            <Stack.Screen name="feedback" options={{ presentation: 'modal' }} />
            <Stack.Screen name="focus" />
            <Stack.Screen name="focus-areas" />
            <Stack.Screen name="library" />
            <Stack.Screen name="milestone-badge" />
            <Stack.Screen name="privacy-policy" />
            <Stack.Screen name="milestone-reached" options={{ headerShown: false, animation: 'fade', gestureEnabled: false }} />
            <Stack.Screen name="mobility-score" />
            <Stack.Screen name="mobility-test" />
            <Stack.Screen name="mobility-time" />
            <Stack.Screen name="new-goal" options={{ presentation: 'modal' }} />
            <Stack.Screen name="past-test/[id]" />
            <Stack.Screen name="score-area/[area]" />
            <Stack.Screen name="score-info" options={{ presentation: 'modal' }} />
            <Stack.Screen name="settings" />
            <Stack.Screen name="account" />
            <Stack.Screen name="reminders" />
            <Stack.Screen name="sets" />
            <Stack.Screen name="test-history" />
            <Stack.Screen name="sign-in" />
            <Stack.Screen name="training-days" />
            {/* Draws its own back button, so its summary can drop it without the header jumping away. */}
            <Stack.Screen name="wind-down" />
            <Stack.Screen name="workout" options={{ headerShown: false }} />
          </Stack.Protected>
        </Stack>
        {unlocked && greeting && <WelcomeOverlay greeting={greeting} />}
        <DialogHost />
        <DevVariantLabel />
      </ThemeProvider>
    </>
  );
}
