import { AI_VERDICTS, defineOperationSpec } from "@khizana/host-sdk";
import { z } from "zod";
import {
  ATTEMPT_MODES,
  callSchema,
  idSchema,
  LESSON_STEPS,
  PRACTICE_LIMITS,
  pathEntrySchema,
  replySchema,
  sessionSchema,
} from "./model";

const callIdInput = z.object({ callId: idSchema });
const replyInput = z.object({
  callId: idSchema,
  replyId: idSchema,
  text: z.string().min(1).max(PRACTICE_LIMITS.textMax),
});
const confirm = z.literal(true);

export const listCallsSpec = defineOperationSpec({
  id: "list_calls",
  title: "List calls",
  description: "Lists the practice calls in the workspace with their reply counts.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({
    calls: z.array(
      z.object({
        id: idSchema,
        title: z.string(),
        clientName: z.string(),
        topic: z.string(),
        replyCount: z.number().int(),
      }),
    ),
  }),
  http: { method: "GET", path: "/calls" },
  telegram: { command: "calls", description: "List practice calls" },
});

export const getCallSpec = defineOperationSpec({
  id: "get_call",
  title: "Get a call",
  description: "Returns one call with its replies, segments and key phrases.",
  access: "read",
  destructive: false,
  input: callIdInput,
  output: z.object({ call: callSchema.nullable() }),
  http: { method: "GET", path: "/calls/:callId" },
});

export const importCallsSpec = defineOperationSpec({
  id: "import_calls",
  title: "Import calls",
  description:
    "Adds or updates calls from a file. Every call is checked first; nothing is stored if one is invalid.",
  access: "write",
  destructive: false,
  input: z.object({ items: z.array(z.unknown()).max(PRACTICE_LIMITS.importMaxCalls) }),
  output: z.object({
    created: z.number().int(),
    updated: z.number().int(),
    unchanged: z.number().int(),
  }),
  http: { method: "POST", path: "/imports/calls" },
});

export const exportCallsSpec = defineOperationSpec({
  id: "export_calls",
  title: "Export calls",
  description: "Returns every call in a form import_calls accepts.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ items: z.array(callSchema) }),
  http: { method: "GET", path: "/exports/calls" },
});

export const submitAttemptSpec = defineOperationSpec({
  id: "submit_attempt",
  title: "Submit an attempt",
  description:
    "Scores a typed reply by word match, records the result for review and returns per-segment results.",
  access: "write",
  destructive: false,
  input: replyInput.extend({ mode: z.enum(ATTEMPT_MODES) }),
  output: z.object({
    score: z.number().int(),
    grade: z.enum(["again", "hard", "good", "easy"]),
    levelUp: z.boolean(),
    segments: z.array(z.object({ move: z.string(), score: z.number().int() })),
    dueAt: z.string().nullable(),
  }),
  http: { method: "POST", path: "/attempts" },
});

export const getTodaySpec = defineOperationSpec({
  id: "get_today",
  title: "Get today's session",
  description:
    "Returns today's session of up to ten replies, creating it on the first request of the day.",
  access: "write",
  destructive: false,
  input: z.object({}),
  output: z.object({ session: sessionSchema }),
  http: { method: "GET", path: "/today" },
  telegram: { command: "today", description: "Show today's practice" },
});

export const completeSessionSpec = defineOperationSpec({
  id: "complete_session",
  title: "Complete today's session",
  description: "Marks today's session done for the signed-in member and clears today's reminder.",
  access: "write",
  destructive: false,
  input: z.object({}),
  output: z.object({ completed: z.boolean(), streak: z.number().int() }),
  http: { method: "POST", path: "/today/complete" },
});

export const getProgressSpec = defineOperationSpec({
  id: "get_progress",
  title: "Get progress",
  description: "Returns the streak, finished sessions, and how many replies are due now.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({
    streak: z.number().int(),
    sessionsCompleted: z.number().int(),
    dueNow: z.number().int(),
    bests: z.record(z.string(), z.number().int()),
    moveStrength: z.record(z.string(), z.number().int()),
    path: z.record(z.string(), pathEntrySchema),
  }),
  http: { method: "GET", path: "/progress" },
  telegram: { command: "progress", description: "Show streak and what is due" },
});

export const checkStructureSpec = defineOperationSpec({
  id: "check_structure",
  title: "Check structure",
  description:
    "Asks a model to judge a typed reply's structure. Advice only: it never changes a score.",
  access: "write",
  destructive: false,
  input: replyInput,
  output: z.object({
    verdicts: z.array(
      z.object({ criterion: z.string(), verdict: z.enum(AI_VERDICTS), note: z.string() }),
    ),
    coaching: z.string(),
  }),
  http: { method: "POST", path: "/structure_checks" },
});

export const deleteCallSpec = defineOperationSpec({
  id: "delete_call",
  title: "Delete a call",
  description:
    "Removes a call from the workspace. Attempts already made stay in each member's history.",
  access: "write",
  destructive: true,
  input: callIdInput.extend({ confirm }),
  output: z.object({ deleted: z.boolean() }),
  http: { method: "DELETE", path: "/calls/:callId" },
});

export const resetProgressSpec = defineOperationSpec({
  id: "reset_progress",
  title: "Reset progress",
  description:
    "Clears the signed-in member's attempts, sessions, streak and review schedule for this app.",
  access: "write",
  destructive: true,
  input: z.object({ confirm }),
  output: z.object({ cleared: z.number().int() }),
  http: { method: "DELETE", path: "/progress" },
});

export const createCallSpec = defineOperationSpec({
  id: "create_call",
  title: "Create a call",
  description: "Adds one new call with its replies. Fails when a call with that id already exists.",
  access: "write",
  destructive: false,
  input: callSchema,
  output: z.object({ call: callSchema }),
  http: { method: "POST", path: "/calls" },
});

export const updateCallSpec = defineOperationSpec({
  id: "update_call",
  title: "Update a call",
  description:
    "Replaces an existing call, including all its replies. Fails when the call does not exist.",
  access: "write",
  destructive: false,
  input: callSchema.omit({ id: true }).extend({ callId: idSchema }),
  output: z.object({ call: callSchema }),
  http: { method: "PUT", path: "/calls/:callId" },
});

export const saveReplySpec = defineOperationSpec({
  id: "save_reply",
  title: "Add or change a reply",
  description:
    "Adds a reply to a call, or replaces the reply with the same id, keeping the call's other replies.",
  access: "write",
  destructive: false,
  input: callIdInput.extend({ reply: replySchema }),
  output: z.object({ call: callSchema }),
  http: { method: "PUT", path: "/calls/:callId/replies" },
});

export const deleteReplySpec = defineOperationSpec({
  id: "delete_reply",
  title: "Delete a reply",
  description: "Removes one reply from a call. A call keeps at least one reply.",
  access: "write",
  destructive: true,
  input: callIdInput.extend({ replyId: idSchema, confirm }),
  output: z.object({ call: callSchema }),
  http: { method: "DELETE", path: "/replies/:replyId" },
});

const moveSchema = z.object({
  id: z.string(),
  label: z.string(),
  does: z.string(),
  say: z.string(),
  example: z.string(),
  sources: z.array(z.string()),
  tips: z.array(z.string()),
});
const sourceSchema = z.object({
  key: z.string(),
  name: z.string(),
  publisher: z.string(),
  url: z.string(),
});
const playbookSchema = z.object({
  phases: z.array(
    z.object({ id: z.string(), label: z.string(), blurb: z.string(), moves: z.array(z.string()) }),
  ),
  moves: z.array(moveSchema),
  frameworks: z.array(
    z.object({
      name: z.string(),
      steps: z.string(),
      moves: z.array(z.string()),
      source: z.string(),
    }),
  ),
  languageTools: z.array(
    z.object({ title: z.string(), text: z.string(), sources: z.array(z.string()) }),
  ),
  caveats: z.array(z.string()),
  sources: z.array(sourceSchema),
  moveCounts: z.record(z.string(), z.number().int()),
});

export const listMovesSpec = defineOperationSpec({
  id: "list_moves",
  title: "List moves",
  description: "Lists the reply moves, such as acknowledge, recommend or ask, with what each does.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: z.object({ moves: z.array(moveSchema) }),
  http: { method: "GET", path: "/moves" },
});

export const getMoveSpec = defineOperationSpec({
  id: "get_move",
  title: "Get a move",
  description: "Returns one reply move with how to say it, an example, tips and sources.",
  access: "read",
  destructive: false,
  input: z.object({ moveId: idSchema }),
  output: z.object({ move: moveSchema.nullable() }),
  http: { method: "GET", path: "/moves/:moveId" },
});

export const getPlaybookSpec = defineOperationSpec({
  id: "get_playbook",
  title: "Get the playbook",
  description:
    "Returns how good replies are built: moves by phase, the published frameworks, language tools, caveats and sources.",
  access: "read",
  destructive: false,
  input: z.object({}),
  output: playbookSchema,
  http: { method: "GET", path: "/playbook" },
});

export const loadStarterCallsSpec = defineOperationSpec({
  id: "load_starter_calls",
  title: "Load the starter calls",
  description:
    "Adds the 12 starter calls (69 replies) to the workspace, or updates them if already there.",
  access: "write",
  destructive: false,
  input: z.object({}),
  output: z.object({
    created: z.number().int(),
    updated: z.number().int(),
    unchanged: z.number().int(),
  }),
  http: { method: "POST", path: "/starter_calls" },
});

export const finishRoundSpec = defineOperationSpec({
  id: "finish_round",
  title: "Finish a round",
  description:
    "Marks round 1 (read and write) or round 2 (recall) of today's session done. Finishing round 2 completes the session.",
  access: "write",
  destructive: false,
  input: z.object({ round: z.union([z.literal(1), z.literal(2)]) }),
  output: z.object({ round1Done: z.boolean(), completed: z.boolean(), streak: z.number().int() }),
  http: { method: "POST", path: "/rounds" },
});

export const recordCallResultSpec = defineOperationSpec({
  id: "record_call_result",
  title: "Record a call result",
  description: "Keeps the member's best average score for a call.",
  access: "write",
  destructive: false,
  input: callIdInput.extend({ average: z.number().int().min(0).max(100) }),
  output: z.object({ best: z.number().int() }),
  http: { method: "POST", path: "/call_results" },
});

export const recordLessonSpec = defineOperationSpec({
  id: "record_lesson",
  title: "Record a lesson result",
  description:
    "Keeps the member's best score for one step of a call's build-up path. A checkpoint of 80% or more passes the call and unlocks the next one.",
  access: "write",
  destructive: false,
  input: callIdInput.extend({
    step: z.enum(LESSON_STEPS),
    average: z.number().int().min(0).max(100),
  }),
  output: z.object({ best: z.number().int(), passed: z.boolean() }),
  http: { method: "POST", path: "/lessons" },
});
