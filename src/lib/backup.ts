import { daysBetween } from "@/lib/dates";

/** Neon keeps only a few hours of history, so a file from this week is what is left after a bad day. */
const BACKUP_EVERY_DAYS = 7;

/** Whether it is time for the owner to take another copy of the data. */
export function isBackupDue(lastExport: string | null, today: string): boolean {
  return lastExport === null || daysBetween(lastExport, today) >= BACKUP_EVERY_DAYS;
}
