import type { Phase } from "./types";

export const PHASES: Phase[] = [
  {
    id: "open",
    label: "Open",
    blurb: "Start warmly and agree how the conversation will run.",
    moves: ["frame"],
  },
  {
    id: "understand",
    label: "Understand",
    blurb: "Learn the situation before you advise.",
    moves: ["acknowledge", "restate", "ask", "impact", "constraints"],
  },
  {
    id: "advise",
    label: "Advise",
    blurb: "Give answers, options and explanations they can use.",
    moves: [
      "answer",
      "assess",
      "recommend",
      "reason",
      "example",
      "analogy",
      "simple",
      "options",
      "tradeoff",
      "range",
    ],
  },
  {
    id: "concern",
    label: "Handle concerns",
    blurb: "Respond to pushback, limits and things you do not know yet.",
    moves: ["isolate", "boundary", "follow"],
  },
  {
    id: "update",
    label: "Update",
    blurb: "Keep people informed while something is happening.",
    moves: ["status"],
  },
  {
    id: "close",
    label: "Close",
    blurb: "Check they understood and agree what happens next.",
    moves: ["check", "recap", "next"],
  },
];
