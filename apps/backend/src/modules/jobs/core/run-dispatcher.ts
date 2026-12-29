export const RUN_DISPATCHER_KINDS = ["durable"] as const;
export type RunDispatcherKind = (typeof RUN_DISPATCHER_KINDS)[number];
