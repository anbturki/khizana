import { z } from "zod";

export const miniAppSettingsSchema = z.record(z.string(), z.json());
export type MiniAppSettings = Readonly<z.infer<typeof miniAppSettingsSchema>>;
