import { describe, expect, test } from "bun:test";
import { SENT_LINKS } from "@khizana/shared/sent-links";
import { z } from "zod";
import {
  createRecordingTelegram,
  TEST_BOT_TOKEN,
} from "../modules/notify/testing/recording-telegram";
import { TELEGRAM_SECRET_HEADER } from "../modules/telegram-bot/http/telegram-webhook-routes";
import { FIRST_PARTY_MINI_APPS } from "./first-party-mini-apps";
import { type HostHarness, install, withHost, workspacePath } from "./testing/host-harness";

const SECRET = "host_app-commands-secret_7";
const CHAT_ID = 777_000_222;
const OTHER_CHAT_ID = 777_000_333;
const GRANT = ["records.write"] as const;
const issuedCode = z.object({ code: z.string() });

interface Sender {
  readonly chatId: number;
  readonly chatType: string;
}

const PRIVATE: Sender = { chatId: CHAT_ID, chatType: "private" };

function update(updateId: number, text: string, sender: Sender = PRIVATE) {
  const space = text.indexOf(" ");
  const length = space === -1 ? text.length : space;
  return {
    update_id: updateId,
    message: {
      message_id: 1,
      date: 1_762_600_000,
      chat: { id: sender.chatId, type: sender.chatType },
      from: { id: sender.chatId, is_bot: false, first_name: "O", username: "owner_tg" },
      text,
      entities: [{ type: "bot_command", offset: 0, length }],
    },
  };
}

function say(h: HostHarness, id: number, text: string, sender: Sender = PRIVATE) {
  const headers = new Headers({
    "content-type": "application/json",
    [TELEGRAM_SECRET_HEADER]: SECRET,
  });
  return h.fetch(SENT_LINKS.telegramWebhook.internal, {
    method: "POST",
    headers,
    body: JSON.stringify(update(id, text, sender)),
  });
}

const configured = { telegramBotToken: TEST_BOT_TOKEN, telegramWebhookSecret: SECRET };
const gym = [FIRST_PARTY_MINI_APPS.gym];

async function link(h: HostHarness) {
  const issued = await h.call("POST", "/api/me/telegram_link/codes", { as: h.users.owner });
  const { code } = issuedCode.parse(issued.body);
  await say(h, 1, `/link ${code}`);
}

async function createExercise(h: HostHarness, name: string) {
  const path = workspacePath(h.ws.a, "/apps/gym/exercises");
  const body = { name, unit: "reps" };
  const result = await h.call("POST", path, { as: h.users.owner, body });
  expect(result.status).toBe(200);
}

describe("mini-app commands over Telegram", () => {
  test("a linked chat logs a set that the app's own operation reads back, with an audit row", async () => {
    const telegram = createRecordingTelegram();
    await withHost({ apps: gym, env: configured, telegramFetch: telegram.fetch }, async (h) => {
      await install(h, h.ws.a, "gym", { grant: GRANT });
      await link(h);
      await createExercise(h, "Bench press");

      await say(h, 2, "/gym_log bench 60 8 3");
      const reply = telegram.requests.at(-1)?.body.text;
      expect(reply).toBe("Logged Bench press: 3 sets of 8 at 60. 3 sets logged.");

      const history = await h.call("GET", workspacePath(h.ws.a, "/apps/gym/history"), {
        as: h.users.owner,
      });
      expect(JSON.stringify(history.body)).toContain("Bench press");
      const logged = h.audit.events.find((event) => event.action.includes("logged"));
      expect(logged).toMatchObject({ source: "telegram", actor: { kind: "telegram" } });
    });
  });

  test("an unknown or ambiguous exercise is replied with the reason and logs nothing", async () => {
    const telegram = createRecordingTelegram();
    await withHost({ apps: gym, env: configured, telegramFetch: telegram.fetch }, async (h) => {
      await install(h, h.ws.a, "gym", { grant: GRANT });
      await link(h);
      await createExercise(h, "Bench press");
      await createExercise(h, "Bench dip");

      await say(h, 2, "/gym_log bench 60 8");
      expect(telegram.requests.at(-1)?.body.text).toContain("Bench dip, Bench press");
      await say(h, 3, "/gym_log deadlift 100 5");
      expect(telegram.requests.at(-1)?.body.text).toContain("No exercise matches");
      await say(h, 4, "/gym_log bench");
      expect(telegram.requests.at(-1)?.body.text).toContain("Use: log sets");
    });
  });

  test("an unlinked chat and a group chat run nothing", async () => {
    const telegram = createRecordingTelegram();
    await withHost({ apps: gym, env: configured, telegramFetch: telegram.fetch }, async (h) => {
      await install(h, h.ws.a, "gym", { grant: GRANT });
      await link(h);
      await createExercise(h, "Bench press");
      const sent = telegram.requests.length;

      await say(h, 2, "/gym_log bench 60 8", { chatId: OTHER_CHAT_ID, chatType: "private" });
      expect(telegram.requests.at(-1)?.body.text).toContain("not linked");
      await say(h, 3, "/gym_log bench 60 8", { chatId: CHAT_ID, chatType: "group" });
      expect(telegram.requests).toHaveLength(sent + 1);

      const history = await h.call("GET", workspacePath(h.ws.a, "/apps/gym/history"), {
        as: h.users.owner,
      });
      expect(JSON.stringify(history.body)).not.toContain("Bench press");
    });
  });

  test("a member whose workspace lacks the app gets a clear reply", async () => {
    const telegram = createRecordingTelegram();
    await withHost({ apps: gym, env: configured, telegramFetch: telegram.fetch }, async (h) => {
      await link(h);
      await say(h, 2, "/gym_today");
      expect(telegram.requests.at(-1)?.body.text).toContain("not available");
    });
  });

  test("help lists the gym commands for a linked chat", async () => {
    const telegram = createRecordingTelegram();
    await withHost({ apps: gym, env: configured, telegramFetch: telegram.fetch }, async (h) => {
      await link(h);
      await say(h, 2, "/help");
      const text = telegram.requests.at(-1)?.body.text ?? "";
      expect(text).toContain("/gym_today");
      expect(text).toContain("/gym_log");
      expect(text).toContain("/gym_done");
    });
  });
});
