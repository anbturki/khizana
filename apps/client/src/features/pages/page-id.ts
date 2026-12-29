import { z } from "zod";

/** A page id in the URL: anything else is not a page. */
export const pageIdSchema = z.uuid();
