import { ConflictError, NotFoundError, UnprocessableError } from "@anbase/errors";
import { WIDGET_ERROR_CODES, WIDGET_LIMITS, type WidgetSize } from "@khizana/shared/host";
import { z } from "zod";
import type { AuditTarget } from "../../audit/core/audit-port";
import type { StoredWidget, WidgetPlacement } from "./widget-store";

const WIDGET_TARGET_KIND = "home_widget";
const HOME_TARGET_KIND = "home";
const widgetIdSchema = z.uuid();
const VALIDATION_FAILED = "Validation failed.";

export function widgetTarget(id: string): AuditTarget {
  return { kind: WIDGET_TARGET_KIND, id };
}

export function homeTarget(memberId: string): AuditTarget {
  return { kind: HOME_TARGET_KIND, id: memberId };
}

export function invalid(path: string, message: string): UnprocessableError {
  return new UnprocessableError([{ path, message }]);
}

/** A malformed id names nothing, so it reads as not found rather than invalid. */
export function requireWidgetId(id: string): string {
  if (!widgetIdSchema.safeParse(id).success) throw new NotFoundError();
  return id;
}

export function findWidget(layout: readonly StoredWidget[], id: string): StoredWidget {
  const widget = layout.find((candidate) => candidate.id === id);
  if (widget === undefined) throw new NotFoundError();
  return widget;
}

/** Positions 0..n-1 in list order, for the rows whose position differs. */
export function renumber(layout: readonly StoredWidget[]): WidgetPlacement[] {
  return layout.flatMap((widget, position) =>
    widget.position === position ? [] : [{ id: widget.id, position }],
  );
}

/** The layout with `id` moved to `position`, clamped to the ends. */
export function moved(
  layout: readonly StoredWidget[],
  id: string,
  position: number,
): StoredWidget[] {
  const widget = findWidget(layout, id);
  const rest = layout.filter((candidate) => candidate.id !== id);
  const at = Math.min(Math.max(position, 0), rest.length);
  return [...rest.slice(0, at), widget, ...rest.slice(at)];
}

export function limitReached(): ConflictError {
  return new ConflictError(
    `A home holds at most ${WIDGET_LIMITS.perMember} widgets. Remove one first.`,
    undefined,
    WIDGET_ERROR_CODES.limitReached,
  );
}

export function duplicateWidget(): ConflictError {
  return new ConflictError(
    "That widget is already on this home.",
    undefined,
    WIDGET_ERROR_CODES.duplicate,
  );
}

export function sizeNotAllowed(allowed: readonly WidgetSize[]): UnprocessableError {
  return new UnprocessableError(
    [{ path: "size", message: `This widget comes in ${allowed.join(", ")}.` }],
    VALIDATION_FAILED,
    undefined,
    WIDGET_ERROR_CODES.sizeNotAllowed,
  );
}

export function bodyTooLarge(): UnprocessableError {
  return new UnprocessableError(
    [{ path: "", message: `A request is at most ${WIDGET_LIMITS.requestBytes} bytes.` }],
    VALIDATION_FAILED,
    undefined,
    WIDGET_ERROR_CODES.tooLarge,
  );
}
