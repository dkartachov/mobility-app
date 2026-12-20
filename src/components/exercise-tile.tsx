import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Fonts, Radius, Spacing } from '@/constants/theme';
import type { Exercise } from '@/data/exercises';
import type { ExerciseRating } from '@/db/exercise-ratings';

import { ExercisePhoto } from './exercise-photo';
import { Icon } from './icon';
import { PressableScale } from './pressable-scale';
import { ThemedText } from './themed-text';

/** A slow, slightly bouncy turn, so the photo flipping over is the reward for holding on. */
const FLIP = { damping: 14, stiffness: 120, mass: 1 } as const;
/** How long the tile has to be held to find an easter egg: longer than a long-press, like a pat. */
const FIND_EGG_MS = 1200;
/** Space between tiles side by side in a grid. */
export const EXERCISE_GRID_GAP = Spacing.three;

/**
 * A tile in a two-column grid: the exercise's photo, with its name and tags under it.
 * Opens the exercise, and lets you swipe on through the rest of the list it was picked from.
 * `eggs` are the exercises whose easter egg has been found: this one's photo is turned over to show
 * it, and the exercise screen shows it in place of the animation. Holding the tile calls `onFindEgg`.
 * A liked or disliked exercise shows a thumb beside its tags. `badge` is a short label over the
 * photo's corner, e.g. the movement the exercise trains.
 */
export function ExerciseTile({
  exercise,
  list,
  rating,
  eggs,
  onFindEgg,
  badge,
}: {
  exercise: Exercise;
  list: readonly Exercise[];
  /** Required, so no list of tiles forgets to show ratings. `undefined` for an unrated exercise. */
  rating: ExerciseRating | undefined;
  eggs?: ReadonlySet<string>;
  onFindEgg?: () => void;
  badge?: string;
}) {
  const tags = [exercise.active ? 'Active' : 'Passive', exercise.twoSided && 'Both sides'].filter(
    (tag): tag is string => Boolean(tag)
  );
  const found = Boolean(exercise.easterEgg && eggs?.has(exercise.id));
  // Half the screen's width inside its padding, so an odd tile out at the end stays half width.
  const { width } = useWindowDimensions();
  const tileWidth = (width - Spacing.screen * 2 - EXERCISE_GRID_GAP) / 2;

  return (
    <PressableScale
      style={{ width: tileWidth }}
      accessibilityRole="button"
      accessibilityValue={rating ? { text: rating === 'like' ? 'Liked' : 'Disliked' } : undefined}
      delayLongPress={FIND_EGG_MS}
      onLongPress={exercise.easterEgg ? onFindEgg : undefined}
      onPress={() =>
        router.navigate({
          pathname: '/exercise/[id]',
          params: {
            id: exercise.id,
            list: list.map((item) => item.id).join(','),
            ...(eggs?.size ? { eggs: [...eggs].join(',') } : {}),
          },
        })
      }>
      <View style={styles.tile}>
        <TilePhoto exercise={exercise} found={found} />
        <View style={styles.text}>
          <ThemedText type="smallBold" numberOfLines={2} style={styles.name}>
            {exercise.name}
          </ThemedText>
          <View style={styles.tags}>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1} style={styles.meta}>
              {tags.join(' · ')}
            </ThemedText>
            {rating && (
              <Icon
                name={
                  rating === 'like'
                    ? { ios: 'hand.thumbsup.fill', android: 'thumb_up' }
                    : { ios: 'hand.thumbsdown.fill', android: 'thumb_down' }
                }
                color={rating === 'like' ? 'tint' : 'textSecondary'}
                size={14}
              />
            )}
          </View>
        </View>
        {/* Last, so screen readers read it after the name; laid over the square photo at the top. */}
        {badge && (
          <View pointerEvents="none" style={[styles.badgeArea, { height: tileWidth }]}>
            <ThemedText type="eyebrow" numberOfLines={1} style={styles.badgeText}>
              {badge}
            </ThemedText>
          </View>
        )}
      </View>
    </PressableScale>
  );
}

/** The photo, which turns over like a card to show the easter egg on its back once it's found. */
function TilePhoto({ exercise, found }: { exercise: Exercise; found: boolean }) {
  const turned = useSharedValue(found ? 1 : 0);
  useEffect(() => {
    turned.set(withSpring(found ? 1 : 0, FLIP));
  }, [found, turned]);
  const front = useAnimatedStyle(() => ({
    transform: [{ perspective: 400 }, { rotateY: `${turned.get() * 180}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    transform: [{ perspective: 400 }, { rotateY: `${turned.get() * 180 - 180}deg` }],
  }));

  if (!exercise.easterEgg) return <ExercisePhoto source={exercise.photo} style={styles.photo} />;

  return (
    <View style={styles.photo}>
      <Animated.View style={[styles.side, front]}>
        <ExercisePhoto source={exercise.photo} style={styles.photo} />
      </Animated.View>
      <Animated.View style={[styles.side, back]}>
        <ExercisePhoto source={exercise.easterEgg.photo} style={styles.photo} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: {
    gap: Spacing.two,
  },
  photo: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: Radius.large,
    borderCurve: 'continuous',
  },
  side: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backfaceVisibility: 'hidden',
  },
  // Light in both themes, since it sits on the photo rather than the background.
  badgeArea: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    justifyContent: 'flex-end',
    alignItems: 'flex-start',
    padding: Spacing.two,
  },
  badgeText: {
    maxWidth: '100%',
    overflow: 'hidden',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    borderRadius: Radius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    color: '#0B1A19',
    fontSize: 11,
    lineHeight: 15,
  },
  text: {
    gap: Spacing.half,
    paddingHorizontal: Spacing.one,
  },
  name: {
    fontFamily: Fonts.display,
    fontSize: 16,
    lineHeight: 20,
  },
  tags: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  meta: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 18,
  },
});
