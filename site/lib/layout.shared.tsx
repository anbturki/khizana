import type { BaseLayoutProps } from "fumadocs-ui/layouts/shared";
import { BrandMark } from "@/components/brand-mark";
import { appName, REPOSITORY_URL } from "./shared";

export function baseOptions(): BaseLayoutProps {
  return {
    nav: {
      title: (
        <>
          <BrandMark />
          <span className="font-(family-name:--font-kufam) font-semibold text-lg">{appName}</span>
        </>
      ),
    },
    githubUrl: REPOSITORY_URL,
  };
}
