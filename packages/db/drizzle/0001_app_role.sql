-- The app connects as khizana_app, which reads and writes rows but never changes the schema.
-- Setup creates the role with LOGIN and a password first; without it a NOLOGIN stand-in gives the
-- grants a target, so no password is ever written here.
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'khizana_app') THEN
    CREATE ROLE "khizana_app" NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE;
  END IF;
END
$$;
--> statement-breakpoint
REVOKE CREATE ON SCHEMA "public" FROM PUBLIC;
--> statement-breakpoint
GRANT USAGE ON SCHEMA "public" TO "khizana_app";
--> statement-breakpoint
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA "public" TO "khizana_app";
--> statement-breakpoint
GRANT USAGE ON ALL SEQUENCES IN SCHEMA "public" TO "khizana_app";
--> statement-breakpoint
-- Default privileges belong to the role running this, so every later migration runs as the same owner.
ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "khizana_app";
--> statement-breakpoint
ALTER DEFAULT PRIVILEGES IN SCHEMA "public" GRANT USAGE ON SEQUENCES TO "khizana_app";
--> statement-breakpoint
-- The startup check for pending migrations reads the ledger as the app role.
GRANT USAGE ON SCHEMA "drizzle" TO "khizana_app";
--> statement-breakpoint
GRANT SELECT ON TABLE "drizzle"."__drizzle_migrations" TO "khizana_app";
