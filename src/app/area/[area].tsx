import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AreaScoreRow } from '@/components/area-score-row';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { EXERCISE_GRID_GAP, ExerciseTile } from '@/components/exercise-tile';
import { LengthPicker } from '@/components/length-picker';
import { PageHeader } from '@/components/page-header';
import { ScoreChangePill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { ScoreHistoryChart } from '@/components/score-history-chart';
import { ScoreRing } from '@/components/score-ring';
import { ScrollView } from '@/components/scroll-view';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { EXERCISES } from '@/data/exercises';
import { focusAreas, focusTests, SCORE_AREAS, SCORE_BAND_LABELS, scoreBand, type TestScore } from '@/data/mobility-score';
import { FLEXIBILITY_TESTS, UNIT_LABELS, type Side, type Unit } from '@/data/mobility-tests';
import { useExerciseRatings } from '@/db/exercise-ratings';
import { useMobilityScore, useTestHistory } from '@/db/mobility-tests';
import { formatShortDate } from '@/lib/dates';
import { trainingFirst } from '@/lib/library-filters';

/** Lets the screen finish sliding in before the score animates. */
const ANIMATION_DELAY_MS = 300;
/** How many exercises show here; the rest are in the library, filtered to this area. */
const EXERCISE_COUNT = 4;
const SIDE_SHORT: Record<Side, string> = { left: 'L', right: 'R' };

const formatValue = (value: number, unit: Unit) => `${value.toFixed(1)}${unit === 'deg' ? '' : ' '}${UNIT_LABELS[unit]}`;

/** "L 32.0° · R 41.0°", or the one reading of a test done once. */
function readings(score: TestScore) {
  return score.results
    .map((result) => `${result.side ? `${SIDE_SHORT[result.side]} ` : ''}${formatValue(result.value, result.unit)}`)
    .join(' · ');
}

/**
 * One body area: its score and how it has changed, each of its movements with the weakest marked,
 * exercises for it with the weakest movement's first, and a routine that works on it.
 */
export default function AreaScreen() {
  const insets = useSafeAreaInsets();
  const { area } = useLocalSearchParams<{ area: string }>();
  const score = useMobilityScore();
  const history = useTestHistory();
  const ratings = useExerciseRatings();
  const [minutes, setMinutes] = useState(15);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const info = SCORE_AREAS.find((a) => a.id === area);

  if (score === undefined || history === undefined) return <ThemedView style={styles.screen} />;

  if (!info) {
    return (
      <ThemedView style={[styles.screen, styles.notFound]}>
        <ThemedText themeColor="textSecondary">This area doesn&apos;t exist.</ThemedText>
      </ThemedView>
    );
  }

  const areaScore = score?.areas[info.id] ?? null;
  const change = score?.changes?.areas[info.id] ?? null;
  const isFocus = score ? focusAreas(score.areas).includes(info.id) : false;
  const weakestId = score ? focusTests(score.tests, [info.id])[0] : undefined;
  const movements = FLEXIBILITY_TESTS.filter((test) => test.area === info.id);
  const weakest = movements.find((test) => test.id === weakestId);
  const forArea = EXERCISES.filter((exercise) => exercise.areas.includes(info.id));
  const exercises = trainingFirst(forArea, weakestId ? [weakestId] : []).slice(0, EXERCISE_COUNT);
  const points = history
    .filter((test) => test.areas[info.id] !== null)
    .map((test) => ({ id: test.id, date: test.date, score: test.areas[info.id]! }))
    .reverse();
  const selected = points.find((point) => point.id === selectedId) ?? points.at(-1);
  const label = info.label.toLowerCase();

  const start = () =>
    router.navigate({
      pathname: '/workout',
      params: { minutes, routine: 'focus', areas: info.id, tests: weakestId ?? '' },
    });

  return (
    <ThemedView style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}>
        <PageHeader eyebrow={isFocus ? 'Focus area' : 'Body area'} title={info.label} />

        {score === null ? (
          <Card style={styles.card}>
            <ThemedText type="small" themeColor="textSecondary">
              Take a flexibility test to see how your {label} score, and which movement needs the most work.
            </ThemedText>
            <Button title="Take test" variant="secondary" onPress={() => router.navigate('/mobility-test')} />
          </Card>
        ) : (
          <Card style={styles.hero}>
            <ScoreRing score={areaScore} size={104} thickness={10} delayMs={ANIMATION_DELAY_MS} />
            <View style={styles.heroText}>
              <ThemedText type="subtitle">
                {areaScore === null ? 'Not tested yet' : SCORE_BAND_LABELS[scoreBand(areaScore)]}
              </ThemedText>
              {change && <ScoreChangePill change={change} suffix=" since last test" explainable />}
              {weakest && (
                <ThemedText type="small" themeColor="textSecondary">
                  {weakest.name} is holding this score back the most.
                </ThemedText>
              )}
            </View>
          </Card>
        )}

        {points.length > 1 && selected && (
          <Card style={styles.card}>
            <View style={styles.row}>
              <ThemedText type="eyebrow" themeColor="textSecondary" style={styles.grow}>
                {info.label} over time
              </ThemedText>
              <ThemedText type="smallBold">
                {Math.round(selected.score)} · {formatShortDate(selected.date)}
              </ThemedText>
            </View>
            <ScoreHistoryChart
              points={points}
              selectedId={selected.id}
              onSelect={setSelectedId}
              label={`${info.label} score`}
            />
          </Card>
        )}

        {score && (
          <View style={styles.section}>
            <ThemedText type="eyebrow" themeColor="textSecondary" accessibilityRole="header">
              Movements
            </ThemedText>
            <Card style={styles.movements}>
              {movements.map((test) => {
                const testScore = score.tests[test.id];
                return (
                  <View key={test.id} style={styles.movement}>
                    <AreaScoreRow
                      label={test.movement}
                      score={testScore?.score ?? null}
                      tag={test.id === weakestId ? 'Weakest' : undefined}
                    />
                    {testScore && (
                      <ThemedText type="small" themeColor="textSecondary">
                        {readings(testScore)}
                      </ThemedText>
                    )}
                  </View>
                );
              })}
              <PressableScale
                accessibilityRole="button"
                onPress={() => router.navigate({ pathname: '/score-area/[area]', params: { area: info.id } })}
                style={styles.link}>
                <ThemedText type="smallBold" themeColor="tint">
                  See how you compare
                </ThemedText>
              </PressableScale>
            </Card>
          </View>
        )}

        {score && (
          <Card style={styles.card}>
            <View style={styles.cardText}>
              <ThemedText type="subtitle">Work on your {label}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {weakest
                  ? `A focus routine for your ${label}, with extra time on ${weakest.movement.toLowerCase()}.`
                  : `A focus routine for your ${label}.`}
              </ThemedText>
            </View>
            <LengthPicker minutes={minutes} onChange={setMinutes} />
            <Button title={`Start ${minutes} min`} onPress={start} />
          </Card>
        )}

        {exercises.length > 0 && (
          <View style={styles.section}>
            <View style={styles.row}>
              <ThemedText type="eyebrow" themeColor="textSecondary" accessibilityRole="header" style={styles.grow}>
                Exercises for your {label}
              </ThemedText>
              <PressableScale
                accessibilityRole="button"
                accessibilityLabel={`See all ${forArea.length} ${label} exercises`}
                hitSlop={Spacing.two}
                onPress={() => router.navigate({ pathname: '/library', params: { area: info.id } })}>
                <ThemedText type="smallBold" themeColor="tint">
                  See all {forArea.length}
                </ThemedText>
              </PressableScale>
            </View>
            <View style={styles.grid}>
              {exercises.map((exercise) => (
                <ExerciseTile
                  key={exercise.id}
                  exercise={exercise}
                  list={exercises}
                  rating={ratings[exercise.id]}
                  badge={weakest && exercise.trains?.includes(weakest.id) ? weakest.movement : undefined}
                />
              ))}
            </View>
          </View>
        )}
      </ScrollView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  notFound: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.three,
    gap: Spacing.four,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  heroText: {
    flex: 1,
    alignItems: 'flex-start',
    gap: Spacing.one + Spacing.half,
  },
  card: {
    gap: Spacing.three,
  },
  cardText: {
    gap: Spacing.one,
  },
  section: {
    gap: Spacing.two,
  },
  movements: {
    gap: Spacing.three,
  },
  movement: {
    gap: Spacing.half,
  },
  link: {
    alignSelf: 'flex-start',
    paddingVertical: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  grow: {
    flex: 1,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: EXERCISE_GRID_GAP,
    rowGap: Spacing.four,
  },
});
