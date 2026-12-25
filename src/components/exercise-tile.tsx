import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Fonts, Radius, Spacing, StudioRadius } from '@/constants/theme';
import { STUDIO_EXERCISE_PHOTOS } from '@/data/exercise-photos-studio';
import type { Exercise } from '@/data/exercises';
import type { ExerciseRating } from '@/db/exercise-ratings';
import { useColorScheme } from '@/lib/theme-preference';
import { useExperimentalUi } from '@/lib/ui-style-preference';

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
 * A liked or disliked exercise shows a thumb beside its tags.
 */
export function ExerciseTile({
  exercise,
  list,
  rating,
  eggs,
  onFindEgg,
}: {
  exercise: Exercise;
  list: readonly Exercise[];
  /** Required, so no list of tiles forgets to show ratings. `undefined` for an unrated exercise. */
  rating: ExerciseRating | undefined;
  eggs?: ReadonlySet<string>;
  onFindEgg?: () => void;
}) {
  const studio = useExperimentalUi();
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
          <ThemedText type="smallBold" numberOfLines={2} style={[styles.name, studio && styles.studioName]}>
            {exercise.name}
          </ThemedText>
          <View style={styles.tags}>
            <ThemedText
              type={studio ? 'mono' : 'small'}
              themeColor="textSecondary"
              numberOfLines={1}
              style={[styles.meta, studio && styles.studioMeta]}>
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
      </View>
    </PressableScale>
  );
}

/** The photo, which turns over like a card to show the easter egg on its back once it's found. */
function TilePhoto({ exercise, found }: { exercise: Exercise; found: boolean }) {
  const scheme = useColorScheme();
  const studio = useExperimentalUi();
  const source = (studio ? STUDIO_EXERCISE_PHOTOS[exercise.id]?.[scheme] : undefined) ?? exercise.photo;
  const photoStyle = studio ? [styles.photo, styles.studioPhoto] : styles.photo;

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

  if (!exercise.easterEgg) return <ExercisePhoto source={source} style={photoStyle} />;

  return (
    <View style={photoStyle}>
      <Animated.View style={[styles.side, front]}>
        <ExercisePhoto source={source} style={photoStyle} />
      </Animated.View>
      <Animated.View style={[styles.side, back]}>
        <ExercisePhoto source={exercise.easterEgg.photo} style={photoStyle} />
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
  studioPhoto: {
    borderRadius: StudioRadius.large,
  },
  side: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backfaceVisibility: 'hidden',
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
  studioName: {
    fontFamily: Fonts.studioDisplay,
    fontSize: 17,
    lineHeight: 21,
    fontWeight: 600,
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
  studioMeta: {
    fontSize: 11,
    lineHeight: 15,
  },
});
