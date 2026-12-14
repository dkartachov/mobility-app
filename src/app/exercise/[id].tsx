import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { StyleSheet, Switch, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Card } from '@/components/card';
import { ExerciseRatingButtons } from '@/components/exercise-rating-buttons';
import { ExerciseVideo } from '@/components/exercise-video';
import { IconBadge } from '@/components/icon-badge';
import { InstructionList } from '@/components/instruction-list';
import { PageHeader } from '@/components/page-header';
import { FlatList, ScrollView } from '@/components/scroll-view';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { EXERCISES, getExercise, getExercises, type Exercise } from '@/data/exercises';
import { useTheme } from '@/hooks/use-theme';
import { isDoneInSets, setExerciseInSets, useSetsPreference } from '@/lib/sets-preference';
import { formatTimeoutLength } from '@/lib/timeout-preference';

export default function ExerciseScreen() {
  // `list` is the ids of the exercises it was opened from, in order, to swipe through. Without it,
  // say from a link, it swipes through the whole library.
  // `eggs` are the exercises whose easter egg was found in the library, shown in place of their animation.
  const { id, list, eggs } = useLocalSearchParams<{ id: string; list?: string; eggs?: string }>();
  const [found] = useState(() => new Set(eggs?.split(',')));
  const exercise = getExercise(id);
  const [exercises] = useState(() => {
    const listed = list ? getExercises(list.split(',')) : EXERCISES;
    return exercise && !listed.includes(exercise) ? [exercise] : listed;
  });
  const [index, setIndex] = useState(() => Math.max(0, exercises.findIndex((item) => item.id === id)));
  const { width } = useWindowDimensions();

  if (!exercise) {
    return (
      <ThemedView style={styles.notFound}>
        <Stack.Screen options={{ title: 'Not found' }} />
        <ThemedText themeColor="textSecondary">This exercise doesn&apos;t exist.</ThemedText>
      </ThemedView>
    );
  }

  const current = exercises[index];

  return (
    <ThemedView style={styles.screen}>
      {/* Rates the exercise swiped to, so each page's like and dislike apply to the one on screen. */}
      <Stack.Screen
        options={{ title: current.name, headerRight: () => <ExerciseRatingButtons exerciseId={current.id} /> }}
      />
      <FlatList
        horizontal
        pagingEnabled
        accessibilityLabel="Exercises, swipe to change"
        style={styles.screen}
        data={exercises}
        // Re-renders the pages on a swipe, so the new one starts playing and the old one stops.
        extraData={index}
        keyExtractor={(item) => item.id}
        initialScrollIndex={index}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        // Each page runs its own animation, so only the pages either side are kept ready.
        initialNumToRender={1}
        maxToRenderPerBatch={2}
        windowSize={3}
        onMomentumScrollEnd={(event) => {
          const page = Math.round(event.nativeEvent.contentOffset.x / width);
          if (page === index || !exercises[page]) return;
          setIndex(page);
          // Kept in step, so the screen comes back to the same exercise if it's restored.
          router.setParams({ id: exercises[page].id });
        }}
        renderItem={({ item, index: page }) => (
          <View style={{ width }}>
            <ExercisePage
              exercise={item}
              position={exercises.length > 1 ? `${page + 1} of ${exercises.length}` : undefined}
              showing={page === index}
              egg={found.has(item.id) ? item.easterEgg : undefined}
            />
          </View>
        )}
      />
    </ThemedView>
  );
}

/**
 * One exercise: its video stays in place while the details scroll below it. Only the page on
 * screen plays its animation, from the start each time it's swiped to, and moves its title into
 * the header, so a page swiped away doesn't leave its name up there.
 */
function ExercisePage({
  exercise,
  position,
  showing,
  egg,
}: {
  exercise: Exercise;
  position?: string;
  showing: boolean;
  egg?: Exercise['easterEgg'];
}) {
  return (
    <>
      {egg ? (
        <ExerciseVideo photo={egg.photo} caption={egg.caption} />
      ) : (
        <ExerciseVideo photo={exercise.photo} animation={exercise.animation} playing={showing} />
      )}
      <PageScroll>
        <PageHeader
          eyebrow={[exercise.active ? 'Active' : 'Passive', exercise.twoSided && 'Both sides', position]
            .filter(Boolean)
            .join(' · ')}
          title={exercise.name}
          titleInHeader={showing}
        />
        <OverviewCard exercise={exercise} />
        <SetsCard exercise={exercise} />
      </PageScroll>
    </>
  );
}

function PageScroll({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + Spacing.four }]}>
      {children}
    </ScrollView>
  );
}

function OverviewCard({ exercise }: { exercise: Exercise }) {
  return (
    <>
      <Card style={styles.stimulus}>
        <IconBadge name={{ ios: 'scope', android: 'target' }} />
        <View style={styles.stimulusText}>
          <ThemedText type="eyebrow" themeColor="textSecondary" accessibilityRole="header">
            Stimulus
          </ThemedText>
          <ThemedText>{exercise.stimulus}</ThemedText>
        </View>
      </Card>

      <Card style={styles.card}>
        <ThemedText type="subtitle" accessibilityRole="header">
          Instructions
        </ThemedText>
        <InstructionList instructions={exercise.instructions} />
      </Card>
    </>
  );
}

/**
 * With the experimental sets setting on, whether routines do the exercise in sets, and what that
 * comes to. Hidden with it off.
 */
function SetsCard({ exercise }: { exercise: Exercise }) {
  const theme = useTheme();
  const { enabled, setCount, setSeconds, exerciseSets } = useSetsPreference();
  if (!enabled) return null;

  const inSets = isDoneInSets(exercise, exerciseSets);
  const perSide = exercise.twoSided ? ' per side' : '';
  const description = inSets
    ? `${setCount} sets of ${formatTimeoutLength(setSeconds)}${perSide} in routines`
    : `One 1-minute hold${perSide} in routines`;

  return (
    <Card style={styles.sets}>
      <IconBadge name={{ ios: 'repeat', android: 'repeat' }} />
      <View style={styles.stimulusText}>
        <ThemedText type="smallBold">Do in sets</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">
          {description}
        </ThemedText>
      </View>
      <Switch
        value={inSets}
        onValueChange={(value) => setExerciseInSets(exercise, value)}
        trackColor={{ true: theme.tint, false: theme.backgroundSelected }}
        accessibilityLabel={`Do ${exercise.name} in sets`}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  page: {
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.three,
    gap: Spacing.three,
  },
  stimulus: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.three,
  },
  sets: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  stimulusText: {
    flex: 1,
    gap: Spacing.half,
  },
  card: {
    gap: Spacing.three,
  },
});
