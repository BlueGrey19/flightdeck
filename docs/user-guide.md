# User guide

How to use Flightdeck day to day. For setup, see the [README](../README.md); for
signing in with GitHub, see [GitHub setup](github-setup.md).

- [The board](#the-board)
- [Adding items](#adding-items)
- [Checklists](#checklists)
- [Time tracking](#time-tracking)
- [Days off](#days-off)
- [Undo](#undo)
- [Project stages](#project-stages)
- [Archive](#archive)
- [Shared projects](#shared-projects)
- [Race](#race)
- [Snippets](#snippets)
- [The crew](#the-crew)
- [Saving and working offline](#saving-and-working-offline)
- [Keyboard shortcuts](#keyboard-shortcuts)

---

## The board

- **Four priority columns** side by side (2×2 on smaller screens, stacked on phones).
  Change an item's priority from its `⋯` menu, or **drag the card** to another column.
- **Slim cards.** Click a card to open it and see its description, change its status,
  edit or delete it. Cards with a description show a small ≡ icon after the title.
- **Status per item:** Open, Doing, Testing, Blocked, Done. Click the status pill on a
  card to change it. Done items fold away under "✓ N done" in each column, and the item
  remembers the date it was marked done.
- **Cards or Compact view.** Compact shows one line per item. Your choice is remembered.
- **Side menu:** Timesheet, Race (when units are on), **Projects**, **Board** and Archive, with
  Snippets, the save status and your profile pinned at the bottom. **Board** shows every item;
  its arrow folds the four priorities under it, and **Projects** folds open and shut too
  (remembered on this device). Clicking a project or a priority filters the board. When you
  come back, the app reopens the screen you were last on.
  The small **↕** button on the Projects row puts the list in reorder mode: drag a project by its **≡** handle (or focus the handle and press ↑ or ↓). Each move is saved at once; Escape or **Done** finishes, and Escape during a drag puts the project back. The order is yours alone and follows you between devices; In-house stays on top.
  The board itself has a **group filter** and **search**. They combine (e.g. Project: Acme + Group: Books),
  and every active filter shows as a removable chip under the title.
- **Status pills** in the header show counts and work as filters too, next to a
  progress bar with the done percentage.
- **Groups:** give an item several, separated by commas (`Books, Reporting tags`). Each
  shows as its own chip; click one to filter by it.
- **Search everything:** the box at the top of the side menu (`Ctrl+K`, or `Cmd+K` on a
  Mac) searches items, projects, groups, snippets and the archive at once. Results open
  beside the menu, grouped under Items, Projects, Groups, Snippets and Archived. Use
  `↑` `↓` and `Enter`, or click one: an item opens its popup, a project or group filters
  the board, a snippet opens in Snippets, and an archived item opens on the Archive page.
  `Esc` closes the results. On a phone it sits in the slide-out menu.
- **Projects:** click **+** on the Projects row in the sidebar in the sidebar to add one (a name and a
  colour). On a project's page, **Settings** (next to Snippets) holds its **name** (rename it here while online; on a shared project only SEs and Admins can, and the GitHub repo name stays the same), its **accent
  colour**, sharing, **Close project** and **Remove project**. The project's view takes
  on its colour, and its chip shows in that colour on every card. In-house has no
  Settings.
- **Themes and phones:** light, dark or auto theme (follows your system), switchable in
  **Your profile** under **Preferences**. On phones the sidebar becomes a slide-out menu, and the top bar names the page
  (on a project: its colour dot and name). A project's stage is a small card with **Move on**; tap the card to see every stage.
  **Documents**, **Settings** and **Compact view** sit in the **⋯** button in the top bar, and the round **+** at the bottom right
  gives **Add item** and **Quick add**. A small badge in the top bar appears only while changes aren't saved yet (tap it to retry).
  Empty priority columns fold into one line, and on the Archive the pickers sit behind one **Filters** button.

## Adding items

- **Add item** (or press `N`) adds one item with a title, project, priority, stage,
  group and description.
- **Quick add** (or press `Q`) turns a pasted list, such as a client's email of
  amendments, into many items at once:

  ```
  - Fix login redirect
      > Users land on a blank page after signing in.
      - Check callback URL
  - Update invoice template
  ```

  | In the list | Becomes |
  |---|---|
  | A line | an item (bullets and numbering like `-`, `•`, `1.`, `a)` are stripped) |
  | An indented line | a checklist step of the item above |
  | A line starting with `>` | the description of the item above |
  | A line over 200 characters | an item with a shortened title; the full text goes in its description |

  Set the **project, priority and group** once for the batch, plus an optional
  **description for every item** (added before each item's own description). The
  preview lets you edit titles, priorities, steps and descriptions, or remove anything,
  before you add. Up to 100 items are saved as one change (one commit in GitHub mode).
  `Ctrl+Enter` adds from the text box.

## Checklists

Break an item into steps from its popup:

- Type a step and press **Enter** to add it. The box stays ready for the next one.
- Tick a step off, click its text to edit it (Enter saves, Esc cancels), or remove it
  with ×.
- Cards show progress as `☑ 2/5`, green when every step is done. Search finds step text
  too. The item's status stays manual.

## Time tracking

Track how long each item takes, then use the **Timesheet** page to report it.

**Timer**

- Click the **▶** on a card (it shows when you hover, and is always there on a touch
  screen), or **Start timer** in the item's popup. With an item's popup open, `T`
  starts or stops it.
- **One timer runs at a time.** Starting another stops the first and logs it, and the
  message says so, e.g. *Stopped “A” (25m) · started “B”*.
- A running timer shows as `● 0:42` on its card and in a pill floating at the bottom
  of **every page**, with a **Stop** button. Click the item's name in the pill to open it.
- **Every stop opens the Stop window** (the Stop buttons, switching to another item, and
  archiving, closing or deleting an item that is being timed). It shows **Started** and
  **Stopped** and the **Time to log**. Forgot to stop for lunch? Click a box (it gets a
  purple outline), then use **−15, −5, +5, +15** to move just that time, or type it as
  `HH:MM`. Stopped can't be later than now or before Started. If the timer ran past
  midnight the day shows next to the time. Below that, pick the Timesheet **Category**
  (it starts on the item's last one, so most stops need no click) and optionally add a
  **Description**; both are saved on the entry. **Log 3h 20m** (or `Enter`) saves it: the entry
  starts at the Started time you chose, on that day. **Discard** throws the timer away.
  **Keep running** (or `Esc`) closes the window and the timer carries on. When you switch
  items, the old one is confirmed first, then the new one starts.
- The timer keeps running if you close the browser, because it is saved with your board.
- **Welcome back.** If you come back after 30 minutes or more away with a timer running,
  a small window asks *Still working on it?* **Yes, keep going** carries on. **I stopped**
  opens the Stop window, so you can nudge Stopped back to when you really finished.
- Archiving an item, closing a project or moving a project to a new stage logs a timer
  running on an affected item first, so its time goes along. Deleting an item deletes its
  time with it.

**Entries**

- An item's popup has a **Time** section: the total, the entries (newest first) and an
  **Add time** row. Type how long, optionally pick another day and add a note, then press
  **Enter**. These all work: `90`, `45m`, `2h`, `1h30`, `1h 30m`, `1.5h`, `1:30`.
  An entry is between 1 minute and 24 hours.
- Click an entry, or its **pencil**, to **edit** its time, day or note (Enter saves, Esc
  cancels). **×** removes it, with Undo. Long notes are cut short in the list; hover to see them in full. An item holds up to 500 entries.
- Cards show the total next to a clock icon, e.g. 2h 15m.
- A project's page shows **Your time** under its name: all the time you've logged on its
  items since the start, archived items included, rounded like the Timesheet. On a shared
  project it's only your own time.

**Timesheet page** (first in the sidebar)

- Shows one week, **Monday to Sunday**, with ← **This week** → to move around and a
  project filter. Rows are grouped by project (with a subtotal), one row per item, one
  column per day, and a total for each row, each day and the week.
- Reports round **each item's time per day and category** to 15 minutes: the exact minutes
  are added first, then rounded once, up to the next quarter, except that 1 or 2 minutes
  past a quarter rounds down, and anything under 15 counts as 15. So 20 + 10 minutes on one
  day counts as 30, and 31 as 30. This matches how time is logged in the company system.
  Your exact times are always kept; switch on **Exact times** to see them instead.
- Entries of **archived items** count too and are marked *Archived*.
- Click a time to see the entries behind it.
- **Copy** puts one line per entry on the clipboard, tab-separated, ready to paste into a
  spreadsheet: date, project, item, category, exact hours (like `1.75`), note and rounded
  hours. The rounded hours sit on the last entry of each item, day and category, so adding
  up that column gives the rounded total. **Download CSV** saves the same with a header row
  and minutes columns, as `timesheet-<Monday's date>.csv`.
- The header (Hoot and the two bars) stays at the top while you scroll the rows.
- **Last week's company logging:** the first time you open the app in a week, a window lists the days of last week
  (Mon–Fri) whose board time you haven't ticked in the company system yet, with the projects and what's missing, and
  flags a tick that has gone stale. **Open last week** jumps to it; **Later** closes it, and it won't come back that
  week. Until everything is ticked, a slim banner at the top of the Timesheet says how much is missing, with a
  **Show last week** link. It only looks at your own time (archived items included), not at weekends.
- **On a phone** the table becomes a list. Pick a day from the strip (**Mon** to **Sun**,
  each with its total, and **Week**; it opens on today) and the items below show that
  day's time, grouped by project, with the full title. Tap an item to see its entries,
  and **Open item** to open it. Copy and Download CSV are the icon buttons beside the project
  filter, and **Exact times** is in the **···** menu. Copy and CSV still cover the whole week.

## Days off

South African public holidays are built in (a holiday on a Sunday moves to the Monday). On a public holiday, and on
your own leave or sick days, Hoot expects no 6 hours: the day adds nothing to the target, so his droplets and
hearts don't drain for it, and the Monday popup doesn't draw him worse because of it.

- **From the Timesheet:** click a weekday's header (Mon–Fri) and choose **Working day**, **Leave**, **Sick** or
  **Public holiday (one-off)** (for a day that isn't built in, like an election day). The day gets a small tag
  under its date and a hatched column. A built-in holiday just shows its name.
- **From your profile:** **Days off** opens a window with your leave and sick days for the year (pick the year at
  the top, next to the count of public holidays on weekdays). Choose your **First day off** and **Last day off** (both are
  days off) and a kind, then **Add days off**: every weekday in between that isn't a public holiday is marked, up to 400 days. **Coming up**
  and **Taken** list them, with consecutive days of the same kind as one row; **×** removes the row (with Undo).
- Only weekdays can be days off. Public holidays aren't counted as leave. Only you see your days off.
- Time still counts: if you work on a day off it shows as normal, and the Monday reminder still asks you to
  tick it in the company system.

## Undo

After changing an item's status, priority, project or stage, saving an edit, or
archiving one item, or removing a time entry, a message at the bottom offers **Undo** for about 6 seconds.
Hovering over it keeps it open. `Ctrl+Z` does the same while the message is showing
(but not while you're typing in a field). Deletes ask first instead of offering Undo.

## Project stages

Every project moves through the same delivery stages. New projects start in Discovery; projects that already existed stay where they were (Implementation unless you moved them):

| Stage | Suggested groups |
|---|---|
| Discovery | Scoping, Scoping Meeting, Solution Presentation |
| Implementation | Development, Configuration |
| Go Live | Training, Customer Testing, Defect Resolution |
| Acceptance | Final Review, Project Closure |
| Hypercare | User Onboarding, Support Takeover |

- Filter the board to a project to see its **stage track** and a **Move to <next stage>**
  button. The sidebar shows each project's current stage.
- **Moving forward** archives the project's done items from earlier stages. Unfinished
  items stay on the board with a small chip showing the stage they came from.
- **Stepping back:** click an earlier stage on the track. Nothing is archived.
- New items take the project's current stage; change an item's stage in its edit popup.
  The Group field suggests the stage's activities first.
- On Hypercare the button becomes **Close project**.

## Documents

Every project except In-house can hold documents, usually the SOW. Click **Documents** in the project's header (next to Snippets and Settings) to see them, add more, preview or download them.

- **Add:** anyone on the project can add a file or a link. A file can be any type up to 25 MB. For anything bigger, add a link to it instead (for example a WorkDrive link); a link must start with http:// or https://.
- **Preview:** PDFs and images (png, jpeg, gif, webp) open in a viewer inside Flightdeck. Other files can be downloaded. If your browser can't show a PDF in the viewer (some phones), use **Open in new tab** or **Download**.
- **Remove:** SEs and Admins can remove documents on any project. An Agent can remove them on their own private projects, but not on a shared one.
- **Who sees them:** on a shared project everyone on it sees the documents, and the change dot lights up for the others when you add or remove one. On a private project only you do.
- **Where files are kept:** in your private data repo (`docs/`), or for a shared project in that project's shared repo. When you share a project, its files are copied to the shared repo. Closing a project keeps its documents for when you reopen it.

## Archive

- **Archive done** (next to the search box) archives the done items the current filters
  show, e.g. everything done in Project: Acme + Group: Development.
- **Archive one item** from its `⋯` menu or popup, with Undo.
- **Close project** (from the stage track on Hypercare, or **Settings** on the project's page)
  moves all of a project's items to the archive and takes the project off the board.
- The **Archive** page lists archived items with search and project, group and stage
  filters. **Restore** puts an item back exactly as it was; **Reopen project** brings
  back a closed project with all its items.

## Shared projects

Work on one project together with another person. Sharing needs GitHub sign-in.

- **Share a project:** open the project, click **Settings**, then **Share with your
  unit…** (or **Share…** if units aren't set up), and tick who gets it. To share a
  brand-new project, click **+** next to Projects, tick **Share with other people**, and add
  it. SEs can also type a GitHub username to share with someone outside their unit.
  In-house can't be shared.
- **What happens:** the app creates a private repo `triage-shared-<project>` in your
  GitHub account, copies the project's items and archived items there (without anyone's
  time), invites the other person and moves the project onto the shared board.
- **Joining:** the other person sees **Invitations** in the sidebar and clicks **Join**.
  If GitHub won't let the app accept for them, they click **Open GitHub**, accept there,
  then click **I've accepted**. Joining is refused if they already have a project with
  the same name. They rename theirs first.
- **Working together:** you can both add items, change priority and status, tick steps,
  edit, archive and restore, change the stage or colour, and close the project. Changes
  show up for the other person within about a minute, or when they switch back to the
  tab. A **Shared** badge shows who the project is shared with.
- **Always private:** your time entries and timer on shared items (the Timesheet, CSV
  and Hoot count only your own time), company-log ticks, snippets (snippet links are
  hidden on shared items), and all your other projects and In-house.
- **Leave** (the person who joined; in the project's **Settings**): the project disappears from your board. Your time
  stays in your Timesheet as archived copies. A running timer on it is stopped and
  logged first.
- **Stop sharing** (the creator; in the project's **Settings**): the other person loses access and you keep the
  project. Inviting someone new afterwards isn't possible yet.
- **Not yet possible:** moving an item between a private and a shared project, turning
  a shared project back into a private one, and more than two people.
- **Agent items:** when units are set up, items an Agent adds to a shared project are **Agent items**, and an SE or Admin can tick **Add for agents** when adding one (in Quick add too, once a shared project is chosen). Agents see only Agent items on a shared project (anyone's). SEs and Admins see their own items by default and switch with **Mine / Agents / Both** at the end of the project title row; in **Both** each Agent item shows who made it. It works the same on All items and the Priority pages, and the counts follow what is shown. The **Archive** page follows the same choice, with its own Mine / Agents / Both switch (the same setting). The **Timesheet** is always personal: only your own logged time, whatever your role. Items added before this count as the SE's. This only keeps boards tidy, it isn't secrecy: Agents can still read the shared GitHub repo itself.
- **Change dots:** a small dot in the side menu appears on a shared project when someone else changed it since you last opened it: an item added, edited, moved, finished, archived, restored or deleted, or the project's stage, closing or reopening. Your own changes never light it, and neither does time (that stays private). Opening the project clears the dot, and for that visit the items changed since your last visit have a small dot by the title (hover it to see who). There are no notifications, and private projects have no dots. Which projects you have seen is saved with your own board, so it follows you between devices.

## Roles

When units are set up, everyone picks a role once, the first time they sign in:

- **SE:** creates a unit (or joins one) and shares projects with it. SEs can rename
  their unit, change its character, and change the stage of or close a shared project.
- **Agent:** joins a unit, works in the projects shared with them, logs their own time,
  and fully manages their own private projects. On a shared project the stages are read
  only. Agents can **Leave** a shared project.
- **Admin:** set by the person running the server (`ADMIN_USERS`), never picked. Admins
  can do everything an SE can, and in **Your profile** the **People** row opens a window where they
  can search by username or unit and switch anyone between SE and Agent.
  Admins can also add a **Sprints project ID** in a project's **Settings** and a **Sprints item ID** when editing an item. They are used to log timesheet time to Zoho Sprints.

In **Your profile**, the unit card has one row of buttons: **Rename** and **Change character** (SEs and Admins) on the left, and the red **Leave unit** on the right.

An SE has to be in a unit, so the setup card keeps asking until they create or join one. Your role stays when you leave a unit. Without units there are no roles.

## Race

When units are set up, the **Race** page (below Timesheet) shows your unit racing the other units. Races are started and ended by an Admin, they aren't calendar years.

- **Points:** every 100 hours logged on a project that was **closed during the race** is 1 point, so 50 hours is 0.5. Hours are rounded the same way as the Timesheet (each item's time per day and category, rounded once to 15 minutes). In-house never counts. A race counts projects closed from the moment the previous race ended (for the very first race: from its start) until it ends, so projects closed between one race's end and the next start count for the next race. The race is named after the year it started ("Race 2026", or "Race 2026 #2" if an earlier race had that year).
- **Starting and ending (Admin only):** with no race yet, an Admin sees **Start race**. **End race** (with a confirm) freezes the final standings and the Race page shows the podium with a short ceremony, played the first time you open the page after it ended (**Replay ceremony** plays it again), plus the final standings. It stays until an Admin chooses **Start new race**. While a race is ended, nothing new is counted.
- **Badges:** when a race ends, the top 3 units get a gold, silver or bronze badge showing the race year. Units tied on points share a place (1st, 1st, 3rd), and a unit with 0 points gets none. Badges show beside the unit name on the Race page, and under **Achievements** on your unit card in your account panel.
- **Whose hours:** a project belongs to the SE or Admin who owns it, and to that person's unit. Everyone's logged time on it counts for that unit, so an Agent's hours on a shared project go to the owner's unit, not their own. Agents' private projects don't count; SE and Admin private projects do. The page shows unit totals only.
- **Hours before Flightdeck:** open a project's **Settings** (SEs and Admins) and fill in the hours you spent on it before you started using Flightdeck, with an optional note. They count once, in the race, when the project closes, and show as "carried in" on the Race page.
- **Fixed at close:** the unit a project counts for is set when its project is closed and doesn't change if the owner moves unit later. If the owner has no unit yet, it counts once they have one. Reopening a project takes it out of the race again.
- **Race dot:** the Race entry in the side menu gets a small dot when a race starts, when it ends, or when a different unit takes the lead. Opening the Race page clears it.
- **Refresh:** totals update when people open Flightdeck (at most every 10 minutes each) and right after you close a project, so "Updated … ago" can lag a little. Time you logged on a shared project you later left isn't included.

## Snippets

- **Two-pane library:** a searchable list on the left; the selected snippet on the right
  with line numbers, syntax highlighting (including Deluge) and one-click copy.
- Each snippet has a title, language, **Used in** (e.g. Workflow function, Webhook,
  Client script), tags, **projects**, description and code.
- **Filters** sit on one row: Used in and Project dropdowns, the most-used tags, and
  **More tags** to search every tag. Type `#tag` in the search box to filter by a tag
  (e.g. `#books invoice`). Active filters show as removable chips.

### Placeholders

- Write `{{name}}` or `{{name:default}}` in a snippet's code for a value you fill in when
  copying. Names use letters, digits, `_`, `.` and `-` and can't start with a digit or
  contain spaces; anything else in braces (JSON, `{{ x }}`) stays plain text. Placeholders
  are highlighted in the snippet view, which also shows how many it has.
- **Copy** on a snippet with placeholders opens **Fill in placeholders**: one field per
  name (a name used several times is asked once), pre-filled with the value you used last
  time, else the default. **Enter** copies, **Tab** moves between fields, **Esc** or a click
  outside cancels. **Copy as-is** copies the code untouched.
- A field left empty uses the placeholder's default; with no default the `{{name}}` text
  stays in place so the gap is easy to spot.
- Remembered values are stored in this browser only, never on the server.

### Linking snippets and the board

- **From an item:** **Link snippet** in its popup opens a searchable picker. Linked
  snippets show as chips; click one to open it, or × to unlink. Cards show a link count.
- **From a snippet:** its **Used for** list shows the items it's linked to (archived ones
  too, greyed out), and **Link to item** links one from this side.
- **Projects:** a snippet can also belong to projects directly, e.g. a client's API
  helper. Filter the board to a project and its **Snippets** button lists everything
  linked to it, directly or through its items.
- Deleting a snippet warns if items link to it; those items then show a "Deleted
  snippet" chip you can remove.

## The crew

Small pixel-art characters keep you company. They are decoration only and never change your data.

- **Pilot Hoot** (the owl in goggles and a scarf, also the logo) sits next to the board title. On a project
  board his scarf takes the project's colour and **Zip**, a little jet in the same colour, flies beside him.
  On the In-house board you see an **orange Blip**, **Hoot** and, if you are in a unit, your unit's character.
  Pilot Hoot and Zip only idle and blink; they don't change mood. The **orange Blip** looks after the Code library, and **Hoot** the night owl looks after the
  Timesheet: happy when the week has time logged, asleep on an empty week, worried while a timer has
  run more than 10 hours, and cheering when you copy or download the week. He lives on a small
  night-time grass patch in the Timesheet header and wanders across it now and then (slower when
  thirsty or hurt, quicker when worried). Hurt, he has a bruised eye and a cracked heart; fainted, he
  lies on his side with X eyes and an empty blinking heart. He stands still if you prefer reduced motion.
- **Siren** (Critical), **Ember** (High), **Mint** (Medium) and **Drift** (Low) live in their priority
  columns. Drift is usually asleep, because low priority can wait.
- **Moods:** calm while work is in progress; happy once more than 75% is done; cheering when everything
  is done; worried when something is **Blocked** (an open Critical item alone does not worry anyone).
  A column member cheers when its column is all done and worries when it has a Blocked item.
  The empty-state messages come with a speech bubble.
- **Reactions:** when you mark an item done, its column member cheers. Setting an item to Blocked
  makes its column member gasp. Copying a snippet makes the orange Blip cheer. Undo, reloading and changes from another device don't trigger reactions.
- **Animation:** the crew move for about 6 seconds when something changes, then hold still (calm and worried
  ones keep blinking now and then) until the next change.
- **Your unit's character** walks with Hoot on his patch when the Timesheet header is wide.
- **Show crew:** a switch in **Your profile** (click your name at the bottom of the sidebar) under **Preferences** turns every character off, including the Timesheet's
  health bars. It is remembered per browser, and all the text stays.
- **Theme:** Auto, Light or Dark, a row at the end of **Preferences**, under Show crew and Roam.
- **Roam:** if you're in a unit, **Preferences** also has a **Roam** switch, under Show crew. Turn it on and
  your unit's character leaves Hoot's patch and wanders around the app instead, on every page. It walks along
  the tops of panels and columns and hops between them, sits and looks around, and now and then plays hide
  and seek: it ducks behind something, peeks out, then comes over to your pointer with a heart. Tap it for a
  heart of its own; catch it peeking and it jumps with a startled "!" instead. Leave the app alone for ten
  minutes and it naps where it is, then wakes and stretches when you're back. On the Timesheet it now and
  then hops into Hoot's patch to visit him, and they swap a heart. It keeps still while you type or a dialog
  is open, never takes your clicks (click straight through it, and a tap on a button under it is just a
  click), and fades while your pointer is over it. Only you see it. It's remembered per person in this browser, and it needs
  **Show crew** on. With reduced motion it sits still at the bottom of the window.
- **Reduced motion:** if your device is set to reduce motion, nothing moves at all, including the blinking.

## Saving and working offline

- **Every change shows immediately** and is saved in the background. The status
  at the bottom of the side menu (above your profile) shows the state; click it to retry when it is waiting:

  | Label | Meaning |
  |---|---|
  | *Synced to GitHub* / *Saved locally* | everything is saved |
  | *Saving…* | a change is being saved |
  | *Not synced · N changes · retrying* | saving failed; your changes are kept and retried |
  | *Offline · N changes waiting* | your device has no connection |

- Unsaved changes are kept in the browser (they survive a refresh) and retried until
  they save, one GitHub commit each. Click the label to retry straight away.
- Your board refreshes when you switch back to the tab, so changes made on another
  device show up (not while a window is open, you're typing, or changes are waiting to save).
- If the app is opened while GitHub can't be reached, it shows your last saved copy of
  the board, snippets and archive.

## On your phone / offline

Once the app is hosted (see [Hosting on Render](github-setup.md#hosting-on-render-use-it-on-your-phone),
or [Getting started](getting-started.md) if a colleague invited you), install it: on Android use Chrome → **Install app**, on iPhone use Safari →
**Share → Add to Home Screen**. It opens full-screen and keeps working without a
connection: the board, snippets and archive show your last saved copy, and changes
you make queue up and save when you're back online.

If the host is asleep (free hosting sleeps when idle), the app shows your saved copy
after a few seconds instead of waiting, then catches up when the server wakes. When
a new version has been deployed, a **New version available** bar appears; tap
**Reload** to update.

## Keyboard shortcuts

| Key | Does |
|---|---|
| `/` | Jump to search (board, archive or snippets) |
| `Ctrl+K` | Jump to the side menu's Search everything (`Cmd+K` on a Mac) |
| `N` | Add a new board item |
| `T` | Start or stop the timer on the item open in its popup |
| `Q` | Quick add: paste a list of items |
| `Ctrl+Z` | Undo the last change while its message is showing (not while typing) |
| `Ctrl+Enter` | Add the items in Quick add |
| `Esc` | Close the open menu or window, or clear the search box |
| `↑` `↓` `Enter` | Move through and pick from menus, dropdowns and suggestions |
