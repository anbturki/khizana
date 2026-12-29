import { WorkLayout } from "@/components/work/work-layout";

export default async function WorkAppLayout({
  params,
  children,
}: LayoutProps<"/[workspace]/a/work">) {
  const { workspace } = await params;
  return <WorkLayout slug={workspace}>{children}</WorkLayout>;
}
