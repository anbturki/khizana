import PostalMime, { type Attachment } from "postal-mime";
import { MailParseError, type MailParser } from "../application/mail-parser";

export const POSTAL_MIME_LIMITS = {
  timeoutMs: 5_000,
  maxNestingDepth: 20,
  maxPartCount: 500,
  maxHeadersSize: 256 * 1024,
  maxRfc822NestingDepth: 0,
} as const;

const NO_FILENAME = "";

function byteLength(content: Attachment["content"]): number {
  return typeof content === "string"
    ? new TextEncoder().encode(content).byteLength
    : content.byteLength;
}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const expired = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new MailParseError()), ms);
  });
  return Promise.race([work, expired]).finally(() => clearTimeout(timer));
}

/** Reads raw RFC 822 bytes with postal-mime under size, depth and time limits; attachment bodies are dropped. */
export function createPostalMimeMailParser(): MailParser {
  return {
    async parse(raw) {
      try {
        const email = await withTimeout(
          PostalMime.parse(raw, {
            maxNestingDepth: POSTAL_MIME_LIMITS.maxNestingDepth,
            maxPartCount: POSTAL_MIME_LIMITS.maxPartCount,
            maxHeadersSize: POSTAL_MIME_LIMITS.maxHeadersSize,
            maxRfc822NestingDepth: POSTAL_MIME_LIMITS.maxRfc822NestingDepth,
          }),
          POSTAL_MIME_LIMITS.timeoutMs,
        );
        return {
          from: email.from?.address ?? null,
          subject: email.subject ?? "",
          text: email.text ?? "",
          html: email.html ?? "",
          attachments: email.attachments.map((attachment) => ({
            filename: attachment.filename ?? NO_FILENAME,
            contentType: attachment.mimeType,
            size: byteLength(attachment.content),
          })),
        };
      } catch {
        throw new MailParseError();
      }
    },
  };
}
