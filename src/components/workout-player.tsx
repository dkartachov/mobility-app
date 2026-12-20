import { useKeepAwake } from 'expo-keep-awake';
import { useEffect, useReducer, useRef, useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  css,
  FadeIn,
  FadeOut,
  useAnimatedProps,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';

import { ExerciseRatingButtons } from '@/components/exercise-rating-buttons';
import { ExercisePhoto } from '@/components/exercise-photo';
import { ExerciseVideo } from '@/components/exercise-video';
import { Icon } from '@/components/icon';
import { InstructionList } from '@/components/instruction-list';
import { Pill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { ReportButton } from '@/components/report-button';
import { ScrollView } from '@/components/scroll-view';
import { BackButton, HEADER_HEIGHT } from '@/components/stack-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { TimeoutOverlay } from '@/components/timeout-overlay';
import { useCountdownProgress } from '@/components/timer-bar';
import { Elevation, Radius, Spacing, type ThemeColor } from '@/constants/theme';
import { scoreAreaLabel } from '@/data/mobility-score';
import { FLEXIBILITY_TESTS } from '@/data/mobility-tests';
import { useTheme } from '@/hooks/use-theme';
import { useWorkoutCues } from '@/hooks/use-workout-cues';
import { getShortTimeouts } from '@/lib/dev-settings';
import { haptic } from '@/lib/haptics';
import { useColorScheme } from '@/lib/theme-preference';
import { TIMEOUT_EXTEND_SECONDS, getTimeoutSeconds } from '@/lib/timeout-preference';
import { SHORT_TIMEOUT_SECONDS, exerciseStarts, formatClock, restsBeforeSet, type WorkoutStep } from '@/lib/workout';
import { createPlayerReducer, msUntilNextChange, stepBufferMs } from '@/lib/workout-player';

/** A hold's last seconds, counted down with a pulse. */
const FINAL_SECONDS = 3;
/** How long a new exercise takes to fade in. */
const CHANGE_MS = 300;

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
  /**
   * Shows the area each exercise works on the video, marking the ones that train a movement in
   * `tests`, e.g. the weakest movements a focus workout is built around.
   */
  target?: { tests: readonly string[] };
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
  celebrate,
  onComplete,
  onBack,
  onReport,
  canRate,
  target,
}: WorkoutPlayerProps) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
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

  // What comes after this step: another side or set of the same exercise is said under the clock,
  // and the next different exercise is shown below the controls.
  const nextStep = steps[state.index + 1] as WorkoutStep | undefined;
  const nextInExercise = nextStep && nextStep.exercise.id === step.exercise.id ? nextStep : undefined;
  const timerNote = finished
    ? ''
    : nextInExercise?.side && nextInExercise.side !== step.side
      ? `Side ${nextInExercise.side} next`
      : nextInExercise?.set
        ? `Set ${nextInExercise.set} next`
        : '';
  const upNext = steps.slice(state.index + 1).find((s) => s.exercise.id !== step.exercise.id);

  // The area the exercise works, and whether it trains one of the movements this workout is for.
  const weakTest = target
    ? FLEXIBILITY_TESTS.find((test) => step.exercise.trains?.includes(test.id) && target.tests.includes(test.id))
    : undefined;
  const targetArea = weakTest?.area ?? step.exercise.areas[0];

  const [showInstructions, setShowInstructions] = useState(false);
  // Pauses while the instructions are open, and carries on when they close if it was running before.
  const pausedForInstructions = useRef(false);
  const openInstructions = () => {
    pausedForInstructions.current = running;
    if (running) dispatch({ type: 'pause' });
    setShowInstructions(true);
  };
  const closeInstructions = () => {
    setShowInstructions(false);
    if (pausedForInstructions.current) dispatch({ type: 'resume' });
    pausedForInstructions.current = false;
  };

  const complete = () => {
    setCompleting(true);
    onComplete();
  };

  return (
    <ThemedView style={styles.screen}>
      {/* In place of the stack header, which this screen hides. */}
      <View style={[styles.topBar, { paddingTop: insets.top }]}>
        <BackButton onPress={onBack} />
        <View style={styles.topActions}>
          {/* Rating doesn't pause: it only changes what later workouts pick. */}
          {canRate && <ExerciseRatingButtons exerciseId={step.exercise.id} />}
          {onReport && (
            <ReportButton
              label="Report a problem with this exercise"
              onPress={() => {
                if (!state.paused && !finished) dispatch({ type: 'pause' });
                onReport(step.exercise);
              }}
            />
          )}
        </View>
      </View>
      <View>
        {/* Fades in each new exercise, rather than snapping to it; another side or set is the same exercise, so it stays. */}
        <Animated.View key={step.exercise.id} entering={FadeIn.duration(CHANGE_MS)}>
          <ExerciseVideo photo={step.exercise.photo} animation={step.exercise.animation} paused={state.paused || onTimeout} />
        </Animated.View>
        {/* Dims slightly while getting ready, so it's clear the hold hasn't started. */}
        <Animated.View pointerEvents="none" style={[cssStyles.dim, { opacity: gettingReady ? 1 : 0 }]} />
        {target && targetArea && (
          <View
            style={[styles.target, { backgroundColor: theme.backgroundElement }]}
            accessible
            accessibilityLabel={
              weakTest
                ? `Works on ${weakTest.movement.toLowerCase()}, your weakest ${scoreAreaLabel(targetArea).toLowerCase()} movement`
                : `Works on your ${scoreAreaLabel(targetArea).toLowerCase()}`
            }>
            <View style={[styles.targetDot, { backgroundColor: weakTest ? theme.trained : theme.tint }]} />
            <ThemedText type="eyebrow">
              {scoreAreaLabel(targetArea)}
              {weakTest ? ' · your weakest' : ''}
            </ThemedText>
            {weakTest && (
              <ThemedText type="eyebrow" themeColor="textSecondary">
                {weakTest.movement}
              </ThemedText>
            )}
          </View>
        )}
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
        <View style={styles.tags}>
          <Pill size="small" label={`Exercise ${exerciseNumber} of ${exerciseCount}`} />
          <Pill size="small" label={step.exercise.active ? 'Active' : 'Passive'} />
          {step.set && <Pill size="small" label={`Set ${step.set} of ${step.sets}`} tone="accent" />}
          {step.side && <Pill size="small" label={`Side ${step.side} of 2`} tone="accent" />}
        </View>
        <Animated.View key={step.exercise.id} entering={FadeIn.duration(CHANGE_MS)} style={styles.name}>
          <ThemedText type="title" accessibilityRole="header" numberOfLines={2} adjustsFontSizeToFit>
            {step.exercise.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {step.exercise.stimulus}
          </ThemedText>
        </Animated.View>
      </View>

      {/* Takes up whatever space is left, so the ring is as big as the phone allows. */}
      <TimerRing
        countdown={countdown}
        color={gettingReady ? 'textSecondary' : 'tint'}
        label={timerLabel}
        note={timerNote}
        clock={formatClock(secondsLeft)}
        clockStyle={clockStyle}
        finalSeconds={finalSeconds}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={styles.controls}>
          <ControlButton
            label="Previous exercise"
            icon={{ ios: 'backward.end.fill', android: 'skip_previous' }}
            disabled={state.index === 0}
            // Steps through sides and sets one at a time, like the next button.
            onPress={() => dispatch({ type: 'goTo', index: state.index - 1 })}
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
              small
              glow={finished}
              finishes
              disabled={completing}
              onPress={complete}
            />
          ) : (
            <ControlButton
              label="Next exercise"
              icon={{ ios: 'forward.end.fill', android: 'skip_next' }}
              onPress={() => dispatch({ type: 'goTo', index: state.index + 1 })}
            />
          )}
        </View>

        <View style={styles.textButtons}>
          <TextButton
            title="Timeout"
            disabled={!running}
            onPress={() =>
              dispatch({
                type: 'startTimeout',
                seconds: getShortTimeouts() ? SHORT_TIMEOUT_SECONDS : getTimeoutSeconds(),
              })
            }
          />
          <TextButton title="Reset timer" onPress={() => dispatch({ type: 'reset' })} />
          <TextButton title="How to do it" onPress={openInstructions} />
        </View>

        {upNext && (
          <View
            accessible
            accessibilityLabel={`Up next, ${upNext.exercise.name}, ${formatClock(upNext.durationSeconds)}`}
            style={[styles.upNext, { backgroundColor: theme.backgroundElement }]}>
            <ExercisePhoto source={upNext.exercise.photo} style={styles.upNextPhoto} />
            <View style={styles.upNextText}>
              <ThemedText type="eyebrow" themeColor="textSecondary">
                Up next
              </ThemedText>
              <ThemedText type="smallBold" numberOfLines={1}>
                {upNext.exercise.name}
              </ThemedText>
            </View>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.upNextTime}>
              {formatClock(upNext.durationSeconds)}
            </ThemedText>
          </View>
        )}
      </View>

      {showInstructions && (
        <InstructionsSheet name={step.exercise.name} instructions={step.exercise.instructions} onClose={closeInstructions} />
      )}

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
  /** The large filled button, e.g. pause. */
  primary?: boolean;
  /** Keeps a primary button at the size of the others beside it. */
  small?: boolean;
  disabled?: boolean;
  /** Pulses a halo around the button to draw attention to it. */
  glow?: boolean;
  /** Completes the workout, so it gets the success haptic instead of a tap. */
  finishes?: boolean;
};

function ControlButton({ label, icon, onPress, primary, small, disabled, glow, finishes }: ControlButtonProps) {
  const theme = useTheme();
  const scheme = useColorScheme();
  // CSS animations don't follow the reduce motion setting themselves, so it gets a still halo instead.
  const reducedMotion = useReducedMotion();
  const large = primary && !small;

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
          large && styles.controlLarge,
          primary
            ? { backgroundColor: theme.tint, boxShadow: `0 8px 20px ${theme.tint}55` }
            : [{ backgroundColor: theme.backgroundElement, borderColor: theme.border }, styles.controlBorder, Elevation[scheme]],
          disabled && styles.disabled,
        ]}>
        <Icon name={icon} size={large ? 32 : 22} color={primary ? 'onTint' : 'text'} />
      </PressableScale>
    </View>
  );
}

/** A quieter action under the controls, so it isn't pressed instead of them. */
function TextButton({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      hitSlop={Spacing.one}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={[styles.textButton, disabled && styles.disabled]}>
      <ThemedText type="smallBold" themeColor="tint">
        {title}
      </ThemedText>
    </PressableScale>
  );
}

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/** The ring's size range: as big as the space left allows, within these. */
const RING_MIN = 120;
const RING_MAX = 216;
const RING_THICKNESS = 10;

type TimerRingProps = {
  countdown: Parameters<typeof useCountdownProgress>[0];
  color: ThemeColor;
  /** Above the clock, e.g. "Get ready". */
  label: string;
  /** Under the clock, e.g. "Side 2 next". */
  note: string;
  clock: string;
  clockStyle: ComponentProps<typeof Animated.View>['style'];
  /** The hold's last seconds, when the clock turns the accent color. */
  finalSeconds: boolean;
};

/** The step's countdown as a ring that empties, with the clock in the middle. Fills the space it's given. */
function TimerRing({ countdown, color, label, note, clock, clockStyle, finalSeconds }: TimerRingProps) {
  const theme = useTheme();
  const [space, setSpace] = useState(0);
  const size = Math.max(RING_MIN, Math.min(RING_MAX, space));
  const radius = (size - RING_THICKNESS) / 2;
  const circumference = 2 * Math.PI * radius;
  const progress = useCountdownProgress(countdown);
  const ringProps = useAnimatedProps(() => ({
    strokeDashoffset: circumference * Math.min(1, Math.max(0, progress.get())),
  }));

  return (
    <View style={styles.ringSpace} onLayout={(event) => setSpace(event.nativeEvent.layout.height - Spacing.two)}>
      <View style={{ width: size, height: size }}>
        <Svg width={size} height={size} style={styles.ringSvg}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={theme.backgroundSelected}
            strokeWidth={RING_THICKNESS}
            fill="none"
          />
          <AnimatedCircle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={theme[color]}
            strokeWidth={RING_THICKNESS}
            strokeLinecap="round"
            strokeDasharray={circumference}
            fill="none"
            animatedProps={ringProps}
          />
        </Svg>
        <View style={styles.ringCenter}>
          {/* Always laid out, so the clock doesn't move when the label comes and goes. */}
          <ThemedText type="eyebrow" themeColor="textSecondary" style={styles.timerLabel}>
            {label}
          </ThemedText>
          <Animated.View style={clockStyle}>
            <ThemedText
              type="stat"
              themeColor={finalSeconds ? 'tint' : 'text'}
              style={[styles.clock, size < 170 && styles.clockSmall]}
              accessibilityLiveRegion="polite">
              {clock}
            </ThemedText>
          </Animated.View>
          <ThemedText type="small" themeColor="textSecondary" style={styles.timerLabel}>
            {note}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

/** The exercise's steps over the player, paused underneath while open. */
function InstructionsSheet({ name, instructions, onClose }: { name: string; instructions: string[]; onClose: () => void }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(150)} style={styles.sheetBackdrop}>
      <View
        accessibilityViewIsModal
        style={[styles.sheet, { backgroundColor: theme.background, paddingBottom: insets.bottom + Spacing.three }]}>
        <View style={styles.sheetHeader}>
          <View style={styles.sheetTitle}>
            <ThemedText type="eyebrow" themeColor="textSecondary">
              How to do it
            </ThemedText>
            <ThemedText type="subtitle" accessibilityRole="header">
              {name}
            </ThemedText>
          </View>
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel="Close instructions"
            hitSlop={Spacing.two}
            onPress={onClose}
            style={[styles.sheetClose, { backgroundColor: theme.backgroundElement }]}>
            <Icon name={{ ios: 'xmark', android: 'close' }} size={18} color="textSecondary" />
          </PressableScale>
        </View>
        <ScrollView contentContainerStyle={styles.sheetContent}>
          <InstructionList instructions={instructions} />
        </ScrollView>
      </View>
    </Animated.View>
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
  target: {
    position: 'absolute',
    left: Spacing.screen,
    bottom: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one + Spacing.half,
    paddingHorizontal: Spacing.twoAndHalf,
    paddingVertical: Spacing.one + Spacing.half,
    borderRadius: Radius.full,
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)',
  },
  targetDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  status: {
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.three,
    gap: Spacing.twoAndHalf,
  },
  name: {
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
    gap: Spacing.one + Spacing.half,
  },
  ringSpace: {
    flex: 1,
    minHeight: RING_MIN + Spacing.two,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringSvg: {
    transform: [{ rotate: '-90deg' }],
  },
  ringCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  timerLabel: {
    height: 18,
  },
  clock: {
    fontSize: 56,
    lineHeight: 62,
    letterSpacing: -1.5,
  },
  clockSmall: {
    fontSize: 40,
    lineHeight: 46,
  },
  controls: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: Spacing.five,
  },
  control: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlLarge: {
    width: 80,
    height: 80,
    borderRadius: 40,
  },
  controlBorder: {
    borderWidth: 1,
  },
  textButtons: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: Spacing.four,
  },
  textButton: {
    minHeight: 36,
    justifyContent: 'center',
  },
  upNext: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.twoAndHalf,
    padding: Spacing.two,
    borderRadius: Radius.large,
  },
  upNextPhoto: {
    width: 56,
    height: 42,
    borderRadius: Radius.medium,
  },
  upNextText: {
    flex: 1,
  },
  upNextTime: {
    paddingRight: Spacing.two,
    fontVariant: ['tabular-nums'],
  },
  sheetBackdrop: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  },
  sheet: {
    maxHeight: '75%',
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    paddingTop: Spacing.four,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
    paddingHorizontal: Spacing.screen,
    paddingBottom: Spacing.three,
  },
  sheetTitle: {
    flex: 1,
    gap: Spacing.half,
  },
  sheetClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetContent: {
    paddingHorizontal: Spacing.screen,
    paddingBottom: Spacing.three,
  },
  disabled: {
    opacity: 0.3,
  },
  stillGlow: {
    ...StyleSheet.absoluteFill,
    borderRadius: 26,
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
    borderRadius: 26,
    animationName: {
      from: { opacity: 0.6, transform: [{ scale: 1 }] },
      to: { opacity: 0, transform: [{ scale: 1.7 }] },
    },
    animationDuration: '1.4s',
    animationIterationCount: 'infinite',
    animationTimingFunction: 'ease-out',
  },
});
