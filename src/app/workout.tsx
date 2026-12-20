import { Stack, router, useFocusEffect, useLocalSearchParams, useNavigation, usePreventRemove } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeInDown, useSharedValue, withDelay, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Burst } from '@/components/burst';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { showDialog } from '@/components/dialog';
import { IconBadge } from '@/components/icon-badge';
import { MilestoneBar } from '@/components/milestone-bar';
import { promptForReminderIfDue } from '@/components/reminder-prompt';
import { RoutinePrep } from '@/components/routine-prep';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { WorkoutPlayer } from '@/components/workout-player';
import { Spacing } from '@/constants/theme';
import { SCORE_AREAS, type ScoreArea } from '@/data/mobility-score';
import { FLEXIBILITY_TESTS } from '@/data/mobility-tests';
import { getExerciseRatings } from '@/db/exercise-ratings';
import { getTotalSeconds, logSession } from '@/db/sessions';
import { useTheme } from '@/hooks/use-theme';
import { formatDuration } from '@/lib/dates';
import { useCanSendFeedback } from '@/lib/feedback';
import { getFastWorkouts } from '@/lib/dev-settings';
import { milestoneReached } from '@/lib/milestones';
import { countWorkoutForReminderPrompt } from '@/lib/reminder-prompt';
import { getSetsPreference } from '@/lib/sets-preference';
import {
  BUFFER_SECONDS,
  DAILY_MINUTES,
  FAST_BUFFER_SECONDS,
  FAST_STEP_SECONDS,
  buildFocusWorkout,
  buildWindDownWorkout,
  buildWorkout,
  filterExercises,
  type WorkoutStep,
} from '@/lib/workout';
import { getWorkoutFilters } from '@/lib/workout-filters';

/** Exactly on a milestone the bar counts as empty towards the next one, so it stops this far short. */
const JUST_BELOW_SECONDS = 0.001;
/** Leaves the full bar in view for a moment once the celebration has faded away. */
const RETURN_DELAY_MS = 800;
const SUMMARY_BADGE_SIZE = 96;
/** The summary's burst waits for its check mark to zoom in. */
const BURST_DELAY_MS = 250;
const BURST_MS = 900;

function parseMinutes(value: string | undefined) {
  const minutes = Number(value);
  return (DAILY_MINUTES as readonly number[]).includes(minutes) ? minutes : DAILY_MINUTES[0];
}

type Routine = 'daily' | 'focus' | 'wind-down';

const ROUTINE_TITLES: Record<Routine, string> = {
  daily: 'Daily',
  focus: 'Focus',
  'wind-down': 'Wind down',
};

function parseRoutine(value: string | undefined): Routine {
  return value === 'focus' || value === 'wind-down' ? value : 'daily';
}

/** The areas a focus workout targets, in the order given, skipping any that don't exist. */
function parseAreas(value: string | undefined): ScoreArea[] {
  const ids = value?.split(',') ?? [];
  return ids.filter((id): id is ScoreArea => SCORE_AREAS.some((area) => area.id === id));
}

/** The tests a focus workout works on most within its areas, skipping any that don't exist. */
function parseTests(value: string | undefined) {
  const ids = value?.split(',') ?? [];
  return ids.filter((id) => FLEXIBILITY_TESTS.some((test) => test.id === id));
}

export default function WorkoutScreen() {
  const db = useSQLiteContext();
  // Kept from when the screen opened. A second Start tapped before it has slid in navigates to
  // this same screen with new params, but the routine is built once, so the title and the time
  // logged have to stay with the routine that's playing.
  const [params] = useState(
    useLocalSearchParams<{ minutes: string; routine?: Routine; areas?: string; tests?: string }>()
  );
  const totalMinutes = parseMinutes(params.minutes);
  const routine = parseRoutine(params.routine);
  const [weakTests] = useState(() => parseTests(params.tests));
  // Read once: toggling fast mode mid-workout shouldn't change the running workout.
  const [fast] = useState(getFastWorkouts);
  const [setRestSeconds] = useState(() => getSetsPreference().setRestSeconds);
  // Built just after the first frame, so the "Building your routine" screen is up while it runs.
  const [steps, setSteps] = useState<WorkoutStep[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      // Likes and dislikes as they are now: rating an exercise mid-workout only changes later ones.
      const ratings = await getExerciseRatings(db).catch((error) => {
        console.error(error);
        return {};
      });
      if (cancelled) return;
      const { enabled, setSeconds, setCount, exerciseSets } = getSetsPreference();
      const options = { sets: enabled, setSeconds, setCount, exerciseSets };
      const built =
        routine === 'focus'
          ? buildFocusWorkout(totalMinutes, parseAreas(params.areas), parseTests(params.tests), undefined, options, ratings)
          : routine === 'wind-down'
            ? buildWindDownWorkout(totalMinutes, options, ratings)
            : buildWorkout(totalMinutes, filterExercises(getWorkoutFilters()), options, ratings);
      setSteps(fast ? built.map((step) => ({ ...step, durationSeconds: FAST_STEP_SECONDS })) : built);
    });
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Built once, from the params the screen opened with.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Set by the prep screen's Start button.
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const [result, setResult] = useState<{ fromSeconds: number; toSeconds: number }>();
  const [leaving, setLeaving] = useState(false);
  const navigation = useNavigation();
  const onToday = useRef(false);
  const canSendFeedback = useCanSendFeedback();

  // Leaving mid-workout loses it, so confirm first and then go all the way back to the start screen.
  // The summary has nothing to confirm: going back does nothing there, and only its Done button leaves.
  // Before the workout starts there's nothing to lose, so back just returns to picking a length.
  usePreventRemove(startedAt !== null && !leaving, () => {
    if (result) return;
    showDialog({
      title: 'Cancel workout?',
      message: "This workout won't be saved.",
      cancelLabel: 'Keep going',
      confirm: { label: 'Cancel workout', onPress: () => setLeaving(true) },
    });
  });
  // Runs after the re-render that lifts the prevention above, so this navigation isn't blocked.
  // A finished workout lands on Today, where the day's first fills in today's dot. Cancelled ones go
  // back to whichever tab they started from.
  useEffect(() => {
    if (!leaving) return;
    if (onToday.current) router.dismissAll();
    else router.dismissTo('/');
  }, [leaving]);

  // `dismissTo('/')` uncovers the tabs before they switch, so the tab the workout started from shows
  // for a moment. Instead the tab switches underneath as soon as the workout is done, and has the
  // whole summary to get there before Done uncovers it.
  const showTodayUnderneath = () => {
    const tabsKey = navigation.getState()?.routes.find((route) => route.name === '(tabs)')?.state?.key;
    if (!tabsKey) return;
    navigation.dispatch({ type: 'JUMP_TO', payload: { name: 'index' }, target: tabsKey });
    onToday.current = true;
  };

  // Logged as the planned length, even if exercises were skipped.
  const complete = async () => {
    const plannedSeconds = totalMinutes * 60;
    const fromSeconds = await getTotalSeconds(db);
    await logSession(db, { startedAt: startedAt ?? new Date(), durationSeconds: plannedSeconds, routineId: routine });
    countWorkoutForReminderPrompt();
    showTodayUnderneath();
    setResult({ fromSeconds, toSeconds: fromSeconds + plannedSeconds });
  };

  return (
    <>
      <Stack.Screen options={{ title: `${ROUTINE_TITLES[routine]} · ${totalMinutes} min` }} />
      {result ? (
        <WorkoutSummary {...result} onLeave={() => setLeaving(true)} />
      ) : startedAt === null || steps === null ? (
        <RoutinePrep
          title={`${ROUTINE_TITLES[routine]} · ${totalMinutes} min`}
          built={steps !== null}
          onStart={() => setStartedAt(new Date())}
          onBack={() => router.back()}
        />
      ) : (
        <WorkoutPlayer
          steps={steps}
          bufferMs={(fast ? FAST_BUFFER_SECONDS : BUFFER_SECONDS) * 1000}
          setRestBufferMs={(fast ? FAST_BUFFER_SECONDS : setRestSeconds) * 1000}
          completeLabel="Complete workout"
          celebrate
          canRate
          // Every routine's exercises show the area they work; a focus routine's also mark its weakest movements.
          target={{ tests: routine === 'focus' ? weakTests : [] }}
          onComplete={complete}
          onBack={() => router.back()}
          onReport={
            canSendFeedback
              ? (exercise) => router.navigate({
                  pathname: '/feedback',
                  params: { exerciseId: exercise.id, exerciseName: exercise.name },
                })
              : undefined
          }
        />
      )}
    </>
  );
}

type WorkoutSummaryProps = {
  fromSeconds: number;
  toSeconds: number;
  onLeave: () => void;
};

/**
 * Shown after completing: the milestone bar grows by the time just logged. If that reaches a
 * milestone it stops full and opens the celebration, then carries on towards the next one on return.
 */
function WorkoutSummary({ fromSeconds, toSeconds, onLeave }: WorkoutSummaryProps) {
  const db = useSQLiteContext();
  const insets = useSafeAreaInsets();
  const [filled, setFilled] = useState(false);
  const [celebrated, setCelebrated] = useState(false);
  const celebrating = useRef(false);
  const reached = milestoneReached(fromSeconds, toSeconds);
  const stopsAtMilestone = reached !== null && !celebrated;
  const theme = useTheme();

  // Bursts as the check mark lands.
  const burst = useSharedValue(0);
  useEffect(() => {
    burst.set(withDelay(BURST_DELAY_MS, withTiming(1, { duration: BURST_MS, easing: Easing.out(Easing.cubic) })));
  }, [burst]);

  useFocusEffect(
    useCallback(() => {
      if (celebrating.current) setCelebrated(true);
    }, [])
  );

  const onBarFilled = () => {
    if (stopsAtMilestone) {
      celebrating.current = true;
      router.navigate({ pathname: '/milestone-reached', params: { hours: reached } });
    } else {
      setFilled(true);
    }
  };

  // Waits for Done, so nothing interrupts the summary and its milestone.
  const finish = () => {
    onLeave();
    promptForReminderIfDue(db).catch(console.warn);
  };

  return (
    <ThemedView
      style={[styles.summary, { paddingTop: insets.top + Spacing.three, paddingBottom: insets.bottom + Spacing.three }]}>
      {/* No back button (the workout's own is gone with it) or swipe: Done is the way out. */}
      <Stack.Screen options={{ gestureEnabled: false }} />
      <View style={styles.summaryContent}>
        <Animated.View entering={ZoomIn.springify()} style={styles.summaryBadge}>
          <Burst progress={burst} size={SUMMARY_BADGE_SIZE} colors={[theme.tint, theme.trained]} reach={1.1} />
          <IconBadge name={{ ios: 'checkmark', android: 'check' }} size={SUMMARY_BADGE_SIZE} />
        </Animated.View>
        <View style={styles.summaryTitle}>
          <ThemedText type="title" accessibilityRole="header" style={styles.centered}>
            Workout complete
          </ThemedText>
          <ThemedText type="stat" themeColor="tint" style={styles.centered}>
            +{formatDuration(toSeconds - fromSeconds)}
          </ThemedText>
        </View>
        <Card style={styles.summaryBar}>
          <View style={styles.summaryRow}>
            <ThemedText type="small" themeColor="textSecondary" style={styles.summaryLabel}>
              Total mobility time
            </ThemedText>
            <ThemedText type="smallBold">{formatDuration(toSeconds)}</ThemedText>
          </View>
          <MilestoneBar
            totalSeconds={stopsAtMilestone ? reached * 3600 - JUST_BELOW_SECONDS : toSeconds}
            animateFromSeconds={fromSeconds}
            durationMs={2000}
            delayMs={celebrated ? RETURN_DELAY_MS : 300}
            onAnimationEnd={onBarFilled}
          />
        </Card>
      </View>
      <View style={styles.summaryDone}>
        {filled && (
          <Animated.View entering={FadeInDown.springify()}>
            <Button title="Done" onPress={finish} />
          </Animated.View>
        )}
      </View>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  summaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  summaryLabel: {
    flex: 1,
  },
  summary: {
    flex: 1,
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.three,
    justifyContent: 'space-between',
  },
  summaryContent: {
    flex: 1,
    justifyContent: 'center',
    gap: Spacing.four,
  },
  summaryBadge: {
    alignItems: 'center',
  },
  summaryTitle: {
    gap: Spacing.one,
  },
  summaryBar: {
    gap: Spacing.three,
  },
  // Reserves the button's space so the content above doesn't shift when it appears.
  summaryDone: {
    minHeight: 56,
  },
  centered: {
    textAlign: 'center',
  },
});
