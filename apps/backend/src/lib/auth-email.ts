import { email } from "./email";

export async function sendAuthEmail(to: string, subject: string, html: string): Promise<void> {
  await email.send({ to, subject, html });
}
