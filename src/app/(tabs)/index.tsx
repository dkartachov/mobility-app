import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Icon } from '@/components/icon';
import { PressableScale } from '@/components/pressable-scale';
import { Screen } from '@/components/screen';
import { StartTile } from '@/components/start-tile';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { CLIPS_3D } from '@/data/clips-3d';
import { EXERCISES, type Exercise } from '@/data/exercises';
import { scoreAreaLabel } from '@/data/mobility-score';
import { useLastSession } from '@/db/sessions';
import { useFocusPlan } from '@/hooks/use-focus-plan';
import { useElevation, useTheme } from '@/hooks/use-theme';
import { formatDuration, formatRecentDay } from '@/lib/dates';
import type { Clip3D } from '@/lib/rig3d';
import { useExperimentalUi } from '@/lib/ui-style-preference';
import { DAILY_MINUTES, WIND_DOWN_EXERCISES } from '@/lib/workout';

/** From this hour the wind-down routine takes the featured tile, and the focus routine before it. */
const EVENING_HOUR = 18;

const LENGTHS = `${DAILY_MINUTES[0]}–${DAILY_MINUTES[DAILY_MINUTES.length - 1]} min`;

/** Chosen once per app open so the hero figure refreshes each launch without flickering between tabs. */
const LAUNCH_PICK = Math.random();

function pickClip(pool: readonly Exercise[], fallback: Clip3D): Clip3D {
  const withClip = pool.filter((e): e is Exercise & { animation: Clip3D } => e.animation !== undefined);
  if (withClip.length === 0) return fallback;
  return withClip[Math.floor(LAUNCH_PICK * withClip.length)].animation;
}

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < EVENING_HOUR) return 'Good afternoon';
  return 'Good evening';
}

export default function StartScreen() {
  const theme = useTheme();
  const studio = useExperimentalUi();
  const lastSession = useLastSession();
  const { areas, tests } = useFocusPlan();
  const hour = new Date().getHours();
  const subtitle = lastSession
    ? `Last session ${formatRecentDay(lastSession.date)} · ${formatDuration(lastSession.durationSeconds)}`
    : studio
      ? 'Select a routine or browse the library.'
      : 'Pick a routine or browse exercises.';

  const focusReady = areas.length > 0;
  const focusPool = focusReady ? EXERCISES.filter((e) => e.areas.some((area) => areas.includes(area))) : EXERCISES;
  const focus = {
    title: 'Focus',
    subtitle: focusReady ? areas.map(scoreAreaLabel).join(' · ') : 'Take a test to find your focus areas',
    image: require('@/assets/images/focus.jpg'),
    clip: pickClip(focusPool, CLIPS_3D.NINETY_TO_NINETY_3D),
    onPress: () => router.navigate('/focus'),
    // Without a test there's nothing to focus on yet, so it opens the routine's screen to explain.
    onStart: focusReady
      ? (minutes: number) =>
          router.navigate({
            pathname: '/workout',
            params: { minutes, routine: 'focus', areas: areas.join(','), tests: tests.join(',') },
          })
      : undefined,
  };
  const windDown = {
    title: 'Wind down',
    subtitle: 'Gentle stretches to end the day',
    image: require('@/assets/images/wind-down.jpg'),
    clip: pickClip(WIND_DOWN_EXERCISES, CLIPS_3D.BUTTERFLY_3D),
    onPress: () => router.navigate('/wind-down'),
    onStart: (minutes: number) => router.navigate({ pathname: '/workout', params: { minutes, routine: 'wind-down' } }),
  };
  const [featured, other] = hour >= EVENING_HOUR ? [windDown, focus] : [focus, windDown];

  if (studio) {
    return (
      <Screen eyebrow={greeting(hour)} title="Today's practice" subtitle={subtitle} gap={Spacing.four}>
        <StartTile
          title={featured.title}
          subtitle={featured.subtitle}
          tag={LENGTHS}
          clip={featured.clip}
          onPress={featured.onPress}
          minutes={DAILY_MINUTES}
          onStart={featured.onStart}
        />

        <View style={[styles.list, { borderTopColor: theme.border }]}>
          <RoutineRow title={other.title} subtitle={other.subtitle} meta={LENGTHS} onPress={other.onPress} />
          <RoutineRow
            title="Daily"
            subtitle="A quick guided routine"
            meta={LENGTHS}
            onPress={() => router.navigate('/daily')}
          />
          <RoutineRow
            title="Exercise library"
            subtitle={`Browse all ${EXERCISES.length} movements`}
            meta={String(EXERCISES.length)}
            accessibilityLabel={`Library. Browse ${EXERCISES.length} exercises`}
            onPress={() => router.navigate('/library')}
          />
        </View>
      </Screen>
    );
  }

  return (
    <Screen eyebrow={greeting(hour)} title="Ready to move?" subtitle={subtitle} gap={Spacing.three}>
      <StartTile
        title={featured.title}
        subtitle={featured.subtitle}
        tag={LENGTHS}
        image={featured.image}
        onPress={featured.onPress}
        minutes={DAILY_MINUTES}
        onStart={featured.onStart}
        style={styles.featured}
      />
      <View style={styles.classicRow}>
        <StartTile
          compact
          title={other.title}
          subtitle={other.subtitle}
          image={other.image}
          onPress={other.onPress}
          style={styles.half}
        />
        <StartTile
          compact
          title="Daily"
          subtitle="A quick guided routine"
          image={require('@/assets/images/daily.jpg')}
          onPress={() => router.navigate('/daily')}
          style={styles.half}
        />
      </View>
      <LibraryRow />
    </Screen>
  );
}

/** Opens the library to browse, with search and filters there if wanted. */
function LibraryRow() {
  const theme = useTheme();
  const elevation = useElevation();

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`Library. Browse ${EXERCISES.length} exercises`}
      onPress={() => router.navigate('/library')}
      style={[styles.library, { backgroundColor: theme.backgroundElement }, elevation]}>
      <Icon name={{ ios: 'books.vertical', android: 'menu_book' }} color="tint" size={18} />
      <ThemedText themeColor="textSecondary" style={styles.libraryText}>
        Browse {EXERCISES.length} exercises
      </ThemedText>
      <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color="textSecondary" size={16} />
    </PressableScale>
  );
}

function RoutineRow({
  title,
  subtitle,
  meta,
  accessibilityLabel,
  onPress,
}: {
  title: string;
  subtitle: string;
  meta?: string;
  accessibilityLabel?: string;
  onPress: () => void;
}) {
  const theme = useTheme();

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? `${title}. ${subtitle}`}
      onPress={onPress}
      pressedScale={0.985}
      style={[styles.row, { borderBottomColor: theme.border }]}>
      <View style={styles.rowText}>
        <ThemedText type="subtitle">{title}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {subtitle}
        </ThemedText>
      </View>
      <View style={styles.rowRight}>
        {meta && (
          <ThemedText type="mono" themeColor="textSecondary">
            {meta}
          </ThemedText>
        )}
        <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color="textSecondary" size={14} />
      </View>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  featured: {
    flex: 3,
    height: undefined,
    minHeight: 220,
  },
  classicRow: {
    flex: 2,
    minHeight: 150,
    flexDirection: 'row',
    gap: Spacing.three,
  },
  half: {
    flex: 1,
    height: undefined,
  },
  library: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoAndHalf,
    paddingHorizontal: Spacing.threeAndHalf,
    paddingVertical: Spacing.three,
    borderRadius: Radius.full,
  },
  libraryText: {
    flex: 1,
  },
  list: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  rowText: {
    flex: 1,
    gap: Spacing.half,
  },
  rowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
});
