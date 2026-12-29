import { PLATFORM_APP } from "@khizana/shared/host";
import { fileContentPath } from "@khizana/shared/sent-links";
import { z } from "zod";
import type { UploadedFile } from "./blocks";

const uploadedSchema = z.object({ id: z.string(), name: z.string(), href: z.string() });
const errorSchema = z.object({ message: z.string() });
const UPLOAD_FAILED = "The file could not be uploaded.";

export class UploadError extends Error {}

/** Stores a file for pages; it joins a page when that page is saved with a block showing it. */
export async function uploadPageFile(workspaceId: string, file: File): Promise<UploadedFile> {
  const query = new URLSearchParams({ app: PLATFORM_APP, name: file.name });
  const response = await fetch(
    `/api/workspaces/${encodeURIComponent(workspaceId)}/files?${query}`,
    {
      method: "POST",
      headers: { "content-type": file.type },
      body: file,
      credentials: "same-origin",
    },
  );
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new UploadError(errorSchema.safeParse(payload).data?.message ?? UPLOAD_FAILED);
  }
  const stored = uploadedSchema.parse(payload);
  return { ...stored, href: fileContentPath(workspaceId, stored.id) };
}
