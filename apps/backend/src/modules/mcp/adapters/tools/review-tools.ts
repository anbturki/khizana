import {
  OPERATION_ACCESS,
  PLATFORM_APP,
  REVIEW_GRADES,
  REVIEW_ITEM_PATTERN,
  REVIEW_LIMITS,
} from "@khizana/shared/host";
import { z } from "zod";
import type {
  ReviewState,
  ReviewUseCases,
} from "../../../review-scheduling/application/review-use-cases";
import type { McpTool } from "../../core/tool";
import { defineTool } from "./define-tool";
import { ANY_MEMBER, appIdParam, pageLimitParam } from "./tool-params";

export const REVIEW_TOOL_NAMES = {
  due: "platform_list_due_reviews",
  record: "platform_record_review",
  forget: "platform_forget_review",
  reset: "platform_reset_reviews",
} as const;

const [READ, WRITE] = OPERATION_ACCESS;

export interface ReviewToolDeps {
  readonly reviews: Pick<ReviewUseCases, "record" | "due" | "forget" | "reset">;
}

const itemKind = z.string().regex(REVIEW_ITEM_PATTERN);
const itemId = z.string().regex(REVIEW_ITEM_PATTERN);

const stateOutput = z.object({
  itemKind: z.string(),
  itemId: z.string(),
  dueAt: z.string(),
  reps: z.number().int(),
  lapses: z.number().int(),
  lastGrade: z.enum(REVIEW_GRADES),
});

function toOutput(state: ReviewState) {
  return { ...state, dueAt: state.dueAt.toISOString() };
}

function due(deps: ReviewToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: REVIEW_TOOL_NAMES.due,
      title: "List items due for review",
      description:
        "Lists the items of one app that are due for the user to review now, earliest first. " +
        "Use it when the user asks what to practise or revise today; the app knows what each " +
        "item is, this only says which are due.",
      access: READ,
      destructive: false,
      idempotent: true,
      input: z
        .object({ app: appIdParam, limit: pageLimitParam(REVIEW_LIMITS.dueMaxPageSize).optional() })
        .strict(),
      output: z.object({ items: z.array(stateOutput) }),
    },
    async (ctx, { app, limit }) => ({
      output: { items: (await deps.reviews.due(ctx.call, app, limit)).map(toOutput) },
      refs: [],
    }),
  );
}

function record(deps: ReviewToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: REVIEW_TOOL_NAMES.record,
      title: "Record how a review went",
      description:
        "Records how well the user recalled one item (again, hard, good or easy) and returns " +
        "when it is next due. Use it after the user has attempted an item; never guess a grade " +
        "for them.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: false,
      idempotent: false,
      input: z.object({ app: appIdParam, itemKind, itemId, grade: z.enum(REVIEW_GRADES) }).strict(),
      output: stateOutput,
    },
    async (ctx, { app, grade, ...item }) => ({
      output: toOutput(await deps.reviews.record(ctx.call, app, item, grade)),
      refs: [],
    }),
  );
}

function forget(deps: ReviewToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: REVIEW_TOOL_NAMES.forget,
      title: "Forget one item's review history",
      description:
        "Deletes the user's review schedule and history for one item. Use it only when the " +
        "user asks to start that item again from scratch.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: true,
      idempotent: true,
      input: z.object({ app: appIdParam, itemKind, itemId }).strict(),
      output: z.object({ done: z.literal(true) }),
    },
    async (ctx, { app, ...item }) => {
      await deps.reviews.forget(ctx.call, app, item);
      return { output: { done: true as const }, refs: [] };
    },
  );
}

function reset(deps: ReviewToolDeps): McpTool {
  return defineTool(
    PLATFORM_APP,
    {
      name: REVIEW_TOOL_NAMES.reset,
      title: "Reset all review progress for an app",
      description:
        "Deletes the user's whole review schedule and history for one app. Destructive and " +
        "not undoable: ask the user to confirm in plain words first, then pass confirm true.",
      access: WRITE,
      minRole: ANY_MEMBER,
      destructive: true,
      idempotent: true,
      input: z.object({ app: appIdParam, confirm: z.literal(true) }).strict(),
      output: z.object({ removed: z.number().int() }),
    },
    async (ctx, { app }) => ({
      output: { removed: await deps.reviews.reset(ctx.call, app) },
      refs: [],
    }),
  );
}

export function createReviewTools(deps: ReviewToolDeps): readonly McpTool[] {
  return [due(deps), record(deps), forget(deps), reset(deps)];
}
