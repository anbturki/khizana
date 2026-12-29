import { PagesShell } from "@/components/pages/pages-shell";

export default function PagesLayout({ children }: LayoutProps<"/[workspace]/pages">) {
  return <PagesShell>{children}</PagesShell>;
}
