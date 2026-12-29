export const UNSUBSCRIBE_TOKEN_PARAM = "token";
export const UNSUBSCRIBE_CONFIRM_PATH = "/notifications/unsubscribe/confirm";

const SEE_OTHER = 303;

/**
 * A person opening the emailed link gets a page to confirm on: link scanners
 * and previews also GET it, so a GET never unsubscribes. A mail client's
 * one-click unsubscribe is a POST to the same link.
 */
export function toUnsubscribeConfirm(request: Request): Response {
  const { search } = new URL(request.url);
  return new Response(null, {
    status: SEE_OTHER,
    headers: { location: `${UNSUBSCRIBE_CONFIRM_PATH}${search}` },
  });
}
