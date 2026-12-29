import { createElysiaApp } from "@anbase/elysia";
import { build } from "./app";
import { handleInboundEmail } from "./host/inbound-email-entrypoint";
import { around } from "./lib/bindings";

const worker = createElysiaApp("cloudflare-worker", build, { around });

export default { fetch: worker.fetch, email: handleInboundEmail };
export { HostJobs } from "./host/workflow-entrypoint";
