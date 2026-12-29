import HostLayout from "@/app/[workspace]/(host)/layout";
import HomePage from "@/app/[workspace]/(host)/page";

/** Behind an app opened by its URL (a refresh, a link, a new tab) the workspace home is the page. */
export default function WorkspaceDefault({ params }: LayoutProps<"/[workspace]">) {
  return (
    <HostLayout>
      <HomePage params={params} searchParams={Promise.resolve({})} />
    </HostLayout>
  );
}
