"use client";
import type { Dispatch } from "react";
import styles from "./cabinet.module.css";
import { Choice } from "./choice";
import { APP_FACTS, OPTIONAL_APPS, SCOPE_LABEL, SCOPES } from "./model";
import type { CabinetAction, CabinetState } from "./state";

const FIRST_TOOTH_X = 112;
const TOOTH_STEP = 24;

function KeyDrawing({ state }: { state: CabinetState }) {
  return (
    <svg className={styles.keyDrawing} viewBox="0 0 230 66" aria-hidden="true">
      <path d="M58 22h160v12H58z" />
      <path
        fillRule="evenodd"
        d="M32 0a28 28 0 1 0 0 56 28 28 0 0 0 0-56zm0 14a14 14 0 1 1 0 28 14 14 0 0 1 0-28z"
      />
      {OPTIONAL_APPS.map((app, index) => (
        <rect
          key={app}
          className={styles.tooth}
          data-on={state.keyApps.includes(app)}
          x={FIRST_TOOTH_X + index * TOOTH_STEP}
          y="34"
          width="16"
          height="28"
        />
      ))}
    </svg>
  );
}

export function KeyCompartment(props: { state: CabinetState; dispatch: Dispatch<CabinetAction> }) {
  const { state, dispatch } = props;
  return (
    <section className={styles.compartment} data-place="key" aria-labelledby="key-heading">
      <div className={styles.interior}>
        <h2 id="key-heading">Your agent's key</h2>
        <KeyDrawing state={state} />
        <div className={styles.keyFields}>
          <Choice
            legend="Access"
            name="scope"
            options={SCOPES}
            labels={SCOPE_LABEL}
            value={state.scope}
            onChange={(scope) => dispatch({ type: "scope", scope })}
            legendClassName={styles.legend}
          />
          <fieldset>
            <legend className={styles.legend}>Apps it opens</legend>
            <div className={styles.keyApps}>
              {OPTIONAL_APPS.map((app) => (
                <label key={app}>
                  <input
                    type="checkbox"
                    checked={state.keyApps.includes(app)}
                    onChange={() => dispatch({ type: "toggleApp", app })}
                  />
                  {APP_FACTS[app].name}
                </label>
              ))}
            </div>
          </fieldset>
          <p>Pages are part of the home, so every key reaches them.</p>
        </div>
      </div>
    </section>
  );
}
