"use client";

import { Button } from "@anbase/components";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { addLink, type ResourceLink } from "@/features/gym/resource-link";
import { ResourceForm } from "./resource-form";

export interface DraftLinksProps {
  readonly links: readonly ResourceLink[];
  readonly onChange: (links: readonly ResourceLink[]) => void;
}

/** Links typed for an exercise that is not saved yet; they are added right after it is. */
export function DraftLinks({ links, onChange }: DraftLinksProps) {
  const t = useTranslations("gym.exercise");
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-medium text-sm">{t("resources")}</h3>
      {links.length === 0 ? null : (
        <ul className="flex flex-col gap-2">
          {links.map((link) => (
            <li
              className="flex items-center gap-2 rounded-2xl bg-background ps-4 pe-1"
              key={link.url}
            >
              <span className="flex min-w-0 flex-1 flex-col py-2">
                <span className="font-semibold text-sm">{link.title}</span>
                <span className="truncate text-muted-foreground text-xs">{link.url}</span>
              </span>
              <Button
                aria-label={t("removeResource", { title: link.title })}
                onClick={() => onChange(links.filter((other) => other.url !== link.url))}
                size="icon-lg"
                type="button"
                variant="ghost"
              >
                <X aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <ResourceForm
        failed={false}
        onAdd={async (link) => onChange(addLink(links, link))}
        pending={false}
      />
    </section>
  );
}
