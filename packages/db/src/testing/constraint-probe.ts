import { expect } from "bun:test";
import type { Sql } from "postgres";
import { rolledBack } from "./database";
import { type Seed, withWorkspace } from "./fixtures";

export interface ConstraintProbe {
  /** Runs in a rolled-back transaction under a fresh workspace id that has no workspace row. */
  inWorkspace(work: Seed): Promise<void>;
  /** As `inWorkspace`, with the workspace row inserted first. */
  inTenant(work: Seed): Promise<void>;
  expectViolation(work: Seed, code: string, constraint: string): Promise<void>;
  expectTenantViolation(work: Seed, code: string, constraint: string): Promise<void>;
}

export function constraintProbe(sql: Sql): ConstraintProbe {
  const inWorkspace = (work: Seed) => rolledBack(sql, (tx) => work(tx, crypto.randomUUID()));
  const inTenant = (work: Seed) => inWorkspace(withWorkspace(work));

  return {
    inWorkspace,
    inTenant,
    async expectViolation(work, code, constraint) {
      await expect(inWorkspace(work)).rejects.toMatchObject({ code, constraint_name: constraint });
    },
    async expectTenantViolation(work, code, constraint) {
      await expect(inTenant(work)).rejects.toMatchObject({ code, constraint_name: constraint });
    },
  };
}
