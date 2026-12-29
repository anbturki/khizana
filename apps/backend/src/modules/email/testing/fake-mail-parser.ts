import { z } from "zod";
import { MailParseError, type MailParser, type ParsedMail } from "../application/mail-parser";

const parsedMail = z.object({
  from: z.string().nullable(),
  subject: z.string(),
  text: z.string(),
  html: z.string(),
  attachments: z.array(
    z.object({ filename: z.string(), contentType: z.string(), size: z.number().int() }),
  ),
});

export interface FakeMailParser extends MailParser {
  readonly calls: number;
}

/** Reads a message written by `fakeRawMail`: JSON instead of MIME, so a test controls every field. */
export function createFakeMailParser(): FakeMailParser {
  let calls = 0;
  return {
    get calls() {
      return calls;
    },
    async parse(raw) {
      calls += 1;
      try {
        return parsedMail.parse(JSON.parse(new TextDecoder().decode(raw)));
      } catch {
        throw new MailParseError();
      }
    },
  };
}

export function fakeRawMail(mail: ParsedMail): Uint8Array {
  return new TextEncoder().encode(JSON.stringify(mail));
}
