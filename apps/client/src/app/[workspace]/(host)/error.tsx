"use client";

import { ErrorRegion } from "@/components/states/error-region";

export default function WorkspaceError({ error, retry }: { error: Error; retry: () => void }) {
  return <ErrorRegion error={error} onRetry={retry} />;
}
