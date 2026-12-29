# khizana

Installs and runs [Khizana](https://github.com/anbturki/khizana), your own home for pages, work, gym and practice. You use it in the browser, and your AI agents use the same data over MCP.

You need Docker with Compose 2.30 or newer, and Node.js 20.12 or newer.

```sh
npx khizana setup
```

| Command | What it does |
|---|---|
| `setup` | Set up and start, or change something later |
| `start`, `stop`, `status`, `logs` | Run it |
| `sign-in-link` | Print a one-time sign-in link |
| `upgrade` | Move to this version, after a database backup |
| `backup` | Copy the database, the files and their keys into a folder |
| `restore <folder>` | Replace everything here with a backup |
| `uninstall` | Remove it and keep the data; add `--delete-data` to delete that too, with the backups in the settings folder |

`npx khizana --help` lists every option.

Apache-2.0
