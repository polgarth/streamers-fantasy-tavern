// A banned member is signed out and can't sign in again, so after signing out
// the site would otherwise look normal. This small note in the browser keeps
// the "banned" page on screen until the ban ends. It holds only the end date
// and the reason the member was shown; it's not sent anywhere.

export const banNoticeStorageKey = "crystal-tavern:ban";
const changeEvent = "crystal-tavern:ban-change";

/** until: end of the ban, null = for good. exact: false when only "banned" is known (from a refused sign-in). */
export type BanNotice = { until: string | null; reason: string | null; exact: boolean };

export function readBanNotice(): BanNotice | null {
  try {
    const value = localStorage.getItem(banNoticeStorageKey);
    if (!value) return null;
    const notice = JSON.parse(value) as Partial<BanNotice>;
    const until = typeof notice.until === "string" ? notice.until : null;
    if (until && new Date(until).getTime() <= Date.now()) {
      localStorage.removeItem(banNoticeStorageKey);
      return null;
    }
    return {
      until,
      reason: typeof notice.reason === "string" ? notice.reason : null,
      exact: notice.exact !== false,
    };
  } catch {
    return null;
  }
}

export function saveBanNotice(notice: BanNotice) {
  try {
    localStorage.setItem(banNoticeStorageKey, JSON.stringify(notice));
  } catch {
    /* storage unavailable */
  }
  window.dispatchEvent(new Event(changeEvent));
}

/** After a refused sign-in: the end date isn't known, so check again in a day. */
export function saveUnknownBan() {
  saveBanNotice({
    until: new Date(Date.now() + 86400000).toISOString(),
    reason: null,
    exact: false,
  });
}

export function clearBanNotice() {
  try {
    if (localStorage.getItem(banNoticeStorageKey) === null) return;
    localStorage.removeItem(banNoticeStorageKey);
  } catch {
    return;
  }
  window.dispatchEvent(new Event(changeEvent));
}

export function onBanNoticeChange(listener: () => void) {
  window.addEventListener(changeEvent, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changeEvent, listener);
    window.removeEventListener("storage", listener);
  };
}

/** Supabase's answer when a banned account signs in or refreshes its session. */
export function isBannedError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const { code, message } = error as { code?: unknown; message?: unknown };
  return code === "user_banned" || (typeof message === "string" && /user is banned/i.test(message));
}
