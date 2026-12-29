import {
  AGENT_LINES,
  APP_FACTS,
  type App,
  CHECKLIST,
  type ChecklistItem,
  CLIENT_CALL,
  EXERCISES,
  type Exercise,
  MAIL,
  OPTIONAL_APPS,
  type Scope,
  TASKS,
  type Task,
  type Viewer,
  wordMatch,
} from "./model";

const LOG_LENGTH = 4;

export type LogEntry = { id: number; by: Viewer; app: App; text: string; failed: boolean };

export type CabinetState = {
  viewer: Viewer;
  scope: Scope;
  keyApps: readonly App[];
  checklist: ChecklistItem[];
  tasks: Task[];
  exercises: Exercise[];
  codeShown: boolean;
  score: number | null;
  agentResult: Partial<Record<App, string>>;
  log: LogEntry[];
  nextId: number;
};

export type CabinetAction =
  | { type: "look"; viewer: Viewer }
  | { type: "scope"; scope: Scope }
  | { type: "toggleApp"; app: App }
  | { type: "tick"; text: string }
  | { type: "finish"; key: string }
  | { type: "logSet"; name: string }
  | { type: "openMail" }
  | { type: "checkReply"; typed: string }
  | { type: "callTool"; app: App };

export const INITIAL_STATE: CabinetState = {
  viewer: "you",
  scope: "write",
  keyApps: OPTIONAL_APPS.filter((app) => app !== "practice"),
  checklist: CHECKLIST,
  tasks: TASKS,
  exercises: EXERCISES,
  codeShown: false,
  score: null,
  agentResult: {},
  log: [
    { id: 4, by: "agent", app: "work", text: "added SITE-7", failed: false },
    { id: 3, by: "you", app: "work", text: "moved HOME-12 to Done", failed: false },
    { id: 2, by: "agent", app: "mailbox", text: "requested an address", failed: false },
    { id: 1, by: "you", app: "gym", text: "logged a set of Bench press", failed: false },
  ],
  nextId: 5,
};

export function keyOpens(state: CabinetState, app: App): boolean {
  return !APP_FACTS[app].optional || state.keyApps.includes(app);
}

export function isOpen(state: CabinetState, app: App): boolean {
  return state.viewer === "you" || keyOpens(state, app);
}

function keyHasTool(state: CabinetState, app: App): boolean {
  const scopeAllows = state.scope === "write" || APP_FACTS[app].needs === "read";
  return keyOpens(state, app) && scopeAllows;
}

function record(state: CabinetState, entry: Omit<LogEntry, "id">): CabinetState {
  const log = [{ ...entry, id: state.nextId }, ...state.log].slice(0, LOG_LENGTH);
  return { ...state, log, nextId: state.nextId + 1 };
}

function byYou(state: CabinetState, app: App, text: string): CabinetState {
  return record(state, { by: "you", app, text, failed: false });
}

function tick(state: CabinetState, text: string): CabinetState {
  const checklist = state.checklist.map((item) =>
    item.text === text ? { ...item, done: !item.done } : item,
  );
  return { ...state, checklist };
}

function finish(state: CabinetState, key: string): CabinetState {
  const tasks = state.tasks.map((task) => (task.key === key ? { ...task, done: true } : task));
  return { ...state, tasks };
}

function logSet(state: CabinetState, name: string): CabinetState {
  const exercises = state.exercises.map((exercise) =>
    exercise.name === name ? { ...exercise, logged: exercise.logged + 1 } : exercise,
  );
  return { ...state, exercises };
}

export function nextExercise(state: CabinetState): Exercise | undefined {
  return state.exercises.find((exercise) => exercise.logged < exercise.sets);
}

type ToolOutcome = { state: CabinetState; result: string };

function updatePage(state: CabinetState): ToolOutcome {
  const line = AGENT_LINES.find((text) => !state.checklist.some((item) => item.text === text));
  if (line === undefined) return { state, result: "The list already has every line" };
  const checklist = [...state.checklist, { text: line, done: false }];
  return { state: { ...state, checklist }, result: `Added "${line}"` };
}

function updateTask(state: CabinetState): ToolOutcome {
  const open = state.tasks.find((task) => !task.done);
  if (open === undefined) return { state, result: "Every task is already done" };
  return { state: finish(state, open.key), result: `Moved ${open.key} to Done` };
}

function logNextSet(state: CabinetState): ToolOutcome {
  const exercise = nextExercise(state);
  if (exercise === undefined) return { state, result: "Every set is already logged" };
  return { state: logSet(state, exercise.name), result: `Logged a set of ${exercise.name}` };
}

const TOOLS: Record<App, (state: CabinetState) => ToolOutcome> = {
  pages: updatePage,
  work: updateTask,
  gym: logNextSet,
  mailbox: (state) => ({ state, result: `Found the code ${MAIL.code}` }),
  practice: (state) => ({ state, result: `${CLIENT_CALL.repliesDue} replies are due` }),
};

function callTool(state: CabinetState, app: App): CabinetState {
  const { tool } = APP_FACTS[app];
  const allowed = keyHasTool(state, app);
  const outcome = allowed ? TOOLS[app](state) : { state, result: "Refused: not on this key" };
  const agentResult = { ...state.agentResult, [app]: outcome.result };
  const entry = { by: "agent", app, text: `called ${tool}`, failed: !allowed } as const;
  return record({ ...outcome.state, agentResult }, entry);
}

function toggleApp(state: CabinetState, app: App): CabinetState {
  const keyApps = state.keyApps.includes(app)
    ? state.keyApps.filter((granted) => granted !== app)
    : [...state.keyApps, app];
  return { ...state, keyApps, viewer: "agent", agentResult: {} };
}

export function cabinetReducer(state: CabinetState, action: CabinetAction): CabinetState {
  switch (action.type) {
    case "look":
      return { ...state, viewer: action.viewer };
    case "scope":
      return { ...state, scope: action.scope, viewer: "agent", agentResult: {} };
    case "toggleApp":
      return toggleApp(state, action.app);
    case "tick":
      return byYou(tick(state, action.text), "pages", `changed "${action.text}"`);
    case "finish":
      return byYou(finish(state, action.key), "work", `moved ${action.key} to Done`);
    case "logSet":
      return byYou(logSet(state, action.name), "gym", `logged a set of ${action.name}`);
    case "openMail":
      return { ...state, codeShown: true };
    case "checkReply":
      return byYou(
        { ...state, score: wordMatch(action.typed) },
        "practice",
        "saved a practice reply",
      );
    case "callTool":
      return callTool(state, action.app);
  }
}
