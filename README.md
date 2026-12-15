# Hoot's Flightdeck

A **to-do board for your projects and time**, with a built-in **code snippet library**, in light and dark mode.

> **Invited to a colleague's board?** You don't need to install anything. Start with
> [Getting started](docs/getting-started.md).

- **Board:** items sit in four priority columns (**Critical / High / Medium / Low**),
  each tagged with its project and groups. Filter by project, group, status or search
  to see one client's pile at a glance, even when you're juggling several. Paste a list
  to add many items at once, break items into checklists, track time per item
  with a timer and a weekly timesheet, move projects through delivery stages,
  [share a project](docs/user-guide.md#shared-projects) with a colleague, and archive
  finished work.
- **Snippets:** your reusable code (Deluge, JS, SQL, and others) in a two-pane library
  with search, tags, syntax highlighting and one-click copy, linked to the items and
  projects they were used for, so you stop rewriting the same thing for every client.
  Put placeholders like `{{org_id}}` in a snippet and fill them in when you copy.
- **Phone and offline:** host it once and install it on your phone from the browser.
  It opens and works without signal, and changes sync when you're back online.
- **The crew:** small pixel-art mascots who react as you work (and can be switched off).

It runs in one of two modes:

| | **Local mode** (default) | **GitHub mode** |
|---|---|---|
| Login | none | "Sign in with GitHub" |
| Where data lives | `data/` folder on your machine | a private repo in *your* GitHub account |
| Undo last change | yes | yes |
| Full history | no | every change is a git commit |
| Works offline | yes | yes, changes sync when you're back |
| Multi-device / phone | no | yes, if you host it (installable, works offline) |
| Multi-user | no | yes, each person gets their own private repo; share a project with one other person |
| Setup | `npm start` | create a GitHub App (about 5 minutes) |

## Quick start (local mode)

Needs [Node.js](https://nodejs.org) 18 or newer (`node --version`).

```bash
npm install
npm start
```

Open http://localhost:4317. Your board saves to `data/board.json`, archived items to
`data/archive.json` and snippets to `data/snippets/*.md`. All are git-ignored, so
pushing this repo never uploads your data.

## Documentation

| Guide | What's in it |
|---|---|
| [Getting started](docs/getting-started.md) | For invited users: signing in, your private data repo, installing on your phone, who can see what |
| [User guide](docs/user-guide.md) | The board, quick add, checklists, time tracking, undo, project stages, archive, shared projects, snippets and placeholders, the crew, using it on your phone, saving offline and keyboard shortcuts |
| [GitHub setup](docs/github-setup.md) | For whoever runs the board: the GitHub App, all settings, hosting on Render, inviting colleagues |
| [Development](docs/development.md) | Project structure, how saving and sync work, running the tests, adding a feature |

## Troubleshooting

- **Label says "Can't reach the server · retrying"**: the `npm start` terminal was
  closed or crashed. Start it again; waiting changes save on their own.
- **Label says "Not synced · retrying"** in GitHub mode: GitHub couldn't be reached.
  Your changes are kept and retried; click the label to retry now.
- **Port already in use**: `PORT=8080 npm start` (and update `BASE_URL` to match).
- **GitHub sign-in problems**: see [GitHub setup → Troubleshooting](docs/github-setup.md#troubleshooting).

## License

MIT. See [LICENSE](LICENSE).
