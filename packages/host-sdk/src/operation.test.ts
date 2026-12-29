import { describe, expect, test } from "bun:test";
import type { HostPermission } from "@khizana/shared/host";
import { z } from "zod";
import type { MiniAppContext } from "./context";
import { defineMiniApp, type MiniApp, type MiniAppFactory } from "./mini-app";
import {
  bindOperation,
  type CallableOperation,
  defineOperationSpec,
  type Operation,
  toCallable,
} from "./operation";
import type { HostPortsByPermission, MiniAppReferenceReader, MiniAppSearchWriter } from "./ports";

type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
function assertType<T extends true>(_proof: T): void {}
// A mapped copy forces a member-by-member comparison; a plain generic-to-generic assignment is
// decided by measured variance, which accepts property-syntax handlers too.
type Structural<T> = { readonly [K in keyof T]: T[K] };

type Needed = "references.read";
type Extra = "search.write";

const echoSpec = defineOperationSpec({
  id: "echo_text",
  title: "Echo",
  description: "Returns the text it was given.",
  access: "read",
  destructive: false,
  input: z.object({ text: z.string() }),
  output: z.object({ echoed: z.string(), length: z.number() }),
});

const echo = bindOperation<Needed, Extra, typeof echoSpec.input, typeof echoSpec.output>(echoSpec, {
  async handle(ctx, input) {
    assertType<Equals<typeof input, { text: string }>>(true);
    assertType<Equals<(typeof ctx.ports)["references.read"], MiniAppReferenceReader>>(true);
    assertType<Equals<(typeof ctx.ports)["search.write"], MiniAppSearchWriter | undefined>>(true);
    return { echoed: input.text, length: input.text.length };
  },
  formatTelegram(output) {
    assertType<Equals<typeof output, { echoed: string; length: number }>>(true);
    return output.echoed;
  },
});

describe("operation typing", () => {
  test("an operation with narrow schemas sits in a list of the erased operation type", () => {
    const operations: readonly Structural<Operation<Needed, Extra>>[] = [echo];
    expect(operations[0]?.spec.id).toBe("echo_text");
  });

  test("defineMiniApp infers the permission literals from the manifest", () => {
    const factory = defineMiniApp(() => ({
      manifest: {
        id: "typed",
        name: "Typed",
        shortName: "Typed",
        description: "Type-level check.",
        icon: "typed",
        version: "1.0.0",
        minHostVersion: "0.1.0",
        permissions: { required: ["references.read"], optional: ["search.write"] },
        sensitivity: "normal",
        settingsSchema: z.object({}),
        events: { publishes: [], subscribes: [] },
        ui: { navLabel: "Typed" },
        mcp: { toolsPrefix: "typed" },
        references: {
          contractVersion: 1,
          resourceKinds: [],
          linkKinds: [],
          capabilities: [],
          iconKeys: [],
        },
      },
      operations: [echo],
      resolver: null,
      embedder: null,
    }));
    assertType<Equals<typeof factory, MiniAppFactory<Needed, Extra>>>(true);

    const catalog: readonly MiniAppFactory<HostPermission, HostPermission>[] = [factory];
    expect(catalog).toHaveLength(1);
  });

  test("a narrowly typed app is a registered app", () => {
    const narrow: MiniApp<Needed, Extra> | null = null;
    const registered: MiniApp | null = narrow;
    expect(registered).toBeNull();
  });

  test("the host calls any registered operation with every port optional", () => {
    const registered: Operation<HostPermission, HostPermission> = echo;
    const callable: Structural<CallableOperation> = toCallable(registered);
    type CallablePorts = Parameters<CallableOperation["handle"]>[0]["ports"];
    assertType<Equals<CallablePorts["references.read"], MiniAppReferenceReader | undefined>>(true);
    expect(callable.spec.id).toBe("echo_text");
  });

  test("every host permission has exactly one port", () => {
    assertType<Equals<keyof HostPortsByPermission, HostPermission>>(true);
    expect(true).toBe(true);
  });

  test("the context exposes the ports the permissions allow", () => {
    type Ports = MiniAppContext<never, HostPermission>["ports"];
    assertType<
      Equals<Ports["references.write"], HostPortsByPermission["references.write"] | undefined>
    >(true);
    expect(true).toBe(true);
  });
});
