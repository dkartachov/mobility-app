import { useSQLiteContext } from 'expo-sqlite';
import type { ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { setExerciseRating, useExerciseRatings, type ExerciseRating } from '@/db/exercise-ratings';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';

import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

/**
 * Round thumbs up and thumbs down buttons, sized like the header's back button, for liking or
 * disliking an exercise. Each one toggles: pressing the chosen one again clears it, and choosing one
 * clears the other. Saved straight away, for the next workout.
 */
export function ExerciseRatingButtons({ exerciseId }: { exerciseId: string }) {
  const db = useSQLiteContext();
  const rating = useExerciseRatings()?.[exerciseId] ?? null;

  const choose = (chosen: ExerciseRating) => {
    haptic.select();
    setExerciseRating(db, exerciseId, rating === chosen ? null : chosen).catch(console.error);
  };

  return (
    <View style={styles.row}>
      <RatingButton
        label="Like this exercise"
        icon={{ ios: rating === 'like' ? 'hand.thumbsup.fill' : 'hand.thumbsup', android: 'thumb_up' }}
        selected={rating === 'like'}
        onPress={() => choose('like')}
      />
      <RatingButton
        label="Dislike this exercise"
        icon={{ ios: rating === 'dislike' ? 'hand.thumbsdown.fill' : 'hand.thumbsdown', android: 'thumb_down' }}
        selected={rating === 'dislike'}
        onPress={() => choose('dislike')}
      />
    </View>
  );
}

type RatingButtonProps = {
  label: string;
  icon: ComponentProps<typeof Icon>['name'];
  selected: boolean;
  onPress: () => void;
};

function RatingButton({ label, icon, selected, onPress }: RatingButtonProps) {
  const theme = useTheme();

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      hitSlop={Spacing.one}
      pressedScale={0.9}
      onPress={onPress}
      style={[
        styles.button,
        selected
          ? { backgroundColor: theme.tint, borderColor: theme.tint }
          : { backgroundColor: theme.backgroundElement, borderColor: theme.border },
      ]}>
      <Icon name={icon} size={18} color={selected ? 'onTint' : 'text'} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  button: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
