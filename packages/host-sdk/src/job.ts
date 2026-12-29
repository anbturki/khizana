import type { JsonValue } from "@anbase/errors";
import type { HostPermission, RecurrenceTarget, ResourceRef } from "@khizana/shared/host";
import type { z } from "zod";
import type { MiniAppContext } from "./context";

/** A recurring job has no caller to supply input, so its schema must accept this. */
export const RECURRING_JOB_INPUT: { readonly [key: string]: JsonValue } = {};

export interface RecurringSchedule {
  /** Five-field cron, evaluated in UTC. */
  readonly cron: string;
  readonly target: RecurrenceTarget;
}

export interface JobSpec<I extends z.ZodType = z.ZodType> {
  readonly id: string;
  readonly description: string;
  readonly input: I;
  /** The host keeps one schedule of it per installation. */
  readonly recurring?: RecurringSchedule;
}

export interface Job<
  R extends HostPermission,
  P extends HostPermission,
  I extends z.ZodType = z.ZodType,
> {
  readonly spec: JobSpec<I>;
  /** Retried on a transient failure, so it must be idempotent. */
  handle(ctx: MiniAppContext<R, P>, input: z.infer<I>): Promise<void>;
}

export function bindJob<R extends HostPermission, P extends HostPermission, I extends z.ZodType>(
  spec: JobSpec<I>,
  handle: Job<R, P, I>["handle"],
): Job<R, P, I> {
  return { spec, handle };
}

export interface DeliveredEvent {
  readonly id: string;
  readonly name: string;
  readonly app: string;
  readonly occurredAt: string;
  readonly subject: ResourceRef | null;
  readonly data: { readonly [key: string]: JsonValue };
}

export interface EventSubscriber<R extends HostPermission, P extends HostPermission> {
  /** One of the manifest's `events.subscribes`. */
  readonly event: string;
  /** Retried on a transient failure, so it must be idempotent. */
  handle(ctx: MiniAppContext<R, P>, event: DeliveredEvent): Promise<void>;
}
