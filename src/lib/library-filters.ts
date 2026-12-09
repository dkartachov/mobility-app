import type { Equipment, Exercise, ExerciseType, Position } from '@/data/exercises';
import type { ExerciseRating, ExerciseRatings } from '@/db/exercise-ratings';

/**
 * What the library is narrowed to. Unlike the daily workout's filters, nothing selected shows
 * everything, and selecting narrows: any match within a group, every group with a selection.
 */
export type LibraryFilters = {
  positions: Position[];
  equipment: Equipment[];
  types: ExerciseType[];
  /** Liked or disliked exercises, so you can find them again, say to undo a dislike. */
  ratings: ExerciseRating[];
};

export const NO_LIBRARY_FILTERS: LibraryFilters = { positions: [], equipment: [], types: [], ratings: [] };

export const RATING_FILTER_LABELS: Record<ExerciseRating, string> = {
  like: 'Liked',
  dislike: 'Disliked',
};

export function hasLibraryFilters({ positions, equipment, types, ratings }: LibraryFilters) {
  return positions.length + equipment.length + types.length + ratings.length > 0;
}

/** Selects `value` in `group`, or unselects it if it already was. */
export function toggleLibraryFilter(filters: LibraryFilters, group: keyof LibraryFilters, value: string): LibraryFilters {
  const values: readonly string[] = filters[group];
  const next = values.includes(value) ? values.filter((other) => other !== value) : [...values, value];
  return { ...filters, [group]: next };
}

/**
 * Exercises that work either way, standing or seated, match either position. `exerciseRatings` is
 * how each exercise is rated, for the rating filters.
 */
export function filterLibrary(
  exercises: readonly Exercise[],
  { positions, equipment, types, ratings }: LibraryFilters,
  exerciseRatings: ExerciseRatings = {}
) {
  return exercises.filter((exercise) => {
    const rating = exerciseRatings[exercise.id];
    return (
      (positions.length === 0 || exercise.position === 'either' || positions.includes(exercise.position)) &&
      (equipment.length === 0 || equipment.some((needed) => exercise.equipment?.includes(needed))) &&
      (types.length === 0 || types.includes(exercise.active ? 'active' : 'passive')) &&
      (ratings.length === 0 || (rating !== undefined && ratings.includes(rating)))
    );
  });
}
