import { DOCS } from "@/lib/shared";

export const APPS = ["pages", "work", "gym", "mailbox", "practice"] as const;
export type App = (typeof APPS)[number];

export const VIEWERS = ["you", "agent"] as const;
export type Viewer = (typeof VIEWERS)[number];

export const SCOPES = ["read", "write"] as const;
export type Scope = (typeof SCOPES)[number];

export const VIEWER_LABEL: Record<Viewer, string> = { you: "You", agent: "Your agent" };
export const SCOPE_LABEL: Record<Scope, string> = { read: "Read only", write: "Read and write" };

type AppFacts = {
  name: string;
  docs: string;
  tool: string;
  needs: Scope;
  /** Pages belong to the home itself, so a key cannot leave them out. */
  optional: boolean;
};

export const APP_FACTS: Record<App, AppFacts> = {
  pages: {
    name: "Pages",
    docs: DOCS.pages,
    tool: "platform_update_page",
    needs: "write",
    optional: false,
  },
  work: {
    name: "Work",
    docs: DOCS.work,
    tool: "work_update_tasks",
    needs: "write",
    optional: true,
  },
  gym: { name: "Gym", docs: DOCS.gym, tool: "gym_log_set", needs: "write", optional: true },
  mailbox: {
    name: "Mailbox",
    docs: DOCS.mailbox,
    tool: "mailbox_extract_from_message",
    needs: "read",
    optional: true,
  },
  practice: {
    name: "Call practice",
    docs: DOCS.practice,
    tool: "callpractice_get_progress",
    needs: "read",
    optional: true,
  },
};

export const OPTIONAL_APPS = APPS.filter((app) => APP_FACTS[app].optional);

export type ChecklistItem = { text: string; done: boolean };
export const PROJECTS = ["Home", "Website", "Book club"] as const;
export type Project = (typeof PROJECTS)[number];

export type Task = { project: Project; key: string; title: string; done: boolean };
export type Exercise = { name: string; target: string; sets: number; logged: number };

export const CHECKLIST: ChecklistItem[] = [
  { text: "Passports", done: true },
  { text: "Train tickets", done: true },
  { text: "Rain jackets", done: false },
];

export const AGENT_LINES = ["Phone charger", "Snacks for the train"] as const;

export const TASKS: Task[] = [
  { project: "Home", key: "HOME-12", title: "Fix the kitchen tap", done: true },
  { project: "Home", key: "HOME-14", title: "Renew the home insurance", done: false },
  { project: "Home", key: "HOME-15", title: "Book the boiler service", done: false },
  { project: "Website", key: "SITE-3", title: "Write the about page", done: false },
  { project: "Website", key: "SITE-4", title: "Pick photos for the gallery", done: false },
  { project: "Website", key: "SITE-7", title: "Check the links on a phone", done: false },
  { project: "Book club", key: "BOOK-2", title: "Choose the next book", done: false },
  { project: "Book club", key: "BOOK-3", title: "Find a room for May", done: false },
];

export const EXERCISES: Exercise[] = [
  { name: "Bench press", target: "3 x 8 at 60 kg", sets: 3, logged: 2 },
  { name: "Overhead press", target: "3 x 10 at 30 kg", sets: 3, logged: 0 },
  { name: "Plank", target: "2 x 45 s", sets: 2, logged: 0 },
];

export const MAIL = {
  address: "inbox+library@mail.example.com",
  from: "City Library",
  subject: "Your sign-in code",
  code: "402913",
} as const;

export const CLIENT_CALL = {
  client: "Can we go live a month earlier?",
  reply: "I can see why the date matters. I'd recommend a smaller first release.",
  repliesDue: 3,
} as const;

const PERCENT = 100;

function wordsOf(text: string): string[] {
  return text.toLowerCase().match(/[a-z']+/g) ?? [];
}

/** Share of the suggested reply's words that the typed text has. */
export function wordMatch(typed: string): number {
  const expected = wordsOf(CLIENT_CALL.reply);
  const said = new Set(wordsOf(typed));
  const matched = expected.filter((word) => said.has(word));
  return Math.round((matched.length / expected.length) * PERCENT);
}
