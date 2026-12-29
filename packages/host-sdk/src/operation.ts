import type {
  HostPermission,
  HttpMethod,
  OperationAccess,
  ResourceRef,
} from "@khizana/shared/host";
import type { z } from "zod";
import type { MiniAppContext } from "./context";

export interface OperationHttpBinding {
  readonly method: HttpMethod;
  readonly path: `/${string}`;
}

export interface OperationTelegramBinding {
  readonly command: string;
  readonly description: string;
}

export interface OperationSpec<I extends z.ZodType = z.ZodType, O extends z.ZodType = z.ZodType> {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly access: OperationAccess;
  /** A destructive operation's input must carry `confirm: z.literal(true)`. */
  readonly destructive: boolean;
  readonly input: I;
  readonly output: O;
  readonly http?: OperationHttpBinding;
  readonly telegram?: OperationTelegramBinding;
}

export function mcpToolName(toolsPrefix: string, operationId: string): string {
  return `${toolsPrefix}_${operationId}`;
}

export function defineOperationSpec<const S extends OperationSpec>(spec: S): S {
  return spec;
}

export interface OperationHandlers<
  R extends HostPermission,
  P extends HostPermission,
  I extends z.ZodType,
  O extends z.ZodType,
> {
  // Method syntax, not property syntax: method parameters are checked bivariantly, which lets an
  // operation with narrower schemas sit in a `readonly Operation<R, P>[]` without an erased type.
  handle(ctx: MiniAppContext<R, P>, input: z.infer<I>): Promise<z.infer<O>>;
  parseTelegram?(text: string): unknown;
  formatTelegram?(output: z.infer<O>): string;
  refsOf?(output: z.infer<O>): readonly ResourceRef[];
}

export interface Operation<
  R extends HostPermission,
  P extends HostPermission,
  I extends z.ZodType = z.ZodType,
  O extends z.ZodType = z.ZodType,
> extends OperationHandlers<R, P, I, O> {
  readonly spec: OperationSpec<I, O>;
}

export function bindOperation<
  R extends HostPermission,
  P extends HostPermission,
  I extends z.ZodType,
  O extends z.ZodType,
>(spec: OperationSpec<I, O>, handlers: OperationHandlers<R, P, I, O>): Operation<R, P, I, O> {
  return { ...handlers, spec };
}

/** The host's view of any app's operation: every port may be absent, because grants vary per workspace. */
export type CallableOperation = Operation<never, HostPermission>;

export function toCallable(
  operation: Operation<HostPermission, HostPermission>,
): CallableOperation {
  return operation;
}
