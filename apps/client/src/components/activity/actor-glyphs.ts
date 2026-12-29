import type { ActorKind } from "@khizana/shared/host";
import { Bot, Clock, Cog, type LucideIcon, MessageCircle, User } from "lucide-react";

export const ACTOR_GLYPHS = {
  user: User,
  system: Cog,
  mcp_client: Bot,
  telegram: MessageCircle,
  job: Clock,
} as const satisfies Record<ActorKind, LucideIcon>;
