import { afterEach, describe, expect, test } from "bun:test";
import { claudeCodeCommand, claudeConnectorLink, mcpServerUrl } from "./mcp-config";

const URL_KEY = "NEXT_PUBLIC_MCP_URL";
const original = process.env[URL_KEY];
const HOST = "https://khizana.example.test";
const ENDPOINT = "https://khizana.example.test/mcp";

afterEach(() => {
  if (original === undefined) delete process.env[URL_KEY];
  else process.env[URL_KEY] = original;
});

describe("MCP connection details", () => {
  test("the server URL defaults to /mcp on the web origin", () => {
    delete process.env[URL_KEY];
    expect(mcpServerUrl(HOST)).toBe(ENDPOINT);
  });

  test("configuration overrides the default", () => {
    process.env[URL_KEY] = "https://mcp.example.test/mcp";
    expect(mcpServerUrl(HOST)).toBe("https://mcp.example.test/mcp");
  });

  test("the Claude Code command sends the key as a bearer", () => {
    expect(claudeCodeCommand(ENDPOINT, "khizana_123")).toBe(
      'claude mcp add --transport http khizana https://khizana.example.test/mcp --header "Authorization: Bearer khizana_123"',
    );
  });
});

describe("claudeConnectorLink", () => {
  test("opens the add-custom-connector dialog with the name and the encoded server URL", () => {
    const link = new URL(claudeConnectorLink("https://khizana.example/mcp"));
    expect(link.origin + link.pathname).toBe("https://claude.ai/customize/connectors");
    expect(link.searchParams.get("modal")).toBe("add-custom-connector");
    expect(link.searchParams.get("connectorName")).toBe("khizana");
    expect(link.searchParams.get("connectorUrl")).toBe("https://khizana.example/mcp");
  });
});
