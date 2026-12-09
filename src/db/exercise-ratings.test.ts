import type { SQLiteDatabase } from 'expo-sqlite';

import { createTestDb } from '@/test-utils/sqlite';

import { getExerciseRatings, setExerciseRating } from './exercise-ratings';
import { resetAllData } from './reset';

describe('exercise ratings', () => {
  let db: SQLiteDatabase;

  beforeEach(async () => {
    db = await createTestDb();
  });

  it('starts with no ratings', async () => {
    expect(await getExerciseRatings(db)).toEqual({});
  });

  it('likes and dislikes exercises', async () => {
    await setExerciseRating(db, 'butterfly', 'like');
    await setExerciseRating(db, 'pancake', 'dislike');

    expect(await getExerciseRatings(db)).toEqual({ butterfly: 'like', pancake: 'dislike' });
  });

  it('replaces a rating with the other one', async () => {
    await setExerciseRating(db, 'butterfly', 'like');
    await setExerciseRating(db, 'butterfly', 'dislike');

    expect(await getExerciseRatings(db)).toEqual({ butterfly: 'dislike' });
  });

  it('clears a rating', async () => {
    await setExerciseRating(db, 'butterfly', 'like');
    await setExerciseRating(db, 'pancake', 'dislike');

    await setExerciseRating(db, 'butterfly', null);

    expect(await getExerciseRatings(db)).toEqual({ pancake: 'dislike' });
  });

  it('are wiped with the rest of your data', async () => {
    await setExerciseRating(db, 'butterfly', 'like');

    await resetAllData(db);

    expect(await getExerciseRatings(db)).toEqual({});
  });
});
