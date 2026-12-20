import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { ScoreChangePill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { RoutineHero } from '@/components/routine-hero';
import { Screen } from '@/components/screen';
import { ScoreRing } from '@/components/score-ring';
import { StartTile } from '@/components/start-tile';
import { ThemedText } from '@/components/themed-text';
import { WeekStrip } from '@/components/week-strip';
import { Spacing } from '@/constants/theme';
import { scoreAreaLabel } from '@/data/mobility-score';
import { FLEXIBILITY_TESTS } from '@/data/mobility-tests';
import { useProfile } from '@/db/profile';
import { useStats, useWeekDays } from '@/db/sessions';
import { useFocusPlan } from '@/hooks/use-focus-plan';
import { useTheme } from '@/hooks/use-theme';
import { formatDuration, todayKey } from '@/lib/dates';
import { markCelebrated, wasCelebrated } from '@/lib/training-celebration';

/** From this hour the wind-down routine is the one recommended, and the focus routine before it. */
const EVENING_HOUR = 18;

function greeting(hour: number) {
  if (hour < 12) return 'Good morning';
  if (hour < EVENING_HOUR) return 'Good afternoon';
  return 'Good evening';
}

const startFocus = (minutes: number, areas: readonly string[], tests: readonly string[]) =>
  router.navigate({
    pathname: '/workout',
    params: { minutes, routine: 'focus', areas: areas.join(','), tests: tests.join(',') },
  });

const startWindDown = (minutes: number) =>
  router.navigate({ pathname: '/workout', params: { minutes, routine: 'wind-down' } });

/**
 * What to do today: the week so far, one routine picked for now with the reason it was picked, the
 * other routines, and the mobility score, which opens Progress.
 */
export default function TodayScreen() {
  const theme = useTheme();
  const profile = useProfile();
  const stats = useStats();
  const weekDays = useWeekDays();
  const { score, areas, tests } = useFocusPlan();
  const hour = new Date().getHours();
  const evening = hour >= EVENING_HOUR;

  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, [])
  );

  // Plays on the first look at Today after training, which can be well after the session, since a
  // finished workout lands here. Until then today's dot waits empty, as this tab stays mounted in the
  // background. Read from the week rather than `stats` so it matches the dots, whichever query
  // updates first.
  const today = todayKey();
  const trainedToday = weekDays?.some((day) => day.date === today && day.trained) ?? false;
  const celebration = trainedToday && !wasCelebrated(today) ? (focused ? 'play' : 'pending') : undefined;
  useEffect(() => {
    if (celebration === 'play') markCelebrated(today);
  }, [celebration, today]);

  const trainedAllWeek = weekDays?.every((day) => day.trained) ?? false;
  const trainingMessage = trainedAllWeek
    ? 'You trained all week!'
    : stats?.trainedToday
      ? 'You trained today. Nice work!'
      : stats && stats.sessionCount > 0
        ? "You haven't trained yet today."
        : 'Complete a session to get started.';

  // The weakest movement of the lowest area, which the focus routine is built around.
  const weakest = FLEXIBILITY_TESTS.find((test) => test.id === tests[0]);
  const weakestScore = weakest ? score?.tests[weakest.id]?.score : undefined;
  const focusReady = areas.length > 0;
  const focusTitle = focusReady ? `Focus on ${areas.map((area) => scoreAreaLabel(area).toLowerCase()).join(' & ')}` : 'Focus';

  const focusHero = focusReady ? (
    <RoutineHero
      tag="Picked from your last test"
      title={focusTitle}
      image={require('@/assets/images/focus.jpg')}
      onPress={() => router.navigate('/focus')}
      reason={
        weakest && {
          text: `${weakest.name} is your weakest movement`,
          score: weakestScore,
          accessibilityLabel: `${weakest.name} is your weakest movement${weakestScore === undefined ? '' : `, ${Math.round(weakestScore)}`}. Open ${scoreAreaLabel(weakest.area)}`,
          onPress: () => router.navigate({ pathname: '/area/[area]', params: { area: weakest.area } }),
        }
      }
      onStart={(minutes) => startFocus(minutes, areas, tests)}
    />
  ) : (
    <RoutineHero
      tag="Start here"
      title="Find your focus areas"
      subtitle="A 10 minute test shows which areas need the most work"
      image={require('@/assets/images/focus.jpg')}
      onPress={() => router.navigate('/mobility-test')}
      action={{ title: 'Take the test', onPress: () => router.navigate('/mobility-test') }}
    />
  );

  const windDownHero = (
    <RoutineHero
      tag="For this evening"
      title="Wind down"
      subtitle="Gentle stretches to end the day"
      image={require('@/assets/images/wind-down.jpg')}
      onPress={() => router.navigate('/wind-down')}
      onStart={startWindDown}
    />
  );

  // Before a first test the test is the hero whatever the time, since nothing else can be picked for them yet.
  const windDownFirst = evening && score !== null;

  return (
    <Screen
      eyebrow={new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
      title={profile?.firstName ? `${greeting(hour)}, ${profile.firstName}` : greeting(hour)}
      gap={Spacing.three}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`Training days. ${trainingMessage}`}
        onPress={() => router.navigate('/training-days')}>
        <Card
          style={[
            styles.weekCard,
            trainedAllWeek && {
              borderWidth: 1,
              borderColor: `${theme.trained}80`,
              boxShadow: `0 0 16px ${theme.trained}59`,
            },
          ]}>
          <View style={styles.row}>
            <ThemedText type="smallBold" style={styles.grow}>
              {trainingMessage}
            </ThemedText>
            <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color="textSecondary" size={14} />
          </View>
          {weekDays && <WeekStrip days={weekDays} celebration={celebration} delayMs={150} />}
        </Card>
      </PressableScale>

      {windDownFirst ? windDownHero : focusHero}

      <ThemedText type="eyebrow" themeColor="textSecondary" accessibilityRole="header" style={styles.section}>
        More routines
      </ThemedText>
      <View style={styles.tiles}>
        {windDownFirst ? (
          <StartTile
            compact
            title="Focus"
            subtitle={focusReady ? areas.map(scoreAreaLabel).join(' · ') : 'Take a test first'}
            image={require('@/assets/images/focus.jpg')}
            onPress={() => router.navigate('/focus')}
            style={styles.tile}
          />
        ) : (
          <StartTile
            compact
            title="Wind down"
            subtitle="Gentle stretches to end the day"
            image={require('@/assets/images/wind-down.jpg')}
            onPress={() => router.navigate('/wind-down')}
            style={styles.tile}
          />
        )}
        <StartTile
          compact
          title="Daily"
          subtitle="A quick guided routine"
          image={require('@/assets/images/daily.jpg')}
          onPress={() => router.navigate('/daily')}
          style={styles.tile}
        />
      </View>

      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={
          score?.overall == null ? 'Mobility score. Take a test to get yours' : `Mobility score ${Math.round(score.overall)}`
        }
        onPress={() => router.navigate('/progress')}>
        <Card style={styles.row}>
          <ScoreRing score={score?.overall ?? null} size={56} thickness={6} />
          <View style={styles.grow}>
            <ThemedText type="smallBold">Mobility score</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {score === null
                ? 'Take a test to get yours'
                : stats
                  ? `${formatDuration(stats.totalSeconds)} of mobility so far`
                  : ' '}
            </ThemedText>
          </View>
          {score?.changes?.overall?.real && <ScoreChangePill change={score.changes.overall} />}
          <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color="textSecondary" size={14} />
        </Card>
      </PressableScale>
    </Screen>
  );
}

const styles = StyleSheet.create({
  weekCard: {
    gap: Spacing.twoAndHalf,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoAndHalf,
  },
  grow: {
    flex: 1,
  },
  section: {
    marginTop: Spacing.two,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  tile: {
    flex: 1,
    height: 150,
  },
});
