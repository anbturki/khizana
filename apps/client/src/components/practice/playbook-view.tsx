"use client";

import {
  CAVEATS,
  FRAMEWORKS,
  LANGUAGE_TOOLS,
  MOVES,
  PHASES,
  SOURCES,
} from "@khizana/mini-app-client-call-practice";
import { useTranslations } from "next-intl";
import { useCallLibrary } from "@/features/practice/hooks";
import { useWorkspace } from "@/features/workspaces/workspace-context";
import { MoveChip, moveFrequency, SourceLinks } from "./shared";

export function PlaybookView() {
  const t = useTranslations("practice.playbook");
  const { workspace } = useWorkspace();
  const library = useCallLibrary(workspace.id);
  const frequency = moveFrequency(library.data?.items ?? []);
  return (
    <div className="ccp-playbook" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="ccp-stack">
        <p className="ccp-eyebrow">{t("meta")}</p>
        <h2 className="ccp-title">{t("title")}</h2>
        <p className="ccp-text" style={{ maxWidth: "62ch" }}>
          {t("lede")}
        </p>
      </div>

      <div className="ccp-stack" style={{ gap: 12 }}>
        <h3 style={{ fontSize: 18, color: "var(--ccp-white)" }}>{t("frameworks")}</h3>
        <div className="ccp-row">
          {FRAMEWORKS.map((framework) => (
            <div className="ccp-card" key={framework.name}>
              <b style={{ color: "var(--ccp-white)" }}>{framework.name}</b>
              <span className="ccp-note">{framework.steps}</span>
              <span className="ccp-chips">
                {framework.moves.map((id) => (
                  <MoveChip id={id} key={id} />
                ))}
              </span>
              <span className="ccp-note">
                <SourceLinks keys={[framework.source]} />
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="ccp-stack" style={{ gap: 12 }}>
        <h3 style={{ fontSize: 18, color: "var(--ccp-white)" }}>
          {t("movesByPhase", { count: MOVES.length })}
        </h3>
        {PHASES.map((phase) => (
          <section className="ccp-card" key={phase.id} style={{ flex: "none" }}>
            <b style={{ color: "var(--ccp-white)" }}>{phase.label}</b>
            <span className="ccp-note">{phase.blurb}</span>
            {phase.moves.map((id) => {
              const move = MOVES.find((candidate) => candidate.id === id);
              if (move === undefined) return null;
              return (
                <details key={id}>
                  <summary>
                    <MoveChip id={id} />
                    <span className="ccp-text">{move.does}</span>
                  </summary>
                  <div className="body">
                    <span className="ccp-eyebrow">{t("sayItLike")}</span>
                    <p className="ccp-say">{move.say}</p>
                    <span className="ccp-eyebrow">{t("example")}</span>
                    <p>{move.example}</p>
                    <ul className="ccp-notes">
                      {move.tips.map((tip) => (
                        <li key={tip}>{tip}</li>
                      ))}
                    </ul>
                    {move.sources.length > 0 && (
                      <p className="ccp-note">
                        {t("basedOn")} <SourceLinks keys={move.sources} />
                      </p>
                    )}
                    <p className="ccp-note">{t("practicedIn", { count: frequency[id] ?? 0 })}</p>
                  </div>
                </details>
              );
            })}
          </section>
        ))}
      </div>

      <div className="ccp-stack" style={{ gap: 12 }}>
        <h3 style={{ fontSize: 18, color: "var(--ccp-white)" }}>{t("languageTools")}</h3>
        <ul className="ccp-list">
          {LANGUAGE_TOOLS.map((tool) => (
            <li key={tool.title}>
              <b>{tool.title}.</b> {tool.text} <SourceLinks keys={tool.sources} />
            </li>
          ))}
        </ul>
      </div>

      <div className="ccp-stack" style={{ gap: 12 }}>
        <h3 style={{ fontSize: 18, color: "var(--ccp-white)" }}>{t("caveats")}</h3>
        <ul className="ccp-list">
          {CAVEATS.map((caveat) => (
            <li key={caveat}>{caveat}</li>
          ))}
        </ul>
      </div>

      <div className="ccp-stack" style={{ gap: 12 }}>
        <h3 style={{ fontSize: 18, color: "var(--ccp-white)" }}>{t("allSources")}</h3>
        <ul className="ccp-list">
          {SOURCES.map((source) => (
            <li key={source.key}>
              <SourceLinks keys={[source.key]} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
