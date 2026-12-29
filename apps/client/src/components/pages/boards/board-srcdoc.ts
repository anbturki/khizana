import { BOARD_BRIDGE_SCRIPT } from "@/features/pages/canvas-bridge";

// Images and media only from data: in every mode, so neither markup nor a CSS url() can beacon.
const BASE_DIRECTIVES = [
  "default-src 'none'",
  "style-src 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com data:",
  "img-src data:",
  "media-src data:",
  "base-uri 'none'",
  "form-action 'none'",
] as const;

/** The policy a read-only board carries: no scripts, no network calls, no frames, no forms. */
export const BOARD_CSP = BASE_DIRECTIVES.join("; ");

const NONCE_BYTES = 16;

function escapeAttribute(value: string): string {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;");
}

// A `<` can never appear in valid CSS outside a string, and `\3c ` is the same character there,
// so this keeps `</style>` in the shared styles from closing the element.
function escapeStyles(styles: string): string {
  return styles.replaceAll("<", "\\3c ");
}

function cspMeta(policy: string): string {
  return `<meta http-equiv="Content-Security-Policy" content="${escapeAttribute(policy)}">`;
}

/**
 * Board markup is untrusted (people and agents write it), so it never enters the host document.
 * The policy comes first so nothing in the styles or the board can run before it applies.
 */
export function boardSrcdoc(styles: string, html: string): string {
  return `<!doctype html><html><head>${cspMeta(BOARD_CSP)}<style>${escapeStyles(styles)}</style></head><body>${html}</body></html>`;
}

/** 128 random bits, fresh for every render of an editable board. */
export function createNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(NONCE_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** A board in the editor: the read policy plus the bridge script, the only script it may run. */
export function editableBoardSrcdoc(styles: string, html: string, nonce: string): string {
  const policy = `${BOARD_CSP}; script-src 'nonce-${nonce}'`;
  return `<!doctype html><html><head>${cspMeta(policy)}<script nonce="${nonce}">${BOARD_BRIDGE_SCRIPT}</script><style>${escapeStyles(styles)}</style></head><body>${html}</body></html>`;
}

/**
 * A srcdoc frame inherits the host page's CSP, so the day the host sends one its script-src must
 * list this hash or the bridge stops running. The host sends no CSP today.
 */
export async function bridgeScriptHash(): Promise<string> {
  const bytes = new TextEncoder().encode(BOARD_BRIDGE_SCRIPT);
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return `'sha256-${btoa(String.fromCharCode(...digest))}'`;
}
