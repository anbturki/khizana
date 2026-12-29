import { z } from "zod";

export const ATTEMPT_MODES = ["read_write", "recall"] as const;
export type AttemptMode = (typeof ATTEMPT_MODES)[number];

export const COLLECTIONS = {
  calls: "calls",
  attempts: "attempts",
  sessions: "sessions",
  state: "state",
} as const;

export const STATE_RECORD_ID = "progress";
export const REVIEW_ITEM_KIND = "reply";
export const DAILY_REMINDER = "daily_practice";
export const REPLY_RUBRIC = "reply_structure";

export const PRACTICE_LIMITS = {
  sessionSize: 10,
  repliesPerCall: 20,
  segmentsPerReply: 4,
  textMax: 2000,
  importMaxCalls: 100,
  levelUpPercent: 90,
  checkpointPercent: 80,
  hardPercent: 60,
  seenMax: 1500,
} as const;

export const idSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,63}$/);
const text = z.string().min(1).max(PRACTICE_LIMITS.textMax);

export const segmentSchema = z.object({ move: idSchema, text });
export const phraseSchema = z.object({
  phrase: text,
  meaning: text,
  hedge: z.string().max(64).optional(),
});
export const replySchema = z.object({
  id: idSchema,
  clientMessage: text,
  segments: z.array(segmentSchema).min(1).max(PRACTICE_LIMITS.segmentsPerReply),
  keyPhrases: z.array(phraseSchema).max(20).default([]),
});
export const callSchema = z.object({
  id: idSchema,
  position: z.number().int().min(0).max(9999).default(0),
  title: z.string().min(1).max(200),
  clientName: z.string().min(1).max(100),
  clientRole: z.string().min(1).max(100),
  topic: z.string().min(1).max(200),
  replies: z.array(replySchema).min(1).max(PRACTICE_LIMITS.repliesPerCall),
  glossary: z
    .array(z.object({ term: z.string().min(1).max(100), meaning: z.string().min(1).max(300) }))
    .max(50)
    .default([]),
});
export type Call = z.infer<typeof callSchema>;
export type Reply = Call["replies"][number];

export const LESSON_STEPS = ["phrases", "move", "reply", "call", "checkpoint"] as const;
export type LessonStep = (typeof LESSON_STEPS)[number];

export const PASS_MARKS = { levelUp: 90, checkpoint: 80 } as const;

export const sessionMixSchema = z.object({
  overdue: z.number().int().min(0),
  weak: z.number().int().min(0),
  fresh: z.number().int().min(0),
});

export const pathEntrySchema = z.object({
  steps: z.record(z.string(), z.number().int().min(0).max(100)),
  passed: z.boolean(),
});
export type PathEntry = z.infer<typeof pathEntrySchema>;

export const sessionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  items: z.array(z.object({ callId: idSchema, replyId: idSchema })),
  mix: sessionMixSchema.default({ overdue: 0, weak: 0, fresh: 0 }),
  round1Done: z.boolean().default(false),
  /** Item ids answered in each round, so a round picked up later starts where it stopped. */
  answered: z
    .object({ r1: z.array(z.string()).default([]), r2: z.array(z.string()).default([]) })
    .default({ r1: [], r2: [] }),
  completed: z.boolean(),
  completedAt: z.string().nullable(),
});
export type Session = z.infer<typeof sessionSchema>;

export const attemptSchema = z.object({
  id: z.string(),
  callId: idSchema,
  replyId: idSchema,
  mode: z.enum(ATTEMPT_MODES),
  text: z.string(),
  score: z.number().int().min(0).max(100),
  at: z.string(),
});

export const stateSchema = z.object({
  seen: z.array(z.string()).default([]),
  bests: z.record(z.string(), z.number().int().min(0).max(100)).default({}),
  moves: z
    .record(z.string(), z.object({ sum: z.number().min(0), n: z.number().int().min(0) }))
    .default({}),
  path: z.record(z.string(), pathEntrySchema).default({}),
});

export function itemId(callId: string, replyId: string): string {
  return `${callId}:${replyId}`;
}

export function replyText(reply: Reply): string {
  return reply.segments.map((segment) => segment.text).join(" ");
}
