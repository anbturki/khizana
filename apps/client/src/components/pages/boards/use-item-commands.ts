"use client";

import type { NoteColor } from "@khizana/shared/host";
import {
  addLink,
  addNote,
  canAddLink,
  canAddNote,
  changeBox,
  changeLinkLabel,
  changeNote,
  removeItems,
  stageBoxes,
} from "@/features/pages/canvas-items";
import {
  type Alignment,
  alignBoxes,
  type Distribution,
  distributeBoxes,
} from "@/features/pages/canvas-snap";
import { writeTweak } from "@/features/pages/canvas-tweaks";
import type { CanvasDocument } from "./use-canvas-document";

export interface ItemCommands {
  readonly canAddNote: boolean;
  /** Places a note with its corner at `at`; returns its id, or null at the limit. */
  readonly addNote: (at: { x: number; y: number }) => string | null;
  readonly writeNote: (noteId: string, text: string) => void;
  readonly colourNote: (noteId: string, color: NoteColor) => void;
  /** Links `from` to `to`; returns the link's id, or null when that link cannot be made. */
  readonly link: (from: string, to: string) => string | null;
  readonly labelLink: (linkId: string, label: string) => void;
  readonly removeItems: (ids: readonly string[]) => void;
  readonly align: (ids: readonly string[], alignment: Alignment) => void;
  readonly distribute: (ids: readonly string[], direction: Distribution) => void;
  readonly tweak: (name: string, value: string) => void;
}

/** Notes, links, alignment and stylesheet tweaks, each one undo step. */
export function useItemCommands(doc: CanvasDocument): ItemCommands {
  const { content } = doc;

  function arrange(ids: readonly string[], places: Map<string, { x: number; y: number }>) {
    let next = content;
    for (const id of ids) {
      const place = places.get(id);
      if (place !== undefined) next = changeBox(next, id, place);
    }
    doc.commit(next);
  }

  function boxesOf(ids: readonly string[]) {
    const wanted = new Set(ids);
    return stageBoxes(content).filter((box) => wanted.has(box.id));
  }

  return {
    canAddNote: canAddNote(content),
    addNote: (at) => {
      if (!canAddNote(content)) return null;
      const added = addNote(content, at);
      doc.commit(added.content);
      return added.id;
    },
    writeNote: (noteId, text) => doc.commit(changeNote(content, noteId, { text })),
    colourNote: (noteId, color) => doc.commit(changeNote(content, noteId, { color })),
    link: (from, to) => {
      if (!canAddLink(content, from, to)) return null;
      const added = addLink(content, from, to);
      doc.commit(added.content);
      return added.id;
    },
    labelLink: (linkId, label) =>
      doc.commit(changeLinkLabel(content, linkId, label), `link:${linkId}`),
    removeItems: (ids) => doc.commit(removeItems(content, new Set(ids))),
    align: (ids, alignment) => arrange(ids, alignBoxes(boxesOf(ids), alignment)),
    distribute: (ids, direction) => arrange(ids, distributeBoxes(boxesOf(ids), direction)),
    tweak: (name, value) =>
      doc.commit({ ...content, styles: writeTweak(content.styles, name, value) }, `tweak:${name}`),
  };
}
