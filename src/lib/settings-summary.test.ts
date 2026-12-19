import type { Reminder } from '@/db/reminders';
import { formatTimeOfDay, toDateKey } from '@/lib/dates';
import { DEFAULT_SET_REST_SECONDS, type SetsPreference } from '@/lib/sets-preference';

import { summarizeBackup, summarizeReminders, summarizeSets } from './settings-summary';

const reminder = (hour: number, enabled = true): Reminder => ({ id: hour, hour, minute: 0, weekdays: [2], enabled });

describe('summarizeReminders', () => {
  it('lists the times of the reminders that are on', () => {
    expect(summarizeReminders([reminder(7), reminder(12, false), reminder(20)])).toBe(
      `${formatTimeOfDay(7, 0)}, ${formatTimeOfDay(20, 0)}`
    );
  });

  it('counts them once there are more than two', () => {
    expect(summarizeReminders([reminder(7), reminder(12), reminder(20)])).toBe('3 on');
  });

  it('says off when none are on', () => {
    expect(summarizeReminders([])).toBe('Off');
    expect(summarizeReminders([reminder(7, false)])).toBe('Off');
  });
});

describe('summarizeSets', () => {
  const preference: SetsPreference = {
    enabled: true,
    setCount: 3,
    setSeconds: 60,
    exerciseSets: {},
    setRestSeconds: DEFAULT_SET_REST_SECONDS,
  };

  it('gives the number and length of sets', () => {
    expect(summarizeSets(preference)).toBe('3 × 1 min');
    expect(summarizeSets({ ...preference, setCount: 2, setSeconds: 30 })).toBe('2 × 30 s');
  });

  it('says off when sets are off', () => {
    expect(summarizeSets({ ...preference, enabled: false })).toBe('Off');
  });
});

describe('summarizeBackup', () => {
  const backup = { offline: false, lastBackupAt: null, lastError: null };
  const at = new Date(2026, 11, 19, 9, 14);
  const today = toDateKey(at);

  it('gives the time of a backup made today, and the day of an older one', () => {
    expect(summarizeBackup({ ...backup, lastBackupAt: at.toISOString() }, today)).toBe(
      `Backed up today at ${formatTimeOfDay(9, 14)}`
    );
    expect(summarizeBackup({ ...backup, lastBackupAt: at.toISOString() }, '2026-12-20')).toBe('Backed up yesterday');
  });

  it('says when nothing is backed up, or the last backup failed', () => {
    expect(summarizeBackup(backup, today)).toBe('No backups yet');
    expect(summarizeBackup({ ...backup, offline: true }, today)).toBe('Not backed up');
    expect(summarizeBackup({ ...backup, lastBackupAt: at.toISOString(), lastError: 'offline' }, today)).toBe(
      'Last backup failed'
    );
  });
});
