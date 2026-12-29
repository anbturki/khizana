import type { ReactNode } from "react";

/** The one big number a card leads with. */
export function StatFigure({ children }: { children: ReactNode }) {
  return <p className="font-bold text-[2.125rem] tracking-tight">{children}</p>;
}
