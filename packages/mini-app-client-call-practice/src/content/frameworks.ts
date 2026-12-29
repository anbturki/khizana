import type { Framework } from "./types";

export const FRAMEWORKS: Framework[] = [
  {
    name: "Discovery opening",
    steps: "Agenda, purpose, permission, time and expectations, rapport",
    moves: ["frame"],
    source: "jump",
  },
  {
    name: "SPIN questions",
    steps: "Situation, Problem, Implication, Need-payoff",
    moves: ["ask", "impact"],
    source: "spin",
  },
  {
    name: "LAER",
    steps: "Listen, Acknowledge, Explore, Resolve (some versions end with Respond)",
    moves: ["acknowledge", "ask", "recommend"],
    source: "laer",
  },
  {
    name: "Pyramid Principle",
    steps: "Answer first, then key points, then evidence",
    moves: ["answer", "reason"],
    source: "minto",
  },
  {
    name: "PREP",
    steps: "Point, Reason, Example, Point",
    moves: ["answer", "reason", "example", "recap"],
    source: "prep",
  },
  {
    name: "SBAR",
    steps: "Situation, Background, Assessment, Recommendation",
    moves: ["status", "assess", "recommend"],
    source: "sbar",
  },
  {
    name: "Decision record",
    steps: "Context, Decision, Consequences",
    moves: ["options", "tradeoff"],
    source: "adr",
  },
  {
    name: "Options appraisal",
    steps: "Long list, short list with do-nothing, agreed criteria, trade-offs",
    moves: ["options", "tradeoff"],
    source: "options",
  },
  {
    name: "Teach-back",
    steps: "Explain a chunk, ask them to say it back, re-explain, repeat",
    moves: ["check"],
    source: "teachback",
  },
  {
    name: "Incident updates",
    steps: "Acknowledge, Update, Resolve",
    moves: ["status", "follow", "next"],
    source: "statuspal",
  },
  {
    name: "Mutual action plan",
    steps: "Steps, owners and dates for both sides",
    moves: ["next"],
    source: "map",
  },
];
