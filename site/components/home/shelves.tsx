import Link from "next/link";
import { LIMITS } from "@/lib/home";
import { appName, DOCS, LICENCE_URL, NOTICES_URL, REPOSITORY_URL } from "@/lib/shared";
import { Screens } from "./screens";
import styles from "./shelves.module.css";

/** Shortened from packages/mini-app-gym/src/spec.ts. */
const LOG_SET = `defineOperationSpec({
  id: "log_set",
  title: "Log a set",
  access: "write",
  destructive: false,
  input: z.object({ exercise, reps, weight }),
  output: z.object({ sets, entry }),
  http: { method: "POST", path: "/sets" },
  telegram: { command: "gym_log" },
})`;

const WAYS_IN = [
  { way: "You, in the browser", detail: "The Log set button in Gym." },
  { way: "Your agent, over MCP", detail: "A tool named gym_log_set, on keys with write access." },
  { way: "You, from Telegram", detail: "The command /gym_log, once you link your chat." },
] as const;

const APP_SHELVES = [
  {
    name: "Pages",
    href: DOCS.pages,
    text: "Documents and canvases in spaces, with versions, search and links between items.",
  },
  {
    name: "Work",
    href: DOCS.work,
    text: "Tasks across projects, with statuses you name, milestones, saved views and a board.",
  },
  {
    name: "Gym",
    href: DOCS.gym,
    text: "A repeating training week, today's workout, logged sets and an exercise library.",
  },
  {
    name: "Mailbox",
    href: DOCS.mailbox,
    text: "Email addresses for agents. Off by default: a normal install cannot receive mail yet.",
  },
  {
    name: "Client call practice",
    href: DOCS.practice,
    text: "Short replies for client calls, typed from memory and brought back when they are due.",
  },
] as const;

export function Shelves() {
  return (
    <div className={styles.floor}>
      <Screens />

      <section className={styles.split} aria-labelledby="ways-heading">
        <div>
          <h2 id="ways-heading">Every action is written once</h2>
          <p>
            An app describes each action in one place. {appName} turns that into a button's request,
            an agent's tool and, if you want it, a Telegram command. All of them follow the same
            permissions.
          </p>
          <dl className={styles.ways}>
            {WAYS_IN.map(({ way, detail }) => (
              <div key={way}>
                <dt>{way}</dt>
                <dd>{detail}</dd>
              </div>
            ))}
          </dl>
        </div>
        <figure className={styles.code}>
          <pre>
            <code>{LOG_SET}</code>
          </pre>
          <figcaption>The action behind Log set, shortened.</figcaption>
        </figure>
      </section>

      <section aria-labelledby="apps-heading">
        <h2 id="apps-heading">What is in it now</h2>
        <ul className={styles.apps}>
          {APP_SHELVES.map(({ name, href, text }) => (
            <li key={name}>
              <Link href={href}>{name}</Link>
              <p>{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="limits-heading">
        <h2 id="limits-heading">Before you use it</h2>
        <dl className={styles.limits}>
          {LIMITS.map(({ title, detail }) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className={styles.footer}>
        <p>
          <span lang="ar" dir="rtl" className={styles.word}>
            خزانة
          </span>
          Khizana is the Arabic word for a cabinet.
        </p>
        <nav aria-label="Footer">
          <Link className="underline" href={DOCS.introduction}>
            Docs
          </Link>
          <Link className="underline" href={DOCS.security}>
            Security
          </Link>
          <a className="underline" href={REPOSITORY_URL}>
            Source code
          </a>
          <a className="underline" href={LICENCE_URL}>
            Apache-2.0 licence
          </a>
          <a className="underline" href={NOTICES_URL}>
            Third-party notices
          </a>
        </nav>
      </footer>
    </div>
  );
}
