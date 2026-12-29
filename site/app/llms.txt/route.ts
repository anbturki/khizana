import { HOME_DESCRIPTION, LIMITS } from "@/lib/home";
import { appName, REPOSITORY_URL, siteUrl } from "@/lib/shared";
import { docsLlms } from "@/lib/source";

export const revalidate = false;

export async function GET() {
  const index = await docsLlms.serve("/llms.txt");
  if (!index) return new Response(null, { status: 404 });
  const pages = (await index.text()).replace(/^# .*\n+/, "");
  const limits = LIMITS.map(({ title, detail }) => `- ${title}: ${detail}`).join("\n");

  const body = `# ${appName}

> ${HOME_DESCRIPTION}

Website: ${siteUrl("/")}
Source code (Apache-2.0): ${REPOSITORY_URL}

## Limits

${limits}

## Documentation

${pages}

All pages in one file: ${siteUrl("/llms-full.txt")}
`;
  return new Response(body, {
    headers: { "content-type": "text/plain; charset=utf-8" },
  });
}
