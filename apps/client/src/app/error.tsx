"use client";

import { ErrorRegion } from "@/components/states/error-region";

export default function RootError({ error, retry }: { error: Error; retry: () => void }) {
  return (
    <main className="flex flex-1 flex-col">
      <ErrorRegion error={error} onRetry={retry} />
    </main>
  );
}
