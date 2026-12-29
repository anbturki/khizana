const MCP_PATH = "/mcp";
const MCP_SERVER_NAME = "khizana";
/** Where agents connect: NEXT_PUBLIC_MCP_URL when set, else /mcp on the web origin. */
export function mcpServerUrl(origin: string): string {
  const configured = process.env.NEXT_PUBLIC_MCP_URL;
  if (configured !== undefined && configured !== "") return configured;
  return new URL(MCP_PATH, origin).toString();
}

const CLAUDE_CONNECTORS_URL = "https://claude.ai/customize/connectors";

/**
 * Opens claude.ai's Add custom connector dialog with the name and URL filled in; the person still
 * confirms there. Format: https://claude.com/docs/connectors/custom/add-unlisted
 */
export function claudeConnectorLink(url: string): string {
  const link = new URL(CLAUDE_CONNECTORS_URL);
  link.searchParams.set("modal", "add-custom-connector");
  link.searchParams.set("connectorName", MCP_SERVER_NAME);
  link.searchParams.set("connectorUrl", url);
  return link.toString();
}

// Syntax per https://code.claude.com/docs/en/mcp and `claude mcp add --help` ("-H, --header <header...>").
export function claudeCodeCommand(url: string, key: string): string {
  return `claude mcp add --transport http ${MCP_SERVER_NAME} ${url} --header "Authorization: Bearer ${key}"`;
}
