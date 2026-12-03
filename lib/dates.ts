const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Google JobPosting validThrough window while the ZIP stays on the sheet. */
export const VALID_THROUGH_DAYS = 30;

export function isIsoDate(value: string): boolean {
  return DATE_PATTERN.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));
}

export function addUtcDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return date.toISOString().slice(0, 10);
}

/**
 * First expiration is datePosted + 30 days.
 * If that day has already passed and the job is still on the sheet, expire 30 days after the sync date.
 */
export function validThroughDate(datePosted: string, today: string): string {
  const initial = addUtcDays(datePosted, VALID_THROUGH_DAYS);
  if (initial >= today) return initial;
  return addUtcDays(today, VALID_THROUGH_DAYS);
}
