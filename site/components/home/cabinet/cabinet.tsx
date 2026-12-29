"use client";
import Link from "next/link";
import { useReducer } from "react";
import { DOCS, REPOSITORY_URL } from "@/lib/shared";
import { Install } from "../install";
import { SiteHeader } from "../site-header";
import { ActivityDrawer } from "./activity";
import styles from "./cabinet.module.css";
import { Choice } from "./choice";
import { Compartment } from "./compartment";
import { KeyCompartment } from "./key";
import { APPS, VIEWER_LABEL, VIEWERS } from "./model";
import { cabinetReducer, INITIAL_STATE } from "./state";

export function Cabinet() {
  const [state, dispatch] = useReducer(cabinetReducer, INITIAL_STATE);

  return (
    <div className={styles.room}>
      <div className={styles.cabinet}>
        <SiteHeader />
        <main className={styles.body} id="cabinet">
          <div className={styles.headline}>
            <span className={styles.carving} lang="ar" dir="rtl" aria-hidden="true">
              خزانة
            </span>
            <h1>Your small apps in one cabinet. You hold the keys.</h1>
            <p>
              Khizana is an open source home for small apps that you run yourself. Your AI agent
              uses the same apps as you, and opens only the doors on its key.
            </p>
            <Install />
            <div className={styles.start}>
              <Choice
                legend="Open the cabinet as"
                name="viewer"
                options={VIEWERS}
                labels={VIEWER_LABEL}
                value={state.viewer}
                onChange={(viewer) => dispatch({ type: "look", viewer })}
              />
              <p className={styles.links}>
                <Link href={DOCS.introduction}>Read the docs</Link>
                <a href={REPOSITORY_URL}>Source code</a>
              </p>
            </div>
          </div>
          {APPS.map((app) => (
            <Compartment key={app} app={app} state={state} dispatch={dispatch} />
          ))}
          <KeyCompartment state={state} dispatch={dispatch} />
          <ActivityDrawer log={state.log} />
          <section className={styles.empty} aria-labelledby="empty-heading">
            <h2 id="empty-heading">An empty shelf</h2>
            <p>Write a small app in TypeScript and it gets its own compartment.</p>
            <Link href={DOCS.writeAnApp}>Write a mini-app</Link>
          </section>
        </main>
        <div className={styles.plinth} aria-hidden="true" />
      </div>
      <p className={styles.note}>
        This cabinet is a drawing with sample data. The app's own screens are below.
      </p>
    </div>
  );
}
