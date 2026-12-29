import { randomBytes, webcrypto } from "node:crypto";
import { type Generated, SETTING_NAMES, settingOf } from "@khizana/settings";
import type { Values } from "./prompts";

const GENERATORS: Record<Generated, () => string> = {
  "base64-key": () => randomBytes(32).toString("base64"),
  password: () => randomBytes(24).toString("hex"),
};

/** A new value for every generated setting that has none yet; a saved key is never replaced. */
export function missingKeys(values: Values): Values {
  const keys: Values = {};
  for (const name of SETTING_NAMES) {
    const { generated, group } = settingOf(name);
    if (generated === undefined || group === "database") continue;
    if ((values[name] ?? "") === "") keys[name] = GENERATORS[generated]();
  }
  return keys;
}

/** The pair browsers use to accept push messages from this Khizana (RFC 8292). */
export async function pushKeys(values: Values): Promise<Values> {
  if ((values.VAPID_PRIVATE_JWK ?? "") !== "") return {};
  const algorithm = { name: "ECDSA", namedCurve: "P-256" };
  const pair = await webcrypto.subtle.generateKey(algorithm, true, ["sign", "verify"]);
  const raw = await webcrypto.subtle.exportKey("raw", pair.publicKey);
  const { kty, crv, x, y, d } = await webcrypto.subtle.exportKey("jwk", pair.privateKey);
  const address = values.WEB_APP_URL ?? "";
  return {
    VAPID_PUBLIC_KEY: Buffer.from(raw).toString("base64url"),
    VAPID_PRIVATE_JWK: JSON.stringify({ kty, crv, x, y, d }),
    VAPID_SUBJECT: address.startsWith("https://") ? address : `mailto:${values.OWNER_EMAIL}`,
  };
}
