# Khizana site

The home page and docs at khizana.aliturki.com. It is a separate project with its own lockfile.

| Command | What it does |
| --- | --- |
| `bun install` | Installs the packages |
| `bun run dev` | Opens the site on `http://127.0.0.1:3965` |
| `bun run typecheck`, `bun run lint` | Checks types and style |
| `bun run build` | Writes the static site to `out` |
| `bun run share-card` | Draws `public/og/home.png` again. Needs Google Chrome |
| `bun run settings-page` | Copies the tables of `../docs/settings.md` into the Configuration page |

Docs pages are in `content/docs`. The licences of fonts and packages are in `THIRD_PARTY_NOTICES.md`.

`public/visits.js` records visits to the live site. It does nothing on any other host, and the Khizana app has no
tracking.
