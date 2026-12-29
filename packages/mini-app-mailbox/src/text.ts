import { APP_RECORD_LIMITS } from "@khizana/host-sdk";
import { MAILBOX_LIMITS } from "./model";

const encoder = new TextEncoder();
const SHORT_ESCAPES = new Set([8, 9, 10, 12, 13]);
const BLOCK_TAGS = ["style", "script"] as const;
const TAG_ENDINGS = new Set([" ", "\t", "\n", "\r", "\f", ">", "/"]);
const LINK = new RegExp(`https?://[^\\s"'<>]{1,${MAILBOX_LIMITS.linkMax}}`, "g");
const TRAILING_PUNCTUATION = new Set([".", ",", ";", ":", "!", "?", ")"]);
const ENTITY = /&(?:amp|lt|gt|quot|apos|#39|#x27|#x2f);/gi;
const ENTITY_TEXT: Readonly<Record<string, string>> = {
  "&amp;": "&",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&apos;": "'",
  "&#39;": "'",
  "&#x27;": "'",
  "&#x2f;": "/",
};

export function utf8Bytes(value: string): number {
  return encoder.encode(value).length;
}

function escapedCost(char: string): number {
  const code = char.codePointAt(0) ?? 0;
  if (char === '"' || char === "\\") return 2;
  if (code < 0x20) return SHORT_ESCAPES.has(code) ? 2 : 6;
  if (code >= 0xd800 && code <= 0xdfff) return 6;
  if (code < 0x80) return 1;
  if (code < 0x800) return 2;
  return code < 0x10000 ? 3 : 4;
}

/** The longest prefix whose JSON string form, in UTF-8, fits in `budget` bytes (quotes not counted). */
export function takeEscapedBytes(value: string, budget: number): { kept: string; bytes: number } {
  let bytes = 0;
  let end = 0;
  for (const char of value) {
    const cost = escapedCost(char);
    if (bytes + cost > budget) break;
    bytes += cost;
    end += char.length;
  }
  return { kept: value.slice(0, end), bytes };
}

export interface MailBody {
  readonly text: string;
  readonly html: string;
}

/** Shares what is left of the record's byte limit between the text and the html, text first. */
export function fitBody<H extends object>(head: H, body: MailBody) {
  const bare = { ...head, text: "", html: "", truncated: false };
  const budget = APP_RECORD_LIMITS.maxBytes - utf8Bytes(JSON.stringify(bare));
  const text = takeEscapedBytes(body.text, budget);
  const html = takeEscapedBytes(body.html, budget - text.bytes);
  const truncated = text.kept.length < body.text.length || html.kept.length < body.html.length;
  return { ...head, text: text.kept, html: html.kept, truncated };
}

function startsWithIgnoreCase(text: string, at: number, word: string): boolean {
  return text.slice(at, at + word.length).toLowerCase() === word;
}

function blockNameAt(html: string, open: number): string | null {
  for (const name of BLOCK_TAGS) {
    const after = html.charAt(open + 1 + name.length);
    if (startsWithIgnoreCase(html, open + 1, name) && TAG_ENDINGS.has(after)) return name;
  }
  return null;
}

function endOfBlock(html: string, open: number, name: string): number {
  let close = html.indexOf("</", open + 1);
  while (close !== -1) {
    if (startsWithIgnoreCase(html, close + 2, name)) {
      const end = html.indexOf(">", close);
      return end === -1 ? html.length : end + 1;
    }
    close = html.indexOf("</", close + 2);
  }
  return html.length;
}

/** Removes style and script blocks in one pass. */
export function dropBlocks(html: string): string {
  let out = "";
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    if (open === -1) return out + html.slice(at);
    out += html.slice(at, open);
    const name = blockNameAt(html, open);
    if (name === null) {
      out += "<";
      at = open + 1;
    } else {
      at = endOfBlock(html, open, name);
    }
  }
  return out;
}

/** Replaces each tag with a space in one pass; a `<` that never closes is kept as text. */
export function readableText(html: string): string {
  let out = "";
  let at = 0;
  while (at < html.length) {
    const open = html.indexOf("<", at);
    const close = open === -1 ? -1 : html.indexOf(">", open + 1);
    if (close === -1) return out + html.slice(at);
    out += `${html.slice(at, open)} `;
    at = close + 1;
  }
  return out;
}

function decodeEntities(value: string): string {
  return value.replace(ENTITY, (entity) => ENTITY_TEXT[entity.toLowerCase()] ?? entity);
}

function trimTrailingPunctuation(link: string): string {
  let end = link.length;
  while (end > 0 && TRAILING_PUNCTUATION.has(link.charAt(end - 1))) end -= 1;
  return link.slice(0, end);
}

/** Links from the text as written and from the html with its entities decoded, without repeats. */
export function extractionLinks(text: string, html: string): string[] {
  const fromText = text.match(LINK) ?? [];
  const fromHtml = (html.match(LINK) ?? []).map(decodeEntities);
  const trimmed = [...fromText, ...fromHtml].map(trimTrailingPunctuation);
  return [...new Set(trimmed)].slice(0, MAILBOX_LIMITS.extractedMax);
}
