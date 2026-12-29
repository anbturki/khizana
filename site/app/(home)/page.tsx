import { Cabinet } from "@/components/home/cabinet/cabinet";
import { Shelves } from "@/components/home/shelves";
import { JsonLd } from "@/components/json-ld";
import { HOME_DESCRIPTION, HOME_SHARE_IMAGE, HOME_TITLE } from "@/lib/home";
import { pageMetadata } from "@/lib/metadata";
import { homeJsonLd } from "@/lib/structured-data";

export const metadata = pageMetadata({
  title: HOME_TITLE,
  description: HOME_DESCRIPTION,
  path: "/",
  image: HOME_SHARE_IMAGE,
  type: "website",
});

export default function HomePage() {
  return (
    <>
      <JsonLd data={homeJsonLd()} />
      <Cabinet />
      <Shelves />
    </>
  );
}
