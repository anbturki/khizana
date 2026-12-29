import { z } from "zod";
import { AGENT_CLIENT_KINDS } from "./constants";

export const AGENT_NAME_MAX_CHARS = 64;
export const AGENT_VERSION_MAX_CHARS = 32;

/** The agent behind a call as the client reported it: display text only, never an authority. */
export const agentIdentitySchema = z.object({
  kind: z.enum(AGENT_CLIENT_KINDS),
  name: z.string().trim().min(1).max(AGENT_NAME_MAX_CHARS),
  version: z.string().trim().min(1).max(AGENT_VERSION_MAX_CHARS).optional(),
});
export type AgentIdentity = z.infer<typeof agentIdentitySchema>;

/** An identity read back from storage: a missing or malformed value reads as no agent. */
export const storedAgentIdentitySchema = agentIdentitySchema.nullable().catch(null);
