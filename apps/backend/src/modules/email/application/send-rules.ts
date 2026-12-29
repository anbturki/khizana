import { UnprocessableError } from "@anbase/errors";
import type { HostLimits } from "@khizana/shared/host";
import { z } from "zod";
import { toValidationIssues } from "../../shared/validation-issues";

// RFC 5322 2.1.1: a header line is at most 998 characters; the subject is one header.
const SUBJECT_MAX = 998;
const SENDER_NAME_MAX = 200;
const HEADERS_MAX_BYTES = 16 * 1024;
// RFC 5322 3.6.8: a field name is printable US-ASCII except the colon.
const HEADER_NAME = /^[!-9;-~]+$/;
const NO_LINE_BREAK = /^[^\r\n]*$/;
export const LOOP_HEADER = "X-Khizana-Loop";
export const LOOP_MARK_UNCHECKED_UNTIL_PARSER_READS_HEADERS = "khizana";
export const ALLOWED_HEADERS = ["List-Unsubscribe", "List-Unsubscribe-Post"] as const;
const ALLOWED_HEADER_PREFIX = "x-";
const allowedHeaders: ReadonlySet<string> = new Set(
  ALLOWED_HEADERS.map((name) => name.toLowerCase()),
);
const LINE_BREAK_MESSAGE = "Must be one line.";

const oneLine = z.string().regex(NO_LINE_BREAK, LINE_BREAK_MESSAGE);
const address = z.email();

function allowedHeader(name: string): boolean {
  const lower = name.toLowerCase();
  if (lower === LOOP_HEADER.toLowerCase()) return false;
  return allowedHeaders.has(lower) || lower.startsWith(ALLOWED_HEADER_PREFIX);
}

function headersBytes(headers: Readonly<Record<string, string>>): number {
  const lines = Object.entries(headers).map(([name, value]) => `${name}: ${value}`);
  return new TextEncoder().encode(lines.join("\r\n")).length;
}

type SendLimits = Pick<HostLimits, "emailRecipientsPerMessage">;

function messageSchema(limits: SendLimits) {
  return z
    .object({
      from: z.object({
        address,
        name: oneLine.max(SENDER_NAME_MAX).optional(),
      }),
      to: z.array(address),
      cc: z.array(address).default([]),
      bcc: z.array(address).default([]),
      subject: oneLine.max(SUBJECT_MAX),
      text: z.string().optional(),
      html: z.string().optional(),
      replyTo: address.optional(),
      headers: z
        .record(z.string().regex(HEADER_NAME), oneLine)
        .default({})
        .refine(
          (headers) => Object.keys(headers).every(allowedHeader),
          "A header apps may not set.",
        )
        .refine((headers) => headersBytes(headers) <= HEADERS_MAX_BYTES, "Headers are too large."),
    })
    .refine((mail) => (mail.text ?? "") !== "" || (mail.html ?? "") !== "", {
      path: ["text"],
      message: "A text body, an HTML body, or both.",
    })
    .refine(
      (mail) => {
        const count = mail.to.length + mail.cc.length + mail.bcc.length;
        return count >= 1 && count <= limits.emailRecipientsPerMessage;
      },
      { path: ["to"], message: `1 to ${limits.emailRecipientsPerMessage} recipients in all.` },
    );
}

export type ValidMail = z.output<ReturnType<typeof messageSchema>>;

export function validateMail(input: unknown, limits: SendLimits): ValidMail {
  const parsed = messageSchema(limits).safeParse(input);
  if (!parsed.success) throw new UnprocessableError(toValidationIssues(parsed.error));
  return parsed.data;
}

export function recipientsOf(mail: ValidMail): readonly string[] {
  return [...mail.to, ...mail.cc, ...mail.bcc];
}

export function domainOf(mailAddress: string): string {
  return mailAddress.slice(mailAddress.lastIndexOf("@") + 1).toLowerCase();
}

const perHourLimit = z.number().int().positive();

export function validatePerHourLimit(value: unknown): number {
  const parsed = perHourLimit.safeParse(value);
  if (!parsed.success) {
    throw new UnprocessableError([{ path: "perHourLimit", message: "A positive whole number." }]);
  }
  return parsed.data;
}
