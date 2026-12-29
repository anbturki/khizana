import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({ url: "http://localhost:3960/" });

const { afterEach } = await import("bun:test");
const { cleanup } = await import("@testing-library/react");
const { installFetchDispatcher, resetFetchStub } = await import("./fetch-stub");
const { visit } = await import("./navigation-mock");

installFetchDispatcher();

afterEach(() => {
  cleanup();
  resetFetchStub();
  visit("/");
});
