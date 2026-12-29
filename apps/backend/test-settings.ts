import { withDefaults } from "@khizana/settings";

// A blank line in .env means "not set", as when the app itself starts.
for (const [name, value] of Object.entries(withDefaults(process.env))) {
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

// A made-up client, never sent to Google: the tests only build and read the sign-in address.
process.env.GOOGLE_CLIENT_ID ??= "placeholder.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET ??= "placeholder-not-a-secret";
