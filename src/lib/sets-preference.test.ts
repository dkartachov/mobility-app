import Storage from 'expo-sqlite/kv-store';

import { getExercise } from '@/data/exercises';

import { getSetsPreference, isDoneInSets, setExerciseInSets } from './sets-preference';

const exercise = (id: string) => getExercise(id)!;

describe('exercises done in sets', () => {
  it('follow their defaults until chosen', () => {
    const { exerciseSets } = getSetsPreference();
    expect(exerciseSets).toEqual({});
    expect(isDoneInSets(exercise('pancake'), exerciseSets)).toBe(true);
    expect(isDoneInSets(exercise('cat-cow'), exerciseSets)).toBe(false);
  });

  it('saves a choice that differs from the default, and forgets one that matches it', () => {
    setExerciseInSets(exercise('cat-cow'), true);
    setExerciseInSets(exercise('pancake'), false);
    expect(getSetsPreference().exerciseSets).toEqual({ 'cat-cow': true, pancake: false });
    expect(JSON.parse(Storage.getItemSync('experimental.exerciseSets')!)).toEqual({ 'cat-cow': true, pancake: false });

    setExerciseInSets(exercise('cat-cow'), false);
    expect(getSetsPreference().exerciseSets).toEqual({ pancake: false });
    expect(isDoneInSets(exercise('cat-cow'), getSetsPreference().exerciseSets)).toBe(false);
    expect(isDoneInSets(exercise('pancake'), getSetsPreference().exerciseSets)).toBe(false);
  });
});
