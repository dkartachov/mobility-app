import { useDeferredValue, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { showDialog } from '@/components/dialog';
import { TextField } from '@/components/field';
import { Icon } from '@/components/icon';
import { PageHeader } from '@/components/page-header';
import { Pill } from '@/components/pill';
import { PressableScale } from '@/components/pressable-scale';
import { FlatList } from '@/components/scroll-view';
import { ThemedText } from '@/components/themed-text';
import { Radius, Spacing } from '@/constants/theme';
import { EXERCISES, searchExercises, type Exercise } from '@/data/exercises';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import { isDoneInSets, resetExerciseSets, setExerciseInSets, useSetsPreference } from '@/lib/sets-preference';

/**
 * For the sets setting: which exercises routines do in sets, ticked, and which as one 30-second or
 * 1-minute hold. Every exercise A to Z, with a search, the ones changed from their default marked, and a way
 * back to the defaults. Opened from the Sets screen.
 */
export default function ExerciseSetsScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const { exerciseSets } = useSetsPreference();
  const [query, setQuery] = useState('');
  // The list follows a moment behind, so typing doesn't wait for every row to render.
  const listQuery = useDeferredValue(query);
  const results = searchExercises(listQuery);
  const inSets = EXERCISES.filter((exercise) => isDoneInSets(exercise, exerciseSets)).length;
  const changed = Object.keys(exerciseSets).length > 0;

  const reset = () =>
    showDialog({
      title: 'Reset to defaults?',
      message: 'Every exercise goes back to whether it is done in sets by default.',
      confirm: { label: 'Reset', onPress: resetExerciseSets },
    });

  return (
    <FlatList
      data={results}
      keyExtractor={(exercise) => exercise.id}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + Spacing.four }]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      extraData={exerciseSets}
      ListHeaderComponent={
        <View style={styles.header}>
          <PageHeader
            eyebrow={`${inSets} of ${EXERCISES.length} in sets`}
            eyebrowColor="textSecondary"
            title="Exercises in sets"
          />
          <ThemedText type="small" themeColor="textSecondary">
            Ticked exercises are done in sets. The rest are one hold (30 seconds or 1 minute), per side for two-sided ones.
          </ThemedText>
          <View>
            <TextField
              value={query}
              onChangeText={setQuery}
              placeholder="Search exercises"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
              accessibilityLabel="Search exercises"
              style={styles.search}
            />
            <View style={styles.searchIcon} pointerEvents="none">
              <Icon name={{ ios: 'magnifyingglass', android: 'search' }} color="textSecondary" size={18} />
            </View>
          </View>
          <Button title="Reset to defaults" variant="secondary" disabled={!changed} onPress={reset} />
        </View>
      }
      ListEmptyComponent={
        <ThemedText themeColor="textSecondary" style={styles.empty}>
          No exercises match &quot;{listQuery.trim()}&quot;.
        </ThemedText>
      }
      renderItem={({ item }) => (
        <ExerciseRow
          exercise={item}
          checked={isDoneInSets(item, exerciseSets)}
          changed={item.id in exerciseSets}
        />
      )}
    />
  );
}

function ExerciseRow({ exercise, checked, changed }: { exercise: Exercise; checked: boolean; changed: boolean }) {
  const theme = useTheme();

  return (
    <PressableScale
      accessibilityRole="checkbox"
      accessibilityLabel={exercise.name}
      accessibilityHint={changed ? 'Changed from its default' : undefined}
      accessibilityState={{ checked }}
      pressedScale={0.98}
      onPress={() => {
        haptic.select();
        setExerciseInSets(exercise, !checked);
      }}
      style={[styles.row, { backgroundColor: theme.backgroundElement, borderColor: theme.border }]}>
      <View
        style={[
          styles.checkbox,
          checked ? { backgroundColor: theme.tint, borderColor: theme.tint } : { borderColor: theme.textSecondary },
        ]}>
        {checked && <Icon name={{ ios: 'checkmark', android: 'check' }} size={16} color="onTint" />}
      </View>
      <ThemedText style={styles.name}>{exercise.name}</ThemedText>
      {changed && <Pill label="Changed" tone="accent" size="small" />}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.screen,
    paddingVertical: Spacing.three,
    gap: Spacing.two,
  },
  header: {
    gap: Spacing.three,
    marginBottom: Spacing.one,
  },
  search: {
    paddingLeft: Spacing.five + Spacing.one,
  },
  searchIcon: {
    position: 'absolute',
    left: Spacing.three,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.three,
    paddingHorizontal: Spacing.three,
    borderRadius: Radius.medium,
    borderWidth: StyleSheet.hairlineWidth,
  },
  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: {
    flex: 1,
  },
  empty: {
    textAlign: 'center',
    paddingVertical: Spacing.five,
  },
});
