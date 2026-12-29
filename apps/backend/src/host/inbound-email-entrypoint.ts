/// <reference path="../../.wrangler/types/worker-configuration.d.ts" />

import { createLogger } from "@anbase/logger";
import { config } from "@khizana/shared/config";
import type { WorkerBindings } from "../lib/bindings";
import {
  MAIL_REJECT_MESSAGES,
  MAIL_REJECT_REASON,
} from "../modules/email/application/inbound-mail";
import { appEmail } from "../routes/app";
import { inBindingScope } from "./binding-scope";

const logger = createLogger({ name: "inbound-email", level: config.log.level });

/** Runs one message to its end; any failure to store it is a rejection the sender sees, never a silent drop. */
export async function handleInboundEmail(
  message: ForwardableEmailMessage,
  env: WorkerBindings,
  ctx: ExecutionContext,
): Promise<void> {
  try {
    const result = await inBindingScope(env, ctx, () =>
      appEmail.receive({
        from: message.from,
        to: message.to,
        rawSize: message.rawSize,
        raw: message.raw,
      }),
    );
    if (!result.accepted) message.setReject(result.message);
  } catch (error) {
    logger.error(
      { errorName: error instanceof Error ? error.name : typeof error },
      "inbound mail failed",
    );
    message.setReject(MAIL_REJECT_MESSAGES[MAIL_REJECT_REASON.mailboxUnavailable]);
  }
}
