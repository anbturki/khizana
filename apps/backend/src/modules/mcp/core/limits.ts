const SECONDS_PER_DAY = 86_400;
const KEY_LIFETIME_DAYS = 90;

export const MCP_LIMITS = {
  keyLifetimeSeconds: KEY_LIFETIME_DAYS * SECONDS_PER_DAY,
  connectionsPerMember: 25,
  // The key takes the connection's name, and better-auth's api-key plugin allows 32 characters.
  connectionNameChars: 32,
  miniAppsPerConnection: 20,
  appIdChars: 64,
  requestsPerWindow: 120,
  rateWindowMs: 60_000,
  toolNameChars: 128,
  requestBodyBytes: 1_048_576,
  resourceLinksPerResult: 25,
  auditTargetsPerCall: 50,
} as const;
