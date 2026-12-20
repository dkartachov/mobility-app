import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeInDown } from 'react-native-reanimated';

import { AreaScoreRow } from '@/components/area-score-row';
import { Card } from '@/components/card';
import { Icon } from '@/components/icon';
import { MilestoneBar } from '@/components/milestone-bar';
import { ScoreChangePill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { Screen } from '@/components/screen';
import { ScoreHistoryChart } from '@/components/score-history-chart';
import { ScoreRing } from '@/components/score-ring';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { focusAreas, SCORE_AREAS, SCORE_BAND_LABELS, scoreBand } from '@/data/mobility-score';
import { useMobilityScore, useTestHistory, useTestSchedule } from '@/db/mobility-tests';
import { useMonthTrainingDays, useStats } from '@/db/sessions';
import { useTheme } from '@/hooks/use-theme';
import { formatDuration, formatMonth, formatShortDate, startOfMonth, todayKey } from '@/lib/dates';
import { milestoneProgress } from '@/lib/milestones';

/** Lets the tab finish appearing before the cards animate. */
const ANIMATION_DELAY_MS = 200;
/** The cards' entrance: each starts this long after the one before. */
const STAGGER_MS = 60;
const ENTER_MS = 400;

/** The mobility score and its areas, how it has changed over time, and time spent training. */
export default function ProgressScreen() {
  const theme = useTheme();
  const score = useMobilityScore();
  const history = useTestHistory();
  const schedule = useTestSchedule();
  const stats = useStats();
  const month = startOfMonth(todayKey());
  const monthDays = useMonthTrainingDays(month);
  const [selectedId, setSelectedId] = useState<number | null>(null);

  // Native tabs all mount when the app loads, with Today showing. Waiting for the first time this
  // tab is opened means the cards' animations play when they can be seen.
  const [opened, setOpened] = useState(false);
  useFocusEffect(useCallback(() => setOpened(true), []));

  if (!stats || !opened) return null;

  const focus = score ? focusAreas(score.areas) : [];
  const overall = score?.overall ?? null;
  const points = (history ?? [])
    .filter((test) => test.overall !== null)
    .map((test) => ({ id: test.id, date: test.date, score: test.overall! }))
    .reverse();
  const selected = points.find((point) => point.id === selectedId) ?? points.at(-1);
  const nextTest = !schedule?.lastTestDate
    ? null
    : schedule.isDue
      ? 'Your next test is due'
      : `Next test in ${schedule.daysUntilNext} ${schedule.daysUntilNext === 1 ? 'day' : 'days'}`;
  const monthSessions = monthDays?.length ?? 0;

  return (
    <Screen
      title="Progress"
      headerAction={
        <PressableScale
          accessibilityRole="button"
          accessibilityLabel={score ? 'Retake the test' : 'Take the test'}
          onPress={() => router.navigate('/mobility-test')}
          style={[styles.retake, { backgroundColor: theme.tintSoft }]}>
          <ThemedText type="smallBold" themeColor="tint">
            {score ? 'Retake test' : 'Take test'}
          </ThemedText>
        </PressableScale>
      }
      gap={Spacing.three}>
      <Animated.View entering={enterCard(0)}>
        <Card style={styles.scoreCard}>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={`Mobility score${overall === null ? '' : ` ${Math.round(overall)}, ${SCORE_BAND_LABELS[scoreBand(overall)]}`}`}
            onPress={() => router.navigate('/mobility-score')}
            style={styles.scoreTop}>
            <ScoreRing score={overall} size={112} thickness={10} delayMs={ANIMATION_DELAY_MS} />
            <View style={styles.scoreText}>
              <ThemedText type="eyebrow" themeColor="textSecondary">
                Mobility score
              </ThemedText>
              <ThemedText type="subtitle">
                {overall === null ? 'No test yet' : SCORE_BAND_LABELS[scoreBand(overall)]}
              </ThemedText>
              {score?.changes?.overall && <ScoreChangePill change={score.changes.overall} suffix=" since last test" />}
              {nextTest && (
                <ThemedText type="small" themeColor="textSecondary">
                  {nextTest}
                </ThemedText>
              )}
              {score === null && (
                <ThemedText type="small" themeColor="textSecondary">
                  Take a 10 minute test to see where you stand.
                </ThemedText>
              )}
            </View>
            <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color="textSecondary" size={14} />
          </PressableScale>

          {score && (
            <View style={styles.areas}>
              {SCORE_AREAS.map(({ id, label }) => (
                <AreaScoreRow
                  key={id}
                  label={label}
                  score={score.areas[id]}
                  tag={focus.includes(id) ? 'Focus' : undefined}
                  onPress={() => router.navigate({ pathname: '/area/[area]', params: { area: id } })}
                />
              ))}
            </View>
          )}
        </Card>
      </Animated.View>

      {points.length > 1 && selected && (
        <Animated.View entering={enterCard(1)}>
          <Card style={styles.historyCard}>
            <View style={styles.historyHeader}>
              <ThemedText type="eyebrow" themeColor="textSecondary" style={styles.grow}>
                Score over time
              </ThemedText>
              <ThemedText type="smallBold">
                {Math.round(selected.score)} · {formatShortDate(selected.date)}
              </ThemedText>
            </View>
            <ScoreHistoryChart
              points={points}
              selectedId={selected.id}
              onSelect={setSelectedId}
              label="Overall score"
            />
          </Card>
        </Animated.View>
      )}

      <View style={styles.tiles}>
        <Tile
          order={2}
          label="Mobility time"
          accessibilityLabel={`Mobility time, ${formatDuration(stats.totalSeconds)}`}
          onPress={() => router.navigate('/mobility-time')}>
          <ThemedText type="stat" numberOfLines={1} adjustsFontSizeToFit>
            {formatDuration(stats.totalSeconds)}
          </ThemedText>
          <MilestoneBar
            totalSeconds={stats.totalSeconds}
            animateFromSeconds={milestoneProgress(stats.totalSeconds).previousHours * 3600}
            delayMs={ANIMATION_DELAY_MS}
          />
        </Tile>
        <Tile
          order={3}
          label={formatMonth(month)}
          accessibilityLabel={`Training days in ${formatMonth(month)}, ${monthSessions}`}
          onPress={() => router.navigate('/training-days')}>
          <ThemedText type="stat">{monthSessions}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {monthSessions === 1 ? 'day trained' : 'days trained'}
          </ThemedText>
        </Tile>
      </View>
    </Screen>
  );
}

type TileProps = {
  /** Position in the staggered entrance. */
  order: number;
  label: string;
  accessibilityLabel: string;
  onPress: () => void;
  children: ReactNode;
};

/** Half-width card with a label along the top and a chevron. */
function Tile({ order, label, accessibilityLabel, onPress, children }: TileProps) {
  return (
    <Animated.View entering={enterCard(order)} style={styles.grow}>
      <PressableScale accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} style={styles.grow}>
        <Card style={[styles.tile, styles.grow]}>
          <View style={styles.tileHeader}>
            <ThemedText type="eyebrow" themeColor="textSecondary" numberOfLines={1} style={styles.grow}>
              {label}
            </ThemedText>
            <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color="textSecondary" size={14} />
          </View>
          {children}
        </Card>
      </PressableScale>
    </Animated.View>
  );
}

/** Slides each card up into place a little after the one before it. Skipped when reduce motion is on. */
function enterCard(order: number) {
  return FadeInDown.delay(order * STAGGER_MS)
    .duration(ENTER_MS)
    .easing(Easing.out(Easing.cubic));
}

const styles = StyleSheet.create({
  retake: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    borderRadius: Radius.full,
  },
  scoreCard: {
    gap: Spacing.three,
  },
  scoreTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  scoreText: {
    flex: 1,
    alignItems: 'flex-start',
    gap: Spacing.one,
  },
  areas: {
    gap: Spacing.one,
  },
  historyCard: {
    gap: Spacing.two,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  tiles: {
    flexDirection: 'row',
    gap: Spacing.three,
  },
  tile: {
    gap: Spacing.two,
    padding: Spacing.three,
  },
  tileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  grow: {
    flex: 1,
  },
});
