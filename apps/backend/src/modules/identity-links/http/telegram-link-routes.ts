import { TELEGRAM_LINK_STATUSES } from "@khizana/shared/host";
import { Elysia } from "elysia";
import { type CallerPluginOptions, callerPlugin } from "../../shared/http/caller";
import type {
  TelegramLinkUseCases,
  TelegramLinkView,
} from "../application/telegram-link-use-cases";

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const CACHE_CONTROL = "cache-control";
// The issued code is a credential until it is used or expires.
const NO_STORE = "no-store";

function toWire(view: TelegramLinkView) {
  if (view.status !== TELEGRAM_LINK_STATUSES.linked) return { status: view.status };
  return {
    status: view.status,
    username: view.username,
    linkedAt: view.linkedAt.toISOString(),
  };
}

export interface TelegramLinkRoutesDeps {
  readonly telegramLinks: Pick<TelegramLinkUseCases, "issueCode" | "status" | "unlink">;
  readonly caller: CallerPluginOptions;
}

/** The signed-in member's own Telegram link; there is no user id to name, so no other member's. */
export function telegramLinkRoutes(deps: TelegramLinkRoutesDeps) {
  const { telegramLinks } = deps;
  return new Elysia({ prefix: "/api/me/telegram_link" })
    .use(callerPlugin(deps.caller))
    .get("", async ({ caller }) => toWire(await telegramLinks.status(caller)))
    .post("/codes", async ({ caller, set }) => {
      const issued = await telegramLinks.issueCode(caller);
      set.status = HTTP_CREATED;
      set.headers[CACHE_CONTROL] = NO_STORE;
      return {
        code: issued.code,
        deepLink: issued.deepLink,
        expiresAt: issued.expiresAt.toISOString(),
      };
    })
    .delete("", async ({ caller, set }) => {
      await telegramLinks.unlink(caller);
      set.status = HTTP_NO_CONTENT;
    });
}
