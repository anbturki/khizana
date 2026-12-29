"use client";
import { useState } from "react";
import { Choice } from "./cabinet/choice";
import styles from "./install.module.css";

const RUNNERS = ["npx", "bunx"] as const;
type Runner = (typeof RUNNERS)[number];
const RUNNER_LABEL: Record<Runner, string> = { npx: "npx", bunx: "bunx" };

const COPY_STATES = ["idle", "copied", "failed"] as const;
type CopyState = (typeof COPY_STATES)[number];
const COPY_LABEL: Record<CopyState, string> = {
  idle: "Copy",
  copied: "Copied",
  failed: "Failed",
};

export function Install() {
  const [runner, setRunner] = useState<Runner>("npx");
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const command = `${runner} khizana setup`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setCopyState("copied");
    } catch {
      setCopyState("failed");
    }
    setTimeout(() => setCopyState("idle"), 2000);
  }

  return (
    <div className={styles.install}>
      <Choice
        legend="Install with"
        name="runner"
        options={RUNNERS}
        labels={RUNNER_LABEL}
        value={runner}
        onChange={setRunner}
      />
      <div className={styles.command}>
        <code>{command}</code>
        <button type="button" onClick={copy}>
          <span aria-live="polite">{COPY_LABEL[copyState]}</span>
        </button>
      </div>
      <p className={styles.needs}>Needs Docker and Node.js.</p>
    </div>
  );
}
