import { useLocalSearchParams, useNavigation } from 'expo-router';
import { useDeferredValue, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/button';
import { Chip } from '@/components/chip';
import { EXERCISE_GRID_GAP, ExerciseTile } from '@/components/exercise-tile';
import { TextField } from '@/components/field';
import { Icon } from '@/components/icon';
import { PageHeader } from '@/components/page-header';
import { PressableScale } from '@/components/pressable-scale';
import { FlatList, ScrollView } from '@/components/scroll-view';
import { ThemedText } from '@/components/themed-text';
import { BottomTabInset, Radius, Spacing } from '@/constants/theme';
import {
  EQUIPMENT,
  EQUIPMENT_LABELS,
  EXERCISE_TYPE_LABELS,
  EXERCISE_TYPES,
  EXERCISES,
  POSITION_LABELS,
  POSITIONS,
  searchExercises,
  type Exercise,
} from '@/data/exercises';
import { focusTests, SCORE_AREAS, type ScoreArea } from '@/data/mobility-score';
import { FLEXIBILITY_TESTS } from '@/data/mobility-tests';
import { useExerciseRatings } from '@/db/exercise-ratings';
import { useMobilityScore } from '@/db/mobility-tests';
import { useSoundEffect } from '@/hooks/use-sound-effect';
import { useTheme } from '@/hooks/use-theme';
import { haptic } from '@/lib/haptics';
import {
  filterLibrary,
  moreFilterCount,
  NO_LIBRARY_FILTERS,
  RATING_FILTER_LABELS,
  toggleLibraryFilter,
  trainingFirst,
  type LibraryFilters,
} from '@/lib/library-filters';

/** The filters kept behind the filters button, grouped by what they filter. */
const MORE_FILTER_CHIPS = [
  ...POSITIONS.map((value) => ({ group: 'positions' as const, value, label: POSITION_LABELS[value] })),
  ...EQUIPMENT.map((value) => ({ group: 'equipment' as const, value, label: EQUIPMENT_LABELS[value] })),
  ...EXERCISE_TYPES.map((value) => ({ group: 'types' as const, value, label: EXERCISE_TYPE_LABELS[value] })),
  ...(['like', 'dislike'] as const).map((value) => ({ group: 'ratings' as const, value, label: RATING_FILTER_LABELS[value] })),
];

const isScoreArea = (value: string | undefined): value is ScoreArea => SCORE_AREAS.some(({ id }) => id === value);

/**
 * The test an exercise trains, for the badge on its photo: one in the selected areas if there are
 * any. Named by its movement when an area is selected, which says the rest, and in full otherwise.
 */
function trainsLabel(exercise: Exercise, areas: readonly ScoreArea[]) {
  const tests = (exercise.trains ?? []).flatMap((id) => FLEXIBILITY_TESTS.filter((test) => test.id === id));
  const test = tests.find((t) => areas.includes(t.area)) ?? (areas.length === 0 ? tests[0] : undefined);
  if (!test) return undefined;
  return areas.length > 0 ? test.movement : test.name;
}

/**
 * Every exercise, with search, a row of body areas and more filters behind a button. With an area
 * selected and a test taken, the exercises for that area's weakest movement come first. Opened
 * with an `area` param, e.g. from an area's screen, it starts on that area.
 */
export default function LibraryScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ area?: string }>();
  const navigation = useNavigation();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<LibraryFilters>(() =>
    isScoreArea(params.area) ? { ...NO_LIBRARY_FILTERS, areas: [params.area] } : NO_LIBRARY_FILTERS
  );
  const [showMore, setShowMore] = useState(false);
  const ratings = useExerciseRatings();
  const score = useMobilityScore();

  // The tab stays mounted, so a later link to another area has to move it there too. The param is
  // cleared once used, so coming back to the tab doesn't undo filters changed since.
  const [linkedArea, setLinkedArea] = useState(params.area);
  if (params.area !== linkedArea) {
    setLinkedArea(params.area);
    const area = params.area;
    if (isScoreArea(area)) setFilters((current) => ({ ...current, areas: [area] }));
  }
  useEffect(() => {
    // This screen's own navigation, which unlike the imperative router is there from the first render.
    if (params.area !== undefined) navigation.setParams({ area: undefined } as never);
  }, [params.area, navigation]);

  // Easter eggs found by holding a tile. They're only kept while the library is open, so they're
  // gone again next time.
  const [eggs, setEggs] = useState<ReadonlySet<string>>(new Set());
  const bark = useSoundEffect(require('@/assets/sounds/charlie-bark.wav'));
  const toggleEgg = (id: string) => {
    if (eggs.has(id)) haptic.tap();
    else {
      haptic.success();
      bark.play();
    }
    setEggs((found) => {
      const next = new Set(found);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  };

  // The list follows a moment behind, so the chips and search field respond straight away instead
  // of waiting for every tile to render; otherwise a chip's fade stalls until the list is done.
  const listQuery = useDeferredValue(query);
  const listFilters = useDeferredValue(filters);
  const searching = listQuery.trim() !== '';
  const weakest = score && listFilters.areas.length > 0 ? focusTests(score.tests, listFilters.areas) : [];
  const results = trainingFirst(filterLibrary(searchExercises(listQuery), listFilters, ratings), weakest);
  const narrowed = searching || listFilters.areas.length > 0 || moreFilterCount(listFilters) > 0;
  const total = `${EXERCISES.length} ${EXERCISES.length === 1 ? 'exercise' : 'exercises'}`;
  const areaNames = listFilters.areas.map((area) => SCORE_AREAS.find(({ id }) => id === area)!.label.toLowerCase());
  const resultsLabel =
    listFilters.areas.length > 0 && !searching
      ? `${results.length} for ${areaNames.join(' and ')}`
      : `${results.length} of ${total}`;
  const moreCount = moreFilterCount(filters);
  const empty = searching
    ? `No exercises match "${listQuery.trim()}"${narrowed ? ' with these filters' : ''}.`
    : 'No exercises match these filters.';

  const clear = () => {
    setQuery('');
    setFilters(NO_LIBRARY_FILTERS);
  };

  return (
    <FlatList
      data={results}
      keyExtractor={(exercise) => exercise.id}
      numColumns={2}
      columnWrapperStyle={styles.column}
      style={{ backgroundColor: theme.background }}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + Spacing.four,
          paddingBottom: insets.bottom + BottomTabInset + Spacing.four,
        },
      ]}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      ListHeaderComponent={
        <View style={styles.header}>
          <PageHeader eyebrow={total} eyebrowColor="textSecondary" title="Library" titleInHeader={false} />
          <View style={styles.searchRow}>
            <View style={styles.search}>
              <TextField
                value={query}
                onChangeText={setQuery}
                placeholder="Search exercises"
                autoCorrect={false}
                returnKeyType="search"
                clearButtonMode="while-editing"
                accessibilityLabel="Search exercises"
                style={styles.searchField}
              />
              <View style={styles.searchIcon} pointerEvents="none">
                <Icon name={{ ios: 'magnifyingglass', android: 'search' }} color="textSecondary" size={18} />
              </View>
            </View>
            <PressableScale
              accessibilityRole="button"
              accessibilityLabel={moreCount > 0 ? `More filters, ${moreCount} on` : 'More filters'}
              accessibilityState={{ expanded: showMore }}
              onPress={() => {
                haptic.select();
                setShowMore((shown) => !shown);
              }}
              style={[
                styles.moreButton,
                {
                  backgroundColor: showMore || moreCount > 0 ? theme.tintSoft : theme.backgroundElement,
                  borderColor: showMore || moreCount > 0 ? theme.tintSoft : theme.border,
                },
              ]}>
              <Icon
                name={{ ios: 'line.3.horizontal.decrease', android: 'tune' }}
                color={showMore || moreCount > 0 ? 'tint' : 'text'}
                size={20}
              />
              {moreCount > 0 && (
                <View style={[styles.count, { backgroundColor: theme.tint }]}>
                  <ThemedText type="eyebrow" themeColor="onTint" style={styles.countText}>
                    {moreCount}
                  </ThemedText>
                </View>
              )}
            </PressableScale>
          </View>

          {/* Run to the screen's edges, so chips scroll off them instead of being cut short inside the padding. */}
          <ScrollView
            horizontal
            keyboardShouldPersistTaps="handled"
            accessibilityLabel="Body areas"
            style={styles.chipList}
            contentContainerStyle={styles.chips}>
            <Chip
              label="All areas"
              selected={filters.areas.length === 0}
              onPress={() => setFilters({ ...filters, areas: [] })}
            />
            {SCORE_AREAS.map(({ id, label }) => (
              <Chip
                key={id}
                multiSelect
                label={label}
                selected={filters.areas.includes(id)}
                onPress={() => setFilters(toggleLibraryFilter(filters, 'areas', id))}
              />
            ))}
          </ScrollView>

          {showMore && (
            <ScrollView
              horizontal
              keyboardShouldPersistTaps="handled"
              accessibilityLabel="More filters"
              style={styles.chipList}
              contentContainerStyle={styles.chips}>
              {MORE_FILTER_CHIPS.map(({ group, value, label }) => (
                <Chip
                  key={value}
                  multiSelect
                  label={label}
                  selected={(filters[group] as readonly string[]).includes(value)}
                  onPress={() => setFilters(toggleLibraryFilter(filters, group, value))}
                />
              ))}
            </ScrollView>
          )}

          {narrowed && results.length > 0 && (
            <View style={styles.resultsRow}>
              <ThemedText type="smallBold">{resultsLabel}</ThemedText>
              {weakest.length > 0 && !searching && (
                <ThemedText type="small" themeColor="textSecondary">
                  Weakest movement first
                </ThemedText>
              )}
            </View>
          )}
        </View>
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Icon name={{ ios: 'magnifyingglass', android: 'search_off' }} color="textSecondary" size={36} />
          <ThemedText themeColor="textSecondary" style={styles.emptyText}>
            {empty}
          </ThemedText>
          <View style={styles.emptyButton}>
            <Button
              title={searching && narrowed ? 'Clear all' : searching ? 'Clear search' : 'Clear filters'}
              variant="secondary"
              onPress={clear}
            />
          </View>
        </View>
      }
      extraData={[eggs, ratings, listFilters.areas]}
      renderItem={({ item }) => (
        <ExerciseTile
          exercise={item}
          list={results}
          rating={ratings[item.id]}
          eggs={eggs}
          onFindEgg={() => toggleEgg(item.id)}
          badge={trainsLabel(item, listFilters.areas)}
        />
      )}
    />
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.screen,
    gap: Spacing.four,
  },
  column: {
    gap: EXERCISE_GRID_GAP,
  },
  header: {
    gap: Spacing.three,
  },
  searchRow: {
    flexDirection: 'row',
    gap: Spacing.twoAndHalf,
  },
  search: {
    flex: 1,
  },
  searchField: {
    paddingLeft: Spacing.five + Spacing.one,
  },
  searchIcon: {
    position: 'absolute',
    left: Spacing.three,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  moreButton: {
    width: 48,
    alignSelf: 'stretch',
    minHeight: 44,
    borderWidth: 1,
    borderRadius: Radius.medium + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  count: {
    position: 'absolute',
    top: -6,
    right: -6,
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: Spacing.one,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countText: {
    fontSize: 11,
    lineHeight: 14,
  },
  chipList: {
    marginHorizontal: -Spacing.screen,
  },
  chips: {
    gap: Spacing.two,
    paddingHorizontal: Spacing.screen,
  },
  resultsRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.five,
  },
  emptyText: {
    textAlign: 'center',
  },
  emptyButton: {
    alignSelf: 'center',
  },
});
