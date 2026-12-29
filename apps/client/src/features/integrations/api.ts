import type { DataOf } from "@/lib/contract-fetch";
import { hostApi } from "@/lib/host-api";

const telegramLink = hostApi.api.me.telegram_link;

/** The signed-in person's own Telegram link; the api never names another member's. */
export const telegramLinkApi = {
  status: () => telegramLink.get(),
  issueCode: () => telegramLink.codes.post(),
  unlink: () => telegramLink.delete(),
};

export type TelegramLink = DataOf<typeof telegramLinkApi.status>;
export type IssuedTelegramCode = DataOf<typeof telegramLinkApi.issueCode>;
