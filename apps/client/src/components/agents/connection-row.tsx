"use client";

import { Button } from "@anbase/components";
import { OPERATION_ACCESS } from "@khizana/shared/host";
import { useFormatter, useTranslations } from "next-intl";
import type { Connection } from "@/features/agents/api";

export interface ConnectionRowProps {
  readonly connection: Connection;
  readonly appNames: ReadonlyMap<string, string>;
  readonly onRevoke: () => void;
}

const [READ, WRITE] = OPERATION_ACCESS;

function accessKey(connection: Connection): string {
  if (connection.scopes.includes(WRITE))
    return connection.scopes.includes(READ) ? "readWrite" : "writeOnly";
  return "readOnly";
}

export function ConnectionRow({ connection, appNames, onRevoke }: ConnectionRowProps) {
  const t = useTranslations("agents");
  const format = useFormatter();
  const apps = connection.miniApps ?? [];
  const lastUsed = connection.lastUsedAt ?? null;
  const appLabel = apps.length
    ? apps.map((app) => appNames.get(app) ?? app).join(", ")
    : t("allApps");

  return (
    <tr>
      <td className="py-2 pe-4">
        <span className="block truncate font-medium">{connection.name}</span>
        <span className="block truncate text-muted-foreground text-xs">{appLabel}</span>
      </td>
      <td className="py-2 pe-4 font-medium">{t(`access.${accessKey(connection)}`)}</td>
      <td className="hidden py-2 pe-4 font-medium sm:table-cell">
        <time dateTime={connection.createdAt}>
          {format.dateTime(new Date(connection.createdAt), { dateStyle: "medium" })}
        </time>
      </td>
      <td className="hidden py-2 pe-4 font-medium md:table-cell">
        {lastUsed === null ? (
          t("neverUsed")
        ) : (
          <time dateTime={lastUsed}>
            {format.dateTime(new Date(lastUsed), { dateStyle: "medium", timeStyle: "short" })}
          </time>
        )}
      </td>
      <td className="py-2 text-end">
        <Button
          aria-label={t("revokeFor", { name: connection.name })}
          className="bg-background font-medium text-destructive hover:bg-muted"
          onClick={onRevoke}
          size="sm"
          type="button"
          variant="ghost"
        >
          {t("revoke")}
        </Button>
      </td>
    </tr>
  );
}
