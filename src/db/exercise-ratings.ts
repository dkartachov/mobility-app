import type { SQLiteDatabase } from 'expo-sqlite';

import { useDbQuery } from './use-db-query';

/**
 * How you feel about an exercise. Liked ones come up more often in workouts, disliked ones never do
 * (see `buildWorkout`). Unrated exercises have no rating at all.
 */
export type ExerciseRating = 'like' | 'dislike';

/** Each rated exercise's rating, by exercise ID. */
export type ExerciseRatings = Readonly<Record<string, ExerciseRating>>;

type RatingRow = { exercise_id: string; rating: ExerciseRating };

// Ordered, so the synchronous and asynchronous reads come out the same (see `useDbQuery`).
const SELECT_RATINGS = 'SELECT exercise_id, rating FROM exercise_ratings ORDER BY exercise_id';

function toRatings(rows: RatingRow[]): ExerciseRatings {
  return Object.fromEntries(rows.map((row) => [row.exercise_id, row.rating]));
}

export async function getExerciseRatings(db: SQLiteDatabase): Promise<ExerciseRatings> {
  return toRatings(await db.getAllAsync<RatingRow>(SELECT_RATINGS));
}

/** `getExerciseRatings`, synchronously: a row per rated exercise at most, so it's quick. */
export function getExerciseRatingsSync(db: SQLiteDatabase): ExerciseRatings {
  return toRatings(db.getAllSync<RatingRow>(SELECT_RATINGS));
}

/** Rates an exercise, replacing any rating it had, or clears its rating with `null`. */
export async function setExerciseRating(db: SQLiteDatabase, exerciseId: string, rating: ExerciseRating | null) {
  if (rating === null) {
    await db.runAsync('DELETE FROM exercise_ratings WHERE exercise_id = ?', exerciseId);
  } else {
    await db.runAsync(
      'INSERT INTO exercise_ratings (exercise_id, rating) VALUES (?, ?) ON CONFLICT (exercise_id) DO UPDATE SET rating = excluded.rating',
      exerciseId,
      rating
    );
  }
}

/**
 * Every rating, kept up to date with changes made anywhere. Read synchronously the first time, so
 * the library's thumbs and the rating buttons are right as soon as they appear.
 */
export function useExerciseRatings() {
  return useDbQuery(getExerciseRatings, ['exercise_ratings'], getExerciseRatingsSync) ?? {};
}
