import { generateOGImage } from "fumadocs-ui/og";
import { notFound } from "next/navigation";
import { appName, getPageImageUrl } from "@/lib/shared";
import { source } from "@/lib/source";

export const revalidate = false;

const OG_COLOR = "#7a1c38";
const OG_TEXT_COLOR = "#f7e7a9";

export async function GET(_req: Request, { params }: RouteContext<"/og/docs/[...slug]">) {
  const { slug } = await params;
  const page = source.getPage(slug.slice(0, -1));
  if (!page) notFound();

  return generateOGImage({
    title: page.data.title,
    description: page.data.description,
    site: appName,
    primaryColor: OG_COLOR,
    primaryTextColor: OG_TEXT_COLOR,
  });
}

export function generateStaticParams() {
  return source.getPages().map((page) => ({
    lang: page.locale,
    slug: getPageImageUrl(page).segments,
  }));
}
