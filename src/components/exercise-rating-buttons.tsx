import { useSQLiteContext } from 'expo-sqlite';
import { useState, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { setExerciseRating, useExerciseRatings, type ExerciseRating } from '@/db/exercise-ratings';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { isInstructionSeen, markInstructionSeen } from '@/lib/instructions';

import { showDialog } from './dialog';
import { Icon } from './icon';
import { PressableScale } from './pressable-scale';

/** What each rating does, explained the first time it's chosen. */
const RATING_INSTRUCTIONS: Record<ExerciseRating, { title: string; message: string }> = {
  like: { title: 'Liked', message: "It'll come up more often in workouts." },
  dislike: { title: 'Disliked', message: "It won't come up in workouts. Undo it anytime from the Library." },
};

/**
 * Round thumbs up and thumbs down buttons, sized like the header's back button, for liking or
 * disliking an exercise. Each one toggles: pressing the chosen one again clears it, and choosing one
 * clears the other. Saved straight away, for the next workout. The first like and the first dislike
 * each explain what they do in a dialog, which counts as seen once it's closed. A press shows
 * straight away, rather than once the database has saved it and been read back.
 */
export function ExerciseRatingButtons({ exerciseId }: { exerciseId: string }) {
  const db = useSQLiteContext();
  const saved = useExerciseRatings()[exerciseId] ?? null;
  // The rating just pressed, until it's saved and read back. Held while any write is still going,
  // so quick presses don't flash the ones in between.
  const [pressed, setPressed] = useState<{ exerciseId: string; rating: ExerciseRating | null }>();
  const [writing, setWriting] = useState(0);
  const pending =
    pressed?.exerciseId === exerciseId && (writing > 0 || pressed.rating !== saved) ? pressed : undefined;
  if (pressed && !pending) setPressed(undefined);
  const rating = pending ? pending.rating : saved;

  const choose = (chosen: ExerciseRating) => {
    haptic.select();
    const clearing = rating === chosen;
    const next = clearing ? null : chosen;
    setPressed({ exerciseId, rating: next });
    setWriting((count) => count + 1);
    setExerciseRating(db, exerciseId, next)
      .catch((error) => {
        // Back to what's saved, so the button doesn't show a rating that isn't.
        console.error(error);
        setPressed(undefined);
      })
      .finally(() => setWriting((count) => count - 1));
    if (!clearing && !isInstructionSeen(chosen)) {
      showDialog({
        ...RATING_INSTRUCTIONS[chosen],
        cancelLabel: 'Got it',
        onDismiss: () => markInstructionSeen(chosen),
      });
    }
  };

  return (
    <View style={styles.row}>
      <RatingButton
        label="Like this exercise"
        hint="Shows it more often in workouts"
        icon={{ ios: rating === 'like' ? 'hand.thumbsup.fill' : 'hand.thumbsup', android: 'thumb_up' }}
        selected={rating === 'like'}
        onPress={() => choose('like')}
      />
      <RatingButton
        label="Dislike this exercise"
        hint="Leaves it out of workouts"
        icon={{ ios: rating === 'dislike' ? 'hand.thumbsdown.fill' : 'hand.thumbsdown', android: 'thumb_down' }}
        selected={rating === 'dislike'}
        onPress={() => choose('dislike')}
      />
    </View>
  );
}

type RatingButtonProps = {
  label: string;
  hint: string;
  icon: ComponentProps<typeof Icon>['name'];
  selected: boolean;
  onPress: () => void;
};

function RatingButton({ label, hint, icon, selected, onPress }: RatingButtonProps) {
  const theme = useTheme();

  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={hint}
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
