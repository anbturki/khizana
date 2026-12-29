export const HOME_TITLE = "Khizana: a self-hosted home for your small apps and your AI agent";

export const HOME_DESCRIPTION =
  "Open source home for small apps that you run yourself: pages, work, gym and call practice. Your AI agent uses the same apps over MCP, with access you choose.";

export const HOME_SHARE_IMAGE = {
  path: "/og/home.png",
  alt: "Khizana: a cabinet with one compartment for each app, some doors open and one closed.",
} as const;

export const LIMITS = [
  {
    title: "It is alpha",
    detail: "Settings, data and the app contract can change between versions. Keep backups.",
  },
  {
    title: "You run it",
    detail: "There is no hosted version and no account to sign up for. You look after the machine.",
  },
  {
    title: "Apps are part of the build",
    detail: "A new app is a TypeScript package you add to the code. There is no app store.",
  },
  {
    title: "Mailbox is off",
    detail: "A normal install cannot receive mail, so setup does not offer the Mailbox app.",
  },
  {
    title: "English only",
    detail: "The Arabic translation is not finished, so the app does not offer it yet.",
  },
] as const;
