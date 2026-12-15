# Getting started (for invited users)

Someone on your team runs a Flightdeck and has invited you. This page takes you
from nothing to your own board on your laptop and phone in about five minutes. Back
to the [README](../README.md).

**What you need**
- A GitHub account (free). If you don't have one, sign up at
  [github.com/signup](https://github.com/signup).
- The board's address, which the person who invited you sends you (something like
  `https://<name>.onrender.com`).

## 1. Ask to be added

Send the person who runs the board your **GitHub username** (shown at the top right
of github.com when you click your picture). Only usernames they've added can sign in.

## 2. Sign in

Open the board's address and click **Sign in with GitHub**, then **Authorize**.

If nobody has used the board for a while, the first load can take up to a minute
while the server wakes up. That's normal on the free hosting plan.

## 3. One-time setup: your private data repo

Your board is saved in a **private repo in your own GitHub account**, called
`triage-data`. After signing in, the app shows a "One-time setup" screen with two
links:

1. **Create a private repo** named `triage-data`. The link fills in the name and
   *Private* for you. Leave it empty (no README) and click **Create repository**.
2. **Install the app**. Choose **Only select repositories**, pick `triage-data`, and
   click **Install**. Don't choose *All repositories*: the app only needs this one.

Back on the board, click **I've done this, check again**. Your empty board opens.

## 4. Put it on your phone

Open the same address on your phone and sign in, then:
- **Android (Chrome):** menu (three dots) → **Install app** (or **Add to Home screen**).
- **iPhone (Safari):** **Share** → **Add to Home Screen**. (It must be Safari.)

It opens full-screen like an app and works offline: changes you make without signal
are kept on the phone and sync when you're back online. If it asks you to sign in
again from the home-screen icon, do it once.

## Sharing a project

A colleague can share one project with you. You then both work on it.

1. Sign in. If someone has invited you, **Invitations** appears in the sidebar.
2. Click **Join**. If GitHub won't let the app accept for you, click **Open GitHub**,
   accept the invitation there, then click **I've accepted**.
3. If GitHub asks you to accept updated permissions for the app, accept them.

Joining is refused if you already have a project with the same name. Rename yours first.

- **Shared:** the project's items, steps, status and priority. You both see each
  other's changes within about a minute.
- **Private to you:** your time entries and timer, company-log ticks, snippets, and all
  your other projects. The other person never sees your time.
- **Leave:** open the project, click **Settings**, then **Leave**. It disappears from your board. Your time on it stays in your Timesheet, and a
  timer running on it is stopped and logged first.

## Who can see what

- **Your data** lives in your `<your-username>/triage-data` repo. Other users of
  the board can't see it, and you can't see theirs, unless one of you
  [shares a project](#sharing-a-project). Only that project is shared.
- **The app** can only reach the repo you installed it on, not your other repos.
- **The person running the server** hosts the code that handles your sign-in and
  passes your changes to GitHub, so you're trusting their server the same way you'd
  trust any hosted tool. The code is open in this repo if you want to check what it
  does.
- Every change is a commit in your repo, so you get full history and can roll back
  on github.com.

## Next

- Learn the board, quick add, checklists, time tracking and snippets in the
  [user guide](user-guide.md).
- **"This board is private … is not on the allowed list"**: your username hasn't been added yet, or was
  added with a typo. Ask the person running the board.
- **Stuck on "One-time setup"**: check the repo is named exactly `triage-data`, and
  that the app is installed on it: open
  [github.com/settings/installations](https://github.com/settings/installations) →
  the board's app → **Configure** → make sure `triage-data` is selected.
- **Stopping**: delete or keep your `triage-data` repo, and uninstall the app from
  [github.com/settings/installations](https://github.com/settings/installations).
