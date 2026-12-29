import { describe, expect, test } from "bun:test";
import { movedIndex, type SpotlightSources, spotlightOptions } from "./spotlight";

const SOURCES: SpotlightSources = {
  text: "",
  recent: ["invoice", "notes"],
  apps: [
    {
      app: "wiki",
      name: "Work and wikis",
      description: "Pages.",
      icon: "book-open",
      accent: "slate",
    },
    { app: "keep", name: "Keep", description: "Capture notes.", icon: "bookmark", accent: "teal" },
  ],
  hits: [{ uri: "khizana://keep/note/1", app: "keep", title: "Work plan" }],
  destinations: [
    { id: "activity", label: "Activity", href: "/team/activity" },
    { id: "agents", label: "Settings: connected agents", href: "/team/settings/agents" },
  ],
};

const ids = (text: string) => spotlightOptions({ ...SOURCES, text }).map(({ id }) => id);

describe("spotlight options", () => {
  test("an empty query lists recent searches only", () => {
    expect(ids("")).toEqual(["recent:invoice", "recent:notes"]);
    expect(ids("   ")).toEqual(["recent:invoice", "recent:notes"]);
  });

  test("a query lists apps, then items from search, then places to go, ignoring case", () => {
    expect(ids("WOR")).toEqual(["app:wiki", "item:khizana://keep/note/1"]);
    expect(ids("agent")).toEqual(["item:khizana://keep/note/1", "goto:agents"]);
  });

  test("arrow keys wrap at both ends", () => {
    expect(movedIndex(0, -1, 3)).toBe(2);
    expect(movedIndex(2, 1, 3)).toBe(0);
    expect(movedIndex(0, 1, 0)).toBe(0);
  });
});
