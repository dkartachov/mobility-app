import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useReducer, useRef, useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  css,
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExerciseRatingButtons } from '@/components/exercise-rating-buttons';
import { ExerciseVideo } from '@/components/exercise-video';
import { Icon } from '@/components/icon';
import { InstructionList } from '@/components/instruction-list';
import { Pager, SWIPE_FOR_INSTRUCTIONS } from '@/components/pager';
import { Pill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { ReportButton } from '@/components/report-button';
import { ScrollView } from '@/components/scroll-view';
import { BackButton, HEADER_HEIGHT } from '@/components/stack-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TimeoutOverlay } from '@/components/timeout-overlay';
import { TimerBar, useCountdownProgress } from '@/components/timer-bar';
import { Fonts, Radius, Spacing, StudioRadius } from '@/constants/theme';
import { CHILL_CLIPS_3D } from '@/data/clips-3d';
import { useElevation, useTheme } from '@/hooks/use-theme';
import { useWorkoutCues } from '@/hooks/use-workout-cues';
import { getShortTimeouts } from '@/lib/dev-settings';
import { haptic } from '@/lib/haptics';
import { TIMEOUT_EXTEND_SECONDS, getTimeoutSeconds } from '@/lib/timeout-preference';
import { useExperimentalUi } from '@/lib/ui-style-preference';
import { SHORT_TIMEOUT_SECONDS, exerciseStarts, formatClock, restsBeforeSet, type WorkoutStep } from '@/lib/workout';
import { createPlayerReducer, msUntilNextChange, stepBufferMs } from '@/lib/workout-player';

/** A hold's last seconds, counted down with a pulse. */
const FINAL_SECONDS = 3;
/** How long a new exercise takes to fade in. */
const CHANGE_MS = 300;

function randomChillIndex() {
  return Math.floor(Math.random() * CHILL_CLIPS_3D.length);
}

type WorkoutPlayerProps = {
  steps: WorkoutStep[];
  /** Get-ready countdown before each exercise. */
  bufferMs: number;
  /** Get-ready countdown before switching sides or starting another set, `bufferMs` when not set. */
  sideSwitchBufferMs?: number;
  /** Rest before another set of a one-sided exercise, `sideSwitchBufferMs` when not set. */
  setRestBufferMs?: number;
  /** Accessibility label of the button on the last exercise that finishes. */
  completeLabel: string;
  /** Heading shown once the last timer runs out. */
  finishedTitle?: string;
  /** Short prompt under `finishedTitle` telling the user what the checkmark does. */
  finishedMessage?: string;
  /** Finishing is an achievement worth a flourish, rather than the ding that ends every other hold. */
  celebrate?: boolean;
  /** Called once, when the finish button is pressed. */
  onComplete: () => void;
  /** The back button. Confirming that leaving loses progress is up to the screen. */
  onBack: () => void;
  /**
   * Shows a report button for the exercise on screen, which pauses the workout first. Left out
   * where feedback can't be sent, like a phone used offline.
   */
  onReport?: (exercise: WorkoutStep['exercise']) => void;
  /**
   * Shows like and dislike buttons for the exercise on screen. Left out where the exercises are
   * fixed rather than picked for you, like the flexibility test's warm-up.
   */
  canRate?: boolean;
};

/**
 * Plays timed steps one after another, each with a get-ready countdown, sound and voice cues,
 * timeouts and skipping. What finishing and leaving do is up to the screen it's on.
 */
export function WorkoutPlayer({
  steps,
  bufferMs,
  sideSwitchBufferMs = bufferMs,
  setRestBufferMs = sideSwitchBufferMs,
  completeLabel,
  finishedTitle = 'All done',
  finishedMessage = 'Tap the checkmark to finish.',
  celebrate,
  onComplete,
  onBack,
  onReport,
  canRate,
}: WorkoutPlayerProps) {
  const insets = useSafeAreaInsets();
  const studio = useExperimentalUi();
  const [reducer] = useState(() => createPlayerReducer(steps, bufferMs, sideSwitchBufferMs, setRestBufferMs));
  const [starts] = useState(() => exerciseStarts(steps));
  const [state, dispatch] = useReducer(reducer, {
    index: 0,
    phase: 'buffer',
    remainingMs: stepBufferMs(steps[0], bufferMs, sideSwitchBufferMs, setRestBufferMs),
    paused: false,
    countdown: 0,
  });
  const [completing, setCompleting] = useState(false);
  // Picked ahead of time for the first finish, and re-rolled when leaving the finished screen so
  // returning to it gets a fresh pose without an impure call during render.
  const [chillIndex, setChillIndex] = useState(randomChillIndex);
  useWorkoutCues(state.cue, {
    celebrate,
    countdown: state.phase === 'buffer' && !state.paused && state.timeoutMs === undefined ? state.countdown : undefined,
  });
  // A locked screen would background the app, pausing the cues mid-workout.
  useKeepAwake();

  const onTimeout = state.timeoutMs !== undefined;
  const running = !state.paused && state.phase !== 'finished' && !completing && !onTimeout;
  const ticking = running || onTimeout;
  // When the timer last ran, while it's running. Kept across the wake-ups below, which each state change reschedules.
  const lastTickAt = useRef<number | undefined>(undefined);
  // The clock on screen: the step's countdown, or a timeout's.
  const clock = `${state.countdown}:${onTimeout}`;
  const timedClock = useRef(clock);
  useEffect(() => {
    if (!ticking) {
      lastTickAt.current = undefined;
      return;
    }
    // A new clock (skipping, starting over, the next step, a timeout starting or ending) starts timing
    // from now, so it doesn't lose the time since the last wake-up.
    if (lastTickAt.current === undefined || clock !== timedClock.current) lastTickAt.current = Date.now();
    timedClock.current = clock;
    // Wake when the number next changes or a sound is due, not every so often, so they land on time.
    // Counted from the last wake-up, since a tap in between (adding time to a timeout) reschedules it.
    const delay = Math.max(0, msUntilNextChange(state) - (Date.now() - lastTickAt.current));
    const id = setTimeout(() => {
      // Measure real elapsed time rather than trusting the timeout, which runs late and stops in the background.
      const now = Date.now();
      dispatch({ type: 'tick', deltaMs: now - (lastTickAt.current ?? now) });
      lastTickAt.current = now;
    }, delay);
    return () => clearTimeout(id);
  }, [ticking, state, clock]);

  const step = steps[state.index];
  // An exercise's sets and sides span several steps but count as one exercise.
  const exerciseCount = starts.length;
  const exerciseNumber = starts.filter((start) => start <= state.index).length;
  const exerciseStart = starts[exerciseNumber - 1];
  const exerciseEnd = starts[exerciseNumber] ?? steps.length;
  const isLast = state.index === steps.length - 1;
  const finished = state.phase === 'finished';
  const phaseTotalMs =
    state.phase === 'buffer' ? stepBufferMs(step, bufferMs, sideSwitchBufferMs, setRestBufferMs) : step.durationSeconds * 1000;
  const gettingReady = state.phase === 'buffer';
  // Between sets of a one-sided exercise you're resting, not getting into a new position.
  const resting = gettingReady && restsBeforeSet(step);
  const timerLabel = finished ? 'Done' : state.paused ? 'Paused' : resting ? 'Rest' : gettingReady ? 'Get ready' : '';
  const countdown = { totalMs: phaseTotalMs, remainingMs: state.remainingMs, running, countdown: state.countdown };
  // An exercise's progress segment fills an equal part per set and side.
  const stepsInExercise = exerciseEnd - exerciseStart;
  const stepInExercise = state.index - exerciseStart;
  const segmentSpan: [number, number] = [stepInExercise / stepsInExercise, (stepInExercise + 1) / stepsInExercise];

  // The last seconds of a hold count down with a pulse of the clock and a tick.
  const secondsLeft = Math.ceil(state.remainingMs / 1000);
  const finalSeconds = state.phase === 'active' && running && secondsLeft > 0 && secondsLeft <= FINAL_SECONDS;
  const clockScale = useSharedValue(1);
  useEffect(() => {
    if (!finalSeconds) return;
    haptic.select();
    clockScale.set(withSequence(withTiming(1.12, { duration: 120 }), withSpring(1, { damping: 12, stiffness: 220 })));
  }, [finalSeconds, secondsLeft, clockScale]);
  const clockStyle = useAnimatedStyle(() => ({ transform: [{ scale: clockScale.get() }] }));

  const complete = () => {
    setCompleting(true);
    onComplete();
  };

  const finishedStatus = exerciseCount === 1 ? '1 exercise done' : `All ${exerciseCount} exercises done`;

  return (
    <ThemedView style={styles.screen}>
      {/* In place of the stack header, which this screen hides. */}
      <View style={[styles.topBar, { paddingTop: insets.top }]}>
        <BackButton onPress={onBack} />
        {!finished && (
          <View style={styles.topActions}>
            {/* Rating doesn't pause: it only changes what later workouts pick. */}
            {canRate && <ExerciseRatingButtons exerciseId={step.exercise.id} />}
            {onReport && (
              <ReportButton
                label="Report a problem with this exercise"
                onPress={() => {
                  if (!state.paused) dispatch({ type: 'pause' });
                  onReport(step.exercise);
                }}
              />
            )}
          </View>
        )}
      </View>
      <View>
        {/* Fades in each new exercise, rather than snapping to it; another side or set is the same exercise, so it stays. */}
        <Animated.View key={finished ? `finished-${chillIndex}` : step.exercise.id} entering={FadeIn.duration(CHANGE_MS)}>
          {finished ? (
            <ExerciseVideo animation={CHILL_CLIPS_3D[chillIndex]} />
          ) : (
            <ExerciseVideo photo={step.exercise.photo} animation={step.exercise.animation} paused={state.paused || onTimeout} />
          )}
        </Animated.View>
        {/* Dims slightly while getting ready, so it's clear the hold hasn't started. */}
        <Animated.View pointerEvents="none" style={[cssStyles.dim, { opacity: gettingReady ? 1 : 0 }]} />
      </View>

      <View style={styles.status}>
        <WorkoutProgress
          count={exerciseCount}
          current={exerciseNumber}
          finished={finished}
          countdown={countdown}
          filling={state.phase === 'active'}
          span={segmentSpan}
        />
        {finished ? (
          studio ? (
            <View style={styles.metaRow}>
              <ThemedText type="mono" themeColor="textSecondary">
                {finishedStatus}
              </ThemedText>
            </View>
          ) : (
            <View style={styles.tags}>
              <Pill label={finishedStatus} />
            </View>
          )
        ) : studio ? (
          <View style={styles.metaRow}>
            <ThemedText type="mono" themeColor="textSecondary">
              {`Exercise ${exerciseNumber} of ${exerciseCount}`}
            </ThemedText>
            <ThemedText type="mono" themeColor="textSecondary">
              ·
            </ThemedText>
            <ThemedText type="mono" themeColor="textSecondary">
              {step.exercise.active ? 'Active' : 'Passive'}
            </ThemedText>
            {step.set && (
              <>
                <ThemedText type="mono" themeColor="textSecondary">
                  ·
                </ThemedText>
                <ThemedText type="mono" themeColor="tint">
                  {`Set ${step.set} of ${step.sets}`}
                </ThemedText>
              </>
            )}
            {step.side && (
              <>
                <ThemedText type="mono" themeColor="textSecondary">
                  ·
                </ThemedText>
                <ThemedText type="mono" themeColor="tint">
                  {`Side ${step.side} of 2`}
                </ThemedText>
              </>
            )}
          </View>
        ) : (
          <View style={styles.tags}>
            <Pill label={`Exercise ${exerciseNumber} of ${exerciseCount}`} />
            <Pill label={step.exercise.active ? 'Active' : 'Passive'} />
            {step.set && <Pill label={`Set ${step.set} of ${step.sets}`} tone="accent" />}
            {step.side && <Pill label={`Side ${step.side} of 2`} tone="accent" />}
          </View>
        )}
      </View>

      {/* Takes up whatever space is left, so long names or instructions scroll instead of moving the timer. */}
      {finished ? (
        <ScrollView style={styles.finishedBody} contentContainerStyle={styles.page}>
          <Animated.View entering={FadeIn.duration(CHANGE_MS)} style={styles.pageContent}>
            <ThemedText type="title" accessibilityRole="header">
              {finishedTitle}
            </ThemedText>
            <ThemedText themeColor="textSecondary">{finishedMessage}</ThemedText>
          </Animated.View>
        </ScrollView>
      ) : (
        <Pager hint={SWIPE_FOR_INSTRUCTIONS}>
          <ScrollView key={state.index} contentContainerStyle={styles.page}>
            <Animated.View entering={FadeIn.duration(CHANGE_MS)} style={styles.pageContent}>
              <ThemedText type="title" accessibilityRole="header">
                {step.exercise.name}
              </ThemedText>
              <View style={styles.stimulus}>
                <ThemedText type="eyebrow" themeColor="textSecondary">
                  Stimulus
                </ThemedText>
                <ThemedText>{step.exercise.stimulus}</ThemedText>
              </View>
            </Animated.View>
          </ScrollView>
          <ScrollView key={state.index} contentContainerStyle={styles.page}>
            <Animated.View entering={FadeIn.duration(CHANGE_MS)} style={styles.pageContent}>
              <InstructionList instructions={step.exercise.instructions} />
            </Animated.View>
          </ScrollView>
        </Pager>
      )}

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={styles.timer}>
          {/* Always laid out, so the clock doesn't move when the label comes and goes. */}
          <ThemedText type="eyebrow" themeColor="textSecondary" style={styles.timerLabel}>
            {timerLabel}
          </ThemedText>
          <View style={styles.clockRow}>
            <Animated.View style={clockStyle}>
              <ThemedText
                type="stat"
                themeColor={finalSeconds ? 'tint' : 'text'}
                style={studio ? styles.studioClock : styles.clock}
                accessibilityLiveRegion="polite">
                {formatClock(secondsLeft)}
              </ThemedText>
            </Animated.View>
            <TimeoutButton
              disabled={!running}
              onPress={() =>
                dispatch({
                  type: 'startTimeout',
                  seconds: getShortTimeouts() ? SHORT_TIMEOUT_SECONDS : getTimeoutSeconds(),
                })
              }
            />
          </View>
          <View style={styles.progress}>
            <TimerBar
              totalMs={phaseTotalMs}
              remainingMs={state.remainingMs}
              running={running}
              countdown={state.countdown}
              color={gettingReady ? 'textSecondary' : 'tint'}
            />
          </View>
        </View>

        <View style={styles.controls}>
          <ControlButton
            label="Previous exercise"
            icon={{ ios: 'chevron.left', android: 'chevron_left' }}
            disabled={!finished && state.index === 0}
            // The finished screen acts like an extra step after the last exercise, so Previous returns to it.
            onPress={() => {
              if (finished) {
                dispatch({ type: 'goTo', index: state.index });
                setChillIndex(randomChillIndex());
              } else {
                dispatch({ type: 'goTo', index: state.index - 1 });
              }
            }}
          />
          <ControlButton
            label="Reset timer"
            icon={{ ios: 'arrow.counterclockwise', android: 'restart_alt' }}
            disabled={finished}
            onPress={() => dispatch({ type: 'reset' })}
          />
          <ControlButton
            label={state.paused ? 'Resume' : 'Pause'}
            icon={state.paused ? { ios: 'play.fill', android: 'play_arrow' } : { ios: 'pause.fill', android: 'pause' }}
            primary
            disabled={finished}
            onPress={() => dispatch({ type: state.paused ? 'resume' : 'pause' })}
          />
          {isLast ? (
            <ControlButton
              label={completeLabel}
              icon={{ ios: 'checkmark', android: 'check' }}
              primary
              glow={finished}
              finishes
              disabled={completing}
              onPress={complete}
            />
          ) : (
            <ControlButton
              label="Next exercise"
              icon={{ ios: 'chevron.right', android: 'chevron_right' }}
              onPress={() => dispatch({ type: 'goTo', index: state.index + 1 })}
            />
          )}
        </View>
      </View>

      {state.timeoutMs !== undefined && (
        <TimeoutOverlay
          remainingMs={state.timeoutMs}
          onExtend={() => dispatch({ type: 'extendTimeout', seconds: TIMEOUT_EXTEND_SECONDS })}
          onResume={() => dispatch({ type: 'endTimeout' })}
        />
      )}
    </ThemedView>
  );
}

type ControlButtonProps = {
  label: string;
  icon: ComponentProps<typeof Icon>['name'];
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  /** Pulses a halo around the button to draw attention to it. */
  glow?: boolean;
  /** Completes the workout, so it gets the success haptic instead of a tap. */
  finishes?: boolean;
};

function ControlButton({ label, icon, onPress, primary, disabled, glow, finishes }: ControlButtonProps) {
  const theme = useTheme();
  const elevation = useElevation();
  const studio = useExperimentalUi();
  // CSS animations don't follow the reduce motion setting themselves, so it gets a still halo instead.
  const reducedMotion = useReducedMotion();

  return (
    <View>
      {glow && (
        <Animated.View
          style={[reducedMotion ? styles.stillGlow : cssStyles.glow, { backgroundColor: theme.tint }]}
        />
      )}
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        pressedScale={0.9}
        onPress={() => {
          if (finishes) haptic.success();
          else haptic.tap();
          onPress();
        }}
        style={[
          styles.control,
          primary
            ? studio
              ? { backgroundColor: theme.tint }
              : { backgroundColor: theme.tint, boxShadow: `0 6px 16px ${theme.tint}55` }
            : [{ backgroundColor: theme.backgroundElement }, elevation],
          disabled && styles.disabled,
        ]}>
        <Icon name={icon} size={26} color={primary ? 'onTint' : 'text'} />
      </PressableScale>
    </View>
  );
}

/** Sits beside the clock, so it doesn't crowd the row of controls or get pressed instead of them. */
function TimeoutButton({ onPress, disabled }: { onPress: () => void; disabled: boolean }) {
  const theme = useTheme();
  const elevation = useElevation();
  const studio = useExperimentalUi();

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[
        styles.timeoutButton,
        studio && styles.studioTimeoutButton,
        { backgroundColor: theme.backgroundElement },
        elevation,
        disabled && styles.disabled,
      ]}>
      <ThemedText type={studio ? 'mono' : 'smallBold'}>Timeout</ThemedText>
    </PressableScale>
  );
}

type WorkoutProgressProps = {
  count: number;
  current: number;
  finished: boolean;
  /** The step's countdown, which the current segment fills along with. */
  countdown: Parameters<typeof useCountdownProgress>[0];
  /** Whether the hold is on; the get-ready countdown doesn't fill anything. */
  filling: boolean;
  /** The part of the current segment this step fills, e.g. its second half for side 2 of a single set. */
  span: [number, number];
};

/** One segment per exercise: done ones filled, the current one filling as its hold runs. */
function WorkoutProgress({ count, current, finished, countdown, filling, span }: WorkoutProgressProps) {
  const theme = useTheme();

  return (
    <View style={styles.segments} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => {
        const done = finished || i + 1 < current;
        const active = !finished && i + 1 === current;
        return (
          <View
            key={i}
            style={[styles.segment, { backgroundColor: done ? theme.tint : theme.backgroundSelected }]}>
            {active && <SegmentFill countdown={countdown} filling={filling} span={span} />}
          </View>
        );
      })}
    </View>
  );
}

function SegmentFill({ countdown, filling, span: [from, to] }: Pick<WorkoutProgressProps, 'countdown' | 'filling' | 'span'>) {
  const theme = useTheme();
  const progress = useCountdownProgress(countdown);
  const fillStyle = useAnimatedStyle(() => {
    const fraction = from + (to - from) * (filling ? Math.min(1, Math.max(0, progress.get())) : 0);
    return { width: `${fraction * 100}%` };
  });

  return <Animated.View style={[styles.segmentFill, { backgroundColor: theme.tint }, fillStyle]} />;
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: HEADER_HEIGHT,
    paddingHorizontal: Spacing.screen,
  },
  topActions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  status: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  finishedBody: {
    flex: 1,
  },
  page: {
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.three,
    gap: Spacing.three,
  },
  stimulus: {
    gap: Spacing.half,
  },
  footer: {
    paddingHorizontal: Spacing.screen,
    gap: Spacing.three,
  },
  segments: {
    flexDirection: 'row',
    gap: Spacing.one,
  },
  segment: {
    flex: 1,
    height: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  segmentFill: {
    height: '100%',
  },
  tags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.one + Spacing.half,
  },
  pageContent: {
    gap: Spacing.three,
  },
  timer: {
    alignItems: 'center',
    gap: Spacing.two,
  },
  timerLabel: {
    height: 16,
    marginBottom: -Spacing.two,
  },
  clockRow: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clock: {
    fontSize: 64,
    lineHeight: 72,
    letterSpacing: -2,
  },
  studioClock: {
    fontFamily: Fonts.mono,
    fontSize: 56,
    lineHeight: 64,
    fontWeight: 500,
    letterSpacing: -1.5,
  },
  timeoutButton: {
    position: 'absolute',
    right: 0,
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: Spacing.twoAndHalf,
    borderRadius: Radius.full,
  },
  studioTimeoutButton: {
    minHeight: 40,
    borderRadius: StudioRadius.small,
    borderCurve: 'continuous',
  },
  progress: {
    alignSelf: 'stretch',
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  control: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: {
    opacity: 0.3,
  },
  stillGlow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 32,
    opacity: 0.3,
    transform: [{ scale: 1.3 }],
  },
});

/** Reanimated CSS animations, which React Native's `StyleSheet.create` doesn't type. */
const cssStyles = css.create({
  dim: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    transitionProperty: 'opacity',
    transitionDuration: 300,
  },
  glow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 32,
    animationName: {
      from: { opacity: 0.6, transform: [{ scale: 1 }] },
      to: { opacity: 0, transform: [{ scale: 1.7 }] },
    },
    animationDuration: '1.4s',
    animationIterationCount: 'infinite',
    animationTimingFunction: 'ease-out',
  },
});
