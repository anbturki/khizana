# Security

Please do not open a public issue for a security problem. Use "Report a vulnerability" on the Security tab of this repository.

Only the newest version gets fixes.

What Khizana does by default:

- It listens on `127.0.0.1`, and only its owner can create an account.
- Settings and keys are in files only you can read. Each install makes its own keys.
- The app's database role cannot change tables or rewrite the audit log.
- Its containers run without root and without extra privileges.
- A backup made with `khizana backup` holds your data and its keys, unencrypted, in a folder only you can read.

Khizana calls only the services you set up, with two exceptions:

- Checking a mail domain for the Mailbox app asks `cloudflare-dns.com`.
- A canvas may load its fonts from Google Fonts, in the browser of whoever opens it.
