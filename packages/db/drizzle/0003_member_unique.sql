-- One membership per person and workspace. The auth schema is generated, so the index lives here.
CREATE UNIQUE INDEX IF NOT EXISTS "member_organization_id_user_id_uidx" ON "member" ("organization_id", "user_id");
