import { publishedUrl, SENT_LINKS } from "@khizana/shared/sent-links";
import type { NotificationLinks } from "../core/notification-links";

const HTTPS = "https:";
const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"] as const;
const TOKEN_PARAM = "token";
const HOME_PATH = "/";

function isLoopback(url: URL): boolean {
  return LOOPBACK_HOSTS.some((host) => host === url.hostname);
}

/** Links on the web origin only, through the published paths in SENT_LINKS. */
export function createSentLinkNotificationLinks(webOrigin: string): NotificationLinks {
  const origin = new URL(webOrigin);
  const secure = origin.protocol === HTTPS || isLoopback(origin);
  if (!secure) throw new Error("Emailed links need an https web origin.");

  return {
    inbox() {
      return new URL(HOME_PATH, origin).toString();
    },
    unsubscribe(token) {
      const internal = new URL(SENT_LINKS.notifyUnsubscribe.internal, origin);
      internal.searchParams.set(TOKEN_PARAM, token);
      return publishedUrl("notifyUnsubscribe", internal.toString(), origin.origin);
    },
  };
}
