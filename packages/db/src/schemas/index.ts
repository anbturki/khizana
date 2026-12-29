// Drizzle table schemas live here. One file per table or domain
// (e.g. user.ts, account.ts). Each file exports its pgTable instance
// and any inferred types, then re-export from this barrel. @anbase/db's
// primaryId/timestamps/softDelete column helpers cover the common columns.
//
// Example:
//   export * from "./user";
export * from "./app";
export * from "./audit";
export * from "./auth";
