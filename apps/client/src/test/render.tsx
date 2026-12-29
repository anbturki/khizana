import {
  AuthConfigProvider,
  type AuthPort,
  AuthPortProvider,
  resolveAuthConfig,
} from "@anbase/auth-ui";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import type { CurrentWorkspace } from "@/features/workspaces/model";
import {
  type WorkspaceContextValue,
  WorkspaceProvider,
} from "@/features/workspaces/workspace-context";
import en from "../../messages/en.json";

export const TEST_USER = { id: "u1", name: "Sam", email: "sam@example.test", image: null };

export const TEAM_WORKSPACE: CurrentWorkspace = {
  id: "w1",
  name: "Team",
  slug: "team",
  role: "owner",
  personal: false,
};

const NO_AUTH: AuthPort = {};
const authConfig = resolveAuthConfig({ redirect: { isSafe: () => true } });

export interface RenderOptions {
  readonly workspace?: CurrentWorkspace;
  readonly authPort?: AuthPort;
  /** Wraps the root the way Next does in development, so effects run twice on mount. */
  readonly strictMode?: boolean;
  /** For a test that inspects the cache. */
  readonly queryClient?: QueryClient;
}

export function renderWithProviders(ui: ReactNode, options: RenderOptions = {}) {
  const queryClient =
    options.queryClient ?? new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const workspace = options.workspace ?? TEAM_WORKSPACE;
  const context: WorkspaceContextValue = { workspace, workspaces: [workspace], user: TEST_USER };
  return render(
    <QueryClientProvider client={queryClient}>
      <NextIntlClientProvider locale="en" messages={en} timeZone="UTC">
        <AuthPortProvider value={options.authPort ?? NO_AUTH}>
          <AuthConfigProvider value={authConfig}>
            <WorkspaceProvider value={context}>{ui}</WorkspaceProvider>
          </AuthConfigProvider>
        </AuthPortProvider>
      </NextIntlClientProvider>
    </QueryClientProvider>,
    { reactStrictMode: options.strictMode },
  );
}
