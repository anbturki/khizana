import { createAuditTable } from "@anbase/audit";

// Append-only: triggers in the audit migration refuse UPDATE, DELETE and TRUNCATE.
export const auditEvents = createAuditTable({
  tableName: "audit_events",
  scopeColumn: "workspace_id",
});
