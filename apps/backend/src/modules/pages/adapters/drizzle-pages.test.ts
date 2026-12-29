import { organization, user } from "@khizana/db/schemas";
import { inRolledBackTransaction } from "../../shared/testing/host-database";
import { describePageStoreContract } from "../testing/page-store.contract";
import { createDrizzlePages } from "./drizzle-pages";
import { PAGE_KIND_ADAPTERS } from "./page-kinds";

describePageStoreContract("postgres", (work) =>
  inRolledBackTransaction((exec) =>
    work({
      pages: createDrizzlePages(exec, PAGE_KIND_ADAPTERS),
      async workspace() {
        const id = crypto.randomUUID();
        await exec
          .insert(organization)
          .values({ id, name: id, slug: `ws-${id}`, createdAt: new Date() });
        return id;
      },
      async member() {
        const id = crypto.randomUUID();
        await exec.insert(user).values({ id, name: "page probe", email: `${id}@example.test` });
        return id;
      },
    }),
  ),
);
