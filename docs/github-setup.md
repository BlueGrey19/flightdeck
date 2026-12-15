# GitHub setup

Sign in with GitHub and keep your data in your own private repo. Back to the
[README](../README.md).

- [How it works](#how-it-works)
- [1. Create the GitHub App](#1-create-the-github-app)
- [2. Create your data repo and install the app on it](#2-create-your-data-repo-and-install-the-app-on-it)
- [3. Configure and run](#3-configure-and-run)
- [All settings](#all-settings)
- [Hosting on Render (use it on your phone)](#hosting-on-render-use-it-on-your-phone)
- [Hosting elsewhere](#hosting-elsewhere)
- [Inviting colleagues](#inviting-colleagues)
- [Shared projects](#shared-projects)
- [Troubleshooting](#troubleshooting)

---

## How it works

- You sign in with a **GitHub App**. Its login token only works on repos the app is
  **installed on**, so the board can touch your `triage-data` repo (and any shared
  project repos it creates for you) and nothing else: not your work repos or any other
  private code. **Administration** is what lets it create those shared repos and
  invite collaborators. (An OAuth App would need the `repo`
  scope, which grants access to *every* private repo you own.)
- The login code is exchanged for a token on the server, so the client secret
  never reaches the browser. The token is kept in an encrypted, HttpOnly cookie.
- Each user's data lives in **their own** private repo:

  ```
  <your-username>/triage-data
  ├── board.json              projects (colours, stages) + items, checklists, time
  │                           entries and the running timer
  ├── archive.json            archived items and closed projects (made on first archive)
  └── snippets/
      ├── books-create-invoice-a1b2.md
      └── ...                 one readable markdown file per snippet
  ```

  A snippet file starts with a short header (title, language, optional `type` for
  "Used in", tags, optional `projects`, dates), followed by the description and the
  code block. Links from items to snippets are stored on the items in `board.json`.

- Each change is a commit (`Add item: …`, `Tick step: …`, `Link snippet: …`,
  `Move Acme to Go Live`), so you can view history, diff and roll back on
  github.com. Archiving writes `archive.json` first and then `board.json` (two
  commits), so an interrupted move can never lose an item. You can also hand-edit
  snippet files there; the app picks them up.

## 1. Create the GitHub App

GitHub → **Settings → Developer settings → GitHub Apps → New GitHub App**
([direct link](https://github.com/settings/apps/new)).

| Field | Value |
|---|---|
| GitHub App name | anything, e.g. `my-flightdeck` |
| Homepage URL | `http://localhost:4317` (or your hosted URL) |
| Callback URL (GitHub now labels it **Redirect URI**) | `http://localhost:4317/auth/callback` |
| Expire user authorization tokens | ✅ leave on |
| Request user authorization (OAuth) during installation | optional |
| Webhook → Active | ❌ **untick** (not needed) |
| Repository permissions → **Contents** | **Read and write** |
| Repository permissions → **Administration** | **Read and write** (to create [shared project](#shared-projects) repos and invite collaborators) |
| *All other permissions* | No access |
| Where can this GitHub App be installed? | *Only on this account* (switch to *Any account* later to [invite colleagues](#inviting-colleagues)) |

Click **Create GitHub App**, then on the app's page:

- Copy the **Client ID**.
- Click **Generate a new client secret** and copy it.
- Note the app's URL name (the `my-flightdeck` part of `github.com/apps/my-flightdeck`).

## 2. Create your data repo and install the app on it

1. [Create a **private** repo](https://github.com/new?name=triage-data&visibility=private)
   named `triage-data`. Leave it empty.
2. Go to `https://github.com/apps/<your-app-name>` → **Install** → choose
   **Only select repositories** → pick `triage-data`.

If you skip this step, the app shows you these same two steps after you sign in.

## 3. Configure and run

```bash
cp .env.example .env
```

Fill in `.env`:

```ini
BASE_URL=http://localhost:4317
GITHUB_CLIENT_ID=Iv23li...
GITHUB_CLIENT_SECRET=...
GITHUB_APP_SLUG=my-flightdeck
SESSION_SECRET=<output of the command below>
```

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm start
```

Open http://localhost:4317 and click **Sign in with GitHub**.

## All settings

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `4317` | Port the server listens on |
| `BASE_URL` | `http://localhost:$PORT` | Public address. Callback is `BASE_URL/auth/callback` |
| `GITHUB_CLIENT_ID` | – | GitHub App client ID. **Setting this turns on GitHub mode** |
| `GITHUB_CLIENT_SECRET` | – | GitHub App client secret |
| `GITHUB_APP_SLUG` | – | App URL name, used for the "Install the app" link |
| `DATA_REPO` | `triage-data` | Name of each user's data repo |
| `SESSION_SECRET` | – | 32+ random chars; encrypts the login cookie (required in GitHub mode) |
| `ALLOWED_USERS` | *(anyone)* | Comma-separated GitHub usernames allowed to sign in |
| `ADMIN_USERS` | *(nobody)* | Comma-separated GitHub usernames who are Admins (can change anyone's SE/Agent role). Local mode: `me` unless set |
| `DATA_DIR` | `./data` | Where local mode keeps its files |
| `UNITS_REPO` | *(off)* | `owner/name` of the private repo that holds units, roles and the Race. Empty = those features are off |
| `GITHUB_APP_ID` | – | The GitHub App's ID (a number), so the server can write `UNITS_REPO` as the App |
| `GITHUB_APP_PRIVATE_KEY_FILE` | – | Path to the App's private key (`.pem`) |
| `GITHUB_APP_PRIVATE_KEY` | – | Or the key itself, with `\n` for line breaks (use this on Render) |

### Turning on units, roles and the Race

1. In the GitHub App's settings, note the **App ID** and, under **Private keys**, click
   **Generate a private key**. Keep the `.pem` file outside the repo and never commit it.
2. Create a **private** repo for the units data (for example `triage-units`) with a README.
3. Install the App on that repo: github.com/settings/installations → **Configure** →
   **Repository access** → add the repo. The App needs **Contents: read and write**.
4. Set `UNITS_REPO`, `GITHUB_APP_ID` and the key (`GITHUB_APP_PRIVATE_KEY_FILE` locally,
   `GITHUB_APP_PRIVATE_KEY` on Render), plus `ADMIN_USERS`, then restart.

## Hosting on Render (use it on your phone)

The repo includes a `render.yaml` Blueprint for Render's free web service. In GitHub
mode the server keeps nothing on disk, so the free tier is fine.

1. Push this repo to your GitHub account. In the Render dashboard choose
   **+ New → Blueprint**, let Render's GitHub app see this repo (only this one is
   needed), pick branch `main`, and Render reads `render.yaml`. Every push to `main`
   then redeploys automatically.
   - **Region:** `render.yaml` doesn't set one, so Render uses its default (Oregon).
     To choose, add `region: virginia` (next to GitHub's API, usually the fastest) or
     another region under `plan:` *before* applying the Blueprint: the region can't
     be changed once the service exists.
2. Render asks for the variables below (`SESSION_SECRET` is generated for you). Set
   each in the dashboard under **Environment**:
   - `BASE_URL`: the service's public address, `https://<name>.onrender.com` (no
     trailing slash). It must be `https`, which also turns on `Secure` cookies.
   - `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`: from your GitHub App settings.
   - `GITHUB_APP_SLUG`: the App's URL name (`github.com/apps/<slug>`), used for the
     "Install the app" link.
   - `DATA_REPO`: the name of the private data repo (just the name, for example
     `triage-data`; the owner is whoever signs in).
   - `ALLOWED_USERS`: your GitHub username. Leave it empty and anyone with a GitHub
     account could sign in, so set it.
3. In your GitHub App settings (**Edit** → *Identifying and authorizing users*),
   click **Add redirect URI** and enter `<BASE_URL>/auth/callback` exactly, including
   `/auth/callback`. Keep the localhost one for local development, then **Save changes**.
4. Open the `https://<name>.onrender.com` address and sign in.

**Free-tier sleep.** The free service sleeps after about 15 minutes without traffic,
and the first request afterwards can take up to a minute. The app copes: after 8
seconds without an answer it opens from the copy saved on your phone, your changes
are queued, and everything syncs by itself once the server is awake.

**Install it on your phone.**
- Android (Chrome): menu (three dots) → **Install app** (or **Add to Home screen**).
- iPhone (Safari): **Share** → **Add to Home Screen**.

It then opens full-screen like an app and works offline. After a deploy, a "New
version available" bar offers a one-tap reload.

## Hosting elsewhere

Any Node host works (Render, Railway, Fly.io, a VPS). In GitHub mode the server
keeps nothing on disk, so free tiers that wipe the filesystem on restart are fine.

1. Deploy with start command `npm start`.
2. Set the environment variables above on the host. Set `BASE_URL` to the
   `https://…` address. Cookies are automatically marked `Secure` on https.
3. In your GitHub App settings, **add** `https://<your-host>/auth/callback` as a
   second Redirect URI (keep the localhost one for local dev).
4. If it's just for you, set `ALLOWED_USERS=<your-username>`.

## Inviting colleagues

Each person signs in with their own GitHub account and gets their own private
`triage-data` repo. Nobody sees your board unless you share a project, and then only
that project is shared.

1. **Let other accounts install the app.** GitHub App settings → **Advanced** →
   **Make public**. This only lets other GitHub accounts install the app on their own
   repo; it doesn't share your data or the app's secret.
2. **Add their usernames.** Render → your service → **Environment** →
   `ALLOWED_USERS`, comma-separated, for example `you,colleague1,colleague2`
   (not case-sensitive). Saving restarts the service. Anyone not on the list sees
   "This board is private" after signing in.
3. **Send them the board's address and
   [Getting started](getting-started.md).** It walks them through signing in,
   creating their repo, installing the app on it and adding it to their phone.

To remove someone, take them off `ALLOWED_USERS`. Their data stays in their repo.

Keep `ALLOWED_USERS` set rather than empty: empty lets anyone with a GitHub account
use your server, and the free plan is sized for a handful of people. Each person's
GitHub requests count against their own rate limit, not yours.

## Shared projects

Sharing a project (see the [user guide](user-guide.md#shared-projects)) needs the
**Administration: Read and write** permission from [step 1](#1-create-the-github-app).

- **Existing App?** Add the permission under the App's **Permissions & events**. Then
  each person who already installed it must accept the new permissions: GitHub shows
  a prompt, or they go to **Settings → Applications → Installed GitHub Apps → Review
  request**. Until they do, they can't share their own projects (joining someone
  else's still works).
- **Where the data goes.** The app creates a private repo `triage-shared-<project>` in
  the sharer's account. It's added to their installation automatically, and the invited
  person should need no extra install for it.
- Sharing needs GitHub sign-in. Local mode has only a test version.

## Troubleshooting

- **GitHub says "The redirect_uri is not associated with this application"**: the
  Redirect URI (Callback URL) in your GitHub App doesn't exactly match
  `BASE_URL/auth/callback`. A common slip is adding the address without
  `/auth/callback`.
- **Stuck on "One-time setup" after creating the repo**: the app isn't installed on
  that repo. Open `github.com/apps/<your-app-name>` → Configure → add `triage-data`.
- **Server exits with "SESSION_SECRET must be set"**: generate one (see
  [step 3](#3-configure-and-run)).
- **Label says "Not synced · retrying"**: GitHub couldn't be reached. Your changes are
  kept and retried; click the label to retry now.
