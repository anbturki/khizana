import { type CanvasContent, canvasContentSchema } from "@khizana/shared/host";

/** Whether the api would take this body for a canvas page: the same write-time schema. */
export function isSavableContent(content: CanvasContent): boolean {
  return canvasContentSchema.safeParse(content).success;
}
