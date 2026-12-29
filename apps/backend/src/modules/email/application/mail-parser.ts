import type { InboundMailAttachment } from "@khizana/host-sdk";

export interface ParsedMail {
  readonly from: string | null;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly attachments: readonly InboundMailAttachment[];
}

export class MailParseError extends Error {
  constructor() {
    super("The message could not be parsed");
    this.name = "MailParseError";
  }
}

export interface MailParser {
  /** Throws `MailParseError` for a message it cannot read. */
  parse(raw: Uint8Array): Promise<ParsedMail>;
}
