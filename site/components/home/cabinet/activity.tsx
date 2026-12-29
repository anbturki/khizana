import styles from "./cabinet.module.css";
import { APP_FACTS, VIEWER_LABEL } from "./model";
import type { LogEntry } from "./state";

export function ActivityDrawer({ log }: { log: LogEntry[] }) {
  return (
    <section
      className={styles.compartment}
      data-place="activity"
      aria-labelledby="activity-heading"
    >
      <div className={styles.interior}>
        <h2 id="activity-heading">Activity</h2>
        <ol className={styles.log} aria-live="polite">
          {log.map(({ id, by, app, text, failed }) => (
            <li key={id}>
              <span>
                <strong>{VIEWER_LABEL[by]}</strong> {text}
              </span>
              <span className={styles.logApp}>{APP_FACTS[app].name}</span>
              <span className={styles.logResult} data-failed={failed}>
                {failed ? "Failed" : "Done"}
              </span>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
