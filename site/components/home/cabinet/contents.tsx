"use client";
import { type Dispatch, type SubmitEvent, useId, useState } from "react";
import styles from "./contents.module.css";
import { type App, CLIENT_CALL, type Exercise, MAIL, PROJECTS, type Task } from "./model";
import type { CabinetAction, CabinetState } from "./state";

type ContentProps = {
  state: CabinetState;
  dispatch: Dispatch<CabinetAction>;
  /** False while the agent is looking: its actions go through the tool button. */
  live: boolean;
};

function PagesContent({ state, dispatch, live }: ContentProps) {
  return (
    <div className={styles.sheet}>
      <p className={styles.sheetTitle}>Weekend trip</p>
      <ul className={styles.checklist}>
        {state.checklist.map(({ text, done }) => (
          <li key={text}>
            <label>
              <input
                type="checkbox"
                checked={done}
                disabled={!live}
                onChange={() => dispatch({ type: "tick", text })}
              />
              <span>{text}</span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function TaskRow({ task, dispatch, live }: Omit<ContentProps, "state"> & { task: Task }) {
  const { key, title, done } = task;
  return (
    <li data-done={done}>
      <button
        type="button"
        aria-label={done ? `${key} is done` : `Move ${key} to Done`}
        disabled={done || !live}
        onClick={() => dispatch({ type: "finish", key })}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path className={styles.check} d="M3.5 8.5l3 3 6-7" />
        </svg>
      </button>
      <span className={styles.taskTitle}>{title}</span>
      <span className={styles.taskKey}>{key}</span>
    </li>
  );
}

function WorkContent({ state, dispatch, live }: ContentProps) {
  return PROJECTS.map((project) => (
    <div key={project} className={styles.project}>
      <h3>{project}</h3>
      <ul className={styles.tasks}>
        {state.tasks
          .filter((task) => task.project === project)
          .map((task) => (
            <TaskRow key={task.key} task={task} dispatch={dispatch} live={live} />
          ))}
      </ul>
    </div>
  ));
}

function setMarks({ sets, logged }: Exercise) {
  return Array.from({ length: sets }, (_, index) => ({ number: index + 1, on: index < logged }));
}

function GymContent({ state, dispatch, live }: ContentProps) {
  return (
    <ul className={styles.exercises}>
      {state.exercises.map((exercise) => {
        const { name, target, sets, logged } = exercise;
        return (
          <li key={name}>
            <span className={styles.exerciseName}>
              {name}
              <span>{target}</span>
            </span>
            <span className={styles.sets} role="img" aria-label={`${logged} of ${sets} sets`}>
              {setMarks(exercise).map((mark) => (
                <span key={mark.number} data-on={mark.on} />
              ))}
            </span>
            <button
              type="button"
              className={styles.small}
              aria-label={`Log a set of ${name}`}
              disabled={!live || logged >= sets}
              onClick={() => dispatch({ type: "logSet", name })}
            >
              Log set
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function MailboxContent({ state, dispatch, live }: ContentProps) {
  return (
    <div className={styles.mail}>
      <p className={styles.address}>{MAIL.address}</p>
      <div className={styles.sheet}>
        <p className={styles.sheetTitle}>{MAIL.subject}</p>
        <p className={styles.quiet}>From {MAIL.from}</p>
        {state.codeShown ? (
          <p className={styles.code}>{MAIL.code}</p>
        ) : (
          <button
            type="button"
            className={styles.small}
            disabled={!live}
            onClick={() => dispatch({ type: "openMail" })}
          >
            Open message
          </button>
        )}
      </div>
    </div>
  );
}

function PracticeContent({ state, dispatch, live }: ContentProps) {
  const [typed, setTyped] = useState("");
  const inputId = useId();

  const check = (event: SubmitEvent) => {
    event.preventDefault();
    dispatch({ type: "checkReply", typed });
  };

  return (
    <form className={styles.practice} onSubmit={check}>
      <p className={styles.client}>{CLIENT_CALL.client}</p>
      <p className={styles.quiet}>Suggested reply: {CLIENT_CALL.reply}</p>
      <label htmlFor={inputId}>Type it from memory</label>
      <div className={styles.answer}>
        <input
          id={inputId}
          autoComplete="off"
          value={typed}
          disabled={!live}
          onChange={(event) => setTyped(event.target.value)}
        />
        <button type="submit" className={styles.small} disabled={!live || typed.trim() === ""}>
          Check
        </button>
      </div>
      <p className={styles.score} role="status">
        {state.score === null ? "" : `${state.score}% word match`}
      </p>
    </form>
  );
}

export const CONTENTS: Record<App, (props: ContentProps) => React.ReactNode> = {
  pages: PagesContent,
  work: WorkContent,
  gym: GymContent,
  mailbox: MailboxContent,
  practice: PracticeContent,
};
