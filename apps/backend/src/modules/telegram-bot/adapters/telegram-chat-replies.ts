import { ProviderFailureError } from "@anbase/errors";
import { TELEGRAM_BOT_METHODS, type TelegramBotApi } from "../../notify/adapters/telegram-bot-api";
import { TELEGRAM_TEXT_MAX_CHARS, truncate } from "../../notify/adapters/telegram-sender";
import type { ChatReplies } from "../application/bot-ports";

/** `sendMessage` with no parse mode, so a display name is never read as markup. */
export function createTelegramChatReplies(api: TelegramBotApi): ChatReplies {
  return {
    async send(chatId, text) {
      const request = {
        chat_id: chatId,
        text: truncate(text, TELEGRAM_TEXT_MAX_CHARS),
        link_preview_options: { is_disabled: true },
      };
      const response = await api.call(TELEGRAM_BOT_METHODS.sendMessage, request, {});
      if (!response.ok) throw new ProviderFailureError(`Telegram answered ${response.status}.`);
    },
  };
}
