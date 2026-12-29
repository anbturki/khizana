import {
  OPERATION_ACCESS,
  WIDGET_FIELD_PATTERN,
  WIDGET_KEY_PATTERN,
  WIDGET_LIMITS,
  WIDGET_SHAPES,
  WIDGET_SIZES,
} from "@khizana/shared/host";
import type { ManifestWidget } from "../manifest";
import type { MiniApp } from "../mini-app";
import { findDuplicates, type IssueList } from "./issues";

const [READ_ACCESS] = OPERATION_ACCESS;
const EMPTY_INPUT = {};

function isOneOf(values: readonly string[], value: unknown): boolean {
  return values.some((candidate) => candidate === value);
}

function checkSizes(widget: ManifestWidget, at: string, issues: IssueList): void {
  const sizes: readonly unknown[] = widget.sizes;
  if (sizes.length === 0 || !sizes.every((size) => isOneOf(WIDGET_SIZES, size))) {
    issues.add(at, `Widget ${widget.key} allows one or more of ${WIDGET_SIZES.join(", ")}.`);
  }
  if (findDuplicates(widget.sizes).length) {
    issues.add(at, `Widget ${widget.key} lists a size more than once.`);
  }
}

function checkOperation(app: MiniApp, widget: ManifestWidget, at: string, issues: IssueList) {
  const operation = app.operations.find((candidate) => candidate.spec.id === widget.operation);
  if (operation === undefined) {
    issues.add(
      at,
      `Widget ${widget.key} names operation ${widget.operation}, which is not defined.`,
    );
    return;
  }
  if (operation.spec.access !== READ_ACCESS) {
    issues.add(at, `Widget ${widget.key} needs an operation with read access.`);
  }
  if (!operation.spec.input.safeParse(EMPTY_INPUT).success) {
    issues.add(at, `Widget ${widget.key} needs an operation whose input accepts no fields.`);
  }
}

function checkWidget(app: MiniApp, widget: ManifestWidget, at: string, issues: IssueList) {
  if (!WIDGET_KEY_PATTERN.test(widget.key)) {
    issues.add(at, "A widget key is lowercase words joined by underscores.");
  }
  const title = widget.title.trim();
  if (title === "" || title.length > WIDGET_LIMITS.titleChars) {
    issues.add(at, `A widget title is 1 to ${WIDGET_LIMITS.titleChars} characters.`);
  }
  if (!isOneOf(WIDGET_SHAPES, widget.shape)) {
    issues.add(at, `A widget shape is one of ${WIDGET_SHAPES.join(", ")}.`);
  }
  if (widget.field !== undefined && !WIDGET_FIELD_PATTERN.test(widget.field)) {
    issues.add(at, `Widget ${widget.key} names its field by a plain property name.`);
  }
  checkSizes(widget, at, issues);
  checkOperation(app, widget, at, issues);
}

export function checkWidgets(app: MiniApp, issues: IssueList): void {
  const { id, widgets = [] } = app.manifest;
  const at = `${id}.widgets`;
  if (widgets.length > WIDGET_LIMITS.perApp) {
    issues.add(at, `An app declares at most ${WIDGET_LIMITS.perApp} widgets.`);
  }
  for (const widget of widgets) checkWidget(app, widget, at, issues);
  for (const duplicate of findDuplicates(widgets.map((widget) => widget.key))) {
    issues.add(at, `Widget key ${duplicate} is declared more than once.`);
  }
}
