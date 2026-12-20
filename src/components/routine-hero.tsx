import { Image, type ImageSource } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { css, interpolateColor, useReducedMotion } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Elevation, Radius, Spacing } from '@/constants/theme';
import { SCORE_COLOR_STOPS, SCORE_COLORS } from '@/data/mobility-score';
import { useTheme } from '@/hooks/use-theme';
import { useColorScheme } from '@/lib/theme-preference';

import { Button } from './button';
import { Icon } from './icon';
import { LengthPicker } from './length-picker';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

const COLORS = [...SCORE_COLORS];
const DEFAULT_MINUTES = 15;

type RoutineHeroProps = {
  /** Small label over the photo, e.g. why this routine was picked. */
  tag: string;
  title: string;
  subtitle?: string;
  image: ImageSource;
  /** Opens the routine's own screen. */
  onPress: () => void;
  /** Why this routine, e.g. the weakest movement, with its score, linking to where it comes from. */
  reason?: { text: string; score?: number; accessibilityLabel: string; onPress: () => void };
  /** Starts the routine at the picked length. Without it, `action` takes the place of the length picker. */
  onStart?: (minutes: number) => void;
  action?: { title: string; onPress: () => void };
};

/** The routine recommended for now, at the top of Today: a photo, why it was picked, and a start button. */
export function RoutineHero({ tag, title, subtitle, image, onPress, reason, onStart, action }: RoutineHeroProps) {
  const theme = useTheme();
  const scheme = useColorScheme();
  const reducedMotion = useReducedMotion();
  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);

  return (
    <View style={[styles.card, { backgroundColor: theme.backgroundElement }, Elevation[scheme]]}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${subtitle ?? tag}`}
        onPress={onPress}
        style={styles.photo}>
        {/* Drifts slowly in and out, so the photo feels alive. A CSS animation, which doesn't follow reduce motion by itself. */}
        <Animated.View style={reducedMotion ? StyleSheet.absoluteFill : cssStyles.drift}>
          <Image source={image} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />
        </Animated.View>
        <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="heroScrim" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#000" stopOpacity={0.1} />
              <Stop offset="0.5" stopColor="#000" stopOpacity={0.15} />
              <Stop offset="1" stopColor="#000" stopOpacity={0.7} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#heroScrim)" />
        </Svg>
        <View style={styles.tag}>
          <SymbolView name={{ ios: 'sparkles', android: 'auto_awesome' }} size={12} tintColor="#FFFFFF" />
          <ThemedText type="eyebrow" style={styles.white}>
            {tag}
          </ThemedText>
        </View>
        <View style={styles.photoText}>
          <ThemedText type="title" style={styles.white}>
            {title}
          </ThemedText>
          {subtitle && (
            <ThemedText type="small" style={[styles.white, styles.soft]}>
              {subtitle}
            </ThemedText>
          )}
        </View>
      </PressableScale>

      <View style={styles.body}>
        {reason && (
          <PressableScale
            accessibilityRole="button"
            accessibilityLabel={reason.accessibilityLabel}
            onPress={reason.onPress}
            style={[styles.reason, { backgroundColor: theme.background }]}>
            <Icon name={{ ios: 'scope', android: 'my_location' }} size={16} color="tint" />
            <ThemedText type="small" style={styles.reasonText}>
              {reason.text}
            </ThemedText>
            {reason.score !== undefined && (
              <View
                style={[
                  styles.score,
                  { backgroundColor: interpolateColor(reason.score / 100, SCORE_COLOR_STOPS, COLORS) },
                ]}>
                <ThemedText type="eyebrow" style={styles.scoreText}>
                  {Math.round(reason.score)}
                </ThemedText>
              </View>
            )}
            <Icon name={{ ios: 'chevron.right', android: 'chevron_right' }} color="textSecondary" size={14} />
          </PressableScale>
        )}
        {onStart ? (
          <>
            <LengthPicker minutes={minutes} onChange={setMinutes} />
            <Button title={`Start ${minutes} min`} onPress={() => onStart(minutes)} />
          </>
        ) : (
          action && <Button title={action.title} onPress={action.onPress} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.xl,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  photo: {
    height: 190,
    overflow: 'hidden',
    justifyContent: 'space-between',
    padding: Spacing.threeAndHalf,
  },
  tag: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingHorizontal: Spacing.twoAndHalf,
    paddingVertical: Spacing.one + Spacing.half,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
  },
  photoText: {
    gap: Spacing.half,
  },
  white: {
    color: '#FFFFFF',
  },
  soft: {
    opacity: 0.85,
  },
  body: {
    padding: Spacing.three,
    gap: Spacing.three,
  },
  reason: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.twoAndHalf,
    paddingVertical: Spacing.twoAndHalf,
    borderRadius: Radius.medium,
  },
  reasonText: {
    flex: 1,
  },
  score: {
    minWidth: 30,
    paddingHorizontal: Spacing.one + Spacing.half,
    paddingVertical: Spacing.half,
    borderRadius: Radius.full,
    alignItems: 'center',
  },
  scoreText: {
    color: '#0B1A19',
  },
});

/** Reanimated CSS animations, which React Native's `StyleSheet.create` doesn't type. */
const cssStyles = css.create({
  drift: {
    ...StyleSheet.absoluteFill,
    animationName: {
      from: { transform: [{ scale: 1 }] },
      to: { transform: [{ scale: 1.06 }] },
    },
    animationDuration: '20s',
    animationIterationCount: 'infinite',
    animationDirection: 'alternate',
    animationTimingFunction: 'ease-in-out',
  },
});
