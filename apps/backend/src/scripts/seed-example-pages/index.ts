import { parseArgs } from "node:util";
import { createLogger } from "@anbase/logger";
import { database } from "@khizana/db";
import { member, organization, user } from "@khizana/db/schemas";
import { config } from "@khizana/shared/config";
import { type AuditSource, PERSONAL_WORKSPACE_SLUG_PREFIX } from "@khizana/shared/host";
import { and, eq } from "drizzle-orm";
import { createHost } from "../../host/create-host";
import { loadHostEnv } from "../../host/host-env";
import { lazyObjectStore } from "../../host/lazy-object-store";
import { toSessionActor } from "../../host/session-actor";
import { auth } from "../../lib/auth";
import { email } from "../../lib/email";
import { organizationGuard } from "../../lib/organization-guard";
import { fileStoreAdapter } from "../../lib/storage-settings";
import { type CallContext, MINI_APP_SCOPE_ALL } from "../../modules/shared/call-context";
import { EXAMPLE_SPACES } from "./example-spaces";
import { createSeedClock, seedExamples } from "./seed-pages";
import { unpinSeededSpaces } from "./unpin-seeded";

const LOCAL_HOSTS = ["localhost", "127.0.0.1"];
const SEED_SOURCE = "api" satisfies AuditSource;
const USAGE =
  "Usage: bun run db:seed:pages --email <member email> [--workspace <workspace id>] [--refresh-boards] [--unpin-seeded]";

const logger = createLogger({ name: "seed-example-pages" });

function requireLocalDatabase(): void {
  const url = config.database.url;
  if (url === undefined) throw new Error("DATABASE_URL is not set.");
  const { hostname } = new URL(url);
  if (!LOCAL_HOSTS.includes(hostname)) {
    throw new Error(`Refusing to seed ${hostname}: example pages go to the local database only.`);
  }
}

async function findUser(address: string) {
  const [found] = await database.db.select().from(user).where(eq(user.email, address));
  if (found === undefined) {
    throw new Error(`No user ${address}. Sign in once on the local web app to create the user.`);
  }
  return found;
}

/** The named workspace, or the member's personal one. */
async function findWorkspaceId(userId: string, workspaceId: string | undefined): Promise<string> {
  const target =
    workspaceId === undefined
      ? eq(organization.slug, `${PERSONAL_WORKSPACE_SLUG_PREFIX}${userId}`)
      : eq(organization.id, workspaceId);
  const [found] = await database.db
    .select({ id: organization.id })
    .from(organization)
    .innerJoin(member, eq(member.organizationId, organization.id))
    .where(and(eq(member.userId, userId), target));
  if (found === undefined) throw new Error("That user is not a member of the workspace.");
  return found.id;
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      email: { type: "string" },
      workspace: { type: "string" },
      "refresh-boards": { type: "boolean", default: false },
      "unpin-seeded": { type: "boolean", default: false },
    },
  });
  if (values.email === undefined) throw new Error(USAGE);
  requireLocalDatabase();

  const seedUser = await findUser(values.email);
  const workspaceId = await findWorkspaceId(seedUser.id, values.workspace);
  const clock = createSeedClock();
  const host = createHost({
    db: database.db,
    logger,
    env: loadHostEnv(process.env),
    resolveActor: async () => null,
    objectStore: lazyObjectStore(
      fileStoreAdapter(),
      async () => (await import("../../lib/storage")).storage,
    ),
    email,
    membershipGuard: organizationGuard,
    organizationApi: auth.api,
    clock: clock.now,
  });
  const ctx: CallContext = {
    actor: toSessionActor(seedUser),
    workspaceId,
    requestId: `seed-${crypto.randomUUID()}`,
    source: SEED_SOURCE,
    miniAppScope: MINI_APP_SCOPE_ALL,
  };
  const { pages, spaces } = host.useCases;
  if (values["unpin-seeded"]) {
    const unpinned = await unpinSeededSpaces(spaces, ctx);
    logger.info({ workspaceId, ...unpinned }, "seeded space pins removed");
    return;
  }
  const report = await seedExamples(
    { pages, spaces, ctx, clock, refreshBoards: values["refresh-boards"] },
    EXAMPLE_SPACES,
  );
  logger.info({ workspaceId, ...report }, "example pages seeded");
}

try {
  await main();
} finally {
  await database.queryClient.end();
}
