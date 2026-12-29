CREATE TABLE "audit_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"occurred_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"recorded_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"workspace_id" text,
	"action" text NOT NULL,
	"actor_kind" text NOT NULL,
	"actor_id" text NOT NULL,
	"targets" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"surface" text NOT NULL,
	"request_id" text NOT NULL,
	"version" integer NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"idempotency_key" text
);
--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "apikey" (
	"id" text PRIMARY KEY NOT NULL,
	"config_id" text DEFAULT 'default' NOT NULL,
	"name" text,
	"start" text,
	"reference_id" text NOT NULL,
	"prefix" text,
	"key" text NOT NULL,
	"refill_interval" integer,
	"refill_amount" integer,
	"last_refill_at" timestamp,
	"enabled" boolean DEFAULT true,
	"rate_limit_enabled" boolean DEFAULT true,
	"rate_limit_time_window" integer DEFAULT 86400000,
	"rate_limit_max" integer DEFAULT 10,
	"request_count" integer DEFAULT 0,
	"remaining" integer,
	"last_request" timestamp,
	"expires_at" timestamp,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL,
	"permissions" text,
	"metadata" text
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"email" text NOT NULL,
	"role" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"inviter_id" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo" text,
	"created_at" timestamp NOT NULL,
	"metadata" text,
	CONSTRAINT "organization_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"active_organization_id" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_spend" (
	"user_id" text NOT NULL,
	"day" text NOT NULL,
	"micro_usd" bigint NOT NULL,
	"calls" integer NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ai_spend_user_id_day_pk" PRIMARY KEY("user_id","day"),
	CONSTRAINT "ai_spend_day_ck" CHECK ("ai_spend"."day" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "ai_spend_nonnegative_ck" CHECK ("ai_spend"."micro_usd" >= 0 and "ai_spend"."calls" >= 0)
);
--> statement-breakpoint
CREATE TABLE "app_record" (
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"collection" text NOT NULL,
	"scope" text NOT NULL,
	"owner_id" text NOT NULL,
	"id" text NOT NULL,
	"data" jsonb NOT NULL,
	"version" integer NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_record_workspace_id_app_collection_scope_owner_id_id_pk" PRIMARY KEY("workspace_id","app","collection","scope","owner_id","id"),
	CONSTRAINT "app_record_scope_ck" CHECK ("app_record"."scope" in ('member', 'workspace')),
	CONSTRAINT "app_record_owner_ck" CHECK (("app_record"."scope" = 'member') = ("app_record"."owner_id" <> '')),
	CONSTRAINT "app_record_version_ck" CHECK ("app_record"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "backup_snapshot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"run_id" text NOT NULL,
	"snapshot_date" text NOT NULL,
	"target" text NOT NULL,
	"status" text NOT NULL,
	"object_count" integer NOT NULL,
	"byte_count" bigint NOT NULL,
	"location" text,
	"error_code" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "backup_snapshot_run_target_uq" UNIQUE("workspace_id","run_id","target"),
	CONSTRAINT "backup_snapshot_target_ck" CHECK ("backup_snapshot"."target" in ('s3', 'github')),
	CONSTRAINT "backup_snapshot_status_ck" CHECK ("backup_snapshot"."status" in ('succeeded', 'failed')),
	CONSTRAINT "backup_snapshot_date_ck" CHECK ("backup_snapshot"."snapshot_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
	CONSTRAINT "backup_snapshot_counts_ck" CHECK ("backup_snapshot"."object_count" >= 0 and "backup_snapshot"."byte_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "import_run" (
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"importer" text NOT NULL,
	"content_sha256" text NOT NULL,
	"item_count" integer NOT NULL,
	"result" jsonb NOT NULL,
	"imported_by" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "import_run_workspace_id_app_importer_content_sha256_pk" PRIMARY KEY("workspace_id","app","importer","content_sha256"),
	CONSTRAINT "import_run_sha_ck" CHECK ("import_run"."content_sha256" ~ '^[0-9a-f]{64}$')
);
--> statement-breakpoint
CREATE TABLE "file" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"status" text NOT NULL,
	"record_kind" text,
	"record_id" text,
	"name" text NOT NULL,
	"mime_type" text NOT NULL,
	"byte_size" bigint NOT NULL,
	"sha256" text,
	"storage_key" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"attached_at" timestamp (3) with time zone,
	"deleted_at" timestamp (3) with time zone,
	"purged_at" timestamp (3) with time zone,
	CONSTRAINT "file_storage_key_uq" UNIQUE("storage_key"),
	CONSTRAINT "file_status_ck" CHECK ("file"."status" in ('pending', 'staged', 'attached', 'deleted')),
	CONSTRAINT "file_byte_size_ck" CHECK ("file"."byte_size" >= 0),
	CONSTRAINT "file_record_ck" CHECK (num_nulls("file"."record_kind", "file"."record_id") in (0, 2)),
	CONSTRAINT "file_attached_ck" CHECK (not ("file"."status" in ('attached')) or ("file"."record_id" is not null and "file"."attached_at" is not null)),
	CONSTRAINT "file_stored_ck" CHECK (not ("file"."status" in ('staged', 'attached')) or "file"."sha256" is not null),
	CONSTRAINT "file_deleted_ck" CHECK (("file"."status" in ('deleted')) = ("file"."deleted_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "file_usage" (
	"workspace_id" text PRIMARY KEY NOT NULL,
	"used_bytes" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "file_usage_used_bytes_ck" CHECK ("file_usage"."used_bytes" >= 0)
);
--> statement-breakpoint
CREATE TABLE "event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"name" text NOT NULL,
	"subject_app" text,
	"subject_kind" text,
	"subject_id" text,
	"data" jsonb NOT NULL,
	"actor_kind" text NOT NULL,
	"actor_id" text NOT NULL,
	"actor_user_id" text,
	"request_id" text NOT NULL,
	"publisher_audience" text DEFAULT 'owners_only' NOT NULL,
	"hops" integer DEFAULT 0 NOT NULL,
	"occurred_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "event_actor_kind_ck" CHECK ("event"."actor_kind" in ('user', 'system', 'mcp_client', 'telegram', 'job')),
	CONSTRAINT "event_subject_ck" CHECK (num_nulls("event"."subject_app", "event"."subject_kind", "event"."subject_id") in (0, 3)),
	CONSTRAINT "event_data_object_ck" CHECK (jsonb_typeof("event"."data") = 'object'),
	CONSTRAINT "event_publisher_audience_ck" CHECK ("event"."publisher_audience" in ('all_members', 'owners_only')),
	CONSTRAINT "event_hops_ck" CHECK ("event"."hops" >= 0)
);
--> statement-breakpoint
CREATE TABLE "job_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"handler_kind" text NOT NULL,
	"handler" text NOT NULL,
	"trigger_kind" text NOT NULL,
	"trigger_id" text NOT NULL,
	"due_at" timestamp (3) with time zone NOT NULL,
	"input" jsonb NOT NULL,
	"run_as_user_id" text,
	"status" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"recoveries" integer DEFAULT 0 NOT NULL,
	"last_error_code" text,
	"dispatched_at" timestamp (3) with time zone,
	"finished_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "job_run_trigger_uq" UNIQUE("workspace_id","trigger_kind","trigger_id","app","due_at"),
	CONSTRAINT "job_run_handler_kind_ck" CHECK ("job_run"."handler_kind" in ('app_job', 'app_subscriber', 'platform')),
	CONSTRAINT "job_run_trigger_kind_ck" CHECK ("job_run"."trigger_kind" in ('schedule', 'event', 'host')),
	CONSTRAINT "job_run_status_ck" CHECK ("job_run"."status" in ('pending', 'dispatched', 'running', 'succeeded', 'failed', 'skipped')),
	CONSTRAINT "job_run_attempts_ck" CHECK ("job_run"."attempts" >= 0),
	CONSTRAINT "job_run_recoveries_ck" CHECK ("job_run"."recoveries" >= 0),
	CONSTRAINT "job_run_platform_app_ck" CHECK (("job_run"."handler_kind" in ('platform')) = ("job_run"."app" in ('platform'))),
	CONSTRAINT "job_run_platform_handler_ck" CHECK (not ("job_run"."handler_kind" in ('platform')) or "job_run"."handler" in ('notify.deliver', 'files.purge', 'backup.run')),
	CONSTRAINT "job_run_run_as_ck" CHECK (("job_run"."handler_kind" in ('platform')) = ("job_run"."run_as_user_id" is null)),
	CONSTRAINT "job_run_finished_ck" CHECK (("job_run"."status" in ('succeeded', 'failed', 'skipped')) = ("job_run"."finished_at" is not null))
);
--> statement-breakpoint
CREATE TABLE "schedule" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"job" text NOT NULL,
	"key" text NOT NULL,
	"kind" text NOT NULL,
	"next_run_at" timestamp (3) with time zone NOT NULL,
	"cron" text,
	"input" jsonb NOT NULL,
	"run_as_user_id" text NOT NULL,
	"status" text NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_kind_ck" CHECK ("schedule"."kind" in ('once', 'recurring')),
	CONSTRAINT "schedule_status_ck" CHECK ("schedule"."status" in ('active', 'done', 'cancelled')),
	CONSTRAINT "schedule_cron_ck" CHECK (("schedule"."kind" in ('recurring')) = ("schedule"."cron" is not null))
);
--> statement-breakpoint
CREATE TABLE "link" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"from_app" text NOT NULL,
	"from_kind" text NOT NULL,
	"from_id" text NOT NULL,
	"to_app" text NOT NULL,
	"to_kind" text NOT NULL,
	"to_id" text NOT NULL,
	"to_version" text,
	"kind" text NOT NULL,
	"origin" text NOT NULL,
	"target_state" text DEFAULT 'live' NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp (3) with time zone,
	CONSTRAINT "link_origin_ck" CHECK ("link"."origin" in ('mention', 'manual', 'system')),
	CONSTRAINT "link_target_state_ck" CHECK ("link"."target_state" in ('live', 'deleted')),
	CONSTRAINT "link_not_self_ck" CHECK (("link"."from_app", "link"."from_kind", "link"."from_id") <> ("link"."to_app", "link"."to_kind", "link"."to_id"))
);
--> statement-breakpoint
CREATE TABLE "mail_domain" (
	"workspace_id" text NOT NULL,
	"name" text PRIMARY KEY NOT NULL,
	"app" text NOT NULL,
	"claimed_by" text,
	"claimed_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"inbound_ready" boolean DEFAULT false NOT NULL,
	"sending_ready" boolean DEFAULT false NOT NULL,
	"checked_at" timestamp (3) with time zone,
	CONSTRAINT "mail_domain_name_lower_ck" CHECK ("mail_domain"."name" = lower("mail_domain"."name"))
);
--> statement-breakpoint
CREATE TABLE "mail_domain_provision" (
	"workspace_id" text NOT NULL,
	"name" text PRIMARY KEY NOT NULL,
	"zone_id" text NOT NULL,
	"provisioned_by" text,
	"provisioned_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mail_domain_provision_name_lower_ck" CHECK ("mail_domain_provision"."name" = lower("mail_domain_provision"."name"))
);
--> statement-breakpoint
CREATE TABLE "mcp_agent" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"client_name" text,
	"scopes" text[] NOT NULL,
	"mini_apps" text[],
	"first_seen_at" timestamp (3) with time zone NOT NULL,
	"last_seen_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "mcp_agent_member_kind_uq" UNIQUE("workspace_id","user_id","kind"),
	CONSTRAINT "mcp_agent_kind_ck" CHECK ("mcp_agent"."kind" in ('cloudflare_access')),
	CONSTRAINT "mcp_agent_scopes_ck" CHECK ("mcp_agent"."scopes" <@ array['read', 'write']::text[])
);
--> statement-breakpoint
CREATE TABLE "mcp_connection" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"api_key_id" text NOT NULL,
	"name" text NOT NULL,
	"scopes" text[] NOT NULL,
	"mini_apps" text[],
	"revoked_at" timestamp (3) with time zone,
	"revoked_by" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mcp_connection_api_key_uq" UNIQUE("api_key_id"),
	CONSTRAINT "mcp_connection_scopes_ck" CHECK ("mcp_connection"."scopes" <@ array['read', 'write']::text[]),
	CONSTRAINT "mcp_connection_scopes_present_ck" CHECK (cardinality("mcp_connection"."scopes") > 0)
);
--> statement-breakpoint
CREATE TABLE "mini_app_installation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"status" text NOT NULL,
	"audience" text NOT NULL,
	"activation_policy" text NOT NULL,
	"settings" jsonb NOT NULL,
	"granted_permissions" text[] NOT NULL,
	"granted_for_version" text NOT NULL,
	"granted_by" text NOT NULL,
	"granted_at" timestamp (3) with time zone NOT NULL,
	"installed_version" text NOT NULL,
	"installed_by" text NOT NULL,
	"status_changed_at" timestamp (3) with time zone NOT NULL,
	"purge_after" timestamp (3) with time zone,
	"purged_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mini_app_installation_ws_app_uq" UNIQUE("workspace_id","app"),
	CONSTRAINT "mini_app_installation_status_ck" CHECK ("mini_app_installation"."status" in ('installed', 'disabled', 'uninstalled', 'purge_pending', 'purged')),
	CONSTRAINT "mini_app_installation_audience_ck" CHECK ("mini_app_installation"."audience" in ('all_members', 'owners_only')),
	CONSTRAINT "mini_app_installation_policy_ck" CHECK ("mini_app_installation"."activation_policy" in ('opt_in', 'default_on', 'required')),
	CONSTRAINT "mini_app_installation_permissions_ck" CHECK ("mini_app_installation"."granted_permissions" <@ array['search.write', 'references.read', 'references.write', 'files.read', 'files.write', 'notify.send', 'scheduler.write', 'events.publish', 'reminders.write', 'review.write', 'ai.judge', 'records.write', 'spaces.write', 'email.receive', 'email.send']::text[]),
	CONSTRAINT "mini_app_installation_purge_ck" CHECK (("mini_app_installation"."status" in ('purge_pending')) = ("mini_app_installation"."purge_after" is not null))
);
--> statement-breakpoint
CREATE TABLE "mini_app_member_choice" (
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"user_id" text NOT NULL,
	"choice" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mini_app_member_choice_workspace_id_app_user_id_pk" PRIMARY KEY("workspace_id","app","user_id"),
	CONSTRAINT "mini_app_member_choice_ck" CHECK ("mini_app_member_choice"."choice" in ('shown', 'hidden'))
);
--> statement-breakpoint
CREATE TABLE "notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"recipient_user_id" text NOT NULL,
	"app" text NOT NULL,
	"category" text DEFAULT 'general' NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"subject_kind" text,
	"subject_id" text,
	"key" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp (3) with time zone,
	CONSTRAINT "notification_subject_ck" CHECK (num_nulls("notification"."subject_kind", "notification"."subject_id") in (0, 2)),
	CONSTRAINT "notification_category_ck" CHECK ("notification"."category" in ('general', 'reminder', 'agent_activity'))
);
--> statement-breakpoint
CREATE TABLE "notification_setting" (
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"app" text NOT NULL,
	"category" text DEFAULT 'all' NOT NULL,
	"channel" text NOT NULL,
	"enabled" boolean NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_setting_workspace_id_user_id_app_category_channel_pk" PRIMARY KEY("workspace_id","user_id","app","category","channel"),
	CONSTRAINT "notification_setting_category_ck" CHECK ("notification_setting"."category" in ('all', 'general', 'reminder', 'agent_activity')),
	CONSTRAINT "notification_setting_channel_ck" CHECK ("notification_setting"."channel" in ('in_app', 'email', 'telegram', 'push'))
);
--> statement-breakpoint
CREATE TABLE "page" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"space_id" uuid NOT NULL,
	"parent_id" uuid,
	"position" integer NOT NULL,
	"title" text NOT NULL,
	"icon" text,
	"kind" text DEFAULT 'doc' NOT NULL,
	"doc" jsonb NOT NULL,
	"doc_version" integer DEFAULT 1 NOT NULL,
	"created_by" text NOT NULL,
	"updated_by" text NOT NULL,
	"created_agent" jsonb,
	"updated_agent" jsonb,
	"deleted_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_ws_id_uq" UNIQUE("workspace_id","id"),
	CONSTRAINT "page_kind_ck" CHECK ("page"."kind" in ('doc', 'canvas')),
	CONSTRAINT "page_doc_version_ck" CHECK ("page"."doc_version" >= 1),
	CONSTRAINT "page_position_ck" CHECK ("page"."position" >= 0),
	CONSTRAINT "page_not_own_parent_ck" CHECK ("page"."parent_id" is null or "page"."parent_id" <> "page"."id")
);
--> statement-breakpoint
CREATE TABLE "page_version" (
	"workspace_id" text NOT NULL,
	"page_id" uuid NOT NULL,
	"version" integer NOT NULL,
	"doc" jsonb NOT NULL,
	"actor_id" text NOT NULL,
	"agent" jsonb,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "page_version_page_id_version_pk" PRIMARY KEY("page_id","version"),
	CONSTRAINT "page_version_version_ck" CHECK ("page_version"."version" >= 1)
);
--> statement-breakpoint
CREATE TABLE "space" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"root_page_id" uuid NOT NULL,
	"name" text NOT NULL,
	"icon" text,
	"accent" text DEFAULT 'teal' NOT NULL,
	"landing_page_id" uuid,
	"owner_app" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "space_ws_id_uq" UNIQUE("workspace_id","id"),
	CONSTRAINT "space_root_page_uq" UNIQUE("root_page_id"),
	CONSTRAINT "space_accent_ck" CHECK ("space"."accent" in ('teal', 'indigo', 'amber', 'olive', 'rose', 'slate'))
);
--> statement-breakpoint
CREATE TABLE "space_pin" (
	"workspace_id" text NOT NULL,
	"member_id" text NOT NULL,
	"space_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "space_pin_workspace_id_member_id_space_id_pk" PRIMARY KEY("workspace_id","member_id","space_id"),
	CONSTRAINT "space_pin_position_ck" CHECK ("space_pin"."position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "push_subscription" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"expiration_time" timestamp (3) with time zone,
	"user_agent" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"last_success_at" timestamp (3) with time zone,
	"failure_count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "push_subscription_endpoint_ck" CHECK (char_length("push_subscription"."endpoint") <= 2048),
	CONSTRAINT "push_subscription_user_agent_ck" CHECK (char_length("push_subscription"."user_agent") <= 512)
);
--> statement-breakpoint
CREATE TABLE "rate_limit_window" (
	"key" text PRIMARY KEY NOT NULL,
	"window_start" timestamp (3) with time zone NOT NULL,
	"count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "member_time_zone" (
	"user_id" text PRIMARY KEY NOT NULL,
	"time_zone" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reminder_satisfaction" (
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"app" text NOT NULL,
	"key" text NOT NULL,
	"local_date" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_satisfaction_workspace_id_user_id_app_key_local_date_pk" PRIMARY KEY("workspace_id","user_id","app","key","local_date"),
	CONSTRAINT "reminder_satisfaction_date_ck" CHECK ("reminder_satisfaction"."local_date" ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$')
);
--> statement-breakpoint
CREATE TABLE "reminder_setting" (
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"app" text NOT NULL,
	"key" text NOT NULL,
	"enabled" boolean NOT NULL,
	"time_of_day" text NOT NULL,
	"next_fire_at" timestamp (3) with time zone,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reminder_setting_workspace_id_user_id_app_key_pk" PRIMARY KEY("workspace_id","user_id","app","key"),
	CONSTRAINT "reminder_setting_time_ck" CHECK ("reminder_setting"."time_of_day" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$')
);
--> statement-breakpoint
CREATE TABLE "review_card" (
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"app" text NOT NULL,
	"item_kind" text NOT NULL,
	"item_id" text NOT NULL,
	"algorithm" text NOT NULL,
	"algorithm_version" text NOT NULL,
	"state" jsonb NOT NULL,
	"due_at" timestamp (3) with time zone NOT NULL,
	"reps" integer NOT NULL,
	"lapses" integer NOT NULL,
	"last_grade" text NOT NULL,
	"last_reviewed_at" timestamp (3) with time zone NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "review_card_workspace_id_user_id_app_item_kind_item_id_pk" PRIMARY KEY("workspace_id","user_id","app","item_kind","item_id"),
	CONSTRAINT "review_card_algorithm_ck" CHECK ("review_card"."algorithm" in ('fsrs')),
	CONSTRAINT "review_card_grade_ck" CHECK ("review_card"."last_grade" in ('again', 'hard', 'good', 'easy'))
);
--> statement-breakpoint
CREATE TABLE "review_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"user_id" text NOT NULL,
	"app" text NOT NULL,
	"item_kind" text NOT NULL,
	"item_id" text NOT NULL,
	"grade" text NOT NULL,
	"algorithm" text NOT NULL,
	"algorithm_version" text NOT NULL,
	"log" jsonb NOT NULL,
	"reviewed_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "review_log_algorithm_ck" CHECK ("review_log"."algorithm" in ('fsrs')),
	CONSTRAINT "review_log_grade_ck" CHECK ("review_log"."grade" in ('again', 'hard', 'good', 'easy'))
);
--> statement-breakpoint
CREATE TABLE "search_document" (
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"kind" text NOT NULL,
	"resource_id" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"tags" text[] NOT NULL,
	"language" text NOT NULL,
	"search_vector" "tsvector" NOT NULL,
	"resource_updated_at" timestamp (3) with time zone NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_document_workspace_id_app_kind_resource_id_pk" PRIMARY KEY("workspace_id","app","kind","resource_id"),
	CONSTRAINT "search_document_language_ck" CHECK ("search_document"."language" in ('simple', 'english', 'arabic'))
);
--> statement-breakpoint
CREATE TABLE "search_section" (
	"workspace_id" text NOT NULL,
	"app" text NOT NULL,
	"kind" text NOT NULL,
	"resource_id" text NOT NULL,
	"section_id" text NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"tags" text[] NOT NULL,
	"language" text NOT NULL,
	"search_vector" "tsvector" NOT NULL,
	"resource_updated_at" timestamp (3) with time zone NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "search_section_workspace_id_app_kind_resource_id_section_id_pk" PRIMARY KEY("workspace_id","app","kind","resource_id","section_id"),
	CONSTRAINT "search_section_language_ck" CHECK ("search_section"."language" in ('simple', 'english', 'arabic'))
);
--> statement-breakpoint
CREATE TABLE "telegram_link" (
	"user_id" text PRIMARY KEY NOT NULL,
	"chat_id" text NOT NULL,
	"telegram_user_id" text NOT NULL,
	"username" text,
	"linked_at" timestamp (3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "telegram_link_code" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"expires_at" timestamp (3) with time zone NOT NULL,
	"consumed_at" timestamp (3) with time zone
);
--> statement-breakpoint
CREATE TABLE "home_layout" (
	"workspace_id" text NOT NULL,
	"member_id" text NOT NULL,
	"initialized_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "home_layout_workspace_id_member_id_pk" PRIMARY KEY("workspace_id","member_id")
);
--> statement-breakpoint
CREATE TABLE "home_widget" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" text NOT NULL,
	"member_id" text NOT NULL,
	"kind" text NOT NULL,
	"app" text NOT NULL,
	"widget_key" text,
	"ref" uuid,
	"size" text NOT NULL,
	"position" integer NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "home_widget_ws_id_uq" UNIQUE("workspace_id","id"),
	CONSTRAINT "home_widget_kind_ck" CHECK ("home_widget"."kind" in ('host_card', 'app_widget', 'app_tile', 'page')),
	CONSTRAINT "home_widget_size_ck" CHECK ("home_widget"."size" in ('s', 'm', 'l')),
	CONSTRAINT "home_widget_position_ck" CHECK ("home_widget"."position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviter_id_user_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ai_spend" ADD CONSTRAINT "ai_spend_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app_record" ADD CONSTRAINT "app_record_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "backup_snapshot" ADD CONSTRAINT "backup_snapshot_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_run" ADD CONSTRAINT "import_run_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "import_run" ADD CONSTRAINT "import_run_imported_by_user_id_fk" FOREIGN KEY ("imported_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "file_usage" ADD CONSTRAINT "file_usage_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "event" ADD CONSTRAINT "event_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "job_run" ADD CONSTRAINT "job_run_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link" ADD CONSTRAINT "link_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_domain" ADD CONSTRAINT "mail_domain_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_domain" ADD CONSTRAINT "mail_domain_claimed_by_user_id_fk" FOREIGN KEY ("claimed_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_domain_provision" ADD CONSTRAINT "mail_domain_provision_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mail_domain_provision" ADD CONSTRAINT "mail_domain_provision_provisioned_by_user_id_fk" FOREIGN KEY ("provisioned_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_agent" ADD CONSTRAINT "mcp_agent_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_agent" ADD CONSTRAINT "mcp_agent_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_connection" ADD CONSTRAINT "mcp_connection_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_connection" ADD CONSTRAINT "mcp_connection_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mcp_connection" ADD CONSTRAINT "mcp_connection_api_key_id_apikey_id_fk" FOREIGN KEY ("api_key_id") REFERENCES "public"."apikey"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mini_app_installation" ADD CONSTRAINT "mini_app_installation_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mini_app_member_choice" ADD CONSTRAINT "mini_app_member_choice_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "mini_app_member_choice" ADD CONSTRAINT "mini_app_member_choice_installation_fk" FOREIGN KEY ("workspace_id","app") REFERENCES "public"."mini_app_installation"("workspace_id","app") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_recipient_user_id_user_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_setting" ADD CONSTRAINT "notification_setting_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_setting" ADD CONSTRAINT "notification_setting_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page" ADD CONSTRAINT "page_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page" ADD CONSTRAINT "page_space_fk" FOREIGN KEY ("workspace_id","space_id") REFERENCES "public"."space"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page" ADD CONSTRAINT "page_parent_fk" FOREIGN KEY ("workspace_id","parent_id") REFERENCES "public"."page"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_version" ADD CONSTRAINT "page_version_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "page_version" ADD CONSTRAINT "page_version_page_fk" FOREIGN KEY ("workspace_id","page_id") REFERENCES "public"."page"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space" ADD CONSTRAINT "space_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_pin" ADD CONSTRAINT "space_pin_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_pin" ADD CONSTRAINT "space_pin_member_id_user_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "space_pin" ADD CONSTRAINT "space_pin_space_fk" FOREIGN KEY ("workspace_id","space_id") REFERENCES "public"."space"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "push_subscription" ADD CONSTRAINT "push_subscription_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member_time_zone" ADD CONSTRAINT "member_time_zone_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_satisfaction" ADD CONSTRAINT "reminder_satisfaction_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_satisfaction" ADD CONSTRAINT "reminder_satisfaction_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_setting" ADD CONSTRAINT "reminder_setting_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reminder_setting" ADD CONSTRAINT "reminder_setting_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_card" ADD CONSTRAINT "review_card_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_card" ADD CONSTRAINT "review_card_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_log" ADD CONSTRAINT "review_log_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "review_log" ADD CONSTRAINT "review_log_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_document" ADD CONSTRAINT "search_document_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "search_section" ADD CONSTRAINT "search_section_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_link" ADD CONSTRAINT "telegram_link_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telegram_link_code" ADD CONSTRAINT "telegram_link_code_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_layout" ADD CONSTRAINT "home_layout_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_layout" ADD CONSTRAINT "home_layout_member_id_user_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_widget" ADD CONSTRAINT "home_widget_workspace_id_organization_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_widget" ADD CONSTRAINT "home_widget_member_id_user_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_events_scope_keyset_idx" ON "audit_events" USING btree ("workspace_id","occurred_at" DESC NULLS LAST,"id" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "audit_events_scope_idempotency_idx" ON "audit_events" USING btree ("workspace_id","idempotency_key") WHERE "audit_events"."idempotency_key" is not null and "audit_events"."workspace_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "audit_events_unscoped_idempotency_idx" ON "audit_events" USING btree ("idempotency_key") WHERE "audit_events"."idempotency_key" is not null and "audit_events"."workspace_id" is null;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "apikey_configId_idx" ON "apikey" USING btree ("config_id");--> statement-breakpoint
CREATE INDEX "apikey_referenceId_idx" ON "apikey" USING btree ("reference_id");--> statement-breakpoint
CREATE INDEX "apikey_key_idx" ON "apikey" USING btree ("key");--> statement-breakpoint
CREATE INDEX "invitation_organizationId_idx" ON "invitation" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "invitation_email_idx" ON "invitation" USING btree ("email");--> statement-breakpoint
CREATE INDEX "member_organizationId_idx" ON "member" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "member_userId_idx" ON "member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_idx" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "backup_snapshot_ws_recent_idx" ON "backup_snapshot" USING btree ("workspace_id","created_at","id");--> statement-breakpoint
CREATE INDEX "file_record_idx" ON "file" USING btree ("workspace_id","app","record_kind","record_id","created_at","id") WHERE "file"."status" in ('attached');--> statement-breakpoint
CREATE INDEX "file_sweep_idx" ON "file" USING btree ("status","updated_at") WHERE "file"."status" in ('pending', 'staged');--> statement-breakpoint
CREATE INDEX "event_ws_name_idx" ON "event" USING btree ("workspace_id","name","occurred_at");--> statement-breakpoint
CREATE INDEX "event_occurred_idx" ON "event" USING btree ("occurred_at");--> statement-breakpoint
CREATE INDEX "job_run_status_idx" ON "job_run" USING btree ("status","updated_at");--> statement-breakpoint
CREATE INDEX "job_run_ws_recent_idx" ON "job_run" USING btree ("workspace_id","created_at","id");--> statement-breakpoint
CREATE INDEX "job_run_created_idx" ON "job_run" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "schedule_active_key_uq" ON "schedule" USING btree ("workspace_id","app","key") WHERE "schedule"."status" in ('active');--> statement-breakpoint
CREATE INDEX "schedule_ws_active_idx" ON "schedule" USING btree ("workspace_id","next_run_at","id") WHERE "schedule"."status" in ('active');--> statement-breakpoint
CREATE INDEX "schedule_due_idx" ON "schedule" USING btree ("next_run_at") WHERE "schedule"."status" in ('active');--> statement-breakpoint
CREATE UNIQUE INDEX "link_live_uq" ON "link" USING btree ("workspace_id","from_app","from_kind","from_id","to_app","to_kind","to_id","kind","origin") WHERE "link"."deleted_at" is null;--> statement-breakpoint
CREATE INDEX "link_from_idx" ON "link" USING btree ("workspace_id","from_app","from_kind","from_id","created_at","id");--> statement-breakpoint
CREATE INDEX "link_to_idx" ON "link" USING btree ("workspace_id","to_app","to_kind","to_id","created_at","id");--> statement-breakpoint
CREATE INDEX "mail_domain_ws_idx" ON "mail_domain" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "mail_domain_provision_ws_idx" ON "mail_domain_provision" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "mcp_connection_ws_user_idx" ON "mcp_connection" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "mini_app_installation_purge_due_idx" ON "mini_app_installation" USING btree ("purge_after") WHERE "mini_app_installation"."status" in ('purge_pending');--> statement-breakpoint
CREATE INDEX "mini_app_member_choice_ws_user_idx" ON "mini_app_member_choice" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "notification_inbox_idx" ON "notification" USING btree ("workspace_id","recipient_user_id","created_at","id");--> statement-breakpoint
CREATE INDEX "notification_unread_idx" ON "notification" USING btree ("workspace_id","recipient_user_id","created_at","id") WHERE "notification"."read_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "notification_key_uq" ON "notification" USING btree ("workspace_id","recipient_user_id","app","key") WHERE "notification"."key" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "page_space_root_uq" ON "page" USING btree ("space_id") WHERE "page"."parent_id" is null;--> statement-breakpoint
CREATE INDEX "page_space_tree_idx" ON "page" USING btree ("workspace_id","space_id","parent_id","position");--> statement-breakpoint
CREATE INDEX "page_ws_live_idx" ON "page" USING btree ("workspace_id") WHERE "page"."deleted_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "push_subscription_endpoint_uq" ON "push_subscription" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_subscription_member_idx" ON "push_subscription" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "reminder_setting_due_idx" ON "reminder_setting" USING btree ("next_fire_at") WHERE "reminder_setting"."enabled" and "reminder_setting"."next_fire_at" is not null;--> statement-breakpoint
CREATE INDEX "review_card_due_idx" ON "review_card" USING btree ("workspace_id","user_id","app","due_at");--> statement-breakpoint
CREATE INDEX "review_log_item_idx" ON "review_log" USING btree ("workspace_id","user_id","app","item_kind","item_id","reviewed_at");--> statement-breakpoint
CREATE INDEX "search_document_vector_idx" ON "search_document" USING gin ("search_vector");--> statement-breakpoint
CREATE INDEX "search_document_tags_idx" ON "search_document" USING gin ("tags");--> statement-breakpoint
CREATE INDEX "search_document_recent_idx" ON "search_document" USING btree ("workspace_id","resource_updated_at");--> statement-breakpoint
CREATE INDEX "search_section_vector_idx" ON "search_section" USING gin ("search_vector");--> statement-breakpoint
CREATE UNIQUE INDEX "telegram_link_chat_uq" ON "telegram_link" USING btree ("chat_id");--> statement-breakpoint
CREATE INDEX "telegram_link_code_user_idx" ON "telegram_link_code" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "home_widget_member_idx" ON "home_widget" USING btree ("workspace_id","member_id","position");