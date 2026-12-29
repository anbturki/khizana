"use client";

import { useTranslations } from "next-intl";
import { type RefObject, useRef, useState } from "react";
import {
  BOARD_IMAGE_TYPES,
  IMAGE_MAX_BYTES,
  IMAGE_READ,
  readBoardImage,
} from "@/features/pages/canvas-image";
import type { InsertKind, PlacedImage } from "@/features/pages/canvas-insert";
import { CANVAS_TOOL, type CanvasTool, isDrawTool } from "./canvas-tools";

const KILOBYTE = 1_000;
export const IMAGE_ACCEPT = BOARD_IMAGE_TYPES.join(",");

export interface StageTools {
  readonly tool: CanvasTool;
  /** The draw tool in hand, ready to place; the image tool only once a picture is chosen. */
  readonly drawTool: InsertKind | null;
  readonly image: PlacedImage | null;
  readonly notice: string | null;
  readonly fileInput: RefObject<HTMLInputElement | null>;
  /** Picks a tool; the image tool asks for a picture first. */
  readonly choose: (tool: CanvasTool) => void;
  readonly done: () => void;
  readonly pickFile: (file: File | undefined) => Promise<void>;
  readonly say: (message: string | null) => void;
}

/** The tool in hand, the picture the image tool will place, and the stage's one-line notice. */
export function useStageTools(): StageTools {
  const t = useTranslations("pages.canvas");
  const [tool, setTool] = useState<CanvasTool>(CANVAS_TOOL.select);
  const [image, setImage] = useState<PlacedImage | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const ready = tool !== CANVAS_TOOL.image || image !== null;

  async function pickFile(file: File | undefined) {
    if (file === undefined) return;
    const read = await readBoardImage(file);
    if (read.result !== IMAGE_READ.read) {
      setNotice(t(`imageRefused.${read.result}`, { max: Math.floor(IMAGE_MAX_BYTES / KILOBYTE) }));
      return;
    }
    setImage(read.image);
    setTool(CANVAS_TOOL.image);
    setNotice(t("imagePlace"));
  }

  return {
    tool,
    drawTool: isDrawTool(tool) && ready ? tool : null,
    image,
    notice,
    fileInput,
    choose: (next) => {
      setNotice(null);
      if (next === CANVAS_TOOL.image) {
        fileInput.current?.click();
        return;
      }
      setImage(null);
      setTool(next);
    },
    done: () => {
      setImage(null);
      setNotice(null);
      setTool(CANVAS_TOOL.select);
    },
    pickFile,
    say: setNotice,
  };
}
