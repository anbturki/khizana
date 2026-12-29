import { ScreenPicture } from "../screen-picture";
import styles from "./screens.module.css";

const SCREENS = [
  {
    file: "home",
    caption: "Home, with the apps you added and your tasks",
    alt: "The home screen: Work, Gym and Client Call Practice, and a list of open tasks.",
  },
  {
    file: "pages",
    caption: "Pages: a plan with a checklist and a budget",
    alt: "A page named Studio plan with goals, a budget table and a next step.",
  },
  {
    file: "work",
    caption: "Work: tasks from every project in one list",
    alt: "The task list, with tasks from two projects, their statuses and due dates.",
  },
  {
    file: "gym",
    caption: "Gym: today's workout and what is logged",
    alt: "Today's workout, Legs and core, with one of four exercises done.",
  },
  {
    file: "practice",
    caption: "Client call practice: today's replies",
    alt: "The practice screen with ten replies for today and a button to start round 1.",
  },
  {
    file: "agents",
    caption: "Connected agents: one key each, revoked here",
    alt: "Settings with two connected agents, one read only and one with write access.",
  },
] as const;

export function Screens() {
  return (
    <section className={styles.screens} aria-labelledby="screens-heading">
      <h2 id="screens-heading">What it looks like</h2>
      <p>The app's own screens, with sample data.</p>
      <ul>
        {SCREENS.map(({ file, caption, alt }) => (
          <li key={file}>
            <figure>
              <ScreenPicture file={file} alt={alt} phoneOnNarrow />
              <figcaption>{caption}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  );
}
