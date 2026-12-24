/**
 * Forms ask again when numbers do not fit together, instead of refusing them:
 * the watch may really have said so. Saving is confirmed by sending back the
 * very doubts that were shown, so a changed number is checked anew.
 */
export const CONFIRMED_FIELD = "confirmed";

export const doubtsKey = (doubts: readonly string[]) => doubts.join(" ");

export function isConfirmed(formData: FormData, doubts: readonly string[]): boolean {
  return doubts.length === 0 || formData.get(CONFIRMED_FIELD) === doubtsKey(doubts);
}
