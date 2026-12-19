/**
 * The one-line summaries Settings shows on rows that open another screen, so you can see where a
 * setting stands without opening it.
 */
import type { Reminder } from '@/db/reminders';
import type { BackupState } from '@/lib/backup';
import { formatRecentDay, formatTimeOfDay, toDateKey, todayKey, type DateKey } from '@/lib/dates';
import type { SetsPreference } from '@/lib/sets-preference';
import { formatTimeoutLength } from '@/lib/timeout-preference';

/** More reminders than this are counted rather than listed. */
const LISTED_REMINDERS = 2;

/** The times of the reminders that are on, "7:30 AM, 8:00 PM", or how many, or "Off". */
export function summarizeReminders(reminders: readonly Reminder[]): string {
  const on = reminders.filter((reminder) => reminder.enabled);
  if (on.length === 0) return 'Off';
  if (on.length > LISTED_REMINDERS) return `${on.length} on`;
  return on.map((reminder) => formatTimeOfDay(reminder.hour, reminder.minute)).join(', ');
}

/** "3 × 1 min", or "Off". */
export function summarizeSets({ enabled, setCount, setSeconds }: SetsPreference): string {
  return enabled ? `${setCount} × ${formatTimeoutLength(setSeconds)}` : 'Off';
}

/** Whether your data is backed up, and when it last was. */
export function summarizeBackup(
  { offline, lastBackupAt, lastError }: Pick<BackupState, 'offline' | 'lastBackupAt' | 'lastError'>,
  today: DateKey = todayKey()
): string {
  if (offline) return 'Not backed up';
  if (lastError) return 'Last backup failed';
  if (!lastBackupAt) return 'No backups yet';
  const at = new Date(lastBackupAt);
  const day = toDateKey(at);
  return day === today
    ? `Backed up today at ${formatTimeOfDay(at.getHours(), at.getMinutes())}`
    : `Backed up ${formatRecentDay(day, today)}`;
}
