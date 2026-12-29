import {
  AGENT_CLIENT_KINDS,
  AGENT_NAME_MAX_CHARS,
  AGENT_VERSION_MAX_CHARS,
  type AgentClientKind,
  type AgentIdentity,
} from "@khizana/shared/host";

/** What a client said about itself: MCP `clientInfo`, or a `User-Agent` product token. */
export interface ReportedClient {
  readonly name: string;
  readonly version: string | null;
}

export interface ReportedAgent {
  readonly clientInfo: ReportedClient | null;
  readonly userAgent: string | null;
}

/** Names the agent behind a request. Reported names are display text, never an authority. */
export interface AgentIdentityResolver {
  resolve(reported: ReportedAgent): AgentIdentity | undefined;
}

const [CLAUDE, CLAUDE_CODE, CODEX, CHATGPT, OTHER] = AGENT_CLIENT_KINDS;

interface KindRule {
  readonly kind: AgentClientKind;
  readonly matches: (normalized: string) => boolean;
}

// First match wins, so the narrower Claude Code rule sits above the Claude one.
const KIND_RULES: readonly KindRule[] = [
  { kind: CLAUDE_CODE, matches: (name) => name.includes("claudecode") },
  { kind: CLAUDE, matches: (name) => name === "claudeai" || name.startsWith("anthropic") },
  { kind: CODEX, matches: (name) => name.includes("codex") },
  // Unverified: no OpenAI document names ChatGPT's clientInfo; check the logged real values.
  { kind: CHATGPT, matches: (name) => name.includes("chatgpt") || name.includes("openai") },
];

const NON_ALPHANUMERIC = /[^a-z0-9]/g;
const CONTROL_CHARACTERS = /\p{Cc}/gu;
const WHITESPACE = /\s+/;
const PRODUCT_VERSION_SEPARATOR = "/";

function kindOf(name: string): AgentClientKind {
  const normalized = name.toLowerCase().replace(NON_ALPHANUMERIC, "");
  return KIND_RULES.find((rule) => rule.matches(normalized))?.kind ?? OTHER;
}

function displayText(value: string, maxChars: number): string {
  return value.replace(CONTROL_CHARACTERS, "").trim().slice(0, maxChars).trim();
}

function identityOf(client: ReportedClient): AgentIdentity | undefined {
  const name = displayText(client.name, AGENT_NAME_MAX_CHARS);
  if (name === "") return undefined;
  const version = displayText(client.version ?? "", AGENT_VERSION_MAX_CHARS);
  return { kind: kindOf(name), name, version: version === "" ? undefined : version };
}

function productToken(userAgent: string): ReportedClient {
  const [token = ""] = userAgent.trim().split(WHITESPACE);
  const [name = "", version = null] = token.split(PRODUCT_VERSION_SEPARATOR);
  return { name, version };
}

/**
 * `clientInfo` first. A `User-Agent` counts only when it names a known agent: generic HTTP
 * libraries would otherwise show as agents.
 */
export function createAgentIdentityResolver(): AgentIdentityResolver {
  return {
    resolve({ clientInfo, userAgent }) {
      if (clientInfo !== null) return identityOf(clientInfo);
      if (userAgent === null) return undefined;
      const fromHeader = identityOf(productToken(userAgent));
      return fromHeader?.kind === OTHER ? undefined : fromHeader;
    },
  };
}
