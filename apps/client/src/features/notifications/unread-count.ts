export const UNREAD_BADGE_MAX = 99;

/** The badge text for an unread count, capped so it never widens the nav; null when nothing is unread. */
export function unreadBadge(count: number, hasMore: boolean): string | null {
  if (count === 0) return null;
  if (hasMore || count > UNREAD_BADGE_MAX) return `${UNREAD_BADGE_MAX}+`;
  return String(count);
}
