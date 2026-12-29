import { z } from "zod";

/**
 * A repeatable query key. Elysia turns `?k=a&k=b` and `?k=a,b` into an array for a zod array,
 * but hands a single `?k=a` over as a string, so the lone value is wrapped here.
 */
export function queryList<S extends z.ZodType<string>>(item: S, maxValues: number) {
  return z.union([z.array(item).max(maxValues), item.transform((value) => [value])]);
}

const CURSOR_MAX_CHARS = 512;

/** An opaque page cursor as the server issued it. */
export const cursorParam = z.string().max(CURSOR_MAX_CHARS);
