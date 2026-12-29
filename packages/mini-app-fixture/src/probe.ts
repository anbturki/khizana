import type { OwnRef } from "@khizana/host-sdk";
import { PROBE_KIND } from "./spec";

export const FIXTURE_AUDIT_VERBS = {
  indexed: "indexed",
  forgotten: "forgotten",
  touched: "touched",
  swept: "swept",
  received: "received",
} as const;

export function ownProbe(probeId: string): OwnRef {
  return { kind: PROBE_KIND, id: probeId };
}
