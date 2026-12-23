import type { SQLiteDatabase } from 'expo-sqlite';

import { createTestDb } from '@/test-utils/sqlite';

import {
  FIRST_RETEST_DAYS,
  getMobilityScore,
  getTestHistory,
  getTestSchedule,
  logMobilityTest,
  MOVING_RETEST_DAYS,
  resolveOverallChange,
  STEADY_RETEST_DAYS,
} from './mobility-tests';

describe('mobility tests', () => {
  let db: SQLiteDatabase;

  beforeEach(async () => {
    db = await createTestDb();
  });

  afterEach(() => jest.useRealTimers());

  it('is due right away before the first test', async () => {
    expect(await getTestSchedule(db)).toEqual({
      lastTestDate: null,
      nextTestDate: null,
      daysUntilNext: 0,
      isDue: true,
      intervalDays: FIRST_RETEST_DAYS,
    });
  });

  it(`is due again ${FIRST_RETEST_DAYS} days after the first test`, async () => {
    await logMobilityTest(db, new Date(2026, 8, 1, 9));
    await logMobilityTest(db, new Date(2026, 9, 1, 9));

    jest.useFakeTimers({ now: new Date(2026, 9, 21, 12) });
    expect(await getTestSchedule(db)).toEqual({
      lastTestDate: '2026-10-01',
      nextTestDate: '2026-10-31',
      daysUntilNext: 10,
      isDue: false,
      intervalDays: FIRST_RETEST_DAYS,
    });

    jest.useFakeTimers({ now: new Date(2026, 9, 31, 12) });
    expect(await getTestSchedule(db)).toMatchObject({ daysUntilNext: 0, isDue: true });

    jest.useFakeTimers({ now: new Date(2026, 10, 15, 12) });
    expect(await getTestSchedule(db)).toMatchObject({ daysUntilNext: 0, isDue: true });
  });

  it(`spaces retests to ${MOVING_RETEST_DAYS} days after a real overall change and ${STEADY_RETEST_DAYS} days when steady`, async () => {
    // 1st scored test -> 30 days.
    await logMobilityTest(db, new Date(2026, 6, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 1.75, unit: 'cm' }]);
    jest.useFakeTimers({ now: new Date(2026, 6, 11, 12) });
    expect(await getTestSchedule(db)).toMatchObject({
      lastTestDate: '2026-07-01',
      nextTestDate: '2026-07-31',
      intervalDays: FIRST_RETEST_DAYS,
    });

    // 2nd scored test with a big real jump -> 60 days.
    await logMobilityTest(db, new Date(2026, 7, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 11.55, unit: 'cm' }]);
    jest.useFakeTimers({ now: new Date(2026, 7, 11, 12) });
    expect(await getTestSchedule(db)).toMatchObject({
      lastTestDate: '2026-08-01',
      nextTestDate: '2026-09-30',
      intervalDays: MOVING_RETEST_DAYS,
    });

    // 3rd scored test within measurement error of the 2nd -> 90 days.
    await logMobilityTest(db, new Date(2026, 9, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 12, unit: 'cm' }]);
    jest.useFakeTimers({ now: new Date(2026, 9, 11, 12) });
    expect(await getTestSchedule(db)).toMatchObject({
      lastTestDate: '2026-10-01',
      nextTestDate: '2026-12-30',
      intervalDays: STEADY_RETEST_DAYS,
    });
  });

  it('saves every measurement with the test', async () => {
    await logMobilityTest(db, new Date(2026, 9, 1, 9), [
      { exerciseId: 'sit-and-reach', side: null, value: 5, unit: 'cm' },
      { exerciseId: 'knee-to-wall', side: 'left', value: 9.5, unit: 'cm' },
    ]);

    expect(
      await db.getAllAsync('SELECT mobility_test_id, exercise_id, side, value, unit FROM mobility_test_results ORDER BY id')
    ).toEqual([
      { mobility_test_id: 1, exercise_id: 'sit-and-reach', side: null, value: 5, unit: 'cm' },
      { mobility_test_id: 1, exercise_id: 'knee-to-wall', side: 'left', value: 9.5, unit: 'cm' },
    ]);
  });

  it('saves nothing if a measurement fails to save', async () => {
    const bad = { exerciseId: null as unknown as string, side: null, value: 1, unit: 'cm' as const };

    await expect(logMobilityTest(db, new Date(2026, 9, 1, 9), [bad])).rejects.toThrow();

    expect(await db.getAllAsync('SELECT * FROM mobility_tests')).toEqual([]);
  });

  it('has no score before a test with results', async () => {
    expect(await getMobilityScore(db)).toBeNull();
    await logMobilityTest(db, new Date(2026, 9, 1, 9));
    expect(await getMobilityScore(db)).toBeNull();
  });

  // Without a profile, sit and reach is compared with both sexes up to the peak age: 1.75 cm ± 9.8 cm.
  it('scores the latest test with results', async () => {
    await logMobilityTest(db, new Date(2026, 8, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 1.75, unit: 'cm' }]);
    await logMobilityTest(db, new Date(2026, 9, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 11.55, unit: 'cm' }]);
    // A later test without results, like the dev tools' "Log flexibility test today", doesn't count.
    await logMobilityTest(db, new Date(2026, 9, 2, 9));

    expect(await getMobilityScore(db)).toMatchObject({
      areas: { hamstrings: expect.closeTo(84.13, 2), ankles: null },
      overall: expect.closeTo(84.13, 2),
      previous: { areas: { hamstrings: expect.closeTo(50, 5), ankles: null }, overall: expect.closeTo(50, 5) },
      sinceFirst: null,
    });
  });

  it('falls back to the first test when recent change is within noise but cumulative progress is real', async () => {
    // Gradual improvements: each step is small, but test 1 -> test 4 is clearly real.
    await logMobilityTest(db, new Date(2026, 0, 5, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 1.75, unit: 'cm' }]);
    await logMobilityTest(db, new Date(2026, 2, 5, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 5.5, unit: 'cm' }]);
    await logMobilityTest(db, new Date(2026, 4, 5, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 9.0, unit: 'cm' }]);
    await logMobilityTest(db, new Date(2026, 6, 5, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 11.55, unit: 'cm' }]);

    const score = (await getMobilityScore(db))!;
    expect(score.changes?.overall?.real).toBe(false);
    expect(score.sinceFirst).toMatchObject({ date: '2026-01-05', change: { points: 34, real: true } });
    expect(resolveOverallChange(score)).toEqual({
      change: score.sinceFirst!.change,
      fromFirst: '2026-01-05',
    });
  });

  it('keeps no real change when neither recent nor first-test change is real', async () => {
    await logMobilityTest(db, new Date(2026, 0, 5, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 1.75, unit: 'cm' }]);
    await logMobilityTest(db, new Date(2026, 2, 5, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 2.0, unit: 'cm' }]);
    await logMobilityTest(db, new Date(2026, 4, 5, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 2.25, unit: 'cm' }]);

    const score = (await getMobilityScore(db))!;
    expect(score.changes?.overall?.real).toBe(false);
    expect(score.sinceFirst?.change.real).toBe(false);
    expect(resolveOverallChange(score)).toEqual({
      change: score.changes!.overall!,
      fromFirst: null,
    });
  });

  it('has no previous score after only one test with results', async () => {
    await logMobilityTest(db, new Date(2026, 9, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 11.55, unit: 'cm' }]);
    expect(await getMobilityScore(db)).toMatchObject({ overall: expect.closeTo(84.13, 2), previous: null, sinceFirst: null });
  });

  it('lists every test with results, newest first, each compared with the one before', async () => {
    expect(await getTestHistory(db)).toEqual([]);

    await logMobilityTest(db, new Date(2026, 7, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 1.75, unit: 'cm' }]);
    await logMobilityTest(db, new Date(2026, 8, 1, 9));
    await logMobilityTest(db, new Date(2026, 9, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 11.55, unit: 'cm' }]);

    const history = await getTestHistory(db);
    expect(history).toMatchObject([
      { id: 3, date: '2026-10-01', overall: expect.closeTo(84.13, 2), previous: { overall: expect.closeTo(50, 5) } },
      { id: 1, date: '2026-08-01', overall: expect.closeTo(50, 5), previous: null, changes: null },
    ]);
    expect(history[0].changes?.overall).toMatchObject({ points: 34, real: true });
    // The latest entry is the same score the score screen shows.
    expect(await getMobilityScore(db)).toEqual(
      expect.objectContaining({ overall: history[0].overall, changes: history[0].changes })
    );
  });

  it("compares with the profile's sex and the age on the day of each test", async () => {
    await db.runAsync("UPDATE profile SET gender = 'female', date_of_birth = '1976-06-01' WHERE id = 1");
    // 5 cm for women, less 0.6 cm a decade past 30: 3.8 cm at 50 and 3.2 cm at 60.
    await logMobilityTest(db, new Date(2026, 8, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 3.8, unit: 'cm' }]);
    await logMobilityTest(db, new Date(2036, 8, 1, 9), [{ exerciseId: 'sit-and-reach', side: null, value: 3.2, unit: 'cm' }]);

    expect(await getMobilityScore(db)).toMatchObject({
      overall: expect.closeTo(50, 5),
      previous: { overall: expect.closeTo(50, 5) },
    });
  });
});
