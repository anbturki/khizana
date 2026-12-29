"use client";
import Link from "next/link";
import { type Dispatch, Fragment, useId } from "react";
import styles from "./cabinet.module.css";
import { CONTENTS } from "./contents";
import { Doors } from "./doors";
import { APP_FACTS, type App } from "./model";
import { type CabinetAction, type CabinetState, isOpen } from "./state";

type CompartmentProps = {
  app: App;
  state: CabinetState;
  dispatch: Dispatch<CabinetAction>;
};

/** Lets a long tool name wrap after an underscore instead of inside a word. */
function ToolName({ name }: { name: string }) {
  const parts = name.split("_");
  return (
    <code>
      {parts.map((part, index) => (
        <Fragment key={part}>
          {part}
          {index < parts.length - 1 && (
            <>
              _<wbr />
            </>
          )}
        </Fragment>
      ))}
    </code>
  );
}

function ToolCall({ app, state, dispatch }: CompartmentProps) {
  return (
    <div className={styles.toolCall}>
      <button type="button" onClick={() => dispatch({ type: "callTool", app })}>
        Call <ToolName name={APP_FACTS[app].tool} />
      </button>
      <p role="status">{state.agentResult[app]}</p>
    </div>
  );
}

export function Compartment({ app, state, dispatch }: CompartmentProps) {
  const { name, docs } = APP_FACTS[app];
  const Content = CONTENTS[app];
  const open = isOpen(state, app);
  const live = state.viewer === "you";
  const headingId = useId();

  return (
    <section className={styles.compartment} data-place={app} aria-labelledby={headingId}>
      <div className={styles.interior} inert={!open}>
        <h2 id={headingId}>{name}</h2>
        <div className={styles.content}>
          <Content state={state} dispatch={dispatch} live={live} />
        </div>
        <div className={styles.foot}>
          {live ? (
            <Link href={docs}>What {name} does</Link>
          ) : (
            <ToolCall app={app} state={state} dispatch={dispatch} />
          )}
        </div>
      </div>
      <Doors open={open} />
      {open ? null : (
        <div className={styles.closed}>
          <p>{name} is not on the key</p>
          <ToolCall app={app} state={state} dispatch={dispatch} />
        </div>
      )}
    </section>
  );
}
