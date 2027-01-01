# Life Quest — local development project

This is the desktop-first Life Quest RPG. The local server adds automatic JSON backups to the game, including optional Google Drive mirroring. Node.js 18 or newer runs the server and builds the portable HTML without npm dependencies.

## Start on your desktop

1. Extract the ZIP into a permanent folder, for example `Documents/Life_Quest_Project`.
2. Open that folder in VS Code (File > Open Folder).
3. Open the integrated terminal (Terminal > New Terminal) and run:

   ```sh
   npm run dev
   ```

4. Open **http://127.0.0.1:5173** in your regular browser. Save code edits and refresh the browser to see them. Press Ctrl+C in the terminal to stop the server. You can also use Terminal > Run Task > Life Quest: Start localhost.

On Windows, you can also double-click **Start Life Quest.bat** to start the local server, and **Build Standalone HTML.bat** to generate the portable file. Both require Node.js to be installed.

You don't need `npm install`. The server only listens on your own computer. Browsers using this server share one game, including private windows. Wait for **Shared game saved** before switching.

## Which file to edit

- `public/index.html`: page structure, headings, sections and navigation.
- `public/css/styles.css`: colors, typography, spacing, responsive desktop/mobile layout.

### Finding your way around public/js

| Where to look | What it does |
| --- | --- |
| helpers.js, rules.js | Date and formatting helpers, activity defaults, stages and wear brackets |
| state.js, validation.js, storage.js | Create, migrate, validate and save progress |
| backups.js | Schedule JSON backups through the local server in `scripts/backups.mjs` |
| game.js, activities.js | Levels, recovery, activity logging, targets and attributes |
| care.js, day-cycle.js | Preview care points and settle each finished day |
| past-dialog.js, past-logs.js | Collect late entries and credit the difference |
| continuity.js | Calculate overall and per-quest Willpower streaks and late corrections |
| perseverance.js | Count extra daily effort and separate END and WIL milestones for PER |
| freezes.js | Exchange eggs, track freeze balances and manage protection on the open day |
| time-budget.js | Merge timer intervals and edit sessions |
| penalties.js | Pair XP and attribute deductions in the penalty history |
| ui.js, care-view.js, dialogs.js | Render screens and edit entries |
| snapshot.js | Generate a progress image and text summary |
| events.js | Wire up buttons, backups and startup |

Start with the script tags at the bottom of `public/index.html`. These are classic scripts sharing one game state. Keep their order when adding files. The standalone builder reads the same tags.

### Export activity history

Choose **Today → Activity history → Export** to see time spent on each activity. Pick today, the last seven game dates, or the past 1, 2, 3 or 6 calendar months. The range ends on the open game day and includes all activities, even when the list is filtered or a past date is selected.

- **Sessions CSV** includes dates, names, minutes, steps, session XP, timer start times in UTC and notes. It excludes separate Care checkboxes and penalties.
- **Daily totals CSV** shows logged minutes by activity and accounted, unaccounted and excess minutes for each game day. Each activity retains its full recorded duration. The accounted total counts overlapping timers once. No time is inferred from steps or checkboxes. Dates before the journey began are excluded unless they have sessions.

### Catch up on a missed day

To clear test data, select a past date on Today or Care and choose **Delete day**. Review the sessions and score changes before confirming. This removes the date's logs, Care entries and directly awarded scores. Settled deductions, ten-day credits, bank balances, Collapse, rewards and pooled care conversions remain. A deletion can affect future streaks and drawdown. Earlier backup files are retained.

Journaling costs 1 XP and 0.25 END on the fourth consecutive miss and every subsequent miss until completion. Recovery Days and freezes pause missed days.

Check **Journaling** in Daily quests to record a completion without entering minutes. **+ Time** lets you add actual minutes or use a timer and checks the day automatically. A second session adds time only. On the open date, unchecking reverses the checkbox award and keeps any minutes. Editing or deleting a time entry leaves the checkbox unchanged. Previously credited sessions keep their original XP and minutes.

### Recovery Days

On **Today**, select a date and choose **Take a Recovery Day** or **Protect**. Review the
changes before confirming. Use **Edit date** to move protection or **Undo recovery** to remove it.
You can also edit or delete a date under **Recovery Bank & history**. Logs stay on their original
dates. Ordinary rules return on the unprotected date and later days are recalculated. If a
replacement purchase would overflow the bank, its eggs are refunded. Voluntary activities earn their
ordinary rewards and completed quests advance. All deductions stop, including wear, habit
slips and entertainment. Skipped quests keep their streaks. The minute bank, previously
claimed entertainment days and existing freezes are preserved.

December 2026 has one day. From January onward each month starts with four. The manual
game date controls rollover. Unused days fill up to five bank slots, including across skipped
months. **Recovery Bank & history** shows balances, monthly use and dates. A banked day costs
three eggs. New saves use `RECOVERY_RULES` in `public/js/recovery.js`. Saves retain their rates.
An upgraded January game starts with an empty bank and can still use the December allowance
for a December journey date.

Corrections use the original month first, recompute later carryovers and fall back to the
available bank. A day already spent from carryover cannot be spent twice. The preview
shows the resulting balances. Corrections rebuild later settlements. Dates before the
update lack some original inputs, so their previews flag estimates based on saved rules,
logs and events. Keep a JSON export before applying a historical estimate.

Each protected date pauses the journey calendar and moves the finish one day later.
Age-based targets, entertainment blocks and an existing post-Collapse half-XP period pause
as well. A Recovery Day itself earns full activity XP. The activity CSVs include recovery
dates even if no activity was recorded.

### Manual day changes

Choose **Count up** for an open-ended session or enter a duration and choose **Countdown**. At zero, the app shows a message, plays a short tone when browser audio is available, and switches to total elapsed time. Keep the page open for the alert. **Finish & log** records all full minutes, including extra time, up to 24 hours. **Cancel** discards the session after confirmation.

The game date stays open across midnight. Once your computer's date moves ahead, finish or cancel any active timer and confirm **Start my day** to close it. This settles care, entertainment, consistency, attributes and Collapse. The new date starts with a fresh time budget. The app does not count hours elapsed since you pressed Start.

After a trip, finish logging the open date first. Choose **Start my day** and open the next date to catch up one day at a time. **Jump** closes all skipped dates immediately. Filling an already closed date does not undo a Collapse.

The bar above Today starts with 16 hours each game day. It shrinks as you log time. Use **+ Life** for errands, meals or any other everyday time. Enter minutes or start a timer. A note is optional. Use **Edit** in Activity history to change or delete a session. Closed productive sessions keep their settled XP and can only be supplemented.

Click a calendar day or an activity history date, or use the date picker above Today and Care. The two tabs share the selected date. Each new entry saves immediately. Use **Back to today** to return without moving the game clock. Selecting a date before your first day lets you log care without creating an extra penalty period.

Choose **Today → Past day** or select an earlier date on the calendar. Enter the day's totals in one form, then choose **Save day**. For example, if 20 study minutes are already recorded and you studied for 50 minutes in total, enter 50. The game adds a 30-minute session. You can increase previously saved totals. Closed penalties and the entertainment bank stay unchanged.

### Take a break

Under **Today → Entertainment**, choose **Claim 8h day** or **Claim 10h day** to start the fixed ten-day schedule. The first block includes three 8-hour days. Only one allowance applies per day. You can preview the entertainment penalty before confirming and undo a claim until you close the day. See [Entertainment days](SCORING.md#entertainment-days) for carryover and limits.

For **Clean / Organize**, enter more than today’s remaining minimum or finish a longer timer. Choose immediate XP or bank the excess for later. **Use bank** on the quest covers up to the remaining requirement. To undo a withdrawal, open **Activity history → Edit** before starting the next day. See the [Cleaning Bank rules](SCORING.md#cleaning-bank).

In **Rewards → Freezes**, keep your eggs for purchases or exchange one egg for three task freezes or one full-day freeze. Confirming the exchange spends the egg permanently. Unused freezes stay available after Collapse.

Use **Today → Freezes** to protect one task or the whole open date. You can undo a use until you close that date. Undo returns the freeze to your inventory. To switch from individual tasks to a full day, undo those tasks first. When catching up, open each date in turn before freezing it. **Jump** does not automatically spend freezes. Review past uses under **Rewards → Freeze history**.

### My garden

The tree on Today follows your highest earned level. Every new level changes the artwork until full bloom. Losing XP leaves the tree intact. The progress bar shows current XP toward the next checkpoint. The slider only shows earned levels. Exploring earlier stages never changes your save.

| Level | Visual checkpoint |
| --- | --- |
| −35, −34 | Seed, then swelling seed |
| −32, −30 | First crack, then opening seed |
| −28, −20, −10 | First root, spreading roots, deep roots |
| 0, 1 | Ready to sprout, then first leaves |
| 10, 20 | Sapling, then branches |
| 25, 35 | Young tree, then full canopy |
| 39, 42, 45 | Buds, first flowers, then full bloom |

Stars show dates with activity or Care from the journey start through 31 December 2027. They have no effect on tree growth.

Each new personal best level opens one celebration showing the previous record, new level and eggs earned. A single action crossing multiple levels shows the whole jump. The NEW badge uses 24 real hours from that achievement while at the record level. Older saves without an achievement time start showing the badge on the next new record.

The countdown stops at the finish date. You can still open your history, export progress and log entries afterward.

### Score log

Open **Today → Score log** to review daily XP and attribute changes. Expand a day for the individual entries. Use the date picker for an older day. The log reads saved sessions, XP adjustments and attribute changes without rescoring history. See [the scoring reference](SCORING.md) for the calculations.

### Care rewards

Change `CARE_XP_PER_POINT` in [rules.js](public/js/rules.js) to set the base rate. Each eligible care checkbox or counter updates character XP immediately. The [scoring reference](SCORING.md) explains recovery, corrections and how old balances convert. Self-perception affects CHA only.

### Invisalign scoring

Edit [public/js/rules.js](public/js/rules.js) to change the calculation. From 27 December 2026, under 8 hours deducts two steps instead of one. The 8 to under 15 bracket deducts one step, 15 to under 20 earns one and 20+ earns two. Each step is 0.25 XP. Keep `WEAR_RULES` in order because saves store the selected index.

Wear changes character XP at day close for every game date. The amount is fixed even during recovery. Unlogged or cleared wear gives zero XP. Charisma applies separately. Settled records are preserved.

Follow a click from `events.js` to `setCare` in `care-view.js`. In `care.js`, `carePoints` calculates the entry and `settleCare` applies it. Late entries in `past-logs.js` use the logged date and settle immediately.

## Generate one portable HTML file

In the same terminal, run:

```sh
npm run build
```

This bundles the HTML, CSS and JavaScript into **dist/Life_Quest.html**. It works as an offline file and can be copied anywhere, including to your phone. The generated file is included initially, but rebuild after changing source files. Do not edit the file in dist; your next build overwrites it. This is bundling, not lossy minification.

## Back up and recover your game

The server reads **Life Quest Backups/current.txt** in your home folder to find the active JSON snapshot. Each save writes a new dated snapshot before updating that reference. Opening another browser loads the shared game. Tabs check for changes on focus and every five seconds. If two browsers edit the same version, the first save wins. The second draft goes into **Life Quest Backups/Conflicts** for review. Re-enter missing changes after loading the shared game. Importing a backup or resetting affects every connected browser.

If there is no active save yet, use **Back up now** in the browser with the correct game or import a known good JSON before logging anything elsewhere. Older browser versions can create dated backups without changing the active game. Avoid choosing by file time alone. Snapshots include notes and Care history in plain text, even in private browsing. Old snapshots are retained across resets. Keep the folders private and check disk space occasionally.

1. Sign in to Google Drive for desktop. Create **Life Quest Backups** directly in **My Drive**. On Windows the server checks mounted drive letters for that folder. If there are multiple matches or you use a custom path, set `LIFE_QUEST_DRIVE` to the absolute My Drive path before starting the server.
2. In **Settings → Your data**, choose **Back up now**. The status reports folder writes. Check for the dated JSON on drive.google.com to verify upload. With Drive offline the server still writes locally and the open app checks for reconnection each minute.
3. On a replacement computer download the most recent known good JSON from Drive, open Life Quest and choose **Settings → Import backup**. Confirm your level and activity history. Import replaces the active save. A backup is a snapshot, so separate browser profiles do not merge changes.

The portable HTML uses manual export and import. Only JSON backups can restore progress.

## Move your existing progress to localhost

The HTML file and a localhost page have different browser storage origins. They do not automatically share saved progress.

1. In your old standalone version, choose Settings > Export backup.
2. On the localhost page, choose Settings > Import backup and select that JSON.
3. Verify your level, logs and eggs before deleting or replacing anything.

The localhost app uses `lifeQuest.v1` as a cache and keeps pending changes locally until confirmed. Clearing browser data can lose unconfirmed changes. Standalone HTML uses browser storage and manual JSON backups. Export a JSON backup before switching devices, clearing data or leaving private browsing. A snapshot PNG cannot restore progress.

## Tests

Run `npm test` to verify the browser script order, existing data format, historical logging, XP, and build compatibility. The tests use a simulated DOM and do not alter your real browser storage.
