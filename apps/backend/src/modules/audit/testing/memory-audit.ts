import type { MemoryTransaction } from "../../shared/testing/memory-unit-of-work";
import type { AuditEvent, AuditPort } from "../core/audit-port";

export interface MemoryAuditLog {
  readonly events: readonly AuditEvent[];
  /** Appends at once, like the failure sink outside a transaction. */
  readonly sink: AuditPort;
  inTransaction(tx: MemoryTransaction): AuditPort;
}

export function createMemoryAuditLog(): MemoryAuditLog {
  const events: AuditEvent[] = [];
  return {
    get events() {
      return [...events];
    },
    sink: {
      async append(event) {
        events.push(event);
      },
    },
    inTransaction(tx) {
      return {
        async append(event) {
          tx.onCommit(() => events.push(event));
        },
      };
    },
  };
}
