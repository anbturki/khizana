import { resourceSchema } from "@khizana/mini-app-gym";

const linkSchema = resourceSchema.pick({ title: true, url: true });

export interface ResourceLink {
  readonly title: string;
  readonly url: string;
}

/** A titled http(s) link the api will accept, checked with its own schema; null otherwise. */
export function readLink(title: string, url: string): ResourceLink | null {
  const parsed = linkSchema.safeParse({ title: title.trim(), url: url.trim() });
  return parsed.success ? parsed.data : null;
}

/** Adds a link unless one with the same address is already there. */
export function addLink(
  links: readonly ResourceLink[],
  link: ResourceLink,
): readonly ResourceLink[] {
  if (links.some((other) => other.url === link.url)) return links;
  return [...links, link];
}
